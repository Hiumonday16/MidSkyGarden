// Người chơi ảo để đo cân bằng. Không có trong bản phát hành.
// Các con số chọn sao cho mỗi nhóm luôn còn việc để làm và Gold không bị ứ.
import { ACHIEVEMENTS, ALBUMS, COMMON_POT_PRICE, CROPS, DECOR, ENHANCE, FORGE, FUSE_FEE, GROUND, HELP, MAX_PLUS, POTS, cropDef, helperDef, potDef } from './config';
import * as G from './game';

const MIN = 60_000;
export interface Profile { name: string; /** Phút nghỉ sau mỗi lượt chơi. */ gaps: number[]; /** Phút chơi mỗi lượt. */ active: number; /** Có thuê người làm trước khi nghỉ hay không. */ helpers?: string[] }
export const PROFILES: Profile[] = [
  { name: 'Ít (2 x 5 phút)', gaps: [660, 770], active: 5 },
  { name: 'Đều (3 x 8 phút)', gaps: [300, 360, 756], active: 8 },
  { name: 'Nhiều (4 x 60 phút)', gaps: [120, 180, 240, 660], active: 60 },
];

function lcg(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; }

export interface Day { tiers: number; level: number; gold: number; goldIn: number; dustIn: number; best: number; avgPlus: number; album: number; delivered: number; /** Phần thu từ quầy hàng. */ tips: number; /** Tiền hàng còn nằm trên quầy lúc hết ngày. */ stocked: number; gems: number }

