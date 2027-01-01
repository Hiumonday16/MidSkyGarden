// Giữ server và client cùng một bộ luật. Đổi config hoặc luật chơi thì chạy: npm run sync, rồi npm run test:server
import { expect, it } from 'vitest';
import * as C from './config';
import * as G from './game';
import { applyAction, type Action } from './actions';

it('server dùng đúng bảng số trong config.ts', async () => {
  const prize = ({ gold, dust, gems = 0, pot = null, bag = {} }: { gold: number; dust: number; gems?: number; pot?: number | null; bag?: C.Bag }) => ({ gold, dust, gems, pot, bag });
  const data = {
    crops: C.CROPS.map(({ id, minutes, seed, price, xp, dust, level, tier, group, season = null }) => ({ id, minutes, seed, price, xp, dust, level, tier, group, season })),
    pots: C.POTS.map(({ id, rarity, power = null, group = null, knack = null, season = null }) => ({ id, rarity, power, group, knack, season })),
    rarities: C.RARITIES.map(({ bonus, fast, fit, dust, luck, recycle }) => ({ bonus, fast, fit, dust, luck, recycle })),
    tiers: C.TIERS.map(({ level, gold }) => ({ level, gold })),
    slotsPerTier: C.SLOTS_PER_TIER, enhance: C.ENHANCE, protect: C.PROTECT, drop: C.DROP, traits: Object.fromEntries(Object.entries(C.TRAITS).map(([k, { pct }]) => [k, { pct }])), traitFrom: C.TRAIT_FROM, traitCost: C.TRAIT_COST, plusBonus: C.PLUS_BONUS, wingsPct: C.WINGS_PCT, forge: C.FORGE, starterPots: C.STARTER_POTS,
    fuseFee: C.FUSE_FEE, fuseUp: C.FUSE_UP, fuseSure: C.FUSE_SURE, fuseDustRefund: C.FUSE_DUST_REFUND,
    waterCut: C.WATER_CUT, commonPotPrice: C.COMMON_POT_PRICE, xpFactor: C.xpToNext(1),
    startGold: C.START_GOLD, startDust: C.START_DUST, startGems: C.START_GEMS, tierGems: C.TIER_GEMS, wheels: C.WHEELS, startSpares: C.START_SPARES,
    orders: C.ORDERS, valueTiers: C.VALUE_TIERS.map(({ value, pct }) => ({ value, pct })), potValues: C.POT_VALUES,
    decor: C.DECOR.map(({ id, price, tier }) => ({ id, price, tier })),
    quests: C.QUESTS.map((pool) => pool.map(({ id, kind, goal, ...x }) => ({ id, kind, goal, ...prize(x) }))), dayOffsetHours: C.DAY_OFFSET_HOURS,
    rackPrice: C.RACK_PRICE, rack: C.RACK, checkin: C.CHECKIN.map(prize), stars: C.STARS, starCut: C.STAR_CUT,
    mutants: C.MUTANTS.map(({ id, rate, times, beauty }) => ({ id, rate, times, beauty })), events: C.EVENTS,
    shop: C.SHOP, awnings: C.AWNINGS.map(({ id, rank = 0, crown = false }) => ({ id, rank, crown })), streetTitle: C.STREET_TITLE, signs: C.SIGNS, hellos: C.HELLOS,
    achievements: C.ACHIEVEMENTS.map(({ id, goals, title }) => ({ id, goals, title })), achPrizes: C.ACH_PRIZES.map(prize), albumPot: C.ALBUM_POT, albums: C.ALBUMS.map(({ id, pots, prize: p }) => ({ id, pots, prize: prize(p) })),
    featured: C.FEATURED, gemPot: C.GEM_POT, gemCrop: C.GEM_CROP, play: C.PLAY, journey: C.JOURNEY.map((c) => ({ tasks: c.tasks, prize: prize(c.prize), xpPct: c.xpPct })),
    helpers: C.HELPERS, help: C.HELP,
    cutCap: C.CUT_CAP, seasonPct: C.SEASON_PCT, knacks: Object.fromEntries(Object.entries(C.KNACKS).map(([k, { pct }]) => [k, { pct }])), eggEvery: C.EGG_EVERY,
    dayChest: prize(C.DAY_CHEST), weekTasks: C.WEEK_TASKS, weekChest: prize(C.WEEK_CHEST), comeback: { days: C.COMEBACK.days, prize: prize(C.COMEBACK.prize) },
    boosts: C.BOOSTS, compostWorth: C.COMPOST_WORTH, aid: C.AID, digRest: C.DIG_REST, weather: C.WEATHER, dayEnds: C.DAY_ENDS,
    ground: C.GROUND.map(({ name: _, ...g }) => g), spots: C.SPOTS, green: { ...C.GREEN, levels: C.GREEN.levels.map(({ name: _, ...l }) => l) }, styles: C.STYLES.map(({ name: _, ...x }) => x), pals: C.PALS,
    newExtra: G.newExtra(), guests: C.GUESTS.length, sit: C.SIT, folk: { ...C.FOLK, prizes: C.FOLK.prizes.map(prize) }, tet: { ...C.TET, prizes: C.TET.prizes.map(prize) },
  };
  for (const l of [2, 7, 30]) expect(C.xpToNext(l)).toBe(data.xpFactor * l * l);
  await expect(JSON.stringify(data, null, 1) + '\n').toMatchFileSnapshot('../../server/app/balance.json');
});

