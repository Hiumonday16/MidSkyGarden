// Mọi con số cân bằng nằm ở đây (plan 1.2, mục 4–7 và 11; thời gian cây và M3 chỉnh sau đợt chơi thử). Không hardcode ở UI.

export type Rarity = 0 | 1 | 2 | 3;

export interface CropDef {
  id: string; name: string; icon: string;
  minutes: number; seed: number; price: number; xp: number;
  /** Tỷ lệ rơi 1 Bụi Mây mỗi lần thu hoạch, tăng theo thời gian trồng. */
  dust: number;
  level: number; tier: number;
}
export interface PotDef {
  id: string; name: string; rarity: Rarity;
}
export interface TierDef { name: string; level: number; gold: number }

export const CROPS: CropDef[] = [
  { id: 'carrot', name: 'Cà rốt', icon: '🥕', minutes: 0.5, seed: 3, price: 4, xp: 1, dust: 0.002, level: 1, tier: 1 },
  { id: 'strawberry', name: 'Dâu', icon: '🍓', minutes: 3, seed: 5, price: 11, xp: 7, dust: 0.02, level: 2, tier: 1 },
  { id: 'sunflower', name: 'Hướng dương', icon: '🌻', minutes: 12, seed: 12, price: 37, xp: 22, dust: 0.08, level: 3, tier: 1 },
  { id: 'pumpkin', name: 'Bí ngô', icon: '🎃', minutes: 40, seed: 25, price: 90, xp: 62, dust: 0.25, level: 6, tier: 2 },
  { id: 'grape', name: 'Nho', icon: '🍇', minutes: 180, seed: 60, price: 240, xp: 160, dust: 0.8, level: 8, tier: 2 },
  { id: 'moonflower', name: 'Hoa trăng', icon: '🌸', minutes: 360, seed: 100, price: 400, xp: 260, dust: 1, level: 11, tier: 3 },
  { id: 'tulip', name: 'Tulip', icon: '🌷', minutes: 10, seed: 15, price: 42, xp: 24, dust: 0.08, level: 16, tier: 4 },
  { id: 'daisy', name: 'Cúc họa mi', icon: '🌼', minutes: 30, seed: 30, price: 105, xp: 68, dust: 0.22, level: 21, tier: 5 },
  { id: 'lavender', name: 'Oải hương', icon: '🪻', minutes: 90, seed: 60, price: 230, xp: 150, dust: 0.6, level: 26, tier: 6 },
  { id: 'rose', name: 'Hoa hồng', icon: '🌹', minutes: 240, seed: 120, price: 470, xp: 310, dust: 1, level: 31, tier: 7 },
  { id: 'hydrangea', name: 'Cẩm tú cầu', icon: '💠', minutes: 480, seed: 180, price: 780, xp: 520, dust: 1, level: 36, tier: 8 },
  { id: 'lotus', name: 'Sen hồng', icon: '🪷', minutes: 20, seed: 40, price: 120, xp: 70, dust: 0.16, level: 41, tier: 9 },
  { id: 'bush-violet', name: 'Bụi hoa tím', icon: '🟣', minutes: 60, seed: 90, price: 290, xp: 190, dust: 0.45, level: 51, tier: 12 },
  { id: 'bush-rose', name: 'Bụi hồng leo', icon: '🌹', minutes: 180, seed: 180, price: 660, xp: 430, dust: 1, level: 61, tier: 15 },
  { id: 'bush-meadow', name: 'Bụi hoa đồng', icon: '💐', minutes: 480, seed: 300, price: 1400, xp: 900, dust: 1, level: 76, tier: 20 },
  { id: 'bush-cosmos', name: 'Bụi cánh bướm', icon: '🌸', minutes: 45, seed: 150, price: 460, xp: 290, dust: 0.4, level: 91, tier: 25 },
  { id: 'bush-hydrangea', name: 'Bụi tú cầu', icon: '🔵', minutes: 240, seed: 400, price: 1500, xp: 950, dust: 1, level: 106, tier: 30 },
  { id: 'bush-daisy', name: 'Bụi cúc vàng', icon: '🌼', minutes: 600, seed: 700, price: 3000, xp: 1900, dust: 1, level: 136, tier: 40 },
];

