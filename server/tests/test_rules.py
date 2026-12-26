"""Chơi lại ván mẫu do bản TypeScript ghi, từng bước phải ra đúng kết quả."""
import json
import random
from itertools import count
from pathlib import Path

import pytest

from app import rules
from app.api import pot_json
from app.models import Player

GOLDEN = json.loads((Path(__file__).parent / 'golden.json').read_text(encoding='utf-8'))


def with_ids(p: Player, ids):
    for pot in p.pots:
        if pot.id is None:
            pot.id = next(ids)


@pytest.mark.parametrize('trace', GOLDEN, ids=['mới chơi', 'giàu', 'giữa game'])
def test_matches_typescript(trace):
    p, ids = rules.new_player(), count(1)
    with_ids(p, ids)
    for k, v in trace['boost'].items():
        setattr(p, k, v)
    for i, step in enumerate(trace['log']):
        rolls = iter(step['rolls'])
        got = rules.apply(p, step['action'], step['now'], lambda: next(rolls))
        with_ids(p, ids)
        if 'pot' in got:
            got['pot'] = pot_json(got['pot'])
        assert got == step['result'], (i, step['action'])
        assert next(rolls, None) is None, (i, 'số lần random khác nhau')
        assert [p.gold, p.dust, p.level, p.xp, p.tiers, len(rules.live(p)), p.order_seq, rules.garden_value(p)] == step['after'], (i, step['action'])
    f = trace['final']
    assert [pot_json(x) for x in rules.live(p)] == f['pots']
    assert {k: s.amount for k, s in p.stacks.items() if s.amount} == {k: n for k, n in f['produce'].items() if n}
    assert rules.discovered(p) == set(f['discovered'])
    assert [(s.pot and s.pot.id, s.crop, s.planted_ms, s.ready_ms, s.watered) for s in p.slots] == [
        (s['pot'], *((s['plant'][k] for k in ('crop', 'plantedAt', 'readyAt', 'watered')) if s['plant'] else (None, None, None, False)))
        for s in f['slots']]
    assert [{'id': o.seq, 'place': o.place, 'items': o.items, 'gold': o.gold, 'xp': o.xp, 'dust': o.dust, 'at': o.arrives_ms}
            for o in rules.open_orders(p)] == f['orders']
    assert {'day': p.daily_day, 'harvest': p.daily_harvest, 'deliver': p.daily_deliver, 'claimed': p.daily_claimed} == f['daily']
    assert {d.definition for d in p.decor} == set(f['decor'])
    st = f['stats']
    assert (p.harvests, p.sold, p.gold_earned, p.enhances, p.enhance_fails, p.fusions, p.recycles, p.delivered) == tuple(
        st[k] for k in ('harvests', 'sold', 'goldEarned', 'enhances', 'enhanceFails', 'fusions', 'recycles', 'delivered'))


@pytest.mark.parametrize('plus,fails', [(3, 0), (4, 0), (5, 0), (6, 0), (6, 3)])
def test_published_rates(plus, fails):
    """100.000 lượt đập phải lệch không quá 1 điểm phần trăm so với tỷ lệ công bố."""
    p, rng, wins, n = rules.new_player(), random.Random(plus * 10 + fails), 0, 100_000
    pot = p.pots[0]
    pot.id = 1
    p.gold = p.dust = 10**12
    rate = rules.B['enhance'][plus]['rate'] + fails * rules.B['pityStep']
    for _ in range(n):
        pot.plus, pot.fails = plus, fails
        wins += rules.enhance(p, {'pot': 1}, 0, rng.random, 1)['success']
    assert abs(wins / n - rate) < 0.01
