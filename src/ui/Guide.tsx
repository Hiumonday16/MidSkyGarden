// Hướng dẫn sáu bước đầu: làm tối xung quanh, chỉ sáng đúng chỗ cần bấm. Bỏ qua được và xem lại được trong Cài đặt.
import { useEffect, useState } from 'react';
import * as G from '../core/game';
import { focusSlot, slotRect } from '../game/GardenScene';
import { prefs, setPrefs } from '../prefs';
import { bus, store, useGame } from '../store';

interface Step { text: string; /** Lời khác khi đã mở đúng bảng. */ then?: string; done: (s: G.GameState) => boolean; /** Tìm chỗ cần sáng. Đang mở bảng thì dùng `inside`. */ slot?: (s: G.GameState) => [number, 'pot' | 'drop'] | null; outside?: string; inside?: string; wait?: (s: G.GameState) => string | null }
const planted = (s: G.GameState) => s.slots.findIndex((x) => x.plant);
const dry = (s: G.GameState) => s.slots.findIndex((x) => x.plant && !x.plant.watered && store.now() < x.plant.readyAt);
const STEPS: Step[] = [
  { text: 'Chạm vào chậu này để trồng cây đầu tiên', then: 'Chọn loại cây này để gieo', done: (s) => planted(s) >= 0 || s.stats.harvests > 0, slot: (s) => [Math.max(0, s.slots.findIndex((x) => x.pot !== null && !x.plant)), 'pot'], inside: '[data-guide=crop]' },
  { text: 'Chạm giọt nước để tưới, cây sẽ mau chín hơn', done: (s) => dry(s) < 0, slot: (s) => (dry(s) >= 0 ? [dry(s), 'drop'] : null) },
  { text: 'Cây chín rồi, chạm vào để hái', done: (s) => s.stats.harvests > 0, slot: (s) => (planted(s) >= 0 ? [planted(s), 'pot'] : null),
    wait: (s) => { const p = s.slots[planted(s)]?.plant; return p && store.now() < p.readyAt ? 'Cây đang lớn, chờ một chút. Trong lúc đó bạn trồng thêm vào các chậu trống nhé' : null; } },
  { text: 'Bày món vừa hái lên quầy cho khách mua', then: 'Chạm vào món vừa hái, rồi bấm Bày', done: (s) => s.stats.sold > 0 || s.extra.shop.goods.length > 0, outside: '[data-guide=stockAll], [data-nav=bag]', inside: '[data-guide=stock], .good' },
  { text: 'Mở mục Chậu để nâng cấp một chậu', then: 'Đập chậu lên +1 để dễ thu gấp đôi', done: (s) => s.stats.enhances > 0, outside: '[data-nav=pots]', inside: '[data-guide=strike]' },
  { text: 'Có đủ món khách đặt rồi, mở Đơn hàng nhé', then: 'Đủ hàng rồi, bấm Giao', done: (s) => s.stats.delivered > 0, outside: '[data-nav=orders]', inside: '[data-guide=deliver]:not(:disabled)',
    wait: (s) => (s.orders.some((o) => G.canDeliver(s, o, store.now())) ? null : 'Còn một bước cuối: trồng và hái đủ món khách đặt ở Đơn hàng, rồi bấm Giao') },
];
/** 0 là chưa bắt đầu, 1–6 là đang ở bước đó, -1 là đã xong hoặc bỏ qua. */
export const guiding = () => prefs.guide > 0;

export function Guide({ sheet, close }: { sheet: boolean; close: () => void }) {
  const s = useGame();
  const [, redraw] = useState(0);
  const [replay, setReplay] = useState(false);
  const at = prefs.guide, step = STEPS[at - 1];
  const go = (n: number) => { setPrefs({ guide: n > STEPS.length ? -1 : n }); if (n > STEPS.length || n < 0) setReplay(false); redraw((x) => x + 1); };
  useEffect(() => { // vườn mới tinh thì bắt đầu, vườn cũ thì coi như đã biết chơi
    if (prefs.guide === 0) go(store.state.stats.harvests || store.state.slots.some((x) => x.plant) ? -1 : 1);
    return bus.on('guide', () => { setReplay(true); close(); go(1); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (step && !replay && step.done(s)) go(at + 1); });
  useEffect(() => { if (at < 1) return; const t = setInterval(() => redraw((x) => x + 1), 120); return () => clearInterval(t); }, [at]);
  useEffect(() => { const spot = step?.slot?.(store.state); if (spot && !sheet) focusSlot(spot[0]); }, [at, step, sheet]);
  if (!step) return null;

  const waiting = replay ? null : step.wait?.(s) ?? null;
  const spot = !sheet && !waiting ? step.slot?.(s) : null;
  let box: { x: number; y: number; w: number; h: number } | null = spot ? slotRect(...spot) : null;
  if (!spot && !waiting) {
    const names = (sheet ? step.inside : step.outside) ?? '';
    const el = names.split(', ').map((q) => q && document.querySelector<HTMLElement>(q)).find((x) => x);
    const r = el ? el.getBoundingClientRect() : null;
    if (r) box = { x: r.x, y: r.y, w: r.width, h: r.height };
  }
  const low = !!box && box.y + box.h / 2 > innerHeight / 2;
  if (sheet && !box) return null; // đang xem bảng khác thì không chen vào
  const bubble: React.CSSProperties = !box ? { top: 'calc(max(10px, env(safe-area-inset-top)) + 70px)' } : low ? { bottom: innerHeight - box.y + 18 } : { top: box.y + box.h + 18 };
  return (
    <>
      {box && <div className="spotlight" aria-hidden style={{ left: box.x - 7, top: box.y - 7, width: box.w + 14, height: box.h + 14 }} />}
      <div className="bubble" role="status" style={bubble}>
        <small>Bước {at}/{STEPS.length}</small>
        <p>{waiting ?? ((sheet && step.then) || step.text)}</p>
        <div className="row"><button onClick={() => go(-1)}>{replay ? 'Thôi' : 'Bỏ qua hướng dẫn'}</button>{replay && <button className="primary" onClick={() => go(at + 1)}>{at < STEPS.length ? 'Tiếp' : 'Xong'}</button>}</div>
      </div>
    </>
  );
}
