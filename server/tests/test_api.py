import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app import api, codes, rules
from app.rules import B
from app.models import Ledger, Player, Pot, Slot, Stack, db

POT = B['commonPotPrice']


def start(c):
    r = c.post('/api/auth/guest', json={})
    assert r.status_code == 200
    return r.json['state']


def act(c, key=None, **a):
    return c.post('/api/actions', json=a, headers={'Idempotency-Key': key or uuid.uuid4().hex})


def give(app, state, **values):
    """Sửa thẳng tài nguyên của người chơi, có ghi ledger."""
    with app.app_context():
        p = db.session.get(Pot, state['pots'][0]['id'])
        p = db.session.get(Player, p.player_id)
        for k, v in values.items():
            if k in ('gold', 'dust', 'gems'):
                db.session.add(Ledger(player_id=p.id, reason='test', gold=v - p.gold if k == 'gold' else 0, dust=v - p.dust if k == 'dust' else 0, gems=v - p.gems if k == 'gems' else 0))
            setattr(p, k, v)
        db.session.commit()
        return p.id


def assert_ledger(app, pid):
    with app.app_context():
        p = db.session.get(Player, pid)
        assert db.session.execute(select(func.sum(Ledger.gold), func.sum(Ledger.dust), func.sum(Ledger.gems)).where(Ledger.player_id == pid)).one() == (p.gold, p.dust, p.gems)


def test_guest_keeps_garden(client):
    a = start(client)
    act(client, type='plant', slots=[0], crop='carrot')
    b = start(client)
    assert [p['id'] for p in a['pots']] == [p['id'] for p in b['pots']]
    assert b['slots'][0]['plant']['crop'] == 'carrot'


def test_move_pot_with_its_plant(client):
    a = start(client)
    act(client, type='plant', slots=[0], crop='carrot')
    pots = [x['pot'] for x in a['slots']]
    empty = pots.index(None)
    s = act(client, type='move', **{'from': 0, 'to': 1}).json['state']['slots']  # đổi chỗ hai chậu
    assert (s[0]['pot'], s[1]['pot']) == (pots[1], pots[0]) and s[0]['plant'] is None and s[1]['plant']['crop'] == 'carrot'
    act(client, type='move', **{'from': 1, 'to': empty})  # sang ô trống
    s = client.get('/api/state').json['state']['slots']
    assert s[1] == {'pot': None, 'plant': None} and s[empty]['pot'] == pots[0] and s[empty]['plant']['crop'] == 'carrot'


def test_privacy_page_is_public(client):
    r = client.get('/privacy')
    assert r.status_code == 200 and r.mimetype == 'text/html'
    assert 'Chính sách riêng tư' in r.get_data(as_text=True)


def test_fresh_starts_over(client):
    a = start(client)
    b = client.post('/api/auth/guest', json={'fresh': True}).json['state']
    assert a['pots'][0]['id'] != b['pots'][0]['id']
    assert client.get('/api/state').json['state']['pots'] == b['pots']


def test_cookie_is_protected(app):
    app.config['SECURE_COOKIE'] = True
    try:
        cookie = app.test_client().post('/api/auth/guest', json={}).headers['Set-Cookie']
    finally:
        app.config['SECURE_COOKIE'] = False
    assert 'HttpOnly' in cookie and 'Secure' in cookie and 'SameSite=Lax' in cookie


def test_plants_grow_on_server_time(client, monkeypatch):
    start(client)
    t = [1_800_000_000_000]
    monkeypatch.setattr(api, 'now_ms', lambda: t[0])
    assert act(client, type='plant', slots=[1, 2], crop='carrot').json['result'] == {'ok': True, 'planted': 2}
    t[0] += 29_999
    assert act(client, type='harvest', slots=[1, 2]).json['result']['error'] == 'Cây chưa chín'
    t[0] += 1
    r = act(client, type='harvest', slots=[1, 2]).json
    assert len(r['result']['items']) == 2 and r['state']['stats']['harvests'] == 2
    assert act(client, type='harvest', slots=[1]).json['result']['ok'] is False


