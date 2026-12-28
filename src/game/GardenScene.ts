import * as Phaser from 'phaser';
import { AWNINGS, EVENTS, decorDef, SLOTS_PER_TIER, TIERS } from '../core/config';
import { canGift, eventAt, findPot, guests, helperRoom, plantProgress, plantStage } from '../core/game';
import { bus, store, type Events } from '../store';
import { PHASES, SHOP_H, artSize, drawArt, drawCan, drawDrop, drawHelper, drawItem, drawPot, drawShelf, drawShop, drawSky, pixelRatio, plantArt, skyMix } from './art';

export let dpr = pixelRatio();
const FONT = '"Nunito Variable", system-ui, sans-serif';
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const TOP = 130;    // chừa chỗ cho thanh trên
const HEAD = 100;   // tên tầng và cây trang trí, tính từ dưới mép kệ của tầng trên
const BOTTOM = 170; // chừa chỗ cho thanh dưới và nút nhanh
const TAP_SLOP = 8;
const HOLD = 280; // nhấn giữ chừng này mili giây thì nhấc chậu lên
/** Khoảng trên và dưới Tiệm Mây, chừa chỗ cho khách và các nút thu hoạch nhanh. */
const SHOP_GAP = 100;
/** Khách mây đứng chờ trước tiệm. */
export const GUEST_FACES = ['🐰', '🐻', '🦊', '🐱', '🐸', '🐼', '🦉', '🐿️'];
const EVENT_FACES = { meteor: '🌠', rainbow: '🌈', butterfly: '🦋' };
const POT_ART = 270;       // bề rộng một chậu trong hình gốc
const PLANT_SCALE = 1.7;   // cây trong hình gốc nhỏ hơn chậu
const BUSH_SCALE = 1.3;    // bụi hoa rộng hơn cây thường
/** Cây trang trí đứng cạnh tên tầng (theo nửa bề rộng vườn); dây leo mọc ở phía còn lại. */
const DECOR_AT: Record<string, number> = { orange: -0.6, apple: 0.6, sakura: -0.6 };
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
  bar: Phaser.GameObjects.Graphics;
  time: Phaser.GameObjects.Text;
  drop: Phaser.GameObjects.Container;
  key: string;
}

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
  private shop: { x: number; y: number; w: number; items: Phaser.GameObjects.Container; key: string; look: string } | null = null;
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

  create() {
    this.build();
    this.goHome();
    this.scale.on('resize', () => this.rebuild());

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.glide?.stop();
      this.velocity = 0;
      const y = p.y / dpr;
      const w = this.world(p), h = this.hit(w.x, w.y);
      const slot = typeof h === 'number' && !store.visiting && !this.swapping.length && !this.onDrop(h, w.x, w.y) && !this.onGift(p.x / dpr, y) && store.shown.slots[h]?.pot != null ? h : -1;
      this.drag = { y, scroll: this.cameras.main.scrollY, moved: false, lastY: y, lastT: p.time, at: this.time.now, slot };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const y = p.y / dpr;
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
      else if (typeof h === 'object' && h) bus.emit('helper', h.helper);
      else if (h !== null) bus.emit('slot', h);
    });
    this.input.on('pointerupoutside', () => { this.drag = null; this.putBack(); });
    const cancel = () => { this.drag = null; this.putBack(); }; // có cuộc gọi tới, chuyển ứng dụng: chậu về chỗ cũ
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
  private goHome() { this.scrollTo(Math.min(this.maxScroll, this.shop!.y + 30 - (this.viewH - BOTTOM))); }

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

  private hit(x: number, y: number): number | 'tier' | 'shop' | { helper: number } | null {
    const m = this.shop;
    if (m && Math.abs(x - m.x) < m.w / 2 && y > m.y && y < m.y + SHOP_H + 20) return 'shop';
    const w = store.visiting ? undefined : this.helpers.find((v) => v.box.visible && v.key && Math.abs(x - v.box.x) < 32 && y > v.y - 52 && y < v.y + 16);
    if (w) return { helper: w.tier };
    const i = this.slots.findIndex((s) => Math.abs(x - s.x) < s.w / 2 && y > s.y - s.h && y < s.y + 24);
    if (i >= 0) return i;
    const open = store.shown.tiers;
    if (!store.visiting && open < TIERS.length && y > this.tierTop[open] && y < this.tierTop[open - 1]) return 'tier';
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
    this.shop = this.gift = null;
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
    const cell = this.cell = Math.min((blockW - (cols === 4 ? 14 : 60)) / cols, 124);
    const rowH = cell * 1.5;
    const shelfK = Math.max(blockW / artSize('shelf').w, 0.52);
    const shelfH = artSize('shelf').h * shelfK, hang = shelfH * 0.72 - 20; // phần kệ tầng trên thõng xuống
    const tierH = HEAD + hang + rows * (rowH + 30);
    const shown = Math.min(TIERS.length, s.tiers + (store.visiting ? 0 : 2)); // chỉ dựng tầng đã mở và hai tầng kế
    this.worldH = Math.max(H, TOP + BOTTOM + SHOP_H + SHOP_GAP + tierH * shown);
    const base = this.worldH - BOTTOM - SHOP_H - SHOP_GAP;
    for (let t = 0; t < shown; t++) this.tierTop[t] = base - tierH * (t + 1);

    // Bầu trời đứng yên sau vườn, bốn buổi chồng lên nhau và mờ dần sang nhau.
    PHASES.forEach((_, i) => {
      this.canvasTexture(`sky-${i}`, drawSky(i, W, H));
      this.skies.push(this.add.image(0, 0, `sky-${i}`).setOrigin(0).setScrollFactor(0).setVisible(false));
    });
    const rnd = new Phaser.Math.RandomDataGenerator(['vuon']);
    this.stars = this.add.container(0, 0).setScrollFactor(0);
    for (let i = 0; i < 34; i++) {
      const star = this.add.circle(rnd.between(0, W), rnd.between(0, H * 0.62), rnd.realInRange(0.8, 2), 0xfff3cf, rnd.realInRange(0.4, 0.95)).setScrollFactor(0);
      this.stars.add(star);
      if (!this.calm && i % 3 === 0) this.tweens.add({ targets: star, alpha: 0.15, duration: rnd.between(1200, 2600), yoyo: true, repeat: -1 });
    }
    // Mây trôi ở nhiều độ sâu, cuộn chậm hơn vườn.
    for (let i = 0; i < 9; i++) {
      const depth = rnd.realInRange(0.25, 0.7), range = (this.worldH - H) * depth + H;
      const img = this.art(rnd.between(0, W), (range * (i + 0.5)) / 9, `cloud-${i % 5}`, 80 + depth * 150).setAlpha(0.35 + depth * 0.4).setScrollFactor(0, depth);
      this.clouds.push({ img, v: rnd.realInRange(2, 5) + depth * 8 });
    }

    const shelfTop = (t: number, row: number) => this.tierTop[t] + hang + HEAD - 10 + (row + 1) * rowH + row * 30;
    // Dây leo đi từ kệ trên cùng của tầng dưới lên kệ của tầng trên, đổi bên theo từng tầng.
    for (let t = 0; t < shown - 1; t++) {
      const side = t % 2 ? -1 : 1;
      this.addVine(W / 2 + side * (blockW / 2 - (cols === 4 ? 26 : 64)), shelfTop(t, 0) + 12, shelfTop(t + 1, rows - 1) + shelfH * 0.45, cols === 4 ? 50 : 72, side, t + 1 < s.tiers ? 1 : 0.5);
    }

    this.canvasTexture('shelf', drawShelf(blockW, shelfK, dpr));
    for (let t = 0; t < shown; t++) {
      const open = t < s.tiers, tier = TIERS[t], top = this.tierTop[t] + hang;
      for (const id of s.decor) if (decorDef(id).tier === t + 1) this.addDecor(id, W / 2 + DECOR_AT[id] * (blockW / 2), blockW / 2, top);
      const label = this.text(W / 2, top + 40, `Tầng ${t + 1}\n${tier.name}`, 17, '#ffffff').setStroke('#4a3b5c', 5).setAlign('center');
      if (!open) label.setAlpha(0.85);
      else { // người làm đi lại giữa tên tầng và cây trang trí của bên kia
        const side = t === 1 ? -1 : 1, from = 84, to = blockW / 2 - (cols === 4 ? 34 : 70);
        this.helpers.push({ tier: t, box: this.add.container(W / 2 + side * (from + to) / 2, top + 88), key: '', home: W / 2 + side * (from + to) / 2, span: Math.max(0, (to - from) / 2 - 4), y: top + 88 });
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
          this.text(W / 2, cy + 38, `Cấp ${tier.level} · ${tier.gold.toLocaleString('vi-VN')} Gold`, 17, '#ffffff').setStroke('#4a3b5c', 5);
          this.text(W / 2, cy + 62, 'Chạm để mở tầng', 14, '#ffffff').setStroke('#4a3b5c', 4);
        }
      }
    }
    this.target = this.add.graphics();
    this.addShop(W / 2, this.worldH - BOTTOM - SHOP_H - SHOP_GAP + 28, Math.min(W - 16, 620));
    this.addGift(W);
    this.paintSky();
  }

  // ---- Tầng 0: Tiệm Mây ----
  private addShop(x: number, y: number, w: number) {
    const cloudW = w * 0.42;
    for (const [dx, k] of [[-0.36, 1], [0.36, 1], [0, 1.25]]) this.art(x + dx * w, y + SHOP_H + 4, 'cloud-1', cloudW * k).setAlpha(0.95);
    this.add.image(x, y, 'drop').setName('shop').setOrigin(0.5, 0);
    this.shop = { x, y, w, items: this.add.container(0, 0), key: '', look: '' };
    this.paintShop();
  }
  /** Vẽ lại phần nào của tiệm vừa đổi: mặt tiền, hàng trưng bày, khách đứng chờ. */
  private paintShop() {
    const m = this.shop!, s = store.shown, x = s.extra.shop, g = guests(s, store.now());
    const n = x.served + g.waiting; // tổng khách từ trước tới giờ, tăng lên là vừa có người mua
    if (this.sold.n >= 0 && n > this.sold.n && !store.visiting) this.customer(g.till - this.sold.till);
    this.sold = { n, till: g.till };
    const look = `${x.awning}|${x.sign}|${Math.round(m.w)}`;
    if (look !== m.look) {
      m.look = look;
      const front = this.children.getByName('shop') as Phaser.GameObjects.Image;
      front.setTexture('drop');
      this.canvasTexture('shopfront', drawShop(m.w, (AWNINGS.find((a) => a.id === x.awning) ?? AWNINGS[0]).colors, x.sign, dpr));
      front.setTexture('shopfront').setScale(1 / dpr);
    }
    const pots = x.stands.map((id) => findPot(s, id));
    const key = JSON.stringify([pots.map((p) => p && [p.def, p.plus]), x.shelves, g.goods, g.till]);
    if (key === m.key) return;
    m.key = key;
    m.items.removeAll(true);
    const put = <T extends Phaser.GameObjects.GameObject>(o: T) => { m.items.add(o); return o; };
    x.shelves.forEach((item, i) => {
      const cx = m.x + ((i + 0.5) / x.shelves.length - 0.5) * (m.w - 90);
      if (!item) return void put(this.add.ellipse(cx, m.y + 154, 26, 5, 0x7a4a22, 0.35));
      const px = Math.round(40 * dpr), name = `item:${item}@${px}`;
      if (!this.textures.exists(name)) this.textures.addCanvas(name, drawItem(item, px));
      const img = put(this.add.image(cx, m.y + 157, name).setOrigin(0.5, 1).setScale(1 / dpr));
      if (img.displayHeight > 46) img.setScale((46 / img.displayHeight) * (1 / dpr));
      if (item.includes('.') && !this.calm) this.tweens.add({ targets: img, y: img.y - 4, duration: 1100, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
    });
    const gap = Math.min(96, (m.w - 40) / pots.length), size = Math.min(74, gap * 0.8);
    pots.forEach((p, i) => {
      const cx = m.x + (i - (pots.length - 1) / 2) * gap;
      put(this.add.ellipse(cx, m.y + 219, size * 0.9, 13, 0x6b3f1c, 0.45));
      put(this.add.ellipse(cx, m.y + 216, size * 0.86, 11, 0xffe9c4));
      if (p) {
        const px = Math.round(size * dpr), t = `show:${p.def}+${p.plus}@${px}`;
        if (!this.textures.exists(t)) this.textures.addCanvas(t, drawPot(p.def, p.plus, px));
        put(this.add.image(cx, m.y + 219, t).setOrigin(0.5, 1).setScale(1 / dpr));
      } else if (!store.visiting) put(this.text(cx, m.y + 204, '+', 24, '#7a4a22'));
    });
    // giỏ hàng xếp trước quầy, khách đứng dạo khi còn hàng
    const baskets = g.goods.slice(0, Math.max(3, Math.floor((m.w - 90) / 58))), step = Math.min(78, (m.w - 90) / Math.max(1, baskets.length));
    baskets.forEach((good, i) => {
      const cx = m.x + (i - (baskets.length - 1) / 2) * step, y = m.y + SHOP_H + 14, px = Math.round(40 * dpr), name = `item:${good.item}@${px}`;
      if (!this.textures.exists(name)) this.textures.addCanvas(name, drawItem(good.item, px));
      for (const [dx, dy] of [[-9, -13], [9, -13], [0, -17]]) {
        const img = put(this.add.image(cx + dx, y + dy + 8, name).setOrigin(0.5, 1).setScale(0.62 / dpr));
        if (img.displayHeight > 28) img.setScale((28 / img.displayHeight) * img.scaleX);
      }
      put(this.add.graphics()).fillStyle(0xb8773f).lineStyle(2, 0x5a3a24).fillRoundedRect(cx - 24, y - 7, 48, 20, 6).strokeRoundedRect(cx - 24, y - 7, 48, 20, 6);
      put(this.text(cx, y + 3, `×${good.n > 999 ? '999+' : good.n}`, 12, '#ffffff'));
    });
    if (g.goods.length) for (const side of [-1, 1]) {
      const face = put(this.text(m.x + side * (m.w / 2 - 22), m.y + SHOP_H + 20, GUEST_FACES[(n + (side + 1)) % GUEST_FACES.length], 25, '#fff', EMOJI));
      if (!this.calm) this.tweens.add({ targets: face, y: face.y - 5, duration: 520 + side * 70, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
    }
    const note = store.visiting ? '' : g.till ? `Khách trả ${g.till.toLocaleString('vi-VN')} Gold, chạm để thu` : g.goods.length ? 'Đang chờ khách' : 'Chạm để bày hàng';
    if (note) put(this.text(m.x, m.y + SHOP_H + 42, note, 14, '#ffffff').setStroke('#4a3b5c', 5));
  }
  /** Một khách đi vào, trả tiền rồi đi ra phía bên kia. */
  private customer(paid: number) {
    const m = this.shop!, cam = this.cameras.main.scrollY;
    if (this.calm || paid <= 0 || m.y > cam + this.viewH || m.y + SHOP_H < cam) return;
    const y = m.y + SHOP_H + 22, from = Math.random() < 0.5 ? -1 : 1, stop = m.x + Phaser.Math.Between(-60, 60);
    const face = this.text(m.x + from * (m.w / 2 + 30), y, GUEST_FACES[Math.floor(Math.random() * GUEST_FACES.length)], 30, '#fff', EMOJI).setAlpha(0);
    this.tweens.add({ targets: face, y: y - 7, duration: 170, yoyo: true, repeat: 14, ease: 'Sine.Out' });
    this.tweens.chain({
      targets: face,
      tweens: [{ x: stop, alpha: 1, duration: 1300 }, {
        x: m.x - from * (m.w / 2 + 30), alpha: 0, delay: 600, duration: 1700, ease: 'Quad.In',
        onStart: () => {
          const t = this.text(stop, y - 30, `+${paid.toLocaleString('vi-VN')}`, 19, '#ffe27a').setStroke('#4a3b5c', 5);
          this.tweens.add({ targets: t, y: t.y - 44, alpha: 0, duration: 1100, ease: 'Cubic.Out', onComplete: () => t.destroy() });
        },
      }],
      onComplete: () => { this.tweens.killTweensOf(face); face.destroy(); },
    });
  }

  /** Người đang làm ở mỗi tầng đứng trên đám mây nhỏ; tầng chưa có ai mà còn chỗ thì cắm bảng thuê. */
  private paintHelpers(time: number) {
    const s = store.shown, jobs = s.extra.helpers.jobs, free = !store.visiting && jobs.filter((j) => !j.done).length < helperRoom(s);
    const y0 = this.cameras.main.scrollY - 60, y1 = y0 + this.viewH + 140;
    for (const v of this.helpers) {
      const near = v.y > y0 && v.y < y1;
      v.box.setVisible(near);
      if (!near) continue;
      const job = jobs.find((j) => j.tier === v.tier), key = job ? `${job.who}|${job.done}` : free ? 'sign' : '';
      if (key !== v.key) {
        v.key = key;
        v.box.removeAll(true);
        if (job) {
          const t = `helper:${job.who}@${dpr}`;
          if (!this.textures.exists(t)) this.textures.addCanvas(t, drawHelper(job.who, 52 * dpr));
          v.box.add([this.art(0, 6, 'cloud-1', 76), this.add.image(0, 4, t).setOrigin(0.5, 1).setScale(1 / dpr)]);
          if (job.done && !store.visiting) v.box.add([this.add.circle(24, -50, 13, 0x2f8455).setStrokeStyle(2.5, 0xffffff), this.text(24, -50, '✓', 15, '#ffffff')]);
        } else if (key) {
          v.box.add([this.art(0, 6, 'cloud-1', 66).setAlpha(0.9), this.add.rectangle(0, -4, 5, 22, 0x8a5a30), this.add.graphics().fillStyle(0xffe9c4).lineStyle(2.5, 0x8a5a30).fillRoundedRect(-27, -40, 54, 30, 7).strokeRoundedRect(-27, -40, 54, 30, 7), this.text(0, -25, 'Thuê', 14, '#6b4320')]);
        }
      }
      if (!job) { v.box.x = v.home; continue; }
      const wave = this.calm || job.done ? 0 : time / 4200 + v.tier * 1.7; // xong ca thì đứng chờ
      v.box.x = v.home + Math.sin(wave) * v.span;
      const body = v.box.list[1] as Phaser.GameObjects.Image;
      if (wave) body.setFlipX(Math.cos(wave) < 0).setY(4 - Math.abs(Math.sin(time / 190)) * 5);
    }
  }

  /** Quà sự kiện bay qua trời, đứng yên theo màn hình. */
  private addGift(W: number) {
    this.gift = this.add.container(W * 0.8, 170, [
      this.add.circle(0, 0, 27, 0xffffff, 0.92).setStrokeStyle(3, 0xf2b632), this.text(0, 1, '', 30, '#fff', EMOJI),
    ]).setScrollFactor(0).setVisible(false);
  }
  private paintGift(time: number) {
    const g = this.gift!, now = store.now(), on = !store.visiting && canGift(store.shown, now);
    g.setVisible(on);
    if (!on) return;
    const face = g.list[1] as Phaser.GameObjects.Text, icon = EVENT_FACES[eventAt(now).kind as (typeof EVENTS.kinds)[number]];
    if (face.text !== icon) face.setText(icon);
    if (!this.calm) g.setPosition(this.viewW * (0.5 + 0.36 * Math.sin(time / 5200)), 176 + 14 * Math.sin(time / 900));
  }

  /** Độ đậm của từng buổi theo giờ chung; mây và kệ ngả màu theo. */
  private paintSky() {
    const w = skyMix(Date.now());
    const key = Math.round(w[0] * 60) + Math.round(w[1] * 60) * 100 + Math.round(w[2] * 60) * 1e4 + Math.round(w[3] * 60) * 1e6;
    if (key === this.night) return;
    this.night = key;
    let under = true;
    this.skies.forEach((img, i) => { img.setVisible(w[i] > 0); if (w[i] > 0) { img.setAlpha(under ? 1 : w[i]); under = false; } });
    if (w[3] > 0 && w[0] > 0) this.skies[0].setAlpha(1), this.skies[3].setAlpha(w[3]); // đêm sang bình minh: đêm nằm trên và mờ đi
    this.stars!.setAlpha(w[3]);
    const mix = (tint: number) => {
      let out = 0;
      for (const shift of [16, 8, 0]) {
        const v = PHASES.reduce((a, p, i) => a + w[i] * ((p.tint >> shift) & 255), 0);
        out |= Math.round((v * ((tint >> shift) & 255)) / 255) << shift;
      }
      return out;
    };
    this.clouds.forEach((c) => c.img.setTint(mix(0xffffff)));
    this.shelves.forEach((v) => v.img.setTint(mix(v.tint)));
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
    const px = Math.round(this.cell * 0.8 * dpr), key = `pot:${def}+${plus}@${px}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawPot(def, plus, px));
    return key;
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
    const bar = this.add.graphics();
    const time = this.text(0, 18, '', 12, '#ffffff');
    const drop = this.add.container(cell * 0.33, -h - (cell < 100 ? 16 : 30), [
      this.add.circle(0, 1.5, 16, 0x24587f, 0.35), this.add.circle(0, 0, 15, 0xffffff), this.add.image(0, 0, 'drop').setScale(0.92 / dpr),
    ]).setVisible(false);
    if (!this.calm) this.tweens.add({ targets: drop, y: drop.y - 4, duration: 700, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
    const box = this.add.container(x, y, [shadow, ghost, pot, plant, bar, time, drop]);
    this.slots.push({ x, y, w: cell, h: cell * 1.45, box, pot, ghost, plant, bar, time, drop, key: '' });
  }

  update(time: number, delta: number) {
    const same = store.shown.stats.startedAt === this.seen.stats.startedAt;
    if (!same) { this.rebuild(); this.goHome(); } // sang vườn khác
    this.seen = store.shown;
    this.paintSky();
    if (store.shown.tiers === this.builtTiers && store.shown.decor.join() !== this.builtDecor) this.rebuild();
    if (store.shown.tiers !== this.builtTiers) {
      const grew = store.shown.tiers > this.builtTiers;
      this.rebuild();
      if (grew) this.goTo(store.shown.tiers - 1); else this.goHome();
    }
    if (time - this.painted > 250) { this.painted = time; this.paintShop(); }
    this.paintGift(time);
    this.paintHelpers(time);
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
      const key = `${pot?.def}|${pot?.plus}|${slot.plant?.crop}|${stage}|${slot.plant?.watered}`;
      if (key !== v.key) {
        const look = `${slot.plant?.crop}|${stage}`; // tưới hay đập chậu thì cây không mọc lại từ đầu
        const grew = v.key !== '' && stage !== 'empty' && !v.key.includes(look);
        v.key = key;
        v.pot.setVisible(!!pot);
        v.ghost.setVisible(!pot && !store.visiting);
        if (pot) v.pot.setTexture(this.potTex(pot.def, pot.plus));
        v.drop.setVisible(!store.visiting && !!slot.plant && stage !== 'ready' && !slot.plant.watered);
        v.plant.setVisible(stage !== 'empty').setAngle(0);
        this.tweens.killTweensOf(v.plant);
        if (stage !== 'empty') {
          const name = plantArt(slot.plant!.crop, stage);
          v.plant.setTexture(this.tex(name, ((this.cell * 0.8) / POT_ART) * (name.startsWith('bush') ? BUSH_SCALE : PLANT_SCALE) * artSize(name).w)).setScale(1 / dpr);
          if (grew && !this.calm) {
            v.plant.setScale(0.5 / dpr);
            this.tweens.add({ targets: v.plant, scale: 1 / dpr, duration: 380, ease: 'Back.Out' });
          }
        }
      }
      if (stage === 'ready' && !this.calm) v.plant.setAngle(Math.sin(time / 260 + i) * 4);
      v.bar.clear();
      let left = '';
      if (slot.plant && stage !== 'ready') {
        const w = v.w * 0.66, p = plantProgress(slot.plant, now);
        v.bar.fillStyle(0x2f2745, 0.78).fillRoundedRect(-w / 2, 9, w, 18, 9);
        v.bar.fillStyle(slot.plant.watered ? 0x2f86c9 : 0x3f9d57, 1).fillRoundedRect(-w / 2 + 2, 11, Math.max(14, (w - 4) * p), 14, 7);
        left = short(slot.plant.readyAt - now);
      }
      if (v.time.text !== left) v.time.setText(left);
    });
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

export function startGarden(parent: HTMLElement) {
  const game = new Phaser.Game({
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
    game.scale.zoom = 1 / dpr; // resize ngay sau đây áp dụng luôn, setZoom sẽ dựng vườn thêm một lần thừa
    game.scale.resize(Math.round(innerWidth * dpr), Math.round(innerHeight * dpr));
  };
  const watch = () => matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => { fit(); watch(); }, { once: true });
  watch();
  addEventListener('resize', fit);
  return game;
}
