// Mặt của cây chín: mắt, miệng, má hồng vẽ bằng code, đặt lên quả hoặc bông to nhất. Biểu cảm đổi theo trời và theo lúc chờ hái.

/** Tính nết của một loại cây, quyết định dáng mắt và miệng. */
type Temper = 'sweet' | 'lady' | 'fierce' | 'goofy' | 'wise';
export type Mood = 'happy' | 'blink' | 'laugh' | 'sleep' | 'cool' | 'bored';
/** Tâm mặt và bề rộng mặt, tính theo phần của hình cây chín; rồi tới tính nết. */
export const FACES: Record<string, [x: number, y: number, w: number, temper: Temper]> = {
  carrot: [.485, .69, .3, 'goofy'], strawberry: [.38, .57, .3, 'sweet'], sunflower: [.415, .275, .3, 'sweet'], pumpkin: [.4, .6, .46, 'fierce'], spinach: [.5, .47, .32, 'goofy'], grape: [.55, .56, .36, 'sweet'],
  moonflower: [.36, .24, .34, 'lady'], sweetpotato: [.66, .77, .26, 'goofy'], tulip: [.42, .2, .3, 'lady'], daisy: [.5, .15, .28, 'sweet'], rice: [.5, .6, .32, 'wise'], lavender: [.52, .36, .26, 'lady'],
  chili: [.5, .52, .34, 'fierce'], rose: [.51, .53, .34, 'lady'], kumquat: [.5, .47, .36, 'sweet'], hydrangea: [.43, .27, .42, 'lady'], ginger: [.47, .9, .32, 'goofy'], lotus: [.47, .4, .34, 'lady'],
  mushroom: [.5, .3, .28, 'goofy'], tomato: [.29, .64, .27, 'fierce'], apricot: [.46, .45, .32, 'sweet'], corn: [.36, .5, .38, 'goofy'], tea: [.48, .56, .34, 'wise'], 'bush-violet': [.67, .54, .26, 'lady'],
  peachblossom: [.5, .4, .32, 'lady'], peony: [.6, .2, .34, 'lady'], passionfruit: [.31, .4, .3, 'goofy'], blueberry: [.52, .43, .34, 'sweet'], coffee: [.49, .45, .34, 'wise'], 'bush-rose': [.41, .57, .24, 'lady'],
  buckwheat: [.49, .62, .32, 'sweet'], mango: [.61, .47, .2, 'sweet'], watermelon: [.63, .64, .34, 'fierce'], orchid: [.49, .24, .28, 'lady'], sesbania: [.53, .45, .32, 'sweet'], 'bush-meadow': [.53, .43, .22, 'sweet'],
  lychee: [.5, .48, .34, 'sweet'], bougainvillea: [.5, .47, .34, 'lady'], artichoke: [.43, .2, .3, 'fierce'], pomelo: [.68, .43, .24, 'goofy'], 'bush-cosmos': [.525, .36, .27, 'lady'], flamboyant: [.5, .36, .32, 'fierce'],
  pineapple: [.5, .52, .28, 'fierce'], jackfruit: [.56, .84, .24, 'goofy'], 'bush-hydrangea': [.6, .65, .24, 'lady'], bauhinia: [.5, .46, .32, 'lady'], chrysanthemum: [.5, .53, .32, 'wise'], staranise: [.5, .5, .34, 'wise'],
  'bush-daisy': [.38, .59, .25, 'sweet'], durian: [.65, .47, .24, 'fierce'], dragonfruit: [.28, .56, .24, 'fierce'], crystal: [.52, .22, .26, 'lady'], ginseng: [.53, .86, .3, 'wise'], starflower: [.55, .25, .28, 'sweet'],
};
const INK = '#2b1a2c';

