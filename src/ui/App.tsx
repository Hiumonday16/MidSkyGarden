import { useEffect, useRef, useState } from 'react';
import { CROPS, HELP, JOURNEY, PLAY, SLOTS_PER_TIER, TIERS, cropDef, xpToNext } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { ONLINE, bus, store, useGame } from '../store';
import { BagSheet, SettingsSheet, ShopSheet, SlotSheet, TierSheet } from './sheets';
import { OrdersSheet } from './OrdersSheet';
import { CodeSheet } from './GiftCode';
import { HelperSheet, shiftsDone } from './Helpers';
import { JourneySheet } from './Journey';
import { StarGame, StarSheet } from './StarGame';
import { PotsSheet } from './PotsSheet';
import { ProfileSheet } from './Profile';
import { Reveal } from './Reveal';
import { GuestStall, StallSheet, collectTill, type StallTab } from './Stall';
import { TodaySheet, achReady, takeGift, todayCalls } from './Today';
import { Village } from './Village';
import { WishSheet, WishShowcase, wishReady } from './Wish';
import { Avatar, CropImg, act, fmt, short, itemName, useBusy, useNow } from './bits';
import { onToast, toast } from './toast';

export type Sheet =
  | { kind: 'slot'; ix: number } | { kind: 'tier' } | { kind: 'bag' }
  | { kind: 'pots'; potId?: number } | { kind: 'orders' } | { kind: 'shop' } | { kind: 'village' } | { kind: 'settings' }
  | { kind: 'today' } | { kind: 'stall'; tab?: StallTab } | { kind: 'wish' } | { kind: 'play' } | { kind: 'journey' } | { kind: 'code' } | { kind: 'helper'; tier: number } | { kind: 'profile'; tab?: 'me' | 'achievements' };

const TITLES = { tier: 'Mở tầng mây', bag: 'Kho', pots: 'Chậu', orders: 'Đơn hàng', shop: 'Cửa hàng', village: 'Làng Mây', settings: 'Cài đặt', today: 'Hôm nay', stall: 'Tiệm Mây', profile: 'Trang cá nhân', wish: 'Ước nguyện', play: 'Hứng sao', journey: 'Hành trình', code: 'Mã quà tặng', helper: 'Người làm vườn' };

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
    if (h.mutant) { sfx('win'); toast(`Đột biến! Thêm một ${itemName(`${h.crop}.${h.mutant}`)}`, 'good'); }
    bus.emit('fx', { slot: h.slot, text: `+${h.amount}${h.dust ? '  +1 ✨' : ''}`, icon: `icon-${h.crop}${h.mutant ? `.${h.mutant}` : ''}`, burst: h.mutant ? '🌟' : h.amount > 1 ? '⭐' : '✨' });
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
  if (!st.fusions) return 'Mở Chậu, ghép hai chậu Đất Nung giống nhau lên bậc Hiếm';
  if (!st.sold && s.extra.shop.goods.length) return 'Khách mây đang tới mua. Tiền nằm ở Tiệm Mây, chờ một chút rồi thu';
  if (!st.sold && !s.extra.shop.goods.length) return 'Mở Kho, chạm vào cà rốt rồi bày lên quầy để khách tới mua';
  if (!st.delivered) return 'Gom đủ nông sản rồi mở Đơn hàng để giao, khách trả cao hơn bán ở quầy';
  if (s.tiers < 2) return `Lên cấp ${TIERS[1].level} và gom ${fmt(TIERS[1].gold)} Gold để mở tầng 2`;
  if (!s.extra.wish.n && wishReady()) return 'Bấm 💫 để ước nguyện, bạn có sẵn Kim Cương';
  if (!s.extra.helpers.n && !s.extra.helpers.jobs.length) return 'Thỏ Mây muốn phụ vườn, bấm 🐰 để giao một tầng';
  if (s.extra.shop.stands.every((x) => x === null) && G.fillable(s)) return 'Trưng một chậu dư ở Tiệm Mây, tiệm đẹp thì khách trả thêm';
  return null;
}