def test_fast_clock_is_consistent(app, client, monkeypatch):
    start(client)
    t = [1_800_000_000_000]
    monkeypatch.setattr(api, 'now_ms', lambda: t[0])
    app.config['GAME_SPEED'] = 10
    try:
        plant = act(client, type='plant', slots=[1], crop='carrot').json['state']['slots'][1]['plant']
        assert plant['readyAt'] - plant['plantedAt'] == 30_000  # client vẫn thấy 30 giây trong game
        t[0] += 3_000
        assert act(client, type='harvest', slots=[1]).json['result']['ok'] is True
    finally:
        app.config['GAME_SPEED'] = 1


def test_same_key_runs_once(app, client):
    s = start(client)
    pid = give(app, s, gold=1000)
    first = act(client, 'khoa-giong-nhau', type='buy', n=1, **{'def': 'clay'}).json
    again = act(client, 'khoa-giong-nhau', type='buy', n=1, **{'def': 'clay'}).json
    assert first['result'] == again['result'] and again['state']['gold'] == 1000 - POT
    assert len(again['state']['pots']) == len(s['pots']) + 1
    assert_ledger(app, pid)


def parallel(app, client, calls):
    """Gửi nhiều yêu cầu cùng lúc bằng cùng một cookie."""
    token = client.get_cookie(api.COOKIE).value

    def one(call):
        c = app.test_client()
        c.set_cookie(api.COOKIE, token)
        return act(c, **call).json['result']
    with ThreadPoolExecutor(8) as ex:
        return list(ex.map(one, calls))


def test_parallel_same_key(app, client):
    pid = give(app, start(client), gold=1000)
    out = parallel(app, client, [{'key': 'cung-mot-lan-bam', 'type': 'buy', 'def': 'clay', 'n': 1}] * 8)
    assert all(r == out[0] for r in out)
    assert client.get('/api/state').json['state']['gold'] == 1000 - POT
    assert_ledger(app, pid)


def test_parallel_spend_never_overdraws(app, client):
    pid = give(app, start(client), gold=3 * POT)
    out = parallel(app, client, [{'type': 'buy', 'def': 'clay', 'n': 1}] * 8)
    assert sum(r['ok'] for r in out) == 3
    assert client.get('/api/state').json['state']['gold'] == 0
    assert_ledger(app, pid)


def test_parallel_fuse_consumes_pair_once(app, client):
    s = start(client)
    pid = give(app, s, gold=1000)
    a, b = (p['id'] for p in s['pots'][-2:])
    out = parallel(app, client, [{'type': 'fuse', 'a': a, 'b': b}] * 8)
    assert sum(r['ok'] for r in out) == 1
    now = client.get('/api/state').json['state']
    assert len(now['pots']) == len(s['pots']) - 1 and now['gold'] == 900
    with app.app_context():  # chậu cũ vẫn tra cứu được
        assert db.session.get(Pot, a).consumed_at is not None
    assert_ledger(app, pid)


def test_ledger_after_long_play(app, client):
    s = start(client)
    pid = give(app, s, gold=200_000, dust=500, level=12)
    for a in [{'type': 'tier'}, {'type': 'tier'}, {'type': 'buy', 'def': 'pine', 'n': 1}, {'type': 'recycle', 'pots': [s['pots'][-1]['id']]},
              {'type': 'plant', 'slots': list(range(24)), 'crop': 'moonflower'}, {'type': 'water', 'slots': [0]}] + [{'type': 'enhance', 'pot': s['pots'][0]['id']}] * 15:
        act(client, **a)
    now = client.get('/api/state').json['state']
    assert now['tiers'] == 3 and len(now['slots']) == 24 and now['stats']['enhances'] == 15
    assert_ledger(app, pid)


def stock(app, pid, items):
    with app.app_context():
        for i in items:
            row = db.session.get(Stack, (pid, i['crop'])) or Stack(player_id=pid, item=i['crop'], amount=0)
            row.amount += i['n']
            db.session.add(row)
        db.session.commit()


@pytest.fixture
def basic_quests(monkeypatch):
    """Nhiệm vụ đổi theo ngày, nên bài thử cố định ba nhiệm vụ đầu mỗi nhóm."""
    monkeypatch.setattr(rules, 'quests_of', lambda day: [pool[0] for pool in B['quests']])


def test_enhancing_counts_for_the_daily_quest(basic_quests, app, client):
    s = start(client)
    give(app, s, gold=10_000, dust=100)
    for n in (1, 2, 3):
        assert act(client, type='enhance', pot=s['pots'][0]['id']).json['state']['daily']['enhance'] == n
    assert act(client, type='claim', quest='enhance').json['result']['ok']