/** Vẽ một biểu cảm vào khung vuông `px`; hai mắt rộng gần hết khung. */
export function drawFace(temper: Temper, mood: Mood, px: number) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.max(8, Math.round(px));
  const c = cv.getContext('2d')!, k = cv.width / 100;
  c.scale(k, k); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = INK;
  const line = (w: number, path: () => void, color = INK) => { c.beginPath(); path(); c.lineWidth = w; c.strokeStyle = color; c.stroke(); };
  /** Nét có viền sáng bên ngoài để nổi trên lá rậm. */
  const bold = (w: number, path: () => void) => { line(w + 7, path, '#ffffffd9'); line(w, path); };
  const shut = mood === 'blink' || mood === 'sleep' || mood === 'laugh', eyes = [26, 74], y = 40;

  c.fillStyle = '#ff6f8a8c';
  for (const x of [11, 89]) { c.beginPath(); c.ellipse(x, 62, 10, 7, 0, 0, 7); c.fill(); }
  if (mood === 'cool') {
    for (const x of eyes) { c.beginPath(); c.roundRect(x - 22, y - 15, 44, 30, [7, 7, 15, 15]); c.fillStyle = '#1c1a33'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#fff'; c.stroke(); }
    line(6, () => { c.moveTo(44, y - 9); c.lineTo(56, y - 9); }, '#1c1a33');
    for (const x of eyes) line(4, () => { c.moveTo(x - 11, y + 4); c.lineTo(x - 1, y - 8); }, '#9fdcff');
  } else for (const x of eyes) {
    const out = x < 50 ? -1 : 1;
    if (shut) { const up = mood === 'laugh' ? -1 : 1; bold(6.5, () => { c.moveTo(x - 14, y - up * 3); c.quadraticCurveTo(x, y + up * 14, x + 14, y - up * 3); }); }
    else {
      c.beginPath(); c.ellipse(x, y, 18, 21, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 4.5; c.strokeStyle = INK; c.stroke();
      const look = mood === 'bored' ? [5, 3] : temper === 'goofy' ? [-out * 4, 0] : [-out * 2, 2];
      c.beginPath(); c.ellipse(x + look[0], y + look[1], 11, 14, 0, 0, 7); c.fillStyle = INK; c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x + look[0] - 4, y + look[1] - 6, 4.8, 0, 7); c.arc(x + look[0] + 4, y + look[1] + 6, 2.4, 0, 7); c.fill();
      if (mood === 'bored') { c.save(); c.beginPath(); c.ellipse(x, y, 18, 21, 0, 0, 7); c.clip(); c.fillStyle = '#5d4a63'; c.fillRect(x - 20, y - 24, 40, 20); c.restore(); line(4.5, () => { c.moveTo(x - 17, y - 4); c.lineTo(x + 17, y - 4); }); }
    }
    if (temper === 'lady') for (const i of [0, 1]) line(4, () => { c.moveTo(x + out * (13 + i * 4), y - 13 + i * 8); c.lineTo(x + out * (22 + i * 3), y - 21 + i * 10); });
    if (temper === 'fierce') bold(6.5, () => { c.moveTo(x + out * 17, y - 29); c.lineTo(x - out * 13, y - 20); });
    if (temper === 'wise') bold(6, () => { c.moveTo(x + out * 17, y - 21); c.quadraticCurveTo(x, y - 34, x - out * 13, y - 25); });
  }

  const my = 72;
  if (mood === 'laugh' || (mood === 'happy' && (temper === 'goofy' || temper === 'fierce'))) {
    const big = mood === 'laugh' ? 21 : 18;
    c.beginPath(); c.moveTo(50 - big, my - 4); c.quadraticCurveTo(50, my - 1, 50 + big, my - 4); c.quadraticCurveTo(50 + big - 2, my + 21, 50, my + 21); c.quadraticCurveTo(50 - big + 2, my + 21, 50 - big, my - 4); c.closePath();
    c.fillStyle = '#7a1f35'; c.fill();
    c.save(); c.clip(); c.fillStyle = '#ff7f92'; c.beginPath(); c.ellipse(50, my + 20, 12, 8, 0, 0, 7); c.fill();
    c.fillStyle = '#fff'; if (temper === 'goofy') c.fillRect(43, my - 5, 14, 9); else c.fillRect(28, my - 6, 44, 8);
    c.restore(); c.lineWidth = 4.5; c.strokeStyle = INK; c.stroke();
  } else if (mood === 'sleep') { c.beginPath(); c.ellipse(50, my + 5, 6, 7, 0, 0, 7); c.fillStyle = '#7a1f35'; c.fill(); c.lineWidth = 4; c.stroke(); }
  else if (mood === 'bored') bold(5.5, () => { c.moveTo(39, my + 6); c.quadraticCurveTo(50, my - 1, 61, my + 6); });
  else if (mood === 'cool') bold(5.5, () => { c.moveTo(37, my + 2); c.quadraticCurveTo(54, my + 13, 64, my - 3); });
  else bold(5.5, () => { c.moveTo(36, my); c.quadraticCurveTo(50, my + 16, 64, my); });
  if (temper === 'wise') for (const s of [-1, 1]) { c.beginPath(); c.moveTo(50, my - 7); c.quadraticCurveTo(50 + s * 14, my - 13, 50 + s * 29, my + 3); c.quadraticCurveTo(50 + s * 12, my + 2, 50, my - 2); c.fillStyle = '#fffaf0'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke(); }
  return cv;
}

/** Biểu cảm của cây ở ô `seed` lúc này. Thỉnh thoảng chớp mắt hoặc cười to. */
export function moodOf({ time, seed, night, rain, sun, waited }: { time: number; seed: number; night: boolean; rain: boolean; sun: boolean; waited: number }): Mood {
  const t = (time / 1000 + seed * 1.37) % 7.3;
  if (rain) return t < 4.6 ? 'laugh' : 'happy';
  if (night) return t < 6 ? 'sleep' : 'bored';
  if (waited > 60 * 60_000 && t > 3.35 && t < 5) return 'bored'; // chờ hái quá một giờ thì thỉnh thoảng liếc xem chủ vườn đâu
  if (t > 6.9 || (t > 3.2 && t < 3.35)) return 'blink';
  if (sun) return 'cool';
  return t > 5 && t < 6.2 ? 'laugh' : 'happy';
}
