"""M20: ngồi cùng vườn, thư của khách quen, phong bao Tết."""
import pytest

from app import api, rules
from app.models import Player

HALF = lambda: 0.5  # noqa: E731
MIN, DAY = 60_000, 86_400_000
T0 = 20_000 * DAY


def garden(now=T0) -> Player:
    p = rules.new_player()
    rules.tick(p, now, HALF)
    return p


def go(p, now, speed=1, **a):
    return rules.apply(p, a, now, HALF, speed)


def test_sit_needs_real_time():
    p = garden()
    assert not go(p, T0, type='rise')['ok']
    go(p, T0, type='sit')
    assert go(p, T0 + 25 * MIN - 1, type='rise') == {'ok': True, 'done': False, 'gold': 0, 'dust': 0, 'item': None}
    assert not go(p, T0 + 25 * MIN, type='rise')['ok']  # đứng dậy sớm thì phải ngồi lại từ đầu
    go(p, T0, type='sit')
    gold = p.gold
    assert go(p, T0 + 25 * MIN, type='rise')['done'] and p.gold == gold + rules.SIT['gold']


def test_sit_prize_cap_and_marks():
    p, now = garden(), T0
    crops = [(s.crop, s.ready_ms) for s in p.slots]
    for i in range(6):
        go(p, now, type='sit')
        now += 25 * MIN
        r = go(p, now, type='rise')
        assert r['done'] and bool(r['gold']) == (i < rules.SIT['perDay']) and r['item'] == ('hat' if i == 3 else None)
    assert p.extra['ground']['owned'] == {'hat': 1} and p.extra['sit'] == {'from': 0, 'n': 6}
    assert crops == [(s.crop, s.ready_ms) for s in p.slots]


def test_sit_follows_game_speed():
    p = garden()
    go(p, T0, 10, type='sit')
    assert go(p, T0 + 150_000, 10, type='rise')['done']


def test_old_garden_without_new_fields():
    p = garden()
    for k in ('sit', 'folk', 'tet'):
        del p.extra[k]
    del p.extra['today']['sits']
    assert go(p, T0, type='sit')['ok'] and go(p, T0 + 25 * MIN, type='rise')['done']


def test_letters():
    p = garden()
    assert [rules.folk_of(i) for i in (5, 6, 8, 1)] == ['bear', 'owl', 'rabbit', None]
    assert not go(p, T0, type='letter', who='bear')['ok']
    p.extra['folk'] = {'bear': {'n': 6, 'read': 0}}
    assert go(p, T0, type='letter', who='bear')['gold'] == 40 and go(p, T0, type='letter', who='bear')['gold'] == 60
    assert not go(p, T0, type='letter', who='bear')['ok']
    p.extra['folk']['bear']['n'] = 999
    assert sum(go(p, T0, type='letter', who='bear')['ok'] for _ in range(9)) == 3
    with pytest.raises(rules.BadRequest):
        go(p, T0, type='letter', who='fox')


def test_delivering_makes_friends():
    p = garden()
    o = rules.open_orders(p)[0]
    o.seq = 5  # đơn của Gấu Nâu
    for i in o.items:
        rules.add_item(p, i['crop'], i['n'])
    assert go(p, T0, type='deliver', order=5)['ok'] and p.extra['folk'] == {'bear': {'n': 1, 'read': 0}}


def test_tet_window():
    first = rules.TET['from'] * DAY  # 7 giờ sáng ở Việt Nam
    p = garden(first - 2 * DAY)
    assert not go(p, first - DAY, type='tet')['ok']
    assert go(p, first, type='tet')['ok'] and not go(p, first + DAY, type='tet')['ok']
    got = [go(p, first + 8 * DAY, type='tet') for _ in range(4)]
    assert [x['item'] for x in got] == [None, None, None, 'pole'] and p.extra['bag']['goldTicket'] == 2
    assert not go(p, first + 9 * DAY, type='tet')['ok'] and not go(garden(first + 16 * DAY), first + 16 * DAY, type='tet')['ok']


def test_visitor_sees_no_private_fields(app, client):
    client.post('/api/auth/guest', json={})
    client.post('/api/actions', json={'type': 'sit'}, headers={'Idempotency-Key': 'ngoi-xuong-1'})
    x = client.get('/api/state').json['state']['extra']
    assert abs(x['sit']['from'] - api.now_ms()) < 60_000
