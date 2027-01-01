// Luật chơi thuần: không đụng DOM, không tự lấy giờ hay random, để sau này chuyển lên server.
import {
  ACHIEVEMENTS, ACH_PRIZES, ALBUM_POT, AWNINGS, BOOSTS, CHECKIN, COMEBACK, COMPOST_WORTH, CUT_CAP, DAY_CHEST, DAY_ENDS, DIG_REST, DROP, EGG_EVERY, GREEN, GROUND, KNACKS, PALS, PROTECT, SEASON_PCT, SPOTS, STYLES,
  TRAITS, TRAIT_COST, TRAIT_FROM, WEATHER, WEEK_CHEST, WEEK_TASKS, COMMON_POT_PRICE, CROPS, DAY_OFFSET_HOURS, DECOR, DEFAULT_SPEED, ENHANCE, EVENTS,
  FEATURED, FIRST_TITLE, FORGE, FUSE_DUST_REFUND, FUSE_FEE, FUSE_SURE, FUSE_UP, GEM_CROP, GEM_POT, HELLOS, HELP, HELPERS, JOURNEY, MAX_PLUS, MUTANTS, ORDERS, PLAY, PLUS_BONUS, POTS, POT_VALUES,
  QUESTS, RACK, RACK_PRICE, RARITIES, SHOP, WINGS_PCT, SIGNS, SLOTS_PER_TIER, STARS, STARTER_POTS, STAR_CUT, STREET_TITLE, START_DUST, START_GEMS, START_GOLD, START_SPARES,
  TIERS, TIER_GEMS, VALUE_TIERS, WATER_CUT, WHEELS, ALBUMS, albumDef, cropDef, decorDef, groundDef, helperDef, potDef, styleDef, xpToNext, type Bag, type BagId, type BoostId, type Metric, type Prize, type QuestDef, type TraitId, type WheelId, SIT, FOLK, TET, GUESTS,
} from './config';

export const SAVE_VERSION = 3;

