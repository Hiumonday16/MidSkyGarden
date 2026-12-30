"""Tài khoản Google, Sạp Mây, đổi chậu mù, bạn bè, xếp hạng, link vườn."""
import uuid

import pytest
from sqlalchemy import func, select

from app import api, social
from app.models import Heart, Listing, Player, Pot, Relation, Session, SwapPot, db
from test_api import act, assert_ledger, give, parallel, start, stock


@pytest.fixture(autouse=True)
def fake_google(app, monkeypatch):
    """Vé giả có dạng 'g:<mã>'. Bản thật do thư viện của Google kiểm tra chữ ký."""
    def verify(credential):
        if not credential.startswith('g:'):
            raise ValueError('vé sai')
        return credential[2:]
    monkeypatch.setitem(app.config, 'GOOGLE_CLIENT_ID', 'test')
    monkeypatch.setattr(api, 'verify_google', verify)


def login(c, sub, **extra):
    return c.post('/api/auth/google', json={'credential': f'g:{sub}', **extra})


def member(app, name=None, **values):
    c = app.test_client()
    s = start(c)
    login(c, uuid.uuid4().hex)
    name = name or 'N' + uuid.uuid4().hex[:12]
    assert act(c, type='name', name=name).json['result'] == {'ok': True}
    return c, name, give(app, s, **values)


def say(c, **a):
    return act(c, **a).json['result']


def test_first_login_keeps_guest_garden(app, client):
    s, sub = start(client), uuid.uuid4().hex
    old = client.get_cookie(api.COOKIE).value
    act(client, type='plant', slots=[0], crop='carrot')
    r = login(client, sub).json
    assert r['account']['signedIn'] and [p['id'] for p in r['state']['pots']] == [p['id'] for p in s['pots']]
    assert client.get_cookie(api.COOKIE).value != old
    with app.app_context():  # phiên cũ không dùng được nữa
        assert db.session.get(Session, api._hash(old)) is None
    phone = app.test_client()  # máy khác thấy đúng vườn đó
    assert login(phone, sub).json['state']['slots'][0]['plant']['crop'] == 'carrot'


def test_login_asks_before_leaving_a_played_garden(app, client):
    sub = uuid.uuid4().hex
    mine = start(client)
    login(client, sub)
    other = app.test_client()
    guest = start(other)
    give(app, guest, harvests=5)
    r = login(other, sub).json
    assert set(r['choose']) == {'here', 'account'} and 'state' not in r
    assert other.get('/api/state').json['state']['pots'][0]['id'] == guest['pots'][0]['id']  # chưa đổi gì
    assert login(other, sub, switch=True).json['state']['pots'][0]['id'] == mine['pots'][0]['id']


def test_other_google_account_gets_its_own_garden(client):
    a = start(client)
    login(client, uuid.uuid4().hex)
    b = login(client, uuid.uuid4().hex).json['state']
    assert a['pots'][0]['id'] != b['pots'][0]['id']


def test_bad_tickets_and_logout(app, client):
    s = start(client)
    assert client.post('/api/auth/google', json={'credential': 'xấu'}).status_code == 403
    assert client.post('/api/auth/google', json={}).status_code == 400
    assert not client.get('/api/state').json['account']['signedIn']
    login(client, uuid.uuid4().hex)
    fresh = client.post('/api/auth/guest', json={'fresh': True}).json['state']
    assert fresh['pots'][0]['id'] == s['pots'][0]['id']  # đã có tài khoản thì không bỏ vườn được
    client.post('/api/auth/logout', json={})
    assert client.get('/api/state').status_code == 401
    app.config['GOOGLE_CLIENT_ID'] = ''
    assert login(client, 'x').status_code == 400


def test_real_verifier_rejects_garbage(app, monkeypatch):
    monkeypatch.undo()
    app.config['GOOGLE_CLIENT_ID'] = 'test'
    try:
        r = app.test_client().post('/api/auth/google', json={'credential': 'khong.phai.ve'})
    finally:
        app.config['GOOGLE_CLIENT_ID'] = ''
    assert r.status_code == 403


