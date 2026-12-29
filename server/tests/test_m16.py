"""Chợ chậu, Phố Mây, khóa vườn, giới hạn yêu cầu, sao lưu."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from flask_migrate import upgrade
from sqlalchemy import func, select

import localdb
from app import create_app, limits, ops, rules, social
from app.models import Heart, Ledger, Player, Pot, PotListing, db
from test_api import act, assert_ledger, give, parallel, start
from test_social import fake_google, login, member, say  # noqa: F401


def old_pot(app, pid, definition='mint', plus=0, bound=False, hours=30):
    """Một chậu rảnh đã nhận từ lâu."""
    with app.app_context():
        pot = Pot(player_id=pid, definition=definition, plus=plus, bound=bound, created_at=datetime.now(timezone.utc) - timedelta(hours=hours))
        db.session.add(pot)
        db.session.commit()
        return pot.id


def fair(definition, plus=0):
    return social.pot_worth(rules.POTS[definition]['rarity'], plus)


def test_pot_market_moves_one_pot_and_the_money(app):
    seller, name, sid = member(app, level=10)
    buyer, _, bid = member(app, level=10, gold=50_000)
    pot, price = old_pot(app, sid, plus=5), fair('mint', 5)
    with app.app_context():
        db.session.get(Pot, pot).trait = 'aroma'
        db.session.commit()
    assert say(seller, type='potList', pot=pot, price=price)['ok']
    assert pot not in [x['id'] for x in seller.get('/api/state').json['state']['pots']]
    x = seller.get('/api/market/pots').json['mine'][0]
    assert say(seller, type='potBuy', id=x['id'])['error'] == 'Đây là chậu của bạn'
    offer = next(o for o in buyer.get('/api/market/pots?rarity=1').json['offers'] if o['id'] == x['id'])
    assert (offer['seller'], offer['def'], offer['plus'], offer['trait']) == (name, 'mint', 5, 'aroma')
    assert not any(o['id'] == x['id'] for o in buyer.get('/api/market/pots?rarity=2').json['offers'])
    assert not say(buyer, type='potUnlist', id=x['id'])['ok']
    out = parallel(app, buyer, [{'type': 'potBuy', 'id': x['id']}] * 6)
    assert sum(r['ok'] for r in out) == 1
    got = next(r['pot'] for r in out if r['ok'])
    assert (got['def'], got['plus'], got['trait']) == ('mint', 5, 'aroma') and got['id'] != pot
    s = buyer.get('/api/state').json['state']
    assert s['gold'] == 50_000 - price and 'mint' in s['discovered']
    assert say(buyer, type='potList', pot=got['id'], price=price)['error'] == 'Chậu mới nhận phải giữ đủ 24 giờ mới bán được'
    assert not say(seller, type='potUnlist', id=x['id'])['ok']
    assert seller.get('/api/state').json['news']['sales'] == price * 90 // 100
    out = parallel(app, seller, [{'type': 'collect'}] * 5)
    assert sum(r['ok'] for r in out) == 1
    assert seller.get('/api/state').json['state']['gold'] == 200 + price * 90 // 100
    assert_ledger(app, sid)
    assert_ledger(app, bid)


def test_two_buyers_one_pot(app):
    seller, _, sid = member(app, level=10)
    a, b = member(app, level=10, gold=9000)[0], member(app, level=10, gold=9000)[0]
    assert say(seller, type='potList', pot=old_pot(app, sid), price=fair('mint'))['ok']
    x = seller.get('/api/market/pots').json['mine'][0]['id']
    assert [say(c, type='potBuy', id=x)['ok'] for c in (a, b)] == [True, False]


def test_what_cannot_be_sold(app):
    c, _, pid = member(app, level=9)
    p = fair('mint')
    ok = old_pot(app, pid)
    assert say(c, type='potList', pot=ok, price=p)['error'] == 'Cấp 10 mới vào được Chợ chậu'
    with app.app_context():
        db.session.get(Player, pid).level = 10
        db.session.commit()
    for pot, price, why in ((old_pot(app, pid, bound=True), p, 'Chậu quà'), (old_pot(app, pid, 'angel'), 10**6, 'Thần Thoại'), (old_pot(app, pid, hours=23), p, '24 giờ'),
                            (ok, p // 2 - 1, 'Giá chậu'), (ok, p * 2 + 1, 'Giá chậu'), (c.get('/api/state').json['state']['pots'][0]['id'], 60, 'đang đặt')):
        assert why in say(c, type='potList', pot=pot, price=price)['error']
    low, high = social.pot_range(1, 0)
    assert say(c, type='potList', pot=ok, price=low)['ok']
    assert not say(c, type='potList', pot=ok, price=high)['ok']  # đã nằm trên chợ


def test_daily_limits_and_taking_back(app):
    seller, _, sid = member(app, level=10)
    buyer, _, bid = member(app, level=10, gold=10**6)
    pots, p = [old_pot(app, sid) for _ in range(4)], fair('mint')
    assert [say(seller, type='potList', pot=x, price=p)['ok'] for x in pots] == [True] * 3 + [False]
    mine = [x['id'] for x in seller.get('/api/market/pots').json['mine']]
    assert say(seller, type='potUnlist', id=mine[0])['ok']
    assert pots[0] in [x['id'] for x in seller.get('/api/state').json['state']['pots']]
    assert not say(seller, type='potList', pot=pots[0], price=p)['ok']  # cất lại vẫn tính vào ba lượt hôm nay
    assert not say(buyer, type='potBuy', id=mine[0])['ok']
    other, _, oid = member(app, level=10)
    for _ in range(2):
        assert say(other, type='potList', pot=old_pot(app, oid), price=p)['ok']
    ids = mine[1:] + [x['id'] for x in other.get('/api/market/pots').json['mine']]
    assert [say(buyer, type='potBuy', id=i)['ok'] for i in ids] == [True] * 3 + [False]
    assert buyer.get('/api/market/pots').json['buys'] == 0


def test_blocked_and_deleted_sellers(app):
    seller, name, sid = member(app, level=10)
    buyer, bname, _ = member(app, level=10, gold=9000)
    assert say(seller, type='potList', pot=old_pot(app, sid), price=fair('mint'))['ok']
    x = seller.get('/api/market/pots').json['mine'][0]['id']
    say(seller, type='block', name=bname)
    assert not say(buyer, type='potBuy', id=x)['ok']
    assert seller.post('/api/account/delete', json={'confirm': True}).status_code == 200
    with app.app_context():
        assert db.session.get(PotListing, x) is None


def test_gift_pots_are_marked(app):
    c, _, pid = member(app, harvests=60)
    say(c, type='checkin')
    with app.app_context():
        p = db.session.get(Player, pid)
        rules.award(p, {'gold': 0, 'dust': 0, 'gems': 0, 'bag': {}, 'pot': 0}, lambda: 0)
        db.session.commit()
    assert [x.get('bound') for x in c.get('/api/state').json['state']['pots']][-1] is True


def test_street_and_weekly_star(app):
    (a, an, aid), (b, bn, bid) = member(app), member(app)
    for me, other in ((a, bn), (b, an)):
        say(me, type='befriend', name=other)
    act(b, type='share', on=True)
    givers = [member(app)[2] for _ in range(4)]
    with app.app_context():
        week = social.monday()
        db.session.add_all([Heart(giver_id=g, owner_id=bid, day=week - 1, taken=False) for g in givers])
        db.session.add(Heart(giver_id=givers[0], owner_id=bid, day=week, taken=False))
        db.session.get(Player, bid).extra = {**db.session.get(Player, bid).extra, 'crown': {'week': 0, 'place': 0, 'n': 0}}
        db.session.commit()
    s = b.get('/api/state').json['state']['extra']
    assert s['crown'] == {'week': week, 'place': 1, 'n': 1}
    assert b.get('/api/state').json['state']['extra']['crown']['n'] == 1  # vào lại không được thêm
    look = {'avatar': 'crop:carrot', 'title': rules.B['streetTitle'], 'awning': 'star', 'sign': 'Tiệm Mây', 'hello': 'Mời bạn ghé chơi!'}
    assert say(b, type='look', **look)['ok'] and not say(a, type='look', **look)['ok']
    street = a.get('/api/street').json
    card = next(x for x in street['friends'] if x['name'] == bn)
    assert (card['awning'], card['week'], card['star']) == ('star', 1, 1)
    assert not any(x['name'] == bn for x in street['others'])
    assert any(x['name'] == bn for x in member(app)[0].get('/api/street').json['top'])
    say(b, type='block', name=an)
    assert not any(x['name'] == bn for part in ('friends', 'top', 'others') for x in a.get('/api/street').json[part])
    assert b.get('/api/profile?name=' + bn).json['rank'] == 0


def test_ban_closes_the_garden(app):
    c, name, pid = member(app)
    act(c, type='share', on=True)
    code = c.get('/api/state').json['account']['code']
    run = app.test_cli_runner().invoke
    assert 'Đã khóa' in run(args=['ban', name]).output
    assert c.get('/api/state').status_code == 401
    other, _, _ = member(app)
    assert other.get(f'/api/garden?code={code}').status_code == 404
    with app.app_context():
        sub = db.session.get(Player, pid).google_sub
    assert login(c, sub).status_code == 403
    assert 'ĐANG KHÓA' in run(args=['ledger', str(pid)[:8]]).output
    assert 'Đã mở khóa' in run(args=['unban', name]).output
    assert login(c, sub).status_code == 200
    assert run(args=['ban', 'không có ai']).exit_code != 0
    assert run(args=['suspects']).exit_code == 0 and 'vườn' in run(args=['stats']).output


def test_limits(app, monkeypatch):
    monkeypatch.setitem(app.config, 'NO_LIMITS', False)
    monkeypatch.setitem(limits.LIMITS, 'create', (2, 60))
    monkeypatch.setitem(limits.LIMITS, 'player', (5, 60))
    limits.reset()
    home, away = {'CF-Connecting-IP': '203.0.113.7'}, {'CF-Connecting-IP': '203.0.113.8'}
    make = lambda h: app.test_client().post('/api/auth/guest', json={}, headers=h).status_code  # noqa: E731
    assert [make(home) for _ in range(3)] == [200, 200, 429] and make(away) == 200
    c = app.test_client()
    c.post('/api/auth/guest', json={}, headers={'CF-Connecting-IP': '203.0.113.9'})
    assert [c.get('/api/state').status_code for _ in range(6)] == [200] * 5 + [429]
    assert all(c.get('/api/health').status_code == 200 for _ in range(9))
    limits.reset()


def test_browser_errors_are_logged_without_trust(app, client, caplog):
    assert client.post('/api/oops', json={'message': 'Hỏng\nrồi' + 'x' * 999, 'at': 'a.js:1'}).json == {'ok': True}
    assert 'Hỏng rồi' in caplog.text and len(caplog.text) < 900
    assert client.post('/api/oops', json=[1]).status_code == 200


@pytest.fixture
def empty(app):
    """Một database trống khác, để thử khôi phục."""
    pg, name = localdb.start('test'), f't{uuid.uuid4().hex}'
    pg.psql(f'CREATE DATABASE {name};')
    other = create_app(DATABASE_URL=f"{pg.get_uri().rsplit('/', 1)[0]}/{name}", SECURE_COOKIE=False, TESTING=True, NO_LIMITS=True)
    with other.app_context():
        upgrade()
    yield other
    with other.app_context():
        db.engine.dispose()
    pg.psql(f'DROP DATABASE {name};')


def test_backup_restores_into_an_empty_database(app, empty, tmp_path):
    c, _, pid = member(app, level=10)
    say(c, type='plant', slots=[0], crop='carrot')
    say(c, type='potList', pot=old_pot(app, pid), price=fair('mint'))
    file = str(tmp_path / 'luu.json.gz')
    with app.app_context():
        saved = ops.dump(file)
        before = c.get('/api/state').json['state']
        token = c.get_cookie('vlt_session').value
    with empty.app_context():
        loaded = ops.load(file)
        assert loaded == {k: n for k, n in saved.items() if n}
        assert db.session.scalar(select(func.sum(Ledger.gold)).where(Ledger.player_id == pid)) == db.session.get(Player, pid).gold
        with pytest.raises(Exception, match='đã có vườn'):
            ops.load(file)
    d = empty.test_client()
    d.set_cookie('vlt_session', token)
    after = d.get('/api/state').json['state']
    assert (after['pots'], after['slots'][0]['plant'], after['gold']) == (before['pots'], before['slots'][0]['plant'], before['gold'])
    assert say(d, type='buy', n=1, **{'def': 'clay'})['ok']  # chậu mới có số thứ tự tiếp theo, không trùng


def test_server_messages_have_english():
    """Mọi câu server gửi cho người chơi đều có trong src/i18n/en.json."""
    import ast
    import json
    import re
    from pathlib import Path
    root = Path(__file__).parents[2]
    en = json.loads((root / 'src/i18n/en.json').read_text('utf8'))
    known = {**en['text'], **en['server']}
    # Không gửi cho người chơi: nhật ký, bảng in ra cho chủ game, tên bị cấm và tên mặc định.
    skip = {'quản trị', 'vườn lưng trời', 'Lỗi giao diện: %s'}
    missing = []
    for name in ('rules', 'social', 'api', 'codes', 'limits'):
        tree = ast.parse((root / f'server/app/{name}.py').read_text('utf8'))
        docs = {id(n.body[0].value) for n in ast.walk(tree) if isinstance(n, (ast.Module, ast.FunctionDef, ast.ClassDef)) and isinstance(n.body[0], ast.Expr)}
        found = []
        for n in ast.walk(tree):
            if isinstance(n, ast.JoinedStr):
                docs |= {id(v) for v in n.values}
                slots = iter(range(99))
                found.append(''.join(v.value if isinstance(v, ast.Constant) else '{%d}' % next(slots) for v in n.values))
        found += [n.value for n in ast.walk(tree) if isinstance(n, ast.Constant) and isinstance(n.value, str) and id(n) not in docs]
        missing += [k for k in found if re.search('[À-ÖØ-öø-ỹ]', k) and k not in known and k not in skip]
    assert missing == []
