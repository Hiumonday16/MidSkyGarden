import { useState } from 'react';
import { DAY_OFFSET_HOURS, QUESTS, RARITIES, VALUE_TIERS, cropDef, potDef } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { useGame } from '../store';
import { levelUp } from './App';
import { CropImg, act, duration, fmt, useBusy, useNow } from './bits';
import { toast } from './toast';

const GUESTS = [['🐰', 'Thỏ Mây'], ['🐻', 'Gấu Nâu'], ['🦊', 'Cáo Nhỏ'], ['🐱', 'Mèo Lười'], ['🐸', 'Ếch Xanh'], ['🐼', 'Gấu Trúc'], ['🦉', 'Cú Đêm'], ['🐿️', 'Sóc Nâu']];
const prize = (gold: number, dust: number, xp = 0) => [gold && `🪙 ${fmt(gold)}`, dust && `✨ ${dust}`, xp && `${fmt(xp)} XP`].filter(Boolean).join(' · ');

export function OrdersSheet() {
  const s = useGame();
  const now = useNow(500);
  const [busy, run] = useBusy();
  const [dropping, setDropping] = useState(0);
  const value = G.gardenValue(s), rank = G.valueTier(value);
  const cur = VALUE_TIERS[rank], next = VALUE_TIERS[rank + 1];
  const midnight = (G.dayOf(now) + 1) * 86_400_000 - DAY_OFFSET_HOURS * 3_600_000;

  return (
    <>
      <div className="panel">
        <div className="row"><b className="grow">{cur.name}</b><span>Giá trị vườn <b>{fmt(value)}</b></span></div>
        {next && <div className="meter"><i style={{ width: `${((value - cur.value) / (next.value - cur.value)) * 100}%` }} /></div>}
        <small>Khách trả cao hơn bán nhanh {cur.pct}%.{next ? ` Đạt ${fmt(next.value)} thì trả cao hơn ${next.pct}% và đặt đơn lớn hơn.` : ''}</small>
      </div>

      <ul className="list">
        {s.orders.map((o) => {
          const special = o.place === G.SPECIAL;
          const [face, name] = GUESTS[(o.id * 5) % GUESTS.length];
          if (now < o.at) return <li key={o.id} className="order wait"><span className="big" aria-hidden>☁️</span><span>Khách mới tới sau {duration(o.at - now)}</span></li>;
          const ready = G.canDeliver(s, o, now);
          return (
            <li key={o.id} className={`order ${special ? 'special' : ''}`}>
              <div className="row">
                <span className="big" aria-hidden>{face}</span>
                <span className="grow"><b>{name}</b>{special && <small>Đơn đặc biệt hôm nay</small>}</span>
                <span className="needs">
                  {o.items.map((i) => {
                    const have = Math.min(i.n, s.produce[i.crop] ?? 0);
                    return <span key={i.crop} className={have >= i.n ? 'ok' : ''} aria-label={`${cropDef(i.crop).name}: có ${have}, cần ${i.n}`}><CropImg crop={i.crop} size={34} />{have}/{i.n}</span>;
                  })}
                </span>
              </div>
              <div className="row">
                <b className="grow">{prize(o.gold, o.dust, o.xp)}</b>
                {!special && (dropping === o.id
                  ? <button className="danger" disabled={busy} onClick={() => run(async () => { await act({ type: 'discard', order: o.id }); setDropping(0); })}>Chắc chắn bỏ</button>
                  : <button disabled={busy} onClick={() => setDropping(o.id)}>Bỏ</button>)}
                <button className="primary" disabled={busy || !ready} onClick={() => run(async () => {
                  const r = await act({ type: 'deliver', order: o.id });
                  if (r) { sfx('coin'); toast(`${name} cảm ơn bạn! +${prize(r.gold, r.dust)}`, 'good'); levelUp(r.levelUps); }
                })}>Giao</button>
              </div>
            </li>
          );
        })}
      </ul>

      <h3>Nhiệm vụ hôm nay</h3>
      <ul className="list">
        {QUESTS.map((q) => {
          const done = Math.min(q.goal, s.daily[q.id]), claimed = s.daily.claimed.includes(q.id);
          return (
            <li key={q.id} className="row">
              <span className="grow"><b>{q.name}</b><small>{q.pot === undefined ? prize(q.gold * s.tiers, q.dust) : `🪴 Một chậu ${RARITIES[q.pot].name} ngẫu nhiên`}</small><span className="meter"><i style={{ width: `${(done / q.goal) * 100}%` }} /></span></span>
              <button className={done >= q.goal && !claimed ? 'primary' : ''} disabled={busy || claimed || done < q.goal} onClick={() => run(async () => {
                const r = await act({ type: 'claim', quest: q.id });
                if (r) { sfx('coin'); toast(r.pot ? `Nhận chậu ${potDef(r.pot.def).name}` : `+${prize(r.gold, r.dust)}`, 'good'); }
              })}>{claimed ? 'Đã nhận' : done >= q.goal ? 'Nhận' : `${done}/${q.goal}`}</button>
            </li>
          );
        })}
      </ul>
      <small>Nhiệm vụ và đơn đặc biệt mới có sau {duration((midnight - now))}.</small>
    </>
  );
}