export function simulate({ gaps, active, helpers = [] }: Profile, days: number, seed: number, /** Quà nhận lúc mới vào, để thử mã quà. */ gift?: (s: G.GameState) => void) {
  const rng = lcg(seed);
  const s = G.newGame(0);
  gift?.(s);
  let now = 0, day = 1, goldIn = 0, dustIn = 0, counted = 0, budget = 0, tips = 0;
  const free = () => { const used = new Set([...s.slots.map((x) => x.pot), ...s.extra.shop.stands]); return s.pots.filter((p) => !p.locked && !used.has(p.id)); };
  const placed = () => { const by = new Map(s.pots.map((p) => [p.id, p])); return s.slots.flatMap((x) => (x.pot === null ? [] : [by.get(x.pot)!])); };
  const spare = () => Math.min(s.gold - 300, budget); // 40% thu nhập dành cho chậu, phần còn lại để mở tầng
  const paying = (job: () => unknown) => { const g = s.gold; job(); budget -= g - s.gold; };

  const collect = () => {
    G.tick(s, now, rng);
    s.slots.forEach((x, i) => { if (x.plant && now >= x.plant.readyAt) { const r = G.harvest(s, i, now, rng); if (r.ok) dustIn += r.dust; } });
    for (const o of [...s.orders]) { const r = G.deliver(s, o.id, now, rng); if (r.ok) { goldIn += r.gold; dustIn += r.dust; } }
    for (const q of G.questsOf(s.daily.day)) { const r = G.claim(s, q.id, rng); if (r.ok) { goldIn += r.gold; dustIn += r.dust; } }
    for (const r of [G.openChest(s, rng), G.openWeek(s, rng)]) if (r.ok) { goldIn += r.gold; dustIn += r.dust; }
    for (let i = 0; i < 5; i++) G.tidyUp(s, i);
    const w: Record<string, number> = {};
    for (const o of s.orders) for (const x of o.items) w[x.crop] = (w[x.crop] ?? 0) + x.n;
    const t = G.greet(s, now);
    if (t.ok) tips += t.gold;
    for (const r of [t.ok ? { ...t, dust: 0 } : t, G.checkIn(s, rng), G.takeGift(s, now, rng), ...ACHIEVEMENTS.map((a) => G.achieve(s, a.id, rng)), ...ALBUMS.map((a) => G.claimAlbum(s, a.id, rng))]) if (r.ok) { goldIn += r.gold; dustIn += r.dust; }
    s.extra.shop.shelves.forEach((x, i) => { const m = Object.keys(s.produce).find((c) => c.includes('.') && s.produce[c] > 0); if (!x && m) G.setShelf(s, i, m, now); });
    for (const [c, n] of Object.entries(s.produce)) if (n > (w[c] ?? 0)) G.stock(s, c, n - (w[c] ?? 0), now);
  };
  const spend = () => {
    while (G.wish(s, 'gem', 10, rng).ok);
    while (G.wish(s, 'gem', 1, rng, true).ok);
    while (G.wish(s, 'gold', 1, rng, true).ok);
    for (const p of s.pots) if (p.plus >= 14 && !p.trait) G.setTrait(s, p.id, 'aroma');
    budget += (goldIn - counted) * 0.4; counted = goldIn;
    while (G.unlockTier(s).ok);
    const holes = s.slots.filter((x) => x.pot === null).length - free().length;
    const buy = Math.min(50, holes, Math.floor((s.gold - 60) / COMMON_POT_PRICE));
    if (buy > 0) G.buyPot(s, 'clay', buy);
    G.fillSlots(s);
    const show = free().filter((p) => potDef(p.def).rarity > 0).sort((a, b) => G.potBeauty(b) - G.potBeauty(a)); // đem chậu dư ra tiệm trưng
    s.extra.shop.stands.forEach((x, i) => { if (x === null && show.length) G.setStand(s, i, show.shift()!.id, now); });
    if (s.discovered.length < POTS.length) for (const r of [3, 2, 1, 0]) { // ghép cho đủ bộ sưu tập
      const f = free().filter((p) => potDef(p.def).rarity === r && p.plus === 0);
      const a = f.find((x) => f.some((y) => y.id > x.id && y.def === x.def)), b = a && f.find((y) => y.id > a.id && y.def === a.def);
      if (a && b) { if (spare() >= FUSE_FEE[r]) paying(() => G.fuse(s, a.id, b.id, rng)); break; }
      if (!r && spare() > 2 * COMMON_POT_PRICE + FUSE_FEE[0]) paying(() => G.buyPot(s, 'clay', 2));
    }
    for (let i = 0; i < 30; i++) { // nâng chậu thấp nhất trước, riêng một chậu được dồn lên cao
      const v = placed().filter((p) => p.plus < MAX_PLUS);
      if (!v.length) break;
      const low = v.reduce((a, p) => (p.plus < a.plus ? p : a)), top = v.reduce((a, p) => (p.plus > a.plus ? p : a));
      const p = low.plus < 3 || i % 3 ? low : top, e = ENHANCE[p.plus];
      if (spare() < e.gold) break;
      const safe = p.plus > 4; // từ +5 thì trả thêm phí bảo vệ
      if (safe && spare() < e.gold + G.protectFee(p)) break;
      if (s.dust >= e.dust) { paying(() => G.enhance(s, p.id, rng, safe)); continue; }
      if (p.plus > 4 || spare() < 3 * COMMON_POT_PRICE + 1000) break; // hết Bụi Mây thì dùng phôi cho cấp thấp
      const n = Math.min(3, Math.ceil(G.forgeNeed(p) / 100 / FORGE.price[0]));
      paying(() => G.buyPot(s, 'clay', n));
      G.forge(s, p.id, s.pots.slice(-n).map((x) => x.id), rng);
    }
    for (const g of GROUND) if (!s.extra.ground.owned[g.id] && spare() > g.price * 3) { paying(() => G.buyGround(s, g.id)); for (let i = 0; i < s.tiers * 3 && !G.layGround(s, i, g.id).ok; i++); }
    for (const d of DECOR) if (spare() > d.price * 3) paying(() => G.buyDecor(s, d.id));
  };
  const plant = (limit: number, perMinute: boolean) => {
    const w: Record<string, number> = {};
    for (const o of s.orders) for (const x of o.items) w[x.crop] = (w[x.crop] ?? 0) + x.n;
    for (const x of s.slots) if (x.plant) w[x.plant.crop] = (w[x.plant.crop] ?? 0) - 1;
    const value = (c: (typeof CROPS)[number]) => (c.price - c.seed) / (perMinute ? c.minutes : 1);
    const best = CROPS.filter((x) => G.cropUnlocked(s, x.id) && x.minutes <= limit).sort((a, b) => value(b) - value(a))[0];
    s.slots.forEach((slot, i) => {
      if (slot.plant || slot.pot === null) return;
      const need = Object.keys(w).find((c) => w[c] > (s.produce[c] ?? 0) && cropDef(c).minutes <= limit && value(cropDef(c)) * 1.5 >= value(best) * 0.5);
      const c = need ?? best?.id;
      if (c && G.plantCrop(s, i, c, now).ok && need) w[need]--;
    });
  };

  /** Dùng hết món tăng tốc cho các cây sẽ chín không kịp lúc quay lại. */
  const hurry = (gap: number) => {
    s.slots.forEach((x, i) => { if (x.plant && x.plant.readyAt > now + gap * MIN) for (const item of ['sundial', 'silt', 'compost'] as const) if (G.boost(s, item, i, now).ok) break; });
    s.slots.forEach((_, i) => { if (s.extra.bag.compost > 0) G.boost(s, 'compost', i, now); });
  };
  const hire = () => {
    for (const j of [...s.extra.helpers.jobs]) if (j.done) G.dismiss(s, j.tier);
    const used = new Set(s.extra.helpers.jobs.map((j) => j.tier));
    for (const who of helpers) {
      const h = helperDef(who), tier = Array.from({ length: s.tiers }, (_, i) => i).find((t) => !used.has(t)), n = G.roundsOf(who);
      if (tier === undefined || G.helperRoom(s) <= used.size) return;
      if (h.gems && !s.extra.helpers.owned.includes(who)) s.extra.helpers.owned.push(who);
      const per = (c: (typeof CROPS)[number]) => (c.price - c.seed) / Math.ceil(c.minutes / HELP.round);
      const crop = h.plant ? CROPS.filter((c) => G.cropUnlocked(s, c.id)).sort((a, b) => per(b) - per(a))[0] : null;
      const seeds = crop ? 8 * Math.floor((n - 1) / Math.ceil(crop.minutes / HELP.round) + 1) : 0;
      if (h.pick && !h.plant) s.slots.slice(tier * 8, tier * 8 + 8).forEach((x) => { if (x.plant && x.plant.readyAt > now + h.hours * 60 * MIN) used.add(-1); });
      if (G.hire(s, who, tier, crop?.id ?? null, seeds, now, rng).ok) used.add(tier);
    }
  };

  const at: Record<number, Day> = {}, tierDay: number[] = [0, 1];
  for (; day <= days; day++) {
    for (const gap of gaps) {
      for (let m = 0; m < active; m++, now += MIN) { collect(); if (m % 5 === 0) spend(); plant(active - m, true); }
      collect(); spend(); plant(gap, false); hurry(gap);
      if (helpers.length) hire();
      now += gap * MIN;
    }
    while (tierDay.length <= s.tiers) tierDay.push(day);
    const v = placed();
    at[day] = {
      tiers: s.tiers, level: s.level, gold: s.gold, goldIn, dustIn, best: Math.max(...s.pots.map((p) => p.plus)),
      avgPlus: Math.round((v.reduce((a, p) => a + p.plus, 0) / v.length) * 10) / 10, album: s.discovered.length, delivered: s.stats.delivered, tips: Math.round((tips / goldIn) * 1000) / 1000,
      stocked: s.extra.shop.goods.reduce((a, x) => a + x.n * G.itemPrice(x.item), 0), gems: s.gems,
    };
  }
  return { at, tierDay };
}
