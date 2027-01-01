"""Lệnh cho người quản trị: khóa vườn, tra sổ, tìm tài khoản đáng ngờ, sao lưu và khôi phục."""
import gzip
import json
import os
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import click
from sqlalchemy import Date, DateTime, LargeBinary, String, Uuid, cast, func, select, text
from sqlalchemy.orm import aliased

from .models import Heart, Ledger, Player, PotListing, Session, db
from .rules import B


def find(who: str) -> Player:
    """Tìm theo tên hoặc mã vườn sáu ký tự trong Cài đặt."""
    p = db.session.scalar(select(Player).where(func.lower(Player.name) == who.lower()))
    rows = [p] if p else db.session.scalars(select(Player).where(cast(Player.id, String).like(f'{who.lower()}%')).limit(2)).all() if len(who) >= 6 else []
    if len(rows) != 1:
        raise click.ClickException(f'Không tìm thấy đúng một người chơi với "{who}"')
    return rows[0]


def _plain(v):
    return v.isoformat() if isinstance(v, datetime) else str(v) if isinstance(v, uuid.UUID) else v


def dump(path: str) -> dict[str, int]:
    """Ghi mọi bảng ra một file nén, mỗi dòng là một hàng. Đọc trong một ảnh chụp nên các bảng khớp nhau."""
    counts = {}
    with db.engine.connect().execution_options(isolation_level='REPEATABLE READ') as c, gzip.open(path, 'wt', encoding='utf-8') as f:
        f.write(json.dumps({'version': c.scalar(text('SELECT version_num FROM alembic_version'))}) + '\n')
        for t in db.metadata.sorted_tables:
            n = 0
            for row in c.execute(select(t)).mappings():
                f.write(json.dumps([t.name, {k: _plain(v) for k, v in row.items()}], ensure_ascii=False) + '\n')
                n += 1
            counts[t.name] = n
    return counts


def load(path: str) -> dict[str, int]:
    """Nạp file sao lưu vào database còn trống, đã chạy `flask db upgrade` tới đúng phiên bản."""
    tables, counts = {t.name: t for t in db.metadata.sorted_tables}, {}

    def value(t, k, v):
        kind = t.c[k].type
        return v if v is None else datetime.fromisoformat(v) if isinstance(kind, DateTime) else uuid.UUID(v) if isinstance(kind, Uuid) else v
    with db.engine.begin() as c, gzip.open(path, 'rt', encoding='utf-8') as f:
        if c.scalar(select(func.count()).select_from(Player.__table__)):
            raise click.ClickException('Database này đã có vườn. Chỉ khôi phục vào database trống.')
        head, now = json.loads(f.readline())['version'], c.scalar(text('SELECT version_num FROM alembic_version'))
        if head != now:
            raise click.ClickException(f'File sao lưu ở phiên bản {head}, database ở {now}')
        name, rows = None, []

        def flush():
            if rows:
                c.execute(tables[name].insert(), rows)
                counts[name] = counts.get(name, 0) + len(rows)
                rows.clear()
        for line in f:
            table, row = json.loads(line)
            if table != name or len(rows) >= 1000:
                flush()
            name = table
            rows.append({k: value(tables[table], k, v) for k, v in row.items()})
        flush()
        for t in tables.values():  # số thứ tự tự tăng phải đi tiếp sau hàng cuối
            if 'id' in t.c and not isinstance(t.c.id.type, (Uuid, LargeBinary)):
                c.execute(text(f"SELECT setval(pg_get_serial_sequence('{t.name}', 'id'), COALESCE(MAX(id), 0) + 1, false) FROM {t.name}"))
    return counts