def test_names(app, client):
    start(client)
    assert 'Đăng nhập' in say(client, type='name', name='Mây')['error']
    c, name, _ = member(app)
    login(client, uuid.uuid4().hex)
    for bad in ('ab', 'a' * 21, 'a<b>c', 'Admin 1', '   ', 'a_b_c'):
        assert not say(client, type='name', name=bad)['ok']
    assert say(client, type='name', name=name.upper())['error'] == 'Tên này đã có người dùng'
    good = 'Vườn ' + uuid.uuid4().hex[:8]
    assert say(client, type='name', name=f'  {good} ')['ok'] and client.get('/api/state').json['account']['name'] == good


def test_market_moves_goods_and_money(app):
    seller, name, sid = member(app)
    buyer, _, bid = member(app, gold=1000)
    stock(app, sid, [{'crop': 'pumpkin', 'n': 10}])
    assert not say(seller, type='list', crop='pumpkin', amount=5, price=80)['ok']
    assert not say(seller, type='list', crop='pumpkin', amount=5, price=150)['ok']
    assert not say(seller, type='list', crop='pumpkin', amount=11, price=90)['ok']
    assert say(seller, type='list', crop='pumpkin', amount=10, price=90)['ok']
    assert seller.get('/api/state').json['state']['produce']['pumpkin'] == 0
    x = seller.get('/api/market').json['mine'][0]
    assert say(seller, type='purchase', id=x['id'])['error'] == 'Đây là hàng của bạn'
    offers = buyer.get('/api/market?crop=pumpkin').json['offers']
    assert any(o['id'] == x['id'] and o['seller'] == name for o in offers)
    assert not say(buyer, type='unlist', id=x['id'])['ok']
    out = parallel(app, buyer, [{'type': 'purchase', 'id': x['id']}] * 6)
    assert sum(r['ok'] for r in out) == 1
    s = buyer.get('/api/state').json['state']
    assert (s['gold'], s['produce']['pumpkin']) == (100, 10)
    assert not say(seller, type='unlist', id=x['id'])['ok']
    assert seller.get('/api/state').json['news']['sales'] == 855
    out = parallel(app, seller, [{'type': 'collect'}] * 6)
    assert sum(r['ok'] for r in out) == 1
    assert seller.get('/api/state').json['state']['gold'] == 200 + 855
    assert_ledger(app, sid)
    assert_ledger(app, bid)


def test_market_two_buyers_one_item_and_cancel(app):
    seller, _, sid = member(app)
    a, b = member(app, gold=500)[0], member(app, gold=500)[0]
    stock(app, sid, [{'crop': 'carrot', 'n': 20}])
    for _ in range(2):
        say(seller, type='list', crop='carrot', amount=10, price=4)
    one, two = (x['id'] for x in seller.get('/api/market').json['mine'])
    assert [say(c, type='purchase', id=one)['ok'] for c in (a, b)] == [True, False]
    assert say(seller, type='unlist', id=two)['ok'] and not say(b, type='purchase', id=two)['ok']
    assert seller.get('/api/state').json['state']['produce']['carrot'] == 10
    with app.app_context():
        assert db.session.get(Listing, two).status == 'closed'


def test_market_limits(app, client):
    start(client)
    assert 'Đăng nhập' in say(client, type='list', crop='carrot', amount=1, price=4)['error']
    c, _, pid = member(app)
    stock(app, pid, [{'crop': 'carrot', 'n': 20}])
    assert [say(c, type='list', crop='carrot', amount=1, price=4)['ok'] for _ in range(9)] == [True] * 8 + [False]
    assert not say(c, type='list', crop='carrot', amount=0, price=4)['ok']


def test_blind_swap(app, client):
    s = start(client)
    pid = give(app, s, gold=5000)
    kinds = {p['id']: p['def'] for p in s['pots']}
    spare = s['pots'][-1]['id']
    assert not say(client, type='swap', pot=s['pots'][0]['id'])['ok']  # đang đặt trong vườn
    r = say(client, type='swap', pot=spare)
    assert r['ok'] and r['pot']['def'] != kinds[spare] and r['pot']['plus'] == 0
    assert not say(client, type='swap', pot=spare)['ok']
    assert say(client, type='swap', pot=r['pot']['id'])['ok']
    last = say(client, type='buy', n=2, **{'def': 'clay'})['pot']['id']
    assert client.get('/api/state').json['account']['swaps'] == 1
    assert say(client, type='swap', pot=last)['ok']
    assert say(client, type='swap', pot=last - 1)['error'] == 'Hôm nay đã đổi đủ 3 lần'
    with app.app_context():
        assert db.session.scalar(select(func.count()).select_from(SwapPot).where(SwapPot.giver_id == pid)) == 3
        assert db.session.scalar(select(func.count()).select_from(Pot).where(Pot.player_id == pid, Pot.consumed_at.is_(None))) == len(s['pots']) + 2


