// Chợ chậu: mua bán chậu bằng Gold giữa người chơi.
import { useState } from 'react';
import { ENHANCE, RACK_PRICE, RARITIES, TRAITS, potDef } from '../core/config';
import * as G from '../core/game';
import { POT_MARKET, potRange, type PotOffer } from '../core/social';
import * as remote from '../remote';
import { sfx } from '../sound';
import { store, useGame } from '../store';
import { PotCard, PotImg, duration, fmt, social, useBusy } from './bits';
import { sorted, stacks } from './potlist';
import { toast } from './toast';
import { Wait, useRemote } from './Village';

const label = (x: { def: string; plus: number }) => `${potDef(x.def).name}${x.plus ? ` +${x.plus}` : ''}`;
const PotLine = ({ x, note }: { x: PotOffer; note: string }) => (
  <><PotImg def={x.def} plus={x.plus} size={48} />
    <span className="grow"><b>{label(x)}</b><small><i className="dot" style={{ background: RARITIES[potDef(x.def).rarity].color }} />{RARITIES[potDef(x.def).rarity].name}{x.trait && ` · ${TRAITS[x.trait].icon} ${TRAITS[x.trait].name}`}{note && ` · ${note}`}</small></span></>
);

export function PotMarket() {
  const s = useGame();
  const [rarity, setRarity] = useState('');
  const [data, load, error] = useRemote(() => remote.potMarket(rarity), rarity);
  const [busy, run] = useBusy();
  const [sure, setSure] = useState(0);
  const go = (job: () => Promise<unknown>) => run(async () => { await job(); setSure(0); await load(); });
  if (s.level < POT_MARKET.level) return <p>Chợ chậu mở ở cấp {POT_MARKET.level}. Bạn đang cấp {s.level}.</p>;
  if (!data) return <Wait error={error} retry={load} />;
  return (
    <>
      <label className="field">Độ hiếm<select value={rarity} onChange={(e) => setRarity(e.target.value)}><option value="">Mọi độ hiếm, mới bày trước</option>{RACK_PRICE.map((_, i) => <option key={i} value={i}>{RARITIES[i].name}</option>)}</select></label>
      {data.offers.length ? (
        <ul className="list">{data.offers.map((x) => (
          <li key={x.id} className="row"><PotLine x={x} note={x.seller ?? ''} />
            <button className={sure === x.id ? 'primary' : ''} disabled={busy || s.gold < x.price || !data.buys} aria-label={`Mua ${label(x)} của ${x.seller}, giá ${fmt(x.price)} Gold`} onClick={() => (sure !== x.id ? setSure(x.id) : go(async () => {
              const r = await social({ type: 'potBuy', id: x.id });
              if (r) { sfx('coin'); toast(`Đã mua ${label(x)}`, 'good'); }
            }))}>{sure === x.id ? 'Mua thật?' : `🪙 ${fmt(x.price)}`}</button>
          </li>
        ))}</ul>
      ) : <p className="muted">Chưa có chậu nào đang bán.</p>}
      <small>Hôm nay còn mua được {data.buys} chậu, bày bán được {data.sells} chậu.</small>
      <Sell mine={data.mine} sells={data.sells} busy={busy} go={go} />
    </>
  );
}

function Sell({ mine, sells, busy, go }: { mine: PotOffer[]; sells: number; busy: boolean; go: (job: () => Promise<unknown>) => void }) {
  const s = useGame(), now = store.now();
  const [pick, setPick] = useState(0), [price, setPrice] = useState(0);
  const open = mine.filter((x) => x.status === 'open'), sold = mine.filter((x) => x.status === 'sold');
  const due = sold.reduce((a, x) => a + Math.floor((x.price * POT_MARKET.keep) / 100), 0);
  const rare = (p: G.Pot) => potDef(p.def).rarity, mayBe = sorted(s.pots.filter((p) => G.isFree(s, p) && !p.bound && rare(p) < RACK_PRICE.length));
  const ready = mayBe.filter((p) => !p.hold), held = mayBe.filter((p) => p.hold), pot = ready.find((p) => p.id === pick);
  const [low, high] = pot ? potRange(RACK_PRICE[rare(pot)], ENHANCE, pot.plus) : [1, 1], v = price >= low && price <= high ? price : Math.min(high, low * 2);
  return (
    <div className="panel">
      <div className="row"><b className="grow">Chậu bạn bán</b><small>{open.length}/{POT_MARKET.perDay} chỗ</small></div>
      {due > 0 && <button className="primary" disabled={busy} onClick={() => go(async () => { const r = await social({ type: 'collect' }); if (r) { sfx('coin'); toast(`+${fmt(r.gold)} Gold`, 'good'); } })}>Bán được {sold.length} chậu, nhận 🪙 {fmt(due)}</button>}
      {open.map((x) => <div key={x.id} className="row"><PotLine x={x} note={`🪙 ${fmt(x.price)}`} /><button disabled={busy} onClick={() => go(() => social({ type: 'potUnlist', id: x.id }))}>Cất lại</button></div>)}
      {sells > 0 && open.length < POT_MARKET.perDay && (ready.length ? <>
        <div className="grid short">{stacks(ready).map(({ key, pots: [p, ...more] }) => <PotCard key={key} pot={p} count={more.length + 1} selected={p.id === pick} disabled={busy} onClick={() => { setPick(p.id === pick ? 0 : p.id); setPrice(0); }} />)}</div>
        {pot && <>
          <label className="slide">Giá bán <b>{fmt(v)}</b><input type="range" min={low} max={high} value={v} onChange={(e) => setPrice(+e.target.value)} /></label>
          <button className="primary" disabled={busy} onClick={() => go(async () => { if (await social({ type: 'potList', pot: pot.id, price: v })) { sfx('plant'); setPick(0); toast(`Đã bày ${label(pot)}`, 'good'); } })}>Bày bán, thu về 🪙 {fmt(Math.floor((v * POT_MARKET.keep) / 100))}</button>
        </>}
      </> : !held.length && <small>Chưa có chậu rảnh nào bán được.</small>)}
      {held.length > 0 && <small>{held.length} chậu mới nhận còn phải giữ, sớm nhất {duration(Math.min(...held.map((p) => p.hold!)) - now)}.</small>}
    </div>
  );
}
