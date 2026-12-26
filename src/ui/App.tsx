import { useEffect, useRef, useState } from 'react';
import { CROPS, QUESTS, SLOTS_PER_TIER, TIERS, cropDef, xpToNext } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { ONLINE, bus, store, useGame } from '../store';
import { BagSheet, SettingsSheet, ShopSheet, SlotSheet, TierSheet } from './sheets';
import { OrdersSheet } from './OrdersSheet';
import { PotsSheet } from './PotsSheet';
import { Village } from './Village';
import { CropImg, act, fmt, useBusy, useNow } from './bits';
import { onToast, toast } from './toast';

export type Sheet =
  | { kind: 'slot'; ix: number } | { kind: 'tier' } | { kind: 'bag' }
  | { kind: 'pots'; potId?: number } | { kind: 'orders' } | { kind: 'shop' } | { kind: 'village' } | { kind: 'settings' };

const TITLES = { tier: 'Mở tầng mây', bag: 'Kho', pots: 'Chậu', orders: 'Đơn hàng', shop: 'Cửa hàng', village: 'Làng Mây', settings: 'Cài đặt' };

const isReady = (ix: number) => { const p = store.state.slots[ix]?.plant; return !!p && store.now() >= p.readyAt; };
/** Ô đang chờ server trả lời; chạm thêm lần nữa thì bỏ qua. */
const pending = new Set<number>();

/** Thu hoạch các ô đã chín, kèm hiệu ứng. */
async function harvestSlots(slots: number[]) {
  const mine = slots.filter((ix) => !pending.has(ix));
  if (!mine.length) return;
  mine.forEach((ix) => pending.add(ix));
  const r = await act({ type: 'harvest', slots: mine }).finally(() => mine.forEach((ix) => pending.delete(ix)));
  if (!r) return;
  sfx('harvest');
  for (const h of r.items) {
    bus.emit('fx', { slot: h.slot, text: `+${h.amount}${h.dust ? '  +1 ✨' : ''}`, icon: `icon-${h.crop}`, burst: h.amount > 1 ? '⭐' : '✨' });
  }
  levelUp(r.levelUps);
}
/** Tưới các ô, hoạt ảnh chạy ngay chứ không chờ server. */
async function waterSlots(slots: number[]) {
  const mine = slots.filter((ix) => !pending.has(ix));
  if (!mine.length) return;
  mine.forEach((ix) => pending.add(ix));
  bus.emit('watering', mine);
  sfx('water');
  await act({ type: 'water', slots: mine }).finally(() => mine.forEach((ix) => pending.delete(ix)));
}
export function levelUp(ups: number) {
  if (ups) sfx('level');
  if (ups) toast(`Lên cấp ${store.state.level}!${unlockNote()}`, 'good');
}
function unlockNote() {
  const c = CROPS.find((x) => x.level === store.state.level && G.cropUnlocked(store.state, x.id));
  const t = TIERS[store.state.tiers];
  return c ? ` Mở khóa ${c.name} ${c.icon}` : t?.level === store.state.level ? ` Đủ cấp mở tầng ${store.state.tiers + 1}` : '';
}

function guide(s: G.GameState): string | null {
  const st = s.stats;
  const growing = s.slots.some((x) => x.plant);
  if (!st.harvests && !growing) return 'Chạm vào một chậu để trồng cà rốt';
  if (!st.harvests) return 'Bấm giọt nước trên cây để tưới cho mau chín, rồi chạm vào cây chín để thu hoạch';
  if (!st.enhances) return 'Mở Chậu, đập một chậu lên +1 để tăng cơ hội thu gấp đôi';
  if (!st.fusions) return 'Mở Chậu, ghép hai chậu Đất Nung giống nhau lên bậc Tốt';
  if (!st.delivered) return 'Gom đủ nông sản rồi mở Đơn hàng để giao, khách trả cao hơn bán nhanh';
  if (s.tiers < 2) return `Lên cấp ${TIERS[1].level} và gom ${fmt(TIERS[1].gold)} Gold để mở tầng 2`;
  return null;
}

/** Màn hình khi ghé thăm vườn khác. */
function Visiting() {
  const g = store.visiting!;
  const outside = !store.player; // vào thẳng từ link, chưa mở vườn của mình
  return (
    <>
      <header className="top visit">
        <span className="grow"><b>Vườn của {g.name}</b><small>Cấp {g.state.level} · {g.state.tiers} tầng · giá trị {fmt(g.value)}</small></span>
        <button className="primary" onClick={() => (outside ? location.assign(location.pathname) : store.leave())}>{outside ? 'Trồng vườn của bạn' : 'Về vườn'}</button>
      </header>
      <Toasts />
    </>
  );
}

export function App() {
  useGame();
  return store.visiting ? <Visiting /> : <Garden />;
}

