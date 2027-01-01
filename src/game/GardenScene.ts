import * as Phaser from 'phaser';
import { locale, tr } from '../i18n';
import { AWNINGS, BOOSTS, CHECKIN, GUESTS, EVENTS, GREEN, KNACKS, SLOTS_PER_TIER, SPOTS, TIERS, decorDef, helperDef, potDef } from '../core/config';
import { canGift, eventAt, findPot, guests, helperRoom, knackOn, phaseOf, plantProgress, plantStage, questDone, questsOf, weatherAt } from '../core/game';
import { prefs } from '../prefs';
import { FACES, drawFace, moodOf } from './faces';
import { bus, store, type Events } from '../store';
import { FRONT, PHASES, artSize, drawArt, drawCan, drawDrop, drawFront, drawItem, drawPot, drawShelf, drawSky, hasScene, helperArt, loadScene, ownLook, pixelRatio, plantArt, potSpot, skyMix } from './art';

export let dpr = pixelRatio();
const FONT = '"Nunito Variable", system-ui, sans-serif';
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const TOP = 130;    // chừa chỗ cho thanh trên
const HEAD = 100;   // tên tầng và cây trang trí, tính từ dưới mép kệ của tầng trên
const BOTTOM = 170; // chừa chỗ cho thanh dưới và nút nhanh
const TAP_SLOP = 8;
const HOLD = 280; // nhấn giữ chừng này mili giây thì nhấc chậu lên
/** Khoảng trên và dưới Tiệm Mây, chừa chỗ cho khách và các nút thu hoạch nhanh. */
const SHOP_GAP = 70;
/** Khách mây đứng chờ trước tiệm. */
const MESSES = ['leaves', 'weed', 'puddle', 'snail', 'leaf', 'web'];
const EVENT_FACES = { meteor: '🌠', rainbow: '🌈', butterfly: '🦋' };
const POT_ART = 270;       // bề rộng một chậu trong bộ hình đầu tiên, cây được vẽ theo cỡ này
const PLANT_SCALE = 1.7;   // cây trong hình gốc nhỏ hơn chậu
const BUSH_SCALE = 1.3;    // bụi hoa rộng hơn cây thường
/** Cây trang trí đứng cạnh tên tầng (theo nửa bề rộng vườn); dây leo mọc ở phía còn lại. */
const DECOR_SIDE: Record<string, number> = { orange: -1, apple: 1, sakura: -1 };
/** Màu riêng của từng vùng 10 tầng. */
const REGION_TINT = [0xffffff, 0xffe2cf, 0xd9d2ff, 0xffd9ee, 0xe2f6ff, 0xcfd4e6, 0xffcdbd, 0xcff5dc, 0xfff0bf, 0xf3e6ff];

/** Thời gian còn lại, viết ngắn cho vừa thanh tiến độ. */
function short(gameMs: number) {
  const sec = Math.ceil(gameMs / store.shown.clock.speed / 1000);
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  return `${Math.floor(sec / 3600)}g ${Math.floor((sec % 3600) / 60)}p`;
}

interface SlotView {
  x: number; y: number; w: number; h: number;
  box: Phaser.GameObjects.Container;
  pot: Phaser.GameObjects.Image;
  ghost: Phaser.GameObjects.Text;
  plant: Phaser.GameObjects.Image;
  face: Phaser.GameObjects.Image; crop: string;
  bar: Phaser.GameObjects.Graphics;
  time: Phaser.GameObjects.Text;
  drop: Phaser.GameObjects.Container;
  knack: Phaser.GameObjects.Text;
  back: Phaser.GameObjects.Container; front: Phaser.GameObjects.Container; // hiệu ứng của chậu +12 trở lên, sau và trước chậu
  plus: number; low: number; /* thanh giờ hạ xuống chừng này để không che vòng số */ soil: { x: number; y: number; w: number };
  key: string;
}
interface Yard { x: number; box: Phaser.GameObjects.Container; key: string }

export class GardenScene extends Phaser.Scene {
  private slots: SlotView[] = [];
  private clouds: { img: Phaser.GameObjects.Image; v: number }[] = [];
  private tierTop: number[] = [];
  private worldH = 0;
  private builtTiers = 0;
  private builtDecor = '';
  private sold = { n: -1, till: 0 };
  private seen = store.shown;
  private skies: Phaser.GameObjects.Image[] = [];
  private shop: { x: number; y: number; w: number; h: number; yard: number; half: number; items: Phaser.GameObjects.Container; key: string; look: string } | null = null;
  private bean: Yard | null = null;
  private beanH = 60;
  private chest: Yard | null = null;
  private yardY = 0;
  /** Chỗ đặt đồ trang trí của mọi tầng đang dựng, và các chỗ cần dọn hôm nay. */
  private spots: { x: number; y: number; box: Phaser.GameObjects.Container }[] = [];
  private messes: { spot: number; x: number; y: number; img: Phaser.GameObjects.Image }[] = [];
  private spotKey = '';
  private messKey = '';
  private decorating = false;
  private carryG: { from: number; box: Phaser.GameObjects.Container; moved: boolean } | null = null;
  private scenic: { name: string; img: Phaser.GameObjects.Image } | null = null;
  private air!: Phaser.GameObjects.Container;
  private nextFly = 0;
  private rain: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private sunny!: Phaser.GameObjects.Rectangle;
  private bow!: Phaser.GameObjects.Image;
  private slow = 0;
  private gift: Phaser.GameObjects.Container | null = null;
  private stars: Phaser.GameObjects.Container | null = null;
  private shelves: { img: Phaser.GameObjects.Image; y: number; h: number; tint: number }[] = [];
  private helpers: { tier: number; box: Phaser.GameObjects.Container; key: string; home: number; span: number; y: number }[] = [];
  private night = -1;
  private painted = 0;
  private cell = 0;
  private velocity = 0;
  private drag: { y: number; scroll: number; moved: boolean; lastY: number; lastT: number; at: number; slot: number } | null = null;
  /** Chậu đang được kéo: ô xuất phát, độ lệch so với ngón tay, ô sắp thả vào. */
  private carry: { ix: number; dx: number; dy: number; to: number; moved: boolean } | null = null;
  private swapping: number[] = [];
  private target!: Phaser.GameObjects.Graphics;
  private glide: Phaser.Tweens.Tween | null = null;
  private off: (() => void)[] = [];
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() { super('garden'); }

  /** Khung của một chậu hoặc giọt nước trên trang, dùng cho hướng dẫn. */
  rectOf(ix: number, what: 'pot' | 'drop') {
    const v = this.slots[ix], cam = this.cameras.main.scrollY;
    if (!v) return null;
    return what === 'drop' ? { x: v.x + v.drop.x - 24, y: v.y + v.drop.y - 24 - cam, w: 48, h: 48 } : { x: v.x - Math.min(v.w, 96) / 2, y: v.y - 100 - cam, w: Math.min(v.w, 96), h: 112 };
  }
  /** Giấu những thứ chỉ để bấm; trả về hàm hiện lại. */
  pose() {
    const parts = this.slots.flatMap((v) => [v.bar, v.time, v.drop, v.knack, v.ghost]).filter((x) => x.visible);
    parts.forEach((x) => x.setVisible(false));
    return () => parts.forEach((x) => x.active && x.setVisible(true));
  }
  focusOn(ix: number) {
    const r = this.rectOf(ix, 'pot');
    if (r && (r.y < 130 || r.y + r.h > this.viewH - 250)) this.goTo(Math.floor(ix / SLOTS_PER_TIER));
  }