/** Màn hình khi ghé thăm vườn khác. */
function Visiting() {
  const g = store.visiting!;
  const [inside, setInside] = useState(false);
  useEffect(() => bus.on('shop', () => setInside(true)), []);
  const outside = !store.player; // vào thẳng từ link, chưa mở vườn của mình
  return (
    <>
      <header className="top visit">
        <span className="grow"><b>Vườn của {g.name}</b><small>Cấp {g.state.level} · {g.state.tiers} tầng · giá trị {fmt(g.value)}</small></span>
        <button className="primary" onClick={() => (outside ? location.assign(location.pathname) : store.leave())}>{outside ? 'Trồng vườn của bạn' : 'Về vườn'}</button>
      </header>
      {!inside && <div className="quick"><button onClick={() => { bus.emit('toShop', undefined); setInside(true); }}>🏮 Ghé {g.state.extra.shop.sign}</button></div>}
      {inside && <SheetFrame title="Tiệm Mây" onClose={() => setInside(false)}><GuestStall /></SheetFrame>}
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
  const [playing, setPlaying] = useState(false);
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
      bus.on('shop', () => setSheet({ kind: 'stall' })),
      bus.on('helper', (tier) => setSheet({ kind: 'helper', tier })),
      bus.on('gift', () => void takeGift()),
    ];
    return () => offs.forEach((f) => f());
  }, []);

  const ready = s.slots.flatMap((x, i) => (x.plant && now >= x.plant.readyAt ? [i] : []));
  const empty = s.slots.flatMap((x, i) => (x.pot !== null && !x.plant ? [i] : []));
  const dry = s.slots.flatMap((x, i) => (x.plant && !x.plant.watered && now < x.plant.readyAt ? [i] : []));
  const calls = s.orders.filter((o) => G.canDeliver(s, o, now)).length;
  const gifts = todayCalls(s, now), medals = achReady(s).length;
  const till = G.guests(s, now).till, unsold = G.stockable(s, true).reduce((a, x) => a + x.n, 0);
  // Mỗi ngày vào lần đầu thì mở bảng Hôm nay; người mới tinh thì để họ trồng cây trước.
  useEffect(() => { const x = store.state; if (x.stats.harvests && x.extra.checkin.day !== x.daily.day) setSheet((cur) => cur ?? { kind: 'today' }); }, [s.daily.day]);
  // Tên tab báo số cây đã chín khi người chơi đang ở tab khác.
  useEffect(() => { document.title = ready.length ? `(${ready.length} cây chín) MidSkyGarden` : 'MidSkyGarden · Vườn Lưng Trời'; }, [ready.length]);
  const today = G.dayOf(now);
  useEffect(() => { if (today !== store.state.daily.day) void store.refresh(); }, [today]);
  // Người làm vừa đi xong một vòng thì lấy lại vườn, để cây trên màn hình khớp với server. Chưa khớp thì 20 giây sau thử lại.
  const { speed } = s.clock, round = s.extra.helpers.jobs.some((j) => !j.done && now >= j.at + HELP.round * 60_000 + 1000 * speed);
  const beat = round ? Math.floor(now / (20_000 * speed)) : 0;
  useEffect(() => { if (beat) void store.refresh(); }, [beat]);
  const crop = cropDef(lastCrop);
  const hint = guide(s);
  const go = (n: Sheet) => setSheet((cur) => (cur?.kind === n.kind ? null : n));

  const plantAll = () => run(async () => { if (await act({ type: 'plant', slots: empty, crop: lastCrop })) sfx('plant'); });
  const news = store.news.requests ? 1 : 0, shopNews = store.news.sales || store.news.hearts;
  const stockAll = () => run(async () => { const r = await act({ type: 'stockAll', keep: true }); if (r) { sfx('plant'); toast(`Đã bày ${fmt(r.stocked)} món lên quầy`, 'good'); } });

  return (
    <>
      <header className="top">
        <button className="me" aria-label="Trang cá nhân" onClick={() => go({ kind: 'profile', tab: medals ? 'achievements' : 'me' })}><Avatar look={s.extra.look.avatar} size={36} />{medals > 0 && <i className="badge" aria-label={`${medals} thành tích chờ nhận`}>{medals}</i>}</button>
        <div className="level" aria-label={`Cấp ${s.level}, ${s.xp} trên ${xpToNext(s.level)} XP`}>
          <b>Cấp {s.level}</b>
          <span className="xp"><i style={{ width: `${(s.xp / xpToNext(s.level)) * 100}%` }} /></span>
        </div>
        <span className="coin" title={`${fmt(s.gold)} Gold`}>🪙 {short(s.gold)}</span>
        <span className="coin" title={`${fmt(s.dust)} Bụi Mây`}>✨ {short(s.dust)}</span>
        <button className="coin" title={`${fmt(s.gems)} Kim Cương`} aria-label={`${fmt(s.gems)} Kim Cương, mở ước nguyện`} onClick={() => go({ kind: 'wish' })}>💎 {short(s.gems)}</button>
        <button className="icon gift" aria-label="Hôm nay" onClick={() => go({ kind: 'today' })}>🎁{gifts > 0 && <i className="badge" aria-label={`${gifts} phần thưởng chờ nhận`}>{gifts}</i>}</button>
      </header>
      {!sheet && <div className="side">
        <button aria-label="Ước nguyện" onClick={() => go({ kind: 'wish' })}><span aria-hidden>💫</span>{wishReady() && <i className="badge" aria-label="Đủ Kim Cương để ước">!</i>}</button>
        {s.stats.harvests > 0 && <button aria-label="Hứng sao" onClick={() => go({ kind: 'play' })}><span aria-hidden>⭐</span>{s.extra.today.plays < PLAY.perDay && <i className="badge" aria-label="Lượt có thưởng còn lại">{PLAY.perDay - s.extra.today.plays}</i>}</button>}
        {s.stats.harvests > 0 && s.extra.journey < JOURNEY.length && <button aria-label="Hành trình" onClick={() => go({ kind: 'journey' })}><span aria-hidden>🗺️</span>{G.chapterReady(s) && <i className="badge" aria-label="Xong một chặng">!</i>}</button>}
        {s.tiers >= HELP.from && <button aria-label="Người làm vườn" onClick={() => go({ kind: 'helper', tier: s.extra.helpers.jobs.find((j) => j.done)?.tier ?? s.extra.helpers.jobs[0]?.tier ?? 0 })}><span aria-hidden>🐰</span>{shiftsDone() > 0 && <i className="badge" aria-label="Ca đã xong">{shiftsDone()}</i>}</button>}
        {ONLINE && <button aria-label="Mã quà tặng" onClick={() => go({ kind: 'code' })}><span aria-hidden>🎟️</span></button>}
      </div>}
      {hint && !sheet && <p className="hint">{hint}</p>}

      {!sheet && (
        <div className="quick">
          {ready.length > 0 && <button className="primary" disabled={busy} onClick={() => run(() => harvestSlots(ready))}>Thu hoạch {ready.length} cây</button>}
          {dry.length > 1 && <button className="water" disabled={busy} onClick={() => run(() => waterSlots(dry))}>💧 Tưới {dry.length} cây</button>}
          {till > 0 && <button className="till" disabled={busy} onClick={() => run(collectTill)}>🏮 Thu 🪙 {fmt(till)}</button>}
          {unsold > 0 && <button disabled={busy} onClick={stockAll}>🧺 Bày bán {fmt(unsold)} món</button>}
          {shopNews > 0 && <button onClick={() => { bus.emit('toShop', undefined); setSheet({ kind: 'stall', tab: store.news.sales ? 'market' : 'goods' }); }}>{store.news.hearts ? '💗 Tiệm có tim mới' : '🏪 Chợ Mây có người mua'}</button>}
          {empty.length > 0 && s.stats.harvests > 0 && (
            <button disabled={busy} onClick={plantAll}>Trồng <CropImg crop={crop.id} size={26} /> vào {empty.length} chậu</button>
          )}
        </div>
      )}

      {sheet && (
        <SheetFrame title={sheet.kind === 'slot' ? `Ô ${(sheet.ix % SLOTS_PER_TIER) + 1}, tầng ${Math.floor(sheet.ix / SLOTS_PER_TIER) + 1}` : TITLES[sheet.kind]} wide={sheet.kind === 'pots'} dark={sheet.kind === 'wish'} onClose={close} key={sheet.kind}>
          {sheet.kind === 'slot' && <SlotSheet ix={sheet.ix} close={close} open={setSheet} onPlant={setLastCrop} />}
          {sheet.kind === 'tier' && <TierSheet close={close} />}
          {sheet.kind === 'bag' && <BagSheet openStall={() => setSheet({ kind: 'stall' })} />}
          {sheet.kind === 'pots' && <PotsSheet initial={sheet.potId} />}
          {sheet.kind === 'orders' && <OrdersSheet />}
          {sheet.kind === 'shop' && <ShopSheet close={close} />}
          {sheet.kind === 'village' && <Village close={close} />}
          {sheet.kind === 'today' && <TodaySheet openProfile={() => setSheet({ kind: 'profile', tab: 'achievements' })} openCode={() => setSheet({ kind: 'code' })} />}
          {sheet.kind === 'code' && <CodeSheet openPots={() => setSheet({ kind: 'pots' })} />}
          {sheet.kind === 'wish' && <WishSheet />}
          {sheet.kind === 'play' && <StarSheet close={close} start={() => setPlaying(true)} />}
          {sheet.kind === 'journey' && <JourneySheet />}
          {sheet.kind === 'helper' && <HelperSheet tier={sheet.tier} go={(tier) => setSheet({ kind: 'helper', tier })} />}
          {sheet.kind === 'stall' && <StallSheet initial={sheet.tab} />}
          {sheet.kind === 'profile' && <ProfileSheet open={setSheet} initial={sheet.tab} />}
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
      <Reveal />
      <WishShowcase />
      {playing && <StarGame onClose={() => setPlaying(false)} />}
      <Toasts />
    </>
  );
}

function SheetFrame({ title, wide, dark, onClose, children }: { title: string; wide?: boolean; dark?: boolean; onClose: () => void; children: React.ReactNode }) {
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
      <section className={`sheet ${wide ? 'wide' : ''} ${dark ? 'dark' : ''}`} role="dialog" aria-label={title} tabIndex={-1} ref={ref}>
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