function Garden() {
  const s = useGame();
  const now = useNow(500);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [lastCrop, setLastCrop] = useState(CROPS[0].id);
  const [busy, run] = useBusy();
  const close = () => setSheet(null);

  useEffect(() => {
    const offs = [
      bus.on('slot', (ix) => {
        if (pending.has(ix)) return;
        if (isReady(ix)) void harvestSlots([ix]); else setSheet({ kind: 'slot', ix });
      }),
      bus.on('water', (ix) => void waterSlots([ix])),
      bus.on('tier', () => setSheet({ kind: 'tier' })),
    ];
    return () => offs.forEach((f) => f());
  }, []);

  const ready = s.slots.flatMap((x, i) => (x.plant && now >= x.plant.readyAt ? [i] : []));
  const empty = s.slots.flatMap((x, i) => (x.pot !== null && !x.plant ? [i] : []));
  const dry = s.slots.flatMap((x, i) => (x.plant && !x.plant.watered && now < x.plant.readyAt ? [i] : []));
  const calls = s.orders.filter((o) => G.canDeliver(s, o, now)).length
    + QUESTS.filter((q) => s.daily[q.id] >= q.goal && !s.daily.claimed.includes(q.id)).length;
  const today = G.dayOf(now);
  useEffect(() => { if (today !== store.state.daily.day) void store.refresh(); }, [today]);
  const crop = cropDef(lastCrop);
  const hint = guide(s);
  const go = (n: Sheet) => setSheet((cur) => (cur?.kind === n.kind ? null : n));

  const plantAll = () => run(async () => { if (await act({ type: 'plant', slots: empty, crop: lastCrop })) sfx('plant'); });
  const news = store.news.sales || store.news.requests ? 1 : 0;

  return (
    <>
      <header className="top">
        <div className="level" aria-label={`Cấp ${s.level}, ${s.xp} trên ${xpToNext(s.level)} XP`}>
          <b>Cấp {s.level}</b>
          <span className="xp"><i style={{ width: `${(s.xp / xpToNext(s.level)) * 100}%` }} /></span>
        </div>
        <span className="coin" title="Gold">🪙 {fmt(s.gold)}</span>
        <span className="coin" title="Bụi Mây">✨ {fmt(s.dust)}</span>
        <button className="icon" aria-label="Cài đặt" onClick={() => go({ kind: 'settings' })}>⚙️</button>
      </header>
      {hint && !sheet && <p className="hint">{hint}</p>}

      {!sheet && (
        <div className="quick">
          {ready.length > 0 && <button className="primary" disabled={busy} onClick={() => run(() => harvestSlots(ready))}>Thu hoạch {ready.length} cây</button>}
          {dry.length > 1 && <button className="water" disabled={busy} onClick={() => run(() => waterSlots(dry))}>💧 Tưới {dry.length} cây</button>}
          {empty.length > 0 && s.stats.harvests > 0 && (
            <button disabled={busy} onClick={plantAll}>Trồng <CropImg crop={crop.id} size={26} /> vào {empty.length} chậu</button>
          )}
        </div>
      )}

      {sheet && (
        <SheetFrame title={sheet.kind === 'slot' ? `Ô ${(sheet.ix % SLOTS_PER_TIER) + 1}, tầng ${Math.floor(sheet.ix / SLOTS_PER_TIER) + 1}` : TITLES[sheet.kind]} wide={sheet.kind === 'pots'} onClose={close} key={sheet.kind}>
          {sheet.kind === 'slot' && <SlotSheet ix={sheet.ix} close={close} open={setSheet} onPlant={setLastCrop} />}
          {sheet.kind === 'tier' && <TierSheet close={close} />}
          {sheet.kind === 'bag' && <BagSheet />}
          {sheet.kind === 'pots' && <PotsSheet initial={sheet.potId} />}
          {sheet.kind === 'orders' && <OrdersSheet />}
          {sheet.kind === 'shop' && <ShopSheet close={close} />}
          {sheet.kind === 'village' && <Village close={close} />}
          {sheet.kind === 'settings' && <SettingsSheet close={close} />}
        </SheetFrame>
      )}

      <nav className={`nav ${ONLINE ? 'six' : ''}`}>
        {([['🏡', 'Vườn', null], ['🧺', 'Kho', { kind: 'bag' }], ['🪴', 'Chậu', { kind: 'pots' }], ['📜', 'Đơn hàng', { kind: 'orders' }], ['🏪', 'Cửa hàng', { kind: 'shop' }], ...(ONLINE ? [['🏘️', 'Làng Mây', { kind: 'village' }]] : [])] as [string, string, Sheet | null][])
          .map(([icon, name, target]) => (
            <button key={name} aria-current={(sheet?.kind ?? null) === (target?.kind ?? null) ? 'page' : undefined}
              onClick={() => (target ? go(target) : close())}>
              <span aria-hidden>{icon}</span>{name}
              {target?.kind === 'village' && news > 0 && <i className="badge" aria-label="Có tin mới">!</i>}
              {target?.kind === 'orders' && calls > 0 && <i className="badge" aria-label={`${calls} việc có thể nhận thưởng`}>{calls}</i>}
            </button>
          ))}
      </nav>
      <Toasts />
    </>
  );
}

function SheetFrame({ title, wide, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const cb = useRef(onClose);
  cb.current = onClose;
  useEffect(() => {
    ref.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') cb.current(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="sheet-head"><h2>{title}</h2><button className="icon" aria-label="Đóng" onClick={onClose}>✕</button></div>
        <div className="sheet-body">{children}</div>
      </section>
    </>
  );
}

function Toasts() {
  const [items, set] = useState<{ id: number; text: string; tone: string }[]>([]);
  useEffect(() => onToast((t) => {
    set((x) => [...x.slice(-2), t]);
    setTimeout(() => set((x) => x.filter((y) => y.id !== t.id)), 2600);
  }), []);
  return <div className="toasts" role="status">{items.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}</div>;
}
