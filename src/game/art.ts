// Hình tạm vẽ bằng code. Ở M4 sẽ thay bằng sprite, giữ nguyên tên texture.
import { RARITIES, type PotDef } from '../core/config';

export const POT_PX = 192;

function potPath(c: CanvasRenderingContext2D, shape: PotDef['shape']) {
  // Khung 100x100, đáy ở y=94
  c.beginPath();
  if (shape === 'classic') {
    c.moveTo(20, 40); c.lineTo(80, 40); c.lineTo(71, 88); c.quadraticCurveTo(70, 94, 63, 94);
    c.lineTo(37, 94); c.quadraticCurveTo(30, 94, 29, 88);
  } else if (shape === 'round') {
    c.moveTo(26, 40); c.lineTo(74, 40); c.bezierCurveTo(94, 58, 86, 94, 62, 94);
    c.lineTo(38, 94); c.bezierCurveTo(14, 94, 6, 58, 26, 40);
  } else if (shape === 'square') {
    c.roundRect(20, 38, 60, 56, [0, 0, 9, 9]);
  } else {
    c.moveTo(25, 36); c.lineTo(75, 36); c.bezierCurveTo(70, 60, 78, 74, 70, 94);
    c.lineTo(30, 94); c.bezierCurveTo(22, 74, 30, 60, 25, 36);
  }
  c.closePath();
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath(); c.fill();
}

export function drawPot(def: PotDef): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = POT_PX;
  const c = cv.getContext('2d')!;
  c.scale(POT_PX / 100, POT_PX / 100);
  potPath(c, def.shape);
  c.fillStyle = def.body; c.fill();
  c.save(); c.clip();
  c.fillStyle = c.strokeStyle = def.mark;
  c.lineWidth = 4; c.lineCap = 'round';
  if (def.pattern === 'dots') {
    for (const [x, y] of [[30, 58], [50, 64], [70, 58], [38, 78], [62, 78]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
  } else if (def.pattern === 'stripes') {
    for (const y of [56, 68, 80]) { c.beginPath(); c.moveTo(0, y); c.lineTo(100, y); c.stroke(); }
  } else if (def.pattern === 'waves') {
    for (const y of [60, 76]) {
      c.beginPath(); c.moveTo(0, y);
      for (let x = 0; x < 100; x += 20) c.quadraticCurveTo(x + 5, y - 8, x + 10, y), c.quadraticCurveTo(x + 15, y + 8, x + 20, y);
      c.stroke();
    }
  } else if (def.pattern === 'star') {
    star(c, 50, 68, 14);
  } else if (def.pattern === 'moon') {
    c.beginPath(); c.arc(50, 68, 14, 0, 7); c.fill();
    c.fillStyle = def.body; c.beginPath(); c.arc(56, 64, 12, 0, 7); c.fill();
    c.fillStyle = def.mark; star(c, 28, 60, 4); star(c, 74, 80, 4);
  } else if (def.pattern === 'rainbow') {
    ['#f58b8b', '#f9c26b', '#f5e581', '#8fd6a0', '#83bdf0', '#b89be8'].forEach((col, i) => {
      c.strokeStyle = col; c.lineWidth = 5.4; c.beginPath(); c.arc(50, 98, 48 - i * 5.2, Math.PI, 0); c.stroke();
    });
  }
  // Sáng bên trái, tối bên phải
  const g = c.createLinearGradient(10, 0, 90, 0);
  g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(40,30,70,.2)');
  c.fillStyle = g; c.fillRect(0, 0, 100, 100);
  c.restore();
  // Miệng chậu và đất
  c.fillStyle = def.rim; c.beginPath(); c.roundRect(14, 29, 72, 14, 6); c.fill();
  c.fillStyle = '#6b4a36'; c.beginPath(); c.ellipse(50, 31, 30, 4.5, 0, 0, 7); c.fill();
  if (def.rarity > 0) { // chấm độ hiếm ở vành
    c.fillStyle = '#fff'; c.beginPath(); c.arc(50, 39, 4.6, 0, 7); c.fill();
    c.fillStyle = RARITIES[def.rarity].color; c.beginPath(); c.arc(50, 39, 3.2, 0, 7); c.fill();
  }
  return cv;
}

const urls = new Map<string, string>();
export function potUrl(def: PotDef) {
  if (!urls.has(def.id)) urls.set(def.id, drawPot(def).toDataURL());
  return urls.get(def.id)!;
}

/** Dải mây làm kệ đặt chậu. */
export function drawShelf(width: number, height: number, tint: string, dpr: number) {
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(width * dpr); cv.height = Math.ceil(height * dpr);
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr);
  const puffs = (dy: number, color: string, seed: number) => {
    c.fillStyle = color;
    c.beginPath(); c.roundRect(18, 14 + dy, width - 36, height * 0.42, height * 0.2); c.fill();
    const n = Math.max(5, Math.round(width / 70));
    for (let i = 0; i < n; i++) {
      const r = height * (0.24 + 0.1 * Math.abs(Math.sin(i * 2.4 + seed)));
      const x = 24 + r / 2 + ((width - 48 - r) * i) / (n - 1);
      c.beginPath(); c.arc(x, 14 + dy + height * 0.36, r, 0, 7); c.fill();
    }
  };
  puffs(6, tint, 1.3);
  puffs(0, '#ffffff', 0);
  return cv;
}

export function drawCloud() {
  const cv = document.createElement('canvas');
  cv.width = 260; cv.height = 130;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#fff';
  for (const [x, y, r] of [[60, 85, 36], [105, 60, 48], [160, 68, 42], [205, 88, 32]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.beginPath(); c.roundRect(30, 82, 200, 40, 20); c.fill();
  return cv;
}

/** Bầu trời: sáng sớm ở dưới, chiều ở giữa, đêm trên cùng. */
export function drawSky(height: number) {
  const cv = document.createElement('canvas');
  cv.width = 4; cv.height = Math.min(2048, Math.ceil(height));
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, cv.height);
  [[0, '#2b2f63'], [0.2, '#4a4688'], [0.36, '#a878ad'], [0.5, '#f4a99b'], [0.62, '#fbd3b4'], [0.74, '#bfe3f7'], [1, '#8fcdf0']]
    .forEach(([p, col]) => g.addColorStop(p as number, col as string));
  c.fillStyle = g; c.fillRect(0, 0, 4, cv.height);
  return cv;
}
