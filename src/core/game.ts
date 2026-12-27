// Luật chơi thuần: không đụng DOM, không tự lấy giờ hay random, để sau này chuyển lên server.
import {
  ACHIEVEMENTS, ACH_PRIZES, ALBUM_POT, AWNINGS, CHECKIN, COMMON_POT_PRICE, CROPS, DAY_OFFSET_HOURS, DECOR, DEFAULT_SPEED, ENHANCE, EVENTS,
  FEATURED, FIRST_TITLE, FORGE, FUSE_DUST_REFUND, FUSE_FEE, FUSE_SURE, FUSE_UP, GEM_CROP, GEM_POT, HELLOS, HELP, HELPERS, JOURNEY, MAX_PLUS, MUTANTS, ORDERS, PITY_STEP, PLAY, PLUS_BONUS, POTS, POT_VALUES,
  QUESTS, RACK, RACK_PRICE, RARITIES, SHOP, WINGS_PCT, SIGNS, SLOTS_PER_TIER, STARS, STARTER_POTS, STAR_CUT, START_DUST, START_GEMS, START_GOLD, START_SPARES,
  TIERS, TIER_GEMS, VALUE_TIERS, WATER_CUT, WHEELS, cropDef, decorDef, helperDef, potDef, xpToNext, type Metric, type Prize, type QuestDef, type WheelId,
} from './config';

export const SAVE_VERSION = 3;

