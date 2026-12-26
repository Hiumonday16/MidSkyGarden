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

/** Tranh nền của một tầng, phủ kín khung và mờ dần ở mép trên, mép dưới. */
export function drawBackdrop(tier: number, width: number, height: number) {
  const [x, y, w, h] = FRAMES[`sky-${tier}`];
  const [cv, c] = canvas(width, height);
  const k = Math.max(width / w, height / h), sw = width / k, sh = height / k;
  c.drawImage(sheet, x + (w - sw) * 0.86, y + (h - sh) * (tier === 2 ? 0.2 : 0.55), sw, sh, 0, 0, cv.width, cv.height);
  c.globalCompositeOperation = 'destination-in';
  const g = c.createLinearGradient(0, 0, 0, cv.height);
  g.addColorStop(0, 'transparent'); g.addColorStop(tier === 2 ? 0.1 : 0.28, '#000'); g.addColorStop(0.62, '#000'); g.addColorStop(1, 'transparent');
  c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
  return cv;
}

/** Màu trời phía sau: trên và dưới của từng tầng, tầng 1 ở dưới cùng. */
const SKY = [['#46b2f6', '#c4e6fc'], ['#c6628f', '#fbc7a4'], ['#121a4f', '#5a4fa8']];
export function drawSky(height: number, tierTop: number[], tierH: number) {
  const [cv, c] = canvas(4, Math.min(2048, height));
  const g = c.createLinearGradient(0, 0, 0, cv.height);
  for (let t = SKY.length - 1; t >= 0; t--) {
    g.addColorStop(Math.max(0, (tierTop[t] + tierH * 0.02) / height), SKY[t][0]);
    g.addColorStop(Math.min(1, (tierTop[t] + tierH * 0.86) / height), SKY[t][1]);
  }
  c.fillStyle = g; c.fillRect(0, 0, 4, cv.height);
  return cv;
}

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
