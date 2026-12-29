// Làng Mây: xếp hạng, sạp nông sản và bạn bè.
import { useCallback, useEffect, useState } from 'react';
import { CROPS, cropDef, potDef } from '../core/config';
import { cropUnlocked } from '../core/game';
import { MARKET, POT_MARKET, priceRange, type Board, type BoardKind, type Friends, type Listing, type Neighbor } from '../core/social';
import * as remote from '../remote';
import { sfx } from '../sound';
import { bus, store, useGame } from '../store';
import { MembersOnly } from './Account';
import { Avatar, CropImg, PotImg, fmt, social, useBusy } from './bits';
import { HowTo } from './HowTo';
import { PotMarket } from './PotMarket';
import { OtherProfile } from './Profile';
import { Street } from './Street';
import { toast } from './toast';

/** Tải một trang từ server; gọi lại `load` sau mỗi thay đổi. */
export function useRemote<T>(get: () => Promise<T>, key = '') {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => get().then((d) => { setData(d); setError(''); }, (e: Error) => setError(e.message)), [key]);
  useEffect(() => { void load(); }, [load]);
  return [data, load, error] as const;
}
export const Wait = ({ error, retry }: { error: string; retry: () => void }) =>
  error ? <div className="row"><span className="grow">{error}</span><button onClick={retry}>Thử lại</button></div> : <p className="muted">Đang tải…</p>;

/** `shop`: mở luôn quầy của tiệm vừa ghé. */
export async function visit(by: { code: string } | { name: string }, close: () => void, shop = false) {
  try { await store.visit(by); close(); if (shop) setTimeout(() => { bus.emit('toShop', undefined); bus.emit('shop', undefined); }, 300); } catch (e) { toast((e as Error).message, 'bad'); }
}

type Tab = 'street' | 'board' | 'market' | 'friends';
export function Village({ close }: { close: () => void }) {
  useGame();
  const [tab, setTab] = useState<Tab>('street');
  const { requests } = store.news;
  const [who, setWho] = useState('');
  if (who) return <OtherProfile name={who} back={() => setWho('')} close={close} />;
  return (
    <>
      <div className="seg">
        <button aria-pressed={tab === 'street'} onClick={() => setTab('street')}>Phố Mây</button>
        <button aria-pressed={tab === 'board'} onClick={() => setTab('board')}>Xếp hạng</button>
        <button aria-pressed={tab === 'market'} onClick={() => setTab('market')}>Chợ Mây</button>
        <button aria-pressed={tab === 'friends'} onClick={() => setTab('friends')}>Bạn bè{requests > 0 && ' •'}</button>
      </div>
      {tab === 'street' ? <Street close={close} /> : tab === 'board' ? <Boards close={close} show={setWho} /> : <MembersOnly>{tab === 'market' ? <Markets /> : <FriendList close={close} show={setWho} />}</MembersOnly>}
    </>
  );
}