def test_friends(app):
    (a, an, _), (b, bn, _) = member(app), member(app)
    assert not say(a, type='befriend', name=an)['ok'] and not say(a, type='befriend', name='không có ai')['ok']
    assert say(a, type='befriend', name=bn.lower())['ok']
    assert [x['name'] for x in b.get('/api/friends').json['incoming']] == [an]
    assert b.get('/api/state').json['news']['requests'] == 1
    assert a.get(f'/api/garden?name={bn}').status_code == 404  # chưa là bạn
    say(b, type='befriend', name=an)
    assert [x['name'] for x in a.get('/api/friends').json['friends']] == [bn]
    assert a.get(f'/api/garden?name={bn}').json['name'] == bn
    assert say(b, type='block', name=an)['ok']
    f = a.get('/api/friends').json
    assert not f['friends'] and a.get(f'/api/garden?name={bn}').status_code == 404
    say(a, type='befriend', name=bn)
    assert b.get('/api/friends').json['incoming'] == []  # đã chặn thì không thấy lời mời
    say(b, type='unblock', name=an)
    assert [x['name'] for x in b.get('/api/friends').json['incoming']] == [an]
    say(b, type='unfriend', name=an)
    assert a.get('/api/friends').json['sent'] == []
    assert say(a, type='report', name=bn)['ok'] and not say(a, type='report', name=bn)['ok']


def test_blocked_seller_is_hidden(app):
    (a, an, aid), (b, _, _) = member(app), member(app)
    stock(app, aid, [{'crop': 'carrot', 'n': 1}])
    say(a, type='list', crop='carrot', amount=1, price=3)

    def seen():
        return an in [o['seller'] for o in b.get('/api/market').json['offers']]
    assert seen()
    say(b, type='block', name=an)
    assert not seen()


def test_board(app, client):
    start(client)
    top, name, _ = member(app, level=900, gold=10**14)
    second = member(app, level=899)[0]
    say(top, type='water', slots=[0])  # một hành động bất kỳ để tính lại điểm
    top.get('/api/state')
    second.get('/api/state')
    b = second.get('/api/board').json
    assert b['level']['top'][0]['name'] == name and b['level']['mine'] == 2
    assert b['wealth']['top'][0]['name'] == name and b['pot']['top']
    assert client.get('/api/board').json['level']['mine'] is None  # khách không được xếp hạng
    with app.app_context():
        assert all(db.session.scalar(select(Player).where(Player.name == x['name'])).google_sub for x in b['level']['top'])


def test_public_garden_shows_only_the_garden(app, client):
    s = start(client)
    act(client, type='plant', slots=[0], crop='carrot')
    code = act(client, type='share', on=True).json['account']['code']
    r = app.test_client().get(f'/api/garden?code={code}')
    v = r.json['state']
    assert v['slots'][0]['plant']['crop'] == 'carrot' and v['slots'][0]['pot'] == s['pots'][0]['id']
    assert v['gold'] == v['dust'] == 0 and v['produce'] == {} and len(v['pots']) == 4  # chậu trong kho không lộ
    assert set(r.json) == {'state', 'name', 'value', 'offers', 'hearts', 'heart', 'friend'} and v['extra']['rack'] == [] and 'Set-Cookie' not in r.headers
    act(client, type='share', on=False)
    assert app.test_client().get(f'/api/garden?code={code}').status_code == 404
    assert app.test_client().get('/api/garden').status_code == 404


def test_price_range_is_never_empty():
    for c in social.rules.CROPS:
        low, high = social.price_range(c)
        assert 0 < low <= social.rules.CROPS[c]['price'] <= high


