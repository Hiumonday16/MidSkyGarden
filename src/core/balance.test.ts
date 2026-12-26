// Kiểm tra cân bằng dài hạn bằng người chơi ảo. Xem bảng số: npm run balance
import { expect, it } from 'vitest';
import { CROPS } from './config';
import { PROFILES, report } from './sim';

const [light, steady, heavy] = PROFILES.map((p) => report(p));

it('in bảng cân bằng', () => {
  const albumFirst = { ...report(PROFILES[1], 60, 5, false), name: 'Đều, làm bộ sưu tập trước' };
  console.log([light, steady, heavy, albumFirst].map((r) => JSON.stringify(r)).join('\n'));
  expect(albumFirst.goalA).toBeLessThanOrEqual(30);
});

it('người chơi đều đạt mục tiêu A trong 3–4 tuần, các nhóm khác không quá lệch', () => {
  // Mục tiêu A: 3 tầng, bộ chậu cơ bản (Thường và Tốt), 3 chậu +7
  expect(steady.goalA).toBeGreaterThanOrEqual(19);
  expect(steady.goalA).toBeLessThanOrEqual(28);
  expect(light.goalA).toBeLessThanOrEqual(42);
  expect(heavy.goalA).toBeGreaterThanOrEqual(10);
});

it('sau mục tiêu A vẫn còn việc để làm', () => {
  expect(steady.seven18).toBeGreaterThan(steady.goalA + 14);
  expect(steady.left30).toBeLessThan(steady.in30 * 0.1); // Gold không bị ứ
});

it('Bụi Mây không lệch quá xa giữa người chơi ít và nhiều', () => {
  expect(heavy.dust30 / light.dust30).toBeLessThan(5);
});

it('cà rốt không dẫn đầu mặt nào, cây dài lời hơn mỗi lần trồng', () => {
  const [carrot, ...rest] = CROPS;
  for (const f of [(c: typeof carrot) => c.price - c.seed, (c: typeof carrot) => c.xp, (c: typeof carrot) => c.dust]) {
    const perHour = (c: typeof carrot) => (f(c) * 60) / c.minutes;
    expect(Math.max(...rest.map(perHour))).toBeGreaterThan(perHour(carrot));
  }
  rest.forEach((c, i) => expect(c.price - c.seed).toBeGreaterThan(CROPS[i].price - CROPS[i].seed));
});