def test_orders_and_quests(basic_quests, app, client):
    s = start(client)
    pid = give(app, s, gold=3000)
    assert [o['place'] for o in s['orders']] == [0, 1, 2, 3]
    assert start(client)['orders'] == s['orders']  # mở lại game không đổi được đơn
    for o in s['orders'][1:]:
        assert act(client, type='deliver', order=o['id']).json['result']['error'] == 'Chưa đủ nông sản'
        stock(app, pid, o['items'])
        assert act(client, type='deliver', order=o['id']).json['result'] == {'ok': True, 'gold': o['gold'], 'dust': o['dust'], 'gems': 3 if o['place'] == 3 else 0, 'silt': 0, 'levelUps': 0}
    r = act(client, type='claim', quest='deliver').json
    assert r['result']['ok'] and r['state']['stats']['delivered'] == 3 and r['state']['daily']['claimed'] == ['deliver']
    assert act(client, type='claim', quest='deliver').json['result']['ok'] is False
    assert act(client, type='discard', order=s['orders'][0]['id']).json['result']['ok'] is True
    assert act(client, type='decor', **{'def': 'orange'}).json['state']['decor'] == ['orange']
    assert_ledger(app, pid)


def test_parallel_deliver_pays_once(app, client):
    s = start(client)
    pid = give(app, s, gold=0)
    o = s['orders'][0]
    stock(app, pid, o['items'] * 3)
    out = parallel(app, client, [{'type': 'deliver', 'order': o['id']}] * 8)
    assert sum(r['ok'] for r in out) == 1
    assert client.get('/api/state').json['state']['gold'] == o['gold']
    assert_ledger(app, pid)


def test_cannot_touch_others(app, client):
    mine = start(client)
    other = app.test_client()
    theirs = start(other)
    pot = theirs['pots'][-1]['id']
    for a in [{'type': 'enhance', 'pot': pot}, {'type': 'recycle', 'pots': [mine['pots'][-1]['id'], pot]}, {'type': 'place', 'slot': 5, 'pot': pot},
              {'type': 'fuse', 'a': mine['pots'][-1]['id'], 'b': pot}, {'type': 'forge', 'pot': mine['pots'][0]['id'], 'fodder': [pot]},
              {'type': 'forge', 'pot': pot, 'fodder': [mine['pots'][-1]['id']]}, {'type': 'swap', 'pot': pot}]:
        assert act(client, **a).json['result'] == {'ok': False, 'error': 'Không tìm thấy chậu'}
    assert other.get('/api/state').json['state']['pots'] == theirs['pots']


@pytest.mark.parametrize('body', [
    0, [], 'x', {}, {'type': 'hack'}, {'type': ['plant']}, {'type': 'plant', 'slots': [], 'crop': 'carrot'}, {'type': 'plant', 'slots': [0], 'crop': 'vàng'},
    {'type': 'plant', 'slots': [True], 'crop': 'carrot'}, {'type': 'stock', 'item': 'carrot', 'amount': 1.5}, {'type': 'stock', 'item': 'carrot', 'amount': '9'}, {'type': 'stockAll'}, {'type': 'stockAll', 'keep': 1},
    {'type': 'wish', 'wheel': 'x', 'n': 1}, {'type': 'wish', 'wheel': 'gem', 'n': '10'}, {'type': 'recycle', 'pots': list(range(51))}, {'type': 'sell', 'crop': 'carrot', 'amount': 1},
    {'type': 'forge', 'pot': 1, 'fodder': 2}, {'type': 'list', 'crop': 'carrot', 'amount': 2**40, 'price': 4}, {'type': 'name', 'name': ''}, {'type': 'share', 'on': 1},
    {'type': 'enhance'}, {'type': 'enhance', 'pot': 2**80}, {'type': 'buy', 'def': {}}, {'type': 'harvest', 'slots': [0] * 801},
    {'type': 'water', 'slot': 0}, {'type': 'decor', 'def': 'clay'}, {'type': 'claim', 'quest': 'x'}, {'type': 'deliver', 'order': '1'},
])
def test_bad_input_is_rejected(client, body):
    start(client)
    assert client.post('/api/actions', json=body, headers={'Idempotency-Key': 'x' * 10}).status_code == 400