export const POTS: PotDef[] = [
  { id: 'clay', name: 'Đất Nung', rarity: 0 },
  { id: 'porcelain', name: 'Sứ Trắng', rarity: 0 },
  { id: 'pine', name: 'Gỗ Thông', rarity: 0 },
  { id: 'pebble', name: 'Đá Cuội', rarity: 0 },
  { id: 'slate', name: 'Gốm Khói', rarity: 0 },
  { id: 'indigo', name: 'Men Lam', rarity: 1 },
  { id: 'mint', name: 'Bạc Hà', rarity: 1 },
  { id: 'peach', name: 'Đào Phai', rarity: 1 },
  { id: 'wisteria', name: 'Tử Đằng', rarity: 1 },
  { id: 'dewglass', name: 'Sương Thủy Tinh', rarity: 2 },
  { id: 'bronze', name: 'Đồng Cổ', rarity: 2 },
  { id: 'coral', name: 'Hoa Rừng', rarity: 2 },
  { id: 'jade', name: 'Ngọc Lục', rarity: 2 },
  { id: 'crescent', name: 'Sao Đêm', rarity: 3 },
  { id: 'rainbow', name: 'Cầu Vồng', rarity: 3 },
  { id: 'ruby', name: 'Hồng Ngọc', rarity: 3 },
];

export const RARITIES = [
  { name: 'Thường', color: '#7d8b94', bonus: 0, recycle: 2 },
  { name: 'Tốt', color: '#3f9d6b', bonus: 0.05, recycle: 5 },
  { name: 'Hiếm', color: '#3b7dd1', bonus: 0.1, recycle: 12 },
  { name: 'Sử thi', color: '#8d53c9', bonus: 0.2, recycle: 30 },
];

/** Cứ 10 tầng là một vùng mây. */
export const REGIONS = ['Mây Sớm', 'Mây Chiều', 'Mây Đêm', 'Mây Cầu Vồng', 'Mây Tuyết', 'Mây Sấm', 'Mây Lửa', 'Mây Ngọc', 'Mây Sao', 'Thiên Đỉnh'];
export const TIER_COUNT = 100;
/** Làm tròn hai, ba chữ số đầu cho dễ đọc. */
const nice = (n: number) => { const k = 10 ** Math.max(0, Math.floor(Math.log10(n)) - (n < 1e6 ? 1 : 2)); return Math.round(n / k) * k; };
export const TIERS: TierDef[] = Array.from({ length: TIER_COUNT }, (_, i) => ({
  name: REGIONS[Math.floor(i / 10)], level: tierLevel(i), gold: i ? nice(2500 * i ** 2.6) : 0,
}));
/** Mười tầng đầu cách nhau 5 cấp, sau đó 4 rồi 3 cấp vì mỗi cấp tốn nhiều XP hơn. */
function tierLevel(i: number) { return 1 + 5 * Math.min(i, 10) + 4 * Math.min(Math.max(i - 10, 0), 10) + 3 * Math.max(i - 20, 0); }
export const SLOTS_PER_TIER = 8;

/** Phần tử i là lần nâng từ +i lên +(i+1) bằng Gold và Bụi Mây. */
export const ENHANCE = [
  { rate: 1, gold: 50, dust: 1 },
  { rate: 1, gold: 100, dust: 2 },
  { rate: 1, gold: 200, dust: 3 },
  { rate: 0.95, gold: 350, dust: 4 },
  { rate: 0.9, gold: 600, dust: 6 },
  { rate: 0.8, gold: 900, dust: 8 },
  { rate: 0.7, gold: 1400, dust: 11 },
  { rate: 0.6, gold: 2100, dust: 15 },
  { rate: 0.5, gold: 3000, dust: 20 },
  { rate: 0.42, gold: 4300, dust: 27 },
  { rate: 0.35, gold: 6100, dust: 36 },
  { rate: 0.28, gold: 8300, dust: 48 },
  { rate: 0.22, gold: 11000, dust: 64 },
  { rate: 0.17, gold: 14500, dust: 85 },
  { rate: 0.12, gold: 18000, dust: 110 },
  { rate: 0.08, gold: 22000, dust: 140 },
];
export const MAX_PLUS = ENHANCE.length;
/** Mỗi lần trượt cộng thêm từng này lần tỷ lệ gốc cho lần sau. */
export const PITY_STEP = 0.25;
export const PLUS_BONUS = 0.05;

/**
 * Đập bằng phôi: tỷ lệ = tổng giá phôi / (giá cần của cấp × hệ số độ hiếm chậu chính), không vượt quá trần của cấp.
 * Giá phôi = giá gốc theo độ hiếm + keepPct% tổng giá cần của các cấp đã lên. Số nguyên để client và server ra y hệt nhau.
 */
export const FORGE = {
  maxFodder: 3,
  need: [150, 163, 270, 480, 825, 1425, 2550, 4350, 7500, 12750, 21750, 36750, 63000, 106500, 180000, 300000],
  cap: [1, 0.98, 0.96, 0.94, 0.92, 0.9, 0.86, 0.82, 0.78, 0.74, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45],
  price: [150, 400, 1250, 6000],
  rarityPct: [100, 125, 150, 200],
  keepPct: 80,
};

