// Mọi con số cân bằng nằm ở đây (plan 1.2, mục 4–7 và 11; thời gian cây và M3 chỉnh sau đợt chơi thử). Không hardcode ở UI.

export type Rarity = 0 | 1 | 2 | 3 | 4;

export interface CropDef {
  id: string; name: string; icon: string;
  minutes: number; seed: number; price: number; xp: number;
  /** Tỷ lệ rơi 1 Bụi Mây mỗi lần thu hoạch, tăng theo thời gian trồng. */
  dust: number;
  level: number; tier: number;
}
export interface PotDef { power?: 'rainbow' | 'wings';
  id: string; name: string; rarity: Rarity;
  /** Gợi ý hiện ở bộ sưu tập khi mẫu hiếm còn là bóng đen. */
  hint?: string;
}
export interface TierDef { name: string; level: number; gold: number }

export const CROPS: CropDef[] = [
  { id: 'carrot', name: 'Cà rốt', icon: '🥕', minutes: 0.5, seed: 3, price: 4, xp: 1, dust: 0.002, level: 1, tier: 1 },
  { id: 'strawberry', name: 'Dâu', icon: '🍓', minutes: 4, seed: 5, price: 12, xp: 8, dust: 0.03, level: 2, tier: 1 },
  { id: 'sunflower', name: 'Hướng dương', icon: '🌻', minutes: 20, seed: 16, price: 52, xp: 33, dust: 0.12, level: 3, tier: 1 },
  { id: 'pumpkin', name: 'Bí ngô', icon: '🎃', minutes: 60, seed: 30, price: 115, xp: 80, dust: 0.35, level: 3, tier: 2 },
  { id: 'grape', name: 'Nho', icon: '🍇', minutes: 240, seed: 70, price: 285, xp: 190, dust: 1, level: 4, tier: 2 },
  { id: 'moonflower', name: 'Hoa trăng', icon: '🌸', minutes: 480, seed: 120, price: 470, xp: 300, dust: 1, level: 5, tier: 3 },
  { id: 'tulip', name: 'Tulip', icon: '🌷', minutes: 20, seed: 20, price: 65, xp: 42, dust: 0.14, level: 6, tier: 3 },
  { id: 'daisy', name: 'Cúc họa mi', icon: '🌼', minutes: 50, seed: 40, price: 145, xp: 96, dust: 0.34, level: 8, tier: 4 },
  { id: 'lavender', name: 'Oải hương', icon: '🪻', minutes: 150, seed: 80, price: 310, xp: 205, dust: 0.9, level: 11, tier: 5 },
  { id: 'rose', name: 'Hoa hồng', icon: '🌹', minutes: 300, seed: 135, price: 520, xp: 340, dust: 1, level: 14, tier: 6 },
  { id: 'hydrangea', name: 'Cẩm tú cầu', icon: '💠', minutes: 600, seed: 205, price: 900, xp: 590, dust: 1, level: 17, tier: 7 },
  { id: 'lotus', name: 'Sen hồng', icon: '🪷', minutes: 35, seed: 55, price: 152, xp: 86, dust: 0.25, level: 20, tier: 8 },
  { id: 'tomato', name: 'Cà chua', icon: '🍅', minutes: 30, seed: 45, price: 135, xp: 79, dust: 0.21, level: 23, tier: 9 },
  { id: 'corn', name: 'Ngô', icon: '🌽', minutes: 90, seed: 90, price: 295, xp: 180, dust: 0.6, level: 26, tier: 10 },
  { id: 'bush-violet', name: 'Bụi hoa tím', icon: '🟣', minutes: 120, seed: 135, price: 400, xp: 240, dust: 0.78, level: 29, tier: 11 },
  { id: 'peony', name: 'Mẫu đơn', icon: '🌸', minutes: 180, seed: 140, price: 530, xp: 340, dust: 1, level: 32, tier: 12 },
  { id: 'blueberry', name: 'Việt quất', icon: '🫐', minutes: 40, seed: 65, price: 205, xp: 125, dust: 0.29, level: 35, tier: 13 },
  { id: 'bush-rose', name: 'Bụi hồng leo', icon: '🌹', minutes: 240, seed: 215, price: 755, xp: 470, dust: 1, level: 38, tier: 14 },
  { id: 'watermelon', name: 'Dưa hấu', icon: '🍉', minutes: 420, seed: 220, price: 1140, xp: 760, dust: 1, level: 47, tier: 17 },
  { id: 'orchid', name: 'Lan hồ điệp', icon: '🌺', minutes: 150, seed: 190, price: 630, xp: 380, dust: 0.9, level: 50, tier: 18 },
  { id: 'bush-meadow', name: 'Bụi hoa đồng', icon: '💐', minutes: 600, seed: 340, price: 1610, xp: 1050, dust: 1, level: 56, tier: 20 },
  { id: 'bougainvillea', name: 'Hoa giấy', icon: '🌺', minutes: 60, seed: 135, price: 390, xp: 230, dust: 0.44, level: 62, tier: 22 },
  { id: 'bush-cosmos', name: 'Bụi cánh bướm', icon: '🌸', minutes: 90, seed: 225, price: 605, xp: 350, dust: 0.7, level: 71, tier: 25 },
  { id: 'pineapple', name: 'Dứa', icon: '🍍', minutes: 210, seed: 310, price: 1080, xp: 660, dust: 1, level: 80, tier: 28 },
  { id: 'bush-hydrangea', name: 'Bụi tú cầu', icon: '🔵', minutes: 360, seed: 510, price: 1740, xp: 1050, dust: 1, level: 86, tier: 30 },
  { id: 'chrysanthemum', name: 'Cúc mâm xôi', icon: '🏵️', minutes: 120, seed: 300, price: 910, xp: 530, dust: 0.78, level: 101, tier: 35 },
  { id: 'bush-daisy', name: 'Bụi cúc vàng', icon: '🌼', minutes: 720, seed: 780, price: 3230, xp: 2000, dust: 1, level: 116, tier: 40 },
  { id: 'dragonfruit', name: 'Thanh long', icon: '🐉', minutes: 300, seed: 540, price: 1960, xp: 1200, dust: 1, level: 131, tier: 45 },
  { id: 'crystal', name: 'Hoa pha lê', icon: '💎', minutes: 480, seed: 710, price: 2960, xp: 1850, dust: 1, level: 146, tier: 50 },
  { id: 'starflower', name: 'Hoa sao băng', icon: '🌠', minutes: 720, seed: 1000, price: 5200, xp: 3300, dust: 1, level: 176, tier: 60 },
];

