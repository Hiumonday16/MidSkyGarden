"""Chơi lại ván mẫu do bản TypeScript ghi, từng bước phải ra đúng kết quả."""
import json
import random
from itertools import count
from pathlib import Path

import pytest

from app import rules
from app.api import pot_json
from app.models import Player, Pot, Stack

GOLDEN = json.loads((Path(__file__).parent / 'golden.json').read_text(encoding='utf-8'))


def with_ids(p: Player, ids):
    for pot in p.pots:
        if pot.id is None:
            pot.id = next(ids)


@pytest.mark.parametrize('trace', GOLDEN, ids=['mới chơi', 'giàu', 'giữa game', 'chậu hiếm', 'chậu cao cấp', 'dịp Tết'])
def test_matches_typescript(trace):
    p, ids = rules.new_player(), count(1)
    with_ids(p, ids)
    for k, v in trace['boost'].items():
        setattr(p, k, v)
    for d in trace['extra']:
        rules.add_pot(p, d).plus = trace['plus']
    p.extra['week'] = dict(trace['week'])
    with_ids(p, ids)
    if trace['stock']:
        for c in rules.CROPS:
            p.stacks[c] = Stack(item=c, amount=trace['stock'])
            p.stacks[f'{c}.gold'] = Stack(item=f'{c}.gold', amount=2)
    for i, step in enumerate(trace['log']):
        rolls = iter(step['rolls'])
        got = rules.apply(p, step['action'], step['now'], lambda: next(rolls))
        with_ids(p, ids)
        if 'pot' in got:
            got['pot'] = pot_json(got['pot'])
        if 'pots' in got:
            got['pots'] = [pot_json(x) for x in got['pots']]
        assert got == step['result'], (i, step['action'])
        assert next(rolls, None) is None, (i, 'số lần random khác nhau')
        assert [p.gold, p.dust, p.gems, p.level, p.xp, p.tiers, len(rules.live(p)), p.order_seq, rules.garden_value(p),
                rules.beauty(p), p.extra['shop']['till'], p.extra['helpers']['n']] == step['after'], (i, step['action'])
    f = trace['final']
    assert [pot_json(x) for x in rules.live(p)] == f['pots']
    assert {k: s.amount for k, s in p.stacks.items() if s.amount} == {k: n for k, n in f['produce'].items() if n}
    assert rules.discovered(p) == set(f['discovered'])
    assert [(s.pot and s.pot.id, s.crop, s.planted_ms, s.ready_ms, s.watered, rules.used(s), s.rest_ms) for s in p.slots] == [
        (s['pot'], *((s['plant'][k] for k in ('crop', 'plantedAt', 'readyAt', 'watered')) if s['plant'] else (None, None, None, False)),
         (s['plant'] or {}).get('used', []), s.get('rest'))
        for s in f['slots']]
    assert [{'id': o.seq, 'place': o.place, 'items': o.items, 'gold': o.gold, 'xp': o.xp, 'dust': o.dust, 'at': o.arrives_ms}
            for o in rules.open_orders(p)] == f['orders']
    assert {'day': p.daily_day, 'harvest': p.daily_harvest, 'deliver': p.daily_deliver, 'enhance': p.daily_enhance, 'claimed': p.daily_claimed} == f['daily']
    assert {d.definition for d in p.decor} == set(f['decor'])
    assert p.extra == f['extra']
    st = f['stats']
    assert (p.harvests, p.sold, p.gold_earned, p.enhances, p.enhance_fails, p.fusions, p.recycles, p.delivered) == tuple(
        st[k] for k in ('harvests', 'sold', 'goldEarned', 'enhances', 'enhanceFails', 'fusions', 'recycles', 'delivered'))


@pytest.mark.parametrize('plus,safe', [(3, False), (6, True), (9, False), (12, True), (15, False), (15, True)])
def test_published_rates(plus, safe):
    """50.000 lượt đập phải lệch không quá 1 điểm phần trăm so với tỷ lệ công bố; có bảo vệ thì trượt giữ nguyên cấp."""
    p, rng, wins, n, lows = rules.new_player(), random.Random(plus * 10 + safe), 0, 50_000, set()
    pot = p.pots[0]
    pot.id = 1
    p.gold = p.dust = 10**12
    for _ in range(n):
        pot.plus = plus
        got = rules.enhance(p, {'pot': 1, 'safe': safe}, 0, rng.random, 1)
        wins += got['success']
        if not got['success']:
            lows.add(got['plus'])
    assert lows == ({plus} if safe else set(range(max(0, plus - 5), plus + 1)))
    assert p.gold == 10**12 - n * rules.B['enhance'][plus]['gold'] * (1 + rules.B['protect'] * safe)
    assert abs(wins / n - rules.B['enhance'][plus]['rate']) < 0.01


@pytest.mark.parametrize('plus,fodder,rate', [(0, 1, 1), (1, 1, 150 / 163), (3, 2, 300 / 480), (6, 3, 450 / 2550)])
def test_published_forge_rates(plus, fodder, rate):
    p, rng, wins, n = rules.new_player(), random.Random(plus), 0, 20_000
    for _ in range(n):
        p.pots = [Pot(id=i, definition='clay', plus=0, locked=False) for i in range(1, fodder + 2)]
        p.pots[0].plus = plus
        wins += rules.forge(p, {'pot': 1, 'fodder': list(range(2, fodder + 2))}, 0, rng.random, 1)['success']
        assert len(rules.live(p)) == 1
    assert abs(wins / n - rate) < 0.012


@pytest.mark.parametrize('wheel', ['gold', 'gem'])
def test_published_wheel_odds(wheel):
    """50.000 lượt quay lẻ khớp tỷ lệ công bố; phần được bảo đảm chỉ làm bậc cao ra nhiều hơn."""
    w, rng, n = rules.B['wheels'][wheel], random.Random(5), 50_000
    p, got = rules.new_player(), [0] * 5
    p.gold = p.gems = 10**12
    known = p.found
    for _ in range(n):
        p.extra['wish'][wheel] = 0  # bỏ phần bảo đảm để đo đúng tỷ lệ gốc
        p.pots = []
        got[rules.rarity(rules.wish(p, {'wheel': wheel, 'n': 1}, 0, rng.random, 1)['pots'][0])] += 1
    assert len(known) <= len(rules.POTS)
    for hits, odd in zip(got, w['odds']):
        want = n * odd / 10_000
        assert abs(hits - want) <= 4 * want**.5 + 1
