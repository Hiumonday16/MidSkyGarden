import { useSyncExternalStore } from 'react';
import { applyAction, type Action, type ResultOf } from './core/actions';
import { gameNow, newGame, SAVE_VERSION, setSpeed, tick, type GameState } from './core/game';
import * as remote from './remote';

/** Bản online: server giữ vườn và quyết định kết quả. Bản offline: chạy luật ngay trong trình duyệt. */
export const ONLINE = import.meta.env.MODE === 'online';
const KEY = 'vuon-lung-troi/m0';

function load(): GameState {
  if (!ONLINE) {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as GameState | null;
      if (s?.version === SAVE_VERSION && Array.isArray(s.pots) && Array.isArray(s.slots)) { // bản lưu cũ chưa có đơn hàng, nhiệm vụ
        const base = newGame(Date.now());
        return { ...base, ...s, stats: { ...base.stats, ...s.stats } };
      }
    } catch { /* bản lưu hỏng thì chơi mới */ }
  }
  return newGame(Date.now());
}

let state = load();
const offlineTick = () => tick(state, gameNow(state, Date.now()), Math.random);
if (!ONLINE) offlineTick();
let revision = 0;
let player = '';
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

function commit() {
  revision++;
  if (!ONLINE) try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* chế độ riêng tư: vẫn chơi được, chỉ không lưu */ }
  listeners.forEach((l) => l());
}

function accept(r: remote.Reply) {
  // Đếm giờ từ lúc nhận được, nên đồng hồ máy chỉnh sai cũng không ảnh hưởng.
  state = { ...r.state, clock: { ...r.state.clock, real: Date.now() } };
  player = r.player;
  commit();
}

/** Gửi lần lượt, để trạng thái trả về sau luôn mới hơn trạng thái trước. */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const p = queue.then(job);
  queue = p.catch(() => {});
  return p;
}

export const store = {
  get state() { return state; },
  get revision() { return revision; },
  /** Mã ngắn để đối chiếu với báo cáo trên server. */
  get player() { return player; },
  now: () => gameNow(state, Date.now()),
  async start() { if (ONLINE) accept(await remote.enter(false)); },
  /** Lấy lại vườn từ server, dùng khi quay lại tab. */
  refresh: () => (ONLINE ? enqueue(async () => accept(await remote.state())).catch(() => {}) : Promise.resolve(offlineTick()).then(commit)),
  async do<A extends Action>(action: A): Promise<ResultOf<A>> {
    if (!ONLINE) {
      const r = applyAction(state, action, gameNow(state, Date.now()), Math.random);
      commit();
      return r;
    }
    try {
      return await enqueue(async () => {
        const r = await remote.act(action);
        accept(r);
        return r.result as ResultOf<A>;
      });
    } catch (e) {
      return { ok: false, error: e instanceof remote.Offline ? e.message : 'Có lỗi, hãy tải lại trang' };
    }
  },
  /** Chỉ có ở bản offline. */
  setSpeed(speed: number) { setSpeed(state, Date.now(), speed); commit(); },
  async reset() {
    if (ONLINE) await enqueue(async () => accept(await remote.enter(true)));
    else { state = newGame(Date.now()); offlineTick(); commit(); }
  },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};

export function useGame() {
  useSyncExternalStore(store.subscribe, () => revision);
  return state;
}

// ---- Cầu nối Phaser <-> React ----
export interface Events {
  slot: number;                                   // chạm vào một ô
  tier: undefined;                                // chạm vào tầng chưa mở
  water: number;                                  // chạm vào giọt nước trên cây
  watering: number[];                             // hoạt ảnh tưới các ô
  fx: { slot: number; text: string; icon?: string; burst?: string }; // hiệu ứng nổi lên từ một ô
  toTier: number;                                 // cuộn tới tầng
}
const handlers = new Map<keyof Events, Set<(v: never) => void>>();
export const bus = {
  on<K extends keyof Events>(k: K, fn: (v: Events[K]) => void) {
    const set = handlers.get(k) ?? new Set();
    handlers.set(k, set);
    set.add(fn as (v: never) => void);
    return () => { set.delete(fn as (v: never) => void); };
  },
  emit<K extends keyof Events>(k: K, v: Events[K]) {
    handlers.get(k)?.forEach((fn) => (fn as (v: Events[K]) => void)(v));
  },
};
