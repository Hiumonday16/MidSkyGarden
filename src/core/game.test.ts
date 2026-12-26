import { describe, expect, it } from 'vitest';
import { COMMON_POT_PRICE, CROPS, DECOR, ENHANCE, FORGE, FUSE_FEE, MAX_PLUS, ORDERS, POTS, POT_VALUES, QUESTS, START_GOLD, TIERS, VALUE_TIERS, cropDef, potDef } from './config';
import { applyAction } from './actions';
import * as G from './game';

const T0 = 1_000_000;
const seq = (...v: number[]) => () => v.shift() ?? 0.99;
const ok = <T extends { ok: boolean }>(r: T) => { expect(r).toMatchObject({ ok: true }); return r as Extract<T, { ok: true }>; };
const bad = (r: { ok: boolean }) => expect(r.ok).toBe(false);
/** Game mới, thêm các chậu rảnh theo mẫu; trả về id của chúng. */
function withPots(...defs: string[]) {
  const s = G.newGame(T0);
  s.gold = 1e6; s.dust = 1e6;
  const ids = defs.map((def) => { const id = s.nextPotId++; s.pots.push({ id, def, plus: 0, fails: 0, locked: false }); return id; });
  return { s, ids };
}

describe('trồng và thu hoạch', () => {
  it('chỉ thu hoạch được khi chín và chỉ một lần', () => {
    const s = G.newGame(T0);
    ok(G.plantCrop(s, 0, 'carrot', T0));
    expect(s.gold).toBe(START_GOLD - 3);
    bad(G.plantCrop(s, 0, 'carrot', T0));
    bad(G.harvest(s, 0, T0 + 29_999, seq()));
    ok(G.harvest(s, 0, T0 + 30_000, seq()));
    expect(s.produce.carrot).toBe(1);
    bad(G.harvest(s, 0, T0 + 60_000, seq()));
  });
  it('tưới giảm 10% thời gian còn lại, một lần', () => {
    const s = G.newGame(T0);
    G.plantCrop(s, 0, 'carrot', T0);
    ok(G.water(s, 0, T0 + 10_000));
    expect(s.slots[0].plant!.readyAt).toBe(T0 + 28_000);
    bad(G.water(s, 0, T0 + 11_000));
  });
  it('bonus chậu cho thêm nông sản, có thể rơi Bụi Mây', () => {
    const s = G.newGame(T0);
    s.pots[0].plus = 7;
    G.plantCrop(s, 0, 'carrot', T0);
    expect(ok(G.harvest(s, 0, T0 + 60_000, seq(0.34, 0.001)))).toMatchObject({ amount: 2, dust: 1 });
  });
  it('không trồng được cây chưa mở hoặc ô không có chậu', () => {
    const s = G.newGame(T0);
    bad(G.plantCrop(s, 0, 'pumpkin', T0));
    bad(G.plantCrop(s, 5, 'carrot', T0));
    s.level = 20;
    bad(G.plantCrop(s, 0, 'pumpkin', T0)); // đủ cấp nhưng chưa có tầng 2
  });
  it('hết Gold vẫn trồng được cà rốt', () => {
    const s = G.newGame(T0);
    s.gold = 1;
    ok(G.plantCrop(s, 0, 'carrot', T0));
    expect(s.gold).toBe(1);
  });
});

describe('thời gian', () => {
  it('đổi tốc độ không làm giờ nhảy, giờ máy lùi không làm giờ game lùi', () => {
    const s = G.newGame(T0);
    const a = G.gameNow(s, T0 + 1000);
    G.setSpeed(s, T0 + 1000, 1);
    expect(G.gameNow(s, T0 + 1000)).toBe(a);
    expect(G.gameNow(s, T0 + 2000)).toBe(a + 1000);
    expect(G.gameNow(s, T0 - 9999)).toBe(a);
  });
});

describe('chậu trong vườn và tầng mây', () => {
  it('một chậu không nằm ở hai ô, không cất khi đang có cây', () => {
    const { s, ids } = withPots('clay');
    ok(G.placePot(s, 4, ids[0]));
    bad(G.placePot(s, 5, ids[0]));
    G.plantCrop(s, 4, 'carrot', T0);
    bad(G.removePot(s, 4));
  });
  it('mở tầng cần đủ cấp và Gold', () => {
    const s = G.newGame(T0);
    s.gold = TIERS[1].gold; bad(G.unlockTier(s));
    s.level = TIERS[1].level; ok(G.unlockTier(s));
    expect([s.gold, s.tiers, s.slots.length]).toEqual([0, 2, 16]);
  });
});

