// Nói chuyện với server Flask. Mỗi hành động có một mã riêng, nên mất mạng giữa chừng vẫn gửi lại được mà không bị tính hai lần.
import { trServer } from './i18n';
import type { Action } from './core/actions';
import type { GameState } from './core/game';
import type { Account, Board, BoardKind, Brief, Friends, Listing, News, PotMarketData, Profile, SocialAction, Street } from './core/social';

export interface Reply { state: GameState; player: string; account: Account; google: string; support: string; news?: News; result?: unknown }
export type Way = { code: string } | { name: string };
export interface Garden { state: GameState; name: string; value: number; offers: Listing[]; hearts: number; heart: 'done' | 'open' | 'none'; friend: boolean; by?: Way }
export class Offline extends Error {}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** randomUUID chỉ có trên https và localhost; thử bằng địa chỉ mạng nội bộ thì không có. */
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

async function call<T = Reply>(path: string, body?: object, key?: string, tries = 3): Promise<T> {
  for (let i = 0; ; i++) {
    let r: Response | null = null;
    try {
      r = await fetch(`/api${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { ...(body && { 'Content-Type': 'application/json' }), ...(key && { 'Idempotency-Key': key }) },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
      if (r.ok) return await r.json() as T;
    } catch { r = null; }
    if (r && r.status < 500) {
      const why = await r.json().then((x: { error?: string }) => x.error, () => undefined);
      throw new Offline(r.status === 401 ? 'Phiên chơi đã hết, hãy tải lại trang' : why ? trServer(why) : 'Yêu cầu không hợp lệ, hãy tải lại trang');
    }
    if (i >= tries - 1) throw new Offline(r ? 'Máy chủ đang gặp trục trặc, thử lại sau ít phút' : 'Mất kết nối. Kiểm tra mạng rồi thử lại');
    await wait(600 * 2 ** i);
  }
}

/** Server miễn phí có thể đang ngủ và cần khoảng một phút để thức dậy, nên lần vào đầu thử lâu hơn. */
export const enter = (fresh: boolean) => call('/auth/guest', { fresh }, undefined, fresh ? 1 : 7);
export const state = () => call('/state');
export const act = (action: Action | SocialAction) => call('/actions', action, newKey());

export const google = (credential: string, swap: boolean) =>
  call<Reply | { choose: { here: Brief; account: Brief } }>('/auth/google', { credential, switch: swap }, undefined, 1);
export const logout = () => call('/auth/logout', {});
export const board = () => call<Record<BoardKind, Board>>('/board');
export const market = (crop: string) => call<{ offers: Listing[]; mine: Listing[] }>(`/market?crop=${crop}`);
export const potMarket = (rarity: string) => call<PotMarketData>(`/market/pots?rarity=${rarity}`);
export const street = () => call<Street>('/street');
export const friends = () => call<Friends>('/friends');
export const profile = (name: string) => call<Profile>(`/profile?${new URLSearchParams({ name })}`);
export const erase = () => call<{ ok: true }>('/account/delete', { confirm: true }, undefined, 1);
export const garden = (by: Way) => call<Garden>(`/garden?${new URLSearchParams(by)}`, undefined, undefined, 5);