def backup_into(folder: str, keep: int) -> tuple[Path, dict[str, int]]:
    """Sao lưu vào thư mục, tên file theo ngày giờ, chỉ giữ `keep` bản mới nhất. Ghi xong mới đổi tên nên không có file dở."""
    home = Path(folder)
    home.mkdir(parents=True, exist_ok=True)
    path = home / f'vuon-{datetime.now():%Y%m%d-%H%M%S}.json.gz'
    part = path.with_suffix('.part')
    counts = dump(str(part))
    with gzip.open(part, 'rt', encoding='utf-8') as f:  # đọc lại từ đầu tới cuối để chắc file không hỏng
        if sum(1 for _ in f) != sum(counts.values()) + 1:
            raise click.ClickException('File sao lưu thiếu hàng, các bản cũ vẫn được giữ')
    os.replace(part, path)
    for old in sorted(home.glob('vuon-????????-??????.json.gz'))[:-max(1, keep)]:
        old.unlink()
    return path, counts


def retention(today: date | None = None) -> list[dict]:
    """Mỗi tuần có bao nhiêu vườn mới, và bao nhiêu người quay lại đúng ngày thứ 1, 7, 30. Ngày tính theo giờ Việt Nam.

    `of` là số người đã tới hạn của mốc đó; chưa ai tới hạn thì là 0.
    """
    shift = timedelta(hours=B['dayOffsetHours'])
    day = lambda t: (t.astimezone(timezone.utc) + shift).date()  # noqa: E731
    today = today or day(db.session.scalar(select(func.now())))
    came: dict = {}
    for pid, d in db.session.execute(select(Ledger.player_id, cast(func.timezone('UTC', Ledger.at) + shift, Date)).distinct()):
        came.setdefault(pid, set()).add(d)
    weeks: dict = {}
    for pid, at, harvests in db.session.execute(select(Player.id, Player.created_at, Player.harvests)):
        first = day(at)
        w = weeks.setdefault(first - timedelta(days=first.weekday()), {'new': 0, 'played': 0, **{k: {'back': 0, 'of': 0} for k in MARKS}})
        w['new'] += 1
        w['played'] += harvests > 0
        for k in MARKS:
            if first + timedelta(days=k) < today:  # ngày đó đã trôi qua hẳn
                w[k]['of'] += 1
                w[k]['back'] += first + timedelta(days=k) in came.get(pid, ())
    return [{'week': k, **weeks[k]} for k in sorted(weeks)]


MARKS = (1, 7, 30)


