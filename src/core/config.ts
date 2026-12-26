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
];

export const POTS: PotDef[] = [
  { id: 'clay', name: 'Đất Nung', rarity: 0 },
  { id: 'porcelain', name: 'Sứ Trắng', rarity: 0 },
  { id: 'pine', name: 'Gỗ Thông', rarity: 0 },
  { id: 'pebble', name: 'Đá Cuội', rarity: 0 },
  { id: 'indigo', name: 'Men Lam', rarity: 1 },
  { id: 'mint', name: 'Bạc Hà', rarity: 1 },
  { id: 'peach', name: 'Đào Phai', rarity: 1 },
  { id: 'dewglass', name: 'Sương Thủy Tinh', rarity: 2 },
  { id: 'bronze', name: 'Đồng Cổ', rarity: 2 },
  { id: 'coral', name: 'Hoa Rừng', rarity: 2 },
  { id: 'crescent', name: 'Sao Đêm', rarity: 3 },
  { id: 'rainbow', name: 'Cầu Vồng', rarity: 3 },
];

export const RARITIES = [
  { name: 'Thường', color: '#7d8b94', bonus: 0, recycle: 2 },
  { name: 'Tốt', color: '#3f9d6b', bonus: 0.05, recycle: 5 },
  { name: 'Hiếm', color: '#3b7dd1', bonus: 0.1, recycle: 12 },
  { name: 'Sử thi', color: '#8d53c9', bonus: 0.2, recycle: 30 },
];

export const TIERS: TierDef[] = [
  { name: 'Mây Sớm', level: 1, gold: 0 },
  { name: 'Mây Chiều', level: 6, gold: 2500 },
  { name: 'Mây Đêm', level: 11, gold: 40000 },
];
export const SLOTS_PER_TIER = 6;

/** Phần tử i là lần nâng từ +i lên +(i+1). */
export const ENHANCE = [
  { rate: 1, gold: 50, dust: 1 },
  { rate: 1, gold: 100, dust: 2 },
  { rate: 1, gold: 250, dust: 3 },
  { rate: 0.8, gold: 800, dust: 5 },
  { rate: 0.6, gold: 2500, dust: 8 },
  { rate: 0.45, gold: 6000, dust: 12 },
  { rate: 0.3, gold: 12000, dust: 18 },
];
export const MAX_PLUS = ENHANCE.length;
export const PITY_STEP = 0.1;
export const PLUS_BONUS = 0.05;

export const FUSE_FEE = [100, 500, 4000];
export const FUSE_UP_RATE = 0.4;
export const FUSE_DUST_REFUND = 0.5;

export const WATER_CUT = 0.1;
export const COMMON_POT_PRICE = 150;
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
  { name: 'Vườn huyền thoại', value: 120_000, pct: 50 },
];
export const POT_VALUES = [150, 400, 1200, 4000];

export interface DecorDef { id: string; name: string; price: number; tier: number }
/** Mỗi món có chỗ riêng trong vườn: hai món mỗi tầng, hai món cuối trên đỉnh mây. */
export const DECOR: DecorDef[] = [
  { id: 'rose', name: 'Bụi Hồng', price: 500, tier: 1 },
  { id: 'violet', name: 'Bụi Hoa Tím', price: 1000, tier: 1 },
  { id: 'hydrangea', name: 'Cẩm Tú Cầu', price: 2000, tier: 2 },
  { id: 'meadow', name: 'Luống Hoa Đồng', price: 4000, tier: 2 },
  { id: 'orange', name: 'Cây Cam', price: 7000, tier: 3 },
  { id: 'apple', name: 'Cây Táo', price: 11000, tier: 3 },
  { id: 'daisy', name: 'Luống Cúc Vàng', price: 15000, tier: 3 },
  { id: 'sakura', name: 'Cây Anh Đào', price: 20000, tier: 3 },
];

export type QuestKind = 'harvest' | 'deliver';
export interface QuestDef { id: QuestKind; name: string; goal: number; gold: number; dust: number }
export const QUESTS: QuestDef[] = [
  { id: 'harvest', name: 'Thu hoạch 10 cây', goal: 10, gold: 50, dust: 2 },
  { id: 'deliver', name: 'Giao 3 đơn hàng', goal: 3, gold: 100, dust: 3 },
];
/** Ngày mới bắt đầu lúc 0 giờ Việt Nam. */
export const DAY_OFFSET_HOURS = 7;

export const xpToNext = (level: number) => 22 * level * level;
export const cropDef = (id: string) => CROPS.find((c) => c.id === id)!;
export const potDef = (id: string) => POTS.find((p) => p.id === id)!;
export const decorDef = (id: string) => DECOR.find((d) => d.id === id)!;
