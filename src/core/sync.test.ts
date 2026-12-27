// Giữ server và client cùng một bộ luật. Đổi config hoặc luật chơi thì chạy: npm run sync, rồi npm run test:server
import { expect, it } from 'vitest';
import * as C from './config';
import * as G from './game';
import { applyAction, type Action } from './actions';

it('server dùng đúng bảng số trong config.ts', async () => {
  const prize = ({ gold, dust, gems = 0, pot = null }: { gold: number; dust: number; gems?: number; pot?: number | null }) => ({ gold, dust, gems, pot });
  const data = {
    crops: C.CROPS.map(({ id, minutes, seed, price, xp, dust, level, tier }) => ({ id, minutes, seed, price, xp, dust, level, tier })),
    pots: C.POTS.map(({ id, rarity, power = null }) => ({ id, rarity, power })),
    rarities: C.RARITIES.map(({ bonus, fast, dust, luck, recycle }) => ({ bonus, fast, dust, luck, recycle })),
    tiers: C.TIERS.map(({ level, gold }) => ({ level, gold })),
    slotsPerTier: C.SLOTS_PER_TIER, enhance: C.ENHANCE, pityStep: C.PITY_STEP, plusBonus: C.PLUS_BONUS, wingsPct: C.WINGS_PCT, forge: C.FORGE, starterPots: C.STARTER_POTS,
    fuseFee: C.FUSE_FEE, fuseUp: C.FUSE_UP, fuseSure: C.FUSE_SURE, fuseDustRefund: C.FUSE_DUST_REFUND,
    waterCut: C.WATER_CUT, commonPotPrice: C.COMMON_POT_PRICE, xpFactor: C.xpToNext(1),
    startGold: C.START_GOLD, startDust: C.START_DUST, startGems: C.START_GEMS, tierGems: C.TIER_GEMS, wheels: C.WHEELS, startSpares: C.START_SPARES,
    orders: C.ORDERS, valueTiers: C.VALUE_TIERS.map(({ value, pct }) => ({ value, pct })), potValues: C.POT_VALUES,
    decor: C.DECOR.map(({ id, price, tier }) => ({ id, price, tier })),
    quests: C.QUESTS.map((pool) => pool.map(({ id, kind, goal, ...x }) => ({ id, kind, goal, ...prize(x) }))), dayOffsetHours: C.DAY_OFFSET_HOURS,
    rackPrice: C.RACK_PRICE, rack: C.RACK, checkin: C.CHECKIN.map(prize), stars: C.STARS, starCut: C.STAR_CUT,
    mutants: C.MUTANTS.map(({ id, rate, times, beauty }) => ({ id, rate, times, beauty })), events: C.EVENTS,
    shop: C.SHOP, awnings: C.AWNINGS.map((x) => x.id), signs: C.SIGNS, hellos: C.HELLOS,
    achievements: C.ACHIEVEMENTS.map(({ id, goals, title }) => ({ id, goals, title })), achPrizes: C.ACH_PRIZES.map(prize), albumPot: C.ALBUM_POT,
    featured: C.FEATURED, gemPot: C.GEM_POT, gemCrop: C.GEM_CROP, play: C.PLAY, journey: C.JOURNEY.map((c) => ({ tasks: c.tasks, prize: prize(c.prize) })),
    helpers: C.HELPERS, help: C.HELP,
    newExtra: G.newExtra(),
  };
  for (const l of [2, 7, 30]) expect(C.xpToNext(l)).toBe(data.xpFactor * l * l);
  await expect(JSON.stringify(data, null, 1) + '\n').toMatchFileSnapshot('../../server/app/balance.json');
});

function rngFrom(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; }

