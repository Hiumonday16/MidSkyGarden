// Tiệm Mây ở tầng 0: trưng bày, đón khách, quầy hàng và bảng hiệu.
import { useState } from 'react';
import { AWNINGS, HELLOS, RARITIES, SHOP, SIGNS, cropDef, potDef } from '../core/config';
import * as G from '../core/game';
import * as remote from '../remote';
import { sfx } from '../sound';
import { ONLINE, store, useGame } from '../store';
import { MembersOnly } from './Account';
import { Avatar, CropImg, PotCard, PotImg, act, duration, fmt, itemName, prizeText, social, useBusy, useNow } from './bits';
import { changeLook } from './Profile';
import { toast } from './toast';
import { Counter, Wait, useRemote } from './Village';

type Tab = 'show' | 'sell' | 'sign';
export function StallSheet({ initial = 'show' }: { initial?: Tab }) {
  useGame();
  const [tab, setTab] = useState<Tab>(initial);
  const [busy, run] = useBusy();
  const { hearts, sales } = store.news;
  return (
    <>
      <div className="seg">
        <button aria-pressed={tab === 'show'} onClick={() => setTab('show')}>Trưng bày</button>
        {ONLINE && <button aria-pressed={tab === 'sell'} onClick={() => setTab('sell')}>Quầy hàng{sales > 0 && ' •'}</button>}
        <button aria-pressed={tab === 'sign'} onClick={() => setTab('sign')}>Bảng hiệu</button>
      </div>
      {hearts > 0 && <button className="primary love" disabled={busy} onClick={() => run(async () => {
        const r = await social({ type: 'thanks' });
        if (r) { sfx('level'); toast(`Nhận ${r.hearts} tim và ${fmt(r.gold)} Gold`, 'good'); }
      })}>💗 {hearts} người vừa tặng tim, nhận quà</button>}
      {tab === 'show' ? <Showroom /> : tab === 'sell' ? <MembersOnly><MyCounter /></MembersOnly> : <Signboard />}
    </>
  );
}

function MyCounter() {
  const [data, load, error] = useRemote(() => remote.market(''));
  const [busy, run] = useBusy();
  return data ? <Counter mine={data.mine} busy={busy} go={(job) => run(async () => { await job(); await load(); })} /> : <Wait error={error} retry={load} />;
}

