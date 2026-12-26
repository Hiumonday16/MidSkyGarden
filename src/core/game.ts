// Luật chơi thuần: không đụng DOM, không tự lấy giờ hay random, để sau này chuyển lên server.
import {
  COMMON_POT_PRICE, CROPS, DEFAULT_SPEED, ENHANCE, FUSE_DUST_REFUND, FUSE_FEE, FUSE_UP_RATE,
  MAX_PLUS, PITY_STEP, PLUS_BONUS, POTS, RARITIES, SLOTS_PER_TIER, START_DUST,
  START_SPARES, START_GOLD, TIERS, WATER_CUT, cropDef, potDef, xpToNext,
} from './config';

export const SAVE_VERSION = 1;

export interface Pot { id: number; def: string; plus: number; fails: number; locked: boolean }
export interface Plant { crop: string; plantedAt: number; readyAt: number; watered: boolean }
export interface Slot { pot: number | null; plant: Plant | null }
export interface Stats {
  startedAt: number; harvests: number; sold: number; goldEarned: number;
  enhances: number; enhanceFails: number; fusions: number; recycles: number;
}
export interface GameState {
  version: number;
  gold: number; dust: number; level: number; xp: number; tiers: number;
  nextPotId: number;
  pots: Pot[];
  slots: Slot[];
  produce: Record<string, number>;
  discovered: string[];
  clock: { virt: number; real: number; speed: number };
  stats: Stats;
}

export type Rng = () => number;
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

export function newGame(realNow: number): GameState {
  const starters = POTS.filter((p) => p.rarity === 0);
  const pots = [...starters.map((p) => p.id), ...START_SPARES].map((def, i) => ({ id: i + 1, def, plus: 0, fails: 0, locked: false }));
  return {
    version: SAVE_VERSION,
    gold: START_GOLD, dust: START_DUST, level: 1, xp: 0, tiers: 1,
    nextPotId: pots.length + 1,
    pots,
    slots: Array.from({ length: SLOTS_PER_TIER }, (_, i) => ({ pot: i < starters.length ? pots[i].id : null, plant: null })),
    produce: {},
    discovered: starters.map((p) => p.id),
    clock: { virt: realNow, real: realNow, speed: DEFAULT_SPEED },
    stats: { startedAt: realNow, harvests: 0, sold: 0, goldEarned: 0, enhances: 0, enhanceFails: 0, fusions: 0, recycles: 0 },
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
  p.plus >= MAX_PLUS ? 0 : Math.min(1, ENHANCE[p.plus].rate + p.fails * PITY_STEP);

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

export function buyPot(s: GameState, defId: string): Result<{ pot: Pot }> {
  if (potDef(defId)?.rarity !== 0) return fail('Cửa hàng chỉ bán chậu Thường');
  if (s.gold < COMMON_POT_PRICE) return fail('Không đủ Gold');
  s.gold -= COMMON_POT_PRICE;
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
  if (success) { p.plus++; p.fails = 0; } else { p.fails++; s.stats.enhanceFails++; }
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