function rngFrom(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; }

/** Các mẫu chậu đã có lần thu hoạch trong ván mẫu. */
const grew = new Set<string>();
/** Ván chơi ngẫu nhiên, có cả nước đi sai, để Python chơi lại và phải ra đúng kết quả. */
function trace(seed: number, steps: number, boost: { gold: number; dust: number; gems: number; level: number }, stock: number, extra: string[] = [], plus = 0, week: G.Extra['week'] = { id: 0, start: [0, 0, 0, 0, 0], done: false }, pace = 9, start = 0) {
  const pick = rngFrom(seed), roll = rngFrom(seed + 99);
  const s = G.newGame(start);
  Object.assign(s, boost);
  for (const def of extra) { s.pots.push({ id: s.nextPotId++, def, plus, locked: false }); if (!s.discovered.includes(def)) s.discovered.push(def); }
  s.extra.week = structuredClone(week);
  if (stock) s.produce = Object.fromEntries(C.CROPS.flatMap((c) => [[c.id, stock], [`${c.id}.gold`, 2]]));
  let now = start;
  const one = <T>(v: readonly T[]) => v[Math.floor(pick() * v.length)];
  const log = Array.from({ length: steps }, () => {
    now += Math.floor(pick() * pace * 60_000) + (pick() < 0.02 ? 5 * 3_600_000 : 0) + (pick() < 0.002 ? 8 * 86_400_000 : 0);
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
      () => ({ type: 'forge', pot: pot(), fodder: [pot(), pot(), pot()].slice(Math.floor(pick() * 3)) }), () => ({ type: 'forge', pot: pot(), fodder: [pot()], safe: true }),
      () => ({ type: 'lock', pot: pot() }), () => ({ type: 'enhance', pot: pot(), safe: true }), () => ({ type: 'enhance', pot: pot() }),
      () => ({ type: 'fuse', a: pot(), b: pot() }), () => ({ type: 'fuse', a: pot(), b: pot() }), () => ({ type: 'recycle', pots: pick() < 0.5 ? [pot()] : [pot(), pot()] }), () => ({ type: 'wish', wheel: one(['gold', 'gem'] as const), n: one([1, 1, 10, 10, 3]) }),
      () => ({ type: 'decor', def: one(C.DECOR).id }), () => ({ type: 'claim', quest: one(one(C.QUESTS)).id }), () => ({ type: 'claim', quest: one(G.questsOf(s.daily.day)).id }), () => ({ type: 'discard', order: order() }),
      () => ({ type: 'deliver', order: order() }), () => ({ type: 'deliver', order: order() }), () => ({ type: 'deliver', order: order() }),
      () => ({ type: 'rack', ix: Math.floor(pick() * 4) }), () => ({ type: 'checkin' }), () => ({ type: 'achieve', id: one(C.ACHIEVEMENTS).id }), () => ({ type: 'gift' }), () => ({ type: 'album', id: one(C.ALBUMS).id }), () => ({ type: 'album', id: (C.ALBUMS.find((x) => G.albumReady(s, x.id)) ?? one(C.ALBUMS)).id }),
      () => ({ type: 'stand', ix: Math.floor(pick() * 5), pot: pick() < 0.3 ? null : pot() }), () => ({ type: 'shelf', ix: Math.floor(pick() * 5), item: pick() < 0.3 ? null : item() }),
      () => ({ type: 'addStand' }), () => ({ type: 'auto', on: pick() < 0.6 }), () => ({ type: 'greet' }), () => ({ type: 'greet' }), () => ({ type: 'stock', item: item(), amount: 1 }),
      () => ({ type: 'gemPot', def: one(C.POTS).id }), () => ({ type: 'gemPot', def: one(C.POTS.filter((p) => p.rarity === 3)).id }),
      ...Array(3).fill(() => { const top = s.pots.filter((p) => C.potDef(p.def).rarity === 3 && G.isFree(s, p)); return top.length > 1 ? { type: 'fuse', a: top[0].id, b: top[1].id } : { type: 'gemPot', def: 'stump' }; }) as (() => Action)[],
      // Chậu Thần Thoại được đưa ra vườn, để so khớp cả phép riêng
      ...Array(3).fill(() => { const p = s.pots.find((x) => C.potDef(x.def).rarity === 4 && G.isFree(s, x)), hole = s.slots.findIndex((x) => x.pot === null); return !p ? { type: 'harvest', slots: all } : hole < 0 ? { type: 'take', slot: slot() } : { type: 'place', slot: hole, pot: p.id }; }) as (() => Action)[], () => ({ type: 'gemCrop', crop: one(C.CROPS).id }), () => ({ type: 'gemCrop', crop: one([...G.nextCrops(s), C.CROPS[0]].slice(0, 3)).id }),
      () => ({ type: 'play', score: Math.floor(pick() * 60) - 2 }), () => ({ type: 'chapter' }), () => ({ type: 'chapter' }), () => ({ type: 'dismiss', tier: Math.floor(pick() * 4) }), () => ({ type: 'buyHelper', who: one(C.HELPERS).id }),
      ...Array(4).fill(() => { const h = one(C.HELPERS); return { type: 'hire', who: h.id, tier: Math.floor(pick() * (s.tiers + 1)), crop: h.plant && pick() < 0.95 ? one(C.CROPS.filter((c) => G.cropUnlocked(s, c.id) || pick() < 0.05)).id : null, seeds: h.plant || pick() < 0.05 ? Math.floor(pick() * 40) : 0 }; }) as (() => Action)[],
      ...Array(pace < 9 ? 14 : 0).fill(() => { // làm cho xong nhiệm vụ hôm nay, để có lần mở rương
        const left = G.questsOf(s.daily.day).filter((x) => !s.daily.claimed.includes(x.id)), q = one(left);
        if (!q) return { type: 'chest' };
        if (G.questDone(s, q) >= q.goal) return { type: 'claim', quest: q.id };
        const twin = s.pots.filter((p) => G.isFree(s, p) && C.potDef(p.def).rarity === 0);
        switch (q.kind) {
          case 'harvest': return pick() < 0.5 ? { type: 'harvest', slots: all } : { type: 'plant', slots: all, crop: 'carrot' };
          case 'water': return pick() < 0.5 ? { type: 'water', slots: all } : { type: 'plant', slots: all, crop: 'corn' };
          case 'deliver': { const o = s.orders.find((x) => G.canDeliver(s, x, now)); return o ? { type: 'deliver', order: o.id } : pick() < 0.5 ? { type: 'harvest', slots: all } : { type: 'plant', slots: all, crop: G.suggest(s, now, 60).crop }; }
          case 'greet': return pick() < 0.5 ? { type: 'greet' } : { type: 'stockAll', keep: false };
          case 'enhance': return { type: 'enhance', pot: pot() };
          default: return twin.length > 1 ? { type: 'fuse', a: twin[0].id, b: twin[1].id } : { type: 'buy', def: 'clay', n: 2 };
        }
      }) as (() => Action)[],
      () => ({ type: 'dig', slot: slot() }), () => ({ type: 'boost', item: one(['compost', 'silt', 'sundial'] as const), slot: slot() }), () => ({ type: 'boost', item: 'sundial', slot: slot(), n: 3 }),
      () => ({ type: 'brew', crop: one(C.CROPS).id, n: Math.floor(pick() * 40) }), ...Array(3).fill(() => { const q = G.questsOf(s.daily.day).find((x) => !s.daily.claimed.includes(x.id) && G.questDone(s, x) >= x.goal); return q ? { type: 'claim', quest: q.id } : { type: 'chest' }; }) as (() => Action)[], () => ({ type: 'weekly' }), () => ({ type: 'comeback' }),
      ...Array(2).fill(() => ({ type: 'trait', pot: (s.pots.find((p) => p.plus >= 14 && pick() < 0.6)?.id ?? pot()), trait: one(['golden', 'aroma', 'spirit'] as const) })) as (() => Action)[],
      () => ({ type: 'tidy', spot: Math.floor(pick() * 7) - 1 }), () => ({ type: 'ground', id: one(C.GROUND).id }), () => ({ type: 'ground', id: C.GROUND[0].id }),
      ...Array(2).fill(() => ({ type: 'lay', spot: Math.floor(pick() * (s.tiers * C.SPOTS + 1)), id: pick() < 0.2 ? null : one([...Object.keys(s.extra.ground.owned), 'hat']) })) as (() => Action)[],
      () => ({ type: 'shift', from: Number(Object.keys(s.extra.ground.placed)[0] ?? 0), to: Math.floor(pick() * (s.tiers * C.SPOTS + 1)) }),
      () => ({ type: 'style', id: one(C.STYLES).id }), () => { const x = one(C.STYLES); return { type: 'wear', slot: x.slot, id: pick() < 0.2 ? null : x.id }; },
      () => ({ type: 'treat', who: one(C.HELPERS).id, crop: (C.CROPS.filter((c) => (s.produce[c.id] ?? 0) >= C.PALS.n)[0] ?? one(C.CROPS)).id }), () => ({ type: 'aim', def: one(C.POTS.filter((p) => p.rarity > 1)).id }), () => ({ type: 'wish', wheel: one(['gold', 'gem'] as const), n: 1, ticket: true }),
      () => { const hot = s.pots.find((p) => p.plus > 9 && p.plus < 16); return { type: 'enhance', pot: hot?.id ?? pot(), safe: pick() < 0.5 }; },
      () => ({ type: 'sit' }), () => ({ type: s.extra.sit.from && now - s.extra.sit.from < G.SIT_MS && pick() < 0.8 ? 'greet' : 'rise' }), () => ({ type: 'rise' }),
      () => { const who = Object.keys(C.FOLK.who).find((k) => G.lettersOf(s, k) > 0); return start && who ? { type: 'letter', who } : { type: 'letter', who: 'bear' }; }, () => ({ type: 'tet' }),
      () => { const c = C.CROPS.find((x) => (s.produce[x.id] ?? 0) * x.price >= G.compostNeed(s)) ?? C.CROPS[0]; return { type: 'brew', crop: c.id, n: s.produce[c.id] ?? 1 }; },
      ...Array(start ? 6 : 0).fill(() => { const o = s.orders.find((x) => G.canDeliver(s, x, now)); return o ? { type: 'deliver', order: o.id } : { type: 'harvest', slots: all }; }) as (() => Action)[],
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
  return { boost, stock, extra, plus, week, log, final };
}

/** Mọi loại hành động; thêm loại mới mà quên ghi ở đây thì TypeScript báo lỗi. */
const KINDS: Record<Action['type'], 1> = {
  plant: 1, harvest: 1, water: 1, place: 1, take: 1, move: 1, tier: 1, stock: 1, stockAll: 1, auto: 1, wish: 1, fill: 1, buy: 1, lock: 1, enhance: 1, forge: 1, fuse: 1, recycle: 1, decor: 1, deliver: 1,
  discard: 1, claim: 1, rack: 1, checkin: 1, achieve: 1, album: 1, gift: 1, stand: 1, shelf: 1, addStand: 1, greet: 1, gemPot: 1, gemCrop: 1, play: 1, chapter: 1, hire: 1, dismiss: 1, buyHelper: 1, look: 1,
  dig: 1, boost: 1, brew: 1, trait: 1, aim: 1, chest: 1, weekly: 1, comeback: 1, tidy: 1, ground: 1, lay: 1, shift: 1, style: 1, wear: 1, treat: 1, sit: 1, rise: 1, letter: 1, tet: 1,
};

it('ván mẫu cho server chơi lại', async () => {
  const traces = [
    trace(1, 700, { gold: 100, dust: 3, gems: 30, level: 1 }, 0),
    trace(2, 1200, { gold: 4_000_000, dust: 9000, gems: 90000, level: 60 }, 80),
    trace(3, 1200, { gold: 90_000, dust: 400, gems: 400, level: 6 }, 40),
    trace(6, 600, { gold: 900_000, dust: 900, gems: 9000, level: 60 }, 20, ['rainbow', 'angel', 'rainbow', 'angel', 'stump', 'stump', 'neon', 'neon', 'lava', 'lava', 'frost', 'dragonfairy', 'pavilion', 'candy']),
    trace(5, 1500, { gold: 9_000_000, dust: 90_000, gems: 9000, level: 60 }, 60, ['dragonfairy', 'neon', 'aquarium', 'candy', 'bronze', 'woodblock', 'coracle', 'indigo', 'angel'], 14, { id: 0, start: [-150, -12, -250, -10, -6], done: false }, 1.5),
    trace(8, 900, { gold: 50_000, dust: 100, gems: 100, level: 12 }, 400, [], 0, undefined, 30, C.TET.from * 86_400_000),
  ];
  const seen = new Set(traces.flatMap((t) => t.log.filter((l) => l.result.ok).map((l) => l.action.type)));
  expect([...grew]).toEqual(expect.arrayContaining(['rainbow', 'angel', 'stump', 'lava'])); // phép riêng của chậu Thần Thoại có được so khớp
  const all = Object.keys(KINDS);
  expect(all.filter((k) => !seen.has(k as Action['type']))).toEqual([]); // hành động nào cũng có lần thành công
  const text = '[\n' + traces.map((t) => `{"boost":${JSON.stringify(t.boost)},"stock":${t.stock},"extra":${JSON.stringify(t.extra)},"plus":${t.plus},"week":${JSON.stringify(t.week)},"final":${JSON.stringify(t.final)},"log":[\n${t.log.map((l) => JSON.stringify(l)).join(',\n')}\n]}`).join(',\n') + '\n]\n';
  await expect(text).toMatchFileSnapshot('../../server/tests/golden.json');
});