type Spot = { kind: 'stand' | 'shelf'; ix: number } | null;
function Showroom() {
  const s = useGame();
  const now = useNow(1000);
  const [busy, run] = useBusy();
  const [spot, setSpot] = useState<Spot>(null);
  const { stands, shelves } = s.extra.shop, look = G.beauty(s), g = G.guests(s, now), price = SHOP.standPrices[stands.length - SHOP.stands];
  const pick = (next: Spot) => setSpot((cur) => (cur?.kind === next?.kind && cur?.ix === next?.ix ? null : next));
  const free = s.pots.filter((p) => !G.isPlaced(s, p.id)).sort((a, b) => G.potBeauty(b) - G.potBeauty(a));
  const items = Object.keys(s.produce).filter((i) => s.produce[i] > 0).sort((a, b) => G.itemBeauty(b) - G.itemBeauty(a) || G.itemPrice(b) - G.itemPrice(a));
  const put = (job: () => Promise<unknown>) => run(async () => { if (await job()) { sfx('plant'); setSpot(null); } });

  return (
    <>
      <div className="panel">
        <div className="row"><b className="grow">Độ đẹp {look}</b><span>🪙 {fmt(G.tipOf(s))} mỗi khách</span></div>
        {look ? <small>{g.waiting >= SHOP.cap ? 'Tiệm đã kín khách, đón họ để có chỗ cho khách mới.' : `Mỗi giờ có một khách, chờ được tối đa ${SHOP.cap} khách. Khách kế tiếp sau ${duration(g.next - now)}.`}</small>
          : <small>Đặt một chậu lên bệ để khách mây bắt đầu ghé. Tiệm càng đẹp, khách thưởng càng nhiều.</small>}
        <button className="primary" disabled={busy || !g.waiting} onClick={() => run(async () => {
          const r = await act({ type: 'greet' });
          if (r) { sfx('coin'); toast(`Đón ${r.guests} khách, +${prizeText(r.gold, r.dust)}`, 'good'); }
        })}>{g.waiting ? `Đón ${g.waiting} khách, nhận 🪙 ${fmt(g.till)}` : 'Chưa có khách'}</button>
      </div>

      <h3>Bệ trưng bày</h3>
      <div className="spots">
        {stands.map((id, ix) => {
          const p = G.findPot(s, id);
          return <button key={ix} className="spot" aria-pressed={spot?.kind === 'stand' && spot.ix === ix} aria-label={p ? `Bệ ${ix + 1}: ${potDef(p.def).name} +${p.plus}` : `Bệ ${ix + 1} trống`} onClick={() => pick({ kind: 'stand', ix })}>
            {p ? <PotImg def={p.def} plus={p.plus} size={58} /> : <span>＋</span>}<small>{p ? `Đẹp ${G.potBeauty(p)}` : 'Trống'}</small></button>;
        })}
        {price !== undefined && <button className="spot" disabled={busy || s.gold < price} onClick={() => run(async () => { if (await act({ type: 'addStand' })) { sfx('coin'); toast('Đã mở thêm một bệ', 'good'); } })}><span>🔒</span><small>🪙 {fmt(price)}</small></button>}
      </div>
      {spot?.kind === 'stand' && (
        <div className="panel">
          {stands[spot.ix] !== null && <button disabled={busy} onClick={() => put(() => act({ type: 'stand', ix: spot.ix, pot: null }))}>Cất chậu này về kho</button>}
          {free.length ? <div className="grid">{free.slice(0, 40).map((p) => <PotCard key={p.id} pot={p} note={`Đẹp ${G.potBeauty(p)}`} disabled={busy} onClick={() => put(() => act({ type: 'stand', ix: spot.ix, pot: p.id }))} />)}</div>
            : <p>Không có chậu rảnh. Chậu đang ở trong vườn cần cất về kho trước.</p>}
          <small>Chậu trưng bày không trồng cây được, và cũng hiện ở trang cá nhân.</small>
        </div>
      )}

      <h3>Kệ hoa</h3>
      <div className="spots">
        {shelves.map((item, ix) => (
          <button key={ix} className="spot" aria-pressed={spot?.kind === 'shelf' && spot.ix === ix} aria-label={item ? `Kệ ${ix + 1}: ${itemName(item)}` : `Kệ ${ix + 1} trống`} onClick={() => pick({ kind: 'shelf', ix })}>
            {item ? <CropImg crop={item} size={50} /> : <span>＋</span>}<small>{item ? `Đẹp ${G.itemBeauty(item)}` : 'Trống'}</small></button>
        ))}
      </div>
      {spot?.kind === 'shelf' && (
        <div className="panel">
          {shelves[spot.ix] !== null && <button disabled={busy} onClick={() => put(() => act({ type: 'shelf', ix: spot.ix, item: null }))}>Cất về kho</button>}
          {items.length ? <div className="grid">{items.map((i) => (
            <button key={i} className="pot-card" disabled={busy} onClick={() => put(() => act({ type: 'shelf', ix: spot.ix, item: i }))}><CropImg crop={i} size={48} /><span className="pot-name">{itemName(i)}</span><small>Đẹp {G.itemBeauty(i)}</small></button>
          ))}</div> : <p>Kho chưa có nông sản nào.</p>}
          <small>Bản Vàng và Cầu Vồng thỉnh thoảng mọc ra khi thu hoạch, trưng lên thì tiệm đẹp hơn hẳn.</small>
        </div>
      )}
    </>
  );
}

