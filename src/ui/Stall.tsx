// Tiệm Mây ở tầng 0: trưng bày, đón khách, quầy hàng và bảng hiệu.
import { useState } from 'react';
import { AWNINGS, CROPS, HELLOS, RARITIES, SHOP, SIGNS, cropDef, potDef } from '../core/config';
import * as G from '../core/game';
import * as remote from '../remote';
import { sfx } from '../sound';
import { ONLINE, store, useGame } from '../store';
import { MembersOnly } from './Account';
import { Avatar, CropImg, PotCard, PotImg, act, duration, fmt, itemName, social, useBusy, useNow } from './bits';
import { changeLook } from './Profile';
import { toast } from './toast';
import { Counter, Wait, useRemote } from './Village';

export type StallTab = 'goods' | 'show' | 'market' | 'sign';
/** Thu tiền khách đã trả, dùng cho cả nút nhanh ngoài vườn. */
export async function collectTill() {
  const r = await act({ type: 'greet' });
  if (r) { sfx('coin'); toast(`${fmt(r.guests)} khách đã mua, +🪙 ${fmt(r.gold)}`, 'good'); }
}
export function StallSheet({ initial = 'goods' }: { initial?: StallTab }) {
  useGame();
  const [tab, setTab] = useState<StallTab>(initial);
  const [busy, run] = useBusy();
  const { hearts, sales } = store.news;
  return (
    <>
      <div className="seg">
        <button aria-pressed={tab === 'goods'} onClick={() => setTab('goods')}>Quầy bán</button>
        <button aria-pressed={tab === 'show'} onClick={() => setTab('show')}>Trưng bày</button>
        {ONLINE && <button aria-pressed={tab === 'market'} onClick={() => setTab('market')}>Chợ Mây{sales > 0 && ' •'}</button>}
        <button aria-pressed={tab === 'sign'} onClick={() => setTab('sign')}>Bảng hiệu</button>
      </div>
      {hearts > 0 && <button className="primary love" disabled={busy} onClick={() => run(async () => {
        const r = await social({ type: 'thanks' });
        if (r) { sfx('level'); toast(`Nhận ${r.hearts} tim và ${fmt(r.gold)} Gold`, 'good'); }
      })}>💗 {hearts} người vừa tặng tim, nhận quà</button>}
      {tab === 'goods' ? <Goods /> : tab === 'show' ? <Showroom /> : tab === 'market' ? <MembersOnly><MyCounter /></MembersOnly> : <Signboard />}
    </>
  );
}

function MyCounter() {
  const [data, load, error] = useRemote(() => remote.market(''));
  const [busy, run] = useBusy();
  return data ? <Counter mine={data.mine} busy={busy} go={(job) => run(async () => { await job(); await load(); })} /> : <Wait error={error} retry={load} />;
}

