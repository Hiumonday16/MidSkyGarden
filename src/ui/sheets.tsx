import { useEffect, useState } from 'react';
import { COMMON_POT_PRICE, GEM_POT, GROUPS, KNACKS, DAY_OFFSET_HOURS, RACK_PRICE, RARITIES, CROPS, DECOR, POTS, SLOTS_PER_TIER, TIERS, cropDef, potDef, type BagId, type Rarity } from '../core/config';
import * as G from '../core/game';
import { ONLINE, bus, store, useGame } from '../store';
import { sfx, sound } from '../sound';
import { AccountSettings, DeleteAccount } from './Account';
import { Art, CropImg, ITEMS, PotImg, act, duration, fmt, useBusy, useNow, Perks } from './bits';
import { DecorShop, StyleShop } from './Decor';
import { Foot } from './frame';
import { prefs, setPrefs, type SkyMode } from '../prefs';
import { lang, type Lang } from '../i18n';
import { keepLang } from '../lang';
import { GoodsPicker } from './Stall';
import { toast } from './toast';

/** Nút mua bằng Kim Cương, bấm hai lần mới mua để không tiêu nhầm. */
export function GemBuy({ price, label, onBuy, children }: { price: number; label: string; onBuy: () => Promise<unknown>; children?: React.ReactNode }) {
  const s = useGame();
  const [sure, setSure] = useState(false);
  const [busy, run] = useBusy();
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t); }, [sure]);
  return (
    <button className={`gems ${sure ? 'sure' : ''}`} aria-label={`${label}, ${fmt(price)} Kim Cương`} disabled={busy || s.gems < price}
      onClick={() => (sure ? run(async () => { await onBuy(); setSure(false); }) : setSure(true))}>
      {sure ? 'Mua thật?' : children}<span>💎 {fmt(price)}</span>
    </button>
  );
}

export function TierSheet({ close }: { close: () => void }) {
  const s = useGame();
  const [busy, run] = useBusy();
  const t = TIERS[s.tiers];
  if (!t) return <p>Bạn đã mở hết các tầng mây.</p>;
  const crops = CROPS.filter((c) => c.tier === s.tiers + 1);
  const okLevel = s.level >= t.level, okGold = s.gold >= t.gold;
  return (
    <>
      <h3>Tầng {s.tiers + 1} · {t.name}</h3>
      <p>Thêm {SLOTS_PER_TIER} ô đặt chậu{crops.length ? ` và cây mới: ${crops.map((c) => c.name).join(', ')}` : ''}.</p>
      <ul className="checks">
        <li>{okLevel ? '✅' : '⬜'} Cấp {t.level} (bạn đang cấp {s.level})</li>
        <li>{okGold ? '✅' : '⬜'} {fmt(t.gold)} Gold (bạn có {fmt(s.gold)})</li>
      </ul>
      <Foot><button className="primary" disabled={busy || !okLevel || !okGold}
        onClick={() => run(async () => { if (await act({ type: 'tier' })) { sfx('level'); toast(`Đã mở tầng ${s.tiers + 1}!`, 'good'); close(); } })}>
        Mở tầng
      </button></Foot>
    </>
  );
}

