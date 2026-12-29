// Hình nằm chung trong ba tấm (tools/cut_art.py tạo ra), cắt ra lúc vào game. Nền trời, và cấp +1…+16 của từng chậu, để riêng từng file và chỉ tải khi cần.
import atlasUrl from '../assets/atlas.webp';
import atlas from '../assets/atlas.json';
import pottedUrl from '../assets/potted.webp';
import potted from '../assets/potted.json';
import levels from '../assets/levels.json';
import thingsUrl from '../assets/things.webp';
import things from '../assets/things.json';
import spots from '../assets/pots.json';
import { DAY_ENDS, styleDef } from '../core/config';
import { prefs } from '../prefs';

type Frame = [x: number, y: number, w: number, h: number, dense?: number];
const SHEETS = [[atlasUrl, atlas], [pottedUrl, potted], [thingsUrl, things]] as unknown as [string, Record<string, Frame>][];
const LEVELS = levels as unknown as Record<string, Record<string, Frame>>;
const FRAMES: Record<string, Frame> = Object.assign({}, ...SHEETS.map(([, f]) => f), ...Object.values(LEVELS));
const from: Record<string, HTMLImageElement> = {};
const SCENES = import.meta.glob<string>('../assets/b*.webp', { eager: true, query: '?url', import: 'default' });
const scenes = new Map<string, HTMLImageElement>();
/** Địa chỉ một hình nền, ví dụ `bg-1`, `banner-gem`. */
export const sceneUrl = (name: string) => SCENES[`../assets/${name}.webp`];