export interface Pot { id: number; def: string; plus: number; locked: boolean; trait?: TraitId; /** Chậu quà, không bán ở Chợ chậu được. */ bound?: true; /** Bán được từ lúc này (bản online). */ hold?: number }
/** `used`: các loại món tăng tốc đã dùng cho cây. `helped`: đã được một người bạn giúp. */
export interface Plant { crop: string; plantedAt: number; readyAt: number; watered: boolean; used?: BoostId[]; helped?: boolean }
/** `rest`: đất đang nghỉ tới lúc này, sau khi đào cây bằng xẻng. */
export interface Slot { pot: number | null; plant: Plant | null; rest?: number }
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
  /** Hái xong thì tự bày nông sản thường lên quầy. */
  auto: boolean;
}
/** Các phần thêm từ M7 đến M9. Server giữ nguyên cả cụm này trong một cột JSON, nên hai bên phải giống nhau từng trường. */
export interface Extra {
  /** Việc trong ngày ngoài ba việc ở `daily`. */
  today: {
    water: number; fuse: number; greet: number; gifts: number; plays: number;
    /** Số món tăng tốc đã dùng, đã mở rương ngày chưa, các chỗ đã dọn, số lần giúp từng vườn bạn bè. */
    boosts: number; chest: boolean; tidy: number[]; helps: Record<string, number>;
    /** Số lần ngồi cùng vườn đã có quà. */
    sits: number;
  };
  rack: { def: string; sold: boolean }[];
  /** Ngày điểm danh gần nhất và tổng số ngày đã điểm danh. */
  checkin: { day: number; n: number };
  /** Sự kiện gần nhất đã nhận quà. */
  gift: number;
  /** Số mốc đã nhận của từng thành tích. */
  achieved: Record<string, number>;
  /** Các bộ sưu tầm đã nhận quà. */
  albums: string[];
  /** Số lần đã thu hoạch từng loại cây. */
  grown: Record<string, number>;
  mutants: number;
  shop: Shop;
  /** Số lượt đã quay chưa gặp bậc được bảo đảm của mỗi vòng, và tổng số lượt đã quay. */
  wish: { gold: number; gem: number; n: number; /** Chậu Huyền Thoại đang nhắm ở vòng Kim Cương; `sure` là lần trước lệch nên lần sau chắc chắn đúng. */ aim: string | null; sure: boolean };
  look: { avatar: string; title: string };
  /** Các loại cây đã mở sớm bằng Kim Cương. */
  seeds: string[];
  /** Tổng số lượt chơi hứng sao có thưởng; số chặng hành trình đã xong. */
  plays: number; journey: number;
  /** Số lần ghép Huyền Thoại trượt liên tiếp. */
  fuseMiss: number;
  /** `owned` là người đã mua hẳn, `n` là tổng số việc đã làm giúp. */
  helpers: { owned: string[]; jobs: Job[]; n: number };
  bag: Record<BagId, number>;
  /** Số lần hái từ chậu Rồng Tiên; số chặng hành trình đã trả kinh nghiệm. */
  eggs: number; paid: number;
  /** Lúc đơn đặc biệt gần nhất tới; lúc đã tính mưa tới; lần vào game gần nhất. */
  special: number; sky: number; seen: number;
  /** Có quà mừng quay lại đang chờ. */
  back: boolean;
  week: { id: number; start: number[]; done: boolean };
  /** Điểm Sạch sẽ. */
  clean: number;
  /** Đồ trang trí đã mua, và món đang đặt ở từng chỗ (số tầng × SPOTS + chỗ). */
  ground: { owned: Record<string, number>; placed: Record<string, string> };
  styles: string[]; wear: Record<string, string>;
  pals: Record<string, { xp: number; day: number }>;
  /** Bạn bè đã giúp vườn mình: số lần trong ngày, và lời nhắn chưa xem. */
  aid: { day: number; n: number; by: Record<string, { water: number; feed: number }> };
  /** Điểm thân thiết với bạn bè; chậu vừa lên +16 để bạn bè chúc mừng. */
  ties: Record<string, number>; feat: { def: string; day: number } | null;
  /** Phố Mây: tuần đã xét giải gần nhất, hạng của tuần đó (0 là ngoài top 3), và số lần vào top 3. */
  crown: { week: number; place: number; n: number };
  /** Lúc ngồi xuống (0 là không ngồi) và tổng số lần đã ngồi đủ giờ. */
  sit: { from: number; n: number };
  /** Khách quen: số tim và số thư đã đọc. */
  folk: Record<string, { n: number; read: number }>;
  /** Phong bao Tết đã mở của năm đó. */
  tet: { year: number; n: number };
}
/** Một ca làm ở một tầng. `at` là lúc đi vòng gần nhất; hết ca thì `done` và chờ người chơi xem kết quả. */
export interface Job {
  who: string; tier: number; crop: string | null; seeds: number; at: number; until: number; done: boolean;
  got: Record<string, number>; planted: number; watered: number; xp: number;
}
export const newExtra = (): Extra => ({
  today: { water: 0, fuse: 0, greet: 0, gifts: 0, plays: 0, boosts: 0, chest: false, tidy: [], helps: {}, sits: 0 },
  rack: [], checkin: { day: 0, n: 0 }, gift: 0, achieved: {}, albums: [], grown: {}, mutants: 0,
  shop: {
    stands: Array(SHOP.stands).fill(null), shelves: Array(SHOP.shelves).fill(null), goods: [], since: 0, waiting: 0, till: 0, served: 0,
    awning: AWNINGS[0].id, sign: SIGNS[0], hello: HELLOS[0], auto: false,
  },
  wish: { gold: 0, gem: 0, n: 0, aim: null, sure: false },
  look: { avatar: `crop:${CROPS[0].id}`, title: FIRST_TITLE },
  seeds: [], plays: 0, journey: 0, fuseMiss: 0, helpers: { owned: [], jobs: [], n: 0 },
  bag: { goldTicket: 0, gemTicket: 0, compost: 0, silt: 0, sundial: 0 }, eggs: 0, paid: 0, special: 0, sky: 0, seen: 0, back: false,
  week: { id: 0, start: [], done: false }, clean: 15, ground: { owned: {}, placed: {} }, styles: [], wear: {}, pals: {},
  aid: { day: 0, n: 0, by: {} }, ties: {}, feat: null, crown: { week: 0, place: 0, n: 0 },
  sit: { from: 0, n: 0 }, folk: {}, tet: { year: 0, n: 0 },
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
  const pots = [...starters.map((p) => p.id), ...START_SPARES].map((def, i) => ({ id: i + 1, def, plus: 0, locked: false }));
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
/** Ô này được một chậu có cánh khác cùng tầng che chở. */
export function winged(s: GameState, ix: number) {
  const from = ix - (ix % SLOTS_PER_TIER);
  for (let i = from; i < from + SLOTS_PER_TIER; i++) if (i !== ix) { const p = slotPot(s, i); if (p && potDef(p.def).power === 'wings') return true; }
  return false;
}
// ---- Trời, mùa ----
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
export const dayOf = (now: number) => Math.floor((now + DAY_OFFSET_HOURS * HOUR) / DAY);
export const weekOf = (day: number) => Math.floor((day + 3) / 7); // tuần bắt đầu từ thứ Hai
/** Mỗi mùa một tuần: 0 Xuân, 1 Hạ, 2 Thu, 3 Đông. */
export const seasonOf = (now: number) => weekOf(dayOf(now)) % 4;
export const inSeason = (crop: string, now: number) => cropDef(crop).season === seasonOf(now);
const seasonPct = (crop: string, now: number) => 100 + (inSeason(crop, now) ? SEASON_PCT : 0);
/** Buổi trong ngày của game: 0 bình minh, 1 ngày, 2 hoàng hôn, 3 đêm. */
export const phaseOf = (now: number) => { const m = (now / MIN) % DAY_ENDS[3]; return DAY_ENDS.findIndex((e) => m < e); };
export type Sky = 'sun' | 'rain' | 'after';
export interface Spell { kind: Sky; from: number; to: number }
/** Đợt thời tiết thứ `i`. Tính từ số thứ tự nên ai cũng gặp cùng lúc. */
function spellOf(i: number): Spell {
  const h = (i * 6053 + 2917) % 10007, from = (i * WEATHER.every + (h % (WEATHER.every - WEATHER.sun - WEATHER.after))) * MIN;
  const kind = Math.floor(h / 97) % 2 ? 'rain' : 'sun';
  return { kind, from, to: from + WEATHER[kind] * MIN };
}
/** Thời tiết lúc này, null là trời thường. */
export function weatherAt(now: number): Spell | null {
  const e = spellOf(Math.floor(now / (WEATHER.every * MIN)));
  if (now < e.from) return null;
  if (now < e.to) return e;
  return e.kind === 'rain' && now < e.to + WEATHER.after * MIN ? { kind: 'after', from: e.to, to: e.to + WEATHER.after * MIN } : null;
}
/** Đợt thời tiết kế tiếp. */
export function nextWeather(now: number): Spell {
  const i = Math.floor(now / (WEATHER.every * MIN)), e = spellOf(i);
  return now < e.from ? e : spellOf(i + 1);
}

// ---- Xanh mát ----
/** Điểm Xanh mát 0–100, gồm trang trí, sạch sẽ, tươi tốt. `level` là mức đang đạt. */
export function greenOf(s: GameState) {
  const { ground, clean } = s.extra, count: Record<string, number> = {};
  for (const id of Object.values(ground.placed)) count[id] = (count[id] ?? 0) + 1;
  let decor = s.decor.length * GREEN.tree;
  for (const g of GROUND) if (count[g.id]) decor += g.green + (count[g.id] - 1) * Math.floor(g.green / 2);
  for (const set of new Set(GROUND.map((g) => g.set))) if (GROUND.every((g) => g.set !== set || count[g.id])) decor += GREEN.set;
  decor = Math.min(GREEN.decor, decor);
  const kinds = new Set<string>();
  let growing = 0, wet = 0;
  for (const { plant } of s.slots) if (plant) { kinds.add(plant.crop); growing++; if (plant.watered) wet++; }
  const lush = Math.min(GREEN.kinds, kinds.size * 2) + (growing ? Math.floor((GREEN.watered * wet) / growing) : 0);
  const total = decor + clean + lush;
  return { decor, clean, lush, total, level: GREEN.levels.reduce((best, l, i) => (total >= l.at ? i : best), 0) };
}
const greenPerk = (s: GameState) => GREEN.levels[greenOf(s).level];

// ---- Chậu hợp cây, đặc tính ----
/** Trồng đúng nhóm cây của chậu. Chậu Thần Thoại hợp mọi nhóm. */
export const fits = (def: string, crop: string) => potDef(def).rarity === 4 || potDef(def).group === cropDef(crop).group;
/** Đặc tính của chậu có đang tác dụng không. `crop` là cây đang trồng, dùng cho đặc tính theo nhóm cây. */
export function knackOn(def: string, crop: string | null, now: number) {
  const { knack, season } = potDef(def), sky = weatherAt(now)?.kind;
  switch (knack) {
    case 'day': return phaseOf(now) < 2;
    case 'night': return phaseOf(now) === 3;
    case 'rain': return sky === 'rain' || sky === 'after';
    case 'sun': return sky === 'sun';
    case 'season': return seasonOf(now) === season;
    case 'group': return !!crop && fits(def, crop);
    case 'near': return true;
    default: return false;
  }
}
export const traitPct = (p: Pot, id: TraitId) => (p.trait === id && p.plus >= TRAIT_FROM ? TRAITS[id].pct[p.plus - TRAIT_FROM] : 0);
/** Phần trăm cơ hội gấp đôi nhờ chậu bên cạnh. */
export function nearPct(s: GameState, ix: number) {
  let pct = 0;
  for (const i of [ix - 1, ix + 1]) {
    if (i < 0 || Math.floor(i / SLOTS_PER_TIER) !== Math.floor(ix / SLOTS_PER_TIER)) continue;
    const p = slotPot(s, i);
    if (p && potDef(p.def).knack === 'near') pct += KNACKS.near.pct;
  }
  return pct;
}

const baseMs = (crop: string) => cropDef(crop).minutes * MIN;
/** Thời gian trồng một cây (mili giây trong game). Mọi phần giảm giờ cộng lại có trần chung CUT_CAP. */
export function growMs(s: GameState, crop: string, ix = -1, now = 0) {
  const pot = slotPot(s, ix);
  let cut = STAR_CUT * stars(s, crop) + greenPerk(s).fast + (weatherAt(now)?.kind === 'sun' ? WEATHER.sunPct : 0);
  if (pot) cut += rarityOf(pot).fast + (fits(pot.def, crop) ? rarityOf(pot).fit : 0) + (winged(s, ix) ? WINGS_PCT : 0);
  return Math.floor((baseMs(crop) * (100 - Math.min(CUT_CAP, cut))) / 100);
}
/** Dời giờ chín sớm hơn, không vượt trần chung. Trả về false nếu cây đã ở trần. */
function hasten(plant: Plant, readyAt: number) {
  const at = Math.max(readyAt, plant.plantedAt + Math.floor((baseMs(plant.crop) * (100 - CUT_CAP)) / 100));
  if (at >= plant.readyAt) return false;
  plant.readyAt = at;
  return true;
}
/** Đặt cây vào ô. Chậu có cánh tự tưới ngay; trời đang mưa thì cây nào cũng được tưới. */
function sow(s: GameState, ix: number, crop: string, now: number) {
  const plant: Plant = { crop, plantedAt: now, readyAt: now + growMs(s, crop, ix, now), watered: false };
  if (potDef(slotPot(s, ix)!.def).power === 'wings' || weatherAt(now)?.kind === 'rain') sprinkle(plant, now);
  s.slots[ix].plant = plant;
}
const wetAt = (plant: Plant, now: number) => Math.floor(plant.readyAt - (plant.readyAt - now) * WATER_CUT);
/** Tưới xong thì cây chín lúc nào; cây đã ở trần thì giờ không đổi. */
export const afterWater = (plant: Plant, now: number) => { const p = { ...plant }; hasten(p, wetAt(plant, now)); return p.readyAt; };
function sprinkle(plant: Plant, now: number) {
  hasten(plant, wetAt(plant, now));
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
  p.plus >= MAX_PLUS ? 0 : ENHANCE[p.plus].rate;

/** Phí bảo vệ cho lần đập tới. Chậu +0 không có gì để mất nên không cần. */
export const protectFee = (p: Pot) => (p.plus > 0 && p.plus < MAX_PLUS ? ENHANCE[p.plus].gold * PROTECT : 0);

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
  if (now < (slot.rest ?? 0)) return fail('Đất đang nghỉ, chờ một chút');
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

/** Đào bỏ cây đang lớn. Mất hạt, ô nghỉ một lúc rồi mới trồng lại được. */
export function dig(s: GameState, slotIx: number, now: number): Result {
  const slot = s.slots[slotIx];
  if (!slot?.plant) return fail('Không có cây để đào');
  if (now >= slot.plant.readyAt) return fail('Cây đã chín, hãy thu hoạch');
  slot.plant = null;
  slot.rest = now + DIG_REST * MIN;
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
  Result<{ crop: string; amount: number; dust: number; mutant: string | null; tip: number; egg: boolean; levelUps: number }> {
  const slot = s.slots[slotIx];
  if (!slot?.plant) return fail('Không có cây để thu hoạch');
  if (now < slot.plant.readyAt) return fail('Cây chưa chín');
  const pot = findPot(s, slot.pot)!, { crop } = slot.plant, { knack, power } = potDef(pot.def), on = knackOn(pot.def, crop, now);
  const has = (...kinds: string[]) => (on && kinds.includes(knack!) ? KNACKS[knack!].pct : 0);
  const bonus = potBonus(pot) + (has('day', 'night') + nearPct(s, slotIx)) / 100, sure = Math.floor(bonus); // trên 100% thì chắc chắn gấp đôi, phần dư là cơ hội gấp ba
  let amount = 1 + sure + (rng() < bonus - sure ? 1 : 0);
  const golden = traitPct(pot, 'golden');
  if (golden && rng() < golden / 100) amount *= 3;
  const more = rarityOf(pot).dust + has('rain', 'sun'), dustOdds = (cropDef(crop).dust * (100 + more)) / 100, sureDust = Math.floor(dustOdds);
  const dust = sureDust + (rng() < dustOdds - sureDust ? 1 : 0);
  const luck = (rarityOf(pot).luck + has('season') + traitPct(pot, 'spirit')) * (weatherAt(now)?.kind === 'after' ? WEATHER.luck : 1);
  let roll = rng(), mutant: string | null = null;
  for (const m of MUTANTS) { const rate = (m.rate * luck) / 100; if (roll < rate) { mutant = m.id; break; } roll -= rate; }
  if (mutant && power === 'rainbow') mutant = 'rainbow';
  if (mutant) { addItem(s, `${crop}.${mutant}`, 1); s.extra.mutants++; }
  addItem(s, crop, amount);
  const tip = Math.floor((cropDef(crop).price * amount * (has('group') + traitPct(pot, 'aroma'))) / 100);
  s.gold += tip;
  s.stats.goldEarned += tip;
  let egg = false;
  if (power === 'eggs' && ++s.extra.eggs % EGG_EVERY === 0) { s.extra.bag.gemTicket++; egg = true; }
  s.extra.grown[crop] = (s.extra.grown[crop] ?? 0) + 1;
  s.dust += dust;
  slot.plant = null;
  s.stats.harvests++;
  s.daily.harvest++;
  return { ok: true, crop, amount, dust, mutant, tip, egg, levelUps: addXp(s, cropDef(crop).xp) };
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
  [a.pot, a.plant, a.rest, b.pot, b.plant, b.rest] = [b.pot, b.plant, b.rest, a.pot, a.plant, a.rest];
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
function addPot(s: GameState, def: string, bound = false): Pot {
  const pot: Pot = { id: s.nextPotId++, def, plus: 0, locked: false, ...(bound && { bound }) };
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

export interface Struck { success: boolean; from: number; plus: number; /** Trượt nhưng có bảo vệ nên giữ nguyên cấp. */ saved: boolean }
/** Cấp thấp nhất có thể rớt về khi trượt. */
export const dropFloor = (plus: number) => Math.max(0, plus - DROP);
/** Ghi kết quả một lần đập. Trượt thì về một cấp ngẫu nhiên trong 6 mốc gần nhất (tính cả cấp hiện tại), trừ khi có bảo vệ. */
function strike(s: GameState, p: Pot, success: boolean, safe: boolean, rng: Rng): Result<Struck> {
  const from = p.plus, saved = !success && safe && from > 0;
  s.stats.enhances++;
  s.daily.enhance++;
  if (success) {
    p.plus++;
    if (p.plus === MAX_PLUS) s.extra.feat = { def: p.def, day: s.daily.day };
  } else {
    s.stats.enhanceFails++;
    if (from > 0 && !saved) p.plus = dropFloor(from) + Math.floor(rng() * (from - dropFloor(from) + 1));
  }
  return { ok: true, success, from, plus: p.plus, saved };
}
export function enhance(s: GameState, potId: number, rng: Rng, safe = false): Result<Struck> {
  const p = findPot(s, potId);
  if (!p) return fail('Không tìm thấy chậu');
  if (p.plus >= MAX_PLUS) return fail('Chậu đã đạt cấp tối đa');
  const cost = ENHANCE[p.plus];
  const gold = cost.gold + (safe ? protectFee(p) : 0);
  if (s.gold < gold) return fail('Không đủ Gold');
  if (s.dust < cost.dust) return fail('Không đủ Bụi Mây');
  const success = rng() < enhanceRate(p);
  s.gold -= gold;
  s.dust -= cost.dust;
  return strike(s, p, success, safe, rng);
}
/** Chọn thuộc tính cho chậu từ +14. Lần đầu miễn phí, đổi lại thì tốn Bụi Mây. */
export function setTrait(s: GameState, potId: number, trait: TraitId): Result {
  const p = findPot(s, potId);
  if (!p) return fail('Không tìm thấy chậu');
  if (p.plus < TRAIT_FROM) return fail(`Cần chậu +${TRAIT_FROM}`);
  if (p.trait === trait) return fail('Chậu đang có thuộc tính này');
  if (p.trait) {
    if (s.dust < TRAIT_COST) return fail('Không đủ Bụi Mây');
    s.dust -= TRAIT_COST;
  }
  p.trait = trait;
  return { ok: true };
}

/** Giá của một chậu khi dùng làm phôi. */
export const forgePrice = (p: Pot) => FORGE.price[potDef(p.def).rarity]
  + Math.floor((FORGE.need.slice(0, p.plus).reduce((a, n) => a + n, 0) * FORGE.keepPct) / 100);
/** Giá cần để chắc chắn lên cấp (trước khi áp trần của cấp). */
export const forgeNeed = (p: Pot) => FORGE.need[p.plus] * FORGE.rarityPct[potDef(p.def).rarity];
/** Giá trị một phôi khi đập chậu `p`; phôi kém bậc hơn thì bị giảm. */
export const fodderWorth = (p: Pot, f: Pot) => Math.floor((forgePrice(f) * FORGE.lowPct[Math.min(FORGE.lowPct.length - 1, Math.max(0, potDef(p.def).rarity - potDef(f.def).rarity))]) / 100);
export const forgeRate = (p: Pot, fodder: Pot[]) =>
  p.plus >= MAX_PLUS ? 0 : Math.min(FORGE.cap[p.plus], (fodder.reduce((a, f) => a + fodderWorth(p, f), 0) * 100) / forgeNeed(p));
/** Tự chọn phôi: hết Thường rồi tới Hiếm, giá trị thấp vào trước, tới khi đủ ba phôi hoặc đạt trần. */
export function autoFodder(s: GameState, p: Pot): Pot[] {
  const list = s.pots.filter((x) => x.id !== p.id && potDef(x.def).rarity < 2 && isFree(s, x))
    .sort((a, b) => potDef(a.def).rarity - potDef(b.def).rarity || forgePrice(a) - forgePrice(b) || a.id - b.id);
  const out: Pot[] = [];
  for (const f of list) { if (out.length >= FORGE.maxFodder || (out.length && forgeRate(p, out) >= FORGE.cap[p.plus])) break; out.push(f); }
  return out;
}

/** Đập bằng phôi: phôi luôn mất, trượt cũng rớt cấp như đập bằng Gold. */
export function forge(s: GameState, potId: number, fodderIds: number[], rng: Rng, safe = false): Result<Struck> {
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
  const fee = safe ? protectFee(p) : 0;
  if (s.gold < fee) return fail('Không đủ Gold');
  const success = rng() < forgeRate(p, fodder);
  s.gold -= fee;
  s.pots = s.pots.filter((x) => !fodderIds.includes(x.id));
  return strike(s, p, success, safe, rng);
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
  const isNew = !s.discovered.includes(def), bound = !!findPot(s, aId)!.bound || !!findPot(s, bId)!.bound;
  if (potDef(findPot(s, aId)!.def).rarity === 3) s.extra.fuseMiss = upgraded ? 0 : s.extra.fuseMiss + 1;
  s.gold -= pv.fee;
  s.dust += pv.refund;
  s.pots = s.pots.filter((p) => p.id !== aId && p.id !== bId);
  s.stats.fusions++;
  s.extra.today.fuse++;
  return { ok: true, pot: addPot(s, def, bound), upgraded, isNew, refund: pv.refund };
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
  const ground = GROUND.reduce((a, g) => a + g.price * (s.extra.ground.owned[g.id] ?? 0), 0);
  return pots + ground + s.decor.reduce((a, d) => a + decorDef(d).price, 0) + TIERS.slice(0, s.tiers).reduce((a, t) => a + t.gold, 0);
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
  const price = items.reduce((a, i) => a + cropDef(i.crop).price * i.n * seasonPct(i.crop, at), 0); // cây đúng vụ thì đắt hơn
  const sum = (f: (c: (typeof CROPS)[number]) => number) => items.reduce((a, i) => a + f(cropDef(i.crop)) * i.n, 0);
  const pct = VALUE_TIERS[rank].pct + (special ? ORDERS.special.pct : 0);
  return {
    id: ++s.orderSeq, place, items, at,
    gold: Math.floor((price * (100 + pct)) / 10_000),
    xp: Math.max(1, Math.floor((sum((c) => c.xp) * ORDERS.xpPct) / 100)),
    dust: special ? ORDERS.special.dust : 0,
  };
}

/** Lúc đơn đặc biệt kế tiếp tới: nửa đêm, hoặc sớm hơn nếu vườn xanh mát. */
export function specialDue(s: GameState) {
  const from = s.extra.special, midnight = (dayOf(from) + 1) * DAY - DAY_OFFSET_HOURS * HOUR, { hours } = greenPerk(s);
  return hours === 24 ? midnight : Math.min(midnight, from + hours * HOUR);
}
/** Chạy trước mỗi hành động và khi vào game: khách mua hàng, mưa, người làm, đủ đơn, và sang ngày mới thì có nhiệm vụ mới. */
export function tick(s: GameState, now: number, rng: Rng) {
  const x = s.extra;
  settle(s, now);
  while (x.shop.shelves.length < SHOP.shelves + SHOP.rankShelves[shopRank(s)]) x.shop.shelves.push(null);
  rains(s, now, rng);
  if (x.seen && now - x.seen >= COMEBACK.days * DAY) x.back = true;
  x.seen = now;
  for (let i = 0; i < ORDERS.count; i++) if (!s.orders.some((o) => o.place === i)) s.orders.push(makeOrder(s, i, now, rng));
  const day = dayOf(now), fresh = s.daily.day !== day;
  if (fresh) {
    if (s.daily.day) x.clean = Math.max(GREEN.floor, x.clean - GREEN.fade * Math.max(0, day - s.daily.day));
    s.daily = { day, harvest: 0, deliver: 0, enhance: 0, claimed: [] };
    x.today = newExtra().today;
    x.rack = [];
  }
  if (x.week.id !== weekOf(day)) x.week = { id: weekOf(day), start: WEEK_TASKS.map(([id]) => metric(s, id)), done: false };
  if (!x.special && !fresh) x.special = now; // vườn cũ đã có đơn của hôm nay
  if ((!x.special || now >= specialDue(s)) && !s.orders.some((o) => o.place === SPECIAL)) { s.orders.push(makeOrder(s, SPECIAL, now, rng)); x.special = now; }
  if (!x.rack.length) fillRack(s, rng);
  while (x.paid < x.journey) addXp(s, chapterXp(s, x.paid++)); // người đã xong chặng cũ được nhận bù kinh nghiệm
  s.orders.sort((a, b) => a.place - b.place);
}
/** Tính các cơn mưa từ lần trước tới giờ, xen với việc của người làm vườn cho đúng thứ tự. */
function rains(s: GameState, now: number, rng: Rng) {
  const since = s.extra.sky ? Math.max(s.extra.sky, now - 2 * DAY) : now, every = WEATHER.every * MIN;
  for (let i = Math.floor(since / every); i <= Math.floor(now / every); i++) {
    const e = spellOf(i);
    if (e.kind !== 'rain' || e.from <= since || e.from > now) continue;
    work(s, e.from, rng);
    for (const { plant } of s.slots) if (plant && !plant.watered && plant.plantedAt <= e.from && e.from < plant.readyAt) sprinkle(plant, e.from);
  }
  work(s, now, rng);
  s.extra.sky = now;
}

export const canDeliver = (s: GameState, o: Order, now: number) => now >= o.at && o.items.every((i) => (s.produce[i.crop] ?? 0) >= i.n);

function nextOrder(s: GameState, done: Order, at: number, rng: Rng) {
  s.orders = s.orders.filter((o) => o !== done);
  if (done.place !== SPECIAL) s.orders.push(makeOrder(s, done.place, at, rng));
  s.orders.sort((a, b) => a.place - b.place);
}

export function deliver(s: GameState, orderId: number, now: number, rng: Rng): Result<{ gold: number; dust: number; gems: number; silt: number; levelUps: number }> {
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
  const silt = s.stats.delivered % ORDERS.siltEvery ? 0 : 1;
  s.extra.bag.silt += silt;
  const friend = folkOf(o.id);
  if (friend) s.extra.folk[friend] = { n: (s.extra.folk[friend]?.n ?? 0) + (o.place === SPECIAL ? FOLK.special : 1), read: s.extra.folk[friend]?.read ?? 0 };
  const levelUps = addXp(s, o.xp);
  nextOrder(s, o, now + ORDERS.waitDelivered * 60_000, rng);
  return { ok: true, gold: o.gold, dust: o.dust, gems, silt, levelUps };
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

export type Won = { gold: number; dust: number; gems: number; bag: Bag; pot?: Pot };
function award(s: GameState, prize: Prize, rng: Rng, def?: string): Won {
  const won = { gold: prize.gold * s.tiers, dust: prize.dust, gems: prize.gems ?? 0, bag: prize.bag ?? {} };
  for (const [id, n] of Object.entries(won.bag)) s.extra.bag[id as BagId] += n;
  s.gold += won.gold;
  s.dust += won.dust;
  s.gems += won.gems;
  if (def) return { ...won, pot: addPot(s, def, true) };
  if (prize.pot === undefined) return won;
  const pool = POTS.filter((p) => p.rarity === prize.pot);
  return { ...won, pot: addPot(s, pool[Math.floor(rng() * pool.length)].id, true) };
}

export function claim(s: GameState, questId: string, rng: Rng): Result<Won> {
  const q = questsOf(s.daily.day).find((x) => x.id === questId);
  if (!q) return fail('Nhiệm vụ này không có hôm nay');
  if (s.daily.claimed.includes(q.id)) return fail('Đã nhận thưởng hôm nay');
  if (questDone(s, q) < q.goal) return fail('Chưa hoàn thành nhiệm vụ');
  s.daily.claimed.push(q.id);
  return { ok: true, ...award(s, q, rng) };
}

/** Rương ngày: xong cả ba nhiệm vụ thì mở. */
export function openChest(s: GameState, rng: Rng): Result<Won> {
  if (s.extra.today.chest) return fail('Hôm nay đã mở rương');
  if (questsOf(s.daily.day).some((q) => !s.daily.claimed.includes(q.id))) return fail('Nhận thưởng đủ ba nhiệm vụ rồi mới mở được rương');
  s.extra.today.chest = true;
  return { ok: true, ...award(s, DAY_CHEST, rng) };
}
/** Số đã làm trong tuần của từng việc. */
export const weekDone = (s: GameState, i: number) => Math.max(0, metric(s, WEEK_TASKS[i][0]) - (s.extra.week.start[i] ?? 0));
export const weekReady = (s: GameState) => !s.extra.week.done && WEEK_TASKS.every(([, goal], i) => weekDone(s, i) >= goal);
export function openWeek(s: GameState, rng: Rng): Result<Won> {
  if (s.extra.week.done) return fail('Tuần này đã mở rương');
  if (!weekReady(s)) return fail('Chưa xong năm việc của tuần');
  s.extra.week.done = true;
  return { ok: true, ...award(s, WEEK_CHEST, rng) };
}
export function comeback(s: GameState, rng: Rng): Result<Won> {
  if (!s.extra.back) return fail('Chưa có quà quay lại');
  s.extra.back = false;
  return { ok: true, ...award(s, COMEBACK.prize, rng) };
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
/** Số mẫu đã có trong một bộ sưu tầm, và bộ đủ chậu mà chưa nhận quà. */
export const albumHave = (s: GameState, id: string) => albumDef(id).pots.filter((x) => s.discovered.includes(x)).length;
export const albumReady = (s: GameState, id: string) => !s.extra.albums.includes(id) && albumHave(s, id) === albumDef(id).pots.length;
export const albumsReady = (s: GameState) => ALBUMS.filter((x) => albumReady(s, x.id)).length;
export function claimAlbum(s: GameState, id: string, rng: Rng): Result<Won> {
  if (s.extra.albums.includes(id)) return fail('Đã nhận quà của bộ này');
  if (!albumReady(s, id)) return fail('Chưa đủ chậu của bộ này');
  s.extra.albums.push(id);
  return { ok: true, ...award(s, albumDef(id).prize, rng) };
}
export const titlesOf = (s: GameState) => [FIRST_TITLE, ...ACHIEVEMENTS.filter((a) => achStep(s, a.id) >= 2).map((a) => a.title), ...(s.extra.crown.n ? [STREET_TITLE] : [])];
/** Mái che đã mở theo cấp tiệm, hoặc nhờ từng vào top Phố Mây. */
export const awningOpen = (s: GameState, id: string) => { const a = AWNINGS.find((x) => x.id === id); return !!a && (a.crown ? s.extra.crown.n > 0 : shopRank(s) >= (a.rank ?? 0)); };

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
/** Vườn xanh mát thì khách tới thường hơn. */
export const visitMs = (s: GameState) => Math.floor((SHOP.every * 100_000) / (100 + greenPerk(s).guests));
/** Khách thứ `n` là ai trong tám khách quen, và có thích món này không. */
export const guestAt = (n: number) => n % SHOP.tastes.length;
const likes = (n: number, item: string) => cropDef(itemCrop(item)).group === SHOP.tastes[guestAt(n)];
/** Danh tiếng và cấp tiệm (từ 0). */
export const fame = (s: GameState) => s.extra.shop.served + s.stats.hearts * SHOP.heart;
export const shopRank = (s: GameState) => SHOP.ranks.filter((n) => fame(s) >= n).length - 1;
/** Quầy hàng tính tới lúc `now`: khách lần lượt ghé, xoay vòng qua các món. Hết hàng thì không ai tới. */
export function guests(s: GameState, now: number) {
  const shop = s.extra.shop, goods = shop.goods.map((x) => ({ ...x })), pct = 100 + charm(s), take = takeOf(s), every = visitMs(s);
  let came = 0, units = 0, till = shop.till;
  for (let left = goods.length ? Math.floor((now - shop.since) / every) : 0; left > 0 && goods.length; left--) {
    const who = shop.served + shop.waiting + came++, like = goods.findIndex((x) => likes(who, x.item));
    const i = like < 0 ? who % goods.length : like, x = goods[i], n = Math.min(x.n, take);
    till += Math.floor((itemPrice(x.item) * n * (pct + (like < 0 ? 0 : SHOP.tip)) * seasonPct(itemCrop(x.item), now)) / 10_000);
    units += n;
    x.n -= n;
    if (!x.n) goods.splice(i, 1);
  }
  return { waiting: shop.waiting + came, till, goods, units, came, next: shop.since + (came + 1) * every };
}
/** Ghi lại các lượt mua đã xong. Gọi trước khi đổi hàng hoặc đồ trưng bày để khách cũ vẫn trả theo giá cũ. */
function settle(s: GameState, now: number) {
  const shop = s.extra.shop, g = guests(s, now);
  shop.since = g.goods.length ? shop.since + g.came * visitMs(s) : now;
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
  settle(s, now); // tính khách cũ trước cả khi không có gì để bày, giống server
  const all = stockable(s, keep);
  if (!all.length) return fail(keep ? 'Nông sản trong kho đang để dành cho đơn hàng' : 'Kho đang trống');
  for (const x of all) stock(s, x.item, x.n, now);
  return { ok: true, stocked: all.reduce((a, x) => a + x.n, 0) };
}
/** Bật thì mỗi lần hái xong, nông sản thường tự lên quầy, vẫn chừa đủ cho đơn đang mở. */
export function setAuto(s: GameState, on: boolean, now: number): Result {
  s.extra.shop.auto = on;
  autoStock(s, now);
  return { ok: true };
}
export function autoStock(s: GameState, now: number) { if (s.extra.shop.auto) stockAll(s, true, now); }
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
/** Các chậu nổi bật của một vòng trong tuần, bậc cao đứng trước. */
export const featured = (wheel: WheelId, day: number) => FEATURED.picks[wheel].map(([rarity, shift]) => {
  const pool = POTS.filter((p) => p.rarity === rarity);
  return pool[(weekOf(day) + shift) % pool.length].id;
});
/** Chậu Huyền Thoại đang nhắm ở vòng Kim Cương; chưa chọn thì là chậu nổi bật của tuần. */
export const aimOf = (s: GameState) => s.extra.wish.aim ?? featured('gem', s.daily.day)[0];
/** Đổi chậu nhắm không làm mất số lượt bảo hiểm. */
export function setAim(s: GameState, def: string): Result {
  if (potDef(def).rarity !== 3) return fail('Chỉ chọn được chậu Huyền Thoại');
  s.extra.wish.aim = def;
  return { ok: true };
}
/** Số vé cho một lần bấm: quay 10 cũng chỉ tính 9 vé, giống như trả tiền. */
export const ticketsFor = (wheel: WheelId, n: number) => (n === 10 ? WHEELS[wheel].ten / WHEELS[wheel].cost : 1);
/** Phần vạn cộng thêm cho lượt kế tiếp khi đã `n` lượt liền chưa có bậc bảo đảm. */
export const wishLift = (wheel: WheelId, n: number) => Math.max(0, n + 1 - WHEELS[wheel].pity.from) * WHEELS[wheel].pity.step;
/** Quay 1 hoặc 10 lượt. `isNew[i]` cho biết chậu thứ i là mẫu lần đầu có. */
export function wish(s: GameState, wheel: WheelId, n: number, rng: Rng, ticket = false): Result<{ pots: Pot[]; isNew: boolean[] }> {
  if (n !== 1 && n !== 10) return fail('Số lượt không hợp lệ');
  const w = WHEELS[wheel], price = n === 10 ? w.ten : w.cost, purse = wheel === 'gem' ? 'gems' : 'gold';
  if (ticket) {
    const id = `${wheel}Ticket` as const;
    if (s.extra.bag[id] < ticketsFor(wheel, n)) return fail('Không đủ vé ước');
    s.extra.bag[id] -= ticketsFor(wheel, n);
  } else {
    if (s[purse] < price) return fail(wheel === 'gem' ? 'Không đủ Kim Cương' : 'Không đủ Gold');
    s[purse] -= price;
  }
  const pots: Pot[] = [], isNew: boolean[] = [], count = s.extra.wish;
  let best = 0;
  for (let i = 0; i < n; i++) {
    let r = RARITIES.length - 1, roll = Math.floor(rng() * 10_000);
    const lift = wishLift(wheel, count[wheel]), odd = () => w.odds[r] + (r === w.pity.rarity ? lift : 0);
    while (r > 0 && roll >= odd()) { roll -= odd(); r--; }
    if (i === 9 && best < w.sure) r = Math.max(r, w.sure);
    if (++count[wheel] >= w.pity.after) r = Math.max(r, w.pity.rarity);
    if (r >= w.pity.rarity) count[wheel] = 0;
    best = Math.max(best, r);
    const aimed = wheel === 'gem' && r === 3, star = aimed ? aimOf(s) : featured(wheel, s.daily.day).find((id) => potDef(id).rarity === r), v = rng();
    const pool = POTS.filter((p) => p.rarity === r && !(aimed && p.id === star)).map((p) => p.id);
    const def = !star ? pool[Math.floor(v * pool.length)] : v < FEATURED.share || (aimed && count.sure) ? star : pool[Math.floor(((v - FEATURED.share) / (1 - FEATURED.share)) * pool.length)];
    if (aimed) count.sure = def !== star; // lệch thì lần Huyền Thoại sau chắc chắn ra chậu đã chọn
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
const chapterXp = (s: GameState, i: number) => Math.floor((xpToNext(s.level) * JOURNEY[i].xpPct) / 100);
export function nextChapter(s: GameState, rng: Rng): Result<Won & { xp: number; levelUps: number }> {
  const c = JOURNEY[s.extra.journey];
  if (!c) return fail('Bạn đã đi hết hành trình');
  if (!chapterReady(s)) return fail('Chưa xong các việc của chặng này');
  const xp = chapterXp(s, s.extra.journey++);
  s.extra.paid = s.extra.journey;
  return { ok: true, ...award(s, c.prize, rng), xp, levelUps: addXp(s, xp) };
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
  let ended = false;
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
        if (h.plant && j.crop && j.seeds > 0 && slot.pot !== null && !slot.plant && t >= (slot.rest ?? 0)) {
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
    if (now >= j.until) { j.done = ended = true; refund(s, j); sweep(s); }
  }
  if (ended) autoStock(s, now);
}
/** Hết ca thì người làm dọn giúp một chỗ. */
function sweep(s: GameState) {
  const { tidy } = s.extra.today;
  for (let i = 0; i < GREEN.litter; i++) if (!tidy.includes(i)) { tidy.push(i); s.extra.clean = Math.min(GREEN.clean, s.extra.clean + GREEN.sweep); return; }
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

/** Tặng nông sản cho người làm vườn, mỗi ngày một lần. */
export function treat(s: GameState, who: string, crop: string): Result<{ liked: boolean; level: number; up: boolean }> {
  if (!helperReady(s, who)) return fail('Bạn chưa quen người này');
  const pal = s.extra.pals[who] ?? { xp: 0, day: 0 }, liked = PALS.likes[who] === crop;
  if (pal.day === s.daily.day) return fail('Hôm nay đã tặng quà rồi');
  if ((s.produce[crop] ?? 0) < PALS.n) return fail('Không đủ nông sản');
  s.produce[crop] -= PALS.n;
  const before = palLevel(pal.xp);
  pal.xp += liked ? PALS.like : PALS.other;
  pal.day = s.daily.day;
  s.extra.pals[who] = pal;
  return { ok: true, liked, level: palLevel(pal.xp), up: palLevel(pal.xp) > before };
}
export const palLevel = (xp: number) => PALS.levels.filter((n) => xp >= n).length;

// ---- Khách quen ----
/** Khách của một đơn, tính từ số thứ tự của đơn. */
export const orderGuest = (id: number) => (id * 5) % GUESTS.length;
/** Khách quen nào đặt đơn này, hoặc không phải khách quen. */
export const folkOf = (orderId: number) => Object.keys(FOLK.who).find((k) => FOLK.who[k] === orderGuest(orderId)) ?? null;
/** Số thư đã tới nhưng chưa mở của một khách quen. */
export const lettersOf = (s: GameState, who: string) => { const f = s.extra.folk[who]; return f ? FOLK.at.filter((n) => f.n >= n).length - f.read : 0; };
export function openLetter(s: GameState, who: string, rng: Rng): Result<Won> {
  if (lettersOf(s, who) < 1) return fail('Chưa có thư mới');
  return { ok: true, ...award(s, FOLK.prizes[s.extra.folk[who].read++], rng) };
}

// ---- Ngồi cùng vườn ----
export const SIT_MS = SIT.minutes * MIN;
export function sitDown(s: GameState, now: number): Result {
  s.extra.sit.from = now;
  return { ok: true };
}
/** Đứng dậy. Chưa đủ giờ thì thôi, không có quà và không mất gì. */
export function standUp(s: GameState, now: number): Result<Rested> {
  const { sit, today, ground } = s.extra, { from } = sit;
  if (!from) return fail('Bạn chưa ngồi xuống');
  sit.from = 0;
  if (now - from < SIT_MS) return { ok: true, done: false, gold: 0, dust: 0, item: null };
  sit.n++;
  const paid = today.sits < SIT.perDay, gold = paid ? SIT.gold * s.tiers : 0, dust = paid ? SIT.dust : 0, item = SIT.marks.find((m) => m.n === sit.n)?.item ?? null;
  if (paid) today.sits++;
  s.gold += gold;
  s.dust += dust;
  if (item) ground.owned[item] = (ground.owned[item] ?? 0) + 1;
  return { ok: true, done: true, gold, dust, item };
}
export interface Rested { done: boolean; gold: number; dust: number; item: string | null }

// ---- Tết ----
export const isTet = (day: number) => day >= TET.from && day <= TET.to;
export const tetOpened = (s: GameState) => (s.extra.tet.year === TET.year ? s.extra.tet.n : 0);
/** Còn phong bao mở được hôm nay không. */
export const tetReady = (s: GameState) => { const n = tetOpened(s); return isTet(s.daily.day) && n < TET.prizes.length && s.daily.day >= TET.from + n * TET.every; };
export function openTet(s: GameState, rng: Rng): Result<Won & { item: string | null }> {
  if (!tetReady(s)) return fail('Chưa có phong bao để mở');
  const n = tetOpened(s), item = n === TET.prizes.length - 1 ? TET.item : null, { owned } = s.extra.ground;
  s.extra.tet = { year: TET.year, n: n + 1 };
  if (item) owned[item] = (owned[item] ?? 0) + 1;
  return { ok: true, ...award(s, TET.prizes[n], rng), item };
}

// ---- Dọn dẹp, trang trí, kiểu dáng ----
export function tidyUp(s: GameState, spot: number): Result<{ clean: number }> {
  const { tidy } = s.extra.today;
  if (!(spot >= 0 && spot < GREEN.litter)) return fail('Không có gì để dọn ở đây');
  if (tidy.includes(spot)) return fail('Chỗ này đã sạch rồi');
  tidy.push(spot);
  s.extra.clean = Math.min(GREEN.clean, s.extra.clean + GREEN.sweep);
  return { ok: true, clean: s.extra.clean };
}
export function buyGround(s: GameState, id: string): Result {
  const g = groundDef(id), { owned } = s.extra.ground;
  if (s.tiers < g.tier) return fail(`Cần mở tầng ${g.tier}`);
  if (s.gold < g.price) return fail('Không đủ Gold');
  s.gold -= g.price;
  owned[id] = (owned[id] ?? 0) + 1;
  return { ok: true };
}
/** Số món còn trong kho, chưa đặt ra vườn. */
export const groundLeft = (s: GameState, id: string) => (s.extra.ground.owned[id] ?? 0) - Object.values(s.extra.ground.placed).filter((x) => x === id).length;
/** Đặt một món vào chỗ trống, hoặc cất đi khi `id` là null. */
export function layGround(s: GameState, spot: number, id: string | null): Result {
  const { placed } = s.extra.ground;
  if (!(spot >= 0 && spot < s.tiers * SPOTS)) return fail('Chỗ này chưa mở');
  if (id === null) {
    if (!placed[spot]) return fail('Chỗ này đang trống');
    delete placed[spot];
    return { ok: true };
  }
  if (groundLeft(s, id) < 1) return fail('Không còn món này trong kho');
  placed[spot] = id;
  return { ok: true };
}
/** Kéo một món sang chỗ khác; chỗ đó đang có đồ thì đổi chỗ. */
export function shiftGround(s: GameState, from: number, to: number): Result {
  const { placed } = s.extra.ground, a = placed[from], b = placed[to];
  if (!(to >= 0 && to < s.tiers * SPOTS)) return fail('Chỗ này chưa mở');
  if (!a || from === to) return fail('Không có món nào để dời');
  placed[to] = a;
  if (b) placed[from] = b; else delete placed[from];
  return { ok: true };
}
export function buyStyle(s: GameState, id: string): Result {
  const x = styleDef(id);
  if (s.extra.styles.includes(id)) return fail('Bạn đã có món này');
  if (s.gold < x.gold) return fail('Không đủ Gold');
  if (!payGems(s, x.gems)) return fail('Không đủ Kim Cương');
  s.gold -= x.gold;
  s.extra.styles.push(id);
  s.extra.wear[x.slot] = id;
  return { ok: true };
}
/** Mặc món đã mua; null là về kiểu ban đầu. */
export function wear(s: GameState, slot: string, id: string | null): Result {
  if (id === null) { delete s.extra.wear[slot]; return { ok: true }; }
  if (!s.extra.styles.includes(id) || styleDef(id).slot !== slot) return fail('Bạn chưa có món này');
  s.extra.wear[slot] = id;
  return { ok: true };
}
export const slotsOfStyle = [...new Set(STYLES.map((x) => x.slot))];

// ---- Tăng tốc ----
/** Dùng món này xong thì cây chín lúc nào. Trừ đúng như ghi trên món, chỉ không lùi quá lúc này. */
export function afterBoost(plant: Plant, item: BoostId, now: number) {
  const cut = item === 'compost' ? Math.floor((baseMs(plant.crop) * BOOSTS.compost) / 100) : item === 'silt' ? BOOSTS.silt * MIN : Math.floor(((plant.readyAt - now) * BOOSTS.sundial) / 100);
  return Math.max(now, plant.readyAt - cut);
}
/** Dùng tối đa `n` món tăng tốc cùng loại, cây chín thì dừng. Đồng hồ nắng tính cho cả tầng của ô đó. Có bao nhiêu dùng được bấy nhiêu. */
export function boost(s: GameState, item: BoostId, slotIx: number, now: number, n = 1): Result<{ slots: number[]; n: number }> {
  const { bag, today } = s.extra, slot = s.slots[slotIx];
  if (!slot) return fail('Ô chưa mở');
  if (bag[item] < 1) return fail('Bạn đã hết món này');
  const from = slotIx - (slotIx % SLOTS_PER_TIER), list = item === 'sundial' ? Array.from({ length: SLOTS_PER_TIER }, (_, i) => from + i) : [slotIx], slots: number[] = [];
  let count = 0;
  while (count < n && bag[item] > 0) {
    const growing = list.filter((ix) => (s.slots[ix].plant?.readyAt ?? 0) > now);
    if (!growing.length) break;
    for (const ix of growing) {
      const plant = s.slots[ix].plant!;
      plant.readyAt = afterBoost(plant, item, now);
      if (!plant.used?.includes(item)) plant.used = [...(plant.used ?? []), item];
      if (!count) slots.push(ix);
    }
    bag[item]--;
    count++;
  }
  if (!count) return fail('Không có cây đang lớn');
  today.boosts += count;
  return { ok: true, slots, n: count };
}
/** Cách dùng ít món nhất để cây chín: mỗi bước chọn món đang có giảm được nhiều giờ nhất. Các món giống nhau liền nhau thì gộp lại. */
export function boostPlan(s: GameState, plant: Plant, now: number) {
  const have = { ...s.extra.bag }, steps: { item: BoostId; n: number }[] = [], after = { ...plant };
  let count = 0;
  while (after.readyAt > now) {
    let best: BoostId | null = null, at = after.readyAt;
    for (const item of ['sundial', 'silt', 'compost'] as const) {
      const then = have[item] > 0 ? afterBoost(after, item, now) : after.readyAt;
      if (then < at && (item !== 'sundial' || at - then >= MIN)) { best = item; at = then; } // đồng hồ chỉ còn giảm được vài giây thì để dành
    }
    if (!best) break;
    after.readyAt = at;
    have[best]--;
    count++;
    const last = steps.at(-1);
    if (last?.item === best) last.n++; else steps.push({ item: best, n: 1 });
  }
  return { steps, count, readyAt: after.readyAt };
}
/** Giá trị nông sản cần để ủ được một Phân hữu cơ. */
export const compostNeed = (s: GameState) => COMPOST_WORTH * s.tiers;
export function brew(s: GameState, crop: string, n: number): Result<{ compost: number }> {
  if (!(n >= 1) || (s.produce[crop] ?? 0) < n) return fail('Không đủ nông sản');
  const made = Math.floor((cropDef(crop).price * n) / compostNeed(s));
  if (!made) return fail('Chưa đủ để ủ một phần phân');
  s.produce[crop] -= n;
  s.extra.bag.compost += made;
  return { ok: true, compost: made };
}

// ---- Gợi ý trồng nhanh ----
export interface Hint { crop: string; why: 'order' | 'quest' | 'gain'; n: number; order?: Order }
/** Số quả các đơn đang mở còn thiếu, đã trừ hàng trong kho và cây đang trồng. */
export function lacking(s: GameState, now: number) {
  const need: Record<string, number> = {};
  for (const o of s.orders) if (o.at <= now) for (const i of o.items) need[i.crop] = (need[i.crop] ?? 0) + i.n;
  for (const c of Object.keys(need)) { need[c] -= (s.produce[c] ?? 0) + s.slots.filter((x) => x.plant?.crop === c).length; if (need[c] <= 0) delete need[c]; }
  return need;
}
/** Cây nên trồng lúc này: đơn hàng còn thiếu, rồi nhiệm vụ hái, rồi cây lời nhất trong `away` phút người chơi hay vắng. */
export function suggest(s: GameState, now: number, away: number): Hint {
  const need = lacking(s, now), open = CROPS.filter((c) => cropUnlocked(s, c.id) && s.gold >= seedCost(s, c.id));
  for (const o of s.orders) for (const i of o.items) if (o.at <= now && need[i.crop] && open.some((c) => c.id === i.crop)) return { crop: i.crop, why: 'order', n: need[i.crop], order: o };
  const q = questsOf(s.daily.day).find((x) => x.kind === 'harvest'), gain = (c: (typeof CROPS)[number]) => c.price - c.seed;
  const left = q && !s.daily.claimed.includes(q.id) ? q.goal - questDone(s, q) - s.slots.filter((x) => x.plant).length : 0;
  const best = (limit: number) => open.filter((c) => c.minutes <= limit).sort((a, b) => gain(b) - gain(a))[0] ?? open[0] ?? CROPS[0];
  if (left > 0) return { crop: best(Math.min(away, 20)).id, why: 'quest', n: left };
  return { crop: best(away).id, why: 'gain', n: 0 };
}

/** Ảnh đại diện, danh hiệu và vẻ ngoài của tiệm: chỉ chọn trong những gì có sẵn. */
export interface Look { avatar: string; title: string; awning: string; sign: string; hello: string }
export function setLook(s: GameState, look: Look): Result {
  const [kind, id] = look.avatar.split(':');
  const mine = kind === 'crop' ? !!cropDef(id) && cropUnlocked(s, id) : kind === 'pot' && s.discovered.includes(id);
  if (!mine || look.avatar !== `${kind}:${id}`) return fail('Bạn chưa có hình này');
  if (!titlesOf(s).includes(look.title)) return fail('Bạn chưa có danh hiệu này');
  if (!awningOpen(s, look.awning) || !SIGNS.includes(look.sign) || !HELLOS.includes(look.hello)) return fail('Mẫu này không có');
  s.extra.look = { avatar: look.avatar, title: look.title };
  Object.assign(s.extra.shop, { awning: look.awning, sign: look.sign, hello: look.hello });
  return { ok: true };
}
