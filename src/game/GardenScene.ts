import * as Phaser from 'phaser';
import { decorDef, SLOTS_PER_TIER, TIERS } from '../core/config';
import { findPot, plantProgress, plantStage } from '../core/game';
import { bus, store, type Events } from '../store';
import { PHASES, artSize, drawArt, drawCan, drawDrop, drawPot, drawShelf, drawSky, plantArt, skyMix } from './art';

export const dpr = Math.min(3, window.devicePixelRatio || 1);
const FONT = '"Nunito Variable", system-ui, sans-serif';
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const TOP = 130;    // chừa chỗ cho thanh trên
const HEAD = 100;   // tên tầng và cây trang trí, tính từ dưới mép kệ của tầng trên
const BOTTOM = 170; // chừa chỗ cho thanh dưới và nút nhanh
const TAP_SLOP = 8;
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
  private seen = store.shown;
  private skies: Phaser.GameObjects.Image[] = [];
  private stars: Phaser.GameObjects.Container | null = null;
  private shelves: { img: Phaser.GameObjects.Image; y: number; h: number; tint: number }[] = [];
  private night = -1;
  private cell = 0;
  private velocity = 0;
  private drag: { y: number; scroll: number; moved: boolean; lastY: number; lastT: number } | null = null;
  private glide: Phaser.Tweens.Tween | null = null;
  private off: (() => void)[] = [];
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() { super('garden'); }

  create() {
    this.textures.addCanvas('can', drawCan(52 * dpr));
    this.textures.addCanvas('drop', drawDrop(24 * dpr));
    this.build();
    this.scrollTo(this.maxScroll);
    this.scale.on('resize', () => this.rebuild());

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.glide?.stop();
      this.velocity = 0;
      const y = p.y / dpr;
      this.drag = { y, scroll: this.cameras.main.scrollY, moved: false, lastY: y, lastT: p.time };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const y = p.y / dpr;
      if (this.drag) {
        if (Math.abs(y - this.drag.y) > TAP_SLOP) this.drag.moved = true;
        if (!this.drag.moved) return;
        this.scrollTo(this.drag.scroll + this.drag.y - y);
        const dt = Math.max(1, p.time - this.drag.lastT);
        this.velocity = (this.drag.lastY - y) / dt;
        this.drag.lastY = y; this.drag.lastT = p.time;
      } else {
        const { x, y: wy } = this.world(p);
        this.input.setDefaultCursor(this.hit(x, wy) === null ? 'default' : 'pointer');
      }
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      this.drag = null;
      if (!d || d.moved) return;
      this.velocity = 0;
      const { x, y } = this.world(p);
      const h = this.hit(x, y);
      if (h === 'tier') bus.emit('tier', undefined);
      else if (h !== null && !store.visiting && this.onDrop(h, x, y)) bus.emit('water', h);
      else if (h !== null) bus.emit('slot', h);
    });
    this.input.on('pointerupoutside', () => { this.drag = null; });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      this.glide?.stop();
      this.velocity = 0;
      this.scrollTo(this.cameras.main.scrollY + dy * 0.8);
    });

    this.off.push(
      bus.on('fx', (fx) => this.effect(fx)),
      bus.on('watering', (slots) => slots.forEach((ix, n) => this.time.delayedCall(n * 70, () => this.pour(ix)))),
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

  private goTo(tier: number) {
    const y = Phaser.Math.Clamp(this.tierTop[tier] - 100, 0, this.maxScroll);
    this.velocity = 0;
    if (this.calm) return this.scrollTo(y);
    this.glide = this.tweens.add({ targets: this.cameras.main, scrollY: y, duration: 650, ease: 'Cubic.InOut' });
  }

  /** Chạm vào nút giọt nước, vùng chạm rộng hơn hình cho dễ bấm. */
  private onDrop(ix: number, x: number, y: number) {
    const v = this.slots[ix];
    return v.drop.visible && Math.hypot(x - v.x - v.drop.x, y - v.y - v.drop.y) < 25;
  }

  private hit(x: number, y: number): number | 'tier' | null {
    const i = this.slots.findIndex((s) => Math.abs(x - s.x) < s.w / 2 && y > s.y - s.h && y < s.y + 24);
    if (i >= 0) return i;
    const open = store.shown.tiers;
    if (!store.visiting && open < TIERS.length && y > this.tierTop[open] && y < this.tierTop[open - 1]) return 'tier';
    return null;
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
    this.children.removeAll(true);
    this.slots = []; this.clouds = []; this.tierTop = []; this.skies = []; this.shelves = []; this.night = -1;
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
    this.worldH = Math.max(H, TOP + BOTTOM + tierH * shown);
    const base = this.worldH - BOTTOM;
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
    this.paintSky();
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
    const key = `vine@${Math.round(w)}x${Math.round(bottom - top)}`;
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
    if (!same) { this.rebuild(); this.scrollTo(this.maxScroll); } // sang vườn khác
    this.seen = store.shown;
    this.paintSky();
    if (store.shown.tiers === this.builtTiers && store.shown.decor.join() !== this.builtDecor) this.rebuild();
    if (store.shown.tiers !== this.builtTiers) {
      const grew = store.shown.tiers > this.builtTiers;
      this.rebuild();
      if (grew) this.goTo(store.shown.tiers - 1); else this.scrollTo(this.maxScroll);
    }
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
      const near = v.y > y0 && v.y < y1; // tầng ngoài màn hình thì khỏi vẽ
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
      const img = this.art(v.x - 16, t.y, icon, 30);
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
    scale: { mode: Phaser.Scale.NONE, width: innerWidth * dpr, height: innerHeight * dpr, zoom: 1 / dpr },
    banner: false,
    audio: { noAudio: true },
    scene: GardenScene,
  });
  addEventListener('resize', () => game.scale.resize(innerWidth * dpr, innerHeight * dpr));
  return game;
}