describe('bán hàng', () => {
  it('không bán quá số đang có, không nhận số âm', () => {
    const s = G.newGame(T0);
    s.produce.carrot = 3;
    bad(G.sell(s, 'carrot', 4)); bad(G.sell(s, 'carrot', -1)); bad(G.sell(s, 'carrot', 0));
    expect(ok(G.sell(s, 'carrot', 3)).gold).toBe(12);
    expect(s.gold).toBe(START_GOLD + 12);
  });
});

describe('đập chậu', () => {
  it('thất bại mất nguyên liệu, giữ cấp và cộng thêm một phần tư tỷ lệ gốc', () => {
    const { s, ids: [id] } = withPots('clay');
    const p = G.findPot(s, id)!; p.plus = 15;
    expect(G.enhanceRate(p)).toBeCloseTo(0.08);
    expect(ok(G.enhance(s, id, seq(0.99))).success).toBe(false);
    expect(p.plus).toBe(15);
    expect(G.enhanceRate(p)).toBeCloseTo(0.1);
    expect([1e6 - s.gold, 1e6 - s.dust]).toEqual([ENHANCE[15].gold, ENHANCE[15].dust]);
    ok(G.enhance(s, id, seq(0.09)));
    expect([p.plus, p.fails]).toEqual([MAX_PLUS, 0]);
    bad(G.enhance(s, id, seq(0)));
  });
  it('báo đúng số lần đập tối đa để chắc chắn thành công', () => {
    const { s, ids: [id] } = withPots('clay');
    const p = G.findPot(s, id)!;
    expect([0, 2, 3, 6, 9, 15].map((plus) => G.triesToSure({ ...p, plus }))).toEqual([1, 1, 2, 3, 7, 47]);
    p.plus = 6;
    const max = G.triesToSure(p);
    for (let i = 0; i < max; i++) ok(G.enhance(s, id, () => 0.999999));
    expect(p.plus).toBe(7);
  });
  it('thiếu tài nguyên thì không đổi gì', () => {
    const s = G.newGame(T0);
    s.gold = 49;
    const before = JSON.stringify(s);
    bad(G.enhance(s, 1, seq(0)));
    expect(JSON.stringify(s)).toBe(before);
  });
  it('tỷ lệ thực tế khớp tỷ lệ công bố', () => {
    const { s, ids: [id] } = withPots('clay');
    const p = G.findPot(s, id)!;
    for (let lv = 3; lv < MAX_PLUS; lv++) {
      let wins = 0;
      for (let i = 0; i < 100_000; i++) {
        s.gold = s.dust = 1e6; p.plus = lv; p.fails = 0;
        const r = G.enhance(s, id, Math.random);
        if (r.ok && r.success) wins++;
      }
      expect(Math.abs(wins / 100_000 - ENHANCE[lv].rate)).toBeLessThan(0.01);
    }
  });
});

describe('đập bằng phôi', () => {
  const rate = (plus: number, fodder: [string, number][], main = 'clay') => {
    const pot = (def: string, p: number): G.Pot => ({ id: 0, def, plus: p, fails: 0, locked: false });
    return G.forgeRate(pot(main, plus), fodder.map(([d, p]) => pot(d, p)));
  };
  it('tỷ lệ theo cấp, số phôi và độ hiếm', () => {
    expect(rate(0, [['clay', 0]])).toBe(1);
    expect(rate(1, [['clay', 0]])).toBeCloseTo(0.92, 2);
    expect(rate(1, [['clay', 0], ['clay', 0]])).toBe(FORGE.cap[1]);
    for (let n = 1; n < MAX_PLUS; n++) {
      expect(rate(n, [['clay', n]])).toBe(FORGE.cap[n]); // phôi cùng cấp, cùng bậc luôn đạt trần
      expect(rate(n, [['clay', 0]])).toBeLessThan(rate(n - 1, [['clay', 0]]) + 1e-9); // cấp càng cao càng khó
      if (n > 1) expect(FORGE.cap[n]).toBeLessThan(FORGE.cap[n - 1]);
    }
    expect(rate(4, [['mint', 0]])).toBeGreaterThan(rate(4, [['clay', 0]])); // phôi hiếm hơn thì tốt hơn
    expect(rate(4, [['clay', 0]], 'ruby')).toBeLessThan(rate(4, [['clay', 0]])); // chậu chính hiếm hơn thì khó hơn
  });
  it('trượt giữ nguyên cấp nhưng mất phôi, không tốn Gold hay Bụi Mây', () => {
    const { s, ids: [a, b, c, d] } = withPots('clay', 'clay', 'pine', 'mint');
    G.findPot(s, a)!.plus = 5;
    const n = s.pots.length;
    expect(ok(G.forge(s, a, [b, c, d], seq(0.99)))).toMatchObject({ success: false, plus: 5 });
    expect([s.pots.length, s.gold, s.dust]).toEqual([n - 3, 1e6, 1e6]);
    bad(G.forge(s, a, [b], seq(0))); // phôi đã mất
  });
  it('từ chối phôi sai', () => {
    const { s, ids: [a, b, c, d, e] } = withPots('clay', 'clay', 'clay', 'clay', 'clay');
    const before = JSON.stringify(s);
    bad(G.forge(s, a, [], seq(0))); bad(G.forge(s, a, [a], seq(0))); bad(G.forge(s, a, [b, b], seq(0)));
    bad(G.forge(s, a, [b, c, d, e], seq(0))); bad(G.forge(s, a, [1], seq(0))); // chậu 1 đang trong vườn
    expect(JSON.stringify(s)).toBe(before);
    G.toggleLock(s, b); bad(G.forge(s, a, [b], seq(0)));
    ok(G.forge(s, 1, [c], seq(0))); // chậu trong vườn vẫn đập được
  });
});