export const POTS: PotDef[] = [
  { id: 'clay', name: 'Đất Nung', rarity: 0 },
  { id: 'porcelain', name: 'Sứ Trắng', rarity: 0 },
  { id: 'pine', name: 'Gỗ Thông', rarity: 0 },
  { id: 'pebble', name: 'Đá Cuội', rarity: 0 },
  { id: 'slate', name: 'Gốm Khói', rarity: 0 },
  { id: 'bamboo', name: 'Tre Đan', rarity: 0 },
  { id: 'indigo', name: 'Men Lam', rarity: 1 },
  { id: 'mint', name: 'Bạc Hà', rarity: 1 },
  { id: 'peach', name: 'Đào Phai', rarity: 1 },
  { id: 'gear', name: 'Bánh Răng', rarity: 1 },
  { id: 'aquarium', name: 'Bể Cá', rarity: 1 },
  { id: 'frost', name: 'Băng Giá', rarity: 1 },
  { id: 'coral', name: 'Hoa Rừng', rarity: 2 },
  { id: 'dewglass', name: 'Sương Thủy Tinh', rarity: 2 },
  { id: 'bronze', name: 'Đồng Cổ', rarity: 2 },
  { id: 'amethyst', name: 'Tinh Thể', rarity: 2 },
  { id: 'dragon', name: 'Rồng Ngọc', rarity: 2 },
  { id: 'lava', name: 'Dung Nham', rarity: 2 },
  { id: 'candy', name: 'Bánh Kẹo', rarity: 2 },
  { id: 'crescent', name: 'Sao Đêm', rarity: 3, hint: 'Giữ một mảnh trời khuya trong lòng chậu.' },
  { id: 'stump', name: 'Gốc Cây Thần', rarity: 3, hint: 'Có ánh lửa nhỏ ngủ trong thân gỗ già.' },
  { id: 'cauldron', name: 'Vạc Phù Thủy', rarity: 3, hint: 'Lúc nào cũng sôi, dù không ai nhóm bếp.' },
  { id: 'neon', name: 'Neon', rarity: 3, hint: 'Đến từ một thành phố không bao giờ tắt đèn.' },
  { id: 'rainbow', name: 'Cầu Vồng', rarity: 4, power: 'rainbow', hint: 'Hai Huyền Thoại gặp nhau sau cơn mưa.' },
  { id: 'angel', name: 'Cánh Thiên Thần', rarity: 4, power: 'wings', hint: 'Tìm đến người có bộ sưu tập gần trọn vẹn.' },
];