const KINDS: [BoardKind, string][] = [['level', 'Cấp cao nhất'], ['wealth', 'Giàu nhất'], ['pot', 'Chậu hiếm nhất'], ['hearts', 'Tiệm nhiều tim'], ['garden', 'Vườn đẹp tuần này']];
function Boards({ close, show }: { close: () => void; show: (name: string) => void }) {
  const [kind, setKind] = useState<BoardKind>('level');
  const [data, load, error] = useRemote<Record<BoardKind, Board>>(remote.board);
  return (
    <>
      <div className="seg small">{KINDS.map(([k, name]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{name}</button>)}</div>
      {!data ? <Wait error={error} retry={load} /> : !data[kind].top.length ? <p>Chưa có ai trên bảng. Đăng nhập và đặt tên để đứng đầu.</p> : (
        <ol className="list board">
          {data[kind].top.map((r, i) => (
            <li key={r.name} className={`row ${r.me ? 'me' : ''}`}>
              <b className="place">{['🥇', '🥈', '🥉'][i] ?? i + 1}</b>
              {kind === 'pot' && r.pot ? <PotImg def={r.pot} plus={r.plus} size={44} /> : <Avatar look={r.avatar} size={40} />}
              <span className="grow"><button className="link" onClick={() => show(r.name)}>{r.name}</button>
                <small>{kind === 'level' ? `${r.tiers} tầng mây` : kind === 'wealth' ? `Cấp ${r.level}` : kind === 'hearts' || kind === 'garden' ? `💗 ${fmt(r.hearts)} tim${kind === 'garden' ? ' tuần này' : ''}` : r.pot && `${potDef(r.pot).name} +${r.plus}`}</small>
              </span>
              {kind === 'level' && <b>Cấp {r.level}</b>}
              {kind === 'wealth' && <b>🪙 {fmt(r.wealth)}</b>}
              {r.code && !r.me && <button onClick={() => visit({ code: r.code! }, close)}>Thăm</button>}
            </li>
          ))}
        </ol>
      )}
      {data && (data[kind].mine
        ? <p>Bạn đang đứng thứ <b>{data[kind].mine}</b>.{kind === 'wealth' && ' Tính Gold đang có cộng giá trị vườn.'}</p>
        : <><p>Đăng nhập và đặt tên để có mặt trên bảng xếp hạng.</p><MembersOnly>{null}</MembersOnly></>)}
    </>
  );
}

function Markets() {
  const [pots, setPots] = useState(false);
  return (
    <>
      <div className="seg small"><button aria-pressed={!pots} onClick={() => setPots(false)}>🧺 Nông sản</button><button aria-pressed={pots} onClick={() => setPots(true)}>🪴 Chậu</button></div>
      {pots && <HowTo id="potmarket" steps={[
        `Từ cấp ${POT_MARKET.level}, mỗi ngày bán ${POT_MARKET.perDay} chậu và mua ${POT_MARKET.perDay} chậu.`,
        'Mua: bấm vào giá, rồi bấm lần nữa để chắc chắn.',
        `Bán: chọn chậu ở cuối bảng, kéo giá rồi bày. Bán được thì nhận ${POT_MARKET.keep}% giá.`,
        'Chậu mới nhận phải giữ 24 giờ. Chậu quà tặng và Thần Thoại không bán được.',
      ]} />}
      {pots ? <PotMarket /> : <Market />}
    </>
  );
}
function Market() {
  const s = useGame();
  const [crop, setCrop] = useState('');
  const [data, load, error] = useRemote(() => remote.market(crop), crop);
  const [busy, run] = useBusy();
  const go = (job: () => Promise<unknown>) => run(async () => { await job(); await load(); });
  const known = CROPS.filter((c) => cropUnlocked(s, c.id));
  return (
    <>
      {!data ? <Wait error={error} retry={load} /> : (
        <>
          <p>Muốn bán thì mở Tiệm Mây.</p>
          <select aria-label="Lọc theo cây" value={crop} onChange={(e) => setCrop(e.target.value)}>
            <option value="">Mọi loại, mới bày trước</option>
            {known.map((c) => <option key={c.id} value={c.id}>{c.name}, rẻ nhất trước</option>)}
          </select>
          {data.offers.length ? (
            <ul className="list">
              {data.offers.map((x) => (
                <li key={x.id} className="row">
                  <CropImg crop={x.crop} />
                  <span className="grow"><b>{cropDef(x.crop).name} × {x.amount}</b><small>{fmt(x.price)} mỗi quả ({Math.round((x.price / cropDef(x.crop).price) * 100)}% giá gốc) · {x.seller}</small></span>
                  <button disabled={busy || s.gold < x.price * x.amount} aria-label={`Mua ${cropDef(x.crop).name} của ${x.seller}`} onClick={() => go(async () => {
                    const r = await social({ type: 'purchase', id: x.id });
                    if (r) { sfx('coin'); toast(`Đã mua ${r.amount} ${cropDef(r.crop).name}`, 'good'); }
                  })}>🪙 {fmt(x.price * x.amount)}</button>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Chưa có ai bày bán {crop ? 'loại này' : 'gì'}.</p>}
        </>
      )}
    </>
  );
}

export function Counter({ mine, go, busy }: { mine: Listing[]; go: (job: () => Promise<unknown>) => void; busy: boolean }) {
  const s = useGame();
  const have = CROPS.filter((c) => s.produce[c.id] > 0);
  const [crop, setCrop] = useState('');
  const c = have.find((x) => x.id === crop) ?? have[0];
  const [low, high] = c ? priceRange(c.price) : [1, 1];
  const [price, setPrice] = useState(0), [amount, setAmount] = useState(10);
  const p = price >= low && price <= high ? price : c?.price ?? 1;
  const n = c ? Math.max(1, Math.min(amount, s.produce[c.id], 999)) : 0;
  const sold = mine.filter((x) => x.status === 'sold'), open = mine.filter((x) => x.status === 'open');
  const due = sold.reduce((a, x) => a + Math.floor((x.amount * x.price * MARKET.keep) / 100), 0);
  return (
    <div className="panel">
      <div className="row"><b className="grow">Quầy của bạn</b><small>{open.length}/{MARKET.slots} chỗ</small></div>
      {due > 0 && <button className="primary" disabled={busy} onClick={() => go(async () => {
        const r = await social({ type: 'collect' });
        if (r) { sfx('coin'); toast(`+${fmt(r.gold)} Gold`, 'good'); }
      })}>Bán được {sold.length} món, nhận 🪙 {fmt(due)}</button>}
      {open.map((x) => (
        <div key={x.id} className="row">
          <CropImg crop={x.crop} size={30} />
          <span className="grow">{cropDef(x.crop).name} × {x.amount} · {fmt(x.price)} mỗi quả</span>
          <button disabled={busy} onClick={() => go(() => social({ type: 'unlist', id: x.id }))}>Cất lại</button>
        </div>
      ))}
      {c && open.length < MARKET.slots ? (
        <>
          <div className="row">
            <CropImg crop={c.id} size={34} />
            <select className="grow" aria-label="Nông sản để bán" value={c.id} onChange={(e) => { setCrop(e.target.value); setPrice(0); }}>
              {have.map((x) => <option key={x.id} value={x.id}>{x.name} (có {fmt(s.produce[x.id])})</option>)}
            </select>
          </div>
          <label className="slide">Số lượng <b>{n}</b><input type="range" min={1} max={Math.min(999, s.produce[c.id])} value={n} onChange={(e) => setAmount(+e.target.value)} /></label>
          <label className="slide">Giá mỗi quả <b>{fmt(p)}</b><input type="range" min={low} max={high} value={p} onChange={(e) => setPrice(+e.target.value)} /></label>
          <button disabled={busy} onClick={() => go(() => social({ type: 'list', crop: c.id, amount: n, price: p }))}>
            Bày bán, thu về 🪙 {fmt(Math.floor((n * p * MARKET.keep) / 100))}
          </button>
          <small>Phí 5% · bán ở Tiệm được khoảng 🪙 {fmt(n * c.price)}</small>
        </>
      ) : !c && <small>Kho chưa có nông sản để bày.</small>}
    </div>
  );
}

const ago = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60_000);
  return m < 3 ? 'Đang chơi' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước`;
};
function FriendList({ close, show }: { close: () => void; show: (name: string) => void }) {
  const [data, load, error] = useRemote<Friends>(remote.friends);
  const [name, setName] = useState('');
  const [open, setOpen] = useState('');
  const [busy, run] = useBusy();
  const go = (type: 'befriend' | 'unfriend' | 'block' | 'unblock' | 'report', who: string, said?: string) => run(async () => {
    if (await social({ type, name: who })) { if (said) toast(said, 'good'); setOpen(''); if (type === 'befriend') setName(''); }
    await load();
    void store.refresh();
  });
  if (!data) return <Wait error={error} retry={load} />;
  const who = (n: Neighbor) => <span className="grow"><b>{n.name}</b><small>Cấp {n.level} · {n.tiers} tầng{n.seen ? ` · ${ago(n.seen)}` : ''}</small>{n.feat && <small className="feat">🎉 Vừa đập được chậu {potDef(n.feat).name} +16</small>}</span>;
  return (
    <>
      <form className="row" onSubmit={(e) => { e.preventDefault(); void go('befriend', name, 'Đã gửi lời mời'); }}>
        <input className="grow" aria-label="Tên bạn muốn mời" placeholder="Tên bạn muốn mời" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
        <button className="primary" disabled={busy || name.trim().length < 3}>Mời</button>
      </form>
      {data.incoming.length > 0 && <h3>Lời mời</h3>}
      <ul className="list">
        {data.incoming.map((n) => (
          <li key={n.name} className="row invite">{who(n)}
            <button className="primary" disabled={busy} onClick={() => go('befriend', n.name, `Đã kết bạn với ${n.name}`)}>Đồng ý</button>
            <button disabled={busy} onClick={() => go('unfriend', n.name)}>Từ chối</button>
            <button disabled={busy} onClick={() => go('block', n.name, `Đã chặn ${n.name}`)}>Chặn</button>
          </li>
        ))}
      </ul>
      <h3>Bạn bè ({data.friends.length})</h3>
      {!data.friends.length && <p className="muted">Nhập đúng tên trong game của bạn bè.</p>}
      <ul className="list">
        {data.friends.map((n) => (
          <li key={n.name} className="row wrap-end">{who(n)}
            <button className="primary" disabled={busy} onClick={() => visit({ name: n.name }, close)}>Thăm vườn</button>
            <button aria-expanded={open === n.name} aria-label={`Tùy chọn với ${n.name}`} onClick={() => setOpen(open === n.name ? '' : n.name)}>⋯</button>
            {open === n.name && (
              <div className="row wrap full">
                <button onClick={() => show(n.name)}>Hồ sơ</button>
                <button disabled={busy} onClick={() => go('unfriend', n.name)}>Hủy kết bạn</button>
                <button disabled={busy} onClick={() => go('report', n.name, 'Đã gửi báo cáo')}>Báo cáo tên</button>
                <button className="danger" disabled={busy} onClick={() => go('block', n.name, `Đã chặn ${n.name}`)}>Chặn</button>
              </div>
            )}
          </li>
        ))}
        {data.sent.map((n) => <li key={n.name} className="row">{who(n)}<small>Chờ trả lời</small><button disabled={busy} onClick={() => go('unfriend', n.name)}>Rút lại</button></li>)}
      </ul>
      {data.blocked.length > 0 && <>
        <h3>Đã chặn</h3>
        <ul className="list">{data.blocked.map((n) => <li key={n.name} className="row">{who(n)}<button disabled={busy} onClick={() => go('unblock', n.name)}>Bỏ chặn</button></li>)}</ul>
      </>}
    </>
  );
}