def test_hearts_reward_both_sides_once(app):
    (a, an, aid), (b, bn, bid) = member(app), member(app)
    assert say(a, type='heart', name=bn)['error'] == 'Tiệm này không mở cho khách'
    code = act(b, type='share', on=True).json['account']['code']
    assert a.get(f'/api/garden?code={code}').json['heart'] == 'open'
    out = parallel(app, a, [{'type': 'heart', 'name': bn}] * 5)
    assert sum(r['ok'] for r in out) == 1
    g = a.get(f'/api/garden?code={code}').json
    assert g['heart'] == 'done' and g['hearts'] == 1  # thấy ngay, dù chủ tiệm chưa vào nhận
    assert not say(b, type='heart', name=bn)['ok']
    assert b.get('/api/state').json['news']['hearts'] == 1
    out = parallel(app, b, [{'type': 'thanks'}] * 5)
    assert [r for r in out if r['ok']] == [{'ok': True, 'hearts': 1, 'gold': social.HEART_GOLD}]
    s = b.get('/api/state').json
    assert s['state']['stats']['hearts'] == 1 and s['news']['hearts'] == 0
    assert say(b, type='achieve', id='hearts')['ok']
    assert_ledger(app, aid)
    assert_ledger(app, bid)
    say(b, type='block', name=an)
    with app.app_context():
        db.session.query(Heart).filter_by(giver_id=aid).update({'day': 1})
        db.session.commit()
    assert not say(a, type='heart', name=bn)['ok']  # đã bị chặn


def test_heart_limit_and_guests(app, client):
    start(client)
    names = []
    for _ in range(social.HEARTS_PER_DAY + 1):
        c, n, _ = member(app)
        act(c, type='share', on=True)
        names.append(n)
    assert 'Đăng nhập' in say(client, type='heart', name=names[0])['error']
    a, _, _ = member(app)
    assert [say(a, type='heart', name=n)['ok'] for n in names] == [True] * social.HEARTS_PER_DAY + [False]


def test_old_garden_can_be_visited(app):
    """Vườn chưa được mở lại từ các bản trước, dữ liệu còn thiếu nhiều phần, thì người khác vẫn xem được."""
    old, name, oid = member(app)
    code = act(old, type='share', on=True).json['account']['code']
    c, mine, _ = member(app)
    assert say(old, type='befriend', name=mine)['ok'] and say(c, type='befriend', name=name)['ok']
    for extra in ({}, {'shop': {'served': 3}}, None):
        with app.app_context():
            db.session.get(Player, oid).extra = extra
            db.session.commit()
        for url in (f'garden?code={code}', f'garden?name={name}', f'profile?name={name}', 'board', 'street', 'friends', 'market', 'market/pots'):
            assert c.get(f'/api/{url}').status_code == 200, url
        assert say(c, type='heart', name=name)['ok'] or extra != {}
        say(c, type='aid', name=name, slot=0, how='water')


def test_shop_is_shown_to_visitors(app):
    seller, name, sid = member(app)
    pot = seller.get('/api/state').json['state']['pots'][-1]['id']
    stock(app, sid, [{'crop': 'carrot', 'n': 5}, {'crop': 'carrot.gold', 'n': 1}])
    assert say(seller, type='stand', ix=0, pot=pot)['ok'] and say(seller, type='shelf', ix=0, item='carrot.gold')['ok']
    assert say(seller, type='list', crop='carrot', amount=5, price=4)['ok']
    code = act(seller, type='share', on=True).json['account']['code']
    buyer, _, bid = member(app)
    g = buyer.get(f'/api/garden?code={code}').json
    shop = g['state']['extra']['shop']
    assert shop['stands'][0] == pot and shop['shelves'][0] == 'carrot.gold' and pot in [p['id'] for p in g['state']['pots']]
    assert shop['till'] == 0 and g['state']['extra']['checkin'] == {'day': 0, 'n': 0}  # chuyện riêng của chủ tiệm thì không gửi
    assert [o['seller'] for o in g['offers']] == [name] and say(buyer, type='purchase', id=g['offers'][0]['id'])['ok']
    p = buyer.get(f'/api/profile?name={name}').json
    assert p['showcase'] == [{'def': 'clay', 'plus': 0}] and p['name'] == name and not p['friend']
    assert buyer.get('/api/profile?name=khong co ai').status_code == 404
    say(seller, type='block', name=buyer.get('/api/state').json['account']['name'])
    assert buyer.get(f'/api/profile?name={name}').status_code == 404
    assert not say(seller, type='recycle', pots=[pot])['ok']
    assert say(seller, type='swap', pot=pot)['error'] == 'Chậu đang đặt trong vườn hoặc đã khóa'