/**
 * Sức mạnh theo độ hiếm: `bonus` cơ hội thu gấp đôi, `fast` % thời gian cây chín được giảm, `dust` % cơ hội Bụi Mây tăng thêm,
 * `luck` % so với tỷ lệ đột biến thường.
 */
export const RARITIES = [
  { name: 'Thường', color: '#6f7d86', bonus: 0, fast: 0, dust: 0, luck: 100, recycle: 1 },
  { name: 'Hiếm', color: '#2f7fc4', bonus: 0.05, fast: 4, dust: 0, luck: 100, recycle: 4 },
  { name: 'Cực Hiếm', color: '#8d53c9', bonus: 0.1, fast: 8, dust: 25, luck: 100, recycle: 12 },
  { name: 'Huyền Thoại', color: '#c26a12', bonus: 0.2, fast: 12, dust: 50, luck: 150, recycle: 30 },
  { name: 'Thần Thoại', color: '#c93a7c', bonus: 0.3, fast: 18, dust: 100, luck: 200, recycle: 80 },
];
/** Cánh Thiên Thần làm các chậu khác cùng tầng chín nhanh thêm từng này phần trăm. Nhiều chậu không cộng dồn. */
export const WINGS_PCT = 10;
/** Phép riêng, chỉ chậu Thần Thoại có. */
export const POWERS = {
  rainbow: { name: 'Cầu vồng sau mưa', text: 'Cây đột biến từ chậu này luôn là bản Cầu Vồng, bán giá gấp 25 lần.' },
  wings: { name: 'Đôi cánh che chở', text: `Trồng xong là cây được tưới ngay. Các chậu khác cùng tầng chín nhanh thêm ${WINGS_PCT}%.` },
};

/** Cứ 10 tầng là một vùng mây. */
export const REGIONS = ['Mây Sớm', 'Mây Chiều', 'Mây Đêm', 'Mây Cầu Vồng', 'Mây Tuyết', 'Mây Sấm', 'Mây Lửa', 'Mây Ngọc', 'Mây Sao', 'Thiên Đỉnh'];
export const TIER_COUNT = 100;
/** Làm tròn hai, ba chữ số đầu cho dễ đọc. */
const nice = (n: number) => { const k = 10 ** Math.max(0, Math.floor(Math.log10(n)) - (n < 1e6 ? 1 : 2)); return Math.round(n / k) * k; };
export const TIERS: TierDef[] = Array.from({ length: TIER_COUNT }, (_, i) => ({
  name: REGIONS[Math.floor(i / 10)], level: tierLevel(i), gold: [0, 200, 800, 3000, 11000][i] ?? nice(300 * i ** 3),
}));
/** Hai tầng đầu mở ngay trong buổi chơi đầu, sau đó cứ 3 cấp một tầng. */
function tierLevel(i: number) { return [1, 3, 5][i] ?? 3 * i - 1; }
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
 * Giá gốc bám theo số Gold để ghép ra chậu đó, cộng thêm phần thưởng cho chậu hiếm.
 * Giá phôi = giá gốc theo độ hiếm + keepPct% tổng giá cần của các cấp đã lên. Số nguyên để client và server ra y hệt nhau.
 */
export const FORGE = {
  maxFodder: 3,
  need: [150, 163, 270, 480, 825, 1425, 2550, 4350, 7500, 12750, 21750, 36750, 63000, 106500, 180000, 300000],
  cap: [1, 0.98, 0.96, 0.94, 0.92, 0.9, 0.86, 0.82, 0.78, 0.74, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45],
  price: [150, 750, 3500, 18000, 100000],
  rarityPct: [100, 125, 150, 200, 250],
  keepPct: 80,
};