export const FUSE_FEE = [100, 500, 4000];
export const FUSE_UP_RATE = 0.4;
export const FUSE_DUST_REFUND = 0.5;

export const WATER_CUT = 0.1;
export const COMMON_POT_PRICE = 150;
/** Người mới nhận sẵn từng này mẫu chậu Thường đầu danh sách. */
export const STARTER_POTS = 4;
/** Đủ để đập và ghép chậu ngay trong vài phút đầu. */
export const START_GOLD = 200;
/** Tặng sẵn vài Bụi Mây để người chơi thử đập chậu sớm. */
export const START_DUST = 3;
/** Hai chậu trùng mẫu trong kho để người chơi ghép thử sớm. */
export const START_SPARES = ['clay', 'clay'];
/** Riêng bản offline: thời gian chạy nhanh để thấy cả vòng lặp trong một buổi chơi thử. */
export const DEFAULT_SPEED = 10;

// ---- Đơn hàng Mây ----
export const ORDERS = {
  count: 3,
  /** Phút chờ khách mới sau khi giao xong, và sau khi bỏ đơn. */
  waitDelivered: 5, waitDiscarded: 10,
  /** Mỗi loại cần từ min đến max nông sản; cây càng lâu thì cần càng ít. */
  min: 3, max: 12,
  sizes: [{ minutes: 5, max: 10 }, { minutes: 60, max: 7 }, { minutes: 1e9, max: 4 }],
  /** Chỉ hỏi mấy loại cây mở gần đây nhất. */
  recentCrops: 4,
  twoCropsRate: 0.4,
  /** Cứ thêm từng này tầng thì mỗi đơn đặt nhiều thêm một lần nữa, để đơn không bị nhỏ so với vườn lớn. */
  growTiers: 4,
  /** XP thưởng, tính theo % XP của số nông sản đã giao. */
  xpPct: 20,
  /** Đơn đặc biệt, mỗi ngày một đơn. */
  special: { extra: 2, pct: 20, dust: 5 },
};

/** Giá trị vườn càng cao thì khách trả càng nhiều (pct cộng thêm so với bán nhanh) và đặt đơn càng lớn. */
export const VALUE_TIERS = [
  { name: 'Vườn nhỏ', value: 0, pct: 30 },
  { name: 'Vườn xinh', value: 3_000, pct: 35 },
  { name: 'Vườn đẹp', value: 15_000, pct: 40 },
  { name: 'Vườn nổi tiếng', value: 60_000, pct: 45 },
  { name: 'Vườn huyền thoại', value: 200_000, pct: 50 },
  { name: 'Vườn thần tiên', value: 1_000_000, pct: 55 },
  { name: 'Vườn thiên giới', value: 10_000_000, pct: 60 },
];
export const POT_VALUES = [150, 400, 1200, 4000];

export interface DecorDef { id: string; name: string; price: number; tier: number }
/** Mỗi món có chỗ riêng cạnh tên tầng. Các bụi hoa giờ là cây trồng. */
export const DECOR: DecorDef[] = [
  { id: 'orange', name: 'Cây Cam', price: 2000, tier: 1 },
  { id: 'apple', name: 'Cây Táo', price: 8000, tier: 2 },
  { id: 'sakura', name: 'Cây Anh Đào', price: 20000, tier: 3 },
];

export type QuestKind = 'harvest' | 'deliver' | 'enhance';
export interface QuestDef { id: QuestKind; name: string; goal: number; gold: number; dust: number; pot?: Rarity }
/** Gold thưởng nhân với số tầng đang có. `pot` là độ hiếm của chậu được tặng. */
export const QUESTS: QuestDef[] = [
  { id: 'harvest', name: 'Thu hoạch 10 cây', goal: 10, gold: 50, dust: 2 },
  { id: 'deliver', name: 'Giao 3 đơn hàng', goal: 3, gold: 100, dust: 3 },
  { id: 'enhance', name: 'Đập chậu 3 lần', goal: 3, gold: 0, dust: 0, pot: 1 },
];
/** Ngày mới bắt đầu lúc 0 giờ Việt Nam. */
export const DAY_OFFSET_HOURS = 7;

export const xpToNext = (level: number) => 22 * level * level;
export const cropDef = (id: string) => CROPS.find((c) => c.id === id)!;
export const potDef = (id: string) => POTS.find((p) => p.id === id)!;
export const decorDef = (id: string) => DECOR.find((d) => d.id === id)!;
