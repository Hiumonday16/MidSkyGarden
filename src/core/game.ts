// Luật chơi thuần: không đụng DOM, không tự lấy giờ hay random, để sau này chuyển lên server.
import {
  COMMON_POT_PRICE, CROPS, DAY_OFFSET_HOURS, DECOR, DEFAULT_SPEED, ENHANCE, FORGE, FUSE_DUST_REFUND, FUSE_FEE, FUSE_UP_RATE,
  MAX_PLUS, ORDERS, PITY_STEP, PLUS_BONUS, POTS, POT_VALUES, QUESTS, RARITIES, SLOTS_PER_TIER, STARTER_POTS, START_DUST,
  START_SPARES, START_GOLD, TIERS, VALUE_TIERS, WATER_CUT, cropDef, decorDef, potDef, xpToNext,
} from './config';

export const SAVE_VERSION = 2;

export interface Pot { id: number; def: string; plus: number; fails: number; locked: boolean }
export interface Plant { crop: string; plantedAt: number; readyAt: number; watered: boolean }
export interface Slot { pot: number | null; plant: Plant | null }
export interface Stats {
  startedAt: number; harvests: number; sold: number; goldEarned: number;
  enhances: number; enhanceFails: number; fusions: number; recycles: number; delivered: number;
}
export interface OrderItem { crop: string; n: number }
/** place 0–2 là đơn thường, 3 là đơn đặc biệt. Trước giờ `at` thì khách chưa tới. */
export interface Order { id: number; place: number; items: OrderItem[]; gold: number; xp: number; dust: number; at: number }
export interface Daily { day: number; harvest: number; deliver: number; enhance: number; claimed: string[] }
export interface GameState {
  version: number;
  gold: number; dust: number; level: number; xp: number; tiers: number;
  nextPotId: number;
  pots: Pot[];
  slots: Slot[];
  produce: Record<string, number>;
  discovered: string[];
  orders: Order[]; orderSeq: number;
  daily: Daily;
  decor: string[];
  clock: { virt: number; real: number; speed: number };
  stats: Stats;
}

export type Rng = () => number;
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

export function newGame(realNow: number): GameState {
  const starters = POTS.slice(0, STARTER_POTS);
  const pots = [...starters.map((p) => p.id), ...START_SPARES].map((def, i) => ({ id: i + 1, def, plus: 0, fails: 0, locked: false }));
  return {
    version: SAVE_VERSION,
    gold: START_GOLD, dust: START_DUST, level: 1, xp: 0, tiers: 1,
    nextPotId: pots.length + 1,
    pots,
    slots: Array.from({ length: SLOTS_PER_TIER }, (_, i) => ({ pot: i < starters.length ? pots[i].id : null, plant: null })),
    produce: {},
    discovered: starters.map((p) => p.id),
    orders: [], orderSeq: 0,
    daily: { day: 0, harvest: 0, deliver: 0, enhance: 0, claimed: [] },
    decor: [],
    clock: { virt: realNow, real: realNow, speed: DEFAULT_SPEED },
    stats: { startedAt: realNow, harvests: 0, sold: 0, goldEarned: 0, enhances: 0, enhanceFails: 0, fusions: 0, recycles: 0, delivered: 0 },
  };
}

// ---- Thời gian ----
/** Giờ trong game. Đồng hồ máy bị chỉnh lùi thì thời gian đứng yên chứ không chạy ngược. */
export const gameNow = (s: GameState, realNow: number) =>
  s.clock.virt + Math.max(0, realNow - s.clock.real) * s.clock.speed;

export function setSpeed(s: GameState, realNow: number, speed: number) {
  s.clock = { virt: gameNow(s, realNow), real: realNow, speed };
}