export const FUSE_FEE = [100, 500, 4000, 30000];
/** Tỷ lệ lên bậc theo độ hiếm của hai chậu đem ghép: cùng mẫu và khác mẫu. */
export const FUSE_UP = { twin: [1, 1, 0.6, 0.1], mixed: [0.4, 0.4, 0.25, 0.04] };
/** Ghép Huyền Thoại trượt nhiều lần thì lần thứ này chắc chắn ra Thần Thoại. */
export const FUSE_SURE = 20;
export const FUSE_DUST_REFUND = 0.5;

export const WATER_CUT = 0.1;
export const COMMON_POT_PRICE = 60;
/** Người mới nhận sẵn từng này mẫu chậu Thường đầu danh sách. */
export const STARTER_POTS = 4;
/** Đủ để đập và ghép chậu ngay trong vài phút đầu. */
export const START_GOLD = 200;
/** Tặng sẵn vài Bụi Mây để người chơi thử đập chậu sớm. */
export const START_DUST = 3;
/** Kim Cương cho ba lượt quay đầu tiên. */
export const START_GEMS = 30;
/** Mỗi tầng mới mở được tặng từng này Kim Cương. */
export const TIER_GEMS = 5;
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
  special: { extra: 2, pct: 20, dust: 5, gems: 3 },
};

/** Giá trị vườn càng cao thì khách trả càng nhiều (pct cộng thêm so với giá gốc) và đặt đơn càng lớn. */
export const VALUE_TIERS = [
  { name: 'Vườn nhỏ', value: 0, pct: 30 },
  { name: 'Vườn xinh', value: 3_000, pct: 35 },
  { name: 'Vườn đẹp', value: 15_000, pct: 40 },
  { name: 'Vườn nổi tiếng', value: 60_000, pct: 45 },
  { name: 'Vườn huyền thoại', value: 200_000, pct: 50 },
  { name: 'Vườn thần tiên', value: 1_000_000, pct: 55 },
  { name: 'Vườn thiên giới', value: 10_000_000, pct: 60 },
];
export const POT_VALUES = [60, 200, 900, 4000, 15000];

export interface DecorDef { id: string; name: string; price: number; tier: number }
/** Mỗi món có chỗ riêng cạnh tên tầng. Các bụi hoa giờ là cây trồng. */
export const DECOR: DecorDef[] = [
  { id: 'orange', name: 'Cây Cam', price: 2000, tier: 1 },
  { id: 'apple', name: 'Cây Táo', price: 8000, tier: 2 },
  { id: 'sakura', name: 'Cây Anh Đào', price: 20000, tier: 3 },
];

/** Việc được đếm trong ngày. */
export type QuestKind = 'harvest' | 'water' | 'deliver' | 'greet' | 'enhance' | 'fuse';
export interface QuestDef { id: string; kind: QuestKind; name: string; goal: number; gold: number; dust: number; gems?: number; pot?: Rarity }
/** Mỗi ngày lấy một nhiệm vụ ở mỗi nhóm, xoay vòng theo ngày. Gold thưởng nhân với số tầng; `pot` là độ hiếm của chậu được tặng. */
export const QUESTS: QuestDef[][] = [
  [
    { id: 'harvest', kind: 'harvest', name: 'Thu hoạch 10 cây', goal: 10, gold: 50, dust: 2 },
    { id: 'water', kind: 'water', name: 'Tưới 12 cây', goal: 12, gold: 50, dust: 2 },
    { id: 'harvest25', kind: 'harvest', name: 'Thu hoạch 25 cây', goal: 25, gold: 90, dust: 3 },
  ],
  [
    { id: 'deliver', kind: 'deliver', name: 'Giao 3 đơn hàng', goal: 3, gold: 100, dust: 3, gems: 3 },
    { id: 'greet', kind: 'greet', name: 'Bán hàng cho 30 khách', goal: 30, gold: 100, dust: 3, gems: 3 },
    { id: 'deliver5', kind: 'deliver', name: 'Giao 5 đơn hàng', goal: 5, gold: 160, dust: 4, gems: 5 },
    { id: 'deliver4', kind: 'deliver', name: 'Giao 4 đơn hàng', goal: 4, gold: 130, dust: 3, gems: 4 },
  ],
  [
    { id: 'enhance', kind: 'enhance', name: 'Đập chậu 3 lần', goal: 3, gold: 0, dust: 0, pot: 1 },
    { id: 'fuse', kind: 'fuse', name: 'Ghép chậu 1 lần', goal: 1, gold: 0, dust: 0, pot: 1 },
    { id: 'enhance5', kind: 'enhance', name: 'Đập chậu 5 lần', goal: 5, gold: 0, dust: 2, pot: 1 },
  ],
];