def test_odd_but_valid_numbers(client):
    start(client)
    for a in [{'type': 'stock', 'item': 'carrot', 'amount': -5}, {'type': 'stock', 'item': 'carrot', 'amount': 0}, {'type': 'wish', 'wheel': 'gold', 'n': -1}, {'type': 'recycle', 'pots': []}, {'type': 'plant', 'slots': [-1], 'crop': 'carrot'}, {'type': 'water', 'slots': [-1]},
              {'type': 'place', 'slot': 99, 'pot': 1}, {'type': 'plant', 'slots': [0], 'crop': 'moonflower'}]:
        r = act(client, **a)
        assert r.status_code == 200 and r.json['result']['ok'] is False
        assert r.json['state']['gold'] == 200


def test_requires_session_key_and_json(app, client):
    assert act(client, type='tier').status_code == 401
    assert client.get('/api/state').status_code == 401
    start(client)
    assert client.post('/api/actions', json={'type': 'tier'}).status_code == 400
    assert client.post('/api/actions', data='{"type":"tier"}', headers={'Idempotency-Key': 'x' * 10}).status_code == 415


def test_migration_matches_models(app):
    with app.app_context(), db.engine.connect() as c:
        assert compare_metadata(MigrationContext.configure(c), db.metadata) == []


def test_database_blocks_bad_data(app, client):
    s = start(client)
    with app.app_context():
        pot = db.session.get(Pot, s['pots'][0]['id'])
        for change in (lambda: setattr(db.session.get(Player, pot.player_id), 'gold', -1),
                       lambda: setattr(db.session.get(Slot, (pot.player_id, 5)), 'pot_id', s['pots'][0]['id'])):
            change()
            with pytest.raises(IntegrityError):
                db.session.commit()
            db.session.rollback()


def test_old_garden_gets_new_parts(app, client):
    """Vườn tạo trước M7 có cụm extra trống: vào lại thì có quầy chậu và chơi được ngay."""
    s = start(client)
    pid = give(app, s, extra={})
    with app.app_context():
        assert db.session.get(Player, pid).extra == {}
    x = client.get('/api/state').json['state']['extra']
    assert len(x['rack']) == 3 and x['shop']['stands'] == [None] * 3
    assert act(client, type='checkin').json['result']['ok'] and not act(client, type='checkin').json['result']['ok']
    act(client, type='water', slots=[0])
    act(client, type='plant', slots=[0, 1], crop='carrot')
    act(client, type='water', slots=[0, 1])
    x = client.get('/api/state').json['state']['extra']
    assert x['today']['water'] == 2 and x['checkin']['n'] == 1  # thay đổi bên trong cụm JSON được lưu lại
    assert_ledger(app, pid)


def test_guests_buy_on_the_server_clock(app, client):
    s = start(client)
    pid = give(app, s)
    stock(app, pid, [{'crop': 'carrot', 'n': 7}])
    assert act(client, type='stock', item='carrot', amount=7).json['state']['extra']['shop']['goods'] == [{'item': 'carrot', 'n': 7}]
    with app.app_context():
        p = db.session.get(Player, pid)
        shop = {**p.extra['shop']}
        shop['since'] -= 3 * rules.SHOP['every'] * 1000 + 500
        p.extra = {**p.extra, 'shop': shop}
        db.session.commit()
    r = act(client, type='greet').json['result']
    assert r == {'ok': True, 'guests': 3, 'gold': 3 * 2 * 4}
    assert client.get('/api/state').json['state']['extra']['shop']['goods'] == [{'item': 'carrot', 'n': 1}]
    assert not act(client, type='greet').json['result']['ok']
    assert_ledger(app, pid)


def test_wishes(app, client):
    s = start(client)
    pid = give(app, s, gems=100)
    r = act(client, type='wish', wheel='gem', n=10).json
    assert r['state']['gems'] == 10 and len(r['result']['pots']) == len(r['result']['isNew']) == 10
    ids = [x['id'] for x in r['result']['pots']]
    assert len(set(ids)) == 10 and set(ids) <= {x['id'] for x in r['state']['pots']}
    assert max(rules.POTS[x['def']]['rarity'] for x in r['result']['pots']) >= 2
    assert act(client, type='wish', wheel='gem', n=10).json['result'] == {'ok': False, 'error': 'Không đủ Kim Cương'}
    assert act(client, type='recycle', pots=ids).json['result']['dust'] >= 40
    assert_ledger(app, pid)