def test_delete_account_removes_everything(app):
    (a, an, aid), (b, bn, bid) = member(app, gold=1000), member(app, gold=1000)
    for me, other in ((a, bn), (b, an)):
        say(me, type='befriend', name=other)
    stock(app, aid, [{'crop': 'carrot', 'n': 9}])
    stock(app, bid, [{'crop': 'carrot', 'n': 9}])
    for c in (a, b):
        say(c, type='list', crop='carrot', amount=2, price=4)
    x = b.get('/api/market').json['mine'][0]['id']
    assert say(a, type='purchase', id=x)['ok'] and say(a, type='heart', name=bn)['ok'] and say(b, type='heart', name=an)['ok']
    say(a, type='report', name=bn)
    say(a, type='swap', pot=a.get('/api/state').json['state']['pots'][-1]['id'])
    say(a, type='plant', slots=[0], crop='carrot')
    assert a.post('/api/account/delete', json={}).status_code == 400
    assert a.post('/api/account/delete', json={'confirm': True}).status_code == 200
    assert a.get('/api/state').status_code == 401
    with app.app_context():
        assert db.session.get(Player, aid) is None
        assert not db.session.scalar(select(func.count()).select_from(Relation).where(Relation.other_id == aid))
    assert say(b, type='collect')['ok']  # tiền bán cho người đã xóa vẫn nhận được
    assert b.get('/api/friends').json['friends'] == [] and b.get('/api/state').status_code == 200
    assert_ledger(app, bid)


def test_help_a_friend(app, client):
    """Tưới và bón giúp bạn bè: mỗi cây một người, đúng giới hạn, chỉ bạn bè, không có Gold."""
    (a, an, _), (b, bn, _), (c, cn, _) = member(app), member(app), member(app)
    say(b, type='plant', slots=[0, 1, 2, 3], crop='carrot')
    assert not say(a, type='aid', name=bn, slot=0, how='water')['ok']  # chưa là bạn
    for x, y in ((a, bn), (b, an), (c, bn), (b, cn)):
        say(x, type='befriend', name=y)
    gold = a.get('/api/state').json['state']['gold']
    before = b.get('/api/state').json['state']['slots'][0]['plant']
    assert say(a, type='aid', name=bn, slot=0, how='water')['xp'] == 2
    after = b.get('/api/state').json['state']
    assert after['slots'][0]['plant']['helped'] and after['slots'][0]['plant']['watered']
    assert before['watered'] or after['slots'][0]['plant']['readyAt'] < before['readyAt']
    assert after['extra']['aid']['by'] == {an: {'water': 1, 'feed': 0}}
    assert not say(c, type='aid', name=bn, slot=0, how='water')['ok']  # cây đã có người giúp
    assert not say(a, type='aid', name=bn, slot=1, how='feed')['ok']  # chưa có phân
    assert not say(a, type='aid', name=bn, slot=9, how='water')['ok']
    assert say(a, type='aid', name=bn, slot=1, how='water')['ok'] and say(a, type='aid', name=bn, slot=2, how='water')['ok']
    assert 'một vườn' in say(a, type='aid', name=bn, slot=3, how='water')['error']
    s = a.get('/api/state').json['state']
    assert s['gold'] == gold and s['extra']['ties'] == {bn: 3} and s['extra']['today']['helps'] == {bn: 3}
    assert say(b, type='aidSeen')['ok'] and not say(b, type='aidSeen')['ok']
    assert b.get('/api/state').json['state']['extra']['ties'] == {an: 1}
    shown = a.get(f'/api/garden?name={bn}').json
    assert shown['friend'] and shown['state']['extra']['aid']['by'] == {} and shown['state']['extra']['ties'] == {}