// ---- Quầy chậu mỗi ngày ----
/** Giá một chậu theo độ hiếm. Thần Thoại không bán. */
export const RACK_PRICE = [60, 400, 2500, 20000];
/** Ba chỗ trên quầy: độ hiếm thấp, độ hiếm cao, và tỷ lệ ra độ hiếm cao. */
export const RACK: [low: Rarity, high: Rarity, rate: number][] = [[1, 1, 0], [1, 2, 0.5], [2, 3, 0.25]];

// ---- Điểm danh ----
export interface Prize { gold: number; dust: number; gems?: number; pot?: Rarity }
/** Bảy ngày một vòng. Nghỉ vài hôm vẫn điểm danh tiếp, không mất lượt. Gold nhân với số tầng. */
export const CHECKIN: Prize[] = [
  { gold: 40, dust: 0, gems: 5 }, { gold: 0, dust: 3 }, { gold: 80, dust: 0, gems: 10 }, { gold: 0, dust: 0, pot: 1 },
  { gold: 120, dust: 0, gems: 15 }, { gold: 0, dust: 8 }, { gold: 0, dust: 5, gems: 30, pot: 2 },
];

// ---- Đột biến, thành thạo ----
/** Mỗi lần thu hoạch có thể được thêm một bản đột biến. Bán giá gấp `times` lần, hoặc đem trưng ở Tiệm Mây. */
export const MUTANTS = [
  { id: 'rainbow', name: 'Cầu Vồng', rate: 0.003, times: 25, beauty: 60 },
  { id: 'gold', name: 'Vàng', rate: 0.012, times: 6, beauty: 20 },
] as const;
/** Số lần thu hoạch một loại cây để đạt từng sao; mỗi sao giảm từng này phần trăm thời gian trồng. */
export const STARS = [20, 100, 400, 1500, 5000];
export const STAR_CUT = 2;

// ---- Sự kiện ngắn ----
/** Mỗi khung `every` phút có một sự kiện kéo dài `lasts` phút, giờ bắt đầu và loại tính từ số thứ tự khung nên ai cũng gặp cùng lúc. */
export const EVENTS = { every: 120, lasts: 45, perDay: 3, kinds: ['meteor', 'rainbow', 'butterfly'], dust: 4, gold: 60 } as const;

// ---- Tiệm Mây (tầng 0) ----
export const SHOP = {
  stands: 3, shelves: 4,
  /** Giá mở thêm từng bệ trưng bày. */
  standPrices: [3000, 20000, 100000],
  /** Còn hàng thì cứ `every` giây có một khách, mua một loại, tối đa `take` + số tầng món. */
  every: 60, take: 1,
  /** Tiệm đẹp thì khách trả thêm: charm × đẹp / (đẹp + charmHalf) phần trăm, tiến dần tới charm. */
  charm: 15, charmHalf: 400,
  /** Độ đẹp của chậu trưng bày theo độ hiếm, tăng 10% mỗi cấp; và của một món nông sản thường trên kệ. */
  potBeauty: [5, 12, 30, 70, 150], cropBeauty: 3,
};
export const AWNINGS = [
  { id: 'berry', name: 'Dâu', colors: ['#e8657a', '#fff3ec'] }, { id: 'sky', name: 'Trời', colors: ['#4c9be0', '#f1f8ff'] },
  { id: 'leaf', name: 'Lá', colors: ['#4fa565', '#f3faec'] }, { id: 'sun', name: 'Nắng', colors: ['#eda52f', '#fff8e2'] },
  { id: 'grape', name: 'Nho', colors: ['#8a63c9', '#f7f0ff'] }, { id: 'night', name: 'Đêm', colors: ['#3b4377', '#dfe3ff'] },
] as const;
export const SIGNS = ['Tiệm Mây', 'Góc Nắng', 'Vườn Nhỏ', 'Tiệm Hoa', 'Nhà Của Gió', 'Trạm Sao', 'Quán Mầm Non', 'Hiên Chậu Quý'];
export const HELLOS = ['Mời bạn ghé chơi!', 'Hoa mới hái sáng nay.', 'Chậu đẹp chờ người ngắm.', 'Ngồi nghỉ chân chút nhé!', 'Hôm nay trời đẹp ghê.', 'Tặng mình một tim nha!'];