// ---- Truy vấn ----
export const findPot = (s: GameState, id: number | null) => s.pots.find((p) => p.id === id);
export const isPlaced = (s: GameState, potId: number) => s.slots.some((x) => x.pot === potId);
export const isFree = (s: GameState, p: Pot) => !p.locked && !isPlaced(s, p.id);
export const potBonus = (p: Pot) => RARITIES[potDef(p.def).rarity].bonus + p.plus * PLUS_BONUS;
export const cropUnlocked = (s: GameState, id: string) => {
  const c = cropDef(id);
  return s.level >= c.level && s.tiers >= c.tier;
};
/** Hết sạch Gold thì cà rốt miễn phí, để không ai bị kẹt. */
export const seedCost = (s: GameState, id: string) => {
  const c = cropDef(id);
  return id === CROPS[0].id && s.gold < c.seed ? 0 : c.seed;
};
export const enhanceRate = (p: Pot) =>
  p.plus >= MAX_PLUS ? 0 : Math.min(1, ENHANCE[p.plus].rate * (1 + p.fails * PITY_STEP));

/** Số lần đập nhiều nhất để chắc chắn lên cấp kế tiếp, tính cả lần này. */
export function triesToSure(p: Pot) {
  let n = 1;
  for (let f = p.fails; enhanceRate({ ...p, fails: f }) < 0.9999; f++) n++;
  return n;
}

export type Stage = 'empty' | 'sprout' | 'young' | 'budding' | 'ready';
export function plantStage(plant: Plant | null, now: number): Stage {
  if (!plant) return 'empty';
  if (now >= plant.readyAt) return 'ready';
  const t = plantProgress(plant, now);
  return t < 1 / 3 ? 'sprout' : t < 2 / 3 ? 'young' : 'budding';
}
export const plantProgress = (p: Plant, now: number) =>
  Math.min(1, Math.max(0, (now - p.plantedAt) / (p.readyAt - p.plantedAt)));

// ---- Vườn ----
export function plantCrop(s: GameState, slotIx: number, cropId: string, now: number): Result {
  const slot = s.slots[slotIx];
  if (!slot || slot.pot === null) return fail('Ô này chưa có chậu');
  if (slot.plant) return fail('Chậu đang có cây');
  if (!cropUnlocked(s, cropId)) return fail('Chưa mở khóa cây này');
  const cost = seedCost(s, cropId);
  if (s.gold < cost) return fail('Không đủ Gold');
  s.gold -= cost;
  slot.plant = { crop: cropId, plantedAt: now, readyAt: now + cropDef(cropId).minutes * 60_000, watered: false };
  return { ok: true };
}

export function water(s: GameState, slotIx: number, now: number): Result {
  const plant = s.slots[slotIx]?.plant;
  if (!plant) return fail('Không có cây để tưới');
  if (plant.watered) return fail('Cây đã được tưới');
  if (now >= plant.readyAt) return fail('Cây đã chín');
  plant.readyAt = Math.floor(plant.readyAt - (plant.readyAt - now) * WATER_CUT);
  plant.watered = true;
  return { ok: true };
}

function addXp(s: GameState, xp: number) {
  s.xp += xp;
  let ups = 0;
  while (s.xp >= xpToNext(s.level)) { s.xp -= xpToNext(s.level); s.level++; ups++; }
  return ups;
}

export function harvest(s: GameState, slotIx: number, now: number, rng: Rng):
  Result<{ crop: string; amount: number; dust: number; levelUps: number }> {
  const slot = s.slots[slotIx];
  if (!slot?.plant) return fail('Không có cây để thu hoạch');
  if (now < slot.plant.readyAt) return fail('Cây chưa chín');
  const pot = findPot(s, slot.pot)!;
  const crop = slot.plant.crop;
  const amount = rng() < potBonus(pot) ? 2 : 1;
  const dust = rng() < cropDef(crop).dust ? 1 : 0;
  s.produce[crop] = (s.produce[crop] ?? 0) + amount;
  s.dust += dust;
  slot.plant = null;
  s.stats.harvests++;
  s.daily.harvest++;
  return { ok: true, crop, amount, dust, levelUps: addXp(s, cropDef(crop).xp) };
}

