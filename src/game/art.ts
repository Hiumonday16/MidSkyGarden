// Hình nằm chung trong một file (tools/cut_art.py tạo ra), cắt ra lúc vào game.
import atlasUrl from '../assets/atlas.webp';
import frames from '../assets/atlas.json';

type Frame = [x: number, y: number, w: number, h: number];
const FRAMES = frames as unknown as Record<string, Frame>;
let sheet: HTMLImageElement;

export async function loadArt() {
  const img = new Image();
  img.src = atlasUrl;
  try { await img.decode(); } catch { throw new Error('Không tải được hình. Hãy kiểm tra mạng rồi thử lại.'); }
  sheet = img;
}

export const artSize = (name: string) => ({ w: FRAMES[name][2], h: FRAMES[name][3] });

function canvas(w: number, h: number) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(h));
  const c = cv.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  return [cv, c] as const;
}

/** Một hình, thu phóng sẵn theo điểm ảnh thật để không bị răng cưa. */
export function drawArt(name: string, width: number) {
  const [x, y, w, h] = FRAMES[name];
  const [cv, c] = canvas(width, (width * h) / w);
  c.drawImage(sheet, x, y, w, h, 0, 0, cv.width, cv.height);
  return cv;
}

const urls = new Map<string, string>();
/** Hình cho thẻ <img>. */
export function artUrl(name: string) {
  if (!urls.has(name)) urls.set(name, drawArt(name, Math.min(220, artSize(name).w)).toDataURL());
  return urls.get(name)!;
}

/** Kệ mây: giữ nguyên hai đầu, cắt bớt đoạn giữa khi màn hình hẹp. */
export function drawShelf(width: number, scale: number, dpr: number) {
  const [x, y, w, h] = FRAMES.shelf;
  const k = scale * dpr;
  const [cv, c] = canvas(width * dpr, h * k);
  const half = width / scale / 2, fade = Math.min(40, w - half * 2);
  if (fade < 1) { c.drawImage(sheet, x, y, w, h, 0, 0, cv.width, cv.height); return cv; }
  c.drawImage(sheet, x, y, half + fade / 2, h, 0, 0, (half + fade / 2) * k, h * k);
  const [right, r] = canvas((half + fade / 2) * k, h * k);
  r.drawImage(sheet, x + w - half - fade / 2, y, half + fade / 2, h, 0, 0, right.width, right.height);
  r.globalCompositeOperation = 'destination-in';
  const g = r.createLinearGradient(0, 0, fade * k, 0);
  g.addColorStop(0, 'transparent'); g.addColorStop(1, '#000');
  r.fillStyle = g; r.fillRect(0, 0, right.width, right.height);
  c.drawImage(right, cv.width - right.width, 0);
  return cv;
}

/** Bốn buổi trong ngày: hình, màu trời trên và dưới, màu phủ lên mây và kệ. */
export const PHASES = [
  { art: 'sky-3', top: '#7d5cc6', low: '#ffc9b5', tint: 0xffe4e4 },
  { art: 'sky-0', top: '#46b2f6', low: '#c4e6fc', tint: 0xffffff },
  { art: 'sky-1', top: '#c6628f', low: '#fbc7a4', tint: 0xffe3d2 },
  { art: 'sky-2', top: '#121a4f', low: '#5a4fa8', tint: 0xb9b4ee },
];
/** Một vòng 24 phút, tính bằng phút lúc mỗi buổi kết thúc. Tính theo giờ chung nên ai cũng thấy cùng một bầu trời. */
const ENDS = [3, 12, 16, 24], FADE = 1.3;
export function skyMix(ms: number) {
  const m = (ms / 60_000) % 24, i = ENDS.findIndex((e) => m < e), left = ENDS[i] - m;
  const w = [0, 0, 0, 0], next = left < FADE ? 1 - left / FADE : 0;
  w[i] = 1 - next; w[(i + 1) % 4] += next;
  return w;
}

/** Cả bầu trời của một buổi, vừa khung màn hình: màu chuyển và dải tranh mờ dần hai mép. */
export function drawSky(phase: number, width: number, height: number) {
  const p = PHASES[phase], [x, y, w, h] = FRAMES[p.art];
  const [cv, c] = canvas(width, height);
  const g = c.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0.05, p.top); g.addColorStop(0.8, p.low);
  c.fillStyle = g; c.fillRect(0, 0, width, height);
  const ph = Math.min(height, Math.max(width * 0.56, height * 0.55));
  const [strip, s] = canvas(width, ph);
  const k = Math.max(width / w, ph / h), sw = width / k, sh = ph / k;
  s.drawImage(sheet, x + (w - sw) * 0.86, y + (h - sh) / 2, sw, sh, 0, 0, width, ph);
  s.globalCompositeOperation = 'destination-in';
  const m = s.createLinearGradient(0, 0, 0, ph);
  m.addColorStop(0, 'transparent'); m.addColorStop(0.25, '#000'); m.addColorStop(0.7, '#000'); m.addColorStop(1, 'transparent');
  s.fillStyle = m; s.fillRect(0, 0, width, ph);
  c.drawImage(strip, 0, (height - ph) * 0.42);
  return cv;
}

