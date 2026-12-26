// Mọi con số cân bằng nằm ở đây (plan 1.2, mục 4–7 và 11). Không hardcode ở UI.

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
  shape: 'classic' | 'round' | 'square' | 'tall';
  body: string; rim: string; mark: string;
  pattern: 'plain' | 'dots' | 'stripes' | 'waves' | 'star' | 'moon' | 'rainbow';
}
export interface TierDef { name: string; level: number; gold: number }

export const CROPS: CropDef[] = [
  { id: 'carrot', name: 'Cà rốt', icon: '🥕', minutes: 1, seed: 3, price: 4, xp: 1, dust: 0.005, level: 1, tier: 1 },
  { id: 'strawberry', name: 'Dâu', icon: '🍓', minutes: 5, seed: 5, price: 11, xp: 5, dust: 0.03, level: 2, tier: 1 },
  { id: 'sunflower', name: 'Hướng dương', icon: '🌻', minutes: 20, seed: 12, price: 38, xp: 22, dust: 0.13, level: 3, tier: 1 },
  { id: 'pumpkin', name: 'Bí ngô', icon: '🎃', minutes: 60, seed: 25, price: 98, xp: 62, dust: 0.35, level: 6, tier: 2 },
  { id: 'grape', name: 'Nho', icon: '🍇', minutes: 240, seed: 60, price: 240, xp: 160, dust: 0.8, level: 8, tier: 2 },
  { id: 'moonflower', name: 'Hoa trăng', icon: '🌸', minutes: 480, seed: 100, price: 400, xp: 260, dust: 1, level: 11, tier: 3 },
];

export const POTS: PotDef[] = [
  { id: 'clay', name: 'Đất Nung', rarity: 0, shape: 'classic', body: '#d98a5b', rim: '#c4713f', mark: '#e9a87f', pattern: 'plain' },
  { id: 'porcelain', name: 'Sứ Trắng', rarity: 0, shape: 'round', body: '#f4efe6', rim: '#dcd3c4', mark: '#b9cbd9', pattern: 'dots' },
  { id: 'pine', name: 'Gỗ Thông', rarity: 0, shape: 'square', body: '#b98a5a', rim: '#96693d', mark: '#a2754a', pattern: 'stripes' },
  { id: 'pebble', name: 'Đá Cuội', rarity: 0, shape: 'round', body: '#a9b3b8', rim: '#8b969c', mark: '#c3cbcf', pattern: 'dots' },
  { id: 'indigo', name: 'Men Lam', rarity: 1, shape: 'classic', body: '#5f8fd0', rim: '#3f6cad', mark: '#e6f0fb', pattern: 'waves' },
  { id: 'mint', name: 'Bạc Hà', rarity: 1, shape: 'tall', body: '#79cbb0', rim: '#53a98d', mark: '#d8f5ea', pattern: 'stripes' },
  { id: 'peach', name: 'Đào Phai', rarity: 1, shape: 'round', body: '#f5a7a0', rim: '#de837c', mark: '#ffe3de', pattern: 'dots' },
  { id: 'dewglass', name: 'Sương Thủy Tinh', rarity: 2, shape: 'tall', body: '#a8dff0', rim: '#6fbcd6', mark: '#ffffff', pattern: 'waves' },
  { id: 'bronze', name: 'Đồng Cổ', rarity: 2, shape: 'square', body: '#c89a45', rim: '#94692a', mark: '#f1d48a', pattern: 'star' },
  { id: 'coral', name: 'San Hô', rarity: 2, shape: 'classic', body: '#ef7f86', rim: '#c9535f', mark: '#ffd3cb', pattern: 'waves' },
  { id: 'crescent', name: 'Trăng Khuyết', rarity: 3, shape: 'round', body: '#5b4b9a', rim: '#f3cf6b', mark: '#ffe9a3', pattern: 'moon' },
  { id: 'rainbow', name: 'Cầu Vồng', rarity: 3, shape: 'classic', body: '#fff6fb', rim: '#e9a6d5', mark: '#ffffff', pattern: 'rainbow' },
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
export const START_GOLD = 100;
/** Riêng M0: tặng sẵn vài Bụi Mây để người chơi thử đập chậu sớm. */
export const START_DUST = 3;
/** Riêng M0: hai chậu trùng mẫu trong kho để người chơi ghép thử sớm. */
export const START_SPARES = ['clay', 'clay'];
/** Riêng M0: thời gian chạy nhanh để thấy cả vòng lặp trong một buổi chơi thử. */
export const DEFAULT_SPEED = 10;

export const xpToNext = (level: number) => 22 * level * level;
export const cropDef = (id: string) => CROPS.find((c) => c.id === id)!;
export const potDef = (id: string) => POTS.find((p) => p.id === id)!;