export function placePot(s: GameState, slotIx: number, potId: number): Result {
  const slot = s.slots[slotIx];
  if (!slot) return fail('Ô chưa mở');
  if (slot.pot !== null) return fail('Ô đã có chậu');
  if (!findPot(s, potId)) return fail('Không tìm thấy chậu');
  if (isPlaced(s, potId)) return fail('Chậu đang ở ô khác');
  slot.pot = potId;
  return { ok: true };
}

/** Đặt chậu rảnh tốt nhất vào mọi ô trống. */
export function fillSlots(s: GameState): Result<{ placed: number }> {
  const free = s.pots.filter((p) => isFree(s, p)).sort((a, b) => potBonus(b) - potBonus(a) || a.id - b.id);
  let placed = 0;
  for (const slot of s.slots) if (slot.pot === null && placed < free.length) slot.pot = free[placed++].id;
  return placed ? { ok: true, placed } : fail('Không có ô trống hoặc chậu rảnh');
}

export function removePot(s: GameState, slotIx: number): Result {
  const slot = s.slots[slotIx];
  if (!slot || slot.pot === null) return fail('Ô không có chậu');
  if (slot.plant) return fail('Thu hoạch cây trước khi cất chậu');
  slot.pot = null;
  return { ok: true };
}

export function unlockTier(s: GameState): Result {
  const t = TIERS[s.tiers];
  if (!t) return fail('Đã mở hết tầng mây');
  if (s.level < t.level) return fail(`Cần cấp ${t.level}`);
  if (s.gold < t.gold) return fail('Không đủ Gold');
  s.gold -= t.gold;
  s.tiers++;
  for (let i = 0; i < SLOTS_PER_TIER; i++) s.slots.push({ pot: null, plant: null });
  return { ok: true };
}

// ---- Mua bán ----
export function sell(s: GameState, cropId: string, amount: number): Result<{ gold: number }> {
  if (!Number.isInteger(amount) || amount <= 0) return fail('Số lượng không hợp lệ');
  if ((s.produce[cropId] ?? 0) < amount) return fail('Không đủ nông sản');
  const gold = cropDef(cropId).price * amount;
  s.produce[cropId] -= amount;
  s.gold += gold;
  s.stats.sold += amount;
  s.stats.goldEarned += gold;
  return { ok: true, gold };
}

function addPot(s: GameState, def: string): Pot {
  const pot = { id: s.nextPotId++, def, plus: 0, fails: 0, locked: false };
  s.pots.push(pot);
  if (!s.discovered.includes(def)) s.discovered.push(def);
  return pot;
}

export function buyPot(s: GameState, defId: string, n = 1): Result<{ pot: Pot }> {
  if (potDef(defId)?.rarity !== 0) return fail('Cửa hàng chỉ bán chậu Thường');
  if (n < 1 || n > 50) return fail('Số lượng không hợp lệ');
  if (s.gold < COMMON_POT_PRICE * n) return fail('Không đủ Gold');
  s.gold -= COMMON_POT_PRICE * n;
  for (let i = 1; i < n; i++) addPot(s, defId);
  return { ok: true, pot: addPot(s, defId) };
}

// ---- Chậu ----
export function toggleLock(s: GameState, potId: number): Result {
  const p = findPot(s, potId);
  if (!p) return fail('Không tìm thấy chậu');
  p.locked = !p.locked;
  return { ok: true };
}

export function enhance(s: GameState, potId: number, rng: Rng): Result<{ success: boolean; plus: number }> {
  const p = findPot(s, potId);
  if (!p) return fail('Không tìm thấy chậu');
  if (p.plus >= MAX_PLUS) return fail('Chậu đã đạt cấp tối đa');
  const cost = ENHANCE[p.plus];
  if (s.gold < cost.gold) return fail('Không đủ Gold');
  if (s.dust < cost.dust) return fail('Không đủ Bụi Mây');
  const success = rng() < enhanceRate(p);
  s.gold -= cost.gold;
  s.dust -= cost.dust;
  s.stats.enhances++;
  s.daily.enhance++;
  if (success) { p.plus++; p.fails = 0; } else { p.fails++; s.stats.enhanceFails++; }
  return { ok: true, success, plus: p.plus };
}