/** Các mẫu chậu đã có lần thu hoạch trong ván mẫu. */
const grew = new Set<string>();
/** Ván chơi ngẫu nhiên, có cả nước đi sai, để Python chơi lại và phải ra đúng kết quả. */
function trace(seed: number, steps: number, boost: { gold: number; dust: number; gems: number; level: number }, stock: number, extra: string[] = []) {
  const pick = rngFrom(seed), roll = rngFrom(seed + 99);
  const s = G.newGame(0);
  Object.assign(s, boost);
  for (const def of extra) { s.pots.push({ id: s.nextPotId++, def, plus: 0, fails: 0, locked: false }); if (!s.discovered.includes(def)) s.discovered.push(def); }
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
      () => ({ type: 'water', slots: [slot(), slot()] }), () => ({ type: 'place', slot: slot(), pot: pot() }), () => ({ type: 'take', slot: slot() }), () => ({ type: 'move', from: slot(), to: slot() }), () => ({ type: 'move', from: slot(), to: slot() }),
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
      () => ({ type: 'gemPot', def: one(C.POTS).id }), () => ({ type: 'gemPot', def: one(C.POTS.filter((p) => p.rarity === 3)).id }),
      ...Array(3).fill(() => { const top = s.pots.filter((p) => C.potDef(p.def).rarity === 3 && G.isFree(s, p)); return top.length > 1 ? { type: 'fuse', a: top[0].id, b: top[1].id } : { type: 'gemPot', def: 'stump' }; }) as (() => Action)[],
      // Chậu Thần Thoại được đưa ra vườn, để so khớp cả phép riêng
      ...Array(3).fill(() => { const p = s.pots.find((x) => C.potDef(x.def).rarity === 4 && G.isFree(s, x)), hole = s.slots.findIndex((x) => x.pot === null); return !p ? { type: 'harvest', slots: all } : hole < 0 ? { type: 'take', slot: slot() } : { type: 'place', slot: hole, pot: p.id }; }) as (() => Action)[], () => ({ type: 'gemCrop', crop: one(C.CROPS).id }), () => ({ type: 'gemCrop', crop: one([...G.nextCrops(s), C.CROPS[0]].slice(0, 3)).id }),
      () => ({ type: 'play', score: Math.floor(pick() * 60) - 2 }), () => ({ type: 'chapter' }), () => ({ type: 'chapter' }), () => ({ type: 'dismiss', tier: Math.floor(pick() * 4) }), () => ({ type: 'buyHelper', who: one(C.HELPERS).id }),
      ...Array(4).fill(() => { const h = one(C.HELPERS); return { type: 'hire', who: h.id, tier: Math.floor(pick() * (s.tiers + 1)), crop: h.plant && pick() < 0.95 ? one(C.CROPS.filter((c) => G.cropUnlocked(s, c.id) || pick() < 0.05)).id : null, seeds: h.plant || pick() < 0.05 ? Math.floor(pick() * 90) : 0 }; }) as (() => Action)[],
      () => ({ type: 'look', avatar: pick() < 0.5 ? `crop:${one(C.CROPS).id}` : `pot:${one(C.POTS).id}`, title: pick() < 0.7 ? one(G.titlesOf(s)) : one(C.ACHIEVEMENTS).title,
        awning: one(C.AWNINGS).id, sign: one(C.SIGNS), hello: pick() < 0.9 ? one(C.HELLOS) : 'Xin chào' }),
    ];
    const action = one(moves)();
    if (action.type === 'harvest') for (const ix of action.slots) { const x = s.slots[ix]; if (x?.plant && now >= x.plant.readyAt) grew.add(G.findPot(s, x.pot)!.def); }
    const rolls: number[] = [];
    const result = structuredClone(applyAction(s, action, now, () => { const v = roll(); rolls.push(v); return v; }));
    return { now, action, rolls, result, after: [s.gold, s.dust, s.gems, s.level, s.xp, s.tiers, s.pots.length, s.orderSeq, G.gardenValue(s), G.beauty(s), s.extra.shop.till, s.extra.helpers.n] };
  });
  const { clock, version, nextPotId, ...final } = s;
  return { boost, stock, extra, log, final };
}

/** Mọi loại hành động; thêm loại mới mà quên ghi ở đây thì TypeScript báo lỗi. */
const KINDS: Record<Action['type'], 1> = {
  plant: 1, harvest: 1, water: 1, place: 1, take: 1, move: 1, tier: 1, stock: 1, stockAll: 1, wish: 1, fill: 1, buy: 1, lock: 1, enhance: 1, forge: 1, fuse: 1, recycle: 1, decor: 1, deliver: 1,
  discard: 1, claim: 1, rack: 1, checkin: 1, achieve: 1, gift: 1, stand: 1, shelf: 1, addStand: 1, greet: 1, gemPot: 1, gemCrop: 1, play: 1, chapter: 1, hire: 1, dismiss: 1, buyHelper: 1, look: 1,
};

it('ván mẫu cho server chơi lại', async () => {
  const traces = [
    trace(1, 700, { gold: 100, dust: 3, gems: 30, level: 1 }, 0),
    trace(2, 1200, { gold: 4_000_000, dust: 9000, gems: 90000, level: 60 }, 80),
    trace(3, 1200, { gold: 90_000, dust: 400, gems: 400, level: 6 }, 40),
    trace(4, 600, { gold: 900_000, dust: 900, gems: 9000, level: 60 }, 20, ['rainbow', 'angel', 'rainbow', 'angel', 'stump', 'stump', 'neon', 'neon', 'lava', 'lava', 'frost']),
  ];
  const seen = new Set(traces.flatMap((t) => t.log.filter((l) => l.result.ok).map((l) => l.action.type)));
  expect([...grew]).toEqual(expect.arrayContaining(['rainbow', 'angel', 'stump', 'lava'])); // phép riêng của chậu Thần Thoại có được so khớp
  const all = Object.keys(KINDS);
  expect(all.filter((k) => !seen.has(k as Action['type']))).toEqual([]); // hành động nào cũng có lần thành công
  const text = '[\n' + traces.map((t) => `{"boost":${JSON.stringify(t.boost)},"stock":${t.stock},"extra":${JSON.stringify(t.extra)},"final":${JSON.stringify(t.final)},"log":[\n${t.log.map((l) => JSON.stringify(l)).join(',\n')}\n]}`).join(',\n') + '\n]\n';
  await expect(text).toMatchFileSnapshot('../../server/tests/golden.json');
});