def add_commands(app) -> None:
    @app.cli.command('retention')
    def show_retention():
        """Bao nhiêu người quay lại sau 1, 7 và 30 ngày, theo tuần tạo vườn. Mục tiêu: 25% sau 1 ngày, 7% sau 7 ngày."""
        rows = retention()
        total = {'week': None, 'new': sum(r['new'] for r in rows), 'played': sum(r['played'] for r in rows),
                 **{k: {x: sum(r[k][x] for r in rows) for x in ('back', 'of')} for k in MARKS}}
        cell = lambda m: f'{m["back"] * 100 / m["of"]:.0f}% ({m["back"]}/{m["of"]})' if m['of'] else 'chưa có'  # noqa: E731
        click.echo(f'{"Tuần từ":<10} {"Vườn mới":>8} {"Đã hái":>7} {"1 ngày":>15} {"7 ngày":>15} {"30 ngày":>15}')
        for r in [*rows, total]:
            click.echo(f'{f"{r["week"]:%d/%m/%Y}" if r["week"] else "Tất cả":<10} {r["new"]:>8} {r["played"]:>7} ' + ' '.join(f'{cell(r[k]):>15}' for k in MARKS))

    @app.cli.command('rename')
    @click.argument('who')
    def rename(who):
        """Đổi một tên phản cảm thành "Vườn abc123". Người chơi tự đặt lại tên khác được."""
        p = find(who)
        old, p.name = p.name, f'Vườn {str(p.id)[:6]}'
        db.session.commit()
        click.echo(f'Đã đổi {old or "vườn chưa có tên"} thành {p.name}')

    @app.cli.command('ban')
    @click.argument('who')
    def ban(who):
        """Khóa một vườn theo tên hoặc mã. Dữ liệu giữ nguyên."""
        p = find(who)
        p.banned = True
        db.session.execute(Session.__table__.delete().where(Session.player_id == p.id))
        db.session.commit()
        click.echo(f'Đã khóa {p.name or str(p.id)[:6]}')

    @app.cli.command('unban')
    @click.argument('who')
    def unban(who):
        """Mở khóa một vườn."""
        p = find(who)
        p.banned = False
        db.session.commit()
        click.echo(f'Đã mở khóa {p.name or str(p.id)[:6]}')

    @app.cli.command('ledger')
    @click.argument('who')
    @click.option('-n', default=40, help='Số dòng gần nhất')
    def ledger(who, n):
        """Sổ thu chi gần nhất của một người chơi."""
        p = find(who)
        click.echo(f'{p.name or "Khách"} · cấp {p.level} · {p.gold} Gold · {p.dust} Bụi Mây · {p.gems} Kim Cương{" · ĐANG KHÓA" if p.banned else ""}')
        for r in db.session.scalars(select(Ledger).where(Ledger.player_id == p.id).order_by(Ledger.id.desc()).limit(n)):
            click.echo(f'{r.at:%d/%m %H:%M:%S}  {r.reason:<12} {r.gold:>+12} {r.dust:>+7} {r.gems:>+7}')

    @app.cli.command('suspects')
    def suspects():
        """Các dấu hiệu dùng nhiều tài khoản: hai người cứ mua bán chậu với nhau, hoặc tim đến từ vườn gần như không chơi."""
        a, b = aliased(Player), aliased(Player)
        n = func.count()
        click.echo('Mua bán chậu lặp lại (người bán → người mua, số lần, tổng Gold)')
        for s, t, k, gold in db.session.execute(select(a.name, b.name, n, func.sum(PotListing.price)).join(a, a.id == PotListing.seller_id).join(b, b.id == PotListing.buyer_id)
                                                .group_by(a.name, b.name).having(n >= 3).order_by(n.desc()).limit(30)):
            click.echo(f'  {s} → {t}: {k} lần, {gold} Gold')
        click.echo('Tim từ vườn dưới cấp 4 (chủ tiệm, số tim)')
        for name, k in db.session.execute(select(a.name, n).select_from(Heart).join(a, a.id == Heart.owner_id).join(b, b.id == Heart.giver_id).where(b.level < 4)
                                          .group_by(a.name).having(n >= 5).order_by(n.desc()).limit(30)):
            click.echo(f'  {name}: {k}')

    @app.cli.command('stats')
    def stats():
        """Kích thước database, số người chơi và số người chơi gần đây."""
        size = db.session.scalar(text('SELECT pg_database_size(current_database())'))
        count = lambda *w: db.session.scalar(select(func.count()).select_from(Player).where(*w))  # noqa: E731
        click.echo(f'Database {size / 1e6:.1f} MB · {count()} vườn · {count(Player.google_sub.is_not(None))} đã đăng nhập · {count(Player.banned)} bị khóa')
        for label, days in (('24 giờ', 1), ('7 ngày', 7), ('30 ngày', 30)):
            click.echo(f'Chơi trong {label}: {count(Player.last_seen_at > func.now() - text(f"interval {chr(39)}{days} days{chr(39)}"))}')

    @app.cli.command('backup')
    @click.argument('path')
    @click.option('--keep', default=14, help='Số bản giữ lại khi PATH là thư mục')
    def backup(path, keep):
        """Sao lưu toàn bộ database ra một file .json.gz, hoặc vào một thư mục và giữ --keep bản mới nhất.

        File có dữ liệu người chơi, đừng để trong repo.
        """
        if Path(path).is_dir():
            path, counts = backup_into(path, keep)
        else:
            counts = dump(path)
        click.echo(f'Đã lưu {sum(counts.values())} hàng, {counts["players"]} vườn vào {path}')

    @app.cli.command('restore')
    @click.argument('path')
    def restore(path):
        """Nạp file sao lưu vào một database trống."""
        counts = load(path)
        click.echo(f'Đã nạp {sum(counts.values())} hàng, {counts.get("players", 0)} vườn')
