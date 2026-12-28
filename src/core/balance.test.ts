// Kiểm tra cân bằng dài hạn bằng người chơi ảo. Xem bảng số: npm run balance
import { expect, it } from 'vitest';
import { CROPS, POTS } from './config';
import { PROFILES, simulate } from './sim';

const [light, steady, heavy] = [120, 120, 60].map((days, i) => simulate(PROFILES[i], days, 7));

it('in bảng cân bằng', () => {
  [light, steady, heavy].forEach((r, i) => {
    console.log(`${PROFILES[i].name}\n${[1, 3, 7, 14, 30, 60, 90, 120].filter((d) => r.at[d]).map((d) => `${d}: ${JSON.stringify(r.at[d])}`).join('\n')}`);
    console.log('ngày mở tầng 2,3,5,10,15,20,25,30:', [2, 3, 5, 10, 15, 20, 25, 30].map((t) => r.tierDay[t]).join(' '));
  });
});

it('lên tầng đều tay: nhanh lúc đầu, chậm dần, không ai đứng yên', () => {
  expect(steady.tierDay[2]).toBe(1); // mở tầng 2 ngay buổi đầu
  expect(steady.tierDay[3]).toBeLessThanOrEqual(3);
  expect(steady.tierDay[5]).toBeLessThanOrEqual(7);
  expect(steady.tierDay[10]).toBeGreaterThanOrEqual(14);
  expect(steady.tierDay[10]).toBeLessThanOrEqual(30);
  expect(light.at[120].tiers).toBeGreaterThanOrEqual(7);
  for (const r of [light, steady, heavy]) expect(r.at[30].stocked).toBeLessThan(r.at[30].goldIn * 0.05); // khách mua kịp, hàng không bị ứ trên quầy
  expect(steady.at[1].goldIn).toBeLessThan(3000); // ngày đầu phải chờ khách, tiền không về ào ạt
  expect(heavy.at[60].tiers).toBeLessThan(35); // còn rất xa tầng 100
});

it('Gold không bị ứ, luôn còn chỗ để tiêu', () => {
  for (const [r, d] of [[light, 120], [steady, 120], [heavy, 60]] as const) expect(r.at[d].gold).toBeLessThan(r.at[d].goldIn * 0.25);
  expect(steady.at[60].album).toBeGreaterThanOrEqual(POTS.length - 4); // người chơi ảo đem chậu hiếm đi trồng và trưng bày nên thiếu vài mẫu cuối
});

it('Bụi Mây không lệch quá xa giữa người chơi ít và nhiều', () => {
  expect(heavy.at[30].dustIn / light.at[30].dustIn).toBeLessThan(10);
});

it('cà rốt không dẫn đầu mặt nào; cây mở sau lời hơn cây cũ cùng thời lượng', () => {
  const [carrot, ...rest] = CROPS;
  for (const f of [(c: typeof carrot) => c.price - c.seed, (c: typeof carrot) => c.xp, (c: typeof carrot) => c.dust]) {
    const perHour = (c: typeof carrot) => (f(c) * 60) / c.minutes;
    expect(Math.max(...rest.map(perHour))).toBeGreaterThan(perHour(carrot));
  }
  // Mở tầng mới thì luôn có cây ngắn (tới một giờ) lời mỗi phút hơn các cây ngắn trước đó, đo sau mỗi vài tầng
  const quick = (tier: number, f: (c: typeof carrot) => number) => Math.max(...rest.filter((c) => c.tier <= tier && c.minutes <= 120).map((c) => f(c) / c.minutes));
  for (const f of [(c: typeof carrot) => c.price - c.seed, (c: typeof carrot) => c.xp]) for (const [a, b] of [[2, 3], [3, 8], [8, 9], [9, 13], [13, 22], [22, 35]]) expect(quick(b, f), `tầng ${b}`).toBeGreaterThan(quick(a, f));
  for (const a of CROPS) for (const b of CROPS) if (b.tier > a.tier && b.minutes >= a.minutes) expect(b.price - b.seed, `${b.id} so với ${a.id}`).toBeGreaterThan(a.price - a.seed);
});

it('người làm vườn chỉ giúp thêm, không thay người chơi', () => {
  const gain = (i: number, days: number) => simulate({ ...PROFILES[i], helpers: ['fox', 'bear', 'frog'] }, days, 7).at[days].goldIn / [light, steady, heavy][i].at[days].goldIn;
  expect(gain(0, 40)).toBeLessThan(1.4);
  expect(gain(1, 40)).toBeLessThan(1.25);
  expect(gain(2, 14)).toBeLessThan(1.15);
}, 60_000);
