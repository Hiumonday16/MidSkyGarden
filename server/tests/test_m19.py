"""M19: lọc tên, trang điều khoản, đo người quay lại, sao lưu vào thư mục."""
import uuid
from datetime import date, datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select

from app import api, names, ops
from app.models import Ledger, Player, db


@pytest.mark.parametrize('name', ['Lồn To', 'địt mẹ', 'dit me may', 'F u c k', 'fuuuck you', 'sh1t', 'B1tch Queen', 'vcl', 'con cac', 'Nigger', 'đồ chó', 'Đĩ', 'MotherFucker9', 'xXpornXx porn'])
def test_rude(name):
    assert names.rude(name)


@pytest.mark.parametrize('name', ['Vườn Lồng Đèn', 'Các Em', 'Đĩa Bay', 'Hoa Đào', 'Cún Tí', 'Mẹ Bắp', 'Bưởi Năm Roi', 'Dứa Gai', 'Sương Sớm', 'Ishita', 'Nazir', 'Pornthip', 'Lớn Rồi', 'Lan 5', 'Dịt Dịt',
                                  'Đục', 'Chờ Đợi', 'An Bình', 'Scunthorpe', 'Hancock', 'Bùi Ngủ', 'Cứng Cáp', 'Dick Xuân Vườn'][:-1])
def test_polite(name):
    assert not names.rude(name)


def enter(client):
    r = client.post('/api/auth/guest', json={}).json
    return r


def test_terms_and_support(app, client):
    for path in ('/terms', '/privacy'):
        text = client.get(path).text
        assert '[[' not in text and 'mailto' not in text
    assert enter(client)['support'] == ''
    app.config['SUPPORT_EMAIL'] = 'giup@example.com'
    try:
        assert 'mailto:giup@example.com' in client.get('/terms').text and 'mailto:giup@example.com' in client.get('/privacy').text
        assert enter(client)['support'] == 'giup@example.com'
    finally:
        app.config['SUPPORT_EMAIL'] = ''


def test_visit_once_a_day(app, client, monkeypatch):
    pid, now = enter(client)['player'], api.now_ms()
    visits = lambda: db.session.scalar(select(func.count()).select_from(Ledger).join(Player).where(Ledger.reason == 'visit', func.cast(Player.id, db.String).like(f'{pid}%')))  # noqa: E731
    with app.app_context():
        assert visits() == 0
    monkeypatch.setattr(api, 'now_ms', lambda: now + 86_400_000)
    client.get('/api/state'), client.get('/api/state')
    with app.app_context():
        assert visits() == 1
    monkeypatch.setattr(api, 'now_ms', lambda: now + 2 * 86_400_000)
    client.post('/api/actions', json={'type': 'checkin'}, headers={'Idempotency-Key': uuid.uuid4().hex})
    client.get('/api/state')
    with app.app_context():
        assert visits() == 2


def test_retention(app):
    """Ba vườn tạo cùng tuần: một người về sau 1 ngày, một người về sau 1 và 7 ngày, một người không về."""
    with app.app_context():
        start = datetime(2031, 3, 3, 18, tzinfo=timezone.utc)  # 1 giờ sáng ngày 4/3 ở Việt Nam
        for days in ([1], [1, 7], []):
            p = api._create()
            db.session.flush()
            p.created_at = start
            for x in db.session.scalars(select(Ledger).where(Ledger.player_id == p.id)):
                x.at = start
            for d in days:
                db.session.add(Ledger(player_id=p.id, reason='visit', gold=0, dust=0, gems=0, at=start + timedelta(days=d)))
        db.session.flush()
        row = next(r for r in ops.retention(date(2031, 3, 20)) if r['week'] == date(2031, 3, 3))
        assert row['new'] == 3 and row[1] == {'back': 2, 'of': 3} and row[7] == {'back': 1, 'of': 3} and row[30] == {'back': 0, 'of': 0}
        assert next(r for r in ops.retention(date(2031, 3, 5)) if r['week'] == date(2031, 3, 3))[1]['of'] == 0  # ngày đó chưa hết
        db.session.rollback()
        assert app.test_cli_runner().invoke(args=['retention']).exit_code == 0


def test_backup_folder(app, tmp_path):
    for i in range(3):
        (tmp_path / f'vuon-2020010{i + 1}-000000.json.gz').write_bytes(b'x')
    (tmp_path / 'ghi-chu.txt').write_text('giữ')
    with app.app_context():
        path, counts = ops.backup_into(str(tmp_path), 2)
    assert path.exists() and counts['players'] >= 0
    assert sorted(x.name for x in tmp_path.iterdir()) == sorted(['ghi-chu.txt', 'vuon-20200103-000000.json.gz', path.name])


def test_rename(app, client):
    pid = enter(client)['player']
    assert app.test_cli_runner().invoke(args=['rename', pid]).exit_code == 0
    assert client.get('/api/state').json['account']['name'] == f'Vườn {pid}'
