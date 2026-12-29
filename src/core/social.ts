// Hành động giữa nhiều người chơi, chỉ có ở bản online. Luật nằm ở server/app/social.py.
import type { Bag, TraitId } from './config';
import type { Pot, Result } from './game';

export type SocialAction =
  | { type: 'name'; name: string }
  | { type: 'share'; on: boolean }
  | { type: 'list'; crop: string; amount: number; price: number }
  | { type: 'unlist'; id: number }
  | { type: 'purchase'; id: number }
  | { type: 'collect' }
  | { type: 'swap'; pot: number }
  | { type: 'potList'; pot: number; price: number }
  | { type: 'potUnlist' | 'potBuy'; id: number }
  | { type: 'befriend' | 'unfriend' | 'block' | 'unblock' | 'report' | 'heart'; name: string }
  | { type: 'thanks' | 'aidSeen' }
  | { type: 'aid'; name: string; slot: number; how: 'water' | 'feed' }
  | { type: 'redeem'; code: string };

interface Results { aid: { xp: number; levelUps: number }; purchase: { crop: string; amount: number }; collect: { gold: number }; swap: { pot: Pot; isNew: boolean }; potBuy: { pot: Pot; isNew: boolean }; heart: { gold: number }; thanks: { hearts: number; gold: number }; redeem: { gold: number; dust: number; gems: number; bag: Bag; pots: Pot[] } }
export type SocialResult<A extends SocialAction> = Result<A['type'] extends keyof Results ? Results[A['type']] : object>;

/** Giá bày ở Sạp Mây so với giá gốc, và phần người bán nhận được (phần trăm). */
export const MARKET = { min: 70, max: 130, keep: 95, slots: 8 };
export const priceRange = (base: number) => [Math.max(1, Math.ceil((base * MARKET.min) / 100)), Math.max(1, Math.floor((base * MARKET.max) / 100))] as const;

/** Chợ chậu: cấp tối thiểu, số lượt mỗi ngày, giá so với giá trị chậu và phần người bán nhận được. */
export const POT_MARKET = { level: 10, perDay: 3, min: 50, max: 200, keep: 90 };
/** Giá trị chậu là giá mẫu cùng độ hiếm cộng tiền đập trung bình để lên tới cấp đó. */
export function potRange(base: number, enhance: { gold: number; rate: number }[], plus: number) {
  const worth = base + Math.floor(enhance.slice(0, plus).reduce((a, e) => a + e.gold / e.rate, 0));
  return [Math.max(1, Math.floor((worth * POT_MARKET.min) / 100)), Math.floor((worth * POT_MARKET.max) / 100)] as const;
}
export interface PotOffer { id: number; def: string; plus: number; trait?: TraitId; price: number; status: 'open' | 'sold'; seller: string | null }
export interface PotMarketData { offers: PotOffer[]; mine: PotOffer[]; sells: number; buys: number }
/** Một tiệm trên Phố Mây. `star` là hạng tuần trước, 0 là ngoài top 3. */
export interface ShopCard { name: string; me: boolean; code: string | null; avatar: string; sign: string; awning: string; hello: string; served: number; hearts: number; week: number; star: number }
export interface Street { friends: ShopCard[]; top: ShopCard[]; others: ShopCard[]; mine: boolean }

export interface Account { signedIn: boolean; name: string | null; code: string | null; swaps: number }
export interface News { sales: number; requests: number; hearts: number }
export interface Listing { id: number; crop: string; amount: number; price: number; status: 'open' | 'sold'; seller: string | null }
export interface Ranked { name: string; me: boolean; level: number; tiers: number; wealth: number; pot: string | null; plus: number; code: string | null; hearts: number; avatar: string }
export interface Board { mine: number | null; top: Ranked[] }
export type BoardKind = 'level' | 'wealth' | 'pot' | 'hearts' | 'garden';
export interface Neighbor { name: string; level: number; tiers: number; seen?: number; /** Chậu +16 vừa đập được. */ feat?: string | null }
export interface Friends { friends: Neighbor[]; sent: Neighbor[]; incoming: Neighbor[]; blocked: Neighbor[] }
/** Hồ sơ rút gọn của người khác. */
export interface Profile {
  name: string; me: boolean; level: number; tiers: number; hearts: number; harvests: number; delivered: number; album: number; value: number;
  code: string | null; friend: boolean; avatar: string; title: string; rank: number; achieved: Record<string, number>; showcase: { def: string; plus: number }[];
}
export interface Brief { level: number; tiers: number; gold: number }
