import { useSyncExternalStore } from 'react';
import { applyAction, type Action, type ResultOf } from './core/actions';
import { gameNow, newGame, newExtra, SAVE_VERSION, setSpeed, tick, type Extra, type GameState } from './core/game';
import type { BoostId, WheelId } from './core/config';
import type { Account, Brief, News, SocialAction, SocialResult } from './core/social';
import { trServer } from './i18n';
import * as remote from './remote';

/** Bản online: server giữ vườn và quyết định kết quả. Bản offline: chạy luật ngay trong trình duyệt. */
export const ONLINE = import.meta.env.MODE === 'online';
const KEY = 'vuon-lung-troi/m0';

/** Thêm các trường mới mà bản lưu cũ chưa có, kể cả trong từng cụm con. */
function fullExtra(saved: Partial<Extra> = {}): Extra {
  const base = newExtra() as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(saved)) base[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(base[k] as object), ...v } : v;
  return base as unknown as Extra;
}

function load(): GameState {
  if (!ONLINE) {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as GameState | null;
      if (s && s.version >= 2 && Array.isArray(s.pots) && Array.isArray(s.slots)) { // bản lưu trước M7: ba mẫu chậu tạm đổi sang mẫu mới, thêm các phần chưa có
        const base = newGame(Date.now()), renamed: Record<string, string> = { wisteria: 'gear', jade: 'dragon', ruby: 'cauldron' }, now = (d: string) => renamed[d] ?? d;
        const pots = s.pots.map((p) => ({ ...p, def: now(p.def) }));
        return { ...base, ...s, version: SAVE_VERSION, pots, discovered: s.discovered.map(now), extra: fullExtra(s.extra), stats: { ...base.stats, ...s.stats } };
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
let account: Account = { signedIn: false, name: null, code: null, swaps: 0 };
let news: News = { sales: 0, requests: 0, hearts: 0 };
let googleId = '', support = '';
let guest: remote.Garden | null = null;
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
  account = r.account;
  googleId = r.google;
  support = r.support;
  if (r.news) news = r.news;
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
  /** Vườn đang hiện trên màn hình: của mình, hoặc của người đang ghé thăm. */
  get shown() { return guest?.state ?? state; },
  get visiting() { return guest; },
  get account() { return account; },
  get news() { return news; },
  get googleId() { return googleId; },
  /** Địa chỉ email hỗ trợ, để trống nếu server chưa đặt. */
  get support() { return support; },
  get revision() { return revision; },
  /** Mã ngắn để đối chiếu với báo cáo trên server. */
  get player() { return player; },
  now: () => gameNow(guest?.state ?? state, Date.now()),
  async start() { if (ONLINE) accept(await remote.enter(false)); },
  /** Lấy lại vườn từ server, dùng khi quay lại tab. */
  refresh: () => (ONLINE ? enqueue(async () => accept(await remote.state())).catch(() => {}) : Promise.resolve(offlineTick()).then(commit)),
  async visit(by: Parameters<typeof remote.garden>[0]) {
    const g = await remote.garden(by);
    guest = { ...g, by, state: { ...g.state, clock: { ...g.state.clock, real: Date.now() } } };
    commit();
  },
  leave() { guest = null; commit(); },
  /** Tải lại vườn đang thăm sau khi mua hàng hoặc tặng tim. */
  async revisit() { if (guest?.by) await store.visit(guest.by); },
  /** Trả về hai vườn nếu người chơi phải chọn; null là đã đăng nhập xong. */
  signIn: (credential: string, swap = false) => enqueue(async (): Promise<{ here: Brief; account: Brief } | null> => {
    const r = await remote.google(credential, swap);
    if ('choose' in r) return r.choose;
    accept(r);
    return null;
  }),
  async social<A extends SocialAction>(action: A): Promise<SocialResult<A>> {
    const r = await store.do(action as unknown as Action) as SocialResult<A>;
    if (r.ok && action.type === 'collect') news = { ...news, sales: 0 };
    if (r.ok && action.type === 'thanks') news = { ...news, hearts: 0 };
    return r;
  },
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
        const result = r.result as ResultOf<A> & { error?: string };
        return result.error ? { ...result, error: trServer(result.error) } : result;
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
  move: { from: number; to: number };              // thả chậu đang kéo vào ô khác
  moved: undefined;                               // đã đổi chỗ xong, hoặc bị từ chối
  fx: { slot: number; text: string; icon?: string; burst?: string }; // hiệu ứng nổi lên từ một ô
  shop: undefined;                                // chạm vào Tiệm Mây
  reveal: string;                                 // vừa có một mẫu chậu rất hiếm
  wish: { wheel: WheelId; n: number; ticket?: boolean };            // bấm ước nguyện
  helper: number;                                 // chạm vào người làm vườn hoặc bảng thuê ở một tầng
  gift: undefined;                                // chạm vào quà sự kiện
  bean: undefined;                                // chạm vào cây đậu
  chest: undefined;                               // chạm vào rương ngày
  tidy: number;                                   // quét một chỗ bẩn
  decorate: boolean;                              // bật hoặc tắt chế độ đặt đồ trang trí
  spot: number;                                   // chạm vào một chỗ đặt đồ
  shift: { from: number; to: number };            // kéo một món sang chỗ khác
  scene: undefined;                               // đổi cách hiện trời
  boost: { item: BoostId | 'dig'; slots: number[]; n?: number }; // vừa dùng một món lên các ô này
  shine: number;                                  // cả tầng của ô này sáng lên
  feat: number;                                   // chậu (id) vừa lên +14 hoặc +16
  guide: undefined;                               // xem lại hướng dẫn
  toShop: undefined;                              // cuộn xuống Tiệm Mây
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