export interface Pot { id: number; def: string; plus: number; fails: number; locked: boolean }
export interface Plant { crop: string; plantedAt: number; readyAt: number; watered: boolean }
export interface Slot { pot: number | null; plant: Plant | null }
export interface Stats {
  startedAt: number; harvests: number; sold: number; goldEarned: number;
  enhances: number; enhanceFails: number; fusions: number; recycles: number; delivered: number;
  /** Tim nhận được ở Tiệm Mây. */
  hearts: number;
}
export interface OrderItem { crop: string; n: number }
/** place 0–2 là đơn thường, 3 là đơn đặc biệt. Trước giờ `at` thì khách chưa tới. */
export interface Order { id: number; place: number; items: OrderItem[]; gold: number; xp: number; dust: number; at: number }
export interface Daily { day: number; harvest: number; deliver: number; enhance: number; claimed: string[] }
/** Tiệm Mây ở tầng 0. `goods` là hàng trên quầy; `since` là lúc tính khách lần cuối; `waiting` khách đã mua từ lần thu tiền trước, tiền của họ nằm ở `till`. */
export interface Shop {
  stands: (number | null)[]; shelves: (string | null)[];
  goods: { item: string; n: number }[];
  since: number; waiting: number; till: number; served: number;
  awning: string; sign: string; hello: string;
}
/** Các phần thêm từ M7 đến M9. Server giữ nguyên cả cụm này trong một cột JSON, nên hai bên phải giống nhau từng trường. */
export interface Extra {
  /** Việc trong ngày ngoài ba việc ở `daily`. */
  today: { water: number; fuse: number; greet: number; gifts: number; plays: number };
  rack: { def: string; sold: boolean }[];
  /** Ngày điểm danh gần nhất và tổng số ngày đã điểm danh. */
  checkin: { day: number; n: number };
  /** Sự kiện gần nhất đã nhận quà. */
  gift: number;
  /** Số mốc đã nhận của từng thành tích. */
  achieved: Record<string, number>;
  /** Số lần đã thu hoạch từng loại cây. */
  grown: Record<string, number>;
  mutants: number;
  shop: Shop;
  /** Số lượt đã quay chưa gặp bậc được bảo đảm của mỗi vòng, và tổng số lượt đã quay. */
  wish: { gold: number; gem: number; n: number };
  look: { avatar: string; title: string };
  /** Các loại cây đã mở sớm bằng Kim Cương. */
  seeds: string[];
  /** Tổng số lượt chơi hứng sao có thưởng; số chặng hành trình đã xong. */
  plays: number; journey: number;
  /** Số lần ghép Huyền Thoại trượt liên tiếp. */
  fuseMiss: number;
  /** `owned` là người đã mua hẳn, `n` là tổng số việc đã làm giúp. */
  helpers: { owned: string[]; jobs: Job[]; n: number };
}
/** Một ca làm ở một tầng. `at` là lúc đi vòng gần nhất; hết ca thì `done` và chờ người chơi xem kết quả. */
export interface Job {
  who: string; tier: number; crop: string | null; seeds: number; at: number; until: number; done: boolean;
  got: Record<string, number>; planted: number; watered: number; xp: number;
}
export const newExtra = (): Extra => ({
  today: { water: 0, fuse: 0, greet: 0, gifts: 0, plays: 0 },
  rack: [], checkin: { day: 0, n: 0 }, gift: 0, achieved: {}, grown: {}, mutants: 0,
  shop: {
    stands: Array(SHOP.stands).fill(null), shelves: Array(SHOP.shelves).fill(null), goods: [], since: 0, waiting: 0, till: 0, served: 0,
    awning: AWNINGS[0].id, sign: SIGNS[0], hello: HELLOS[0],
  },
  wish: { gold: 0, gem: 0, n: 0 },
  look: { avatar: `crop:${CROPS[0].id}`, title: FIRST_TITLE },
  seeds: [], plays: 0, journey: 0, fuseMiss: 0, helpers: { owned: [], jobs: [], n: 0 },
});
export interface GameState {
  version: number;
  gold: number; dust: number; gems: number; level: number; xp: number; tiers: number;
  nextPotId: number;
  pots: Pot[];
  slots: Slot[];
  produce: Record<string, number>;
  discovered: string[];
  orders: Order[]; orderSeq: number;
  daily: Daily;
  decor: string[];
  extra: Extra;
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
    gold: START_GOLD, dust: START_DUST, gems: START_GEMS, level: 1, xp: 0, tiers: 1,
    nextPotId: pots.length + 1,
    pots,
    slots: Array.from({ length: SLOTS_PER_TIER }, (_, i) => ({ pot: i < starters.length ? pots[i].id : null, plant: null })),
    produce: {},
    discovered: starters.map((p) => p.id),
    orders: [], orderSeq: 0,
    daily: { day: 0, harvest: 0, deliver: 0, enhance: 0, claimed: [] },
    decor: [],
    extra: newExtra(),
    clock: { virt: realNow, real: realNow, speed: DEFAULT_SPEED },
    stats: { startedAt: realNow, harvests: 0, sold: 0, goldEarned: 0, enhances: 0, enhanceFails: 0, fusions: 0, recycles: 0, delivered: 0, hearts: 0 },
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
/** Chậu đang trồng trong vườn hoặc đang trưng ở Tiệm Mây. */
export const isPlaced = (s: GameState, potId: number) => s.slots.some((x) => x.pot === potId) || s.extra.shop.stands.includes(potId);
export const isFree = (s: GameState, p: Pot) => !p.locked && !isPlaced(s, p.id);
const rarityOf = (p: Pot) => RARITIES[potDef(p.def).rarity];
export const potBonus = (p: Pot) => rarityOf(p).bonus + p.plus * PLUS_BONUS;
/** Sức mạnh chung để xếp chậu nào tốt hơn. */
export const potPower = (p: Pot) => potBonus(p) + rarityOf(p).fast / 100;
export const stars = (s: GameState, crop: string) => STARS.filter((n) => (s.extra.grown[crop] ?? 0) >= n).length;
const slotPot = (s: GameState, ix: number) => { const id = s.slots[ix]?.pot; return id == null ? undefined : findPot(s, id); };
/** Ô này được một chậu Cánh Thiên Thần khác cùng tầng che chở. */
export function winged(s: GameState, ix: number) {
  const from = ix - (ix % SLOTS_PER_TIER);
  for (let i = from; i < from + SLOTS_PER_TIER; i++) if (i !== ix) { const p = slotPot(s, i); if (p && potDef(p.def).power === 'wings') return true; }
  return false;
}
/** Thời gian trồng một cây (mili giây trong game), đã trừ phần nhờ thành thạo, độ hiếm của chậu và đôi cánh cùng tầng. */
export function growMs(s: GameState, crop: string, ix = -1) {
  const pot = slotPot(s, ix);
  const cut = STAR_CUT * stars(s, crop) + (pot ? rarityOf(pot).fast + (winged(s, ix) ? WINGS_PCT : 0) : 0);
  return Math.floor((cropDef(crop).minutes * 60_000 * (100 - cut)) / 100);
}
/** Đặt cây vào ô. Chậu Cánh Thiên Thần tự tưới ngay. */
function sow(s: GameState, ix: number, crop: string, now: number) {
  const plant: Plant = { crop, plantedAt: now, readyAt: now + growMs(s, crop, ix), watered: false };
  if (potDef(slotPot(s, ix)!.def).power === 'wings') sprinkle(plant, now);
  s.slots[ix].plant = plant;
}
function sprinkle(plant: Plant, now: number) {
  plant.readyAt = Math.floor(plant.readyAt - (plant.readyAt - now) * WATER_CUT);
  plant.watered = true;
}
/** Món trong kho: nông sản thường là `carrot`, bản đột biến là `carrot.gold` hoặc `carrot.rainbow`. */
export const itemCrop = (item: string) => item.split('.')[0];
export const mutantOf = (item: string) => MUTANTS.find((m) => item.endsWith(`.${m.id}`));
export const itemPrice = (item: string) => cropDef(itemCrop(item)).price * (mutantOf(item)?.times ?? 1);
export const isItem = (item: string) => !!cropDef(itemCrop(item)) && (item === itemCrop(item) || item === `${itemCrop(item)}.${mutantOf(item)?.id}`);
export const cropUnlocked = (s: GameState, id: string) => {
  const c = cropDef(id);
  return (s.level >= c.level && s.tiers >= c.tier) || s.extra.seeds.includes(id);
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
  sow(s, slotIx, cropId, now);
  return { ok: true };
}

export function water(s: GameState, slotIx: number, now: number): Result {
  const plant = s.slots[slotIx]?.plant;
  if (!plant) return fail('Không có cây để tưới');
  if (plant.watered) return fail('Cây đã được tưới');
  if (now >= plant.readyAt) return fail('Cây đã chín');
  sprinkle(plant, now);
  s.extra.today.water++;
  return { ok: true };
}

const addItem = (s: GameState, item: string, n: number) => { s.produce[item] = (s.produce[item] ?? 0) + n; };

function addXp(s: GameState, xp: number) {
  s.xp += xp;
  let ups = 0;
  while (s.xp >= xpToNext(s.level)) { s.xp -= xpToNext(s.level); s.level++; ups++; }
  return ups;
}

export function harvest(s: GameState, slotIx: number, now: number, rng: Rng):
  Result<{ crop: string; amount: number; dust: number; mutant: string | null; levelUps: number }> {
  const slot = s.slots[slotIx];
  if (!slot?.plant) return fail('Không có cây để thu hoạch');
  if (now < slot.plant.readyAt) return fail('Cây chưa chín');
  const pot = findPot(s, slot.pot)!;
  const crop = slot.plant.crop;
  const bonus = potBonus(pot), sure = Math.floor(bonus); // trên 100% thì chắc chắn gấp đôi, phần dư là cơ hội gấp ba
  const amount = 1 + sure + (rng() < bonus - sure ? 1 : 0);
  const { dust: more, luck } = rarityOf(pot), dustOdds = (cropDef(crop).dust * (100 + more)) / 100, sureDust = Math.floor(dustOdds);
  const dust = sureDust + (rng() < dustOdds - sureDust ? 1 : 0);
  let roll = rng(), mutant: string | null = null;
  for (const m of MUTANTS) { const rate = (m.rate * luck) / 100; if (roll < rate) { mutant = m.id; break; } roll -= rate; }
  if (mutant && potDef(pot.def).power === 'rainbow') mutant = 'rainbow';
  if (mutant) { addItem(s, `${crop}.${mutant}`, 1); s.extra.mutants++; }
  addItem(s, crop, amount);
  s.extra.grown[crop] = (s.extra.grown[crop] ?? 0) + 1;
  s.dust += dust;
  slot.plant = null;
  s.stats.harvests++;
  s.daily.harvest++;
  return { ok: true, crop, amount, dust, mutant, levelUps: addXp(s, cropDef(crop).xp) };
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

/** Còn chậu rảnh bậc Hiếm trở lên để đem trưng. */
export const fillable = (s: GameState) => s.pots.some((p) => isFree(s, p) && potDef(p.def).rarity > 0);
/** Đặt chậu rảnh tốt nhất vào mọi ô trống. */
export function fillSlots(s: GameState): Result<{ placed: number }> {
  const free = s.pots.filter((p) => isFree(s, p)).sort((a, b) => potPower(b) - potPower(a) || a.id - b.id);
  let placed = 0;
  for (const slot of s.slots) if (slot.pot === null && placed < free.length) slot.pot = free[placed++].id;
  return placed ? { ok: true, placed } : fail('Không có ô trống hoặc chậu rảnh');
}

/** Đổi chỗ hai ô, chậu mang theo cây đang trồng. Ô đích trống thì chậu chuyển hẳn sang đó. */
export function movePot(s: GameState, from: number, to: number): Result {
  const a = s.slots[from], b = s.slots[to];
  if (!a || !b) return fail('Ô chưa mở');
  if (from === to || a.pot === null) return fail('Ô không có chậu');
  [a.pot, a.plant, b.pot, b.plant] = [b.pot, b.plant, a.pot, a.plant];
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
  s.gems += TIER_GEMS;
  s.tiers++;
  for (let i = 0; i < SLOTS_PER_TIER; i++) s.slots.push({ pot: null, plant: null });
  return { ok: true };
}

// ---- Mua chậu ----
function addPot(s: GameState, def: string): Pot {
  const pot = { id: s.nextPotId++, def, plus: 0, fails: 0, locked: false };
  s.pots.push(pot);
  if (!s.discovered.includes(def)) s.discovered.push(def);
  return pot;
}

export function buyPot(s: GameState, defId: string, n = 1): Result<{ pot: Pot }> {
  if (potDef(defId)?.rarity !== 0) return fail('Chỉ chậu Thường mới mua được tùy thích');
  if (n < 1 || n > 50) return fail('Số lượng không hợp lệ');
  if (s.gold < COMMON_POT_PRICE * n) return fail('Không đủ Gold');
  s.gold -= COMMON_POT_PRICE * n;
  for (let i = 1; i < n; i++) addPot(s, defId);
  return { ok: true, pot: addPot(s, defId) };
}

const payGems = (s: GameState, n: number) => s.gems >= n && ((s.gems -= n), true);
/** Mua đúng mẫu mình chọn bằng Kim Cương. */
export function buyGemPot(s: GameState, defId: string): Result<{ pot: Pot }> {
  const price = GEM_POT[potDef(defId).rarity];
  if (price === undefined) return fail('Chậu Thần Thoại không bán');
  if (!payGems(s, price)) return fail('Không đủ Kim Cương');
  return { ok: true, pot: addPot(s, defId) };
}
/** Các loại cây được mở sớm lúc này, và giá. */
export const nextCrops = (s: GameState) => CROPS.filter((c) => !cropUnlocked(s, c.id)).slice(0, GEM_CROP.ahead);
export const gemCropPrice = (id: string) => GEM_CROP.base + GEM_CROP.perTier * cropDef(id).tier;
export function buyGemCrop(s: GameState, id: string): Result {
  if (cropUnlocked(s, id)) return fail('Bạn đã trồng được cây này');
  if (!nextCrops(s).some((c) => c.id === id)) return fail(`Chỉ mở sớm được ${GEM_CROP.ahead} loại cây kế tiếp`);
  if (!payGems(s, gemCropPrice(id))) return fail('Không đủ Kim Cương');
  s.extra.seeds.push(id);
  return { ok: true };
}

/** Mua một chậu trên quầy hôm nay. */
export function buyRack(s: GameState, ix: number): Result<{ pot: Pot }> {
  const x = s.extra.rack[ix];
  if (!x) return fail('Không có chậu này trên quầy');
  if (x.sold) return fail('Chậu này đã bán');
  const price = RACK_PRICE[potDef(x.def).rarity];
  if (s.gold < price) return fail('Không đủ Gold');
  s.gold -= price;
  x.sold = true;
  return { ok: true, pot: addPot(s, x.def) };
}
function fillRack(s: GameState, rng: Rng) {
  s.extra.rack = [];
  for (const [low, high, rate] of RACK) {
    const rarity = rng() < rate ? high : low;
    const pool = POTS.filter((p) => p.rarity === rarity && !s.extra.rack.some((x) => x.def === p.id));
    s.extra.rack.push({ def: pool[Math.floor(rng() * pool.length)].id, sold: false });
  }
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
  if (rarity >= FUSE_FEE.length) return fail('Chậu Thần Thoại không ghép thêm được');
  const upRate = rarity === 3 && s.extra.fuseMiss >= FUSE_SURE - 1 ? 1 : FUSE_UP[a.def === b.def ? 'twin' : 'mixed'][rarity];
  return {
    ok: true,
    fee: FUSE_FEE[rarity],
    upRate,
    refund: Math.floor((spentDust(a) + spentDust(b)) * FUSE_DUST_REFUND),
    up: fusePool(s, rarity + 1),
    same: upRate === 1 ? [] : fusePool(s, rarity, [a.def, b.def]),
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
  if (potDef(findPot(s, aId)!.def).rarity === 3) s.extra.fuseMiss = upgraded ? 0 : s.extra.fuseMiss + 1;
  s.gold -= pv.fee;
  s.dust += pv.refund;
  s.pots = s.pots.filter((p) => p.id !== aId && p.id !== bId);
  s.stats.fusions++;
  s.extra.today.fuse++;
  return { ok: true, pot: addPot(s, def), upgraded, isNew, refund: pv.refund };
}

/** Tái chế một hoặc nhiều chậu; có chậu nào không được thì không chậu nào bị mất. */
export function recycle(s: GameState, ids: number[]): Result<{ dust: number }> {
  if (!ids.length || new Set(ids).size !== ids.length) return fail('Danh sách chậu không hợp lệ');
  let dust = 0;
  for (const id of ids) {
    const p = findPot(s, id);
    if (!p) return fail('Không tìm thấy chậu');
    if (!isFree(s, p)) return fail('Chậu đang đặt trong vườn hoặc đã khóa');
    dust += RARITIES[potDef(p.def).rarity].recycle;
  }
  s.pots = s.pots.filter((x) => !ids.includes(x.id));
  s.dust += dust;
  s.stats.recycles += ids.length;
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
  settle(s, now);
  work(s, now, rng);
  for (let i = 0; i < ORDERS.count; i++) if (!s.orders.some((o) => o.place === i)) s.orders.push(makeOrder(s, i, now, rng));
  const day = dayOf(now);
  if (s.daily.day !== day) {
    s.daily = { day, harvest: 0, deliver: 0, enhance: 0, claimed: [] };
    s.extra.today = newExtra().today;
    s.extra.rack = [];
    if (!s.orders.some((o) => o.place === SPECIAL)) s.orders.push(makeOrder(s, SPECIAL, now, rng));
  }
  if (!s.extra.rack.length) fillRack(s, rng);
  s.orders.sort((a, b) => a.place - b.place);
}

export const canDeliver = (s: GameState, o: Order, now: number) => now >= o.at && o.items.every((i) => (s.produce[i.crop] ?? 0) >= i.n);

function nextOrder(s: GameState, done: Order, at: number, rng: Rng) {
  s.orders = s.orders.filter((o) => o !== done);
  if (done.place !== SPECIAL) s.orders.push(makeOrder(s, done.place, at, rng));
  s.orders.sort((a, b) => a.place - b.place);
}

export function deliver(s: GameState, orderId: number, now: number, rng: Rng): Result<{ gold: number; dust: number; gems: number; levelUps: number }> {
  const o = s.orders.find((x) => x.id === orderId);
  if (!o) return fail('Đơn này không còn nữa');
  if (now < o.at) return fail('Khách chưa tới');
  if (!canDeliver(s, o, now)) return fail('Chưa đủ nông sản');
  for (const i of o.items) s.produce[i.crop] -= i.n;
  s.gold += o.gold;
  s.dust += o.dust;
  const gems = o.place === SPECIAL ? ORDERS.special.gems : 0;
  s.gems += gems;
  s.stats.goldEarned += o.gold;
  s.stats.sold += o.items.reduce((a, i) => a + i.n, 0);
  s.stats.delivered++;
  s.daily.deliver++;
  const levelUps = addXp(s, o.xp);
  nextOrder(s, o, now + ORDERS.waitDelivered * 60_000, rng);
  return { ok: true, gold: o.gold, dust: o.dust, gems, levelUps };
}

export function discard(s: GameState, orderId: number, now: number, rng: Rng): Result {
  const o = s.orders.find((x) => x.id === orderId);
  if (!o) return fail('Đơn này không còn nữa');
  if (now < o.at) return fail('Khách chưa tới');
  if (o.place === SPECIAL) return fail('Không bỏ được đơn đặc biệt');
  nextOrder(s, o, now + ORDERS.waitDiscarded * 60_000, rng);
  return { ok: true };
}

/** Ba nhiệm vụ của một ngày. */
export const questsOf = (day: number): QuestDef[] => QUESTS.map((pool, i) => pool[(day + i) % pool.length]);
export const questDone = (s: GameState, q: QuestDef) =>
  q.kind === 'harvest' || q.kind === 'deliver' || q.kind === 'enhance' ? s.daily[q.kind] : s.extra.today[q.kind];

export type Won = { gold: number; dust: number; gems: number; pot?: Pot };
function award(s: GameState, prize: Prize, rng: Rng, def?: string): Won {
  const won = { gold: prize.gold * s.tiers, dust: prize.dust, gems: prize.gems ?? 0 };
  s.gold += won.gold;
  s.dust += won.dust;
  s.gems += won.gems;
  if (def) return { ...won, pot: addPot(s, def) };
  if (prize.pot === undefined) return won;
  const pool = POTS.filter((p) => p.rarity === prize.pot);
  return { ...won, pot: addPot(s, pool[Math.floor(rng() * pool.length)].id) };
}

export function claim(s: GameState, questId: string, rng: Rng): Result<Won> {
  const q = questsOf(s.daily.day).find((x) => x.id === questId);
  if (!q) return fail('Nhiệm vụ này không có hôm nay');
  if (s.daily.claimed.includes(q.id)) return fail('Đã nhận thưởng hôm nay');
  if (questDone(s, q) < q.goal) return fail('Chưa hoàn thành nhiệm vụ');
  s.daily.claimed.push(q.id);
  return { ok: true, ...award(s, q, rng) };
}

// ---- Điểm danh, thành tích, sự kiện ----
export function checkIn(s: GameState, rng: Rng): Result<Won> {
  const c = s.extra.checkin;
  if (c.day === s.daily.day) return fail('Hôm nay đã điểm danh');
  c.day = s.daily.day;
  return { ok: true, ...award(s, CHECKIN[c.n++ % CHECKIN.length], rng) };
}

export function metric(s: GameState, id: Metric): number {
  switch (id) {
    case 'best': return Math.max(0, ...s.pots.map((p) => p.plus));
    case 'album': return s.discovered.length;
    case 'tiers': return s.tiers;
    case 'mutants': return s.extra.mutants;
    case 'stars': return CROPS.reduce((a, c) => a + stars(s, c.id), 0);
    case 'served': return s.extra.shop.served;
    case 'days': return s.extra.checkin.n;
    case 'wishes': return s.extra.wish.n;
    case 'level': return s.level;
    case 'plays': return s.extra.plays;
    case 'helped': return s.extra.helpers.n;
    default: return s.stats[id];
  }
}
export const achStep = (s: GameState, id: string) => s.extra.achieved[id] ?? 0;
export function achieve(s: GameState, id: Metric, rng: Rng): Result<Won> {
  const a = ACHIEVEMENTS.find((x) => x.id === id)!, step = achStep(s, id);
  if (step >= a.goals.length) return fail('Đã nhận hết mốc của thành tích này');
  if (metric(s, id) < a.goals[step]) return fail('Chưa đạt mốc này');
  s.extra.achieved[id] = step + 1;
  return { ok: true, ...award(s, ACH_PRIZES[step], rng, id === 'album' && step === a.goals.length - 1 ? ALBUM_POT : undefined) };
}
export const titlesOf = (s: GameState) => [FIRST_TITLE, ...ACHIEVEMENTS.filter((a) => achStep(s, a.id) >= 2).map((a) => a.title)];

export type EventKind = (typeof EVENTS.kinds)[number];
export interface Happening { id: number; kind: EventKind; from: number; to: number }
/** Sự kiện của khung thứ `id`. */
function eventOf(id: number): Happening {
  const h = (id * 7919 + 4111) % 10007, from = (id * EVENTS.every + (h % (EVENTS.every - EVENTS.lasts))) * 60_000;
  return { id, kind: EVENTS.kinds[Math.floor(h / 101) % EVENTS.kinds.length], from, to: from + EVENTS.lasts * 60_000 };
}
/** Sự kiện đang diễn ra, hoặc sự kiện sắp tới. */
export function eventAt(now: number): Happening {
  const e = eventOf(Math.floor(now / (EVENTS.every * 60_000)));
  return now < e.to ? e : eventOf(e.id + 1);
}
export const canGift = (s: GameState, now: number) => {
  const e = eventAt(now);
  return now >= e.from && s.extra.gift !== e.id && s.extra.today.gifts < EVENTS.perDay;
};
export function takeGift(s: GameState, now: number, rng: Rng): Result<{ kind: EventKind; gold: number; dust: number; item: string | null }> {
  const e = eventAt(now);
  if (now < e.from) return fail('Sự kiện đã qua mất rồi');
  if (s.extra.gift === e.id) return fail('Bạn đã nhận quà của sự kiện này');
  if (s.extra.today.gifts >= EVENTS.perDay) return fail('Hôm nay đã nhận đủ quà sự kiện');
  s.extra.gift = e.id;
  s.extra.today.gifts++;
  const gold = e.kind === 'rainbow' ? EVENTS.gold * s.tiers : 0, dust = e.kind === 'meteor' ? EVENTS.dust : 0;
  s.gold += gold;
  s.dust += dust;
  if (e.kind !== 'butterfly') return { ok: true, kind: e.kind, gold, dust, item: null };
  const pool = CROPS.filter((c) => cropUnlocked(s, c.id)).slice(-ORDERS.recentCrops);
  const item = `${pool[Math.floor(rng() * pool.length)].id}.gold`;
  addItem(s, item, 1);
  return { ok: true, kind: e.kind, gold, dust, item };
}

// ---- Tiệm Mây ----
export const itemBeauty = (item: string) => mutantOf(item)?.beauty ?? SHOP.cropBeauty;
export const potBeauty = (p: Pot) => Math.floor((SHOP.potBeauty[potDef(p.def).rarity] * (10 + p.plus)) / 10);
export function beauty(s: GameState) {
  const { stands, shelves } = s.extra.shop;
  return stands.reduce<number>((a, id) => { const p = findPot(s, id); return a + (p ? potBeauty(p) : 0); }, 0)
    + shelves.reduce<number>((a, x) => a + (x ? itemBeauty(x) : 0), 0);
}
/** Phần trăm khách trả thêm nhờ tiệm đẹp. */
export const charm = (s: GameState) => { const b = beauty(s); return Math.floor((SHOP.charm * b) / (b + SHOP.charmHalf)); };
/** Số món nhiều nhất một khách mua. */
export const takeOf = (s: GameState) => SHOP.take + s.tiers;
const visitMs = SHOP.every * 1000;
/** Quầy hàng tính tới lúc `now`: khách lần lượt ghé, xoay vòng qua các món. Hết hàng thì không ai tới. */
export function guests(s: GameState, now: number) {
  const shop = s.extra.shop, goods = shop.goods.map((x) => ({ ...x })), pct = 100 + charm(s), take = takeOf(s);
  let came = 0, units = 0, till = shop.till;
  for (let left = goods.length ? Math.floor((now - shop.since) / visitMs) : 0; left > 0 && goods.length; left--) {
    const i = (shop.served + shop.waiting + came++) % goods.length, x = goods[i], n = Math.min(x.n, take);
    till += Math.floor((itemPrice(x.item) * n * pct) / 100);
    units += n;
    x.n -= n;
    if (!x.n) goods.splice(i, 1);
  }
  return { waiting: shop.waiting + came, till, goods, units, came, next: shop.since + (came + 1) * visitMs };
}
/** Ghi lại các lượt mua đã xong. Gọi trước khi đổi hàng hoặc đồ trưng bày để khách cũ vẫn trả theo giá cũ. */
function settle(s: GameState, now: number) {
  const shop = s.extra.shop, g = guests(s, now);
  shop.since = g.goods.length ? shop.since + g.came * visitMs : now;
  Object.assign(shop, { waiting: g.waiting, till: g.till, goods: g.goods });
  s.stats.sold += g.units;
}
/** Bày thêm lên quầy; số âm là cất bớt về kho. */
export function stock(s: GameState, item: string, amount: number, now: number): Result {
  settle(s, now);
  const { goods } = s.extra.shop, i = goods.findIndex((x) => x.item === item), have = i < 0 ? 0 : goods[i].n;
  if (!Number.isInteger(amount) || !amount) return fail('Số lượng không hợp lệ');
  if (amount > 0 ? (s.produce[item] ?? 0) < amount : have < -amount) return fail('Không đủ nông sản');
  addItem(s, item, -amount);
  if (i < 0) goods.push({ item, n: amount });
  else if (have + amount) goods[i].n += amount;
  else goods.splice(i, 1);
  return { ok: true };
}
/** Nông sản thường có thể bày; `keep` thì chừa lại đủ cho các đơn đang mở. */
export function stockable(s: GameState, keep: boolean) {
  const need: Record<string, number> = {};
  if (keep) for (const o of s.orders) for (const i of o.items) need[i.crop] = (need[i.crop] ?? 0) + i.n;
  return CROPS.map((c) => ({ item: c.id, n: (s.produce[c.id] ?? 0) - (need[c.id] ?? 0) })).filter((x) => x.n > 0);
}
export function stockAll(s: GameState, keep: boolean, now: number): Result<{ stocked: number }> {
  const all = stockable(s, keep);
  if (!all.length) return fail(keep ? 'Nông sản trong kho đang để dành cho đơn hàng' : 'Kho đang trống');
  for (const x of all) stock(s, x.item, x.n, now);
  return { ok: true, stocked: all.reduce((a, x) => a + x.n, 0) };
}
export function setStand(s: GameState, ix: number, potId: number | null, now: number): Result {
  const { stands } = s.extra.shop;
  if (!(ix >= 0 && ix < stands.length)) return fail('Bệ này chưa mở');
  if (potId !== null) {
    if (!findPot(s, potId)) return fail('Không tìm thấy chậu');
    if (isPlaced(s, potId)) return fail('Chậu đang ở chỗ khác');
  } else if (stands[ix] === null) return fail('Bệ đang trống');
  settle(s, now);
  stands[ix] = potId;
  return { ok: true };
}
export function setShelf(s: GameState, ix: number, item: string | null, now: number): Result {
  const { shelves } = s.extra.shop, old = shelves[ix];
  if (!(ix >= 0 && ix < shelves.length)) return fail('Không có kệ này');
  if (item === null && old === null) return fail('Kệ đang trống');
  if (item !== null && !(s.produce[item] > 0)) return fail('Không đủ nông sản');
  settle(s, now);
  if (item !== null) s.produce[item]--;
  if (old !== null) addItem(s, old, 1);
  shelves[ix] = item;
  return { ok: true };
}
export function addStand(s: GameState): Result {
  const { stands } = s.extra.shop, price = SHOP.standPrices[stands.length - SHOP.stands];
  if (price === undefined) return fail('Tiệm đã đủ bệ trưng bày');
  if (s.gold < price) return fail('Không đủ Gold');
  s.gold -= price;
  stands.push(null);
  return { ok: true };
}
/** Thu tiền khách đã trả. */
export function greet(s: GameState, now: number): Result<{ guests: number; gold: number }> {
  settle(s, now);
  const shop = s.extra.shop, n = shop.waiting, gold = shop.till;
  if (!n) return fail('Chưa có khách nào mua hàng');
  s.gold += gold;
  s.stats.goldEarned += gold;
  shop.served += n;
  shop.waiting = shop.till = 0;
  s.extra.today.greet += n;
  return { ok: true, guests: n, gold };
}

// ---- Vòng quay ----
export const weekOf = (day: number) => Math.floor((day + 3) / 7); // tuần bắt đầu từ thứ Hai
/** Các chậu nổi bật của một vòng trong tuần, bậc cao đứng trước. */
export const featured = (wheel: WheelId, day: number) => FEATURED.picks[wheel].map(([rarity, shift]) => {
  const pool = POTS.filter((p) => p.rarity === rarity);
  return pool[(weekOf(day) + shift) % pool.length].id;
});
/** Quay 1 hoặc 10 lượt. `isNew[i]` cho biết chậu thứ i là mẫu lần đầu có. */
export function wish(s: GameState, wheel: WheelId, n: number, rng: Rng): Result<{ pots: Pot[]; isNew: boolean[] }> {
  if (n !== 1 && n !== 10) return fail('Số lượt không hợp lệ');
  const w = WHEELS[wheel], price = n === 10 ? w.ten : w.cost, purse = wheel === 'gem' ? 'gems' : 'gold';
  if (s[purse] < price) return fail(wheel === 'gem' ? 'Không đủ Kim Cương' : 'Không đủ Gold');
  s[purse] -= price;
  const pots: Pot[] = [], isNew: boolean[] = [], count = s.extra.wish;
  let best = 0;
  for (let i = 0; i < n; i++) {
    let r = RARITIES.length - 1, roll = Math.floor(rng() * 10_000);
    while (r > 0 && roll >= w.odds[r]) roll -= w.odds[r--];
    if (i === 9 && best < w.sure) r = Math.max(r, w.sure);
    if (++count[wheel] >= w.pity.after) r = Math.max(r, w.pity.rarity);
    if (r >= w.pity.rarity) count[wheel] = 0;
    best = Math.max(best, r);
    const pool = POTS.filter((p) => p.rarity === r).map((p) => p.id), star = featured(wheel, s.daily.day).find((id) => potDef(id).rarity === r), v = rng();
    const def = !star ? pool[Math.floor(v * pool.length)] : v < FEATURED.share ? star : pool[Math.floor(((v - FEATURED.share) / (1 - FEATURED.share)) * pool.length)];
    isNew.push(!s.discovered.includes(def));
    pots.push(addPot(s, def));
  }
  count.n += n;
  return { ok: true, pots, isNew };
}

// ---- Hứng sao và hành trình ----
export const xpNeed = (s: GameState) => xpToNext(s.level);
export const medalOf = (score: number) => PLAY.medals.reduce((best, m, i) => (score >= m.score ? i : best), 0);
/** Ghi một lượt hứng sao. Điểm do trình duyệt báo lên, nên thưởng có trần và giới hạn lượt mỗi ngày. */
export function playGame(s: GameState, score: number): Result<{ medal: number; gold: number; dust: number; gems: number; xp: number; levelUps: number }> {
  if (!(score >= 0)) return fail('Điểm không hợp lệ');
  if (s.extra.today.plays >= PLAY.perDay) return fail('Hôm nay đã hết lượt có thưởng');
  const medal = medalOf(score), m = PLAY.medals[medal], gold = m.gold * s.tiers, xp = Math.floor((xpToNext(s.level) * m.xpPct) / 100);
  s.extra.today.plays++;
  s.extra.plays++;
  s.gold += gold;
  s.dust += m.dust;
  s.gems += m.gems;
  return { ok: true, medal, gold, dust: m.dust, gems: m.gems, xp, levelUps: addXp(s, xp) };
}
export const chapterReady = (s: GameState) => !!JOURNEY[s.extra.journey]?.tasks.every(([id, goal]) => metric(s, id) >= goal);
export function nextChapter(s: GameState, rng: Rng): Result<Won> {
  const c = JOURNEY[s.extra.journey];
  if (!c) return fail('Bạn đã đi hết hành trình');
  if (!chapterReady(s)) return fail('Chưa xong các việc của chặng này');
  s.extra.journey++;
  return { ok: true, ...award(s, c.prize, rng) };
}

// ---- Người làm vườn ----
const ROUND = HELP.round * 60_000;
/** Số người được làm cùng lúc. */
export const helperRoom = (s: GameState) => (s.tiers < HELP.from ? 0 : Math.min(HELPERS.length, 1 + Math.floor((s.tiers - HELP.from) / HELP.every)));
export const helperReady = (s: GameState, id: string) => { const h = helperDef(id); return h.gems ? s.extra.helpers.owned.includes(id) : s.tiers >= h.tiers; };
/** Số vòng trong một ca, tính cả vòng đầu ngay lúc giao việc. */
export const roundsOf = (id: string) => (helperDef(id).hours * 60) / HELP.round + 1;
export function helperFee(s: GameState, id: string) {
  const k = SLOTS_PER_TIER * roundsOf(id) * helperDef(id).feePct;
  return Math.max(0, ...CROPS.filter((c) => cropUnlocked(s, c.id)).map((c) => Math.floor(((c.price - c.seed) * k) / (100 * Math.ceil(c.minutes / HELP.round)))));
}
/** Làm các vòng đã tới giờ. Người làm hái không ra Bụi Mây hay đột biến, không tính nhiệm vụ và sao thành thạo. */
function work(s: GameState, now: number, rng: Rng) {
  for (const j of s.extra.helpers.jobs) {
    if (j.done) continue;
    const h = helperDef(j.who);
    while (j.at + ROUND <= Math.min(now, j.until)) {
      const t = (j.at += ROUND);
      for (let ix = j.tier * SLOTS_PER_TIER; ix < (j.tier + 1) * SLOTS_PER_TIER; ix++) {
        const slot = s.slots[ix];
        if (h.pick && slot.plant && t >= slot.plant.readyAt) {
          const crop = slot.plant.crop, bonus = potBonus(findPot(s, slot.pot)!), sure = Math.floor(bonus);
          const n = 1 + sure + (rng() < bonus - sure ? 1 : 0), xp = Math.floor((cropDef(crop).xp * HELP.xpPct) / 100);
          addItem(s, crop, n);
          addXp(s, xp);
          j.got[crop] = (j.got[crop] ?? 0) + n;
          j.xp += xp;
          s.extra.helpers.n++;
          slot.plant = null;
        }
        if (h.plant && j.crop && j.seeds > 0 && slot.pot !== null && !slot.plant) {
          j.seeds--;
          j.planted++;
          s.extra.helpers.n++;
          sow(s, ix, j.crop, t);
        }
        if (h.water && slot.plant && !slot.plant.watered && t < slot.plant.readyAt) {
          sprinkle(slot.plant, t);
          j.watered++;
          s.extra.helpers.n++;
        }
      }
    }
    if (now >= j.until) { j.done = true; refund(s, j); }
  }
}
/** Trả lại tiền hạt giống chưa dùng. */
function refund(s: GameState, j: Job) {
  if (j.crop) s.gold += j.seeds * cropDef(j.crop).seed;
  j.seeds = 0;
}
/** Giao một ca. Trả trước tiền thuê và tiền hạt giống. */
export function hire(s: GameState, who: string, tier: number, crop: string | null, seeds: number, now: number, rng: Rng): Result {
  const h = helperDef(who), all = s.extra.helpers;
  if (!(tier >= 0 && tier < s.tiers)) return fail('Tầng này chưa mở');
  if (!helperReady(s, who)) return fail(h.gems ? 'Bạn chưa có người này' : `Cần mở tầng ${h.tiers}`);
  if (all.jobs.some((j) => !j.done && j.who === who)) return fail(`${h.name} đang làm ở tầng khác`);
  if (all.jobs.some((j) => !j.done && j.tier === tier)) return fail('Tầng này đã có người làm');
  if (all.jobs.filter((j) => !j.done).length >= helperRoom(s)) return fail('Đã đủ số người làm cùng lúc');
  if (h.plant ? seeds < 0 || seeds > SLOTS_PER_TIER * roundsOf(who) || (seeds > 0 && !crop) : seeds !== 0 || crop !== null) return fail('Số hạt giống không hợp lệ');
  if (crop && !cropUnlocked(s, crop)) return fail('Chưa mở khóa cây này');
  const cost = helperFee(s, who) + (crop ? seeds * cropDef(crop).seed : 0);
  if (s.gold < cost) return fail('Không đủ Gold');
  s.gold -= cost;
  all.jobs = all.jobs.filter((j) => !j.done || (j.who !== who && j.tier !== tier));
  all.jobs.push({ who, tier, crop, seeds, at: now - ROUND, until: now + h.hours * 3_600_000, done: false, got: {}, planted: 0, watered: 0, xp: 0 });
  work(s, now, rng);
  return { ok: true };
}
/** Cho người làm ở một tầng về nghỉ, hoặc cất kết quả của ca đã xong. */
export function dismiss(s: GameState, tier: number): Result {
  const all = s.extra.helpers, j = all.jobs.find((x) => x.tier === tier);
  if (!j) return fail('Tầng này không có người làm');
  refund(s, j);
  all.jobs = all.jobs.filter((x) => x !== j);
  return { ok: true };
}
export function buyHelper(s: GameState, who: string): Result {
  const h = helperDef(who);
  if (!h.gems) return fail('Người này không bán');
  if (s.extra.helpers.owned.includes(who)) return fail('Bạn đã có người này');
  if (!payGems(s, h.gems)) return fail('Không đủ Kim Cương');
  s.extra.helpers.owned.push(who);
  return { ok: true };
}

/** Ảnh đại diện, danh hiệu và vẻ ngoài của tiệm: chỉ chọn trong những gì có sẵn. */
export interface Look { avatar: string; title: string; awning: string; sign: string; hello: string }
export function setLook(s: GameState, look: Look): Result {
  const [kind, id] = look.avatar.split(':');
  const mine = kind === 'crop' ? !!cropDef(id) && cropUnlocked(s, id) : kind === 'pot' && s.discovered.includes(id);
  if (!mine || look.avatar !== `${kind}:${id}`) return fail('Bạn chưa có hình này');
  if (!titlesOf(s).includes(look.title)) return fail('Bạn chưa có danh hiệu này');
  if (!AWNINGS.some((x) => x.id === look.awning) || !SIGNS.includes(look.sign) || !HELLOS.includes(look.hello)) return fail('Mẫu này không có');
  s.extra.look = { avatar: look.avatar, title: look.title };
  Object.assign(s.extra.shop, { awning: look.awning, sign: look.sign, hello: look.hello });
  return { ok: true };
}
