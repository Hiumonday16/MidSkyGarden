// Lựa chọn của riêng máy này, không gửi lên server.
export type SkyMode = 'auto' | 'real' | '0' | '1' | '2' | '3';
interface Prefs { sky: SkyMode; lite: boolean; guide: number; /** Các khung hướng dẫn đã xem. */ told: string[]; /** Lúc rời game gần nhất và số phút hay vắng mặt. */ left: number; away: number; /** Tiếng nền lúc ngồi cùng vườn. */ air: 'rain' | 'leaves' | 'off' }
const KEY = 'vuon-lung-troi/may-nay';
const nav = navigator as Navigator & { deviceMemory?: number };
const base: Prefs = { sky: 'auto', lite: (nav.deviceMemory ?? 8) <= 2 || (nav.hardwareConcurrency ?? 8) <= 2, guide: 0, told: [], left: 0, away: 30, air: 'leaves' };
let saved: Partial<Prefs> = {};
try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>; } catch { /* bản lưu hỏng thì dùng mặc định */ }
export const prefs: Prefs = { ...base, ...saved };
export function setPrefs(p: Partial<Prefs>) {
  Object.assign(prefs, p);
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* chế độ riêng tư */ }
}
/** Ghi lại quãng vắng mặt, để nút trồng nhanh gợi ý cây chín đúng lúc người chơi quay lại. */
export function trackAway() {
  const back = () => {
    const gone = (Date.now() - prefs.left) / 60_000;
    if (prefs.left && gone >= 2 && gone < 1440) setPrefs({ away: Math.round(prefs.away * 0.7 + gone * 0.3) });
  };
  back();
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPrefs({ left: Date.now() }); else back(); });
}
