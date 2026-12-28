// Hình nằm chung trong một file (tools/cut_art.py tạo ra), cắt ra lúc vào game.
import atlasUrl from '../assets/atlas.webp';
import frames from '../assets/atlas.json';

type Frame = [x: number, y: number, w: number, h: number, dense?: number];
const FRAMES = frames as unknown as Record<string, Frame>;
let sheet: HTMLImageElement;

export async function loadArt() {
  const img = new Image();
  img.src = atlasUrl;
  try { await img.decode(); } catch { throw new Error('Không tải được hình. Hãy kiểm tra mạng rồi thử lại.'); }
  sheet = img;
}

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
  let src: CanvasImageSource = sheet, sx = x, sy = y, sw = w, sh = h;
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
const LEVEL_BASE = 193;
const POT_BASE = 270;
const MAX_LOOK = 16;
const RINGS: [from: number, ring: string, face: string, ink: string][] = [
  [14, '#e58bd0', '#fff6fd', '#5b2a6b'], [11, '#3f8fe0', '#eaf6ff', '#173a6b'], [8, '#e0a126', '#fff3cf', '#5a3208'], [5, '#8d9bb0', '#f4f7fb', '#2f3a4c'], [1, '#a5613a', '#f6e4c8', '#4a2713'],
];
function leaf(c: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number, fill: string, line: string) {
  c.save();
  c.translate(x, y); c.rotate(angle);
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(size * 0.45, -size * 0.42, size, 0); c.quadraticCurveTo(size * 0.45, size * 0.42, 0, 0);
  c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = size * 0.07; c.lineJoin = 'round'; c.stroke();
  c.beginPath(); c.moveTo(size * 0.1, 0); c.lineTo(size * 0.75, 0); c.lineWidth = size * 0.045; c.stroke();
  c.restore();
}
function gem(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const face = (pts: number[][], fill: string) => { c.beginPath(); pts.forEach(([px, py]) => c.lineTo(x + px * r, y + py * r)); c.closePath(); c.fillStyle = fill; c.fill(); };
  face([[0, -1.25], [0.8, -0.1], [0, 1.25], [-0.8, -0.1]], '#1d5fae');
  face([[0, -1.02], [0, 0.98], [-0.62, -0.08]], '#9be0ff');
  face([[0, -1.02], [0.62, -0.08], [0, 0.98]], '#3f9be8');
}
function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, k = i % 2 ? r * 0.26 : r; c.lineTo(x + Math.sin(a) * k, y - Math.cos(a) * k); }
  c.closePath(); c.fillStyle = fill; c.fill();
}
/**
 * Mẫu có hình riêng từng cấp thì dùng hình đó. Mẫu khác dùng chung các lớp trang trí:
 * lá từ +4, cành vàng từ +8, đá quý từ +12, hào quang ở +16, kèm huy hiệu số.
 */