describe('fusion và tái chế', () => {
  it('hai chậu cùng mẫu chắc chắn lên bậc', () => {
    const { s, ids: [a, b] } = withPots('clay', 'clay');
    const n = s.pots.length;
    const r = ok(G.fuse(s, a, b, seq(0.999, 0)));
    expect(potDef(r.pot.def).rarity).toBe(1);
    expect(s.pots.length).toBe(n - 1);
    expect(1e6 - s.gold).toBe(FUSE_FEE[0]);
    bad(G.fuse(s, a, b, seq())); // chậu đã tiêu hao
  });
  it('khác mẫu: trượt thì ra chậu cùng bậc khác hai mẫu cũ', () => {
    for (const roll of [0, 0.5, 0.999]) {
      const { s, ids: [a, b] } = withPots('clay', 'pine');
      const r = ok(G.fuse(s, a, b, seq(0.4, roll)));
      expect(potDef(r.pot.def).rarity).toBe(0);
      expect(['clay', 'pine']).not.toContain(r.pot.def);
    }
  });
  it('ưu tiên mẫu chưa khám phá, đủ bộ rồi mới ra trùng', () => {
    for (const roll of [0, 0.5, 0.999]) {
      const { s, ids: [a, b, c, d] } = withPots('clay', 'clay', 'clay', 'clay');
      s.discovered.push('indigo', 'peach', 'wisteria');
      expect(ok(G.fusePreview(s, a, b)).up).toEqual(['mint']);
      expect(ok(G.fuse(s, a, b, seq(0, roll)))).toMatchObject({ isNew: true, pot: { def: 'mint' } });
      expect(ok(G.fusePreview(s, c, d)).up).toHaveLength(4);
    }
  });
  it('khác mẫu mà trượt cũng ưu tiên mẫu chưa khám phá cùng bậc', () => {
    const { s, ids: [a, b] } = withPots('indigo', 'mint');
    s.discovered.push('indigo', 'mint', 'wisteria');
    expect(ok(G.fusePreview(s, a, b)).same).toEqual(['peach']);
  });
  it('từ chối ghép sai', () => {
    const { s, ids: [a, b, c, d] } = withPots('clay', 'mint', 'rainbow', 'rainbow');
    bad(G.fuse(s, a, a, seq())); bad(G.fuse(s, a, b, seq())); bad(G.fuse(s, c, d, seq()));
    bad(G.fuse(s, a, 1, seq())); // chậu 1 đang ở trong vườn
    const { s: s2, ids: [x, y] } = withPots('clay', 'clay');
    G.toggleLock(s2, x); bad(G.fuse(s2, x, y, seq())); bad(G.recycle(s2, x));
  });
  it('hoàn 50% Bụi Mây tiêu chuẩn', () => {
    const { s, ids: [a, b] } = withPots('clay', 'clay');
    G.findPot(s, a)!.plus = 3; G.findPot(s, b)!.plus = 1; // 6 + 1 = 7 -> 3
    expect(ok(G.fuse(s, a, b, seq(0, 0)))).toMatchObject({ refund: 3, pot: { plus: 0 } });
  });
  it('mỗi bậc luôn có kết quả để ra', () => {
    for (const a of POTS) for (const b of POTS) {
      if (a.rarity !== b.rarity || a.rarity === 3) continue;
      const { s, ids: [x, y] } = withPots(a.id, b.id);
      const pv = ok(G.fusePreview(s, x, y));
      expect(pv.up.length).toBeGreaterThan(0);
      if (pv.upRate < 1) expect(pv.same.length).toBeGreaterThan(0);
    }
  });
  it('tái chế trả Bụi Mây, không trả Gold', () => {
    const { s, ids: [a] } = withPots('crescent');
    expect(ok(G.recycle(s, a)).dust).toBe(30);
    expect(s.gold).toBe(1e6);
    bad(G.recycle(s, a));
  });
});