// ---- Vòng quay ----
export type WheelId = 'gold' | 'gem';
/**
 * `odds` là tỷ lệ theo phần vạn của từng độ hiếm (1 = 0,01%), hiện nguyên trong game. Quay 10 lượt chỉ tính tiền 9 lượt
 * và chắc chắn có ít nhất một chậu bậc `sure`. Quay `pity.after` lượt liền chưa có bậc `pity.rarity` thì lượt đó chắc chắn có.
 */
export const WHEELS: Record<WheelId, { cost: number; ten: number; odds: number[]; sure: Rarity; pity: { after: number; rarity: Rarity } }> = {
  gold: { cost: 150, ten: 1350, odds: [8390, 1460, 140, 9, 1], sure: 1, pity: { after: 100, rarity: 2 } },
  gem: { cost: 10, ten: 90, odds: [0, 8000, 1740, 250, 10], sure: 2, pity: { after: 50, rarity: 3 } },
};
/** Màu sao băng khi ước, theo độ hiếm. Thần Thoại là cầu vồng. */
export const WISH_COLORS = ['#ffffff', '#58b4ff', '#b98cff', '#ffc53d', 'rainbow'];

/** Chậu nổi bật đổi mỗi tuần: [bậc, độ lệch trong vòng xoay]. Trúng bậc đó thì `share` cơ hội ra đúng chậu nổi bật. */
export const FEATURED: { share: number; picks: Record<WheelId, [Rarity, number][]> } = { share: 0.5, picks: { gem: [[3, 0], [2, 0]], gold: [[2, 3], [1, 0]] } };

// ---- Mua thẳng bằng Kim Cương ----
/** Giá một chậu tự chọn theo độ hiếm. Thần Thoại không bán. */
export const GEM_POT = [2, 20, 80, 400];
/** Mở sớm một loại cây trong `ahead` loại kế tiếp: base + perTier × tầng của cây. */
export const GEM_CROP = { base: 20, perTier: 10, ahead: 3 };

// ---- Trò chơi hứng sao ----
/** Mỗi ngày `perDay` lượt có thưởng. Gold nhân số tầng, `xpPct` là phần trăm XP của cấp hiện tại. */
export const PLAY = {
  perDay: 3, seconds: 30,
  medals: [
    { score: 0, gold: 10, dust: 0, gems: 0, xpPct: 1 }, { score: 15, gold: 30, dust: 1, gems: 0, xpPct: 2 },
    { score: 30, gold: 60, dust: 2, gems: 0, xpPct: 4 }, { score: 45, gold: 100, dust: 3, gems: 1, xpPct: 6 },
  ],
};

