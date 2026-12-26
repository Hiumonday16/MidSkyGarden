import * as Phaser from 'phaser';
import { decorDef, SLOTS_PER_TIER, TIERS } from '../core/config';
import { findPot, plantProgress, plantStage } from '../core/game';
import { bus, store, type Events } from '../store';
import { artSize, drawArt, drawBackdrop, drawCan, drawDrop, drawShelf, drawSky } from './art';

export const dpr = Math.min(3, window.devicePixelRatio || 1);
const FONT = '"Nunito Variable", system-ui, sans-serif';
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const TOP = 244;    // chừa chỗ cho thanh trên và đỉnh mây
const HEAD = 104;   // tên tầng và hai món trang trí
const BOTTOM = 170; // chừa chỗ cho thanh dưới và nút nhanh
const TAP_SLOP = 8;
const POT_ART = 270;       // bề rộng một chậu trong hình gốc
const PLANT_SCALE = 1.7;   // cây trong hình gốc nhỏ hơn chậu
/** Chỗ của từng món trang trí: lệch ngang so với giữa vườn (theo nửa bề rộng), và nằm trên đỉnh mây hay cạnh tên tầng. */
const DECOR_AT: Record<string, { x: number; summit?: boolean }> = {
  rose: { x: -0.74 }, violet: { x: 0.74 }, hydrangea: { x: -0.74 }, meadow: { x: 0.74 }, orange: { x: -0.74 }, apple: { x: 0.74 },
  daisy: { x: -0.42, summit: true }, sakura: { x: 0.42, summit: true },
};

/** Thời gian còn lại, viết ngắn cho vừa thanh tiến độ. */
function short(gameMs: number) {
  const sec = Math.ceil(gameMs / store.state.clock.speed / 1000);
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  return `${Math.floor(sec / 3600)}g ${Math.floor((sec % 3600) / 60)}p`;
}

interface SlotView {
  x: number; y: number; w: number; h: number;
  box: Phaser.GameObjects.Container;
  pot: Phaser.GameObjects.Image;
  ghost: Phaser.GameObjects.Text;
  plus: Phaser.GameObjects.Text;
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
      else if (h !== null && this.onDrop(h, x, y)) bus.emit('water', h);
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
      bus.on('toTier', (t) => { if (store.state.decor.join() !== this.builtDecor) this.rebuild(); this.goTo(t); }), // vẽ lại trước vì vẽ lại sẽ dừng cuộn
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
    const y = Phaser.Math.Clamp(this.tierTop[tier] - (tier === TIERS.length - 1 ? 204 : 100), 0, this.maxScroll);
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
    const open = store.state.tiers;
    if (open < TIERS.length && y > this.tierTop[open] && y < this.tierTop[open - 1]) return 'tier';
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
    this.slots = []; this.clouds = []; this.tierTop = [];
    const s = store.state;
    this.builtTiers = s.tiers;
    this.builtDecor = s.decor.join();
    const W = this.viewW;
    const cam = this.cameras.main;
    cam.setOrigin(0, 0).setZoom(dpr);

    const blockW = Math.min(W - 16, 820);
    const cols = blockW < 600 ? 3 : 6;
    const rows = SLOTS_PER_TIER / cols;
    const cell = this.cell = Math.min((blockW - 24) / cols, 128);
    const rowH = cell * 1.5;
    const shelfK = Math.max(blockW / artSize('shelf').w, 0.52);
    const tierH = HEAD + rows * (rowH + 30);
    this.worldH = Math.max(this.viewH, TOP + BOTTOM + tierH * TIERS.length);
    const base = this.worldH - BOTTOM;
    TIERS.forEach((_, t) => { this.tierTop[t] = base - tierH * (t + 1); });

    this.canvasTexture('sky', drawSky(this.worldH, this.tierTop, tierH));
    this.add.image(0, 0, 'sky').setOrigin(0).setDisplaySize(W, this.worldH);
    const rnd = new Phaser.Math.RandomDataGenerator(['vuon']);
    for (let i = 0; i < 40; i++) {
      const star = this.add.circle(rnd.between(0, W), rnd.between(0, this.tierTop[2] + tierH * 0.7), rnd.realInRange(0.8, 2), 0xfff3cf, rnd.realInRange(0.4, 0.95));
      if (!this.calm && i % 3 === 0) this.tweens.add({ targets: star, alpha: 0.15, duration: rnd.between(1200, 2600), yoyo: true, repeat: -1 });
    }
    const paintH = Math.min(tierH + 130, Math.max(330, W * 0.49));
    TIERS.forEach((_, t) => {
      this.canvasTexture(`paint-${t}`, drawBackdrop(t, W * dpr, paintH * dpr));
      this.add.image(0, this.tierTop[t] - 60, `paint-${t}`).setOrigin(0).setDisplaySize(W, paintH);
    });
    for (let i = 0; i < 9; i++) {
      const y = rnd.between(60, this.worldH - 60), night = y < this.tierTop[1];
      const w = rnd.between(90, 190);
      const img = this.art(rnd.between(0, W), y, `cloud-${i % 5}`, w).setAlpha(night ? 0.22 : 0.6);
      if (night) img.setTint(0x9f9ae0);
      this.clouds.push({ img, v: rnd.realInRange(3, 9) });
    }

