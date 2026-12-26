// Người chơi ảo chơi bằng đúng luật trong game.ts, để đo cân bằng dài hạn.
import { COMMON_POT_PRICE, CROPS, ENHANCE, FUSE_FEE, MAX_PLUS, POTS, TIERS, potDef } from './config';
import * as G from './game';

const MIN = 60_000;
/** Giả định theo plan 1.2 cho các hệ thống chưa có trong M0. */
export const ASSUME = {
  dailyGold: 150, dailyDust: 5,
  orderBonus: 1.12, // khoảng 40% nông sản bán qua đơn hàng giá 130%
  decor: [500, 1000, 2000, 4000, 7000, 11000, 15000, 20000],
};

export interface Profile { name: string; gaps: number[]; active: number }
export const PROFILES: Profile[] = [
  { name: 'Ít (2 x 5 phút)', gaps: [600, 830], active: 5 },
  { name: 'Đều (3 x 8 phút)', gaps: [300, 360, 756], active: 8 },
  { name: 'Nhiều (4 x 60 phút)', gaps: [180, 180, 240, 600], active: 60 },
];
/** Bộ chậu cơ bản: mọi mẫu Thường và Tốt. */
const BASIC = POTS.filter((p) => p.rarity <= 1).length;

function lcg(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; }

export type Mark = 'tier2' | 'tier3' | 'basic' | 'seven1' | 'seven3' | 'goalA' | 'album' | 'seven18';
export interface Day { gold: number; goldIn: number; dustHarvest: number; dustIn: number; level: number }