// ---- Hành trình ----
export interface Chapter { name: string; story: string; tasks: [Metric, number][]; prize: Prize }
/** Từng chặng một, xong cả ba việc thì nhận quà và mở chặng sau. */
export const JOURNEY: Chapter[] = [
  { name: 'Hạt mầm đầu tiên', story: 'Một cơn gió thả bạn xuống khu vườn bỏ quên giữa trời.', tasks: [['harvests', 15], ['delivered', 2], ['enhances', 2]], prize: { gold: 60, dust: 0, gems: 5 } },
  { name: 'Tiệm nhỏ mở cửa', story: 'Khách mây nghe mùi cà rốt chín nên rủ nhau ghé lại.', tasks: [['served', 20], ['fusions', 1], ['tiers', 2]], prize: { gold: 0, dust: 5, gems: 5 } },
  { name: 'Đêm sao rơi', story: 'Đêm nay sao rơi rất thấp, với tay là hái được.', tasks: [['wishes', 3], ['plays', 1], ['harvests', 50]], prize: { gold: 0, dust: 0, gems: 10, pot: 1 } },
  { name: 'Người bạn tai dài', story: 'Thỏ Mây ngủ gật bên luống nho và xin ở lại phụ vườn.', tasks: [['level', 6], ['helped', 10], ['delivered', 10]], prize: { gold: 100, dust: 6, gems: 10 } },
  { name: 'Vườn ba tầng', story: 'Tầng mây thứ ba thơm mùi hoa trăng.', tasks: [['tiers', 3], ['album', 7], ['plays', 4]], prize: { gold: 0, dust: 0, gems: 10, pot: 2 } },
  { name: 'Bàn tay quen đất', story: 'Trồng đủ lâu, cây bắt đầu nhận ra bước chân bạn.', tasks: [['stars', 5], ['harvests', 150], ['best', 4]], prize: { gold: 0, dust: 12, gems: 15 } },
  { name: 'Khu vườn rộn ràng', story: 'Tiệm Mây có khách quen, ngày nào cũng ghé.', tasks: [['level', 10], ['served', 300], ['delivered', 25]], prize: { gold: 150, dust: 0, gems: 15, pot: 1 } },
  { name: 'Ánh vàng trong lá', story: 'Có những bông hoa chọn khác đi một chút.', tasks: [['mutants', 3], ['tiers', 4], ['enhances', 40]], prize: { gold: 0, dust: 20, gems: 20 } },
  { name: 'Nhà sưu tầm trẻ', story: 'Kệ gỗ đầy dần, mỗi chiếc chậu một câu chuyện.', tasks: [['album', 10], ['helped', 100], ['plays', 12]], prize: { gold: 0, dust: 0, gems: 20, pot: 2 } },
  { name: 'Trên tầng gió', story: 'Ở đây gió đổi hướng, và mây đọng lại như bông.', tasks: [['tiers', 5], ['level', 14], ['best', 7]], prize: { gold: 300, dust: 25, gems: 25 } },
  { name: 'Phố đông khách', story: 'Từ xa đã thấy đèn lồng Tiệm Mây sáng.', tasks: [['served', 1500], ['delivered', 80], ['wishes', 40]], prize: { gold: 0, dust: 0, gems: 30, pot: 2 } },
  { name: 'Chạm trời sao', story: 'Khu vườn bỏ quên ngày nào giờ nhìn thấy được từ những vì sao.', tasks: [['tiers', 7], ['album', 14], ['stars', 15]], prize: { gold: 0, dust: 0, gems: 50, pot: 3 } },
];

// ---- Người làm vườn ----
export interface HelperDef {
  id: string; name: string; pick: boolean; plant: boolean; water: boolean; hours: number;
  /** Số tầng cần có để thuê; người mua bằng Kim Cương thì bằng 0. */
  tiers: number;
  /** Tiền thuê một ca, tính theo phần trăm tiền lời tối đa một tầng làm được trong ca. */
  feePct: number;
  /** Giá mua hẳn. 0 là không bán. */
  gems: number;
}
export const HELPERS: HelperDef[] = [
  { id: 'rabbit', name: 'Thỏ Mây', pick: true, plant: false, water: false, hours: 4, tiers: 2, feePct: 0, gems: 0 },
  { id: 'frog', name: 'Ếch Xanh', pick: false, plant: false, water: true, hours: 6, tiers: 3, feePct: 3, gems: 0 },
  { id: 'bear', name: 'Gấu Nâu', pick: true, plant: true, water: false, hours: 4, tiers: 4, feePct: 25, gems: 0 },
  { id: 'owl', name: 'Cú Đêm', pick: true, plant: false, water: true, hours: 8, tiers: 0, feePct: 0, gems: 300 },
  { id: 'fox', name: 'Cáo Nhỏ', pick: true, plant: true, water: true, hours: 8, tiers: 0, feePct: 10, gems: 600 },
];
/** Người làm đi một vòng mỗi `round` phút. Từ tầng 2 có một chỗ, thêm một chỗ mỗi `every` tầng. XP chỉ được một phần. */
export const HELP = { round: 30, from: 2, every: 4, xpPct: 50 };