/** Giá của một chậu khi dùng làm phôi. */
export const forgePrice = (p: Pot) => FORGE.price[potDef(p.def).rarity]
  + Math.floor((FORGE.need.slice(0, p.plus).reduce((a, n) => a + n, 0) * FORGE.keepPct) / 100);
/** Giá cần để chắc chắn lên cấp (trước khi áp trần của cấp). */
export const forgeNeed = (p: Pot) => FORGE.need[p.plus] * FORGE.rarityPct[potDef(p.def).rarity];
export const forgeRate = (p: Pot, fodder: Pot[]) =>
  p.plus >= MAX_PLUS ? 0 : Math.min(FORGE.cap[p.plus], (fodder.reduce((a, f) => a + forgePrice(f), 0) * 100) / forgeNeed(p));

/** Đập bằng phôi: phôi luôn mất, trượt thì chậu chính giữ nguyên cấp. */
export function forge(s: GameState, potId: number, fodderIds: number[], rng: Rng): Result<{ success: boolean; plus: number }> {
  const p = findPot(s, potId);
  if (!p) return fail('Không tìm thấy chậu');
  if (p.plus >= MAX_PLUS) return fail('Chậu đã đạt cấp tối đa');
  if (fodderIds.length < 1 || fodderIds.length > FORGE.maxFodder) return fail(`Bỏ vào từ 1 đến ${FORGE.maxFodder} phôi`);
  if (new Set([potId, ...fodderIds]).size !== fodderIds.length + 1) return fail('Mỗi chậu chỉ dùng được một lần');
  const fodder: Pot[] = [];
  for (const id of fodderIds) {
    const f = findPot(s, id);
    if (!f) return fail('Không tìm thấy chậu');
    if (!isFree(s, f)) return fail('Phôi đang đặt trong vườn hoặc đã khóa');
    fodder.push(f);
  }
  const success = rng() < forgeRate(p, fodder);
  s.pots = s.pots.filter((x) => !fodderIds.includes(x.id));
  s.stats.enhances++;
  s.daily.enhance++;
  if (success) { p.plus++; p.fails = 0; } else s.stats.enhanceFails++;
  return { ok: true, success, plus: p.plus };
}

const spentDust = (p: Pot) => ENHANCE.slice(0, p.plus).reduce((a, e) => a + e.dust, 0);

export interface FusePreview { fee: number; upRate: number; refund: number; up: string[]; same: string[] }

/** Còn mẫu chưa khám phá thì chỉ ra mẫu đó; đã đủ thì ra bất kỳ, có thể trùng. */
function fusePool(s: GameState, rarity: number, exclude: string[] = []) {
  const all = POTS.filter((p) => p.rarity === rarity && !exclude.includes(p.id)).map((p) => p.id);
  const fresh = all.filter((id) => !s.discovered.includes(id));
  return fresh.length ? fresh : all;
}

export function fusePreview(s: GameState, aId: number, bId: number): Result<FusePreview> {
  if (aId === bId) return fail('Cần hai chậu khác nhau');
  const a = findPot(s, aId), b = findPot(s, bId);
  if (!a || !b) return fail('Không tìm thấy chậu');
  if (!isFree(s, a) || !isFree(s, b)) return fail('Chậu đang đặt trong vườn hoặc đã khóa');
  const rarity = potDef(a.def).rarity;
  if (rarity !== potDef(b.def).rarity) return fail('Hai chậu phải cùng độ hiếm');
  if (rarity >= FUSE_FEE.length) return fail('Chậu Sử thi chưa ghép được');
  const pair = a.def === b.def;
  return {
    ok: true,
    fee: FUSE_FEE[rarity],
    upRate: pair ? 1 : FUSE_UP_RATE,
    refund: Math.floor((spentDust(a) + spentDust(b)) * FUSE_DUST_REFUND),
    up: fusePool(s, rarity + 1),
    same: pair ? [] : fusePool(s, rarity, [a.def, b.def]),
  };
}