export function simulate({ gaps, active }: Profile, days: number, seed: number, saveForGoal = true) {
  const rng = lcg(seed);
  const s = G.newGame(0);
  let now = 0, day = 1, decor = 0, goldIn = 0, dustHarvest = 0, dustOther = 0;
  const mark: Partial<Record<Mark, number>> = {};
  const hit = (k: Mark) => { mark[k] ??= day; };
  const free = () => s.pots.filter((p) => G.isFree(s, p));
  const score = (p: G.Pot) => p.plus * 0.05 + potDef(p.def).rarity * 0.07; // gần bằng bonus thật
  const basicDone = () => s.discovered.filter((d) => potDef(d).rarity <= 1).length === BASIC;
  const maxed = () => s.pots.filter((p) => p.plus === MAX_PLUS).length;

  const collect = () => {
    s.slots.forEach((_, i) => { const r = G.harvest(s, i, now, rng); if (r.ok) dustHarvest += r.dust; });
    for (const [c, n] of Object.entries(s.produce)) if (n) {
      const r = G.sell(s, c, n);
      if (r.ok) { const extra = Math.floor(r.gold * (ASSUME.orderBonus - 1)); s.gold += extra; goldIn += r.gold + extra; }
    }
  };
  const arrange = () => s.slots.forEach((slot, i) => { // đưa chậu tốt nhất vào ô chưa có cây
    if (slot.plant) return;
    const best = free().sort((a, b) => score(b) - score(a))[0];
    const cur = G.findPot(s, slot.pot);
    if (!best || (cur && score(best) <= score(cur))) return;
    if (cur && best.plus === 0 && potDef(best.def).rarity < 3) return; // chậu +0 để dành ghép tiếp
    if (cur) G.removePot(s, i);
    G.placePot(s, i, best.id);
  });
  const spare = () => { // để dành tiền mở tầng khi gần đủ cấp
    const next = TIERS[s.tiers];
    return s.gold - (next && s.level >= next.level - 2 ? next.gold * 0.8 : 300);
  };
  const fuseTowards = (done: () => boolean) => {
    for (let i = 0; i < 6 && !done(); i++) {
      let fused = false;
      for (const r of [2, 1, 0]) {
        const f = free().filter((p) => potDef(p.def).rarity === r && p.plus === 0);
        const pair = f.flatMap((a) => f.filter((b) => b.id > a.id && b.def === a.def).map((b) => [a, b]))[0];
        if (pair && spare() < FUSE_FEE[r]) return; // có cặp bậc cao thì để dành tiền
        if (pair) { G.fuse(s, pair[0].id, pair[1].id, rng); fused = true; break; }
      }
      if (!fused) { if (spare() < 2 * COMMON_POT_PRICE + FUSE_FEE[0]) break; G.buyPot(s, 'clay'); G.buyPot(s, 'clay'); }
    }
  };
  const enhanceTowards = (done: () => boolean) => {
    for (let i = 0; i < 40 && !done(); i++) { // mọi chậu lên +3 trước, rồi dồn vào từng chậu
      const placed = s.slots.map((x) => G.findPot(s, x.pot)).filter((p): p is G.Pot => !!p && p.plus < MAX_PLUS);
      const low = placed.filter((p) => p.plus < 3);
      const p = (low.length ? low : placed).sort((a, b) => score(b) - score(a))[0];
      if (!p || spare() < ENHANCE[p.plus].gold) break;
      if (s.dust < ENHANCE[p.plus].dust) { // thiếu Bụi Mây: mua chậu Thường để tái chế khi dư Gold
        if (spare() < ENHANCE[p.plus].gold + 2000) break;
        G.buyPot(s, 'clay');
        const r = G.recycle(s, s.pots.at(-1)!.id);
        if (r.ok) dustOther += r.dust;
        continue;
      }
      G.enhance(s, p.id, rng);
    }
  };
  const spend = () => {
    arrange();
    while (s.slots.some((x) => x.pot === null) && s.gold >= COMMON_POT_PRICE + 60) { G.buyPot(s, 'clay'); arrange(); }
    if (G.unlockTier(s).ok) hit(`tier${s.tiers}` as Mark);
    const album = () => s.discovered.length === POTS.length;
    fuseTowards(basicDone);
    if (saveForGoal) { enhanceTowards(() => maxed() >= 3); if (maxed() >= 3) fuseTowards(album); }
    else fuseTowards(album);
    if (maxed() < 3 || album()) enhanceTowards(() => false);
    if (basicDone()) hit('basic');
    if (album()) hit('album');
    if (maxed() >= 1) hit('seven1');
    if (maxed() >= 3) hit('seven3');
    if (maxed() >= 18) hit('seven18');
    if (mark.tier3 && mark.basic && mark.seven3) hit('goalA');
    while (decor < ASSUME.decor.length && mark.goalA && spare() > ASSUME.decor[decor] * 1.5) s.gold -= ASSUME.decor[decor++];
  };
  const plant = (limit: number, perMinute: boolean) => {
    const value = (c: (typeof CROPS)[number]) => (c.price - c.seed) / (perMinute ? c.minutes : 1);
    const c = CROPS.filter((x) => G.cropUnlocked(s, x.id) && x.minutes <= limit).sort((a, b) => value(b) - value(a))[0];
    if (c) s.slots.forEach((_, i) => G.plantCrop(s, i, c.id, now));
  };

  const at: Record<number, Day> = {};
  for (; day <= days; day++) {
    s.gold += ASSUME.dailyGold; goldIn += ASSUME.dailyGold;
    s.dust += ASSUME.dailyDust; dustOther += ASSUME.dailyDust;
    for (const gap of gaps) {
      for (let m = 0; m < active; m++, now += MIN) { collect(); spend(); plant(active - m, true); }
      collect(); spend(); plant(gap, false);
      now += gap * MIN;
    }
    at[day] = { gold: s.gold, goldIn, dustHarvest, dustIn: dustHarvest + dustOther, level: s.level };
  }
  return { mark, at };
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

export function report(p: Profile, days = 60, runs = p.active > 30 ? 3 : 9, saveForGoal = true) {
  const all = Array.from({ length: runs }, (_, i) => simulate(p, days, i + 1, saveForGoal));
  const when = (k: Mark) => median(all.map((r) => r.mark[k] ?? Infinity));
  const day = (d: number, k: keyof Day) => median(all.map((r) => r.at[d]?.[k] ?? 0));
  return {
    name: p.name,
    tier2: when('tier2'), tier3: when('tier3'), basic: when('basic'), seven1: when('seven1'), seven3: when('seven3'),
    goalA: when('goalA'), album: when('album'), seven18: when('seven18'),
    in7: day(7, 'goldIn'), in30: day(30, 'goldIn'), left30: day(30, 'gold'),
    dustHarvest30: day(30, 'dustHarvest'), dust30: day(30, 'dustIn'), level30: day(30, 'level'),
  };
}