def test_parallel_wishes_are_paid_for(app, client):
    s = start(client)
    pid = give(app, s, gold=300)
    out = parallel(app, client, [{'type': 'wish', 'wheel': 'gold', 'n': 1}] * 6)
    assert sum(r['ok'] for r in out) == 2
    now = client.get('/api/state').json['state']
    assert now['gold'] == 0 and len(now['pots']) == len(s['pots']) + 2
    assert_ledger(app, pid)


@pytest.mark.parametrize('bad', [{'type': 'stand', 'ix': 0, 'pot': 'x'}, {'type': 'stand', 'ix': '0', 'pot': None}, {'type': 'shelf', 'ix': 0, 'item': 'carrot.x'},
                                 {'type': 'look', 'avatar': 'crop:carrot'}, {'type': 'stock', 'item': 'carrot.', 'amount': 1}, {'type': 'achieve', 'id': 'x'}])
def test_new_actions_check_their_fields(client, bad):
    start(client)
    assert client.post('/api/actions', json=bad, headers={'Idempotency-Key': uuid.uuid4().hex}).status_code == 400


def act_code(c, code):
    return act(c, type='redeem', code=code).json


@pytest.fixture
def gift(monkeypatch):
    """Mã riêng cho test; mã thật không nằm trong repo."""
    monkeypatch.setattr(codes, 'CODES', {codes.digest('THU MOT'): {'gold': 1000, 'dust': 7, 'gems': 100, 'bag': {'goldTicket': 5, 'silt': 1}, 'pots': [0, 0, 1]},
                                         codes.digest('THUHAI'): {'gold': 5, 'dust': 0, 'gems': 5, 'bag': {}, 'pots': [], 'limit': 1, 'login': True}})


def test_gift_code_once_per_garden(app, client, gift):
    s = start(client)
    pid = give(app, s, gold=50)
    r = act_code(client, ' thumot ')
    assert r['result']['ok'] and [rules.POTS[x['def']]['rarity'] for x in r['result']['pots']] == [0, 0, 1]
    assert all(x['id'] and x['bound'] and x['def'] not in s['discovered'] for x in r['result']['pots'])
    assert (r['state']['dust'], r['state']['extra']['bag']['goldTicket'], r['state']['extra']['bag']['silt']) == (s['dust'] + 7, 5, 1)
    assert (r['state']['gold'], r['state']['gems'], len(r['state']['pots'])) == (1050, s['gems'] + 100, len(s['pots']) + 3)
    assert act_code(client, 'THUMOT')['result']['error'] == 'Vườn này đã nhận quà từ mã này'
    assert_ledger(app, pid)
    other = app.test_client()
    start(other)
    assert act_code(other, 'THUMOT')['result']['ok']


def test_gift_code_wrong_guesses_are_limited(app, client, gift):
    start(client)
    for i in range(codes.WRONG_PER_DAY):
        assert act_code(client, f'SAI{i}')['result']['error'] == codes.WRONG
    assert 'nhiều lần' in act_code(client, 'THUMOT')['result']['error']


def test_limited_gift_code_needs_login_and_stops_at_limit(app, client, gift):
    pids, clients = [], [app.test_client() for _ in range(3)]
    for i, c in enumerate(clients):
        s = start(c)
        if not i:
            assert 'đăng nhập' in act_code(c, 'THUHAI')['result']['error']
        pids.append(give(app, s, google_sub=f'ma-{uuid.uuid4().hex}'))
    with ThreadPoolExecutor(3) as pool:
        got = [r['result']['ok'] for r in pool.map(lambda c: act_code(c, 'THUHAI'), clients)]
    assert sorted(got) == [False, False, True]
    for pid in pids:
        assert_ledger(app, pid)
    codes.CODES[codes.digest('THUHAI')]['round'] = 2  # mở lại: cả người đã nhận cũng nhận tiếp được, vẫn chỉ một lượt
    again = clients[got.index(True)]
    assert act_code(again, 'THUHAI')['result']['ok']
    assert [act_code(c, 'THUHAI')['result']['ok'] for c in clients] == [False] * 3


