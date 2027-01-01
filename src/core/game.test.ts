import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, ACH_PRIZES, CHECKIN, COMMON_POT_PRICE, CROPS, DECOR, ENHANCE, EVENTS, FORGE, FUSE_FEE, GUESTS, RANK_NAMES, STREET_TITLE, MAX_PLUS, MUTANTS, ORDERS, POTS, POT_VALUES, QUESTS, RACK_PRICE, SHOP, STARS, START_GOLD, TIERS, VALUE_TIERS, WHEELS, cropDef, potDef } from './config';
import { applyAction } from './actions';
import * as C from './config';
import * as G from './game';

const T0 = 1_000_000;
const seq = (...v: number[]) => () => v.shift() ?? 0.99;
const ok = <T extends { ok: boolean }>(r: T) => { expect(r).toMatchObject({ ok: true }); return r as Extract<T, { ok: true }>; };
const bad = (r: { ok: boolean }) => expect(r.ok).toBe(false);
/** Game mới, thêm các chậu rảnh theo mẫu; trả về id của chúng. */
function withPots(...defs: string[]) {
  const s = G.newGame(T0);
  s.gold = 1e6; s.dust = 1e6;
  const ids = defs.map((def) => { const id = s.nextPotId++; s.pots.push({ id, def, plus: 0, locked: false }); return id; });
  return { s, ids };
}

