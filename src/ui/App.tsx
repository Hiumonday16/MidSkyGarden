import { useEffect, useState } from 'react';
import { SEASONS, CROPS, HELP, PLAY, TIERS, cropDef, xpToNext } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { ONLINE, bus, store, useGame } from '../store';
import { BagSheet, SettingsSheet, ShopSheet, TierSheet, type ShopTab } from './sheets';
import { SignIn } from './Account';
import { AidSheet, CropsSheet, SlotSheet, tierOf, whyText } from './Grow';
import { CropBook } from './CropBook';
import { GreenBar, SpotSheet } from './Decor';
import { Feat } from './Enhance';
import { Guide, guiding } from './Guide';
import { HELP_TEXT, SheetFrame } from './frame';
import { prefs } from '../prefs';
import { OrdersSheet } from './OrdersSheet';
import { CodeSheet } from './GiftCode';
import { HelperSheet, shiftsDone } from './Helpers';
import { JourneySheet } from './Journey';
import { StarGame, StarSheet } from './StarGame';
import { FastTag, Quests } from './Quests';
import { PotsSheet } from './PotsSheet';
import { ProfileSheet } from './Profile';
import { Reveal } from './Reveal';
import { FolkSheet, letters } from './Folk';
import { Postcard } from './Postcard';
import { Resting, SitSheet } from './Sit';
import { Petals } from './Tet';
import { GuestStall, StallSheet, collectTill, type StallTab } from './Stall';
import { TodaySheet, WEATHER_INFO, achReady, checkIn, chestReady, openChest, takeGift, todayCalls } from './Today';
import { Village, visit } from './Village';
import { WishSheet, WishShowcase, wishReady } from './Wish';
import { Avatar, CropImg, act, duration, fmt, short, itemName, social, useBusy, useNow } from './bits';
import { tr } from '../i18n';
import { onToast, toast } from './toast';

export type Sheet =
  | { kind: 'slot'; ix: number } | { kind: 'tier' } | { kind: 'bag' }
  | { kind: 'pots'; potId?: number } | { kind: 'orders' } | { kind: 'shop'; tab?: ShopTab } | { kind: 'crops' } | { kind: 'spot'; spot: number } | { kind: 'signin' } | { kind: 'village' } | { kind: 'settings' }
  | { kind: 'today' } | { kind: 'stall'; tab?: StallTab } | { kind: 'wish' } | { kind: 'play' } | { kind: 'journey' } | { kind: 'code' } | { kind: 'book' } | { kind: 'helper'; tier: number } | { kind: 'sit' } | { kind: 'folk'; who: string } | { kind: 'card' } | { kind: 'profile'; tab?: 'me' | 'achievements' };

const TITLES = { crops: 'Chọn cây để trồng', spot: 'Chỗ đặt đồ trang trí', signin: 'Giữ vườn khi đổi máy', tier: 'Mở tầng mây', bag: 'Kho', book: 'Sổ cây trồng', pots: 'Chậu', orders: 'Đơn hàng', shop: 'Cửa hàng', village: 'Làng Mây', settings: 'Cài đặt', today: 'Hôm nay', stall: 'Tiệm Mây', profile: 'Trang cá nhân', wish: 'Ước nguyện', play: 'Hứng sao', journey: 'Hành trình', code: 'Mã quà tặng', helper: 'Người làm vườn', sit: 'Ngồi cùng vườn', folk: 'Khách quen', card: 'Bưu thiếp' };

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
    if (h.egg) { sfx('level'); toast('Một quả trứng ngọc vừa nở! Bạn được một vé ước tím', 'good'); }
    bus.emit('fx', { slot: h.slot, text: `+${h.amount}${h.dust ? '  +1 ✨' : ''}${h.tip ? `  +${h.tip} 🪙` : ''}`, icon: `icon-${h.crop}${h.mutant ? `.${h.mutant}` : ''}`, burst: h.mutant ? '🌟' : h.amount > 1 ? '⭐' : '✨' });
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

