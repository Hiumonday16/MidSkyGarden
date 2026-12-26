import * as Phaser from 'phaser';
import { cropDef, POTS, potDef, SLOTS_PER_TIER, TIERS } from '../core/config';
import { findPot, plantProgress, plantStage } from '../core/game';
import { bus, store } from '../store';
import { drawCloud, drawPot, drawShelf, drawSky } from './art';

export const dpr = Math.min(3, window.devicePixelRatio || 1);
const FONT = '"Nunito Variable", system-ui, sans-serif';
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const TOP = 96;     // chừa chỗ cho thanh trên
const BOTTOM = 170; // chừa chỗ cho thanh dưới và nút nhanh
const TAP_SLOP = 8;

interface SlotView {
  x: number; y: number; w: number; h: number;
  box: Phaser.GameObjects.Container;
  pot: Phaser.GameObjects.Image;
  ghost: Phaser.GameObjects.Text;
  plus: Phaser.GameObjects.Text;
  plant: Phaser.GameObjects.Text;
  bar: Phaser.GameObjects.Graphics;
  key: string;
}

export class GardenScene extends Phaser.Scene {
  private slots: SlotView[] = [];
  private clouds: { img: Phaser.GameObjects.Image; v: number }[] = [];
  private tierTop: number[] = [];
  private worldH = 0;
  private builtTiers = 0;
  private velocity = 0;
  private drag: { y: number; scroll: number; moved: boolean; lastY: number; lastT: number } | null = null;
  private glide: Phaser.Tweens.Tween | null = null;
  private off: (() => void)[] = [];
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() { super('garden'); }