// ---- Thành tích ----
export type Metric = 'level' | 'fusions' | 'plays' | 'helped' | 'harvests' | 'delivered' | 'enhances' | 'best' | 'album' | 'tiers' | 'mutants' | 'stars' | 'served' | 'hearts' | 'days' | 'wishes';
export interface AchDef { id: Metric; icon: string; name: string; unit: string; goals: number[]; title: string }
/** Danh hiệu nhận được khi xong mốc thứ hai. */
export const ACHIEVEMENTS: AchDef[] = [
  { id: 'harvests', icon: '🌾', name: 'Mùa vàng', unit: 'lần thu hoạch', goals: [50, 500, 3000, 15000], title: 'Nông dân mây' },
  { id: 'delivered', icon: '📦', name: 'Giao tận nơi', unit: 'đơn đã giao', goals: [10, 100, 500, 2000], title: 'Người giao nắng' },
  { id: 'enhances', icon: '🔨', name: 'Búa không nghỉ', unit: 'lần đập chậu', goals: [10, 100, 500, 2000], title: 'Thợ rèn mây' },
  { id: 'best', icon: '💫', name: 'Đỉnh cao', unit: 'cấp chậu cao nhất', goals: [4, 8, 12, 16], title: 'Bậc thầy đập chậu' },
  { id: 'album', icon: '🪴', name: 'Nhà sưu tầm', unit: 'mẫu chậu', goals: [6, 12, 18, 23], title: 'Nhà sưu tầm' },
  { id: 'tiers', icon: '☁️', name: 'Leo mây', unit: 'tầng', goals: [3, 10, 25, 50, 100], title: 'Người leo mây' },
  { id: 'mutants', icon: '🌈', name: 'Hoa lạ', unit: 'lần gặp đột biến', goals: [1, 10, 50, 200], title: 'Thợ săn hoa lạ' },
  { id: 'stars', icon: '⭐', name: 'Tay nghề', unit: 'sao thành thạo', goals: [5, 20, 50, 100], title: 'Bàn tay xanh' },
  { id: 'served', icon: '🏮', name: 'Đông khách', unit: 'khách đã mua hàng', goals: [100, 1500, 8000, 40000], title: 'Chủ tiệm mát tay' },
  { id: 'hearts', icon: '💗', name: 'Được yêu mến', unit: 'tim nhận được', goals: [1, 10, 50, 200], title: 'Hàng xóm thân thiện' },
  { id: 'days', icon: '📅', name: 'Bền lòng', unit: 'ngày điểm danh', goals: [7, 30, 100, 365], title: 'Bạn của khu vườn' },
  { id: 'wishes', icon: '🌠', name: 'Ước nguyện', unit: 'lượt quay', goals: [10, 100, 500, 2000], title: 'Người gọi sao' },
];
/** Thưởng theo thứ tự mốc, giống nhau cho mọi thành tích. */
export const ACH_PRIZES: Prize[] = [{ gold: 100, dust: 5, gems: 5 }, { gold: 0, dust: 15, gems: 15, pot: 1 }, { gold: 0, dust: 40, gems: 30, pot: 2 }, { gold: 0, dust: 100, gems: 60, pot: 3 }, { gold: 0, dust: 200, gems: 120, pot: 3 }];
/** Mốc cuối của bộ sưu tập tặng riêng chậu này. */
export const ALBUM_POT = 'angel';
export const FIRST_TITLE = 'Người mới lên mây';
/** Ngày mới bắt đầu lúc 0 giờ Việt Nam. */
export const DAY_OFFSET_HOURS = 7;

export const xpToNext = (level: number) => 22 * level * level;
export const cropDef = (id: string) => CROPS.find((c) => c.id === id)!;
export const helperDef = (id: string) => HELPERS.find((h) => h.id === id)!;
export const potDef = (id: string) => POTS.find((p) => p.id === id)!;
export const decorDef = (id: string) => DECOR.find((d) => d.id === id)!;