export function BagSheet({ openStall, openBook }: { openStall: () => void; openBook: () => void }) {
  const s = useGame();
  const now = useNow(1000);
  const g = G.guests(s, now), onSale = g.goods.reduce((a, x) => a + x.n, 0);
  return (
    <>
      <GoodsPicker />
      <div className="row"><button className="grow" onClick={openStall}>{onSale ? `Xem quầy, còn ${fmt(onSale)} món đang bán` : 'Sang Tiệm Mây'}</button>
        <button className="grow" onClick={openBook}>📖 Sổ cây trồng</button></div>
      <h3>Vật phẩm</h3>
      <div className="goods">{(Object.keys(ITEMS) as BagId[]).map((k) => <div key={k} className={`ware ${s.extra.bag[k] ? '' : 'none'}`}><Art name={`item-${k}`} size={56} /><b>{ITEMS[k].name} ×{s.extra.bag[k]}</b><small>{ITEMS[k].text}</small></div>)}</div>
      <Brew />
    </>
  );
}
/** Ủ nông sản thừa thành phân hữu cơ. */
function Brew() {
  const s = useGame();
  const [busy, run] = useBusy();
  const [pick, setPick] = useState(''), [amount, setAmount] = useState(0);
  const need = G.compostNeed(s), least = (c: string) => Math.ceil(need / cropDef(c).price), list = CROPS.filter((c) => (s.produce[c.id] ?? 0) >= least(c.id));
  const c = list.find((x) => x.id === pick) ?? list[0];
  if (!c) return <small>Cần nông sản dư trị giá {fmt(need)} Gold.</small>;
  const n = Math.min(s.produce[c.id], Math.max(least(c.id), amount)), made = Math.floor((n * c.price) / need);
  return (
    <div className="panel">
      <div className="row"><b className="grow">Ủ phân từ hàng thừa</b><small>Mỗi {fmt(need)} Gold hàng được 1 phân</small></div>
      <div className="row"><CropImg crop={c.id} size={34} /><select className="grow" aria-label="Nông sản để ủ" value={c.id} onChange={(e) => { setPick(e.target.value); setAmount(0); }}>{list.map((x) => <option key={x.id} value={x.id}>{x.name} (có {fmt(s.produce[x.id])})</option>)}</select></div>
      <input type="range" min={least(c.id)} max={s.produce[c.id]} value={n} aria-label={`Số ${c.name}`} onChange={(e) => setAmount(+e.target.value)} />
      <button disabled={busy} onClick={() => run(async () => { const r = await act({ type: 'brew', crop: c.id, n }); if (r) { sfx('plant'); toast(`Ủ được ${r.compost} Phân hữu cơ`, 'good'); } })}>Ủ {fmt(n)} {c.name}, được {fmt(made)} phân</button>
    </div>
  );
}

