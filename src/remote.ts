// Nói chuyện với server Flask. Mỗi hành động có một mã riêng, nên mất mạng giữa chừng vẫn gửi lại được mà không bị tính hai lần.
import type { Action } from './core/actions';
import type { GameState } from './core/game';

export interface Reply { state: GameState; player: string; result?: unknown }
export class Offline extends Error {}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** randomUUID chỉ có trên https và localhost; thử bằng địa chỉ mạng nội bộ thì không có. */
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

async function call(path: string, body?: object, key?: string, tries = 3): Promise<Reply> {
  for (let i = 0; ; i++) {
    let r: Response | null = null;
    try {
      r = await fetch(`/api${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { ...(body && { 'Content-Type': 'application/json' }), ...(key && { 'Idempotency-Key': key }) },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
      if (r.ok) return await r.json() as Reply;
    } catch { r = null; }
    if (r && r.status < 500) throw new Offline(r.status === 401 ? 'Phiên chơi đã hết, hãy tải lại trang' : 'Yêu cầu không hợp lệ, hãy tải lại trang');
    if (i >= tries - 1) throw new Offline('Mất kết nối. Kiểm tra mạng rồi thử lại');
    await wait(600 * 2 ** i);
  }
}

/** Server miễn phí có thể đang ngủ và cần khoảng một phút để thức dậy, nên lần vào đầu thử lâu hơn. */
export const enter = (fresh: boolean) => call('/auth/guest', { fresh }, undefined, fresh ? 1 : 7);
export const state = () => call('/state');
export const act = (action: Action) => call('/actions', action, newKey());