describe('đơn hàng, nhiệm vụ ngày và giá trị vườn', () => {
  const DAY = 86_400_000, NOON = 100 * DAY; // 7 giờ sáng Việt Nam
  const half = () => 0.5;
  const fill = (s: G.GameState, o: G.Order) => o.items.forEach((i) => { s.produce[i.crop] = (s.produce[i.crop] ?? 0) + i.n; });

  it('luôn có 3 khách và 1 đơn đặc biệt mỗi ngày, chỉ hỏi cây đã mở', () => {
    for (let k = 0; k < 200; k++) {
      const s = G.newGame(NOON);
      s.level = 1 + (k % 14); s.tiers = 1 + (k % 3);
      G.tick(s, NOON, Math.random);
      expect(s.orders.map((o) => o.place)).toEqual([0, 1, 2, 3]);
      for (const o of s.orders) {
        expect(new Set(o.items.map((i) => i.crop)).size).toBe(o.items.length);
        for (const i of o.items) { expect(G.cropUnlocked(s, i.crop)).toBe(true); expect(i.n).toBeGreaterThanOrEqual(2); expect(i.n).toBeLessThanOrEqual(ORDERS.max); }
        const quick = o.items.reduce((a, i) => a + cropDef(i.crop).price * i.n, 0);
        expect(o.gold).toBeGreaterThanOrEqual(Math.floor(quick * 1.3));
      }
    }
  });
  it('giao đơn trừ đúng hàng, trả đúng thưởng, một lần', () => {
    const s = G.newGame(NOON);
    G.tick(s, NOON, half);
    const o = s.orders[0];
    bad(G.deliver(s, o.id, NOON, half));
    fill(s, o);
    expect(ok(G.deliver(s, o.id, NOON, half)).gold).toBe(o.gold);
    expect(s.gold).toBe(START_GOLD + o.gold);
    expect(Object.values(s.produce).every((n) => n === 0)).toBe(true);
    bad(G.deliver(s, o.id, NOON, half));
    expect(s.orders).toHaveLength(4);
    const next = s.orders[0];
    fill(s, next);
    bad(G.deliver(s, next.id, NOON + 1000, half)); // khách mới chưa tới
    ok(G.deliver(s, next.id, NOON + ORDERS.waitDelivered * 60_000, half));
  });
  it('bỏ đơn thì chờ lâu hơn, không bỏ được đơn đặc biệt', () => {
    const s = G.newGame(NOON);
    G.tick(s, NOON, half);
    ok(G.discard(s, s.orders[1].id, NOON, half));
    expect(s.orders[1].at).toBe(NOON + ORDERS.waitDiscarded * 60_000);
    bad(G.discard(s, s.orders[1].id, NOON, half));
    bad(G.discard(s, s.orders[3].id, NOON, half));
  });
  it('đơn đặc biệt cho Bụi Mây và chỉ có lại vào ngày hôm sau', () => {
    const s = G.newGame(NOON);
    G.tick(s, NOON, half);
    const o = s.orders[3], dust = s.dust;
    fill(s, o);
    ok(G.deliver(s, o.id, NOON, half));
    expect(s.dust).toBe(dust + ORDERS.special.dust);
    const midnight = NOON + 17 * 3_600_000; // 0 giờ Việt Nam
    G.tick(s, midnight - 1, half);
    expect(s.orders).toHaveLength(3);
    G.tick(s, midnight, half);
    expect(s.orders).toHaveLength(4);
  });
  it('nhiệm vụ ngày nhận một lần, sang ngày thì tính lại', () => {
    const s = G.newGame(NOON);
    G.tick(s, NOON, half);
    bad(G.claim(s, 'harvest', half));
    s.daily.harvest = 10;
    ok(G.claim(s, 'harvest', half));
    expect(s.gold).toBe(START_GOLD + QUESTS[0].gold);
    bad(G.claim(s, 'harvest', half));
    G.tick(s, NOON + DAY, half);
    expect(s.daily).toMatchObject({ harvest: 0, enhance: 0, claimed: [] });
    s.daily.enhance = 3;
    expect(potDef(ok(G.claim(s, 'enhance', half)).pot!.def).rarity).toBe(1); // tặng một chậu Tốt
  });
  it('trang trí và chậu làm tăng giá trị vườn, vườn đẹp thì khách trả hơn', () => {
    const s = G.newGame(NOON);
    expect(G.gardenValue(s)).toBe(4 * POT_VALUES[0]);
    s.pots[0].plus = 7;
    expect(G.gardenValue(s)).toBeGreaterThan(4 * POT_VALUES[0]);
    s.gold = 1e6;
    bad(G.buyDecor(s, 'sakura')); // chưa mở tầng 3
    s.tiers = 3;
    for (const d of DECOR) ok(G.buyDecor(s, d.id));
    bad(G.buyDecor(s, 'orange'));
    expect(G.valueTier(G.gardenValue(s))).toBe(2);
    expect(VALUE_TIERS[3].pct).toBeGreaterThan(VALUE_TIERS[0].pct);
  });
  it('tưới nhiều cây một lần, bỏ qua ô không tưới được', () => {
    const s = G.newGame(NOON);
    applyAction(s, { type: 'plant', slots: [0, 1], crop: 'carrot' }, NOON, half);
    applyAction(s, { type: 'water', slots: [0] }, NOON, half);
    expect(applyAction(s, { type: 'water', slots: [0, 1, 2, 9] }, NOON, half)).toEqual({ ok: true, watered: [1] });
    bad(applyAction(s, { type: 'water', slots: [0, 1] }, NOON, half));
  });
});