    const tints = [0xffffff, 0xffe3d2, 0xb9b4ee];
    TIERS.forEach((tier, t) => {
      const open = t < s.tiers;
      const top = this.tierTop[t];
      this.canvasTexture(`shelf-${t}`, drawShelf(blockW, shelfK, dpr));
      for (const id of s.decor) if (decorDef(id).tier === t + 1) this.addDecor(id, W / 2, blockW / 2, top);
      const label = this.text(W / 2, top + 40, `Tầng ${t + 1}\n${tier.name}`, 17, '#ffffff').setStroke('#4a3b5c', 5).setAlign('center');
      if (!open) label.setAlpha(0.85);
      for (let r = 0; r < rows; r++) {
        const y = top + HEAD - 10 + (r + 1) * rowH + r * 30;
        this.add.image(W / 2, y - 25 * shelfK, `shelf-${t}`).setOrigin(0.5, 0).setDisplaySize(blockW, artSize('shelf').h * shelfK)
          .setTint(tints[t]).setAlpha(open ? 1 : 0.5);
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
    });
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

  private addDecor(id: string, cx: number, half: number, top: number) {
    const at = DECOR_AT[id], name = `decor-${id}`;
    const x = cx + at.x * half * (at.summit && half > 250 ? 0.4 : 1), y = at.summit ? top - 28 : top + 84;
    const tree = artSize(name).h > 170;
    const w = (tree ? 104 : 92) * (at.summit ? 1.2 : 1) * (half > 250 ? 1.15 : 1);
    this.art(x, y + 4, 'cloud-1', w * 1.35);
    const img = this.art(x, y, name, w).setOrigin(0.5, 1);
    if (!this.calm) this.tweens.add({ targets: img, angle: { from: -1.2, to: 1.2 }, duration: 2600, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
  }

  private canvasTexture(key: string, cv: HTMLCanvasElement) {
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, cv);
  }

  private addSlot(x: number, y: number, cell: number) {
    const w = cell * 0.8, h = w * 0.92;
    const shadow = this.add.ellipse(0, 1, w * 0.72, 10, 0x1f4d1c, 0.28);
    const pot = this.add.image(0, 4, this.tex('pot-clay', w)).setOrigin(0.5, 1).setScale(1 / dpr);
    const ghost = this.text(0, -22, '+', 34, '#ffffff').setStroke('#4a3b5c', 5);
    const plant = this.add.image(0, 4 - h * 0.74, 'drop').setOrigin(0.5, 1).setVisible(false);
    const plus = this.text(w * 0.4, -10, '', 15, '#ffffff').setStroke('#b4581f', 5);
    const bar = this.add.graphics();
    const time = this.text(0, 18, '', 12, '#ffffff');
    const drop = this.add.container(cell * 0.33, -h - 30, [
      this.add.circle(0, 1.5, 16, 0x24587f, 0.35), this.add.circle(0, 0, 15, 0xffffff), this.add.image(0, 0, 'drop').setScale(0.92 / dpr),
    ]).setVisible(false);
    if (!this.calm) this.tweens.add({ targets: drop, y: drop.y - 4, duration: 700, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
    const box = this.add.container(x, y, [shadow, ghost, pot, plant, plus, bar, time, drop]);
    this.slots.push({ x, y, w: cell, h: cell * 1.45, box, pot, ghost, plus, plant, bar, time, drop, key: '' });
  }

  update(time: number, delta: number) {
    if (store.state.tiers === this.builtTiers && store.state.decor.join() !== this.builtDecor) this.rebuild();
    if (store.state.tiers !== this.builtTiers) {
      const grew = store.state.tiers > this.builtTiers;
      this.rebuild();
      if (grew) this.goTo(store.state.tiers - 1); else this.scrollTo(this.maxScroll);
    }
    if (!this.drag && Math.abs(this.velocity) > 0.02) {
      this.scrollTo(this.cameras.main.scrollY + this.velocity * delta);
      this.velocity *= Math.pow(0.95, delta / 16);
    }
    if (!this.calm) for (const c of this.clouds) {
      c.img.x += (c.v * delta) / 1000;
      if (c.img.x > this.viewW + 140) c.img.x = -140;
    }

    const s = store.state, now = store.now();
    this.slots.forEach((v, i) => {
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
        v.ghost.setVisible(!pot);
        if (pot) v.pot.setTexture(this.tex(`pot-${pot.def}`, (this.cell * 0.8 * artSize(`pot-${pot.def}`).w) / POT_ART));
        v.plus.setText(pot?.plus ? `+${pot.plus}` : '');
        v.drop.setVisible(!!slot.plant && stage !== 'ready' && !slot.plant.watered);
        v.plant.setVisible(stage !== 'empty').setAngle(0);
        this.tweens.killTweensOf(v.plant);
        if (stage !== 'empty') {
          const name = `${slot.plant!.crop}-${stage}`;
          v.plant.setTexture(this.tex(name, ((this.cell * 0.8) / POT_ART) * PLANT_SCALE * artSize(name).w)).setScale(1 / dpr);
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
    if (!v) return;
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