describe('trồng và thu hoạch', () => {
  it('chỉ thu hoạch được khi chín và chỉ một lần', () => {
    const s = G.newGame(T0);
    ok(G.plantCrop(s, 0, 'carrot', T0));
    expect(s.gold).toBe(START_GOLD - 3);
    bad(G.plantCrop(s, 0, 'carrot', T0));
    bad(G.harvest(s, 0, T0 + 29_099, seq())); // Đất Nung hợp rau củ nên cà rốt chín sớm hơn 3%
    ok(G.harvest(s, 0, T0 + 30_000, seq()));
    expect(s.produce.carrot).toBe(1);
    bad(G.harvest(s, 0, T0 + 30_000, seq()));
  });
  it('tưới giảm 10% thời gian còn lại, một lần', () => {
    const s = G.newGame(T0);
    G.plantCrop(s, 1, 'carrot', T0);
    ok(G.water(s, 1, T0 + 10_000));
    expect(s.slots[1].plant!.readyAt).toBe(T0 + 28_000);
    bad(G.water(s, 1, T0 + 11_000));
  });
  it('bonus chậu cho thêm nông sản, có thể rơi Bụi Mây', () => {
    const s = G.newGame(T0);
    s.pots[0].plus = 7;
    G.plantCrop(s, 0, 'carrot', T0);
    expect(ok(G.harvest(s, 0, T0 + 30_000, seq(0.34, 0.001)))).toMatchObject({ amount: 2, dust: 1 });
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
  it('kéo chậu sang ô khác thì cây đi theo, ô có chậu thì đổi chỗ', () => {
    const { s, ids } = withPots('clay', 'pine');
    ok(G.placePot(s, 4, ids[0])); ok(G.placePot(s, 5, ids[1]));
    G.plantCrop(s, 4, 'carrot', T0);
    const plant = structuredClone(s.slots[4].plant);
    ok(G.movePot(s, 4, 5));
    expect([s.slots[4], s.slots[5]]).toEqual([{ pot: ids[1], plant: null }, { pot: ids[0], plant }]);
    ok(G.movePot(s, 5, 6));
    expect([s.slots[5], s.slots[6]]).toEqual([{ pot: null, plant: null }, { pot: ids[0], plant }]);
    bad(G.movePot(s, 5, 6)); bad(G.movePot(s, 6, 6)); bad(G.movePot(s, 6, 99)); bad(G.movePot(s, -1, 6));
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
    for (const n of [4, 0, -1, 1.5, NaN]) bad(G.stock(s, 'carrot', n, T0));
    ok(G.stock(s, 'carrot', 3, T0));
    bad(G.stock(s, 'carrot', 1, T0)); bad(G.stock(s, 'carrot', -4, T0));
    ok(G.stock(s, 'carrot', -3, T0));
    expect([s.produce.carrot, s.extra.shop.goods]).toEqual([3, []]);
  });
  it('khách ghé theo giờ, xoay vòng các món, thu tiền một lần', () => {
    const s = G.newGame(T0), every = SHOP.every * 1000;
    s.produce = { carrot: 5, pumpkin: 3 };
    bad(G.greet(s, T0 + 99 * every));
    ok(G.stock(s, 'carrot', 5, T0)); ok(G.stock(s, 'pumpkin', 3, T0));
    const [c, p] = ['carrot', 'pumpkin'].map((x) => G.itemPrice(x));
    expect(G.guests(s, T0 + every - 1)).toMatchObject({ waiting: 0, till: 0, next: T0 + every });
    expect(G.guests(s, T0 + 2.5 * every)).toMatchObject({ waiting: 2, till: 2 * c + 2 * p, next: T0 + 3 * every });
    G.tick(s, T0 + 2.5 * every, () => 0.5); // ghi lại giữa chừng thì phút lẻ không mất
    expect(G.guests(s, T0 + 3 * every).waiting).toBe(3);
    expect(ok(G.greet(s, T0 + 99 * every))).toEqual({ ok: true, guests: 5, gold: 5 * c + 3 * p });
    expect([s.gold, s.stats.sold, s.stats.goldEarned, s.extra.shop.goods]).toEqual([START_GOLD + 5 * c + 3 * p, 8, 5 * c + 3 * p, []]);
    bad(G.greet(s, T0 + 200 * every));
    s.produce.carrot = 1; // quầy trống lâu rồi mới bày lại thì khách không tới dồn
    ok(G.stock(s, 'carrot', 1, T0 + 200 * every));
    expect(G.guests(s, T0 + 201 * every - 1).waiting).toBe(0);
  });
  it('bày hết thì chừa lại hàng cho đơn đang mở, không động tới đột biến', () => {
    const s = G.newGame(T0);
    s.orders = [{ id: 1, place: 0, items: [{ crop: 'carrot', n: 4 }], gold: 1, xp: 1, dust: 0, at: T0 }];
    s.produce = { carrot: 4, 'carrot.gold': 1 };
    bad(G.stockAll(s, true, T0));
    s.produce.carrot = 6;
    expect(ok(G.stockAll(s, true, T0)).stocked).toBe(2);
    expect(ok(G.stockAll(s, false, T0)).stocked).toBe(4);
    expect(s.produce).toEqual({ carrot: 0, 'carrot.gold': 1 });
  });
});

describe('đập chậu', () => {
  it('trượt mất nguyên liệu, về một cấp ngẫu nhiên trong 6 mốc gần nhất', () => {
    const { s, ids: [id] } = withPots('clay'), p = G.findPot(s, id)!;
    const drop = (plus: number, roll: number) => { p.plus = plus; return ok(G.enhance(s, id, seq(0.99, roll))).plus; };
    expect([drop(5, 0), drop(5, 0.99), drop(10, 0), drop(10, 0.5), drop(14, 0), drop(15, 0.99)]).toEqual([0, 5, 5, 8, 9, 15]);
    s.gold = s.dust = 1e6; p.plus = 15;
    ok(G.enhance(s, id, seq(0.99, 0)));
    expect([1e6 - s.gold, 1e6 - s.dust]).toEqual([ENHANCE[15].gold, ENHANCE[15].dust]);
    p.plus = MAX_PLUS; bad(G.enhance(s, id, seq(0)));
  });
  it('bảo vệ: trả thêm Gold, trượt giữ nguyên cấp, thành công vẫn mất phí', () => {
    const { s, ids: [id, f, g] } = withPots('clay', 'clay', 'clay'), p = G.findPot(s, id)!, fee = ENHANCE[9].gold * C.PROTECT;
    s.gold = s.dust = 1e6; p.plus = 9;
    expect(ok(G.enhance(s, id, seq(0.99), true))).toMatchObject({ success: false, saved: true, plus: 9 });
    expect(1e6 - s.gold).toBe(ENHANCE[9].gold + fee);
    s.gold = 1e6;
    expect(ok(G.enhance(s, id, seq(0), true))).toMatchObject({ success: true, saved: false, plus: 10 });
    expect(1e6 - s.gold).toBe(ENHANCE[9].gold + fee);
    p.plus = 9; s.gold = fee; bad(G.enhance(s, id, seq(0), true)); // đủ phí bảo vệ nhưng thiếu tiền đập
    expect(ok(G.forge(s, id, [f], seq(0.99), true))).toMatchObject({ saved: true, plus: 9 });
    expect(s.gold).toBe(0);
    const before = JSON.stringify(s); bad(G.forge(s, id, [g], seq(0), true)); expect(JSON.stringify(s)).toBe(before); // thiếu phí thì phôi còn nguyên
    p.plus = 0; expect(G.protectFee(p)).toBe(0);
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
      for (let i = 0; i < 60_000; i++) {
        s.gold = s.dust = 1e6; p.plus = lv;
        const r = G.enhance(s, id, Math.random);
        if (r.ok && r.success) wins++;
      }
      expect(Math.abs(wins / 60_000 - ENHANCE[lv].rate)).toBeLessThan(0.01);
    }
  });
});

describe('đập bằng phôi', () => {
  const rate = (plus: number, fodder: [string, number][], main = 'clay') => {
    const pot = (def: string, p: number): G.Pot => ({ id: 0, def, plus: p, locked: false });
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
    // Chậu hiếm phải đáng giá khi làm phôi cho chậu Thường cấp cao
    expect(rate(7, [['frost', 0], ['frost', 0], ['frost', 0]])).toBeCloseTo(0.52, 2);
    expect(rate(7, [['lava', 0]])).toBeCloseTo(0.8, 1);
    expect(rate(10, [['crescent', 0]])).toBe(FORGE.cap[10]);
    expect(rate(15, [['crescent', 0], ['crescent', 0], ['crescent', 0]])).toBeCloseTo(0.18, 2);
    expect(rate(4, [['clay', 0]], 'cauldron')).toBeLessThan(rate(4, [['clay', 0]])); // chậu chính hiếm hơn thì khó hơn
  });
  it('phôi kém bậc hơn bị giảm giá trị', () => {
    const { s, ids: [a, b, c, d] } = withPots('neon', 'clay', 'mint', 'lava'), at = (id: number) => G.findPot(s, id)!;
    expect([b, c, d].map((x) => G.fodderWorth(at(a), at(x)) / G.forgePrice(at(x)))).toEqual([0.2, 0.4, 0.6]);
  });
  it('tự chọn phôi: Thường trước, Hiếm sau, giá thấp trước, chừa chậu khóa và chậu xịn', () => {
    const { s, ids: [a, b, c, d, e] } = withPots('pine', 'mint', 'neon', 'clay', 'pebble');
    s.pots = s.pots.filter((p) => p.id >= a || s.slots.some((x) => x.pot === p.id));
    G.findPot(s, a)!.plus = 9; G.findPot(s, d)!.plus = 2;
    expect(G.autoFodder(s, G.findPot(s, a)!).map((p) => p.id)).toEqual([e, d, b]);
    G.toggleLock(s, e);
    expect(G.autoFodder(s, G.findPot(s, a)!).map((p) => p.id)).toEqual([d, b]);
    expect(c).toBeTruthy();
  });
  it('trượt cũng rớt cấp và mất phôi, không tốn Gold hay Bụi Mây', () => {
    const { s, ids: [a, b, c, d] } = withPots('clay', 'clay', 'pine', 'mint');
    G.findPot(s, a)!.plus = 5;
    const n = s.pots.length;
    expect(ok(G.forge(s, a, [b, c, d], seq(0.99, 0.7)))).toMatchObject({ success: false, from: 5, plus: 4 });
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
      s.discovered.push(...POTS.filter((p) => p.rarity === 1 && p.id !== 'mint').map((p) => p.id));
      expect(ok(G.fusePreview(s, a, b)).up).toEqual(['mint']);
      expect(ok(G.fuse(s, a, b, seq(0, roll)))).toMatchObject({ isNew: true, pot: { def: 'mint' } });
      expect(ok(G.fusePreview(s, c, d)).up).toHaveLength(14);
    }
  });
  it('khác mẫu mà trượt cũng ưu tiên mẫu chưa khám phá cùng bậc', () => {
    const { s, ids: [a, b] } = withPots('indigo', 'mint');
    s.discovered.push(...POTS.filter((p) => p.rarity === 1 && p.id !== 'peach').map((p) => p.id));
    expect(ok(G.fusePreview(s, a, b)).same).toEqual(['peach']);
  });
  it('từ chối ghép sai', () => {
    const { s, ids: [a, b, c, d] } = withPots('clay', 'mint', 'rainbow', 'rainbow');
    bad(G.fuse(s, a, a, seq())); bad(G.fuse(s, a, b, seq())); bad(G.fuse(s, c, d, seq()));
    bad(G.fuse(s, a, 1, seq())); // chậu 1 đang ở trong vườn
    const { s: s2, ids: [x, y] } = withPots('clay', 'clay');
    G.toggleLock(s2, x); bad(G.fuse(s2, x, y, seq())); bad(G.recycle(s2, [y, x]));
    expect(G.findPot(s2, y)).toBeTruthy(); // một chậu bị từ chối thì chậu kia cũng còn
  });
  it('hoàn 50% Bụi Mây tiêu chuẩn', () => {
    const { s, ids: [a, b] } = withPots('clay', 'clay');
    G.findPot(s, a)!.plus = 3; G.findPot(s, b)!.plus = 1; // 6 + 1 = 7 -> 3
    expect(ok(G.fuse(s, a, b, seq(0, 0)))).toMatchObject({ refund: 3, pot: { plus: 0 } });
  });
  it('mỗi bậc luôn có kết quả để ra', () => {
    for (const a of POTS) for (const b of POTS) {
      if (a.rarity !== b.rarity || a.rarity === 4) continue;
      const { s, ids: [x, y] } = withPots(a.id, b.id);
      const pv = ok(G.fusePreview(s, x, y));
      expect(pv.up.length).toBeGreaterThan(0);
      if (pv.upRate < 1) expect(pv.same.length).toBeGreaterThan(0);
    }
  });
  it('tái chế trả Bụi Mây, không trả Gold', () => {
    const { s, ids: [a] } = withPots('crescent');
    expect(ok(G.recycle(s, [a])).dust).toBe(30);
    expect(s.gold).toBe(1e6);
    bad(G.recycle(s, [a])); bad(G.recycle(s, []));
    const { s: t, ids } = withPots('clay', 'mint');
    bad(G.recycle(t, [ids[0], ids[0]]));
    expect(ok(G.recycle(t, ids)).dust).toBe(5);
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
  it('nhiệm vụ đổi theo ngày, nhận một lần, sang ngày thì tính lại', () => {
    const s = G.newGame(NOON);
    for (let d = 0; d < 12; d++) {
      G.tick(s, NOON + d * DAY, half);
      expect(s.daily).toMatchObject({ harvest: 0, deliver: 0, enhance: 0, claimed: [] });
      expect(s.extra.today).toEqual(G.newExtra().today);
      const today = G.questsOf(s.daily.day);
      for (const q of today) {
        bad(G.claim(s, q.id, half));
        s.daily.harvest = s.daily.deliver = s.daily.enhance = q.goal;
        Object.assign(s.extra.today, { water: q.goal, fuse: q.goal, greet: q.goal });
        const gold = s.gold, r = ok(G.claim(s, q.id, half));
        expect(s.gold - gold).toBe(q.gold);
        expect(r.bag).toEqual(q.bag ?? {});
        bad(G.claim(s, q.id, half));
        s.daily.harvest = s.daily.deliver = s.daily.enhance = 0;
        Object.assign(s.extra.today, { water: 0, fuse: 0, greet: 0 });
      }
      for (const q of QUESTS.flat()) if (!today.includes(q)) bad(G.claim(s, q.id, half));
    }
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
  const { s, ids: [a, b] } = withPots('mint', 'cauldron');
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
    for (const [c, n] of Object.entries(s.produce)) if (n) G.stock(s, c, n, now);
    G.greet(s, now);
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

describe('phần thêm từ M7 đến M9', () => {
  const DAY = 86_400_000, NOON = 100 * DAY, HOUR = 3_600_000;
  const half = () => 0.5;
  const fresh = () => { const s = G.newGame(NOON); G.tick(s, NOON, half); s.gold = 1e7; return s; };

  it('quầy chậu có 3 mẫu khác nhau, cao nhất là Hiếm, mỗi chậu bán một lần, đổi mỗi ngày', () => {
    for (let k = 0; k < 300; k++) {
      const s = G.newGame(NOON);
      G.tick(s, NOON, Math.random);
      const defs = s.extra.rack.map((x) => x.def);
      expect(new Set(defs).size).toBe(3);
      for (const d of defs) expect(potDef(d).rarity).toBeLessThan(2);
      expect(defs.some((d) => potDef(d).rarity === 1)).toBe(true);
    }
    const s = fresh(), x = s.extra.rack[1], gold = s.gold;
    expect(ok(G.buyRack(s, 1)).pot.def).toBe(x.def);
    expect(gold - s.gold).toBe(RACK_PRICE[potDef(x.def).rarity]);
    bad(G.buyRack(s, 1)); bad(G.buyRack(s, 3)); bad(G.buyRack(s, -1));
    G.tick(s, NOON + DAY, half);
    expect(s.extra.rack.every((r) => !r.sold)).toBe(true);
  });
  it('điểm danh mỗi ngày một lần, nghỉ vài hôm không mất lượt', () => {
    const s = fresh();
    const seen: number[] = [];
    for (let i = 0; i < CHECKIN.length + 1; i++) {
      const now = NOON + i * 3 * DAY; // ba ngày mới vào một lần
      G.tick(s, now, half);
      const r = ok(G.checkIn(s, half));
      seen.push(r.gold);
      bad(G.checkIn(s, half));
    }
    expect(seen).toEqual([...CHECKIN, CHECKIN[0]].map((p) => p.gold));
    expect(s.extra.checkin.n).toBe(8);
  });
  it('chậu trên 100% chắc chắn gấp đôi, phần dư là cơ hội gấp ba', () => {
    const { s, ids: [id] } = withPots('angel');
    G.findPot(s, id)!.plus = 16; // 0.3 + 0.8 = 1.1
    G.placePot(s, 5, id);
    for (const [roll, amount] of [[0.05, 3], [0.2, 2]]) {
      G.plantCrop(s, 5, 'carrot', T0);
      expect(ok(G.harvest(s, 5, T0 + 30_000, seq(roll, 0.9, 0.9))).amount).toBe(amount);
    }
  });
  it('đột biến là phần thêm, bán giá cao và không bị bày chung', () => {
    const s = fresh();
    const pay = (roll: number) => { G.plantCrop(s, 0, 'carrot', NOON); return ok(G.harvest(s, 0, NOON + 60_000, seq(0.9, 0.9, roll))); };
    expect([pay(0.001).mutant, pay(0.01).mutant, pay(0.02).mutant]).toEqual(['rainbow', 'gold', null]);
    expect(s.produce).toMatchObject({ carrot: 3, 'carrot.gold': 1, 'carrot.rainbow': 1 });
    ok(applyAction(s, { type: 'stockAll', keep: false }, NOON, half));
    expect(s.produce).toMatchObject({ carrot: 0, 'carrot.gold': 1 });
    ok(G.stock(s, 'carrot', -3, NOON)); ok(G.stock(s, 'carrot.gold', 1, NOON));
    expect(ok(G.greet(s, NOON + HOUR)).gold).toBe(Math.floor((4 * MUTANTS[1].times * (100 + SHOP.tip)) / 100)); // khách đầu là Thỏ Mây, thích rau củ
    expect(['carrot', 'carrot.gold', 'carrot.', 'carrot.x', 'x.gold', 'carrot.gold.gold'].map(G.isItem)).toEqual([true, true, false, false, false, false]);
  });
  it('trồng nhiều thì lên sao và chín nhanh hơn', () => {
    const s = fresh();
    s.extra.grown.carrot = STARS[0] - 1;
    expect(G.stars(s, 'carrot')).toBe(0);
    s.extra.grown.carrot = STARS[4];
    expect([G.stars(s, 'carrot'), G.growMs(s, 'carrot')]).toEqual([5, 27_000]);
  });
  it('độ hiếm: chín nhanh hơn, nhiều Bụi Mây và đột biến hơn', () => {
    const minutes = (def: string) => { const { s, ids: [a] } = withPots(def); s.slots[4] = { pot: a, plant: null }; return G.growMs(s, 'tulip', 4) / G.growMs(s, 'tulip'); };
    expect(['clay', 'mint', 'lava', 'stump', 'neon', 'rainbow'].map((d) => Math.round(minutes(d) * 100))).toEqual([100, 96, 92, 88, 76, 70]);
    const reap = (def: string, crop: string, ...rolls: number[]) => {
      const { s, ids: [a] } = withPots(def);
      s.slots[4] = { pot: a, plant: { crop, plantedAt: 0, readyAt: T0, watered: false } };
      return ok(G.harvest(s, 4, T0, seq(...rolls)));
    };
    const { dust } = CROPS.find((c) => c.id === 'corn')!;
    expect(['clay', 'mint', 'lava', 'neon', 'angel'].map((d) => reap(d, 'corn', 0.99, dust * 1.2, 0.99).dust)).toEqual([0, 0, 1, 1, 1]);
    expect(reap('angel', 'crystal', 0.99, 0.99, 0.99).dust).toBe(2); // cây chắc chắn có Bụi Mây thì được hai
    expect(['clay', 'neon', 'angel', 'rainbow'].map((d) => reap(d, 'grape', 0.99, 0.99, 0.02).mutant)).toEqual([null, 'gold', 'gold', 'rainbow']);
    expect(reap('rainbow', 'grape', 0.99, 0.99, 0.031).mutant).toBe(null);
  });
  it('Cánh Chim Lạc tự tưới và che chở chậu cùng tầng, không cộng dồn', () => {
    const { s, ids: [a, b] } = withPots('angel', 'angel');
    const plain = 30_000;
    expect(G.growMs(s, 'carrot', 1)).toBe(plain);
    s.slots[4].pot = a;
    expect(G.growMs(s, 'carrot', 1)).toBe(plain * 0.9);
    expect(G.growMs(s, 'carrot', 4)).toBe(plain * 0.7); // hợp mọi cây, không tự che chở chính mình
    s.slots[5].pot = b;
    expect([G.growMs(s, 'carrot', 1), G.growMs(s, 'carrot', 4)]).toEqual([plain * 0.9, plain * 0.6]);
    s.slots.push(...Array.from({ length: 8 }, () => ({ pot: null, plant: null })));
    expect([G.winged(s, 7), G.winged(s, 8)]).toEqual([true, false]); // tầng trên không được hưởng
    ok(G.plantCrop(s, 4, 'carrot', T0)); ok(G.plantCrop(s, 0, 'carrot', T0));
    expect([s.slots[4].plant!.watered, s.slots[0].plant!.watered]).toEqual([true, false]);
    bad(G.water(s, 4, T0)); // đã tưới sẵn
  });
  it('ghép ra Thần Thoại rất khó, trượt đủ nhiều lần thì chắc chắn được', () => {
    const { s, ids } = withPots(...Array(4).fill('neon'), 'stump');
    expect([ok(G.fusePreview(s, ids[0], ids[1])).upRate, ok(G.fusePreview(s, ids[0], ids[4])).upRate]).toEqual([0.1, 0.04]);
    const r = ok(G.fuse(s, ids[0], ids[1], seq(0.1, 0)));
    expect([r.upgraded, potDef(r.pot.def).rarity, s.extra.fuseMiss]).toEqual([false, 3, 1]); // trượt vẫn còn một Huyền Thoại
    s.extra.fuseMiss = C.FUSE_SURE - 1;
    expect(ok(G.fusePreview(s, ids[2], ids[4])).upRate).toBe(1);
    expect([ok(G.fuse(s, ids[2], ids[4], seq(0.99, 0))).upgraded, s.extra.fuseMiss]).toEqual([true, 0]);
  });
  it('sự kiện: ai cũng gặp cùng lúc, mỗi sự kiện nhận một lần, mỗi ngày có giới hạn', () => {
    const s = fresh();
    s.level = 5;
    let got = 0;
    const kinds = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const now = NOON + i * EVENTS.every * 60_000, e = G.eventAt(now);
      expect([e.to - e.from, e.from >= now]).toEqual([EVENTS.lasts * 60_000, true]);
      kinds.add(e.kind);
      G.tick(s, e.from, half);
      if (e.from > now) expect(G.eventAt(e.from - 1)).toEqual(e);
      if (G.takeGift(s, e.from, half).ok) got++;
      bad(G.takeGift(s, e.from + 1000, half));
      expect(G.eventAt(e.to).id).toBe(e.id + 1);
    }
    expect(got).toBeGreaterThanOrEqual(EVENTS.perDay);
    expect(got).toBeLessThanOrEqual(EVENTS.perDay * 2); // 24 giờ này chạm hai ngày
    expect(kinds.size).toBe(3);
  });
  it('thành tích nhận lần lượt từng mốc; xong bộ sưu tập thì được Cánh Thiên Thần', () => {
    const s = fresh();
    bad(G.achieve(s, 'harvests', half));
    s.stats.harvests = 600;
    ok(G.achieve(s, 'harvests', half));
    expect(G.titlesOf(s)).toHaveLength(1);
    ok(G.achieve(s, 'harvests', half)); bad(G.achieve(s, 'harvests', half));
    expect(G.titlesOf(s)).toEqual(['Người mới lên mây', 'Nông dân mây']);
    s.discovered = POTS.filter((p) => p.rarity < 4).map((p) => p.id);
    expect(s.discovered.length).toBeLessThan(ACHIEVEMENTS.find((a) => a.id === 'album')!.goals[3]); // mốc cuối cần cả ba chậu Thần Thoại còn lại
    s.discovered.push('rainbow', 'dragonfairy', 'lacbird');
    const pots = [0, 1, 2, 3].map(() => ok(G.achieve(s, 'album', half)).pot?.def);
    expect(pots[3]).toBe('angel');
    bad(G.achieve(s, 'album', half));
    for (const a of ACHIEVEMENTS) { expect(G.metric(s, a.id)).toBeGreaterThanOrEqual(0); expect(a.goals.length).toBeLessThanOrEqual(ACH_PRIZES.length); }
  });
  it('tiệm đẹp thì khách trả thêm, chỉ tính cho khách tới sau khi trưng', () => {
    const { s, ids: [a] } = withPots('angel');
    G.findPot(s, a)!.plus = 16;
    s.produce = { lotus: 100 };
    const every = SHOP.every * 1000, one = (pct: number) => Math.floor((G.itemPrice('lotus') * G.takeOf(s) * (100 + pct)) / 100);
    ok(G.stock(s, 'lotus', 100, NOON));
    expect(G.charm(s)).toBe(0);
    ok(G.setStand(s, 0, a, NOON + 2 * every));
    expect(G.charm(s)).toBeGreaterThan(0); expect(G.charm(s)).toBeLessThan(SHOP.charm);
    expect(G.guests(s, NOON + 3 * every).till).toBe(2 * one(0) + one(G.charm(s) + SHOP.tip)); // khách thứ ba là Cáo Nhỏ, thích hoa
  });
  it('khách quen mua món mình thích và trả thêm, không có thì mua xoay vòng', () => {
    const s = G.newGame(NOON), every = SHOP.every * 1000;
    s.produce = { rice: 20, lotus: 20 };
    ok(G.stock(s, 'rice', 20, NOON)); ok(G.stock(s, 'lotus', 20, NOON));
    const left = (n: number) => G.guests(s, NOON + n * every).goods.map((x) => x.n);
    expect([1, 2, 3, 4, 5, 6].map(left)).toEqual([[18, 20], [18, 18], [18, 16], [18, 14], [18, 12], [16, 12]]); // khách 3 và 5 thích hoa, khách 6 thích lương thực
  });
  it('tự bày sau khi hái, chừa đủ cho đơn; tắt thì thôi', () => {
    const s = fresh();
    s.orders = [0, 1, 2].map((place) => ({ id: place + 1, place, items: place ? [] : [{ crop: 'carrot', n: 1 }], gold: 1, xp: 1, dust: 0, at: NOON }));
    s.produce = { carrot: 3, 'carrot.gold': 1 };
    ok(applyAction(s, { type: 'auto', on: true }, NOON, half));
    expect([s.extra.shop.goods, s.produce]).toEqual([[{ item: 'carrot', n: 2 }], { carrot: 1, 'carrot.gold': 1 }]);
    ok(applyAction(s, { type: 'plant', slots: [0], crop: 'carrot' }, NOON, half));
    ok(applyAction(s, { type: 'harvest', slots: [0] }, NOON + 40_000, half));
    expect(s.extra.shop.goods[0].n).toBe(3);
    ok(applyAction(s, { type: 'auto', on: false }, NOON + 41_000, half));
    ok(applyAction(s, { type: 'plant', slots: [0], crop: 'carrot' }, NOON + 41_000, half));
    ok(applyAction(s, { type: 'harvest', slots: [0] }, NOON + 59_000 + 30_000, half));
    expect(s.produce.carrot).toBe(2);
  });
  it('danh tiếng mở cấp tiệm, thêm kệ và mái che; mái Sao Phố Mây chỉ dành cho top tuần', () => {
    const s = fresh(), look = { avatar: 'crop:carrot', title: s.extra.look.title, awning: 'jade', sign: 'Góc Nắng', hello: 'Mời bạn ghé chơi!' };
    expect(G.shopRank(s)).toBe(0); bad(G.setLook(s, look));
    s.extra.shop.served = 1000; s.stats.hearts = 50;
    expect(G.shopRank(s)).toBe(2); ok(G.setLook(s, look)); bad(G.setLook(s, { ...look, awning: 'star' }));
    G.tick(s, NOON, half); G.tick(s, NOON, half);
    expect(s.extra.shop.shelves.length).toBe(SHOP.shelves + 1);
    s.extra.crown = { week: 1, place: 2, n: 1 };
    ok(G.setLook(s, { ...look, awning: 'star', title: STREET_TITLE }));
    for (const x of [SHOP.ranks, SHOP.rankShelves, RANK_NAMES]) expect(x.length).toBe(SHOP.ranks.length);
    expect(GUESTS.length).toBe(SHOP.tastes.length);
  });
  it('chậu quà không bán được, ghép từ chậu quà cũng vậy', () => {
    const { s, ids: [a, b] } = withPots('clay', 'clay');
    G.findPot(s, a)!.bound = true; s.gold = 1e6;
    expect(ok(G.fuse(s, a, b, half)).pot.bound).toBe(true);
    expect(ok(G.fuse(s, 5, 6, half)).pot.bound).toBeUndefined();
  });
  it('chậu trưng bày không trồng, không ghép, không làm phôi được', () => {
    const { s, ids: [a, b] } = withPots('mint', 'mint');
    ok(G.setStand(s, 0, a, T0));
    bad(G.setStand(s, 1, a, T0)); bad(G.placePot(s, 5, a)); bad(G.fuse(s, a, b, half)); bad(G.recycle(s, [a])); bad(G.forge(s, b, [a], half));
    bad(G.setStand(s, 1, 1, T0)); bad(G.setStand(s, 3, b, T0)); bad(G.setStand(s, 1, null, T0));
    for (let i = 0; i < 3; i++) ok(G.addStand(s));
    bad(G.addStand(s));
    ok(G.setStand(s, 5, b, T0));
  });
  it('kệ hoa lấy một món từ kho và trả lại khi cất', () => {
    const s = fresh();
    bad(G.setShelf(s, 0, 'carrot.gold', NOON));
    s.produce = { 'carrot.gold': 1, carrot: 1 };
    ok(G.setShelf(s, 0, 'carrot.gold', NOON));
    expect([s.produce['carrot.gold'], G.beauty(s)]).toEqual([0, 20]);
    ok(G.setShelf(s, 0, 'carrot', NOON));
    expect(s.produce).toEqual({ 'carrot.gold': 1, carrot: 0 });
    ok(G.setShelf(s, 0, null, NOON)); bad(G.setShelf(s, 0, null, NOON)); bad(G.setShelf(s, 4, 'carrot', NOON));
    expect(s.produce).toEqual({ 'carrot.gold': 1, carrot: 1 });
  });
  it('chỉ chọn được hình và danh hiệu đã có', () => {
    const s = fresh();
    const look = { avatar: 'pot:clay', title: 'Người mới lên mây', awning: 'sky', sign: 'Góc Nắng', hello: 'Mời bạn ghé chơi!' };
    ok(G.setLook(s, look));
    expect([s.extra.look.avatar, s.extra.shop.sign]).toEqual(['pot:clay', 'Góc Nắng']);
    for (const x of [{ avatar: 'pot:angel' }, { avatar: 'crop:lotus' }, { avatar: 'clay' }, { avatar: 'pot:clay:x' }, { title: 'Thợ rèn mây' }, { sign: 'Chữ tự do' }, { awning: 'x' }]) bad(G.setLook(s, { ...look, ...x }));
  });
});

describe('vòng quay', () => {
  const rich = () => { const s = G.newGame(T0); s.gold = s.gems = 1e9; return s; };
  it('tỷ lệ cộng lại đủ 100%', () => { for (const w of Object.values(WHEELS)) expect(w.odds.reduce((a, b) => a + b)).toBe(10_000); });
  it('trừ đúng tiền, từ chối số lượt lạ hoặc thiếu tiền', () => {
    const s = G.newGame(T0);
    expect([ok(G.wish(s, 'gem', 1, seq(0.9, 0))).pots.length, s.gems, s.gold]).toEqual([1, 20, START_GOLD]);
    expect([ok(G.wish(s, 'gold', 1, seq(0.9, 0))).pots.length, s.gems, s.gold]).toEqual([1, 20, START_GOLD - WHEELS.gold.cost]);
    bad(G.wish(s, 'gem', 10, seq())); bad(G.wish(s, 'gold', 1, seq())); bad(G.wish(rich(), 'gold', 3, seq())); bad(G.wish(rich(), 'gold', 0, seq()));
    expect(s.extra.wish).toMatchObject({ gold: 1, gem: 1, n: 2 });
  });
  it('từng mốc tỷ lệ ra đúng độ hiếm', () => {
    const at = (wheel: 'gold' | 'gem', roll: number) => potDef(ok(G.wish(rich(), wheel, 1, seq(roll / 10_000, 0))).pots[0].def).rarity;
    expect([0, 1, 9, 10, 149, 150, 1609, 1610, 9999].map((r) => at('gold', r))).toEqual([4, 3, 3, 2, 2, 1, 1, 0, 0]);
    expect([4, 5, 104, 105, 1504, 1505, 9999].map((r) => at('gem', r))).toEqual([4, 3, 3, 2, 2, 1, 1]);
  });
  it('lâu chưa trúng thì tỷ lệ tăng dần, trúng rồi thì về như đầu', () => {
    for (const id of ['gold', 'gem'] as const) {
      const { odds, pity } = WHEELS[id], s = rich(), base = odds.slice(pity.rarity).reduce((a, b) => a + b);
      const hit = (n: number, roll: number) => { s.extra.wish[id] = n; return potDef(ok(G.wish(s, id, 1, seq(roll / 10_000, 0))).pots[0].def).rarity >= pity.rarity; };
      expect([hit(pity.from - 1, base - 1), hit(pity.from - 1, base)]).toEqual([true, false]);
      expect([hit(pity.from + 4, base + 5 * pity.step - 1), hit(pity.from + 4, base + 5 * pity.step)]).toEqual([true, false]);
      expect(hit(pity.after + 15, 9999)).toBe(true); // vườn đang đếm quá mốc mới thì lượt tới có ngay
      expect(s.extra.wish[id]).toBe(0);
    }
  });
  it('quay 10 luôn có chậu bậc bảo đảm, quay mãi chưa trúng thì chắc chắn có', () => {
    for (const id of ['gold', 'gem'] as const) {
      const w = WHEELS[id], s = rich(), low = () => 0.99999;
      expect(Math.max(...ok(G.wish(s, id, 10, low)).pots.map((p) => potDef(p.def).rarity))).toBe(w.sure);
      let n = 10, r = w.sure >= w.pity.rarity ? 9 : 0;
      if (r) continue;
      while (r < w.pity.rarity) { r = potDef(ok(G.wish(s, id, 1, low)).pots[0].def).rarity; n++; }
      expect([n, s.extra.wish[id]]).toEqual([w.pity.after, 0]);
    }
  });
});

const game = () => G.newGame(0);

describe('mua bằng Kim Cương', () => {
  it('chậu tự chọn đúng mẫu, trừ Thần Thoại', () => {
    const s = game(); s.gems = 1100;
    expect(G.buyGemPot(s, 'neon')).toMatchObject({ ok: true, pot: { def: 'neon' } });
    expect(s.gems).toBe(100);
    expect(G.buyGemPot(s, 'crescent')).toMatchObject({ ok: false, error: 'Không đủ Kim Cương' });
    expect(G.buyGemPot(s, 'angel').ok).toBe(false);
  });
  it('cây chỉ mở sớm trong vài loại kế tiếp', () => {
    const s = game(); s.gems = 1000;
    expect(G.nextCrops(s).map((c) => c.id)).toEqual(['strawberry', 'sunflower', 'pumpkin']);
    expect(G.buyGemCrop(s, 'starflower').ok).toBe(false);
    expect(G.buyGemCrop(s, 'pumpkin').ok).toBe(true);
    expect(s.gems).toBe(1000 - G.gemCropPrice('pumpkin'));
    expect(G.buyGemCrop(s, 'pumpkin').ok).toBe(false);
    s.gold = 100;
    expect(G.plantCrop(s, 0, 'pumpkin', 0).ok).toBe(true);
  });
});

describe('hứng sao và hành trình', () => {
  it('ba lượt có thưởng mỗi ngày, điểm cao tới mấy cũng có trần', () => {
    const s = game(); G.tick(s, 0, () => 0.5);
    const top = G.playGame(s, 99999), low = G.playGame(s, 0);
    expect(top).toMatchObject({ ok: true, medal: 3, gems: 1 });
    expect(low).toMatchObject({ ok: true, medal: 0, gems: 0 });
    expect(G.playGame(s, 5).ok).toBe(true);
    expect(G.playGame(s, 5).ok).toBe(false);
    G.tick(s, 86_400_000, () => 0.5);
    expect(G.playGame(s, 5).ok).toBe(true);
  });
  it('chặng chỉ nhận quà khi xong cả ba việc', () => {
    const s = game();
    s.stats.harvests = 15; s.stats.delivered = 2;
    expect(G.nextChapter(s, () => 0).ok).toBe(false);
    s.stats.enhances = 2;
    expect(G.nextChapter(s, () => 0).ok).toBe(true);
    expect(s.extra.journey).toBe(1);
    expect(G.nextChapter(s, () => 0).ok).toBe(false);
  });
});

describe('người làm vườn', () => {
  const H = 3_600_000, half = () => 0.5;
  const farm = () => { const s = game(); s.tiers = 6; s.level = 20; s.gold = 100_000; while (s.slots.length < 48) s.slots.push({ pot: null, plant: null }); G.tick(s, 0, half); return s; };
  it('Thỏ hái cây chín, không trồng lại, không tính nhiệm vụ', () => {
    const s = farm();
    for (let i = 0; i < 4; i++) G.plantCrop(s, i, 'sunflower', 0);
    expect(G.hire(s, 'rabbit', 0, null, 0, 0, half).ok).toBe(true);
    G.tick(s, H, half);
    const j = s.extra.helpers.jobs[0];
    expect(j).toMatchObject({ done: false, got: { sunflower: 4 } });
    expect(s.produce.sunflower).toBe(4);
    expect(s.slots[0].plant).toBeNull();
    expect([s.stats.harvests, s.daily.harvest, s.extra.grown.sunflower]).toEqual([0, 0, undefined]);
    G.tick(s, 4 * H, half);
    expect(j.done).toBe(true);
  });
  it('Gấu trồng lại bằng túi hạt, dừng khi hết ca và trả hạt thừa', () => {
    const s = farm(), fee = G.helperFee(s, 'bear');
    expect(G.hire(s, 'bear', 0, 'sunflower', 72, 0, half).ok).toBe(true);
    expect(s.gold).toBe(100_000 - fee - 72 * cropDef('sunflower').seed);
    G.tick(s, 100 * H, half);
    const j = s.extra.helpers.jobs[0];
    expect(j).toMatchObject({ done: true, seeds: 0, planted: 36, got: { sunflower: 32 } }); // 9 vòng, 4 chậu; lượt trồng cuối chờ người chơi
    expect(s.gold).toBe(100_000 - fee - 36 * cropDef('sunflower').seed);
    expect(s.slots[0].plant).not.toBeNull();
  });
  it('tính một lần hay nhiều lần cũng ra như nhau', () => {
    const run = (step: number) => { const s = farm(); G.buyHelper(Object.assign(s, { gems: 600 }), 'fox'); G.hire(s, 'fox', 0, 'pumpkin', 40, 0, half); for (let t = step; t <= 8 * H; t += step) G.tick(s, t, half); return [s.produce, s.slots, s.extra.helpers, s.xp, s.level, s.gold]; };
    expect(run(8 * H)).toEqual(run(10 * 60_000));
  });
  it('một người một tầng, một tầng một người, có giới hạn số người', () => {
    const s = farm();
    expect(G.helperRoom(s)).toBe(2);
    expect(G.hire(s, 'owl', 0, null, 0, 0, half).ok).toBe(false);
    expect(G.hire(s, 'rabbit', 9, null, 0, 0, half).ok).toBe(false);
    expect(G.hire(s, 'rabbit', 0, 'carrot', 3, 0, half).ok).toBe(false);
    expect(G.hire(s, 'rabbit', 0, null, 0, 0, half).ok).toBe(true);
    expect(G.hire(s, 'rabbit', 1, null, 0, 0, half).ok).toBe(false);
    expect(G.hire(s, 'frog', 0, null, 0, 0, half).ok).toBe(false);
    expect(G.hire(s, 'frog', 1, null, 0, 0, half).ok).toBe(true);
    expect(G.hire(s, 'bear', 2, 'carrot', 8, 0, half)).toMatchObject({ error: 'Đã đủ số người làm cùng lúc' });
    expect(G.dismiss(s, 0).ok).toBe(true);
    expect(G.dismiss(s, 0).ok).toBe(false);
    expect(G.hire(s, 'bear', 2, 'carrot', 73, 0, half).ok).toBe(false);
    expect(G.hire(s, 'bear', 2, 'carrot', -1, 0, half).ok).toBe(false);
    const gold = s.gold;
    expect(G.hire(s, 'bear', 2, 'carrot', 10, 0, half).ok).toBe(true); // tầng chưa có chậu nên hạt còn nguyên
    G.dismiss(s, 2);
    expect(s.gold).toBe(gold - G.helperFee(s, 'bear'));
  });
});

it('chậu nổi bật đổi mỗi tuần và ra nhiều hơn các chậu cùng bậc', () => {
  expect(G.featured('gem', 4)).not.toEqual(G.featured('gem', 11));
  expect(G.featured('gem', 4)).toEqual(G.featured('gem', 10));
  const s = game(); s.gems = 1e9; s.daily.day = 4;
  let k = 1; const rng = () => (k = (k * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const n: Record<string, number> = {};
  for (let i = 0; i < 3000; i++) { s.pots = []; for (const p of (G.wish(s, 'gem', 10, rng) as { pots: G.Pot[] }).pots) n[p.def] = (n[p.def] ?? 0) + 1; }
  const [star3, star2] = G.featured('gem', 4), sum = (r: number) => C.POTS.filter((p) => p.rarity === r).reduce((a, p) => a + (n[p.id] ?? 0), 0);
  expect(n[star3] / sum(3)).toBeCloseTo(2 / 3, 1); // nửa số lần trúng ngay, lệch thì lần sau chắc chắn: cứ 3 lần có 2
  expect(n[star2] / sum(2)).toBeCloseTo(0.5 + 0.5 / 7, 1);
});

describe('luật mới từ M12 đến M15', () => {
  const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, NOON = 100 * DAY, half = () => 0.5;
  const garden = (...defs: string[]) => { const { s, ids } = withPots(...defs); s.level = 999; s.tiers = 100; ids.forEach((id, i) => { s.slots[4 + i] = { pot: id, plant: null }; }); return s; };
  /** Lúc đầu tiên từ `from` thỏa điều kiện. */
  const when = (test: (now: number) => boolean, from = NOON) => { let t = from; while (!test(t)) t += 15_000; return t; };
  const calm = when((t) => !G.weatherAt(t) && !G.weatherAt(t + 5 * MIN) && G.phaseOf(t) === 1);

  it('đào cây: mất hạt, đất nghỉ một phút, cây chín thì không đào', () => {
    const s = garden();
    ok(G.plantCrop(s, 0, 'corn', calm)); const gold = s.gold;
    ok(G.dig(s, 0, calm + MIN)); bad(G.dig(s, 0, calm + MIN));
    expect(s.gold).toBe(gold);
    bad(G.plantCrop(s, 0, 'corn', calm + 2 * MIN - 1)); ok(G.plantCrop(s, 0, 'carrot', calm + 2 * MIN));
    bad(G.dig(s, 0, calm + 10 * MIN));
  });
  it('mọi phần giảm giờ cộng lại không quá nửa giờ gốc, riêng món tăng tốc trừ đúng như ghi', () => {
    const s = garden('angel', 'angel'), base = 60 * MIN * cropDef('durian').minutes / 60;
    s.extra.grown.durian = STARS[4]; s.extra.clean = 25; s.extra.bag = { goldTicket: 0, gemTicket: 0, compost: 9, silt: 9, sundial: 9 };
    s.decor = DECOR.map((d) => d.id); C.GROUND.forEach((g, i) => { s.extra.ground.placed[i] = g.id; });
    const sunny = when((t) => G.weatherAt(t)?.kind === 'sun');
    expect(G.growMs(s, 'durian', 4, sunny)).toBe(base / 2);
    ok(G.plantCrop(s, 4, 'durian', sunny));
    expect(s.slots[4].plant!.readyAt).toBe(sunny + base / 2);
    ok(G.boost(s, 'compost', 4, sunny + MIN));
    expect(s.slots[4].plant!.readyAt).toBe(sunny + base / 2 - base * 0.15);
  });
  it('cây 40 phút dùng Nước phù sa thì còn đúng 10 phút, cây sắp chín thì chín ngay', () => {
    const s = garden(); s.extra.bag.silt = 2;
    for (const [i, left] of [[0, 40], [1, 12]]) s.slots[i].plant = { crop: 'mango', plantedAt: calm - HOUR, readyAt: calm + left * MIN, watered: true };
    ok(G.boost(s, 'silt', 0, calm)); expect(s.slots[0].plant!.readyAt).toBe(calm + 10 * MIN);
    ok(G.boost(s, 'silt', 1, calm)); expect(s.slots[1].plant!.readyAt).toBe(calm);
  });
  it('thời tiết: ai cũng gặp cùng lúc, 6 đến 8 đợt mỗi ngày, mưa tưới cả vườn', () => {
    const kinds = new Set<string>();
    for (let d = 0; d < 20; d++) {
      const seen = new Set<number>();
      for (let t = d * DAY; t < (d + 1) * DAY; t += MIN) { const w = G.weatherAt(t); if (w && w.kind !== 'after') { seen.add(w.from); kinds.add(w.kind); } }
      expect(seen.size).toBeGreaterThanOrEqual(6); expect(seen.size).toBeLessThanOrEqual(9);
    }
    expect(kinds).toEqual(new Set(['sun', 'rain']));
    const rain = when((t) => G.weatherAt(t)?.kind === 'rain'), from = G.weatherAt(rain)!.from, s = garden();
    G.tick(s, from - 20 * MIN, half);
    ok(G.plantCrop(s, 1, 'mango', from - 20 * MIN));
    const before = s.slots[1].plant!.readyAt;
    G.tick(s, from + 3 * HOUR, half);
    expect(s.slots[1].plant).toMatchObject({ watered: true, readyAt: Math.floor(before - (before - from) * 0.1) });
  });
  it('đặc tính chỉ có tác dụng đúng lúc; thuộc tính +14 tính theo cấp', () => {
    const s = garden('neon'), night = when((t) => G.phaseOf(t) === 3 && !G.weatherAt(t));
    expect([G.knackOn('neon', 'tulip', calm), G.knackOn('neon', 'tulip', night), G.knackOn('woodblock', 'carrot', calm), G.knackOn('woodblock', 'tulip', calm)]).toEqual([false, true, true, false]);
    const p = G.findPot(s, s.slots[4].pot)!;
    bad(G.setTrait(s, p.id, 'golden'));
    p.plus = 14; ok(G.setTrait(s, p.id, 'golden')); bad(G.setTrait(s, p.id, 'golden'));
    const dust = s.dust; ok(G.setTrait(s, p.id, 'aroma')); expect(dust - s.dust).toBe(C.TRAIT_COST);
    expect([14, 15, 16, 13].map((plus) => { p.plus = plus; return G.traitPct(p, 'aroma'); })).toEqual([10, 18, 30, 0]);
    p.plus = 16; s.slots[4].plant = { crop: 'corn', plantedAt: 0, readyAt: calm, watered: false };
    const r = ok(G.harvest(s, 4, calm, half));
    expect(r.tip).toBe(Math.floor(cropDef('corn').price * r.amount * 0.3));
  });
  it('Rồng Tiên: đủ trăm lần hái thì nở một vé', () => {
    const s = garden('dragonfairy');
    s.extra.eggs = 98;
    const reap = () => { s.slots[4].plant = { crop: 'corn', plantedAt: 0, readyAt: calm, watered: false }; return ok(G.harvest(s, 4, calm, half)).egg; };
    expect([reap(), reap(), s.extra.bag.gemTicket]).toEqual([false, true, 1]);
  });
  it('cây đúng vụ bán đắt hơn 15%, bốn mùa xoay vòng theo tuần', () => {
    const s = garden();
    expect([0, 1, 2, 3, 4].map((w) => (G.seasonOf(NOON + w * 7 * DAY) - G.seasonOf(NOON) + 4) % 4)).toEqual([0, 1, 2, 3, 0]);
    const summer = when((t) => G.seasonOf(t) === 1), other = summer + 7 * DAY, sell = (t: number) => { s.extra.shop.goods = []; s.extra.shop.since = t; s.produce = { mango: 5 }; ok(G.stock(s, 'mango', 5, t)); return G.guests(s, t + HOUR).till; };
    expect(sell(summer) / sell(other)).toBeCloseTo(1.15, 2);
  });
  it('nhắm chậu Huyền Thoại: lệch một lần thì lần sau chắc chắn đúng, đổi chậu vẫn giữ bảo hiểm', () => {
    const s = garden(); s.gems = 1e6; s.extra.wish.gem = 40;
    bad(G.setAim(s, 'clay')); ok(G.setAim(s, 'halong'));
    expect(s.extra.wish.gem).toBe(40);
    const pull = (v: number) => ok(G.wish(s, 'gem', 1, seq(0.005, v))).pots[0].def;
    expect(pull(0.4)).toBe('halong');
    expect(pull(0.9)).not.toBe('halong'); expect(s.extra.wish.sure).toBe(true);
    expect([pull(0.99), s.extra.wish.sure]).toEqual(['halong', false]);
  });
  it('vé ước dùng thay tiền', () => {
    const s = garden(), gold = s.gold;
    bad(G.wish(s, 'gold', 1, half, true));
    s.extra.bag.goldTicket = 1; ok(G.wish(s, 'gold', 1, half, true));
    expect([s.gold, s.extra.bag.goldTicket]).toEqual([gold, 0]);
    s.extra.bag.goldTicket = 8; bad(G.wish(s, 'gold', 10, half, true));
    s.extra.bag.goldTicket = 10; expect(ok(G.wish(s, 'gold', 10, half, true)).pots).toHaveLength(10); // 10 lượt tính 9 vé
    expect(s.extra.bag.goldTicket).toBe(1);
  });
  it('Xanh mát: trang trí, bộ, món trùng nửa điểm, sạch sẽ giảm dần tới sàn', () => {
    const s = garden(), g = C.GROUND;
    expect(G.greenOf(s)).toMatchObject({ decor: 0, clean: 15, lush: 0, level: 0 });
    s.gold = 1e9; ok(G.buyGround(s, 'hat')); ok(G.buyGround(s, 'hat')); ok(G.layGround(s, 0, 'hat'));
    expect(G.greenOf(s).decor).toBe(4); ok(G.layGround(s, 1, 'hat')); expect(G.greenOf(s).decor).toBe(6); bad(G.layGround(s, 2, 'hat'));
    ok(G.shiftGround(s, 0, 5)); bad(G.shiftGround(s, 0, 5)); ok(G.layGround(s, 5, null));
    g.forEach((x, i) => { s.extra.ground.placed[i] = x.id; }); s.decor = DECOR.map((d) => d.id);
    expect(G.greenOf(s).decor).toBe(C.GREEN.decor);
    G.tick(s, NOON, half); for (let i = 0; i < 5; i++) ok(G.tidyUp(s, i)); bad(G.tidyUp(s, 0)); bad(G.tidyUp(s, 5));
    expect(s.extra.clean).toBe(25);
    G.tick(s, NOON + DAY, half); expect(s.extra.clean).toBe(19);
    G.tick(s, NOON + 9 * DAY, half); expect(s.extra.clean).toBe(C.GREEN.floor);
  });
  it('vườn tiên: đơn đặc biệt cách 16 giờ', () => {
    const s = garden(); G.tick(s, NOON, half);
    expect(G.specialDue(s)).toBe(NOON + 17 * HOUR);
    s.decor = DECOR.map((d) => d.id); C.GROUND.forEach((g, i) => { s.extra.ground.placed[i] = g.id; }); s.extra.clean = 25;
    ['corn', 'tulip', 'grape', 'tomato', 'tea'].forEach((crop, i) => { s.slots[i].plant = { crop, plantedAt: 0, readyAt: 0, watered: true }; });
    expect([G.greenOf(s).level, G.specialDue(s)]).toEqual([4, NOON + 16 * HOUR]);
  });
  it('món tăng tốc: có bao nhiêu dùng bấy nhiêu, cây chín thì dừng', () => {
    const s = garden(); s.extra.bag.silt = 20; s.extra.bag.sundial = s.extra.bag.compost = 1;
    ok(G.plantCrop(s, 0, 'mango', calm)); ok(G.plantCrop(s, 1, 'mango', calm)); const at = s.slots[0].plant!.readyAt;
    ok(G.boost(s, 'silt', 0, calm)); expect(at - s.slots[0].plant!.readyAt).toBe(30 * MIN); ok(G.boost(s, 'silt', 0, calm)); expect(at - s.slots[0].plant!.readyAt).toBe(60 * MIN);
    expect(ok(G.boost(s, 'sundial', 3, calm)).slots).toEqual([0, 1]);
    bad(G.boost(s, 'sundial', 0, calm)); ok(G.boost(s, 'compost', 0, calm)); expect(s.slots[0].plant!.used).toEqual(['silt', 'sundial', 'compost']);
    ok(G.plantCrop(s, 2, 'mango', calm)); s.extra.bag.sundial = 2; s.extra.bag.compost = 1;
    const plan = G.boostPlan(s, s.slots[2].plant!, calm); expect(plan.steps[0].item).toBe('sundial'); expect(plan.readyAt).toBe(calm);
    for (const b of plan.steps) expect(ok(G.boost(s, b.item, 2, calm, b.n)).n).toBe(b.n);
    expect(s.slots[2].plant!.readyAt).toBe(plan.readyAt);
    bad(G.boost(s, 'silt', 2, calm)); s.extra.bag.silt = 50; ok(G.plantCrop(s, 3, 'mango', calm));
    const used = ok(G.boost(s, 'silt', 3, calm, 50)).n; expect(used).toBeLessThan(50); expect([s.slots[3].plant!.readyAt, s.extra.bag.silt]).toEqual([calm, 50 - used]); // chỉ trừ số món đã dùng
    s.tiers = 1; s.produce.corn = 100; s.produce.carrot = 1; bad(G.brew(s, 'carrot', 1)); expect(ok(G.brew(s, 'corn', 100)).compost).toBe(Math.floor(cropDef('corn').price)); 
  });
  it('rương ngày, rương tuần, quà quay lại', () => {
    const s = garden(); G.tick(s, NOON, half);
    bad(G.openChest(s, half)); s.daily.claimed = G.questsOf(s.daily.day).map((q) => q.id); ok(G.openChest(s, half)); bad(G.openChest(s, half));
    bad(G.openWeek(s, half));
    Object.assign(s.stats, { harvests: 150, delivered: 12, enhances: 10 }); s.extra.shop.served = 250; s.extra.plays = 6;
    expect(ok(G.openWeek(s, half)).bag).toEqual({ gemTicket: 1, sundial: 1 }); bad(G.openWeek(s, half));
    bad(G.comeback(s, half)); G.tick(s, NOON + 8 * DAY, half); ok(G.comeback(s, half)); bad(G.comeback(s, half));
  });
  it('hành trình cho kinh nghiệm theo cấp; người đã xong chặng cũ được nhận bù một lần', () => {
    const s = G.newGame(NOON); s.extra.journey = 3; s.level = 30;
    G.tick(s, NOON, half); const { level, xp } = s; G.tick(s, NOON, half);
    expect([s.extra.paid, s.level > 30, s.level, s.xp]).toEqual([3, true, level, xp]);
  });
  it('gợi ý trồng: đơn còn thiếu, rồi nhiệm vụ, rồi cây lời nhất', () => {
    const s = G.newGame(NOON); s.level = 10; s.tiers = 3; s.gold = 1e5; G.tick(s, NOON, half);
    const first = G.suggest(s, NOON, 60);
    expect(first).toMatchObject({ why: 'order', order: { id: s.orders[0].id } });
    s.produce = Object.fromEntries(CROPS.map((c) => [c.id, 500]));
    s.daily.claimed = G.questsOf(s.daily.day).map((q) => q.id);
    expect(G.suggest(s, NOON, 60)).toMatchObject({ why: 'gain' });
    expect(cropDef(G.suggest(s, NOON, 5).crop).minutes).toBeLessThanOrEqual(5);
  });
  it('thân thiết: đúng món mình thích thì tiến nhanh hơn, mỗi ngày một lần', () => {
    const s = garden(); s.daily.day = 5; s.produce = { carrot: 9, corn: 9 };
    expect(ok(G.treat(s, 'rabbit', 'carrot'))).toEqual({ ok: true, liked: true, level: 1, up: true });
    bad(G.treat(s, 'rabbit', 'corn')); s.daily.day = 6; expect(ok(G.treat(s, 'rabbit', 'corn')).liked).toBe(false);
  });
  it('trang phục: mua một lần, mặc đúng chỗ, về kiểu cũ được', () => {
    const s = garden();
    ok(G.buyStyle(s, 'terrace')); bad(G.buyStyle(s, 'terrace')); expect(s.extra.wear.scene).toBe('terrace');
    bad(G.wear(s, 'front', 'terrace')); ok(G.wear(s, 'scene', null)); ok(G.wear(s, 'scene', 'terrace'));
  });
  it('52 chậu, cây xếp đúng thứ tự tầng, chậu từ Hiếm tới Huyền Thoại có đặc tính', () => {
    expect([0, 1, 2, 3, 4].map((r) => POTS.filter((p) => p.rarity === r).length)).toEqual([9, 14, 15, 10, 4]);
    CROPS.forEach((c, i) => { if (i) expect(c.tier).toBeGreaterThanOrEqual(CROPS[i - 1].tier); });
    for (const p of POTS) { expect(!!p.knack).toBe(p.rarity > 0 && p.rarity < 4); expect(!!p.group).toBe(p.rarity < 4); expect(p.story.length).toBeGreaterThan(10); }
  });
  it('ngồi cùng vườn: đủ 25 phút mới có quà, mỗi ngày bốn lần, đủ mốc thì tặng đồ', () => {
    const s = garden(); s.extra.today.sits = 0; let now = NOON; const gold = s.gold, dust = s.dust;
    bad(G.standUp(s, now)); ok(G.sitDown(s, now));
    expect(ok(G.standUp(s, now + G.SIT_MS - 1))).toMatchObject({ done: false, gold: 0 }); expect(s.extra.sit.n).toBe(0);
    for (let i = 1; i <= C.SIT.perDay + 1; i++) {
      ok(G.sitDown(s, now)); now += G.SIT_MS; const r = ok(G.standUp(s, now));
      expect(r).toMatchObject({ done: true, gold: i > C.SIT.perDay ? 0 : C.SIT.gold * s.tiers, item: C.SIT.marks.find((m) => m.n === i)?.item ?? null });
    }
    expect([s.gold - gold, s.dust - dust]).toEqual([C.SIT.perDay * C.SIT.gold * s.tiers, C.SIT.perDay * C.SIT.dust]);
  });
  it('khách quen: đủ tim mới có thư, mở lần lượt từng lá', () => {
    const s = garden(); bad(G.openLetter(s, 'rabbit', half)); bad(G.openLetter(s, 'nobody', half));
    s.extra.folk.rabbit = { n: C.FOLK.at[1], read: 0 }; expect(G.lettersOf(s, 'rabbit')).toBe(2);
    ok(G.openLetter(s, 'rabbit', half)); ok(G.openLetter(s, 'rabbit', half)); bad(G.openLetter(s, 'rabbit', half));
    for (const who of Object.keys(C.FOLK.who)) expect(C.FOLK.who[who]).toBeLessThan(GUESTS.length);
  });
  it('Tết: cứ hai ngày một phong bao, mở bù được, hết Tết thì thôi', () => {
    const s = garden(); s.daily.day = C.TET.from - 1; bad(G.openTet(s, half));
    s.daily.day = C.TET.from; ok(G.openTet(s, half)); bad(G.openTet(s, half));
    s.daily.day = C.TET.to; for (let i = 1; i < C.TET.prizes.length; i++) expect(ok(G.openTet(s, half)).item).toBe(i === C.TET.prizes.length - 1 ? C.TET.item : null);
    bad(G.openTet(s, half)); s.extra.tet = { year: 0, n: 0 }; s.daily.day = C.TET.to + 1; bad(G.openTet(s, half));
  });
});