/** Màn hình khi ghé thăm vườn khác. */
function Visiting() {
  const g = store.visiting!;
  const [inside, setInside] = useState(false);
  const [slot, setSlot] = useState<number | null>(null);
  useEffect(() => { const offs = [bus.on('shop', () => setInside(true)), bus.on('slot', (ix) => { if (store.shown.slots[ix]?.pot != null) setSlot(ix); })]; return () => offs.forEach((f) => f()); }, []);
  const outside = !store.player; // vào thẳng từ link, chưa mở vườn của mình
  return (
    <>
      <header className="top visit">
        <span className="grow"><b>Vườn của {g.name}</b><small>Cấp {g.state.level} · {g.state.tiers} tầng · giá trị {fmt(g.value)}</small></span>
        <button className="primary" onClick={() => (outside ? location.assign(location.pathname) : store.leave())}>{outside ? 'Trồng vườn của bạn' : 'Về vườn'}</button>
      </header>
      {!inside && <div className="quick"><button onClick={() => { bus.emit('toShop', undefined); setInside(true); }}>🏮 Ghé {tr(g.state.extra.shop.sign)}</button>{g.friend && <small className="tip">Chạm vào cây để tưới hoặc bón phân giúp</small>}</div>}
      {slot !== null && !inside && <SheetFrame small title={tierOf(slot)} onClose={() => setSlot(null)}><AidSheet ix={slot} close={() => setSlot(null)} /></SheetFrame>}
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
  const [decorating, setDecorating] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [busy, run] = useBusy();
  const close = () => setSheet(null);
  const decorate = (on: boolean) => { setDecorating(on); bus.emit('decorate', on); if (on) setSheet(null); };

  useEffect(() => {
    const offs = [
      bus.on('slot', (ix) => {
        if (pending.has(ix)) return;
        if (isReady(ix)) void harvestSlots([ix]); else setSheet({ kind: 'slot', ix });
      }),
      bus.on('water', (ix) => void waterSlots([ix])),
      bus.on('move', ({ from, to }) => {
        const free = !pending.has(from) && !pending.has(to);
        if (!free) return bus.emit('moved', undefined);
        pending.add(from); pending.add(to);
        void act({ type: 'move', from, to }).then((r) => { if (r) sfx('plant'); }).finally(() => { pending.delete(from); pending.delete(to); bus.emit('moved', undefined); });
      }),
      bus.on('tier', () => setSheet({ kind: 'tier' })),
      bus.on('shop', () => setSheet({ kind: 'stall' })),
      bus.on('helper', (tier) => setSheet({ kind: 'helper', tier })),
      bus.on('gift', () => void takeGift()),
      bus.on('bean', () => (store.state.extra.checkin.day !== store.state.daily.day ? void checkIn() : setSheet({ kind: 'today' }))),
      bus.on('chest', () => (chestReady(store.state) ? void openChest() : setSheet({ kind: 'today' }))),
      bus.on('tidy', (spot) => void act({ type: 'tidy', spot }).then((r) => { if (r) toast(`Sạch thêm một chút, điểm Sạch sẽ ${r.clean}/25`, 'good'); })),
      bus.on('spot', (spot) => setSheet({ kind: 'spot', spot })),
      bus.on('shift', ({ from, to }) => void act({ type: 'shift', from, to }).then((r) => { if (r) sfx('plant'); else bus.emit('decorate', true); })),
    ];
    return () => offs.forEach((f) => f());
  }, []);

  const ready = s.slots.flatMap((x, i) => (x.plant && now >= x.plant.readyAt ? [i] : []));
  const empty = s.slots.flatMap((x, i) => (x.pot !== null && !x.plant && now >= (x.rest ?? 0) ? [i] : []));
  const dry = s.slots.flatMap((x, i) => (x.plant && !x.plant.watered && now < x.plant.readyAt ? [i] : []));
  const calls = s.orders.filter((o) => G.canDeliver(s, o, now)).length + letters(s);
  const sets = G.albumsReady(s), gifts = todayCalls(s, now), medals = achReady(s).length;
  const till = G.guests(s, now).till, unsold = G.stockable(s, true).reduce((a, x) => a + x.n, 0);
  // Mỗi ngày vào lần đầu thì mở bảng Hôm nay; người mới tinh thì để họ trồng cây trước.
  useEffect(() => { const x = store.state; if (x.stats.harvests && x.extra.checkin.day !== x.daily.day) setSheet((cur) => cur ?? { kind: 'today' }); }, [s.daily.day]); // người đang xem hướng dẫn chưa có cây nào nên không bị chen ngang
  // Tên tab báo số cây đã chín khi người chơi đang ở tab khác.
  useEffect(() => { document.title = ready.length ? `(${ready.length} cây chín) MidSkyGarden` : 'MidSkyGarden · Vườn Lưng Trời'; }, [ready.length]);
  const today = G.dayOf(now);
  useEffect(() => { if (today !== store.state.daily.day) void store.refresh(); }, [today]);
  // Người làm vừa đi xong một vòng thì lấy lại vườn, để cây trên màn hình khớp với server. Chưa khớp thì 20 giây sau thử lại.
  const { speed } = s.clock, round = s.extra.helpers.jobs.some((j) => !j.done && now >= j.at + HELP.round * 60_000 + 1000 * speed);
  const beat = round ? Math.floor(now / (20_000 * speed)) : 0;
  useEffect(() => { if (beat) void store.refresh(); }, [beat]);
  const hint = empty.length ? G.suggest(s, now, prefs.away) : null, crop = cropDef(hint?.crop ?? CROPS[0].id);
  const sky = G.weatherAt(now), ahead = G.nextWeather(now), season = SEASONS[G.seasonOf(now)], air = WEATHER_INFO[(sky ?? ahead).kind];
  const helped = Object.entries(s.extra.aid.by), login = ONLINE && !store.account.signedIn && !!store.googleId && s.stats.harvests > 0;
  const go = (n: Sheet) => { if (decorating) decorate(false); setSheet((cur) => (cur?.kind === n.kind ? null : n)); };

  const plantAll = () => run(async () => { if (await act({ type: 'plant', slots: empty, crop: crop.id })) sfx('plant'); });
  const news = store.news.requests ? 1 : 0, shopNews = store.news.sales || store.news.hearts;
  const stockAll = () => run(async () => { const r = await act({ type: 'stockAll', keep: true }); if (r) { sfx('plant'); toast(`Đã bày ${fmt(r.stocked)} món lên quầy`, 'good'); } });

  return (
    <>
      <button className="corner me" aria-label="Trang cá nhân" onClick={() => go({ kind: 'profile', tab: medals ? 'achievements' : 'me' })}><Avatar look={s.extra.look.avatar} size={36} />{medals > 0 && <i className="badge" aria-label={`${medals} thành tích chờ nhận`}>{medals}</i>}</button>
      <button className="corner gear" aria-label="Cài đặt" onClick={() => go({ kind: 'settings' })}><span aria-hidden>⚙️</span></button>
      <header className="top">
        <div className="level" aria-label={`Cấp ${s.level}, ${s.xp} trên ${xpToNext(s.level)} XP`}>
          <b>Cấp {s.level}</b>
          <span className="xp"><i style={{ width: `${(s.xp / xpToNext(s.level)) * 100}%` }} /></span>
        </div>
        <span className="coin" title={`${fmt(s.gold)} Gold`}>🪙 {short(s.gold)}</span>
        <span className="coin" title={`${fmt(s.dust)} Bụi Mây`}>✨ {short(s.dust)}</span>
        <button className="coin" title={`${fmt(s.gems)} Kim Cương`} aria-label={`${fmt(s.gems)} Kim Cương, mở ước nguyện`} onClick={() => go({ kind: 'wish' })}>💎 {short(s.gems)}</button>
      </header>
      {!sheet && <div className="side">
        <button aria-label="Hôm nay" onClick={() => go({ kind: 'today' })}><span aria-hidden>🎁</span>{gifts > 0 && <i className="badge" aria-label={`${gifts} phần thưởng chờ nhận`}>{gifts}</i>}</button>
        <button aria-label="Ước nguyện" onClick={() => go({ kind: 'wish' })}><span aria-hidden>💫</span>{wishReady() && <i className="badge" aria-label="Đủ Kim Cương để ước">!</i>}</button>
        {s.stats.harvests > 0 && <button aria-label="Hứng sao" onClick={() => go({ kind: 'play' })}><span aria-hidden>⭐</span>{s.extra.today.plays < PLAY.perDay && <i className="badge" aria-label="Lượt có thưởng còn lại">{PLAY.perDay - s.extra.today.plays}</i>}</button>}
        {s.stats.harvests > 0 && <button aria-label="Ngồi cùng vườn" onClick={() => go({ kind: 'sit' })}><span aria-hidden>🍵</span></button>}
        {s.tiers >= HELP.from && <button aria-label="Người làm vườn" onClick={() => go({ kind: 'helper', tier: s.extra.helpers.jobs.find((j) => j.done)?.tier ?? s.extra.helpers.jobs[0]?.tier ?? 0 })}><span aria-hidden>🐰</span>{shiftsDone() > 0 && <i className="badge" aria-label="Ca đã xong">{shiftsDone()}</i>}</button>}
        {ONLINE && <button aria-label="Mã quà tặng" onClick={() => go({ kind: 'code' })}><span aria-hidden>🎟️</span></button>}
      </div>}
      {!sheet && !decorating && !guiding() && <Quests now={now} open={setSheet} quiet={login || helped.length > 0} />}
      {!sheet && !decorating && <div className="notes">
        {s.stats.harvests > 0 && !guiding() && <div className="airs"><GreenBar open={() => go({ kind: 'shop', tab: 'decor' })} />
          <button className={`weather ${sky?.kind ?? ''}`} aria-label={`Mùa ${season.name}`} onClick={() => go({ kind: 'today' })}><span>{season.icon} {season.name}</span><i /><span>{air.icon} {sky ? `${air.name}, còn ${duration(sky.to - now)}` : `${air.name} sau ${duration(ahead.from - now)}`}</span></button></div>}
        {login && <button className="login" onClick={() => go({ kind: 'signin' })}><b>Đăng nhập</b> Giữ vườn khi đổi máy</button>}
        {helped.slice(0, 1).map(([name, x]) => (
          <div key={name} className="helped"><span>💚 {name} đã {[x.water && `tưới giúp ${x.water} cây`, x.feed && `bón phân ${x.feed} cây`].filter(Boolean).join(', ')}{helped.length > 1 && `, và ${helped.length - 1} bạn nữa`}</span>
            <button disabled={busy} onClick={() => run(async () => { if (await social({ type: 'aidSeen' })) toast('Đã gửi lời cảm ơn', 'good'); })}>Cảm ơn</button>
            <button disabled={busy} onClick={() => run(async () => { await social({ type: 'aidSeen' }); await visit({ name }, close); })}>Ghé lại</button></div>))}
      </div>}
      {decorating && !sheet && <div className="notes"><GreenBar open={() => go({ kind: 'shop', tab: 'decor' })} /><div className="helped"><span>Chạm chỗ trống để đặt đồ, kéo một món để dời chỗ</span><button className="primary" onClick={() => decorate(false)}>Xong</button></div></div>}
      <FastTag />

      {!sheet && !decorating && (
        <div className="quick">
          {ready.length > 0 && <button className="primary" disabled={busy} onClick={() => run(() => harvestSlots(ready))}>Thu hoạch {ready.length} cây</button>}
          {dry.length > 1 && <button className="water" disabled={busy} onClick={() => run(() => waterSlots(dry))}>💧 Tưới {dry.length} cây</button>}
          {till > 0 && <button className="till" disabled={busy} onClick={() => run(collectTill)}>🏮 Thu 🪙 {fmt(till)}</button>}
          {unsold > 0 && <button data-guide="stockAll" disabled={busy} onClick={stockAll}>🧺 Bày bán {fmt(unsold)} món</button>}
          {shopNews > 0 && <button onClick={() => { bus.emit('toShop', undefined); setSheet({ kind: 'stall', tab: store.news.sales ? 'market' : 'goods' }); }}>{store.news.hearts ? '💗 Tiệm có tim mới' : '🏪 Chợ Mây có người mua'}</button>}
          {empty.length > 0 && s.stats.harvests > 0 && (
            <span className="split"><button disabled={busy} onClick={plantAll}><CropImg crop={crop.id} size={30} /><span>Trồng {crop.name} vào {empty.length} chậu<small>{hint && whyText(hint)}</small></span></button>
              <button aria-label="Chọn cây khác" onClick={() => setSheet({ kind: 'crops' })}>▾</button></span>
          )}
        </div>
      )}

      {sheet && (
        <SheetFrame title={sheet.kind === 'slot' ? tierOf(sheet.ix) : TITLES[sheet.kind]} small={['tier', 'code', 'play', 'signin', 'spot'].includes(sheet.kind)} help={HELP_TEXT[sheet.kind]} dark={sheet.kind === 'wish'} onClose={close} key={sheet.kind}>
          {sheet.kind === 'slot' && <SlotSheet ix={sheet.ix} close={close} open={setSheet} />}
          {sheet.kind === 'crops' && <CropsSheet close={close} slots={empty} />}
          {sheet.kind === 'spot' && <SpotSheet spot={sheet.spot} close={close} shop={() => { decorate(false); setSheet({ kind: 'shop', tab: 'decor' }); }} />}
          {sheet.kind === 'signin' && <SignIn />}
          {sheet.kind === 'tier' && <TierSheet close={close} />}
          {sheet.kind === 'bag' && <BagSheet openStall={() => setSheet({ kind: 'stall' })} openBook={() => setSheet({ kind: 'book' })} />}
          {sheet.kind === 'book' && <CropBook />}
          {sheet.kind === 'pots' && <PotsSheet initial={sheet.potId} />}
          {sheet.kind === 'orders' && <OrdersSheet open={(who) => setSheet({ kind: 'folk', who })} />}
          {sheet.kind === 'folk' && <FolkSheet key={sheet.who} who={sheet.who} go={(who) => setSheet({ kind: 'folk', who })} />}
          {sheet.kind === 'sit' && <SitSheet close={close} />}
          {sheet.kind === 'card' && <Postcard />}
          {sheet.kind === 'shop' && <ShopSheet close={close} decorate={() => decorate(true)} initial={sheet.tab} />}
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
            <button key={name} data-nav={target?.kind} aria-current={(sheet?.kind ?? null) === (target?.kind ?? null) ? 'page' : undefined}
              onClick={() => (target ? go(target) : (close(), decorating && decorate(false)))}>
              <span aria-hidden>{icon}</span>{name}
              {target?.kind === 'village' && news > 0 && <i className="badge" aria-label="Có tin mới">!</i>}
              {target?.kind === 'pots' && sets > 0 && <i className="badge" aria-label={`${sets} bộ sưu tầm chờ nhận quà`}>{sets}</i>}
              {target?.kind === 'orders' && calls > 0 && <i className="badge" aria-label={`${calls} việc có thể nhận thưởng`}>{calls}</i>}
            </button>
          ))}
      </nav>
      {!sheet && G.isTet(s.daily.day) && <Petals />}
      <Resting />
      <Reveal />
      <Feat />
      <Guide sheet={!!sheet} close={close} />
      <WishShowcase />
      {playing && <StarGame onClose={() => setPlaying(false)} />}
      <Toasts />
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