async function open(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
export async function loadArt() {
  try {
    await Promise.all([...SHEETS.map(async ([url, frames]) => { const img = await open(url); for (const n in frames) from[n] = img; }), loadScene(`bg-${topPhase()}`)]);
  } catch { throw new Error('Không tải được hình. Hãy kiểm tra mạng rồi thử lại.'); }
}
/** Tải một nền trời khi cần. Trả về false nếu đã có sẵn. */
export async function loadScene(name: string) {
  if (scenes.has(name)) return false;
  scenes.set(name, await open(sceneUrl(name)));
  return true;
}
export const hasScene = (name: string) => scenes.has(name);

const POT_SHEETS = import.meta.glob<string>('../assets/levels/*.webp', { eager: true, query: '?url', import: 'default' });
const asked = new Map<string, Promise<void>>(), waiting = new Set<() => void>();
/** Tải bộ hình +1…+16 của một chậu. Trong lúc chờ, hoặc khi mạng lỗi, chậu vẫn hiện bằng hình +0 kèm lá game tự vẽ. */
export function needPot(def: string) {
  if (!LEVELS[def] || asked.has(def)) return asked.get(def) ?? Promise.resolve();
  const job = open(POT_SHEETS[`../assets/levels/${def}.webp`])
    .then((img) => { for (const n in LEVELS[def]) from[n] = img; waiting.forEach((l) => l()); })
    .catch(() => { setTimeout(() => asked.delete(def), 5000); });
  asked.set(def, job);
  return job;
}
/** Báo khi có thêm bộ hình chậu, để vẽ lại chỗ đang dùng hình tạm. */
export const onPotArt = (l: () => void) => { waiting.add(l); return () => { waiting.delete(l); }; };

/** Cỡ chung của bộ hình. Hình được lưu nét hơn thì chia lại cho độ nét. */
export const artSize = (name: string) => { const [, , w, h, dense = 1] = FRAMES[name]; return { w: w / dense, h: h / dense }; };
/** Số điểm ảnh thật trên một điểm của trang; đổi khi phóng to trình duyệt hoặc kéo sang màn hình khác. */
export const pixelRatio = () => Math.min(3, window.devicePixelRatio || 1);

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
  let src: CanvasImageSource = from[name], sx = x, sy = y, sw = w, sh = h;
  while (sw > cv.width * 2 && sh > cv.height * 2) { // thu nhỏ từng nửa một, vì thu một phát nhiều lần dễ bị răng cưa
    const [half, hc] = canvas(sw / 2, sh / 2);
    hc.drawImage(src, sx, sy, sw, sh, 0, 0, half.width, half.height);
    src = half; sx = sy = 0; sw = half.width; sh = half.height;
  }
  c.drawImage(src, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  return cv;
}

/** Bản đột biến: phủ màu vàng hoặc bảy sắc lên hình gốc. */
export function drawMutant(cv: HTMLCanvasElement, mutant: string) {
  const [out, c] = canvas(cv.width, cv.height), g = c.createLinearGradient(0, 0, cv.width, cv.height);
  (mutant === 'gold' ? ['#ffd633', '#ffc400', '#f0a800'] : ['#ff2f6d', '#ffb300', '#2fd05f', '#1f9bff', '#a04bff']).forEach((col, i, all) => g.addColorStop(i / (all.length - 1), col));
  c.drawImage(cv, 0, 0);
  c.fillStyle = g;
  c.globalCompositeOperation = 'color'; c.fillRect(0, 0, cv.width, cv.height); // giữ sáng tối của hình gốc, chỉ thay màu
  c.globalCompositeOperation = 'soft-light'; c.globalAlpha = 0.8; c.fillRect(0, 0, cv.width, cv.height);
  c.globalAlpha = 1; c.globalCompositeOperation = 'destination-in'; c.drawImage(cv, 0, 0); // cắt lại theo dáng cây
  c.globalCompositeOperation = 'source-over';
  for (const [x, y, r] of [[0.2, 0.24, 0.13], [0.8, 0.4, 0.1], [0.68, 0.84, 0.08]]) { star(c, cv.width * x, cv.height * y, cv.width * r * 1.25, '#ffffffaa'); star(c, cv.width * x, cv.height * y, cv.width * r, '#fffbe0'); }
  return out;
}
/** Hình một món trong kho, kể cả bản đột biến như `carrot.gold`. */
export function drawItem(item: string, width: number) {
  const [crop, mutant] = item.split('.'), cv = drawArt(`icon-${crop}`, width);
  return mutant ? drawMutant(cv, mutant) : cv;
}

const urls = new Map<string, string>();
/** Hình cho thẻ <img> cạnh `size`, vẽ đúng số điểm ảnh sẽ hiện để trình duyệt không phải co giãn lại. */
export function artUrl(name: string, size: number) {
  const { w, h } = artSize(name.split('.')[0]), px = Math.round(size * pixelRatio() * Math.min(1, w / h)), key = `${name}@${px}`;
  if (!urls.has(key)) urls.set(key, (name.includes('.') ? drawItem(name.slice(5), px) : drawArt(name, px)).toDataURL());
  return urls.get(key)!;
}

/** Kệ mây: giữ nguyên hai đầu, cắt bớt đoạn giữa khi màn hình hẹp. */
export function drawShelf(width: number, scale: number, dpr: number) {
  const [x, y, w, h, dense = 1] = FRAMES.shelf;
  const k = (scale * dpr) / dense; // từ điểm ảnh của hình sang điểm ảnh màn hình
  const [cv, c] = canvas(width * dpr, h * k);
  const half = (width * dpr) / k / 2, fade = Math.min(40 * dense, w - half * 2);
  if (fade < 1) { c.drawImage(from.shelf, x, y, w, h, 0, 0, cv.width, cv.height); return cv; }
  c.drawImage(from.shelf, x, y, half + fade / 2, h, 0, 0, (half + fade / 2) * k, h * k);
  const [right, r] = canvas((half + fade / 2) * k, h * k);
  r.drawImage(from.shelf, x + w - half - fade / 2, y, half + fade / 2, h, 0, 0, right.width, right.height);
  r.globalCompositeOperation = 'destination-in';
  const g = r.createLinearGradient(0, 0, fade * k, 0);
  g.addColorStop(0, 'transparent'); g.addColorStop(1, '#000');
  r.fillStyle = g; r.fillRect(0, 0, right.width, right.height);
  c.drawImage(right, cv.width - right.width, 0);
  return cv;
}

/** Bốn buổi trong ngày: màu trời trên và dưới, màu phủ lên mây và kệ, màu phủ lên nền mua thêm. */
export const PHASES = [
  { top: '#a99bd6', low: '#fbe9df', tint: 0xffeeee, veil: 0xffe6e6 },
  { top: '#3f9ade', low: '#f4f3ea', tint: 0xffffff, veil: 0xffffff },
  { top: '#7c5364', low: '#f3c6a2', tint: 0xffe0cc, veil: 0xffc9a8 },
  { top: '#0d1540', low: '#7f8dc4', tint: 0xb4b8ea, veil: 0x6f78b8 },
];
const SCENE_SKY: Record<string, [string, string]> = { bay: ['#2fb9b4', '#e3efe9'], lotus: ['#a4d2e8', '#eef3e0'], terrace: ['#b0d0ea', '#e6eee0'], town: ['#8d6c9c', '#d3a8bd'] };
/** Buổi đang hiện: theo ngày 12 phút của game, theo giờ thật, hoặc giữ một buổi. Tính theo giờ chung nên ai cũng thấy cùng một bầu trời. */
const FADE = 0.5;
export function skyMix(now: number) {
  const w = [0, 0, 0, 0];
  if (prefs.sky.length === 1) { w[+prefs.sky] = 1; return w; }
  const d = new Date(), real = prefs.sky === 'real', ends = real ? [7, 17, 19, 29] : DAY_ENDS, h = d.getHours() + d.getMinutes() / 60;
  const m = real ? (h < 5 ? h + 24 : h) : (now / 60_000) % DAY_ENDS[3], i = ends.findIndex((e) => m < e), left = ends[i] - m;
  const next = left < FADE ? 1 - left / FADE : 0;
  w[i] = 1 - next; w[(i + 1) % 4] += next;
  return w;
}
export const topPhase = (now = Date.now()) => skyMix(now).reduce((best, v, i, all) => (v > all[best] ? i : best), 0);

/** Cả bầu trời, vừa khung màn hình: màu chuyển và tranh mờ dần hai mép. `name` là `bg-<buổi>` hoặc `bg-<nền mua thêm>`. */
export function drawSky(name: string, width: number, height: number) {
  const img = scenes.get(name)!, id = name.slice(3), p = PHASES[+id], [top, low] = p ? [p.top, p.low] : SCENE_SKY[id];
  const [cv, c] = canvas(width, height);
  const g = c.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0.05, top); g.addColorStop(0.75, low);
  c.fillStyle = g; c.fillRect(0, 0, width, height);
  const wide = width > height, ph = wide ? height : Math.min(height, Math.max(width * 0.56, height * 0.6));
  const [strip, s] = canvas(width, ph);
  const k = Math.max(width / img.width, ph / img.height), sw = width / k, sh = ph / k;
  s.drawImage(img, (img.width - sw) * (wide ? 0.5 : 0.94), (img.height - sh) / 2, sw, sh, 0, 0, width, ph);
  if (!wide) {
    s.globalCompositeOperation = 'destination-in';
    const m = s.createLinearGradient(0, 0, 0, ph);
    m.addColorStop(0, 'transparent'); m.addColorStop(0.25, '#000'); m.addColorStop(0.75, '#000'); m.addColorStop(1, 'transparent');
    s.fillStyle = m; s.fillRect(0, 0, width, ph);
  }
  c.drawImage(strip, 0, (height - ph) * 0.42);
  return cv;
}