export type ShopTab = 'pots' | 'gems' | 'decor' | 'style';
export function ShopSheet({ close, decorate, initial = 'pots' }: { close: () => void; decorate: () => void; initial?: ShopTab }) {
  const s = useGame();
  const [busy, run] = useBusy();
  const [tab, setTab] = useState<ShopTab>(initial);
  const now = useNow(1000);
  const buy = (def: string, n: number) => run(async () => { if (await act({ type: 'buy', def, n })) { sfx('coin'); toast(`Đã mua ${n > 1 ? `${n} ` : ''}${potDef(def).name}`, 'good'); } });
  const tabs = (
    <div className="seg">
      <button aria-pressed={tab === 'pots'} onClick={() => setTab('pots')}>Chậu</button>
      <button aria-pressed={tab === 'gems'} onClick={() => setTab('gems')}>💎 Kim Cương</button>
      <button aria-pressed={tab === 'decor'} onClick={() => setTab('decor')}>Trang trí</button>
      <button aria-pressed={tab === 'style'} onClick={() => setTab('style')}>Nền và tiệm</button>
    </div>
  );
  if (tab === 'decor') return <>{tabs}<DecorShop close={close} decorate={decorate} /></>;
  if (tab === 'style') return <>{tabs}<StyleShop /></>;
  if (tab === 'gems') return (
    <>
      {tabs}
      <div className="row"><p className="grow">Chọn mẫu bạn thích</p><b>💎 {fmt(s.gems)}</b></div>
      {GEM_POT.map((price, r) => ({ price, r })).reverse().map(({ price, r }) => (
        <div key={r} className="shelfline">
          <h3>{RARITIES[r].name}</h3>
          <Perks rarity={r as Rarity} />
          <div className="rack">
            {POTS.filter((p) => p.rarity === r).map((p) => (
              <div key={p.id} className="pot-card" style={{ '--rarity': RARITIES[r].color } as React.CSSProperties}>
                {!s.discovered.includes(p.id) && <i className="new">Mới</i>}
                <PotImg def={p.id} size={72} /><span className="pot-name">{p.name}</span><small>{GROUPS[p.group!].icon}{p.knack ? KNACKS[p.knack].icon : ''}</small>
                <GemBuy price={price} label={`Mua ${p.name}`} onBuy={async () => { if (await act({ type: 'gemPot', def: p.id })) { sfx('coin'); toast(`Đã mua ${p.name}`, 'good'); } }} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
  const midnight = (G.dayOf(now) + 1) * 86_400_000 - DAY_OFFSET_HOURS * 3_600_000;
  return (
    <>
      {tabs}
      <div className="row"><h3 className="grow">Quầy chậu hôm nay</h3><small>Đổi sau {duration(midnight - now)}</small></div>
      <div className="rack">
        {s.extra.rack.map((x, ix) => {
          const d = potDef(x.def), price = RACK_PRICE[d.rarity], mine = s.discovered.includes(x.def);
          return (
            <div key={ix} className={`pot-card ${x.sold ? 'sold' : ''}`} style={{ '--rarity': RARITIES[d.rarity].color } as React.CSSProperties}>
              {!mine && !x.sold && <i className="new">Mới</i>}
              <PotImg def={x.def} size={78} /><span className="pot-name">{d.name}</span><small>{RARITIES[d.rarity].name}</small>
              <button disabled={busy || x.sold || s.gold < price} aria-label={`Mua ${d.name}`} onClick={() => run(async () => { if (await act({ type: 'rack', ix })) { sfx('coin'); toast(`Đã mua ${d.name}`, 'good'); } })}>{x.sold ? 'Đã mua' : `🪙 ${fmt(price)}`}</button>
            </div>
          );
        })}
      </div>
      <h3>Chậu Thường</h3>
      <p>Mỗi chậu Thường giá {fmt(COMMON_POT_PRICE)} Gold. Ghép hai chậu cùng mẫu ra bậc Hiếm.</p>
      <ul className="list">
        {POTS.filter((p) => p.rarity === 0).map((p) => (
          <li key={p.id} className="row">
            <PotImg def={p.id} />
            <span className="grow"><b>{p.name}</b><small>Đang có {s.pots.filter((x) => x.def === p.id).length}</small></span>
            <button aria-label={`Mua ${p.name}`} disabled={busy || s.gold < COMMON_POT_PRICE}
              onClick={() => buy(p.id, 1)}>🪙 {fmt(COMMON_POT_PRICE)}</button>
            {s.gold >= COMMON_POT_PRICE * 10 && <button aria-label={`Mua 10 ${p.name}`} disabled={busy} onClick={() => buy(p.id, 10)}>×10</button>}
          </li>
        ))}
      </ul>
    </>
  );
}

export function SettingsSheet({ close }: { close: () => void }) {
  const s = useGame();
  const [confirm, setConfirm] = useState(false);
  const [, redraw] = useState(0);
  const [busy, run] = useBusy();
  const copy = async () => {
    const st = s.stats;
    const text = [
      `MidSkyGarden · báo cáo chơi thử M16 (${ONLINE ? `online, mã vườn ${store.player}` : 'offline'})`,
      `Thời gian từ lúc bắt đầu: ${Math.round((Date.now() - st.startedAt) / 60000)} phút (tốc độ hiện tại x${s.clock.speed})`,
      `Cấp ${s.level}, ${s.tiers} tầng, ${s.gold} Gold, ${s.dust} Bụi Mây`,
      `Thu hoạch ${st.harvests}, bán ${st.sold}, kiếm ${st.goldEarned} Gold`,
      `Giao ${st.delivered} đơn, giá trị vườn ${G.gardenValue(s)}, trang trí ${s.decor.length}/${DECOR.length}`,
      `Đập chậu ${st.enhances} lần (trượt ${st.enhanceFails}), fusion ${st.fusions}, tái chế ${st.recycles}`,
      `Điểm danh ${s.extra.checkin.n} ngày, đón ${s.extra.shop.served} khách, độ đẹp tiệm ${G.beauty(s)}, đột biến ${s.extra.mutants}, tim ${st.hearts}`,
      `Bộ sưu tập ${s.discovered.length}/${POTS.length}, chậu cao nhất +${Math.max(0, ...s.pots.map((p) => p.plus))}`,
    ].join('\n');
    try { await navigator.clipboard.writeText(text); toast('Đã sao chép báo cáo', 'good'); }
    catch { toast('Trình duyệt không cho sao chép', 'bad'); }
  };
  return (
    <>
      {ONLINE ? (
        <>
          <AccountSettings />
          <p className="muted">Mã vườn {store.player}.{!store.account.signedIn && ' Chưa đăng nhập thì chỉ mở lại được vườn này bằng đúng trình duyệt này.'}</p>
        </>
      ) : <>
      <h3>Tốc độ thời gian</h3>
      <div className="seg">
        {[1, 10, 60].map((v) => (
          <button key={v} aria-pressed={s.clock.speed === v} onClick={() => store.setSpeed(v)}>
            {v === 1 ? 'Bình thường' : `Nhanh ×${v}`}
          </button>
        ))}
      </div>
      <p className="muted">Chỉ có trong bản offline. Tiến trình được lưu trong trình duyệt này.</p>
      </>}
      <h3>Ngôn ngữ · Language</h3>
      <div className="seg">{([['vi', 'Tiếng Việt'], ['en', 'English']] as [Lang, string][]).map(([l, name]) => <button key={l} lang={l} aria-pressed={lang === l} onClick={() => { if (l !== lang) { keepLang(l); location.reload(); } }}>{name}</button>)}</div>
      <h3>Âm thanh</h3>
      <div className="row">
        {([['fx', 'Hiệu ứng'], ['music', 'Nhạc nền']] as const).map(([k, name]) => (
          <button key={k} className="grow" role="switch" aria-checked={sound.settings[k]} onClick={() => { sound.set({ [k]: !sound.settings[k] }); redraw((x) => x + 1); }}>
            {sound.settings[k] ? '🔊' : '🔇'} {name}: {sound.settings[k] ? 'bật' : 'tắt'}
          </button>
        ))}
      </div>
      <h3>Nền trời</h3>
      <div className="seg wrapseg">
        {([['auto', 'Tự động'], ['real', 'Giờ thật'], ['0', 'Bình minh'], ['1', 'Ban ngày'], ['2', 'Hoàng hôn'], ['3', 'Ban đêm']] as [SkyMode, string][]).map(([k, name]) => (
          <button key={k} aria-pressed={prefs.sky === k} onClick={() => { setPrefs({ sky: k }); bus.emit('scene', undefined); redraw((x) => x + 1); }}>{name}</button>))}
      </div>
      <small>Chỉ đổi cảnh, không ảnh hưởng đặc tính ngày đêm.</small>
      <div className="row">
        <button className="grow" role="switch" aria-checked={prefs.lite} onClick={() => { setPrefs({ lite: !prefs.lite }); bus.emit('scene', undefined); redraw((x) => x + 1); }}>🍃 Giảm hiệu ứng cho máy yếu: {prefs.lite ? 'bật' : 'tắt'}</button>
        <button className="grow" onClick={() => { close(); bus.emit('guide', undefined); }}>🧭 Xem lại hướng dẫn</button>
      </div>
      <h3>Góp ý</h3>
      <p className="muted">Báo cáo gồm tiến độ chơi, không có thông tin cá nhân. Sao chép rồi gửi kèm góp ý của bạn.</p>
      <button onClick={copy}>Sao chép báo cáo chơi thử</button>
      {!store.account.signedIn && <h3>Chơi lại</h3>}
      {store.account.signedIn ? null : confirm
        ? <div className="row"><span className="grow">Xóa toàn bộ tiến trình?</span>
            <button onClick={() => setConfirm(false)}>Giữ lại</button>
            <button className="danger" disabled={busy} onClick={() => run(async () => {
              try { await store.reset(); close(); } catch (e) { toast((e as Error).message, 'bad'); }
            })}>Xóa và chơi lại</button></div>
        : <button onClick={() => setConfirm(true)}>Chơi lại từ đầu</button>}
      {ONLINE && <><h3>Xóa dữ liệu</h3><DeleteAccount /></>}
    </>
  );
}
