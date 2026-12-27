// Giữ server và client cùng một bộ luật. Đổi config hoặc luật chơi thì chạy: npm run sync, rồi npm run test:server
import { expect, it } from 'vitest';
import * as C from './config';
import * as G from './game';
import { applyAction, type Action } from './actions';

it('server dùng đúng bảng số trong config.ts', async () => {
  const prize = ({ gold, dust, gems = 0, pot = null }: { gold: number; dust: number; gems?: number; pot?: number | null }) => ({ gold, dust, gems, pot });
  const data = {
    crops: C.CROPS.map(({ id, minutes, seed, price, xp, dust, level, tier }) => ({ id, minutes, seed, price, xp, dust, level, tier })),
    pots: C.POTS.map(({ id, rarity }) => ({ id, rarity })),
    rarities: C.RARITIES.map(({ bonus, recycle }) => ({ bonus, recycle })),
    tiers: C.TIERS.map(({ level, gold }) => ({ level, gold })),
    slotsPerTier: C.SLOTS_PER_TIER, enhance: C.ENHANCE, pityStep: C.PITY_STEP, plusBonus: C.PLUS_BONUS, forge: C.FORGE, starterPots: C.STARTER_POTS,
    fuseFee: C.FUSE_FEE, fuseUpRate: C.FUSE_UP_RATE, fuseDustRefund: C.FUSE_DUST_REFUND,
    waterCut: C.WATER_CUT, commonPotPrice: C.COMMON_POT_PRICE, xpFactor: C.xpToNext(1),
    startGold: C.START_GOLD, startDust: C.START_DUST, startGems: C.START_GEMS, tierGems: C.TIER_GEMS, wheels: C.WHEELS, startSpares: C.START_SPARES,
    orders: C.ORDERS, valueTiers: C.VALUE_TIERS.map(({ value, pct }) => ({ value, pct })), potValues: C.POT_VALUES,
    decor: C.DECOR.map(({ id, price, tier }) => ({ id, price, tier })),
    quests: C.QUESTS.map((pool) => pool.map(({ id, kind, goal, ...x }) => ({ id, kind, goal, ...prize(x) }))), dayOffsetHours: C.DAY_OFFSET_HOURS,
    rackPrice: C.RACK_PRICE, rack: C.RACK, checkin: C.CHECKIN.map(prize), stars: C.STARS, starCut: C.STAR_CUT,
    mutants: C.MUTANTS.map(({ id, rate, times, beauty }) => ({ id, rate, times, beauty })), events: C.EVENTS,
    shop: C.SHOP, awnings: C.AWNINGS.map((x) => x.id), signs: C.SIGNS, hellos: C.HELLOS,
    achievements: C.ACHIEVEMENTS.map(({ id, goals, title }) => ({ id, goals, title })), achPrizes: C.ACH_PRIZES.map(prize), albumPot: C.ALBUM_POT,
    newExtra: G.newExtra(),
  };
  for (const l of [2, 7, 30]) expect(C.xpToNext(l)).toBe(data.xpFactor * l * l);
  await expect(JSON.stringify(data, null, 1) + '\n').toMatchFileSnapshot('../../server/app/balance.json');
});

function rngFrom(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; }