export function drawPot(def: string, plus: number, width: number) {
  const own = `pot-${def}-${plus}`;
  if (FRAMES[own]) return drawArt(own, (width * artSize(own).w) / LEVEL_BASE);
  const name = `pot-${def}`, pot = drawArt(name, (width * artSize(name).w) / POT_BASE);
  if (!plus) return pot;
  const pad = plus >= 4 ? width * 0.13 : 0;
  const [cv, c] = canvas(pot.width + pad * 2, pot.height + pad);
  const [, ring, face, ink] = RINGS.find(([from]) => plus >= from)!;
  const mid = cv.width / 2, floor = cv.height;
  if (plus >= MAX_LOOK) { // hào quang bảy sắc sau lưng chậu
    const g = c.createConicGradient(0, mid, floor * 0.5);
    ['#ff8fa3', '#ffd166', '#8ce99a', '#74c7ff', '#c79bff', '#ff8fa3'].forEach((col, i) => g.addColorStop(i / 5, col));
    c.globalAlpha = 0.6; c.strokeStyle = g; c.lineWidth = width * 0.075;
    c.beginPath(); c.arc(mid, floor * 0.5, Math.min(cv.width, floor) * 0.46, 0, 7); c.stroke();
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
  if (plus >= 4) {
    const gold = plus >= 8, fill = gold ? '#f6bd2e' : '#6db83f', line = gold ? '#8a5200' : '#2c6a1d', more = Math.min(4, 2 + (plus % 4 >> 1) + (gold ? 1 : 0));
    for (const side of [-1, 1]) for (let i = 0; i < more; i++) {
      const t = i / 3, x = mid + side * width * (0.36 + 0.1 * Math.sin(t * 2.4)), y = pad + pot.height * (0.78 - t * 0.5);
      const a = -Math.PI / 2 + side * (0.95 - t * 0.35);
      leaf(c, x, y, a, width * 0.2, fill, line);
    }
  }
  if (plus >= 12) {
    for (const side of [-1, 1]) gem(c, mid + side * width * 0.25, pad + pot.height * 0.62, width * 0.052);
    gem(c, mid, pad + pot.height * 0.3, width * 0.068);
  }
  if (plus >= 14) for (const [x, y, r] of [[0.08, 0.2, 0.05], [0.9, 0.14, 0.065], [0.95, 0.52, 0.04], [0.05, 0.6, 0.045]]) star(c, cv.width * x, floor * y, width * r, '#fff3b8');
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
export function potUrl(def: string, plus: number, size: number) {
  const px = Math.round(size * pixelRatio()), key = `${def}+${plus}@${px}`;
  if (!urls.has(key)) {
    const cv = drawPot(def, plus, px), fit = px / Math.max(cv.width, cv.height); // lá và cánh làm hình rộng hơn thân chậu
    urls.set(key, drawPot(def, plus, px * fit).toDataURL());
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

// ---- Tiệm Mây, vẽ bằng code vì chưa có hình ----
export const SHOP_H = 250;
/** Mặt tiền tiệm: bảng hiệu, mái che, tường kệ và quầy. Tọa độ tính theo điểm ảnh màn hình. */
export function drawShop(width: number, colors: readonly [string, string], sign: string, dpr: number) {
  const [cv, c] = canvas(width * dpr, SHOP_H * dpr);
  c.scale(dpr, dpr);
  const W = width, L = 14, R = W - 14, LINE = '#5a3a24';
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, line = LINE, lw = 3) => {
    c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = lw; c.stroke();
  };
  const shade = (y0: number, y1: number, a: string, b: string) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  // tường sau và ván gỗ
  box(L + 8, 66, W - 44, 156, 6, shade(66, 222, '#f8dfb8', '#e9bd84'));
  c.strokeStyle = '#c9945a66'; c.lineWidth = 1.5;
  for (let x = L + 40; x < R - 20; x += 34) { c.beginPath(); c.moveTo(x, 90); c.lineTo(x, 214); c.stroke(); }
  // kệ hoa
  box(L + 22, 156, W - 72, 10, 4, shade(156, 166, '#c98a4e', '#a2662f'));
  // cột hai bên
  for (const x of [L, R - 14]) box(x, 70, 14, 176, 5, shade(70, 246, '#b8773f', '#8f5628'));
  // quầy gỗ, nơi đặt các bệ trưng bày
  box(L - 4, 214, W - 20, 34, 9, shade(214, 248, '#cf9156', '#9c612e'));
  c.strokeStyle = '#ffffff55'; c.lineWidth = 2; c.beginPath(); c.moveTo(L + 6, 220); c.lineTo(R - 6, 220); c.stroke();
  // mái che sọc, mép lượn sóng
  const n = Math.max(7, Math.round((W - 8) / 46) | 1), step = (W - 8) / n;
  for (let i = 0; i < n; i++) {
    const x = 4 + i * step, inset = (u: number) => W / 2 + (u - W / 2) * 0.93;
    c.beginPath(); c.moveTo(inset(x), 44); c.lineTo(inset(x + step), 44); c.lineTo(x + step, 84);
    c.arc(x + step / 2, 84, step / 2, 0, Math.PI); c.closePath();
    c.fillStyle = colors[i % 2]; c.fill(); c.strokeStyle = LINE; c.lineWidth = 2.5; c.stroke();
  }
  const g = c.createLinearGradient(0, 44, 0, 100); g.addColorStop(0, '#ffffff40'); g.addColorStop(0.5, '#ffffff00'); g.addColorStop(1, '#00000024');
  c.beginPath(); c.moveTo(18, 45); c.lineTo(W - 18, 45); c.lineTo(W - 5, 84); c.lineTo(5, 84); c.closePath(); c.fillStyle = g; c.fill();
  // bảng hiệu
  c.font = '900 19px "Nunito Variable", sans-serif';
  const sw = Math.min(W - 60, c.measureText(sign).width + 54);
  c.strokeStyle = LINE; c.lineWidth = 4;
  for (const x of [W / 2 - sw * 0.32, W / 2 + sw * 0.32]) { c.beginPath(); c.moveTo(x, 34); c.lineTo(x, 48); c.stroke(); }
  box(W / 2 - sw / 2, 3, sw, 36, 12, shade(3, 39, '#fff7e4', '#f7dfae'), LINE, 3.5);
  c.fillStyle = '#5a3a24'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(sign, W / 2, 22, sw - 20);
  return cv;
}

// ---- Người làm vườn. Có hình `helper-<id>` trong bộ hình thì dùng, chưa có thì vẽ bằng code ----
const COATS: Record<string, { fur: string; soft: string; coat: string; ears: 'long' | 'eyes' | 'round' | 'tuft' | 'point' }> = {
  rabbit: { fur: '#fbf4ee', soft: '#ffc9cf', coat: '#7cb8e8', ears: 'long' },
  frog: { fur: '#8fce6b', soft: '#d9f2bf', coat: '#f0b440', ears: 'eyes' },
  bear: { fur: '#b07b4f', soft: '#e9cba6', coat: '#d8604f', ears: 'round' },
  owl: { fur: '#8a7bb8', soft: '#ece4ff', coat: '#3f4a86', ears: 'tuft' },
  fox: { fur: '#ee8b43', soft: '#fff1e2', coat: '#4d9a6a', ears: 'point' },
};
export function drawHelper(id: string, width: number) {
  if (FRAMES[`helper-${id}`]) return drawArt(`helper-${id}`, width);
  const [cv, c] = canvas(width, width * 1.2), { fur, soft, coat, ears } = COATS[id], INK = '#4a3428';
  c.scale(width / 100, width / 100);
  c.lineJoin = c.lineCap = 'round';
  const put = (fill: string, path: () => void, lw = 3) => { c.beginPath(); path(); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); } };
  const oval = (x: number, y: number, rx: number, ry: number, turn = 0) => () => c.ellipse(x, y, rx, ry, turn, 0, 7);
  if (ears === 'point') { put(fur, oval(82, 92, 9, 20, 0.7)); put(soft, oval(90, 80, 6, 9, 0.7), 0); }
  put(INK, oval(38, 114, 9, 4), 0); put(INK, oval(62, 114, 9, 4), 0); // giày
  put(coat, () => c.roundRect(29, 74, 42, 38, 15)); // áo yếm
  put(fur, oval(26, 90, 7, 11, 0.4)); put(fur, oval(74, 90, 7, 11, -0.4));
  put('#ffffff55', () => c.roundRect(40, 90, 20, 13, 4), 2);
  for (const k of [-1, 1]) {
    const x = 50 + k * 22;
    if (ears === 'long') { put(fur, oval(50 + k * 15, 18, 8, 19, k * 0.16)); put(soft, oval(50 + k * 15, 19, 3.6, 12, k * 0.16), 0); }
    if (ears === 'round') { put(fur, oval(x + k * 2, 32, 11, 11)); put(soft, oval(x + k * 2, 33, 5.5, 5.5), 0); }
    if (ears === 'point') put(fur, () => { c.moveTo(50 + k * 34, 14); c.lineTo(50 + k * 36, 44); c.lineTo(50 + k * 10, 30); c.closePath(); });
    if (ears === 'tuft') put(fur, () => { c.moveTo(50 + k * 34, 20); c.lineTo(50 + k * 31, 44); c.lineTo(50 + k * 12, 30); c.closePath(); });
    if (ears === 'eyes') put(fur, oval(x - k * 3, 32, 12, 12));
  }
  put(fur, oval(50, 55, 33, 27)); // đầu
  if (ears === 'tuft') for (const k of [-1, 1]) put(soft, oval(50 + k * 13, 55, 13, 14), 0);
  else if (ears !== 'eyes') put(soft, oval(50, 65, 15, 11), 0);
  const ey = ears === 'eyes' ? 33 : 54, ex = ears === 'eyes' ? 19 : 14;
  for (const k of [-1, 1]) {
    if (ears === 'eyes') put('#fff', oval(50 + k * ex, ey, 8, 8), 0);
    put(INK, oval(50 + k * ex, ey, 4.4, 5.4), 0); put('#fff', oval(50 + k * ex + 1.5, ey - 2, 1.6, 1.6), 0);
    put('#ff9b9b88', oval(50 + k * 23, 64, 5, 3.4), 0);
  }
  c.strokeStyle = INK; c.lineWidth = 2.6; c.beginPath();
  if (ears === 'tuft') { c.stroke(); put('#f2b13c', () => { c.moveTo(45, 60); c.lineTo(55, 60); c.lineTo(50, 69); c.closePath(); }, 2); }
  else if (ears === 'eyes') { c.arc(50, 56, 15, 0.35, Math.PI - 0.35); c.stroke(); }
  else { c.arc(46, 65, 4, 0.1, Math.PI); c.stroke(); c.beginPath(); c.arc(54, 65, 4, 0, Math.PI - 0.1); c.stroke(); put(INK, oval(50, 61, 4, 2.9), 0); }
  // nón rơm, đội lệch cho thấy tai
  if (ears !== 'eyes') { put('#f3cf74', oval(50, 33, 25, 6.5)); put('#f3cf74', () => { c.moveTo(35, 32); c.quadraticCurveTo(36, 14, 50, 14); c.quadraticCurveTo(64, 14, 65, 32); c.quadraticCurveTo(50, 37, 35, 32); }); c.beginPath(); c.moveTo(35.5, 28); c.quadraticCurveTo(50, 33, 64.5, 28); c.strokeStyle = coat; c.lineWidth = 4; c.stroke(); }
  return cv;
}
export function helperUrl(id: string) {
  const key = `helper:${id}`;
  if (!urls.has(key)) urls.set(key, drawHelper(id, 180).toDataURL());
  return urls.get(key)!;
}