// ---- Chậu ----
interface Spot { body: number; soil: [x: number, y: number, w: number]; mid: number; foot: number; side?: number[] }
const SPOTS = spots as unknown as Record<string, Spot>;
const MAX_LOOK = 16;
/** Màu của từng bậc cấp: viền số, mặt số, chữ, đầu lá. */
const RINGS: { from: number; ring: string; face: string; ink: string; tip: string }[] = [
  { from: 14, ring: '#e58bd0', face: '#fff6fd', ink: '#5b2a6b', tip: '#f3a2da' }, { from: 11, ring: '#56b3ee', face: '#eaf6ff', ink: '#173a6b', tip: '#7accfa' },
  { from: 8, ring: '#e0a126', face: '#fff3cf', ink: '#5a3208', tip: '#ffc93c' }, { from: 5, ring: '#8d9bb0', face: '#f4f7fb', ink: '#2f3a4c', tip: '#dfe8f3' }, { from: 1, ring: '#a5613a', face: '#f6e4c8', ink: '#4a2713', tip: '#7cc64a' },
];
const RAINBOW = ['#ff8fa3', '#ffd166', '#8ce99a', '#74c7ff', '#c79bff', '#ff8fa3'];
function leaf(c: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number, fill: string, line: string, tip = fill) {
  c.save();
  c.translate(x, y); c.rotate(angle);
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(size * 0.45, -size * 0.42, size, 0); c.quadraticCurveTo(size * 0.45, size * 0.42, 0, 0);
  const g = c.createLinearGradient(0, 0, size, 0); g.addColorStop(0.25, fill); g.addColorStop(0.7, tip);
  c.fillStyle = g; c.fill(); c.strokeStyle = line; c.lineWidth = size * 0.07; c.lineJoin = 'round'; c.stroke();
  c.beginPath(); c.moveTo(size * 0.1, 0); c.lineTo(size * 0.75, 0); c.lineWidth = size * 0.045; c.stroke();
  c.restore();
}
function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, k = i % 2 ? r * 0.26 : r; c.lineTo(x + Math.sin(a) * k, y - Math.cos(a) * k); }
  c.closePath(); c.fillStyle = fill; c.fill();
}
/** Cấp này có hình riêng và đã tải xong; chưa tải thì bắt đầu tải. */
export function ownLook(def: string, plus: number) {
  const name = `pot-${def}-${plus}`;
  if (!FRAMES[name] || from[name]) return !!FRAMES[name];
  void needPot(def);
  return false;
}
/** Hình gốc của chậu: mẫu có bộ 0–16 thì là bản +0. */
const plain = (def: string) => (FRAMES[`pot-${def}`] ? `pot-${def}` : `pot-${def}-0`);
/** Chỗ đứng của chậu khi vẽ rộng `width`: điểm neo của hình (giữa thân, chân chậu), tâm và bề rộng mặt đất tính từ điểm neo. */
export function potSpot(def: string, plus: number, width: number) {
  const name = ownLook(def, plus) ? `pot-${def}-${plus}` : plain(def), m = SPOTS[name], [, , w, h] = FRAMES[name], k = width / m.body;
  const pad = ownLook(def, plus) || !plus ? 0 : width * 0.17, foot = ownLook(def, plus) || !plus ? 0 : width * 0.1;
  const cw = w * k + pad * 2, ch = h * k + pad + foot;
  return { name, k, pad, foot, cw, ch, ox: (pad + m.mid * k) / cw, oy: (pad + m.foot * k) / ch, x: (m.soil[0] - m.mid) * k, y: (m.soil[1] - m.foot) * k, w: m.soil[2] * k };
}
/**
 * Mẫu chưa có hình riêng thì giữ nguyên hình gốc và vẽ thêm: ba tầng lá hai bên thân, số ở chân chậu.
 * +2 tới +4 thêm từng tầng lá xanh; từ +5 mỗi cấp đổi một tầng sang màu của bậc, từ dưới lên. Viền sáng từ +8, sao từ +14, hào quang ở +16.
 */