// ---- Quầy bán ----
/** Kệ gỗ: mỗi món có bảng giá ở trên, số lượng ở dưới. */
function WoodShelf({ items, chosen, onPick, empty, wanted = {} }: { items: { item: string; n: number }[]; chosen: string | null; onPick: (item: string) => void; empty: string; wanted?: Record<string, number> }) {
  return (
    <div className="wood">
      {items.map(({ item, n }) => (
        <button key={item} className="good" aria-pressed={chosen === item} aria-label={`${itemName(item)}, ${n} món, giá ${G.itemPrice(item)} Gold`} onClick={() => onPick(item)}>
          <span className="tag">🪙 {fmt(G.itemPrice(item))}</span><CropImg crop={item} size={48} /><b>×{fmt(n)}</b>
          {wanted[item] > 0 && <i title="Đơn hàng đang cần">📜{wanted[item]}</i>}
        </button>
      ))}
      {!items.length && <p>{empty}</p>}
    </div>
  );
}
/** Chọn số lượng để bày lên hoặc cất xuống. */
function Mover({ item, max, verb, go }: { item: string; max: number; verb: string; go: (n: number) => void }) {
  const [n, setN] = useState(max), v = Math.min(n, max);
  return (
    <div className="panel">
      <div className="row"><CropImg crop={item} size={34} /><b className="grow">{itemName(item)}</b><b>{fmt(v)}/{fmt(max)}</b></div>
      {max > 1 && <input type="range" min={1} max={max} value={v} aria-label={`Số ${itemName(item)}`} onChange={(e) => setN(+e.target.value)} />}
      <button className="primary" data-guide={verb === 'Bày' ? 'stock' : undefined} onClick={() => go(v)}>{verb} {fmt(v)} món</button>
    </div>
  );
}
/** Hàng trong kho, chọn để bày lên quầy. */
export function GoodsPicker() {
  const s = useGame();
  const [busy, run] = useBusy();
  const [item, setItem] = useState<string | null>(null);
  const [keep, setKeep] = useState(true);
  const items = [...CROPS.map((c) => c.id), ...Object.keys(s.produce).filter((i) => G.mutantOf(i))].filter((i) => s.produce[i] > 0).map((i) => ({ item: i, n: s.produce[i] }));
  const need: Record<string, number> = {};
  for (const o of s.orders) for (const i of o.items) need[i.crop] = (need[i.crop] ?? 0) + i.n;
  const all = G.stockable(s, keep).reduce((a, x) => a + x.n, 0);
  const done = (n: number) => { sfx('plant'); setItem(null); toast(`Đã bày ${fmt(n)} món lên quầy`, 'good'); };
  return (
    <>
      <WoodShelf items={items} chosen={item} wanted={need} onPick={(i) => setItem(i === item ? null : i)} empty="Kho đang trống. Thu hoạch cây để có hàng bày bán." />
      {item && s.produce[item] > 0 && <Mover key={item} item={item} max={s.produce[item]} verb="Bày" go={(n) => run(async () => { if (await act({ type: 'stock', item, amount: n })) done(n); })} />}
      {items.length > 0 && <>
        <label className="row"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /><span className="grow">Chừa lại hàng cho đơn đang mở (📜)</span></label>
        <button className="primary" disabled={busy || !all} onClick={() => run(async () => { const r = await act({ type: 'stockAll', keep }); if (r) done(r.stocked); })}>{all ? `Bày hết ${fmt(all)} món` : 'Hàng đang để dành cho đơn'}</button>
        {items.some((x) => x.item.includes('.')) && <small>Bản đột biến không nằm trong nút bày hết. Chạm vào để bán, hoặc trưng trên kệ hoa cho tiệm đẹp hơn.</small>}
      </>}
    </>
  );
}
function Goods() {
  const s = useGame();
  const now = useNow(500);
  const [busy, run] = useBusy();
  const [item, setItem] = useState<string | null>(null);
  const g = G.guests(s, now), take = G.takeOf(s), more = G.charm(s), have = g.goods.find((x) => x.item === item)?.n ?? 0;
  const visits = g.goods.reduce((a, x) => a + Math.ceil(x.n / take), 0);
  return (
    <>
      <div className="panel">
        <button className="primary till" disabled={busy || !g.till} onClick={() => run(collectTill)}>{g.till ? `Thu 🪙 ${fmt(g.till)} từ ${fmt(g.waiting)} khách` : 'Chưa có tiền để thu'}</button>
        <small>{g.goods.length ? `Khách kế tiếp sau ${duration(g.next - now)}, mỗi khách mua tối đa ${take} món. Bán hết sau khoảng ${duration(g.next - now + (visits - 1) * SHOP.every * 1000)}.` : 'Quầy đang trống. Bày hàng lên thì cứ mỗi phút có một khách ghé mua, cả lúc bạn không mở game.'}
          {more > 0 && ` Tiệm đẹp nên khách trả thêm ${more}%.`}</small>
      </div>
      <h3>Trên quầy</h3>
      <WoodShelf items={g.goods} chosen={item} onPick={(i) => setItem(i === item ? null : i)} empty="Chưa bày gì." />
      {item && have > 0 && <Mover key={item} item={item} max={have} verb="Cất về kho" go={(n) => run(async () => { if (await act({ type: 'stock', item, amount: -n })) { sfx('plant'); setItem(null); } })} />}
      <h3>Trong kho</h3>
      <GoodsPicker />
    </>
  );
}

type Spot = { kind: 'stand' | 'shelf'; ix: number } | null;
function Showroom() {
  const s = useGame();
  const [busy, run] = useBusy();
  const [spot, setSpot] = useState<Spot>(null);
  const { stands, shelves } = s.extra.shop, look = G.beauty(s), price = SHOP.standPrices[stands.length - SHOP.stands];
  const pick = (next: Spot) => setSpot((cur) => (cur?.kind === next?.kind && cur?.ix === next?.ix ? null : next));
  const free = s.pots.filter((p) => !G.isPlaced(s, p.id)).sort((a, b) => G.potBeauty(b) - G.potBeauty(a));
  const items = Object.keys(s.produce).filter((i) => s.produce[i] > 0).sort((a, b) => G.itemBeauty(b) - G.itemBeauty(a) || G.itemPrice(b) - G.itemPrice(a));
  const put = (job: () => Promise<unknown>) => run(async () => { if (await job()) { sfx('plant'); setSpot(null); } });

  return (
    <>
      <div className="panel">
        <div className="row"><b className="grow">Độ đẹp {fmt(look)}</b><span>Khách trả thêm <b>{G.charm(s)}%</b></span></div>
        <div className="meter"><i style={{ width: `${(G.charm(s) / SHOP.charm) * 100}%` }} /></div>
        <small>Trưng chậu hiếm, chậu cấp cao và nông sản đột biến để tiệm đẹp hơn. Khách trả thêm nhiều nhất gần {SHOP.charm}%.</small>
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
        <span className="grow">💗 {fmt(g.hearts)} tim · đã bán cho {fmt(shop.served)} khách</span>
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