export function fuse(s: GameState, aId: number, bId: number, rng: Rng):
  Result<{ pot: Pot; upgraded: boolean; isNew: boolean; refund: number }> {
  const pv = fusePreview(s, aId, bId);
  if (!pv.ok) return pv;
  if (s.gold < pv.fee) return fail('Không đủ Gold');
  const upgraded = rng() < pv.upRate;
  const pool = upgraded ? pv.up : pv.same;
  const def = pool[Math.floor(rng() * pool.length)];
  const isNew = !s.discovered.includes(def);
  s.gold -= pv.fee;
  s.dust += pv.refund;
  s.pots = s.pots.filter((p) => p.id !== aId && p.id !== bId);
  s.stats.fusions++;
  return { ok: true, pot: addPot(s, def), upgraded, isNew, refund: pv.refund };
}

export function recycle(s: GameState, potId: number): Result<{ dust: number }> {
  const p = findPot(s, potId);
  if (!p) return fail('Không tìm thấy chậu');
  if (!isFree(s, p)) return fail('Chậu đang đặt trong vườn hoặc đã khóa');
  const dust = RARITIES[potDef(p.def).rarity].recycle;
  s.pots = s.pots.filter((x) => x.id !== potId);
  s.dust += dust;
  s.stats.recycles++;
  return { ok: true, dust };
}

// ---- Giá trị vườn ----
export function gardenValue(s: GameState) {
  const pots = s.slots.reduce((a, x) => {
    const p = findPot(s, x.pot);
    return a + (p ? (POT_VALUES[potDef(p.def).rarity] * (10 + p.plus)) / 10 : 0);
  }, 0);
  return pots + s.decor.reduce((a, d) => a + decorDef(d).price, 0) + TIERS.slice(0, s.tiers).reduce((a, t) => a + t.gold, 0);
}
export const valueTier = (value: number) => VALUE_TIERS.reduce((best, t, i) => (value >= t.value ? i : best), 0);

export function buyDecor(s: GameState, id: string): Result {
  const d = decorDef(id);
  if (s.decor.includes(id)) return fail('Đã có món này');
  if (s.tiers < d.tier) return fail(`Cần mở tầng ${d.tier}`);
  if (s.gold < d.price) return fail('Không đủ Gold');
  s.gold -= d.price;
  s.decor = DECOR.filter((x) => x.id === id || s.decor.includes(x.id)).map((x) => x.id);
  return { ok: true };
}

// ---- Đơn hàng và nhiệm vụ ngày ----
export const SPECIAL = ORDERS.count;
export const dayOf = (now: number) => Math.floor((now + DAY_OFFSET_HOURS * 3_600_000) / 86_400_000);

function makeOrder(s: GameState, place: number, at: number, rng: Rng): Order {
  const special = place === SPECIAL;
  const rank = valueTier(gardenValue(s));
  const pool = CROPS.filter((c) => cropUnlocked(s, c.id)).slice(-ORDERS.recentCrops);
  const take = () => pool.splice(Math.floor(rng() * pool.length), 1)[0];
  const crops = [take()];
  if (pool.length && (special || rng() < ORDERS.twoCropsRate)) crops.push(take());
  const items = crops.map((c) => {
    const max = Math.min(ORDERS.max, ORDERS.sizes.find((x) => c.minutes <= x.minutes)!.max + rank + (special ? ORDERS.special.extra : 0));
    const n = ORDERS.min + Math.floor(rng() * (max - ORDERS.min + 1));
    const grow = 1 + Math.floor((s.tiers - 1) / ORDERS.growTiers);
    return { crop: c.id, n: (crops.length > 1 && !special ? Math.ceil(n / 2) : n) * grow };
  });
  const sum = (f: (c: (typeof CROPS)[number]) => number) => items.reduce((a, i) => a + f(cropDef(i.crop)) * i.n, 0);
  const pct = VALUE_TIERS[rank].pct + (special ? ORDERS.special.pct : 0);
  return {
    id: ++s.orderSeq, place, items, at,
    gold: Math.floor((sum((c) => c.price) * (100 + pct)) / 100),
    xp: Math.max(1, Math.floor((sum((c) => c.xp) * ORDERS.xpPct) / 100)),
    dust: special ? ORDERS.special.dust : 0,
  };
}