  create() {
    POTS.forEach((p) => this.textures.addCanvas(`pot-${p.id}`, drawPot(p)));
    this.textures.addCanvas('cloud', drawCloud());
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
      else if (h !== null) bus.emit('slot', h);
    });
    this.input.on('pointerupoutside', () => { this.drag = null; });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      this.glide?.stop();
      this.velocity = 0;
      this.scrollTo(this.cameras.main.scrollY + dy * 0.8);
    });

    this.off.push(
      bus.on('fx', ({ slot, text, burst }) => this.effect(slot, text, burst)),
      bus.on('toTier', (t) => this.goTo(t)),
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
    const y = Phaser.Math.Clamp(this.tierTop[tier] - TOP, 0, this.maxScroll);
    this.velocity = 0;
    if (this.calm) return this.scrollTo(y);
    this.glide = this.tweens.add({ targets: this.cameras.main, scrollY: y, duration: 900, ease: 'Cubic.InOut' });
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
    const W = this.viewW;
    const cam = this.cameras.main;
    cam.setOrigin(0, 0).setZoom(dpr);

    const blockW = Math.min(W - 16, 820);
    const cols = blockW < 600 ? 3 : 6;
    const rows = SLOTS_PER_TIER / cols;
    const cell = Math.min((blockW - 24) / cols, 128);
    const rowH = cell * 1.5;
    const shelfH = 58;
    const tierH = 74 + rows * (rowH + 26);
    this.worldH = Math.max(this.viewH, TOP + BOTTOM + tierH * TIERS.length);
    const base = this.worldH - BOTTOM;
    TIERS.forEach((_, t) => { this.tierTop[t] = base - tierH * (t + 1); });

    this.canvasTexture('sky', drawSky(this.worldH));
    this.add.image(0, 0, 'sky').setOrigin(0).setDisplaySize(W, this.worldH);
    const rnd = new Phaser.Math.RandomDataGenerator(['vuon']);
    for (let i = 0; i < 46; i++) {
      const star = this.add.circle(rnd.between(0, W), rnd.between(0, this.worldH * 0.3), rnd.realInRange(0.8, 2), 0xfff3cf, rnd.realInRange(0.4, 0.95));
      if (!this.calm && i % 3 === 0) this.tweens.add({ targets: star, alpha: 0.15, duration: rnd.between(1200, 2600), yoyo: true, repeat: -1 });
    }
    for (let i = 0; i < 12; i++) {
      const y = rnd.between(40, this.worldH - 60);
      const img = this.add.image(rnd.between(0, W), y, 'cloud')
        .setAlpha(y < this.worldH * 0.36 ? 0.12 : 0.42).setScale(rnd.realInRange(0.4, 1));
      this.clouds.push({ img, v: rnd.realInRange(3, 9) });
    }

    const tints = ['#cfe6f5', '#f6cdbd', '#a9a3d6'];
    TIERS.forEach((tier, t) => {
      const open = t < s.tiers;
      const top = this.tierTop[t];
      this.canvasTexture(`shelf-${t}`, drawShelf(blockW, shelfH, tints[t], dpr));
      const label = this.text(W / 2, top + 34, `Tầng ${t + 1} · ${tier.name}`, 17, t ? '#fff6dc' : '#4a3b5c');
      if (t) label.setStroke('#4a3b5c', 4);
      if (!open) label.setAlpha(0.8);
      for (let r = 0; r < rows; r++) {
        const y = top + 62 + (r + 1) * rowH + r * 26;
        this.add.image(W / 2, y - 16, `shelf-${t}`).setOrigin(0.5, 0).setDisplaySize(blockW, shelfH).setAlpha(open ? 1 : 0.45);
        if (!open) continue;
        for (let c = 0; c < cols; c++) this.addSlot(W / 2 + (c - (cols - 1) / 2) * cell, y, cell);
      }
      if (!open) {
        const cy = top + 62 + rowH * 0.42;
        const next = t === s.tiers;
        this.text(W / 2, cy - 20, next ? '☁️🔒' : '☁️', 40, '#fff', EMOJI).setAlpha(next ? 1 : 0.5);
        if (next) {
          this.text(W / 2, cy + 26, `Cấp ${tier.level} · ${tier.gold.toLocaleString('vi-VN')} Gold`, 17, t === 2 ? '#fff6dc' : '#4a3b5c');
          this.text(W / 2, cy + 50, 'Chạm để mở tầng', 14, t === 2 ? '#fff6dc' : '#4a3b5c').setAlpha(0.85);
        }
      }
    });
  }

  private canvasTexture(key: string, cv: HTMLCanvasElement) {
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, cv);
  }

  private addSlot(x: number, y: number, cell: number) {
    const size = cell * 0.78;
    const shadow = this.add.ellipse(0, 1, size * 0.72, 9, 0x54607a, 0.18);
    const pot = this.add.image(0, 5, 'pot-clay').setOrigin(0.5, 1).setDisplaySize(size, size);
    const ghost = this.text(0, -22, '+', 34, '#8fa3b5');
    const plant = this.text(0, -size * 0.6, '', cell * 0.4, '#fff', EMOJI).setOrigin(0.5, 1);
    const plus = this.text(size * 0.36, -8, '', 14, '#ffffff').setStroke('#b4581f', 5);
    const bar = this.add.graphics();
    const box = this.add.container(x, y, [shadow, ghost, plant, pot, plus, bar]);
    this.slots.push({ x, y, w: cell, h: cell * 1.45, box, pot, ghost, plus, plant, bar, key: '' });
  }

  update(time: number, delta: number) {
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
        const grew = v.key !== '' && stage !== 'empty';
        v.key = key;
        v.pot.setVisible(!!pot);
        v.ghost.setVisible(!pot);
        if (pot) v.pot.setTexture(`pot-${potDef(pot.def).id}`);
        v.plus.setText(pot?.plus ? `+${pot.plus}` : '');
        v.plant.setText(stage === 'empty' ? '' : stage === 'sprout' ? '🌱' : stage === 'young' ? '🌿' : cropDef(slot.plant!.crop).icon);
        v.plant.setAlpha(stage === 'budding' ? 0.85 : 1).setAngle(0);
        const target = { sprout: 0.62, young: 0.85, budding: 0.72, ready: 1.12, empty: 1 }[stage];
        this.tweens.killTweensOf(v.plant);
        if (grew && !this.calm) {
          v.plant.setScale(target * 0.5);
          this.tweens.add({ targets: v.plant, scale: target, duration: 380, ease: 'Back.Out' });
        } else v.plant.setScale(target);
      }
      if (stage === 'ready' && !this.calm) v.plant.setAngle(Math.sin(time / 260 + i) * 7);
      v.bar.clear();
      if (slot.plant && stage !== 'ready') {
        const w = v.w * 0.56, p = plantProgress(slot.plant, now);
        v.bar.fillStyle(0x3b3355, 0.28).fillRoundedRect(-w / 2, 13, w, 7, 3.5);
        v.bar.fillStyle(slot.plant.watered ? 0x58b4e8 : 0x67c06f, 1).fillRoundedRect(-w / 2, 13, Math.max(7, w * p), 7, 3.5);
      }
    });
  }

  private effect(slot: number, text: string, burst?: string) {
    const v = this.slots[slot];
    if (!v) return;
    const t = this.text(v.x, v.y - v.h * 0.7, text, 19, '#ffffff').setStroke('#4a3b5c', 5);
    this.tweens.add({ targets: t, y: t.y - 46, alpha: { from: 1, to: 0 }, duration: 1100, ease: 'Cubic.Out', onComplete: () => t.destroy() });
    if (!burst || this.calm) return;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, e = this.text(v.x, v.y - v.h * 0.55, burst, 13, '#fff', EMOJI);
      this.tweens.add({ targets: e, x: v.x + Math.cos(a) * 44, y: e.y + Math.sin(a) * 34, alpha: 0, duration: 650, ease: 'Quad.Out', onComplete: () => e.destroy() });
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