/** Ván chơi ngẫu nhiên, có cả nước đi sai, để Python chơi lại và phải ra đúng kết quả. */
function trace(seed: number, steps: number, boost: { gold: number; dust: number; gems: number; level: number }, stock: number) {
  const pick = rngFrom(seed), roll = rngFrom(seed + 99);
  const s = G.newGame(0);
  Object.assign(s, boost);
  if (stock) s.produce = Object.fromEntries(C.CROPS.flatMap((c) => [[c.id, stock], [`${c.id}.gold`, 2]]));
  let now = 0;
  const one = <T>(v: readonly T[]) => v[Math.floor(pick() * v.length)];
  const log = Array.from({ length: steps }, () => {
    now += Math.floor(pick() * 9 * 60_000) + (pick() < 0.02 ? 5 * 3_600_000 : 0);
    const slot = () => Math.floor(pick() * (s.slots.length + 1));
    const pot = () => (pick() < 0.95 && s.pots.length ? one(s.pots).id : 9999);
    const order = () => (pick() < 0.95 && s.orders.length ? one(s.orders).id : 9999);
    const item = () => one(C.CROPS).id + (pick() < 0.4 ? '.gold' : '');
    const all = s.slots.map((_, i) => i);
    const moves: (() => Action)[] = [
      () => ({ type: 'plant', slots: all, crop: one(C.CROPS).id }), () => ({ type: 'plant', slots: [slot()], crop: one(C.CROPS).id }),
      () => ({ type: 'harvest', slots: all }), () => ({ type: 'harvest', slots: [slot()] }),
      () => ({ type: 'water', slots: [slot(), slot()] }), () => ({ type: 'place', slot: slot(), pot: pot() }), () => ({ type: 'take', slot: slot() }),
      () => ({ type: 'tier' }), () => ({ type: 'stock', item: item(), amount: Math.floor(pick() * 12) - 3 }), () => ({ type: 'stockAll', keep: pick() < 0.7 }),
      () => ({ type: 'buy', def: one(C.POTS.slice(0, 6)).id, n: 1 + Math.floor(pick() * 3) }), () => ({ type: 'buy', def: one(C.POTS.slice(0, 5)).id, n: 1 }), () => ({ type: 'fill' }),
      () => ({ type: 'forge', pot: pot(), fodder: [pot(), pot(), pot()].slice(Math.floor(pick() * 3)) }), () => ({ type: 'forge', pot: pot(), fodder: [pot()] }),
      () => ({ type: 'lock', pot: pot() }), () => ({ type: 'enhance', pot: pot() }), () => ({ type: 'enhance', pot: pot() }),
      () => ({ type: 'fuse', a: pot(), b: pot() }), () => ({ type: 'fuse', a: pot(), b: pot() }), () => ({ type: 'recycle', pots: pick() < 0.5 ? [pot()] : [pot(), pot()] }), () => ({ type: 'wish', wheel: one(['gold', 'gem'] as const), n: one([1, 1, 10, 10, 3]) }),
      () => ({ type: 'decor', def: one(C.DECOR).id }), () => ({ type: 'claim', quest: one(one(C.QUESTS)).id }), () => ({ type: 'claim', quest: one(G.questsOf(s.daily.day)).id }), () => ({ type: 'discard', order: order() }),
      () => ({ type: 'deliver', order: order() }), () => ({ type: 'deliver', order: order() }), () => ({ type: 'deliver', order: order() }),
      () => ({ type: 'rack', ix: Math.floor(pick() * 4) }), () => ({ type: 'checkin' }), () => ({ type: 'achieve', id: one(C.ACHIEVEMENTS).id }), () => ({ type: 'gift' }),
      () => ({ type: 'stand', ix: Math.floor(pick() * 5), pot: pick() < 0.3 ? null : pot() }), () => ({ type: 'shelf', ix: Math.floor(pick() * 5), item: pick() < 0.3 ? null : item() }),
      () => ({ type: 'addStand' }), () => ({ type: 'greet' }), () => ({ type: 'greet' }), () => ({ type: 'stock', item: item(), amount: 1 }),
      () => ({ type: 'look', avatar: pick() < 0.5 ? `crop:${one(C.CROPS).id}` : `pot:${one(C.POTS).id}`, title: pick() < 0.7 ? one(G.titlesOf(s)) : one(C.ACHIEVEMENTS).title,
        awning: one(C.AWNINGS).id, sign: one(C.SIGNS), hello: pick() < 0.9 ? one(C.HELLOS) : 'Xin chào' }),
    ];
    const action = one(moves)();
    const rolls: number[] = [];
    const result = structuredClone(applyAction(s, action, now, () => { const v = roll(); rolls.push(v); return v; }));
    return { now, action, rolls, result, after: [s.gold, s.dust, s.gems, s.level, s.xp, s.tiers, s.pots.length, s.orderSeq, G.gardenValue(s), G.beauty(s), s.extra.shop.till] };
  });
  const { clock, version, nextPotId, ...final } = s;
  return { boost, stock, log, final };
}

it('ván mẫu cho server chơi lại', async () => {
  const traces = [
    trace(1, 700, { gold: 100, dust: 3, gems: 30, level: 1 }, 0),
    trace(2, 1200, { gold: 4_000_000, dust: 9000, gems: 5000, level: 60 }, 80),
    trace(3, 1200, { gold: 90_000, dust: 400, gems: 400, level: 6 }, 40),
  ];
  const seen = new Set(traces.flatMap((t) => t.log.filter((l) => l.result.ok).map((l) => l.action.type)));
  expect(seen.size).toBe(29); // hành động nào cũng có lần thành công
  const text = '[\n' + traces.map((t) => `{"boost":${JSON.stringify(t.boost)},"stock":${t.stock},"final":${JSON.stringify(t.final)},"log":[\n${t.log.map((l) => JSON.stringify(l)).join(',\n')}\n]}`).join(',\n') + '\n]\n';
  await expect(text).toMatchFileSnapshot('../../server/tests/golden.json');
});