export function drawPot(def: string, plus: number, width: number) {
  const at = potSpot(def, plus, width), pot = drawArt(at.name, at.cw - at.pad * 2);
  if (!plus || ownLook(def, plus)) return pot;
  const m = SPOTS[at.name], { pad } = at;
  const [cv, c] = canvas(at.cw, at.ch);
  const tier = RINGS.findIndex((r) => plus >= r.from), { ring, face, ink } = RINGS[tier];
  const mid = pad + m.mid * at.k, foot = pad + m.foot * at.k, middle = (pad + foot) / 2;
  if (plus >= MAX_LOOK) { // hào quang bảy sắc sau lưng chậu
    const g = c.createConicGradient(0, mid, middle);
    RAINBOW.forEach((col, i) => g.addColorStop(i / 5, col));
    c.globalAlpha = 0.55; c.strokeStyle = g; c.lineWidth = width * 0.07;
    c.beginPath(); c.arc(mid, middle, Math.min(cv.width, foot + pad) * 0.46, 0, 7); c.stroke();
    c.globalAlpha = 1;
  }
  if (plus >= 8) { // viền sáng quanh thân chậu, vẽ bằng nhiều bản lệch nhau để không cần bộ lọc mờ
    const [glow, gc] = canvas(cv.width, cv.height);
    gc.drawImage(pot, pad, pad);
    gc.globalCompositeOperation = 'source-in'; gc.fillStyle = ring; gc.fillRect(0, 0, cv.width, cv.height);
    for (const [r, a] of [[0.05, 0.12], [0.03, 0.2], [0.015, 0.45]]) {
      c.globalAlpha = a;
      for (let i = 0; i < 12; i++) c.drawImage(glow, Math.cos((i * Math.PI) / 6) * r * width, Math.sin((i * Math.PI) / 6) * r * width);
    }
    c.globalAlpha = 1;
  }
  c.drawImage(pot, pad, pad);
  const layers = plus >= 5 ? 3 : plus - 1, turned = plus >= 5 ? ((plus - 5) % 3) + 1 : 0; // số tầng lá, và số tầng đã sang màu của bậc hiện tại
  for (let i = 0; i < layers; i++) {
    const row = 2 - i, own = plus < 5 ? 4 : i < turned ? tier : tier + 1, y = pad + (m.soil[1] + (m.foot - m.soil[1]) * [0.35, 0.55, 0.75][row]) * at.k;
    const green = '#5aa838', tip = RINGS[own].tip, line = own === 4 ? '#2c6a1d' : own === 3 ? '#4d6b62' : own === 2 ? '#7a5a10' : own === 1 ? '#2c6c9c' : '#7a3f86';
    for (const side of [0, 1]) {
      const x = pad + m.side![row * 2 + side] * at.k, out = side ? 1 : -1;
      for (const [turn, size] of [[0.35, 0.17], [0.95, 0.2]]) {
        const rainbow = own === 0 ? RAINBOW[(row * 2 + (turn > 0.5 ? 1 : 0) + side) % 5] : tip;
        leaf(c, x - out * width * 0.02, y, out > 0 ? -turn : Math.PI + turn, width * size, green, line, rainbow);
      }
    }
  }
  if (plus >= 14) for (const [x, y, r] of [[0.07, 0.2, 0.05], [0.92, 0.14, 0.06], [0.96, 0.5, 0.04], [0.04, 0.56, 0.045]]) star(c, cv.width * x, foot * y, width * r, '#fff3b8');
  const x = mid, y = foot - width * 0.01, r = width * 0.125; // số nằm ở chân chậu nên không che họa tiết
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#3a2418'; c.fill();
  c.beginPath(); c.arc(x, y, r * 0.93, 0, 7);
  if (plus >= 14) {
    const g = c.createConicGradient(0, x, y);
    RAINBOW.forEach((col, i) => g.addColorStop(i / 5, col));
    c.fillStyle = g;
  } else c.fillStyle = ring;
  c.fill();
  c.beginPath(); c.arc(x, y, r * 0.74, 0, 7); c.fillStyle = face; c.fill();
  c.fillStyle = ink; c.font = `900 ${r * (plus > 9 ? 1 : 1.2)}px "Nunito Variable", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(plus), x, y + r * 0.06);
  return cv;
}
/** Hình chậu cho thẻ <img>: khung vẽ rộng gấp `POT_ROOM` lần ô, nhờ vậy thân chậu nào cũng to bằng nhau còn hoa lá thì được tràn ra ngoài ô. */
export const POT_ROOM = 1.5;
export function potUrl(def: string, plus: number, size: number) {
  const px = Math.round(size * pixelRatio()), key = `${def}+${plus}@${px}${ownLook(def, plus) ? '' : '~'}`;
  if (!urls.has(key)) {
    const body = px * 0.72, at = potSpot(def, plus, body), [cv, c] = canvas(px * POT_ROOM, px * POT_ROOM), edge = (px * (POT_ROOM - 1)) / 2;
    c.drawImage(drawPot(def, plus, body), Math.round(edge + px / 2 - at.ox * at.cw), Math.round(edge + px * 0.93 - at.oy * at.ch));
    urls.set(key, cv.toDataURL());
  }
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

// ---- Tiệm Mây ----
/** Mọi mặt tiền dùng chung một khung vẽ, nên hàng trên kệ và chậu trên quầy luôn đứng đúng chỗ. Tọa độ tính theo khung này. */
const TALLER = 96; // phần tường cao thêm so với hình gốc, đủ chỗ cho hai kệ hàng
export const FRONT = { w: 424, h: 324 + TALLER, shelf: 180, racks: [234, 289], desk: 262 + TALLER, left: 94, right: 330 };
/** Mặt tiền: có hình nếu đã mua kiểu mái, không thì vẽ bằng code theo màu mái vải. */
export function drawFront(style: string | undefined, width: number, colors: readonly [string, string], sign: string, dpr: number) {
  const k = (width * dpr) / FRONT.w, [cv, c] = canvas(width * dpr, FRONT.h * k);
  c.scale(k, k);
  const LINE = '#5a3a24', W = FRONT.w;
  if (style && styleDef(style)) {
    const art = drawArt(`front-${style}`, width * dpr);
    const a = art.width / W, end = art.height / a;
    const part = (x: number, y: number, w: number, h: number, dx: number, dy: number, dh: number) => c.drawImage(art, x * a, y * a, w * a, h * a, dx, dy, w, dh);
    // Kéo dài tường ở dải trơn ngay trên mặt quầy, rồi dùng chính dải đó phủ các kệ thấp trong hình và đặt lại kệ.
    part(0, 0, W, 237, 0, 0, 237); part(0, 240, W, end - 240, 0, 240 + TALLER, end - 240); part(0, 237, W, 3, 0, 236, TALLER + 5);
    part(92, 237, 242, 3, 92, 142, 98 + TALLER);
    const dim = c.createLinearGradient(0, 142, 0, 190); dim.addColorStop(0, '#0000003d'); dim.addColorStop(1, '#00000000');
    c.fillStyle = dim; c.fillRect(92, 142, 242, 48);
    for (const y of [FRONT.shelf, ...FRONT.racks]) part(94, 215, 238, 17, 94, y - 3, 17);
  } else {
    const box = (x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, lw = 3) => {
      c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); c.strokeStyle = LINE; c.lineWidth = lw; c.stroke();
    };
    const shade = (y0: number, y1: number, a: string, b: string) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
    box(56, 110, W - 112, 150 + TALLER, 5, shade(110, 260 + TALLER, '#f3d6a8', '#e0b077')); // tường sau và ván gỗ
    c.strokeStyle = '#c9945a66'; c.lineWidth = 1.5;
    for (let x = 84; x < W - 60; x += 28) { c.beginPath(); c.moveTo(x, 130); c.lineTo(x, 250 + TALLER); c.stroke(); }
    for (const y of [FRONT.shelf, ...FRONT.racks]) box(76, y - 1, W - 152, 10, 3, shade(y - 1, y + 9, '#c98a4e', '#a2662f'), 2.5);
    for (const x of [34, W - 56]) box(x, 100, 22, 220 + TALLER, 5, shade(100, 320 + TALLER, '#b8773f', '#8f5628'));
    c.save(); c.translate(0, TALLER);
    c.beginPath(); c.moveTo(62, 244); c.lineTo(W - 62, 244); c.lineTo(W - 46, 266); c.lineTo(46, 266); c.closePath(); // mặt quầy có chiều sâu
    c.fillStyle = shade(244, 266, '#e2ab6c', '#cf9156'); c.fill(); c.strokeStyle = LINE; c.lineWidth = 3; c.stroke();
    box(56, 268, W - 112, 48, 4, shade(268, 316, '#b9793f', '#925826'));
    c.strokeStyle = '#7a4a2288'; c.lineWidth = 2;
    for (let x = 84; x < W - 60; x += 28) { c.beginPath(); c.moveTo(x, 272); c.lineTo(x, 312); c.stroke(); }
    c.restore();
    const n = 9, step = (W - 8) / n;
    for (let i = 0; i < n; i++) { // mái che sọc, mép lượn sóng
      const x = 4 + i * step, inset = (u: number) => W / 2 + (u - W / 2) * 0.86;
      c.beginPath(); c.moveTo(inset(x), 50); c.lineTo(inset(x + step), 50); c.lineTo(x + step, 112);
      c.arc(x + step / 2, 112, step / 2, 0, Math.PI); c.closePath();
      c.fillStyle = colors[i % 2]; c.fill(); c.strokeStyle = LINE; c.lineWidth = 2.5; c.stroke();
    }
    const g = c.createLinearGradient(0, 50, 0, 130); g.addColorStop(0, '#ffffff40'); g.addColorStop(0.5, '#ffffff00'); g.addColorStop(1, '#00000024');
    c.beginPath(); c.moveTo(34, 51); c.lineTo(W - 34, 51); c.lineTo(W - 5, 112); c.lineTo(5, 112); c.closePath(); c.fillStyle = g; c.fill();
    box(105, 6, W - 210, 60, 12, shade(6, 66, '#fff7e4', '#f0d199'), 3.5);
  }
  c.font = '900 27px "Nunito Variable", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 5; c.strokeStyle = '#fff3d6cc'; c.lineJoin = 'round'; c.strokeText(sign, W / 2, 38, 190);
  c.fillStyle = '#4a2c18'; c.fillText(sign, W / 2, 38, 190);
  return cv;
}

// ---- Người làm vườn ----
export type Pose = 'wave' | 'water' | 'pick' | 'sleep';
/** Tên hình của một người làm vườn: mặc đồ đã mua thì theo bộ đó, trừ lúc ngủ. */
export const helperArt = (id: string, pose: Pose, wear?: string) => `helper-${id}-${wear && pose !== 'sleep' ? `w${wear.slice(-1)}` : pose}`;