/** Chạy trước mỗi hành động và khi vào game: đủ khách, và sang ngày mới thì có nhiệm vụ mới. */
export function tick(s: GameState, now: number, rng: Rng) {
  for (let i = 0; i < ORDERS.count; i++) if (!s.orders.some((o) => o.place === i)) s.orders.push(makeOrder(s, i, now, rng));
  const day = dayOf(now);
  if (s.daily.day !== day) {
    s.daily = { day, harvest: 0, deliver: 0, enhance: 0, claimed: [] };
    if (!s.orders.some((o) => o.place === SPECIAL)) s.orders.push(makeOrder(s, SPECIAL, now, rng));
  }
  s.orders.sort((a, b) => a.place - b.place);
}

export const canDeliver = (s: GameState, o: Order, now: number) => now >= o.at && o.items.every((i) => (s.produce[i.crop] ?? 0) >= i.n);

function nextOrder(s: GameState, done: Order, at: number, rng: Rng) {
  s.orders = s.orders.filter((o) => o !== done);
  if (done.place !== SPECIAL) s.orders.push(makeOrder(s, done.place, at, rng));
  s.orders.sort((a, b) => a.place - b.place);
}

export function deliver(s: GameState, orderId: number, now: number, rng: Rng): Result<{ gold: number; dust: number; levelUps: number }> {
  const o = s.orders.find((x) => x.id === orderId);
  if (!o) return fail('Đơn này không còn nữa');
  if (now < o.at) return fail('Khách chưa tới');
  if (!canDeliver(s, o, now)) return fail('Chưa đủ nông sản');
  for (const i of o.items) s.produce[i.crop] -= i.n;
  s.gold += o.gold;
  s.dust += o.dust;
  s.stats.goldEarned += o.gold;
  s.stats.sold += o.items.reduce((a, i) => a + i.n, 0);
  s.stats.delivered++;
  s.daily.deliver++;
  const levelUps = addXp(s, o.xp);
  nextOrder(s, o, now + ORDERS.waitDelivered * 60_000, rng);
  return { ok: true, gold: o.gold, dust: o.dust, levelUps };
}

export function discard(s: GameState, orderId: number, now: number, rng: Rng): Result {
  const o = s.orders.find((x) => x.id === orderId);
  if (!o) return fail('Đơn này không còn nữa');
  if (now < o.at) return fail('Khách chưa tới');
  if (o.place === SPECIAL) return fail('Không bỏ được đơn đặc biệt');
  nextOrder(s, o, now + ORDERS.waitDiscarded * 60_000, rng);
  return { ok: true };
}

export function claim(s: GameState, questId: string, rng: Rng): Result<{ gold: number; dust: number; pot?: Pot }> {
  const q = QUESTS.find((x) => x.id === questId)!;
  if (s.daily.claimed.includes(q.id)) return fail('Đã nhận thưởng hôm nay');
  if (s.daily[q.id] < q.goal) return fail('Chưa hoàn thành nhiệm vụ');
  s.daily.claimed.push(q.id);
  const gold = q.gold * s.tiers;
  s.gold += gold;
  s.dust += q.dust;
  if (q.pot === undefined) return { ok: true, gold, dust: q.dust };
  const pool = POTS.filter((p) => p.rarity === q.pot);
  return { ok: true, gold, dust: q.dust, pot: addPot(s, pool[Math.floor(rng() * pool.length)].id) };
}
