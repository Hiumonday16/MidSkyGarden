import { useEffect, useState } from 'react';
import { COMMON_POT_PRICE, GEM_POT, DAY_OFFSET_HOURS, RACK_PRICE, RARITIES, STARS, STAR_CUT, CROPS, DECOR, POTS, SLOTS_PER_TIER, TIERS, cropDef, potDef, WINGS_PCT, type Rarity } from '../core/config';
import * as G from '../core/game';
import { ONLINE, bus, store, useGame } from '../store';
import { sfx, sound } from '../sound';
import { AccountSettings, DeleteAccount } from './Account';
import type { Sheet } from './App';
import { Art, CropImg, PotCard, PotImg, RarityTag, act, bonusText, duration, fmt, useBusy, useNow, Perks, Power, rarityPerks } from './bits';
import { GoodsPicker } from './Stall';
import { toast } from './toast';

export function SlotSheet({ ix, close, open, onPlant }: { ix: number; close: () => void; open: (s: Sheet) => void; onPlant: (c: string) => void }) {
  const s = useGame();
  const now = useNow(250);
  const [busy, run] = useBusy();
  const slot = s.slots[ix];
  if (!slot) return null;
  const pot = G.findPot(s, slot.pot);

  if (!pot) {
    const free = s.pots.filter((p) => !G.isPlaced(s, p.id)).sort((a, b) => G.potPower(b) - G.potPower(a));
    const holes = s.slots.filter((x) => x.pot === null).length;
    return free.length ? (
      <>
        {holes > 1 && <button className="primary" disabled={busy} onClick={() => run(async () => { if (await act({ type: 'fill' })) close(); })}>Đặt chậu tốt nhất vào {Math.min(holes, free.length)} ô trống</button>}
        <p>Hoặc chọn một chậu cho ô này.</p>
        <div className="grid">
          {free.map((p) => <PotCard key={p.id} pot={p} disabled={busy} onClick={() => run(() => act({ type: 'place', slot: ix, pot: p.id }))} />)}
        </div>
      </>
    ) : (
      <>
        <p>Bạn chưa có chậu rảnh nào.</p>
        <button className="primary" onClick={() => open({ kind: 'shop' })}>Mua chậu</button>
      </>
    );
  }

  const plant = slot.plant;
  return (
    <>
      <div className="row">
        <PotImg def={pot.def} plus={pot.plus} size={64} />
        <div className="grow">
          <b>{potDef(pot.def).name}{pot.plus ? ` +${pot.plus}` : ''}</b> <RarityTag def={pot.def} />
          <div className="muted">{bonusText(G.potBonus(pot))}</div>
          {potDef(pot.def).rarity > 0 && <small>{rarityPerks(potDef(pot.def).rarity).slice(1).join(' · ')}</small>}
          {G.winged(s, ix) && <small>🪽 Được đôi cánh cùng tầng che chở, chín nhanh thêm {WINGS_PCT}%</small>}
        </div>
        <button onClick={() => open({ kind: 'pots', potId: pot.id })}>Đập chậu</button>
      </div>
      <Power def={pot.def} />
      {plant ? (
        <div className="panel">
          <div className="row"><CropImg crop={plant.crop} /><span className="grow"><b>{cropDef(plant.crop).name}</b><small><Mastery crop={plant.crop} /></small></span></div>
          {now >= plant.readyAt ? <p>Đã chín, chạm vào cây để thu hoạch.</p> : (
            <>
              <p>Còn {duration(plant.readyAt - now)}</p>
              <div className="meter"><i style={{ width: `${G.plantProgress(plant, now) * 100}%` }} /></div>
              <button className="primary" disabled={plant.watered}
                onClick={() => { bus.emit('water', ix); close(); }}>
                {plant.watered ? 'Đã tưới' : 'Tưới nước, giảm 10% thời gian còn lại'}
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <ul className="list">
            {[...CROPS.filter((c) => G.cropUnlocked(s, c.id)).reverse(), ...G.nextCrops(s)].map((c) => {
              const unlocked = G.cropUnlocked(s, c.id);
              const cost = G.seedCost(s, c.id), stars = G.stars(s, c.id);
              if (!unlocked) return (
                <li key={c.id} className="crop locked">
                  <span className="big"><CropImg crop={c.id} /></span>
                  <span className="grow"><b>{c.name}</b><small>Mở ở cấp {c.level}, tầng {c.tier}. {duration(G.growMs(s, c.id, ix))}, bán {fmt(c.price)}</small></span>
                  <GemBuy price={G.gemCropPrice(c.id)} label={`Mở sớm ${c.name}`} onBuy={async () => { if (await act({ type: 'gemCrop', crop: c.id })) { sfx('level'); toast(`Đã mở khóa ${c.name}`, 'good'); } }}>Mở sớm</GemBuy>
                </li>
              );
              return (
                <li key={c.id}>
                  <button className="crop" disabled={busy || s.gold < cost}
                    onClick={() => run(async () => { if (await act({ type: 'plant', slots: [ix], crop: c.id })) { sfx('plant'); onPlant(c.id); close(); } })}>
                    <span className="big"><CropImg crop={c.id} /></span>
                    <span className="grow"><b>{c.name}</b>{stars > 0 && <span className="stars" aria-label={`${stars} sao thành thạo`}>{'★'.repeat(stars)}</span>}
                      <small>{`${duration(G.growMs(s, c.id, ix))} · bán ${fmt(c.price)} · ${c.xp} XP · ✨\u00a0${(c.dust * 100).toLocaleString('vi-VN')}%`}</small>
                    </span>
                    <span>{cost ? `🪙 ${fmt(cost)}` : 'Miễn phí'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button disabled={busy} onClick={() => run(async () => { if (await act({ type: 'take', slot: ix })) close(); })}>Cất chậu vào kho</button>
        </>
      )}
    </>
  );
}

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

/** Trồng một loại đủ nhiều thì lên sao và chín nhanh hơn. */
function Mastery({ crop }: { crop: string }) {
  const s = useGame(), n = G.stars(s, crop), grown = s.extra.grown[crop] ?? 0;
  return <><span className="stars">{'★'.repeat(n)}{'☆'.repeat(STARS.length - n)}</span> {n < STARS.length ? `Thu hoạch ${fmt(grown)}/${fmt(STARS[n])} để lên sao, mỗi sao chín nhanh hơn ${STAR_CUT}%` : 'Đã thành thạo'}</>;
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
      <button className="primary" disabled={busy || !okLevel || !okGold}
        onClick={() => run(async () => { if (await act({ type: 'tier' })) { sfx('level'); toast(`Đã mở tầng ${s.tiers + 1}!`, 'good'); close(); } })}>
        Mở tầng
      </button>
    </>
  );
}

export function BagSheet({ openStall }: { openStall: () => void }) {
  const s = useGame();
  const now = useNow(1000);
  const g = G.guests(s, now), onSale = g.goods.reduce((a, x) => a + x.n, 0);
  return (
    <>
      <GoodsPicker />
      <button onClick={openStall}>{onSale ? `Xem quầy, còn ${fmt(onSale)} món đang bán` : 'Sang Tiệm Mây'}</button>
    </>
  );
}

export function ShopSheet({ close }: { close: () => void }) {
  const s = useGame();
  const [busy, run] = useBusy();
  const [tab, setTab] = useState<'pots' | 'gems' | 'decor'>('pots');
  const now = useNow(1000);
  const buy = (def: string, n: number) => run(async () => { if (await act({ type: 'buy', def, n })) { sfx('coin'); toast(`Đã mua ${n > 1 ? `${n} ` : ''}${potDef(def).name}`, 'good'); } });
  const tabs = (
    <div className="seg">
      <button aria-pressed={tab === 'pots'} onClick={() => setTab('pots')}>Chậu</button>
      <button aria-pressed={tab === 'gems'} onClick={() => setTab('gems')}>💎 Kim Cương</button>
      <button aria-pressed={tab === 'decor'} onClick={() => setTab('decor')}>Trang trí</button>
    </div>
  );
  if (tab === 'decor') return (
    <>
      {tabs}
      <p>Trang trí làm vườn đẹp hơn và cộng vào giá trị vườn. Vườn giá trị cao thì khách trả nhiều hơn.</p>
      <ul className="list">
        {DECOR.map((d) => {
          const owned = s.decor.includes(d.id), open = s.tiers >= d.tier;
          return (
            <li key={d.id} className="row">
              <Art name={`decor-${d.id}`} size={64} />
              <span className="grow"><b>{d.name}</b><small>{open ? `Đặt ở tầng ${d.tier}` : `Cần mở tầng ${d.tier}`}</small></span>
              <button aria-label={owned ? `Xem ${d.name}` : `Mua ${d.name}`} disabled={busy || (!owned && (!open || s.gold < d.price))}
                onClick={() => run(async () => {
                  if (!owned && !(await act({ type: 'decor', def: d.id }))) return;
                  if (!owned) toast(`${d.name} đã có trong vườn`, 'good');
                  close();
                  bus.emit('toTier', d.tier - 1);
                })}>
                {owned ? 'Xem' : `🪙 ${fmt(d.price)}`}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
  if (tab === 'gems') return (
    <>
      {tabs}
      <div className="row"><p className="grow">Chọn đúng mẫu chậu bạn thích.</p><b>💎 {fmt(s.gems)}</b></div>
      {GEM_POT.map((price, r) => ({ price, r })).reverse().map(({ price, r }) => (
        <div key={r} className="shelfline">
          <h3>{RARITIES[r].name}</h3>
          <Perks rarity={r as Rarity} />
          <div className="rack">
            {POTS.filter((p) => p.rarity === r).map((p) => (
              <div key={p.id} className="pot-card" style={{ '--rarity': RARITIES[r].color } as React.CSSProperties}>
                {!s.discovered.includes(p.id) && <i className="new">Mới</i>}
                <PotImg def={p.id} size={72} /><span className="pot-name">{p.name}</span>
                <GemBuy price={price} label={`Mua ${p.name}`} onBuy={async () => { if (await act({ type: 'gemPot', def: p.id })) { sfx('coin'); toast(`Đã mua ${p.name}`, 'good'); } }} />
              </div>
            ))}
          </div>
        </div>
      ))}
      <small>Chậu Thần Thoại chỉ có từ ước nguyện, ghép chậu và thành tích. Muốn mở sớm một loại cây thì chạm vào ô trống rồi chọn cây có nút 💎.</small>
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
      <p>Mỗi chậu Thường giá {fmt(COMMON_POT_PRICE)} Gold. Hai chậu cùng mẫu ghép chắc chắn lên bậc Hiếm.</p>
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
      `MidSkyGarden · báo cáo chơi thử M11 (${ONLINE ? `online, mã vườn ${store.player}` : 'offline'})`,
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
      <h3>Âm thanh</h3>
      <div className="row">
        {([['fx', 'Hiệu ứng'], ['music', 'Nhạc nền']] as const).map(([k, name]) => (
          <button key={k} className="grow" role="switch" aria-checked={sound.settings[k]} onClick={() => { sound.set({ [k]: !sound.settings[k] }); redraw((x) => x + 1); }}>
            {sound.settings[k] ? '🔊' : '🔇'} {name}: {sound.settings[k] ? 'bật' : 'tắt'}
          </button>
        ))}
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