  create() {
    live = this;
    this.build();
    this.goHome();
    this.scale.on('resize', () => this.rebuild());

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.glide?.stop();
      this.velocity = 0;
      const y = p.y / dpr;
      const w = this.world(p), h = this.hit(w.x, w.y);
      if (this.decorating && typeof h === 'object' && h && 'spot' in h && store.shown.extra.ground.placed[h.spot]) { this.carryG = { from: h.spot, box: this.spots[h.spot].box, moved: false }; return; }
      const slot = typeof h === 'number' && !store.visiting && !this.swapping.length && !this.onDrop(h, w.x, w.y) && !this.onGift(p.x / dpr, y) && store.shown.slots[h]?.pot != null ? h : -1;
      this.drag = { y, scroll: this.cameras.main.scrollY, moved: false, lastY: y, lastT: p.time, at: this.time.now, slot };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const y = p.y / dpr;
      if (this.carryG) {
        if (!this.carryG.moved && Math.hypot(p.x - p.downX, p.y - p.downY) < TAP_SLOP * dpr) return;
        this.carryG.moved = true;
        const w = this.world(p);
        this.carryG.box.setPosition(w.x, w.y + 20);
        return;
      }
      if (this.carry) { this.carry.moved ||= Math.hypot(p.x - p.downX, p.y - p.downY) > TAP_SLOP * dpr; return; }
      if (this.drag) {
        // chuột đã có nút lăn để cuộn, nên kéo từ chậu là nhấc chậu luôn, không cần chờ
        if (!p.wasTouch && this.drag.slot >= 0 && Math.hypot(p.x - p.downX, p.y - p.downY) > TAP_SLOP * dpr) return this.lift(this.drag.slot, p, true);
        if (Math.abs(y - this.drag.y) > TAP_SLOP) this.drag.moved = true;
        if (!this.drag.moved) return;
        this.scrollTo(this.drag.scroll + this.drag.y - y);
        const dt = Math.max(1, p.time - this.drag.lastT);
        this.velocity = (this.drag.lastY - y) / dt;
        this.drag.lastY = y; this.drag.lastT = p.time;
      } else {
        const { x, y: wy } = this.world(p);
        this.input.setDefaultCursor(this.hit(x, wy) === null && !this.onGift(p.x / dpr, p.y / dpr) ? 'default' : 'pointer');
      }
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.carryG) {
        const { from, box, moved } = this.carryG, w = this.world(p), home = this.spots[from], to = this.spots.findIndex((v) => Math.hypot(v.x - w.x, v.y - 24 - w.y) < 60);
        this.carryG = null;
        if (moved && to >= 0 && to !== from) { bus.emit('shift', { from, to }); return; }
        box.setPosition(home.x, home.y);
        if (!moved) bus.emit('spot', from);
        return;
      }
      if (this.carry && this.release()) return;
      const d = this.drag;
      this.drag = null;
      if (!d || d.moved) return;
      this.velocity = 0;
      const { x, y } = this.world(p);
      const h = this.hit(x, y);
      if (this.onGift(p.x / dpr, p.y / dpr)) bus.emit('gift', undefined);
      else if (h === 'tier') bus.emit('tier', undefined);
      else if (h === 'shop') bus.emit('shop', undefined);
      else if (typeof h === 'number' && !store.visiting && this.onDrop(h, x, y)) bus.emit('water', h);
      else if (typeof h === 'object' && h) {
        if ('helper' in h) bus.emit('helper', h.helper);
        else if ('spot' in h) bus.emit('spot', h.spot);
        else if ('mess' in h) this.sweep(h.mess);
        else bus.emit(h.yard, undefined);
      }
      else if (typeof h === 'number') bus.emit('slot', h);
    });
    this.input.on('pointerupoutside', () => { this.drag = null; this.putBack(); });
    const cancel = () => { this.drag = null; if (this.carryG) { this.carryG = null; this.rebuild(); } this.putBack(); }; // có cuộc gọi tới, chuyển ứng dụng: chậu về chỗ cũ
    this.input.on('gameout', () => { if (this.carry && !this.input.activePointer.isDown) cancel(); });
    addEventListener('blur', cancel);
    addEventListener('touchcancel', cancel);
    this.off.push(() => { removeEventListener('blur', cancel); removeEventListener('touchcancel', cancel); });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      this.glide?.stop();
      this.velocity = 0;
      this.scrollTo(this.cameras.main.scrollY + dy * 0.8);
    });

    this.off.push(
      bus.on('fx', (fx) => this.effect(fx)),
      bus.on('watering', (slots) => slots.forEach((ix, n) => this.time.delayedCall(n * 70, () => this.pour(ix)))),
      bus.on('moved', () => this.settle()),
      bus.on('decorate', (on) => { this.decorating = on; this.rebuild(); }),
      bus.on('scene', () => { this.night = -1; }),
      bus.on('boost', (b) => { this.focusOn(b.slots[0]); this.time.delayedCall(this.calm ? 0 : 420, () => this.useItem(b)); }), // chờ bảng đóng và cuộn tới nơi
      bus.on('shine', (ix) => this.shine(ix)),
      bus.on('toShop', () => this.glideTo(this.maxScroll)),
      bus.on('toTier', (t) => { if (store.shown.decor.join() !== this.builtDecor) this.rebuild(); this.goTo(t); }), // vẽ lại trước vì vẽ lại sẽ dừng cuộn
    );
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.off.forEach((f) => f()));
  }

  private get viewW() { return this.scale.width / dpr; }
  private get viewH() { return this.scale.height / dpr; }
  private get maxScroll() { return Math.max(0, this.worldH - this.viewH); }
  private world(p: Phaser.Input.Pointer) {
    return { x: p.x / dpr, y: p.y / dpr + this.cameras.main.scrollY };
  }
  private scrollTo(y: number) { this.cameras.main.scrollY = Phaser.Math.Clamp(y, 0, this.maxScroll); }

  /** Chỗ đứng khi mới vào: thấy trọn tầng 1, tiệm nằm ngay bên dưới. */
  private goHome() { this.scrollTo(Math.min(this.maxScroll, this.shop!.y + 50 - (this.viewH - BOTTOM))); }

  private goTo(tier: number) { this.glideTo(Phaser.Math.Clamp(this.tierTop[tier] - 100, 0, this.maxScroll)); }
  private glideTo(y: number) {
    this.velocity = 0;
    if (this.calm) return this.scrollTo(y);
    this.glide = this.tweens.add({ targets: this.cameras.main, scrollY: y, duration: 650, ease: 'Cubic.InOut' });
  }

  /** Chạm vào nút giọt nước, vùng chạm rộng hơn hình cho dễ bấm. */
  private onDrop(ix: number, x: number, y: number) {
    const v = this.slots[ix];
    return v.drop.visible && Math.hypot(x - v.x - v.drop.x, y - v.y - v.drop.y) < 25;
  }

  private onGift(x: number, y: number) {
    return !!this.gift?.visible && Math.hypot(x - this.gift.x, y - this.gift.y) < 36;
  }

  private hit(x: number, y: number): number | 'tier' | 'shop' | { helper: number } | { spot: number } | { mess: number } | { yard: 'bean' | 'chest' } | null {
    const m = this.shop, mine = !store.visiting;
    if (mine) {
      const spot = this.decorating ? this.spots.findIndex((v) => Math.abs(x - v.x) < 34 && y > v.y - 62 && y < v.y + 14) : -1;
      if (spot >= 0) return { spot };
      const mess = this.messes.find((v) => v.img.active && Math.hypot(x - v.x, y - v.y + 10) < 23);
      if (mess) return { mess: mess.spot };
      if (this.bean && Math.abs(x - this.bean.x) < 40 && y > this.yardY - this.beanH - 44 && y < this.yardY + 24) return { yard: 'bean' };
      if (this.chest && Math.abs(x - this.chest.x) < 38 && y > this.yardY - 66 && y < this.yardY + 24) return { yard: 'chest' };
    }
    if (m && Math.abs(x - m.x) < m.w / 2 && y > m.y && y < m.y + m.h + 10) return 'shop';
    const w = mine ? this.helpers.find((v) => v.box.visible && v.key && Math.abs(x - v.box.x) < 32 && y > v.y - 62 && y < v.y + 16) : undefined;
    if (w) return { helper: w.tier };
    const i = this.slots.findIndex((s) => Math.abs(x - s.x) < s.w / 2 && y > s.y - s.h && y < s.y + 24);
    if (i >= 0) return i;
    const open = store.shown.tiers;
    if (mine && open < TIERS.length && y > this.tierTop[open] && y < this.tierTop[open - 1]) return 'tier';
    return null;
  }

  // ---- Kéo chậu sang ô khác ----
  private lift(ix: number, p: Phaser.Input.Pointer, moved: boolean) {
    const v = this.slots[ix], { x, y } = this.world(p);
    this.carry = { ix, dx: v.x - x, dy: v.y - y - 14, to: ix, moved };
    this.drag = null;
    this.velocity = 0;
    this.children.bringToTop(this.target);
    this.children.bringToTop(v.box);
    v.box.setAlpha(0.94);
    if (!this.calm) this.tweens.add({ targets: v.box, scale: 1.12, duration: 120, ease: 'Back.Out' }); else v.box.setScale(1.12);
    document.body.classList.add('carrying'); // các nút không chặn đường kéo
    this.input.setDefaultCursor('grabbing');
    navigator.vibrate?.(12);
  }
  /** Mỗi khung hình: chậu bám ngón tay, tới gần mép thì vườn tự cuộn, ô sắp thả vào sáng lên. */
  private drift(delta: number) {
    const c = this.carry!, p = this.input.activePointer, sy = p.y / dpr, v = this.slots[c.ix];
    if (c.moved) {
      const pull = sy < 130 ? (sy - 130) / 130 : sy > this.viewH - 130 ? (sy - this.viewH + 130) / 130 : 0;
      if (pull) this.scrollTo(this.cameras.main.scrollY + Phaser.Math.Clamp(pull, -1, 1) * 0.9 * delta);
    }
    const { x, y } = this.world(p);
    v.box.setPosition(x + c.dx, y + c.dy);
    const h = this.slots.findIndex((s) => Math.abs(x - s.x) < s.w / 2 && y > s.y - s.h && y < s.y + 30);
    c.to = h < 0 ? c.ix : h;
    this.target.clear();
    this.slots.forEach((s, i) => { if (i !== c.ix) s.box.setAlpha(i === c.to ? 0.6 : 1); });
    const t = this.slots[c.to];
    this.target.fillStyle(0xffffff, 0.3).lineStyle(3, 0xffe27a, 1).fillRoundedRect(t.x - t.w / 2 + 3, t.y - t.w * 0.98, t.w - 6, t.w * 1.06, 16).strokeRoundedRect(t.x - t.w / 2 + 3, t.y - t.w * 0.98, t.w - 6, t.w * 1.06, 16);
  }
  private drop() {
    this.carry = null;
    this.target.clear();
    this.slots.forEach((s) => s.box.setAlpha(1));
    document.body.classList.remove('carrying');
    this.input.setDefaultCursor('default');
  }
  /** Buông tay. Trả về false nếu chỉ là một lần chạm hơi lâu. */
  private release() {
    this.drift(0); // vung tay nhanh thì chưa kịp qua khung hình nào, tính lại ô đích
    const c = this.carry!, a = this.slots[c.ix], b = this.slots[c.to];
    if (!c.moved) { this.putBack(); bus.emit('slot', c.ix); return true; }
    if (c.to === c.ix) { this.putBack(); return true; }
    this.drop();
    this.swapping = [c.ix, c.to];
    const fly = { scale: 1, duration: this.calm ? 1 : 150, ease: 'Quad.Out' };
    this.tweens.killTweensOf(a.box);
    this.tweens.add({ targets: a.box, x: b.x, y: b.y, ...fly });
    this.tweens.add({ targets: b.box, x: a.x, y: a.y, ...fly });
    bus.emit('move', { from: c.ix, to: c.to });
    return true;
  }
  private putBack() {
    if (!this.carry) return;
    const v = this.slots[this.carry.ix];
    this.drop();
    this.tweens.killTweensOf(v.box);
    this.tweens.add({ targets: v.box, x: v.x, y: v.y, scale: 1, duration: this.calm ? 1 : 180, ease: 'Quad.Out' });
  }
  /** Vườn đã đổi: hai ô về đúng chỗ, mỗi ô tự vẽ chậu mới của mình. */
  private settle() {
    for (const ix of this.swapping) {
      const v = this.slots[ix];
      if (!v) continue;
      this.tweens.killTweensOf(v.box);
      v.box.setPosition(v.x, v.y).setScale(1);
      v.key = '';
      if (!this.calm) this.tweens.add({ targets: v.box, scaleY: 0.93, scaleX: 1.05, duration: 80, yoyo: true });
    }
    this.swapping = [];
  }

  private rebuild() {
    const fromBottom = this.maxScroll - this.cameras.main.scrollY;
    this.build();
    this.scrollTo(this.maxScroll - fromBottom);
  }

  private text(x: number, y: number, s: string, size: number, color: string, family = FONT) {
    return this.add.text(x, y, s, {
      fontFamily: family, fontSize: `${size}px`, fontStyle: family === FONT ? '800' : '', color,
      padding: { x: 4, y: 6 },
    }).setResolution(dpr).setOrigin(0.5);
  }

  private build() {
    this.tweens.killAll();
    if (this.carry) { this.carry = null; document.body.classList.remove('carrying'); }
    this.swapping = [];
    this.children.removeAll(true);
    this.shop = this.gift = this.bean = this.chest = this.scenic = this.rain = null;
    this.carryG = null;
    this.spots = []; this.messes = []; this.messKey = '';
    this.spotKey = JSON.stringify(store.shown.extra.ground.placed);
    this.sold = { n: -1, till: 0 };
    this.slots = []; this.clouds = []; this.tierTop = []; this.skies = []; this.shelves = []; this.helpers = []; this.night = -1;
    this.canvasTexture('can', drawCan(52 * dpr));
    this.canvasTexture('drop', drawDrop(24 * dpr));
    const s = store.shown;
    this.seen = s;
    this.builtTiers = s.tiers;
    this.builtDecor = s.decor.join();
    const W = this.viewW, H = this.viewH;
    this.cameras.main.setOrigin(0, 0).setZoom(dpr);

    const blockW = Math.min(W - 12, 1060);
    const cols = blockW < 600 ? 4 : 8;
    const rows = SLOTS_PER_TIER / cols;
    const cell = this.cell = Math.min((blockW - (cols === 4 ? 40 : 140)) / cols, 115);
    const rowH = cell * 1.5;
    const shelfK = Math.max(blockW / artSize('shelf').w, 0.52);
    const shelfH = artSize('shelf').h * shelfK, hang = shelfH * 0.72 - 20; // phần kệ tầng trên thõng xuống
    const narrow = cols === 4, front = Math.min(W - 32, narrow ? 430 : 530, Math.max(400, ((H - 355) * FRONT.w) / FRONT.h)), shopH = (front * FRONT.h) / FRONT.w;
    this.yardY = 0;
    const shown = Math.min(TIERS.length, s.tiers + (store.visiting ? 0 : 2)); // chỉ dựng tầng đã mở và hai tầng kế
    this.worldH = Math.max(H, 0);
    // Màn hẹp không đủ chỗ cạnh tên tầng, nên tầng nào có đồ trang trí thì thêm một dải mây bên dưới tên.
    const placed = s.extra.ground.placed, band = (t: number) => (narrow && t < s.tiers && (this.decorating || [0, 1, 2].some((i) => placed[t * SPOTS + i])) ? 74 : 0);
    const tierH = (t: number) => HEAD + band(t) + hang + rows * (rowH + 30), yard = narrow ? 120 : 0;
    const under = BOTTOM + 34 + yard + shopH + SHOP_GAP;
    this.worldH = Math.max(H, TOP + under + Array.from({ length: shown }, (_, t) => tierH(t)).reduce((a, h) => a + h, 0));
    for (let t = 0, y = this.worldH - under; t < shown; t++) { y -= tierH(t); this.tierTop[t] = y; }

    // Bầu trời đứng yên sau vườn, bốn buổi chồng lên nhau và mờ dần sang nhau.
    PHASES.forEach((_, i) => {
      this.skies.push(this.add.image(0, 0, 'drop').setName(`bg-${i}`).setOrigin(0).setScrollFactor(0).setVisible(false));
    });
    for (const k of this.textures.getTextureKeys()) if (k.startsWith('bg-')) this.textures.remove(k);
    const rnd = new Phaser.Math.RandomDataGenerator(['vuon']);
    this.stars = this.add.container(0, 0).setScrollFactor(0);
    for (let i = 0; i < 34; i++) {
      const star = this.add.circle(rnd.between(0, W), rnd.between(0, H * 0.62), rnd.realInRange(0.8, 2), 0xfff3cf, rnd.realInRange(0.4, 0.95)).setScrollFactor(0);
      this.stars.add(star);
      if (!this.calm && i % 3 === 0) this.tweens.add({ targets: star, alpha: 0.15, duration: rnd.between(1200, 2600), yoyo: true, repeat: -1 });
    }
    this.bow = this.add.image(W * 0.5, H * 0.34, this.rainbow(Math.min(W * 1.1, 720))).setScrollFactor(0).setScale(1 / dpr).setAlpha(0);
    this.air = this.add.container(0, 0).setScrollFactor(0);
    // Ba lớp mây trôi khác tốc độ, cuộn chậm hơn vườn. Máy yếu thì chỉ còn một lớp.
    for (let i = 0; i < (prefs.lite ? 4 : 12); i++) {
      const depth = [0.2, 0.42, 0.68][i % 3] + rnd.realInRange(-0.05, 0.05), range = (this.worldH - H) * depth + H;
      const img = this.art(rnd.between(0, W), (range * (i + 0.5)) / (prefs.lite ? 4 : 12), `cloud-${i % 5}`, 80 + depth * 150).setAlpha(0.35 + depth * 0.4).setScrollFactor(0, depth);
      this.clouds.push({ img, v: rnd.realInRange(1, 3) + depth * depth * 26 });
    }

    const shelfTop = (t: number, row: number) => this.tierTop[t] + hang + HEAD + band(t) - 10 + (row + 1) * rowH + row * 30;
    // Dây leo đi từ kệ trên cùng của tầng dưới lên kệ của tầng trên, đổi bên theo từng tầng.
    for (let t = 0; t < shown - 1; t++) {
      const side = t % 2 ? -1 : 1;
      this.addVine(W / 2 + side * (blockW / 2 - (cols === 4 ? 26 : 64)), shelfTop(t, 0) + 12, shelfTop(t + 1, rows - 1) + shelfH * 0.45, cols === 4 ? 50 : 72, side, t + 1 < s.tiers ? 1 : 0.5);
    }

    this.canvasTexture('shelf', drawShelf(blockW, shelfK, dpr));
    for (let t = 0; t < shown; t++) {
      const open = t < s.tiers, tier = TIERS[t], top = this.tierTop[t] + hang;
      for (const id of s.decor) if (decorDef(id).tier === t + 1) this.addDecor(id, W / 2 + DECOR_SIDE[id] * (blockW / 2) * (narrow ? 0.6 : 0.4), blockW / 2, top);
      const label = this.text(W / 2, top + 40, `Tầng ${t + 1}\n${tier.name}`, 17, '#ffffff').setStroke('#4a3b5c', 5).setAlign('center');
      if (!open) label.setAlpha(0.85);
      else { // người làm đi lại giữa tên tầng và cây trang trí của bên kia
        const side = t === 1 ? -1 : 1, from = 84, to = (blockW / 2) * (narrow ? 1 : 0.72) - (narrow ? 34 : 20);
        this.helpers.push({ tier: t, box: this.add.container(W / 2 + side * (from + to) / 2, top + 88), key: '', home: W / 2 + side * (from + to) / 2, span: Math.max(0, (to - from) / 2 - 4), y: top + 88 });
      }
      if (open) {
        const side = t === 1 ? 1 : -1;
        for (let i = 0; i < SPOTS; i++) this.addSpot(t * SPOTS + i, W / 2 + (blockW / 2) * (narrow ? (i - 1) * 0.66 : [side * 0.66, side * 0.88, -side * 0.88][i]), top + (narrow ? 88 + band(t) : 88));
      }
      for (let r = 0; r < rows; r++) {
        const y = shelfTop(t, r);
        const img = this.add.image(W / 2, y - 25 * shelfK, 'shelf').setOrigin(0.5, 0).setDisplaySize(blockW, shelfH).setAlpha(open ? 1 : 0.5);
        this.shelves.push({ img, y, h: shelfH, tint: REGION_TINT[Math.floor(t / 10)] });
        if (!open) continue;
        for (let c = 0; c < cols; c++) this.addSlot(W / 2 + (c - (cols - 1) / 2) * cell, y, cell);
      }
      if (!open) {
        const cy = top + HEAD + rowH * 0.36;
        const next = t === s.tiers;
        this.art(W / 2, cy - 16, 'cloud-1', 150).setAlpha(next ? 1 : 0.6);
        this.text(W / 2, cy - 14, next ? '🔒' : '…', 32, '#6d6080', EMOJI);
        if (next) {
          this.text(W / 2, cy + 38, `Cấp ${tier.level} · ${tier.gold.toLocaleString(locale)} Gold`, 17, '#ffffff').setStroke('#4a3b5c', 5);
          this.text(W / 2, cy + 62, 'Chạm để mở tầng', 14, '#ffffff').setStroke('#4a3b5c', 4);
        }
      }
    }
    if (!store.visiting) for (let i = 0; i < GREEN.litter; i++) { // chỗ bẩn nằm trên mép kệ, giữa hai chậu
      const h = (s.daily.day * 31 + i * 17) % 97, t = i % s.tiers, r = h % rows, c = 1 + (h % (cols - 1));
      this.messes.push({ spot: i, x: W / 2 + (c - cols / 2) * cell, y: shelfTop(t, r) + 14, img: this.art(W / 2 + (c - cols / 2) * cell, shelfTop(t, r) + 16, `mess-${MESSES[(h + i) % MESSES.length]}`, 34).setOrigin(0.5, 1) });
    }
    this.target = this.add.graphics();
    this.addShop(W / 2, this.worldH - under + 34, front, shopH, blockW, narrow, shelfK, shelfH);
    this.addGift(W);
    this.sunny = this.add.rectangle(0, 0, W, H, 0xffd36b, 1).setOrigin(0).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.nextFly = 0;
    this.paintSky();
  }

  // ---- Tầng 0: Tiệm Mây ----
  private addShop(x: number, y: number, w: number, h: number, blockW: number, narrow: boolean, shelfK: number, shelfH: number) {
    if (narrow) for (const [dx, k] of [[-0.3, 1], [0.3, 1], [0, 1.2]]) this.art(x + dx * w, y + h + 2, 'cloud-1', w * 0.42 * k).setAlpha(0.95);
    // Sân tiệm là một kệ rộng bằng kệ vườn, có cây đậu và rương ở hai đầu.
    this.yardY = y + h + (narrow ? 120 : 0);
    const img = this.add.image(x, this.yardY - 25 * shelfK, 'shelf').setOrigin(0.5, 0).setDisplaySize(blockW, shelfH);
    this.shelves.push({ img, y: this.yardY, h: shelfH, tint: 0xffffff });
    this.add.image(x, y, 'drop').setName('shop').setOrigin(0.5, 0);
    const half = narrow ? blockW / 2 - 44 : Math.min(blockW / 2 - 60, w / 2 + 170);
    this.shop = { x, y, w, h, yard: this.yardY, half, items: this.add.container(0, 0), key: '', look: '' };
    this.bean = { x: x - half, box: this.add.container(x - half, this.yardY + 4), key: '' };
    if (!store.visiting) this.chest = { x: x + half, box: this.add.container(x + half, this.yardY + 4), key: '' };
    this.paintShop();
  }
  /** Cây đậu mỗi ngày lớn một nấc, rương ngày sáng lên khi xong ba nhiệm vụ. */
  private paintYard() {
    const s = store.shown, { checkin, today } = s.extra, due = !store.visiting && checkin.day !== s.daily.day;
    const step = (checkin.n + (due || !checkin.n ? 0 : CHECKIN.length - 1)) % CHECKIN.length;
    const bean = this.bean!, bk = `${step}|${due}`;
    if (bean.key !== bk) {
      bean.key = bk;
      this.wipe(bean.box);
      this.beanH = 58 + step * (innerWidth < 640 ? 13 : 20);
      const name = `bean-${step}`, size = artSize(name), img = this.art(0, 0, name, (size.w * this.beanH) / size.h).setOrigin(0.5, 1);
      bean.box.add([this.add.ellipse(0, 0, 60, 11, 0x1f4d1c, 0.28), img]);
      if (!this.calm) this.tweens.add({ targets: img, angle: { from: -1.4, to: 1.4 }, duration: 2300, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
      if (!store.visiting) this.beanTag(bean.box, -this.beanH - 20, due);
    }
    if (!this.chest) return;
    const quests = questsOf(s.daily.day), ready = !today.chest && quests.every((q) => s.daily.claimed.includes(q.id) || questDone(s, q) >= q.goal), ck = `${today.chest}|${ready}`;
    if (this.chest.key === ck) return;
    this.chest.key = ck;
    this.wipe(this.chest.box);
    const box = this.art(0, 0, 'item-chest', 60).setOrigin(0.5, 1).setAlpha(today.chest ? 0.55 : 1);
    this.chest.box.add([this.add.ellipse(0, 0, 58, 11, 0x1f4d1c, 0.28), box]);
    if (ready) this.nudge(this.chest.box, 0, -box.displayHeight - 14, '!');
  }
  private wipe(box: Phaser.GameObjects.Container) { this.tweens.killTweensOf(box.list); box.removeAll(true); }
  /** Nhãn trên cây đậu: chưa điểm danh thì nhún mời chạm. */
  private beanTag(box: Phaser.GameObjects.Container, y: number, due: boolean) {
    const t = this.text(0, y, due ? 'Điểm danh' : 'Cây đậu', 14, due ? '#fff' : '#3f5a2c'), w = t.width + 14;
    const pill = this.add.graphics({ y }).fillStyle(due ? 0x2f8a55 : 0xfffaf4, due ? 1 : 0.9).fillRoundedRect(-w / 2, -14, w, 28, 14).lineStyle(2, 0xffffff).strokeRoundedRect(-w / 2, -14, w, 28, 14);
    box.add([pill, t]);
    if (due && !this.calm) this.tweens.add({ targets: [pill, t], y: y - 5, duration: 620, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
  }
  /** Dấu nhắc nhún nhẹ trên một vật có thể chạm. */
  private nudge(box: Phaser.GameObjects.Container, x: number, y: number, face: string) {
    const dot = this.add.circle(x, y, 14, 0xffffff).setStrokeStyle(2.5, 0xf2b632), t = this.text(x, y, face, 15, '#b06a00', face === '!' ? FONT : EMOJI);
    box.add([dot, t]);
    if (!this.calm) this.tweens.add({ targets: [dot, t], y: y - 5, duration: 620, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
  }

  // ---- Đồ trang trí, dọn dẹp ----
  private addSpot(ix: number, x: number, y: number) {
    const id = store.shown.extra.ground.placed[ix], box = this.add.container(x, y);
    this.spots[ix] = { x, y, box };
    if (id) {
      const { w, h } = artSize(`ground-${id}`), k = Math.min(74 / w, 74 / h);
      box.add([this.art(0, 4, 'cloud-1', 92), this.art(0, 4, `ground-${id}`, w * k).setOrigin(0.5, 1)]);
    } else if (this.decorating) box.add([this.art(0, 4, 'cloud-1', 76).setAlpha(0.8), this.text(0, -8, '+', 28, '#6d6080')]);
    if (this.decorating && !this.calm) this.tweens.add({ targets: box, scale: 1.05, duration: 700, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
  }
  private paintMess() {
    const s = store.shown, key = s.extra.today.tidy.join();
    if (key === this.messKey) return;
    this.messKey = key;
    for (const m of this.messes) if (s.extra.today.tidy.includes(m.spot) && m.img.active) m.img.destroy();
  }
  /** Chổi quét qua, bụi bay lên. Server ghi nhận sau. */
  private sweep(spot: number) {
    const m = this.messes.find((v) => v.spot === spot)!;
    bus.emit('tidy', spot);
    if (this.calm) { m.img.destroy(); return; }
    const broom = this.art(m.x + 26, m.y - 12, 'mess-broom', 42).setAngle(18);
    this.tweens.add({ targets: broom, x: m.x - 18, angle: -16, duration: 170, yoyo: true, repeat: 1, onComplete: () => broom.destroy() });
    this.tweens.add({ targets: m.img, x: m.x - 34, alpha: 0, angle: -40, delay: 160, duration: 320, onComplete: () => m.img.destroy() });
  }

  /** Vẽ lại phần nào của tiệm vừa đổi: mặt tiền, hàng trưng bày, khách đứng chờ. */
  private paintShop() {
    const m = this.shop!, s = store.shown, x = s.extra.shop, g = guests(s, store.now()), k = m.w / FRONT.w, side = (v: number) => m.x + (v - FRONT.w / 2) * k;
    const n = x.served + g.waiting; // tổng khách từ trước tới giờ, tăng lên là vừa có người mua
    if (this.sold.n >= 0 && n > this.sold.n && !store.visiting) this.customer(g.till - this.sold.till);
    this.sold = { n, till: g.till };
    const look = `${x.awning}|${x.sign}|${s.extra.wear.front}|${Math.round(m.w)}`;
    if (look !== m.look) {
      m.look = look;
      const front = this.children.getByName('shop') as Phaser.GameObjects.Image;
      front.setTexture('drop');
      this.canvasTexture('shopfront', drawFront(s.extra.wear.front, m.w, (AWNINGS.find((a) => a.id === x.awning) ?? AWNINGS[0]).colors, tr(x.sign), dpr));
      front.setTexture('shopfront').setScale(1 / dpr);
    }
    const pots = x.stands.map((id) => findPot(s, id));
    const key = JSON.stringify([pots.map((p) => p && [p.def, p.plus, ownLook(p.def, p.plus)]), x.shelves, g.goods, g.till]);
    if (key === m.key) return;
    m.key = key;
    this.wipe(m.items);
    const put = <T extends Phaser.GameObjects.GameObject>(o: T) => { m.items.add(o); return o; };
    // Kệ và quầy chia đều cùng một bề ngang, nên hai hàng thẳng cột với nhau.
    const column = (i: number, all: number) => side(FRONT.left + ((i + 0.5) / all) * (FRONT.right - FRONT.left)), shelfY = m.y + FRONT.shelf * k, deskY = m.y + FRONT.desk * k;
    x.shelves.forEach((item, i) => {
      const cx = column(i, x.shelves.length), size = 42 * k;
      if (!item) return void put(this.add.ellipse(cx, shelfY - 2, 26 * k, 5, 0x4a2c18, 0.35));
      const px = Math.round(size * dpr), name = `item:${item}@${px}`;
      if (!this.textures.exists(name)) this.textures.addCanvas(name, drawItem(item, px));
      const img = put(this.add.image(cx, shelfY + 1, name).setOrigin(0.5, 1).setScale(1 / dpr));
      if (img.displayHeight > 46 * k) img.setScale((46 * k) / img.displayHeight / dpr);
      if (item.includes('.') && !this.calm) this.tweens.add({ targets: img, y: img.y - 4, duration: 1100, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
    });
    const gap = ((FRONT.right - FRONT.left) * k) / pots.length, size = Math.min(46 * k, gap * 0.78);
    pots.forEach((p, i) => {
      const cx = column(i, pots.length);
      put(this.add.ellipse(cx, deskY - 1, size * 0.95, 9 * k, 0x4a2c18, 0.35));
      if (p) {
        const px = Math.round(size * dpr), t = `show:${p.def}+${p.plus}@${px}${ownLook(p.def, p.plus) ? '' : '~'}`, at = potSpot(p.def, p.plus, px);
        if (!this.textures.exists(t)) this.textures.addCanvas(t, drawPot(p.def, p.plus, px));
        put(this.add.image(cx, deskY, t).setOrigin(at.ox, at.oy).setScale(1 / dpr));
      } else {
        put(this.add.ellipse(cx, deskY - 4, size * 0.8, 8 * k, 0xffe9c4));
        if (!store.visiting) put(this.text(cx, deskY - 12 * k, '+', 22 * k, '#7a4a22'));
      }
    });
    // Hàng đang bán xếp đều lên hai kệ, thẻ số lượng gắn ở mép kệ; khách đứng trước quầy khi còn hàng.
    const cols = Math.max(4, Math.min(7, Math.ceil(g.goods.length / 2))), wide = Math.min(42, ((FRONT.right - FRONT.left) / cols) * 0.98) * k;
    const room = cols * 2, rest = g.goods.length > room ? g.goods.length - room + 1 : 0; // nhiều loại quá thì ô cuối ghi số loại còn lại
    if (rest) put(this.text(column(cols - 1, cols), m.y + (FRONT.racks[1] - 16) * k, `+${rest}`, 16 * k, '#ffffff').setStroke('#5a3a24', 5));
    g.goods.slice(0, rest ? room - 1 : room).forEach((good, i) => {
      const cx = column(i % cols, cols), y = m.y + FRONT.racks[Math.floor(i / cols)] * k, px = Math.round(wide * dpr), name = `item:${good.item}@${px}`;
      if (!this.textures.exists(name)) this.textures.addCanvas(name, drawItem(good.item, px));
      put(this.add.ellipse(cx, y - 1, wide, 5 * k, 0x4a2c18, 0.3));
      const pile = good.n > 2 ? [[-0.24, 3], [0.24, 3], [0, 0]] : good.n > 1 ? [[-0.2, 1], [0.2, 0]] : [[0, 0]];
      for (const [dx, dy] of pile) {
        const img = put(this.add.image(cx + dx * wide, y + 1 - dy * k, name).setOrigin(0.5, 1).setScale((pile.length > 1 ? 0.8 : 1) / dpr));
        if (img.displayHeight > 38 * k) img.setScale(((38 * k) / img.displayHeight) * img.scaleX);
      }
      const tag = put(this.text(cx, y + 5 * k, `×${good.n > 999 ? '999+' : good.n}`, Math.max(10, 11 * k), '#5a3a24')), w = tag.width + 4, h = Math.max(13, 13 * k);
      m.items.addAt(this.add.graphics().fillStyle(0xfff3d6).lineStyle(1.5, 0x5a3a24).fillRoundedRect(cx - w / 2, y + 5 * k - h / 2, w, h, 4).strokeRoundedRect(cx - w / 2, y + 5 * k - h / 2, w, h, 4), m.items.getIndex(tag));
    });
    if (g.goods.length) for (const at of [-1, 1]) {
      const face = put(this.art(m.x + at * m.w * (m.yard - m.y - m.h > 40 ? 0.15 : 0.3), m.yard + 10, `guest-${(n + (at + 1) / 2) % GUESTS.length}`, 50).setOrigin(0.5, 1));
      if (!this.calm) this.tweens.add({ targets: face, y: face.y - 5, duration: 520 + at * 70, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
    }
    const note = store.visiting ? '' : g.till ? `Khách trả ${g.till.toLocaleString(locale)} Gold, chạm để thu` : g.goods.length ? 'Đang chờ khách' : 'Chạm vào tiệm để bày hàng';
    if (note) put(this.text(m.x, m.yard + 38, note, 14, '#ffffff').setStroke('#4a3b5c', 5));
  }
  /** Một khách đi vào, trả tiền rồi đi ra phía bên kia. */
  private customer(paid: number) {
    const m = this.shop!, cam = this.cameras.main.scrollY;
    if (this.calm || paid <= 0 || m.yard > cam + this.viewH || m.yard < cam) return;
    const y = m.yard + 12, from = Math.random() < 0.5 ? -1 : 1, stop = m.x + Phaser.Math.Between(-60, 60);
    const face = this.art(m.x + from * (m.half + 30), y, `guest-${Phaser.Math.Between(0, GUESTS.length - 1)}`, 50).setOrigin(0.5, 1).setAlpha(0);
    this.tweens.add({ targets: face, y: y - 7, duration: 170, yoyo: true, repeat: 14, ease: 'Sine.Out' });
    this.tweens.chain({
      targets: face,
      tweens: [{ x: stop, alpha: 1, duration: 1300 }, {
        x: m.x - from * (m.half + 30), alpha: 0, delay: 600, duration: 1700, ease: 'Quad.In',
        onStart: () => {
          const t = this.text(stop, y - 70, `+${paid.toLocaleString(locale)}`, 19, '#ffe27a').setStroke('#4a3b5c', 5);
          this.tweens.add({ targets: t, y: t.y - 44, alpha: 0, duration: 1100, ease: 'Cubic.Out', onComplete: () => t.destroy() });
        },
      }],
      onComplete: () => { this.tweens.killTweensOf(face); face.destroy(); },
    });
  }

  /** Người đang làm ở mỗi tầng đứng trên đám mây nhỏ; tầng chưa có ai mà còn chỗ thì cắm bảng thuê. */
  private paintHelpers(time: number) {
    const s = store.shown, night = phaseOf(store.now()) === 3, { jobs } = s.extra.helpers, free = !store.visiting && jobs.filter((j) => !j.done).length < helperRoom(s);
    const y0 = this.cameras.main.scrollY - 60, y1 = y0 + this.viewH + 140;
    for (const v of this.helpers) {
      const near = v.y > y0 && v.y < y1;
      v.box.setVisible(near);
      if (!near) continue;
      const job = jobs.find((j) => j.tier === v.tier), suit = job && s.extra.wear[job.who], key = job ? `${job.who}|${job.done}|${suit}|${job.done && night}` : free ? 'sign' : '';
      if (key !== v.key) {
        v.key = key;
        v.box.removeAll(true);
        if (job) {
          const def = helperDef(job.who), art = helperArt(job.who, job.done ? (night ? 'sleep' : 'wave') : def.water && !def.pick ? 'water' : 'pick', suit);
          const { w, h } = artSize(art);
          v.box.add([this.art(0, 6, 'cloud-1', 84), this.art(0, 6, art, (w * 66) / Math.max(h, 230)).setOrigin(0.5, 1)]);
          if (job.done && !store.visiting) v.box.add([this.add.circle(26, -54, 13, 0x2f8455).setStrokeStyle(2.5, 0xffffff), this.text(26, -54, '✓', 15, '#ffffff')]);
        } else if (key) {
          v.box.add([this.art(0, 6, 'cloud-1', 66).setAlpha(0.9), this.add.rectangle(0, -4, 5, 22, 0x8a5a30), this.add.graphics().fillStyle(0xffe9c4).lineStyle(2.5, 0x8a5a30).fillRoundedRect(-27, -40, 54, 30, 7).strokeRoundedRect(-27, -40, 54, 30, 7), this.text(0, -25, 'Thuê', 14, '#6b4320')]);
        }
      }
      if (!job) { v.box.x = v.home; continue; }
      const wave = this.calm || job.done ? 0 : time / 4200 + v.tier * 1.7; // xong ca thì đứng chờ
      v.box.x = v.home + Math.sin(wave) * v.span;
      const body = v.box.list[1] as Phaser.GameObjects.Image;
      if (wave) body.setFlipX(Math.cos(wave) < 0).setY(6 - Math.abs(Math.sin(time / 190)) * 5);
    }
  }

  /** Quà sự kiện bay qua trời, đứng yên theo màn hình. */
  private addGift(W: number) {
    this.gift = this.add.container(Math.min(W * 0.8, W - 98), 170, [
      this.add.circle(0, 0, 27, 0xffffff, 0.92).setStrokeStyle(3, 0xf2b632), this.text(0, 1, '', 30, '#fff', EMOJI),
    ]).setScrollFactor(0).setVisible(false);
  }
  private paintGift(time: number) {
    const g = this.gift!, now = store.now(), on = !store.visiting && canGift(store.shown, now);
    g.setVisible(on);
    if (!on) return;
    const face = g.list[1] as Phaser.GameObjects.Text, icon = EVENT_FACES[eventAt(now).kind as (typeof EVENTS.kinds)[number]];
    if (face.text !== icon) face.setText(icon);
    // Màn hình hẹp thì bay ngắn lại, không chui xuống dưới hai cột nút.
    const W = this.viewW, span = Math.min(W * 0.36, W / 2 - 98);
    if (!this.calm) g.setPosition(W / 2 + span * Math.sin(time / 5200), 176 + 14 * Math.sin(time / 900));
  }

  /** Độ đậm của từng buổi theo giờ chung; mây và kệ ngả màu theo. Nền mua thêm chỉ có một hình nên cũng ngả màu theo buổi. */
  private paintSky() {
    const w = skyMix(store.now()), style = store.shown.extra.wear.scene, scene = style ? `bg-${style}` : '';
    const key = Math.round(w[0] * 60) + Math.round(w[1] * 60) * 100 + Math.round(w[2] * 60) * 1e4 + Math.round(w[3] * 60) * 1e6;
    if (key === this.night && (this.scenic?.name ?? '') === scene) return;
    const ready = (name: string) => {
      if (!hasScene(name)) { void loadScene(name).then(() => { this.night = -1; }).catch(() => {}); return false; }
      if (!this.textures.exists(name)) this.textures.addCanvas(name, drawSky(name, this.viewW, this.viewH));
      return true;
    };
    if (scene ? !ready(scene) : PHASES.some((_, i) => w[i] > 0 && !ready(`bg-${i}`)) && this.night !== -1) return;
    this.night = key;
    if ((this.scenic?.name ?? '') !== scene) {
      this.scenic?.img.destroy();
      this.scenic = scene ? { name: scene, img: this.add.image(0, 0, scene).setOrigin(0).setScrollFactor(0) } : null;
      if (this.scenic) this.children.sendToBack(this.scenic.img); // moveAbove bỏ qua hình đang nằm trên sẵn, còn các trời khác lúc này đều ẩn
    }
    let under = true;
    this.skies.forEach((img, i) => {
      const on = !scene && w[i] > 0 && this.textures.exists(`bg-${i}`);
      img.setVisible(on);
      if (on) { img.setTexture(`bg-${i}`).setAlpha(under ? 1 : w[i]); under = false; }
    });
    if (w[3] > 0 && w[0] > 0) this.skies[0].setAlpha(1), this.skies[3].setAlpha(w[3]); // đêm sang bình minh: đêm nằm trên và mờ đi
    this.stars!.setAlpha(w[3]);
    const mix = (tint: number, of: 'tint' | 'veil' = 'tint') => {
      let out = 0;
      for (const shift of [16, 8, 0]) {
        const v = PHASES.reduce((a, p, i) => a + w[i] * ((p[of] >> shift) & 255), 0);
        out |= Math.round((v * ((tint >> shift) & 255)) / 255) << shift;
      }
      return out;
    };
    this.scenic?.img.setTint(mix(0xffffff, 'veil'));
    this.clouds.forEach((c) => c.img.setTint(mix(0xffffff)));
    this.shelves.forEach((v) => v.img.setTint(mix(v.tint)));
  }

  // ---- Thời tiết và vật bay ----
  private rainbow(w: number) {
    const key = `bow@${Math.round(w * dpr)}`;
    if (!this.textures.exists(key)) {
      const cv = document.createElement('canvas'), W = cv.width = Math.round(w * dpr), H = cv.height = Math.round(w * 0.52 * dpr), c = cv.getContext('2d')!;
      const cols = ['#ff8fa3', '#ffb36b', '#ffe27a', '#8ce99a', '#74c7ff', '#c79bff'], step = W * 0.016;
      cols.forEach((col, i) => { c.beginPath(); c.arc(W / 2, H, W * 0.47 - i * step, Math.PI, 0); c.strokeStyle = col; c.lineWidth = step * 1.15; c.stroke(); });
      c.globalCompositeOperation = 'destination-in';
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      this.textures.addCanvas(key, cv);
    }
    return key;
  }
  private paintWeather(delta: number) {
    const kind = weatherAt(store.now())?.kind, ease = (o: { alpha: number }, to: number) => { o.alpha += (to - o.alpha) * Math.min(1, delta / 900); };
    ease(this.sunny, kind === 'sun' ? 0.13 : 0);
    ease(this.bow, kind === 'after' ? 0.75 : 0);
    if (kind !== 'rain') { this.rain?.stop(); return; }
    if (this.calm) return;
    if (!this.rain) {
      if (!this.textures.exists('streak')) { const g = this.add.graphics().fillStyle(0xffffff).fillRoundedRect(0, 0, 3, 26, 1.5); g.generateTexture('streak', 3, 26); g.destroy(); }
      this.rain = this.add.particles(0, 0, 'streak', {
        x: { min: -40, max: this.viewW + 80 }, y: -30, lifespan: 1100, speedY: { min: 850, max: 1100 }, speedX: -110, angle: 0, rotate: 6,
        scale: { min: 0.35, max: 0.7 }, alpha: { min: 0.3, max: 0.6 }, tint: 0xd6ecff, frequency: prefs.lite ? 40 : Math.max(8, 9000 / this.viewW), quantity: 1,
      }).setScrollFactor(0);
    }
    if (!this.rain.emitting) this.rain.start();
  }
  /** Thỉnh thoảng có một vật nhỏ bay ngang trời, tùy buổi. */
  private fly(time: number) {
    if (this.calm || prefs.lite || time < this.nextFly) return;
    const first = !this.nextFly;
    this.nextFly = time + Phaser.Math.Between(9000, 19000);
    if (first) return;
    const night = phaseOf(store.now()) === 3, name = Phaser.Utils.Array.GetRandom(night ? ['fly-lantern', 'fly-lantern', 'fly-boat', 'firefly'] : ['fly-lac', 'fly-lac', 'fly-kite', 'fly-boat', 'fly-dragonfly', 'fly-butterfly']);
    const dir = Math.random() < 0.5 ? 1 : -1, W = this.viewW, x0 = dir > 0 ? -90 : W + 90, x1 = W - x0;
    const flock = name === 'fly-lac' ? 3 : name === 'fly-lantern' ? 4 : name === 'firefly' ? 9 : 1, y = Phaser.Math.Between(110, Math.round(this.viewH * 0.5));
    for (let i = 0; i < flock; i++) {
      const put = <T extends Phaser.GameObjects.Image | Phaser.GameObjects.Arc>(o: T) => { this.air.add(o); return o; };
      if (name === 'firefly') {
        const f = put(this.add.circle(Phaser.Math.Between(10, W - 10), Phaser.Math.Between(140, this.viewH - 160), 2.6, 0xf4ff9a).setAlpha(0));
        this.tweens.add({ targets: f, alpha: 0.95, x: f.x + Phaser.Math.Between(-60, 60), y: f.y - 40, delay: i * 420, duration: 1700, yoyo: true, repeat: 1, ease: 'Sine.InOut', onComplete: () => f.destroy() });
      } else if (name === 'fly-lantern') {
        const f = put(this.art(Phaser.Math.Between(30, W - 30), this.viewH * 0.75, name, 34 + i * 6).setAlpha(0));
        this.tweens.add({ targets: f, y: -60, x: f.x + Phaser.Math.Between(-50, 50), alpha: { from: 0.95, to: 0.8 }, delay: i * 1500, duration: 19000, onComplete: () => f.destroy() });
      } else {
        const lac = name === 'fly-lac', wide = lac ? 58 : name === 'fly-boat' ? 100 : name === 'fly-kite' ? 72 : 34;
        // hình chim và chuồn chuồn quay mặt sang trái, nên bay sang phải thì lật lại
        const f = put(this.art(x0 - dir * i * 74, y + (i % 2) * 34, lac ? 'fly-lac-0' : name, wide).setFlipX(dir > 0 && name !== 'fly-kite'));
        this.tweens.add({ targets: f, x: x1, duration: name === 'fly-boat' ? 34000 : lac ? 13000 : 17000, delay: i * 260, onComplete: () => { this.tweens.killTweensOf(f); f.destroy(); }, onUpdate: lac ? () => f.setTexture(this.tex(`fly-lac-${Math.floor(this.time.now / 210 + i) % 2}`, wide)) : undefined });
        this.tweens.add({ targets: f, y: f.y - 26, duration: 1900, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
      }
    }
  }
  /** Lên +15: cả tầng sáng lên một nhịp. */
  private shine(ix: number) {
    const a = this.slots[ix - (ix % SLOTS_PER_TIER)], b = this.slots[ix - (ix % SLOTS_PER_TIER) + SLOTS_PER_TIER - 1];
    if (!a || !b) return;
    const glow = this.add.rectangle(this.viewW / 2, (a.y - a.h + b.y) / 2, this.viewW, b.y - a.y + a.h + 60, 0xffe9a8, 0.55).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: glow, alpha: 0, duration: 1500, ease: 'Quad.Out', onComplete: () => glow.destroy() });
  }

  private addVine(x: number, bottom: number, top: number, w: number, side: number, alpha: number) {
    const name = 'vine', h = (w * artSize(name).h) / artSize(name).w;
    const n = Math.max(1, Math.ceil((bottom - top) / (h * 0.94)));
    const key = `vine@${Math.round(w)}x${Math.round(bottom - top)}@${dpr}`;
    if (!this.textures.exists(key)) { // ghép các đoạn dây rồi cắt đúng chiều cao, làm mờ hai đầu cho nối vào kệ
      const cv = document.createElement('canvas');
      cv.width = Math.round(w * dpr); cv.height = Math.round((bottom - top) * dpr);
      const c = cv.getContext('2d')!, piece = drawArt(name, w * dpr);
      for (let i = 0; i < n; i++) c.drawImage(piece, 0, cv.height - (i + 1) * h * 0.94 * dpr - h * 0.06 * dpr);
      c.globalCompositeOperation = 'destination-in';
      const g = c.createLinearGradient(0, 0, 0, cv.height);
      g.addColorStop(0, 'transparent'); g.addColorStop(0.06, '#000'); g.addColorStop(0.95, '#000'); g.addColorStop(1, 'transparent');
      c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
      this.textures.addCanvas(key, cv);
    }
    const img = this.add.image(x, bottom, key).setOrigin(0.5, 1).setScale(1 / dpr).setFlipX(side < 0).setAlpha(alpha);
    if (!this.calm) this.tweens.add({ targets: img, angle: { from: -0.7, to: 0.7 }, duration: 3400, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
  }

  /** Texture của một hình ở đúng cỡ hiển thị, chỉ tạo một lần. */
  private tex(name: string, w: number) {
    const px = Math.round(w * dpr), key = `${name}@${px}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawArt(name, px));
    return key;
  }
  private art(x: number, y: number, name: string, w: number) {
    return this.add.image(x, y, this.tex(name, w)).setScale(1 / dpr);
  }

  private potTex(def: string, plus: number) {
    const px = Math.round(this.cell * 0.8 * dpr), key = `pot:${def}+${plus}@${px}${ownLook(def, plus) ? '' : '~'}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawPot(def, plus, px));
    return key;
  }

  // ---- Hiệu ứng chậu từ +12 ----
  /** Dựng các mảnh hiệu ứng; `animate` cho chúng chuyển động khi chậu đang ở trên màn hình. Mẫu có hình riêng đã vẽ sẵn cánh nên không thêm. */
  private dress(v: SlotView, def: string, plus: number) {
    this.wipe(v.back); this.wipe(v.front);
    v.plus = plus;
    if (plus < 12) return;
    const w = this.cell * 0.8, own = ownLook(def, plus), middle = v.soil.y * 0.45;
    const add = (box: Phaser.GameObjects.Container, name: string, wide: number, x = 0, y = 0) => { const o = this.art(x, y, name, wide); o.setName(name); box.add(o); return o; };
    if (plus >= 16) add(v.back, 'fx-lac-0', w * 0.3);
    if (plus >= 15) for (const x of [-0.34, 0.34]) add(v.back, 'fx-cloud', w * 0.6, x * w, 2);
    if (plus >= 14 && !own) for (const k of [-1, 1]) add(v.back, k < 0 ? 'fx-wing-l' : 'fx-wing-r', w * 0.42, k * w * 0.4, middle * 1.1).setOrigin(k < 0 ? 1 : 0, 0.75);
    if (plus >= 14) for (let i = 0; i < 3; i++) add(v.front, 'fx-petal', w * 0.09);
    if (plus >= 13) for (let i = 0; i < 2; i++) add(v.front, 'fx-crystal', w * 0.07);
    add(v.front, 'fx-star', w * 0.2);
    if (plus >= 15) for (let i = 0; i < 2; i++) add(v.front, 'fx-star', w * 0.14).setData('leaf', i);
    if (this.calm) this.animate(v, 900, 0);
  }
  private animate(v: SlotView, time: number, seed: number) {
    const t = time / 1000 + seed * 0.7, w = this.cell * 0.8, { x, y, w: sw } = v.soil, n: Record<string, number> = {};
    for (const o of [...v.back.list, ...v.front.list] as Phaser.GameObjects.Image[]) {
      const i = n[o.name] = (n[o.name] ?? -1) + 1, size = (k: number) => o.setScale(k / dpr);
      if (o.name === 'fx-star' && o.getData('leaf') === undefined) { const a = t * 1.9; o.setPosition(x + Math.cos(a) * sw * 0.56, y + Math.sin(a) * sw * 0.15).setAlpha(0.55 + 0.4 * Math.sin(a)).setAngle(t * 60); }
      else if (o.name === 'fx-star') { const p = (t * 0.6 + i * 0.5) % 1; o.setPosition(x + Math.sin(seed + i * 4 + Math.floor(t * 0.6 + i * 0.5)) * w * 0.32, y - w * (0.25 + 0.5 * ((i * 0.37 + seed * 0.3) % 1))); size(Math.sin(p * Math.PI)); }
      else if (o.name === 'fx-crystal') { const a = t * 1.2 + i * Math.PI; o.setPosition(Math.cos(a) * w * 0.62, y * 0.5 + Math.sin(a) * w * 0.12).setVisible(Math.sin(a) > -0.75); }
      else if (o.name === 'fx-petal') { const p = (t * 0.28 + i / 3) % 1; o.setPosition((i - 1) * w * 0.42 + Math.sin(t * 2 + i) * 5, -p * w * 1.1).setAlpha(Math.sin(p * Math.PI) * 0.9).setAngle(t * 50 + i * 90); }
      else if (o.name.startsWith('fx-wing')) o.setAngle((o.name === 'fx-wing-l' ? 1 : -1) * Math.sin(t * 2.4) * 7);
      else if (o.name === 'fx-cloud') o.setX((i ? 1 : -1) * w * 0.34 + Math.sin(t + i * 2) * 3);
      else if (o.name === 'fx-lac-0') { const a = t * 0.9; o.setPosition(Math.cos(a) * w * 0.72, y * 0.9 + Math.sin(a) * w * 0.3).setFlipX(Math.sin(a) < 0); }
    }
    if (v.plus >= 16 && !this.calm) v.pot.setTint(Phaser.Display.Color.HSVToRGB((t * 0.08) % 1, 0.1, 1).color); else v.pot.clearTint();
  }

  private addDecor(id: string, x: number, half: number, top: number) {
    const w = half > 250 ? 118 : 96;
    this.art(x, top + 88, 'cloud-1', w * 1.35);
    const img = this.art(x, top + 84, `decor-${id}`, w).setOrigin(0.5, 1);
    if (!this.calm) this.tweens.add({ targets: img, angle: { from: -1.2, to: 1.2 }, duration: 2600, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
  }

  private canvasTexture(key: string, cv: HTMLCanvasElement) {
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, cv);
  }

  private addSlot(x: number, y: number, cell: number) {
    const w = cell * 0.8, h = w * 0.92;
    const shadow = this.add.ellipse(0, 1, w * 0.72, 10, 0x1f4d1c, 0.28);
    const pot = this.add.image(0, 4, this.potTex('clay', 0)).setOrigin(0.5, 1).setScale(1 / dpr);
    const ghost = this.text(0, -22, '+', 34, '#ffffff').setStroke('#4a3b5c', 5);
    const plant = this.add.image(0, 4 - h * 0.74, 'drop').setOrigin(0.5, 1).setVisible(false);
    const face = this.add.image(0, 0, 'drop').setVisible(false);
    const bar = this.add.graphics();
    const time = this.text(0, 18, '', 12, '#ffffff');
    const drop = this.add.container(cell * 0.33, -h - (cell < 100 ? 16 : 30), [
      this.add.circle(0, 1.5, 16, 0x24587f, 0.35), this.add.circle(0, 0, 15, 0xffffff), this.add.image(0, 0, 'drop').setScale(0.92 / dpr),
    ]).setVisible(false);
    if (!this.calm) this.tweens.add({ targets: drop, y: drop.y - 4, duration: 700, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
    const back = this.add.container(0, 4), front = this.add.container(0, 4), knack = this.text(-cell * 0.36, -h * 0.86, '', 15, '#fff', EMOJI);
    const box = this.add.container(x, y, [shadow, ghost, back, pot, plant, face, front, bar, time, knack, drop]);
    this.slots.push({ x, y, w: cell, h: cell * 1.45, box, pot, ghost, plant, face, crop: '', bar, time, drop, knack, back, front, plus: 0, low: 0, soil: { x: 0, y: -h * 0.74, w: w * 0.8 }, key: '' });
  }

  update(time: number, delta: number) {
    const same = store.shown.stats.startedAt === this.seen.stats.startedAt;
    if (!same) { this.rebuild(); this.goHome(); } // sang vườn khác
    this.seen = store.shown;
    this.paintSky();
    if (store.shown.tiers === this.builtTiers && (store.shown.decor.join() !== this.builtDecor || JSON.stringify(store.shown.extra.ground.placed) !== this.spotKey)) this.rebuild();
    if (store.shown.tiers !== this.builtTiers) {
      const grew = store.shown.tiers > this.builtTiers;
      this.rebuild();
      if (grew) this.goTo(store.shown.tiers - 1); else this.goHome();
    }
    if (time - this.painted > 250) { this.painted = time; this.paintShop(); this.paintYard(); this.paintMess(); }
    this.paintGift(time);
    this.paintHelpers(time);
    this.paintWeather(delta);
    this.fly(time);
    // Máy chạy chậm liên tục vài giây thì tự bớt mây và vật bay.
    if (!prefs.lite && !document.hidden) { this.slow = this.game.loop.actualFps < 26 ? this.slow + delta : 0; if (this.slow > 8000) { prefs.lite = true; this.rebuild(); } }
    if (this.drag && !this.drag.moved && this.drag.slot >= 0 && this.time.now - this.drag.at > HOLD) this.lift(this.drag.slot, this.input.activePointer, false);
    if (this.carry) this.drift(delta);
    if (!this.drag && Math.abs(this.velocity) > 0.02) {
      this.scrollTo(this.cameras.main.scrollY + this.velocity * delta);
      this.velocity *= Math.pow(0.95, delta / 16);
    }
    if (!this.calm) for (const c of this.clouds) {
      c.img.x += (c.v * delta) / 1000;
      if (c.img.x > this.viewW + 140) c.img.x = -140;
    }

    const s = store.shown, now = store.now(), y0 = this.cameras.main.scrollY - 60, y1 = y0 + this.viewH + 260;
    this.slots.forEach((v, i) => {
      const near = (v.y > y0 && v.y < y1) || this.carry?.ix === i; // tầng ngoài màn hình thì khỏi vẽ
      v.box.setVisible(near);
      if (!near) return;
      const slot = s.slots[i];
      if (!slot) return;
      const pot = findPot(s, slot.pot);
      const stage = plantStage(slot.plant, now);
      const knack = pot && potDef(pot.def).knack && potDef(pot.def).knack !== 'near' && knackOn(pot.def, slot.plant?.crop ?? null, now) ? KNACKS[potDef(pot.def).knack!].icon : '';
      if (v.knack.text !== knack) v.knack.setText(knack);
      const key = `${pot?.def}|${pot?.plus}|${!!pot && ownLook(pot.def, pot.plus)}|${slot.plant?.crop}|${stage}|${slot.plant?.watered}`;
      if (key !== v.key) {
        const look = `${slot.plant?.crop}|${stage}`; // tưới hay đập chậu thì cây không mọc lại từ đầu
        const grew = v.key !== '' && stage !== 'empty' && !v.key.includes(look);
        v.key = key;
        v.pot.setVisible(!!pot);
        v.ghost.setVisible(!pot && !store.visiting);
        if (pot) {
          const at = potSpot(pot.def, pot.plus, this.cell * 0.8);
          v.pot.setTexture(this.potTex(pot.def, pot.plus)).setOrigin(at.ox, at.oy).clearTint();
          v.soil = { x: at.x, y: at.y, w: at.w };
          v.low = pot.plus ? Phaser.Math.Clamp(at.ch * (1 - at.oy) - 6, 0, 22) : 0;
          this.dress(v, pot.def, pot.plus);
        } else { this.dress(v, '', 0); v.low = 0; }
        const row = this.slots.filter((x) => x.y === v.y), low = Math.max(...row.map((x) => x.low)); // cả hàng hạ bằng nhau cho thẳng
        row.forEach((x) => { x.bar.y = low; x.time.y = 18 + low; });
        v.drop.setVisible(!store.visiting && !!slot.plant && stage !== 'ready' && !slot.plant.watered);
        v.plant.setVisible(stage !== 'empty').setAngle(0);
        v.crop = stage === 'ready' ? slot.plant!.crop : '';
        v.face.setVisible(!!FACES[v.crop]);
        this.tweens.killTweensOf(v.plant);
        if (stage !== 'empty') {
          const name = plantArt(slot.plant!.crop, stage);
          v.plant.setTexture(this.tex(name, ((this.cell * 0.8) / POT_ART) * (name.startsWith('bush') ? BUSH_SCALE : PLANT_SCALE) * Phaser.Math.Clamp(v.soil.w / (this.cell * 0.8 * 0.72), 0.86, 1.08) * artSize(name).w)).setScale(1 / dpr).setPosition(v.soil.x, 4 + v.soil.y + 3);
          if (grew && !this.calm) {
            v.plant.setScale(0.5 / dpr);
            this.tweens.add({ targets: v.plant, scale: 1 / dpr, duration: 380, ease: 'Back.Out' });
          }
        }
      }
      if (v.plus >= 12 && !this.calm) this.animate(v, time, i);
      if (stage === 'ready') this.live(v, i, time, now - slot.plant!.readyAt);
      v.bar.clear();
      let left = '';
      if (slot.plant && stage !== 'ready') {
        const w = v.w * 0.66, p = plantProgress(slot.plant, now);
        v.bar.fillStyle(0x2f2745, 0.78).fillRoundedRect(-w / 2, 9, w, 18, 9);
        v.bar.fillStyle(slot.plant.used?.length ? 0xc07a14 : slot.plant.watered ? 0x2f86c9 : 0x3f9d57, 1).fillRoundedRect(-w / 2 + 2, 11, Math.max(14, (w - 4) * p), 14, 7);
        left = short(slot.plant.readyAt - now);
      }
      if (!slot.plant && slot.rest && slot.rest > now) left = `💤 ${short(slot.rest - now)}`;
      if (v.time.text !== left) v.time.setText(left);
    });
  }

  /** Cây chín đung đưa, nhún nhẹ và có mặt; mặt bám theo thân cây khi nghiêng. */
  private live(v: SlotView, i: number, time: number, waited: number) {
    const night = phaseOf(store.now()) === 3, sky = weatherAt(store.now())?.kind, sleepy = night && sky !== 'rain', beat = time / (sleepy ? 900 : 300) + i * 1.7;
    if (!this.calm) {
      v.plant.setAngle(Math.sin(beat) * (sleepy ? 1.5 : 3.5));
      if (!this.tweens.isTweening(v.plant)) { const s = Math.sin(beat * 2) * 0.022; v.plant.setScale((1 - s) / dpr, (1 + s) / dpr); }
    }
    const f = FACES[v.crop];
    if (!f) return;
    const mood = moodOf({ time: this.calm ? 0 : time, seed: i, night, rain: sky === 'rain', sun: sky === 'sun', waited }), w = v.plant.displayWidth, h = v.plant.displayHeight, px = Math.round(v.plant.width * f[2]);
    const key = `face:${f[3]}:${mood}@${px}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawFace(f[3], mood, px));
    const x = (f[0] - 0.5) * w, y = (f[1] - 1) * h, a = v.plant.rotation, cos = Math.cos(a), sin = Math.sin(a);
    v.face.setTexture(key).setScale(v.plant.scaleX, v.plant.scaleY).setRotation(a).setPosition(v.plant.x + x * cos - y * sin, v.plant.y + x * sin + y * cos);
  }

  /** Bình tưới nghiêng trên cây, nước rơi xuống và cây rung nhẹ. */
  private pour(slot: number) {
    const v = this.slots[slot];
    if (!v?.box.visible) return;
    if (this.calm) return this.effect({ slot, text: 'Đã tưới' });
    const top = v.y - v.h * 0.98;
    const can = this.add.image(v.x + 46, top - 12, 'can').setScale(1 / dpr).setAlpha(0);
    this.tweens.chain({
      targets: can,
      tweens: [
        { x: v.x + 30, alpha: 1, duration: 140, ease: 'Quad.Out' },
        { angle: -38, duration: 130 },
        { angle: -30, duration: 90, yoyo: true, repeat: 1 },
        { x: v.x + 46, angle: 0, alpha: 0, duration: 170, delay: 60 },
      ],
      onComplete: () => can.destroy(),
    });
    for (let i = 0; i < 11; i++) {
      const d = this.add.image(v.x + 6 + Phaser.Math.Between(-6, 4), top + 6, 'drop').setScale(0.42 / dpr).setAlpha(0);
      this.tweens.add({
        targets: d, x: v.x + Phaser.Math.Between(-24, 22), y: v.y - v.w * 0.55, alpha: { from: 1, to: 0.75 },
        delay: 240 + i * 34, duration: 270, ease: 'Quad.In',
        onComplete: () => {
          const ring = this.add.ellipse(d.x, d.y, 8, 3).setStrokeStyle(1.5, 0xbfe6ff);
          d.destroy();
          this.tweens.add({ targets: ring, scale: 2, alpha: 0, duration: 220, onComplete: () => ring.destroy() });
        },
      });
    }
    this.tweens.add({ targets: v.box, scaleX: 1.05, scaleY: 0.95, delay: 330, duration: 110, yoyo: true, repeat: 1, onComplete: () => v.box.setScale(1) });
  }

  /** Hiện món vừa dùng ngay trên cây: đồng hồ quét cả tầng, phân rắc xuống, phù sa đổ vào chậu, xẻng đào lên. */
  private useItem({ item, slots, n = 1 }: Events['boost']) {
    const text = item === 'dig' ? '' : item === 'silt' ? `-${BOOSTS.silt * n} phút` : `-${BOOSTS[item]}%${n > 1 ? ` ×${n}` : ''}`;
    const say = (ix: number) => { if (text) this.effect({ slot: ix, text, burst: item === 'sundial' ? '✨' : undefined }); };
    if (this.calm) return slots.forEach(say);
    const hop = (v: SlotView) => this.tweens.add({ targets: v.box, scaleX: 0.94, scaleY: 1.07, duration: 130, yoyo: true, repeat: 1, onComplete: () => v.box.setScale(1) });
    if (item === 'sundial') return this.turnClock(slots, (ix) => { say(ix); hop(this.slots[ix]); });
    const v = this.slots[slots[0]];
    if (!v) return;
    const top = v.y - v.h * 0.95, tool = this.art(v.x + 44, top - 14, item === 'dig' ? 'item-shovel' : `item-${item}`, 46).setAlpha(0);
    const crumb = (x: number, y: number, color: number, size: number) => this.add.ellipse(x, y, size, size * 0.8, color).setStrokeStyle(1, 0x3a2a1c, 0.5);
    const gone = () => tool.destroy();
    if (item === 'dig') {
      const y = v.y - v.w * 0.62;
      tool.setPosition(v.x + 34, y - 44);
      this.tweens.chain({ targets: tool, tweens: [
        { x: v.x + 12, y: y - 16, alpha: 1, duration: 170, ease: 'Quad.Out' }, { y: y - 2, duration: 110, ease: 'Quad.In' }, { angle: -32, y: y - 14, duration: 170, ease: 'Quad.Out' },
        { angle: 0, y: y - 2, duration: 120 }, { angle: -32, y: y - 20, duration: 170, ease: 'Quad.Out' }, { alpha: 0, y: y - 46, duration: 180 }], onComplete: gone });
      for (let i = 0; i < 14; i++) {
        const c = crumb(v.x + Phaser.Math.Between(-10, 10), y, [0x6b4427, 0x855a35, 0x4f311c][i % 3], Phaser.Math.Between(5, 9)).setAlpha(0), side = Phaser.Math.Between(-46, 30);
        this.tweens.chain({ targets: c, tweens: [
          { alpha: 1, x: c.x + side * 0.55, y: y - Phaser.Math.Between(26, 54), delay: i < 7 ? 300 : 600, duration: 200, ease: 'Quad.Out' },
          { x: c.x + side, y: v.y + 4, alpha: 0.2, duration: 280, ease: 'Quad.In' }], onComplete: () => c.destroy() });
      }
      return;
    }
    const silt = item === 'silt', soil = v.y - v.w * 0.55;
    this.tweens.chain({ targets: tool, tweens: [
      { x: v.x + 26, alpha: 1, duration: 170, ease: 'Quad.Out' }, { angle: -48, duration: 160 }, { angle: -36, duration: 90, yoyo: true, repeat: 3 }, { alpha: 0, x: v.x + 46, angle: 0, duration: 190, delay: 80 }], onComplete: gone });
    for (let i = 0; i < 18; i++) {
      const c = crumb(v.x + Phaser.Math.Between(-4, 12), top + 4, (silt ? [0xd9a441, 0xb9782f, 0x7fb6d6] : [0x5d3d24, 0x7a5230, 0x6fae3d])[i % 3], Phaser.Math.Between(4, 8)).setAlpha(0);
      this.tweens.chain({ targets: c, tweens: [
        { alpha: 1, delay: 300 + i * 26, duration: 40 }, { x: v.x + Phaser.Math.Between(-22, 22), y: soil, duration: 300, ease: 'Quad.In' }, { alpha: 0, scale: silt ? 2 : 0.6, duration: 190 }], onComplete: () => c.destroy() });
    }
    // vòng sáng dâng lên từ mặt đất khi cây đã ngấm
    this.time.delayedCall(820, () => {
      const ring = this.add.ellipse(v.x, soil, v.w * 0.5, v.w * 0.17).setStrokeStyle(4, silt ? 0xffd27a : 0xb4f07a);
      this.tweens.add({ targets: ring, scale: 1.7, y: soil - v.h * 0.34, alpha: 0, duration: 620, ease: 'Quad.Out', onComplete: () => ring.destroy() });
      hop(v); say(slots[0]);
    });
  }
  /** Đồng hồ nắng hiện giữa tầng, kim quay một vòng, nắng quét qua các chậu rồi từng cây lớn lên. */
  private turnClock(slots: number[], hit: (ix: number) => void) {
    const from = slots[0] - (slots[0] % SLOTS_PER_TIER), row = this.slots.slice(from, from + SLOTS_PER_TIER);
    if (!row.length) return;
    const ys = row.map((v) => v.y), y0 = Math.min(...ys) - row[0].h, y1 = Math.max(...ys) + 26, x = this.viewW / 2, y = (y0 + y1) / 2, r = 56;
    const xs = row.map((v) => v.x), left = Math.min(...xs) - row[0].w / 2, wide = Math.max(...xs) - left + row[0].w / 2;
    if (!this.textures.exists('sunlight')) { // đốm nắng mờ dần ra mép, kéo dãn để thành quầng sáng và dải nắng
      const cv = document.createElement('canvas'), c = cv.getContext('2d')!;
      cv.width = cv.height = 128;
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,214,110,1)'); g.addColorStop(0.5, 'rgba(255,196,80,.45)'); g.addColorStop(1, 'rgba(255,180,60,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
      this.textures.addCanvas('sunlight', cv);
    }
    const sun = (at: number, w: number, h: number) => this.add.image(at, y, 'sunlight').setDisplaySize(w, h).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    const glow = sun(left + wide / 2, wide * 1.5, (y1 - y0) * 1.5), beam = sun(left, 170, (y1 - y0) * 1.35);
    const face = this.add.graphics(), hands = this.add.graphics(), icon = this.art(0, -r - 20, 'item-sundial', 58);
    face.fillStyle(0xfff6dc, 0.94).fillCircle(0, 0, r).lineStyle(6, 0xd99a22).strokeCircle(0, 0, r).lineStyle(2, 0x8a5a10).strokeCircle(0, 0, r + 4);
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; face.fillStyle(0x8a5a10).fillCircle(Math.cos(a) * (r - 11), Math.sin(a) * (r - 11), i % 3 ? 2 : 4); }
    const clock = this.add.container(x, y, [face, hands, icon]).setScale(0.2).setAlpha(0), turn = { t: 0 };
    const paint = () => {
      const a = turn.t * Math.PI * 2 - Math.PI / 2, b = a / 4 - (Math.PI * 3) / 8;
      hands.clear().fillStyle(0xf5b52e, 0.45).slice(0, 0, r - 5, -Math.PI / 2, a, false).fillPath();
      hands.lineStyle(6, 0x5b3a0a).lineBetween(0, 0, Math.cos(b) * r * 0.45, Math.sin(b) * r * 0.45).lineStyle(4, 0x5b3a0a).lineBetween(0, 0, Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72).fillStyle(0x5b3a0a).fillCircle(0, 0, 6);
    };
    paint();
    this.tweens.add({ targets: clock, scale: 1, alpha: 1, duration: 280, ease: 'Back.Out' });
    this.tweens.add({ targets: glow, alpha: 0.4, duration: 700, yoyo: true, hold: 500, onComplete: () => glow.destroy() });
    this.tweens.add({ targets: turn, t: 1, delay: 260, duration: 1000, ease: 'Cubic.InOut', onUpdate: paint, onComplete: () => this.tweens.add({ targets: clock, scale: 1.25, alpha: 0, duration: 340, delay: 160, onComplete: () => clock.destroy() }) });
    this.tweens.add({ targets: beam, x: left + wide, delay: 300, duration: 950, ease: 'Sine.InOut', onStart: () => beam.setAlpha(0.75), onComplete: () => beam.destroy() });
    slots.forEach((ix) => this.time.delayedCall(330 + (900 * (this.slots[ix].x - left)) / wide, () => { if (this.slots[ix]) hit(ix); }));
  }

  private effect({ slot, text, icon, burst }: Events['fx']) {
    const v = this.slots[slot];
    if (!v) return;
    const up = { alpha: { from: 1, to: 0 }, duration: 950, ease: 'Cubic.Out' };
    const t = this.text(v.x + (icon ? 14 : 0), v.y - v.h * 0.72, text, 20, '#ffffff').setStroke('#4a3b5c', 5);
    this.tweens.add({ targets: t, y: t.y - 46, ...up, onComplete: () => t.destroy() });
    if (icon) {
      const key = `fx:${icon}@${dpr}`;
      if (icon.includes('.') && !this.textures.exists(key)) this.textures.addCanvas(key, drawItem(icon.slice(5), 30 * dpr));
      const img = icon.includes('.') ? this.add.image(v.x - 16, t.y, key).setScale(1 / dpr) : this.art(v.x - 16, t.y, icon, 30);
      this.tweens.add({ targets: img, y: img.y - 46, ...up, onComplete: () => img.destroy() });
    }
    if (!burst || this.calm) return;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, e = this.text(v.x, v.y - v.h * 0.55, burst, 13, '#fff', EMOJI);
      this.tweens.add({ targets: e, x: v.x + Math.cos(a) * 44, y: e.y + Math.sin(a) * 34, alpha: 0, duration: 600, ease: 'Quad.Out', onComplete: () => e.destroy() });
    }
  }
}

let live: GardenScene | null = null;
export const slotRect = (ix: number, what: 'pot' | 'drop') => live?.rectOf(ix, what) ?? null;
export const focusSlot = (ix: number) => live?.focusOn(ix);

let game: Phaser.Game | null = null;
/** Chụp đúng khung cảnh đang xem, tạm giấu thanh giờ và giọt nước cho hình gọn. */
export const snapGarden = () => new Promise<HTMLImageElement>((done, fail) => {
  if (!live || !game) return fail(new Error('Vườn chưa mở xong'));
  live.events.once('postupdate', () => {
    const back = live!.pose();
    game!.renderer.snapshot((img) => { back(); if (img instanceof HTMLImageElement) done(img); else fail(new Error('Không chụp được vườn')); });
  });
});

export function startGarden(parent: HTMLElement) {
  const made = game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent,
    backgroundColor: '#8fcdf0',
    scale: { mode: Phaser.Scale.NONE, width: Math.round(innerWidth * dpr), height: Math.round(innerHeight * dpr), zoom: 1 / dpr },
    render: { roundPixels: true }, // hình đứng yên nằm đúng ô điểm ảnh, không bị nhòe nửa điểm
    banner: false,
    audio: { noAudio: true },
    scene: GardenScene,
  });
  const fit = () => {
    dpr = pixelRatio(); // phóng to trình duyệt hay đổi màn hình thì vẽ lại theo độ nét mới
    made.scale.zoom = 1 / dpr; // resize ngay sau đây áp dụng luôn, setZoom sẽ dựng vườn thêm một lần thừa
    made.scale.resize(Math.round(innerWidth * dpr), Math.round(innerHeight * dpr));
  };
  const watch = () => matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => { fit(); watch(); }, { once: true });
  watch();
  addEventListener('resize', fit);
  return made;
}