def test_gift_code_many_times_per_garden(app, client, gift):
    codes.CODES[codes.digest('THUHAI')] |= {'limit': 4, 'per': 3, 'round': 3}
    other = app.test_client()
    for c in (client, other):
        give(app, start(c), google_sub=f'ma-{uuid.uuid4().hex}')
    key = uuid.uuid4().hex
    first = act(client, key, type='redeem', code='THUHAI').json
    assert first['result']['ok'] and act(client, key, type='redeem', code='THUHAI').json['state']['gold'] == first['state']['gold']  # gửi lại không tính thêm lượt
    assert [act_code(client, 'THUHAI')['result']['ok'] for _ in range(2)] == [True, True]
    assert 'đủ 3 lần' in act_code(client, 'THUHAI')['result']['error']
    assert act_code(other, 'THUHAI')['result']['ok']
    assert act_code(other, 'THUHAI')['result']['error'] == codes.WRONG  # hết 4 lượt của cả server


def test_gift_code_without_garden_limit(app, client, gift):
    codes.CODES[codes.digest('THUHAI')] |= {'limit': 12, 'per': None, 'round': 4}
    pid = give(app, start(client), google_sub=f'ma-{uuid.uuid4().hex}')
    assert all(act_code(client, 'THUHAI')['result']['ok'] for _ in range(12))
    assert act_code(client, 'THUHAI')['result']['error'] == codes.WRONG  # chỉ dừng khi hết lượt của cả server
    del codes.CODES[codes.digest('THUHAI')]['limit']
    assert act_code(client, 'THUHAI')['result']['ok']  # bỏ cả tổng số lượt thì nhận tiếp được
    assert_ledger(app, pid)


def test_real_gift_codes_are_well_formed(app):
    for x in codes.CODES.values():
        assert set(x['bag']) <= set(rules.B['newExtra']['bag']) and set(x['pots']) <= set(range(5)) and min(x['gold'], x['dust'], x['gems']) >= 0


def test_helper_shift(app, client, monkeypatch):
    s = start(client)
    pid = give(app, s, gold=5000, tiers=4, level=12)
    with app.app_context():
        db.session.add_all(Slot(player_id=pid, ix=i) for i in range(8, 32))
        db.session.commit()
    t, H = [1_800_000_000_000], 3_600_000
    monkeypatch.setattr(api, 'now_ms', lambda: t[0])
    pots = sum(x['pot'] is not None for x in s['slots'])
    key = uuid.uuid4().hex
    job = dict(type='hire', who='bear', tier=0, crop='sunflower', seeds=72)
    r = act(client, key, **job).json
    assert r['result']['ok'] and act(client, key, **job).json['state']['gold'] == r['state']['gold']  # gửi lại không trừ tiền lần nữa
    j = r['state']['extra']['helpers']['jobs'][0]
    assert (j['planted'], j['seeds'], j['until']) == (pots, 72 - pots, t[0] + 4 * H)
    assert act(client, **job).json['result']['ok'] is False
    t[0] += 10 * H
    back = client.get('/api/state').json['state']
    j = back['extra']['helpers']['jobs'][0]
    assert j['done'] and j['got']['sunflower'] >= 8 * pots and back['gold'] == r['state']['gold'] + (72 - 9 * pots) * rules.CROPS['sunflower']['seed']
    assert_ledger(app, pid)
    assert act(client, type='dismiss', tier=0).json['state']['extra']['helpers']['jobs'] == []
    assert_ledger(app, pid)


def test_helper_two_devices(app, client):
    """Hai máy giao cùng một người vào hai tầng cùng lúc: chỉ một nơi nhận được."""
    s = start(client)
    pid = give(app, s, gold=5000, tiers=6, level=12)
    twin = app.test_client()
    twin.set_cookie(api.COOKIE, client.get_cookie(api.COOKIE).value)
    with ThreadPoolExecutor(2) as pool:
        got = list(pool.map(lambda x: act(x[0], type='hire', who='rabbit', tier=x[1], crop=None, seeds=0).json['result']['ok'], ((client, 0), (twin, 1))))
    assert sorted(got) == [False, True]
    assert_ledger(app, pid)


@pytest.mark.parametrize('body', [{'type': 'hire', 'who': 'dog', 'tier': 0, 'crop': None, 'seeds': 0}, {'type': 'hire', 'who': 'bear', 'tier': 0, 'crop': ['x'], 'seeds': 1},
                                  {'type': 'hire', 'who': 'bear', 'tier': 0, 'crop': None}, {'type': 'play', 'score': 1e9}, {'type': 'redeem', 'code': 5}, {'type': 'gemPot', 'def': 'x'}])
def test_bad_new_actions(client, body):
    start(client)
    assert act(client, **body).status_code == 400