it('đặt chậu nhanh chọn chậu tốt nhất, mua nhiều chậu một lần', () => {
  const { s, ids: [a, b] } = withPots('mint', 'ruby');
  expect(ok(G.fillSlots(s)).placed).toBe(4);
  expect(s.slots.slice(4).map((x) => x.pot)).toEqual([b, a, 5, 6]);
  bad(G.fillSlots(s));
  const n = s.pots.length;
  ok(G.buyPot(s, 'clay', 10));
  expect([s.pots.length, 1e6 - s.gold]).toEqual([n + 10, 10 * COMMON_POT_PRICE]);
  bad(G.buyPot(s, 'clay', 0)); bad(G.buyPot(s, 'clay', 51));
});

it('100 tầng, giá luôn tăng', () => {
  expect(TIERS).toHaveLength(100);
  TIERS.forEach((t, i) => { if (i) { expect(t.gold).toBeGreaterThan(TIERS[i - 1].gold); expect(t.level).toBeGreaterThan(TIERS[i - 1].level); } });
});

it('buổi chơi thử 10 phút ở tốc độ x10 đủ để đập chậu và fusion', () => {
  const s = G.newGame(T0);
  let firstEnhance = 0, firstFuse = 0;
  for (let sec = 0; sec <= 600; sec += 5) {
    const now = G.gameNow(s, T0 + sec * 1000);
    s.slots.forEach((_, i) => { if (G.harvest(s, i, now, seq(0.99, 0.99)).ok) { /* thu */ } });
    for (const [c, n] of Object.entries(s.produce)) if (n) G.sell(s, c, n);
    if (!firstEnhance && G.enhance(s, 1, seq(0)).ok) firstEnhance = sec || 1;
    if (!firstFuse && G.fuse(s, 5, 6, seq(0, 0)).ok) firstFuse = sec || 1;
    const best = CROPS.filter((c) => G.cropUnlocked(s, c.id) && c.minutes <= 5).at(-1)!;
    s.slots.forEach((_, i) => { G.plantCrop(s, i, best.id, now); });
  }
  console.log(`đập chậu đầu tiên: ${firstEnhance}s, fusion đầu tiên: ${firstFuse}s, cấp cuối: ${s.level}`);
  expect(firstEnhance).toBeGreaterThan(0);
  expect(firstFuse).toBeGreaterThan(0);
  expect(firstFuse).toBeLessThan(300);
});