// ---- Chậu ----
/** Bề rộng thân chậu trong hình gốc, để mọi mẫu lên màn hình to bằng nhau. */
const BASE = 270, LEVEL_BASE = 193;
const RINGS: [from: number, ring: string, face: string, ink: string][] = [
  [14, '#e58bd0', '#fff6fd', '#5b2a6b'], [11, '#3f8fe0', '#eaf6ff', '#173a6b'], [8, '#e0a126', '#fff3cf', '#5a3208'], [5, '#8d9bb0', '#f4f7fb', '#2f3a4c'], [1, '#a5613a', '#f6e4c8', '#4a2713'],
];
/** Mẫu có hình riêng từng cấp thì dùng hình đó; mẫu khác thì gắn huy hiệu số, từ +8 có thêm vầng sáng. */
export function drawPot(def: string, plus: number, width: number) {
  const own = `pot-${def}-${plus}`;
  if (FRAMES[own]) return drawArt(own, (width * FRAMES[own][2]) / LEVEL_BASE);
  const name = `pot-${def}`, pot = drawArt(name, (width * FRAMES[name][2]) / BASE);
  if (!plus) return pot;
  const pad = plus >= 8 ? width * 0.1 : 0;
  const [cv, c] = canvas(pot.width + pad * 2, pot.height + pad);
  const [, ring, face, ink] = RINGS.find(([from]) => plus >= from)!;
  if (pad) {
    const [glow, gc] = canvas(cv.width, cv.height);
    gc.drawImage(pot, pad, pad);
    gc.globalCompositeOperation = 'source-in'; gc.fillStyle = ring; gc.fillRect(0, 0, cv.width, cv.height);
    c.filter = `blur(${(pad * 0.42).toFixed(1)}px)`;
    for (let i = 0; i < (plus >= 14 ? 3 : 2); i++) c.drawImage(glow, 0, 0);
    c.filter = 'none';
  }
  c.drawImage(pot, pad, pad);
  const x = cv.width / 2, y = pad + pot.height * 0.66, r = width * 0.17;
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#3a2418'; c.fill();
  c.beginPath(); c.arc(x, y, r * 0.93, 0, 7);
  if (plus >= 14) {
    const g = c.createConicGradient(0, x, y);
    ['#ff8fa3', '#ffd166', '#8ce99a', '#74c7ff', '#c79bff', '#ff8fa3'].forEach((col, i) => g.addColorStop(i / 5, col));
    c.fillStyle = g;
  } else c.fillStyle = ring;
  c.fill();
  c.beginPath(); c.arc(x, y, r * 0.72, 0, 7); c.fillStyle = face; c.fill();
  c.fillStyle = ink; c.font = `900 ${r * (plus > 9 ? 0.95 : 1.15)}px "Nunito Variable", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(plus), x, y + r * 0.06);
  return cv;
}
export function potUrl(def: string, plus: number) {
  const key = `${def}+${plus}`;
  if (!urls.has(key)) urls.set(key, drawPot(def, plus, 220).toDataURL());
  return urls.get(key)!;
}

/** Bụi hoa chưa có hình mầm riêng nên mượn mầm cẩm tú cầu. */
export const plantArt = (crop: string, stage: string) => (FRAMES[`${crop}-${stage}`] ? `${crop}-${stage}` : `hydrangea-${stage}`);

/** Bình tưới và giọt nước vẽ bằng code vì chưa có trong bộ hình. */
export function drawCan(px: number) {
  const [cv, c] = canvas(px, px);
  c.scale(px / 100, px / 100);
  c.lineJoin = c.lineCap = 'round';
  const shape = (fill: string, path: () => void) => {
    c.beginPath(); path(); c.fillStyle = fill; c.fill(); c.strokeStyle = '#245a86'; c.lineWidth = 4; c.stroke();
  };
  c.beginPath(); c.arc(76, 52, 17, -1.7, 1.7); c.strokeStyle = '#245a86'; c.lineWidth = 11; c.stroke();
  c.strokeStyle = '#7cc8f2'; c.lineWidth = 4; c.stroke();
  shape('#4aa8e0', () => { c.moveTo(42, 70); c.lineTo(16, 34); c.lineTo(23, 29); c.lineTo(46, 54); c.closePath(); });
  shape('#7cc8f2', () => { c.moveTo(6, 38); c.lineTo(24, 22); c.lineTo(28, 28); c.lineTo(11, 43); c.closePath(); });
  shape('#5bb8ec', () => c.roundRect(38, 38, 40, 44, 8));
  shape('#8fd3f7', () => c.ellipse(58, 38, 20, 6, 0, 0, 7));
  c.fillStyle = '#ffffff88'; c.beginPath(); c.roundRect(44, 50, 6, 22, 3); c.fill();
  return cv;
}
export function drawDrop(px: number) {
  const [cv, c] = canvas(px, px);
  c.scale(px / 100, px / 100);
  c.beginPath(); c.moveTo(50, 6); c.bezierCurveTo(60, 30, 82, 44, 82, 64); c.arc(50, 64, 32, 0, Math.PI); c.bezierCurveTo(18, 44, 40, 30, 50, 6);
  c.closePath(); c.fillStyle = '#4bb1f0'; c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 6; c.stroke();
  c.fillStyle = '#ffffffb0'; c.beginPath(); c.ellipse(38, 64, 6, 11, 0.4, 0, 7); c.fill();
  return cv;
}
