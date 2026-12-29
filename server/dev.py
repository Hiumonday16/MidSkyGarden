"""Chạy server trên máy: http://localhost:5000. Dùng cùng `npm run dev:online`, hoặc sau `npm run build:online`. Mở /thu để chọn vườn thử."""
import os
from datetime import datetime, timedelta, timezone

from flask_migrate import upgrade

os.environ.setdefault('SECURE_COOKIE', '0')
os.environ.setdefault('GAME_SPEED', '1')

PAGE = '''<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>Vườn thử</title>
<style>body{font:18px/1.5 system-ui;max-width:560px;margin:40px auto;padding:0 20px;color:#3f3350;background:#fffaf2}a{display:block;padding:14px 18px;margin:10px 0;border-radius:14px;background:#2e8555;color:#fff;text-decoration:none;font-weight:700}a small{display:block;font-weight:400}</style>
<h1>Chọn vườn để thử</h1><a href=/thu/giau>Vườn Đủ Đầy<small>Cấp 45, 8 tầng, đủ chậu và tiền để thử mọi thứ</small></a>
<a href=/thu/ban>Bạn Hàng Xóm<small>Bạn của Vườn Đủ Đầy, có cây đang chờ tưới giúp</small></a><a href=/thu/tiem>Tiệm Đầu Phố<small>Cấp 30, dư chậu và nông sản, để thử Chợ chậu và Phố Mây</small></a><a href=/thu/moi>Vườn mới tinh<small>Bắt đầu từ đầu, có hướng dẫn sáu bước</small></a>
<p>Ba vườn đầu giữ nguyên tiến độ. Muốn làm lại thì bấm <a href=/thu/lai>Tạo lại hai vườn đầu</a></p>'''


def add_trial(app):
    """Trang /thu mở sẵn vài vườn để thử. Chỉ có khi chạy file này trên máy mình, không nằm trong bản đưa lên mạng."""
    from flask import redirect, request
    from sqlalchemy import select

    from app import api, rules, social
    from app.models import Player, Relation, Stack, db
    B = rules.B

    def make(sub, name, level, tiers, gold, dust, gems, pots, plants):
        p = api._create()
        p.google_sub, p.name, p.level, p.tiers = sub, name, level, tiers
        p.gold, p.dust, p.gems, p.harvests, p.enhances = gold, dust, gems, 900, 60
        for i in range(len(p.slots), tiers * B['slotsPerTier']):
            p.slots.append(rules.Slot(ix=i, watered=False, boosted=False, helped=False))
        for definition, plus in pots:
            pot = rules.add_pot(p, definition)
            pot.plus, pot.created_at = plus, datetime.now(timezone.utc) - timedelta(days=2)  # đủ cũ để bán được
        db.session.flush()
        spare = iter([x for x in p.pots if x not in [s.pot for s in p.slots]])
        now, crops = api.now_ms(), [c for c in B['crops'] if c['tier'] <= tiers]
        for i, s in enumerate(p.slots):
            if s.pot is None and i % 8 < 7:
                s.pot = next(spare, None)
            if s.pot and i % 4 != 3:
                s.crop, s.planted_ms, s.ready_ms = crops[i % len(crops)]['id'], now - 3_600_000, now + (-1 if i % plants == 0 else 5_400_000 + i * 60_000)
        for c in crops:
            p.stacks[c['id']] = Stack(item=c['id'], amount=40)
        p.extra = {**p.extra, 'bag': {'goldTicket': 12, 'gemTicket': 11, 'compost': 20, 'silt': 10, 'sundial': 5}}
        return p

    def build():
        for old in db.session.scalars(select(Player).where(Player.google_sub.in_(['thu-giau', 'thu-ban']))):
            old.google_sub = old.name = old.share_code = None
        db.session.flush()
        rich = [(x['id'], i * 5 % 14) for i, x in enumerate(B['pots']) if x['rarity'] < 4] + [('dragonfairy', 3), ('lacbird', 14), ('rainbow', 15), ('starlamp', 14), ('gear', 13)]
        rich += [('clay', 0)] * 6 + [('mint', 0)] * 4 + [('koi', 0)] * 2 + [('neon', 0)] * 2
        a = make('thu-giau', 'Vườn Đủ Đầy', 45, 8, 3_000_000, 30_000, 6000, rich, 3)
        b = make('thu-ban', 'Bạn Hàng Xóm', 14, 3, 40_000, 400, 200, [('waterwheel', 6), ('candy', 9), ('hoian', 16), ('bamboo', 4), ('indigo', 2)], 9)
        a.extra = {**a.extra, 'ground': {'owned': {'hat': 2, 'jar': 1, 'lantern': 2, 'dragonfly': 1}, 'placed': {'0': 'hat', '1': 'jar', '3': 'lantern'}},
                   'aid': {**a.extra['aid'], 'by': {'Bạn Hàng Xóm': {'water': 3, 'feed': 1}}}}
        b.extra = {**b.extra, 'feat': {'def': 'hoian', 'day': b.daily_day}}
        db.session.add_all([Relation(player_id=a.id, other_id=b.id, kind='friend'), Relation(player_id=b.id, other_id=a.id, kind='friend')])
        social.score(a), social.score(b)
        db.session.commit()

    def build_shop():
        for old in db.session.scalars(select(Player).where(Player.google_sub == 'thu-tiem')):
            old.google_sub = old.name = old.share_code = None
        db.session.flush()
        pots = [(x['id'], i * 3 % 12) for i, x in enumerate(B['pots']) if x['rarity'] < 4]
        a = make('thu-tiem', 'Tiệm Đầu Phố', 30, 3, 500_000, 3000, 800, pots, 4)
        a.share_code = 'THUTIEM'
        social.score(a)
        db.session.commit()

    @app.get('/thu')
    def trial():
        return PAGE

    @app.get('/thu/<kind>')
    def enter(kind):
        def find():
            return db.session.scalar(select(Player).where(Player.google_sub == f'thu-{kind}'))
        if kind == 'lai':
            build()
            return redirect('/thu')
        if kind == 'moi':
            r = api._sign_in(api._create())
        else:
            if not find() or 'moi' in request.args and kind == 'tiem':
                build_shop() if kind == 'tiem' else build()
            r = api._sign_in(find())
        r.status_code, r.headers['Location'] = 302, '/'
        return r

if __name__ == '__main__':
    if 'DATABASE_URL' not in os.environ:
        import localdb
        pg = localdb.start('dev')
        os.environ['DATABASE_URL'] = pg.get_uri()
    from app import create_app
    app = create_app()
    with app.app_context():
        upgrade()
    add_trial(app)
    app.run(port=5000, threaded=True)