function Signboard() {
  const s = useGame();
  const [busy, run] = useBusy();
  const { awning, sign, hello } = s.extra.shop;
  return (
    <>
      <h3>Màu mái che</h3>
      <div className="swatches">{AWNINGS.map((a) => (
        <button key={a.id} aria-pressed={a.id === awning} disabled={busy} onClick={() => run(() => changeLook({ awning: a.id }))}>
          <i style={{ background: `repeating-linear-gradient(90deg, ${a.colors[0]} 0 12px, ${a.colors[1]} 12px 24px)` }} />{a.name}</button>
      ))}</div>
      <label className="field">Tên tiệm<select value={sign} disabled={busy} onChange={(e) => { const v = e.target.value; void run(() => changeLook({ sign: v })); }}>{SIGNS.map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="field">Lời chào<select value={hello} disabled={busy} onChange={(e) => { const v = e.target.value; void run(() => changeLook({ hello: v })); }}>{HELLOS.map((x) => <option key={x}>{x}</option>)}</select></label>
      <p className="muted">{ONLINE ? 'Bạn bè và người có link vườn sẽ thấy tiệm của bạn ngay dưới tầng 1.' : 'Ở bản online, người khác có thể ghé tiệm của bạn.'}</p>
    </>
  );
}

/** Tiệm của người đang được ghé thăm. */
export function GuestStall() {
  const s = useGame();
  const [busy, run] = useBusy();
  const g = store.visiting!, { shop, look } = g.state.extra, outside = !store.player;
  const pots = shop.stands.map((id) => G.findPot(g.state, id)).filter((p) => !!p), items = shop.shelves.filter((x) => x !== null);
  return (
    <>
      <div className="who"><span className="face"><Avatar look={look.avatar} size={60} /></span><div className="grow"><h3>{shop.sign} của {g.name}</h3><span className="title">{look.title}</span><small>“{shop.hello}”</small></div></div>
      <div className="row">
        <span className="grow">💗 {fmt(g.hearts)} tim · đã đón {fmt(shop.served)} khách</span>
        {!outside && g.heart !== 'none' && <button className={g.heart === 'open' ? 'primary love' : ''} disabled={busy || g.heart === 'done'} onClick={() => run(async () => {
          const r = await social({ type: 'heart', name: g.name });
          if (r) { sfx('level'); toast(`Đã tặng tim, bạn nhận ${fmt(r.gold)} Gold`, 'good'); await store.revisit(); }
        })}>{g.heart === 'done' ? 'Đã tặng hôm nay' : '💗 Tặng tim'}</button>}
      </div>
      {pots.length + items.length > 0 && <>
        <h3>Đang trưng bày</h3>
        <div className="showcase">
          {pots.map((p) => <figure key={p.id}><PotImg def={p.def} plus={p.plus} size={78} /><figcaption>{potDef(p.def).name}{p.plus > 0 && ` +${p.plus}`}<small style={{ color: RARITIES[potDef(p.def).rarity].color }}>{RARITIES[potDef(p.def).rarity].name}</small></figcaption></figure>)}
          {items.map((x, i) => <figure key={`i${i}`}><CropImg crop={x} size={66} /><figcaption>{itemName(x)}</figcaption></figure>)}
        </div>
      </>}
      <h3>Quầy hàng</h3>
      {!g.offers.length ? <p className="muted">Hôm nay quầy chưa bày gì.</p> : (
        <ul className="list">{g.offers.map((x) => (
          <li key={x.id} className="row"><CropImg crop={x.crop} />
            <span className="grow"><b>{cropDef(x.crop).name} × {x.amount}</b><small>{fmt(x.price)} mỗi quả</small></span>
            {outside ? <b>🪙 {fmt(x.price * x.amount)}</b> : <button disabled={busy || s.gold < x.price * x.amount} onClick={() => run(async () => {
              const r = await social({ type: 'purchase', id: x.id });
              if (r) { sfx('coin'); toast(`Đã mua ${r.amount} ${cropDef(r.crop).name}`, 'good'); }
              await store.revisit();
            })}>🪙 {fmt(x.price * x.amount)}</button>}
          </li>
        ))}</ul>
      )}
      {outside && <p>Mở vườn của bạn để mua hàng và tặng tim.</p>}
    </>
  );
}
