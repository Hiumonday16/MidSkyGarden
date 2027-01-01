import { useState } from 'react';
import { ORDERS, VALUE_TIERS, cropDef } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { useGame } from '../store';
import { levelUp } from './App';
import { Art, CropImg, act, duration, fmt, guestOf, prizeText as prize, useBusy, useNow } from './bits';
import { FolkRow, Hearts, letters } from './Folk';
import { toast } from './toast';

export function OrdersSheet({ open }: { open: (who: string) => void }) {
  const s = useGame();
  const now = useNow(500);
  const [busy, run] = useBusy();
  const [dropping, setDropping] = useState(0);
  const value = G.gardenValue(s), rank = G.valueTier(value);
  const cur = VALUE_TIERS[rank], next = VALUE_TIERS[rank + 1];

  return (
    <>
      <div className="panel">
        <div className="row"><b className="grow">{cur.name}</b><span>Giá trị vườn <b>{fmt(value)}</b></span></div>
        {next && <div className="meter"><i style={{ width: `${((value - cur.value) / (next.value - cur.value)) * 100}%` }} /></div>}
        <small>Khách trả cao hơn giá gốc {cur.pct}%.{next ? ` Vườn đạt ${fmt(next.value)}: ${next.pct}%.` : ''}</small>
      </div>
      {letters(s) > 0 && <FolkRow open={open} />}

      <ul className="list">
        {s.orders.map((o) => {
          const special = o.place === G.SPECIAL;
          const { art, name } = guestOf(o);
          if (now < o.at) return <li key={o.id} className="order wait"><span className="big" aria-hidden>☁️</span><span>Khách mới tới sau {duration(o.at - now)}</span></li>;
          const ready = G.canDeliver(s, o, now);
          return (
            <li key={o.id} className={`order ${special ? 'special' : ''}`}>
              <div className="row">
                <Art name={art} size={48} />
                <span className="grow"><b>{name}</b>{special && <small>Đơn đặc biệt</small>}<Hearts order={o.id} /></span>
                <span className="needs">
                  {o.items.map((i) => {
                    const have = Math.min(i.n, s.produce[i.crop] ?? 0);
                    return <span key={i.crop} className={have >= i.n ? 'ok' : ''} aria-label={`${cropDef(i.crop).name}: có ${have}, cần ${i.n}`}><CropImg crop={i.crop} size={34} />{have}/{i.n}</span>;
                  })}
                </span>
              </div>
              <div className="row">
                <b className="grow">{prize({ ...o, gems: special ? ORDERS.special.gems : 0 })}</b>
                {!special && (dropping === o.id
                  ? <button className="danger" disabled={busy} onClick={() => run(async () => { await act({ type: 'discard', order: o.id }); setDropping(0); })}>Chắc chắn bỏ</button>
                  : <button disabled={busy} onClick={() => setDropping(o.id)}>Bỏ</button>)}
                <button className="primary" data-guide="deliver" disabled={busy || !ready} onClick={() => run(async () => {
                  const r = await act({ type: 'deliver', order: o.id });
                  if (r) { sfx('coin'); toast(`${name} cảm ơn bạn! +${prize({ ...r, bag: { silt: r.silt } })}`, 'good'); levelUp(r.levelUps); }
                })}>Giao</button>
              </div>
            </li>
          );
        })}
      </ul>

      <small>{s.orders.some((o) => o.place === G.SPECIAL) ? '' : `Đơn đặc biệt sau ${duration(Math.max(0, G.specialDue(s) - now))} · `}{ORDERS.siltEvery} đơn tặng 1 Nước phù sa</small>
      {letters(s) < 1 && <FolkRow open={open} />}
    </>
  );
}
