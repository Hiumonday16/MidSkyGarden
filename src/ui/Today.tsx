// Bảng Hôm nay: điểm danh, nhiệm vụ, sự kiện và mục tiêu gần nhất.
import { useState } from 'react';
import { ACHIEVEMENTS, CHECKIN, DAY_OFFSET_HOURS, EVENTS, RARITIES, TIERS, potDef, type Prize } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { ONLINE, useGame } from '../store';
import { act, social, duration, fmt, itemName, prizeText, useBusy, useNow } from './bits';
import { toast } from './toast';

export const EVENT_INFO: Record<G.EventKind, { icon: string; name: string; gift: string }> = {
  meteor: { icon: '🌠', name: 'Mưa sao băng', gift: 'Bụi Mây' },
  rainbow: { icon: '🌈', name: 'Cầu vồng ghé vườn', gift: 'Gold' },
  butterfly: { icon: '🦋', name: 'Bướm vàng', gift: 'một nông sản Vàng' },
};
const label = (p: Prize) => [p.gold > 0 && '🪙', p.dust > 0 && `✨${p.dust}`, p.gems && `💎${p.gems}`, p.pot !== undefined && '🪴'].filter(Boolean).join(' ');
export const thank = (r: G.Won) => {
  sfx('coin');
  toast([prizeText(r) && `+${prizeText(r)}`, r.pot && `chậu ${potDef(r.pot.def).name}`].filter(Boolean).join(' và '), 'good');
};

export async function takeGift() {
  const r = await act({ type: 'gift' });
  if (!r) return;
  sfx('level');
  toast(`${EVENT_INFO[r.kind].icon} Bạn nhận được ${r.item ? itemName(r.item) : prizeText(r)}`, 'good');
}

/** Số việc trong ngày đang chờ nhận thưởng. */
export const todayCalls = (s: G.GameState, now: number) => (s.extra.checkin.day !== s.daily.day ? 1 : 0) + (G.canGift(s, now) ? 1 : 0)
  + G.questsOf(s.daily.day).filter((q) => G.questDone(s, q) >= q.goal && !s.daily.claimed.includes(q.id)).length;
export const achReady = (s: G.GameState) => ACHIEVEMENTS.filter((a) => G.achStep(s, a.id) < a.goals.length && G.metric(s, a.id) >= a.goals[G.achStep(s, a.id)]);

/** Ô nhập mã quà. Mã nằm ở server nên bản offline không có. */
function GiftCode() {
  const [code, setCode] = useState('');
  const [busy, run] = useBusy();
  return (
    <>
      <h3>Mã quà tặng</h3>
      <form className="row" onSubmit={(e) => { e.preventDefault(); void run(async () => {
        const r = await social({ type: 'redeem', code });
        if (!r) return;
        setCode('');
        sfx('level');
        toast(`Bạn nhận được ${prizeText(r)}${r.pots.length ? ` và ${r.pots.length} chậu` : ''}`, 'good');
      }); }}>
        <input className="grow" aria-label="Mã quà tặng" placeholder="Nhập mã" maxLength={32} autoCapitalize="characters" autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="primary" disabled={busy || !code.trim()}>Nhận quà</button>
      </form>
    </>
  );
}

export function TodaySheet({ openProfile }: { openProfile: () => void }) {
  const s = useGame();
  const now = useNow(1000);
  const [busy, run] = useBusy();
  const { n, day } = s.extra.checkin, done = day === s.daily.day;
  const place = done ? (n - 1) % CHECKIN.length : n % CHECKIN.length; // ô của hôm nay trong vòng 7 ngày
  const midnight = (G.dayOf(now) + 1) * 86_400_000 - DAY_OFFSET_HOURS * 3_600_000;
  const e = G.eventAt(now), info = EVENT_INFO[e.kind], left = EVENTS.perDay - s.extra.today.gifts;
  const t = TIERS[s.tiers];
  const near = ACHIEVEMENTS.map((a) => ({ a, goal: a.goals[G.achStep(s, a.id)], have: G.metric(s, a.id) }))
    .filter((x) => x.goal !== undefined && x.have < x.goal).sort((x, y) => y.have / y.goal - x.have / x.goal)[0];

  return (
    <>
      <div className="week" role="list" aria-label="Bảy ngày điểm danh">
        {CHECKIN.map((p, i) => (
          <div key={i} role="listitem" className={i < place || (done && i === place) ? 'got' : i === place ? 'now' : ''}>
            <small>Ngày {i + 1}</small><b>{label(p)}</b>
            <small>{p.pot !== undefined ? RARITIES[p.pot].name : p.gold ? fmt(p.gold * s.tiers) : 'Bụi Mây'}</small>
          </div>
        ))}
      </div>
      <button className="primary" disabled={busy || done} onClick={() => run(async () => { const r = await act({ type: 'checkin' }); if (r) thank(r); })}>
        {done ? `Đã điểm danh, tổng ${n} ngày` : 'Điểm danh hôm nay'}
      </button>
      <small>Nghỉ vài hôm vẫn điểm danh tiếp từ chỗ cũ.</small>

      <h3>Nhiệm vụ hôm nay</h3>
      <ul className="list">
        {G.questsOf(s.daily.day).map((q) => {
          const got = Math.min(q.goal, G.questDone(s, q)), claimed = s.daily.claimed.includes(q.id);
          const prize = [prizeText({ ...q, gold: q.gold * s.tiers }), q.pot !== undefined && `🪴 một chậu ${RARITIES[q.pot].name}`].filter(Boolean).join(' · ');
          return (
            <li key={q.id} className="row">
              <span className="grow"><b>{q.name}</b><small>{prize}</small><span className="meter"><i style={{ width: `${(got / q.goal) * 100}%` }} /></span></span>
              <button className={got >= q.goal && !claimed ? 'primary' : ''} disabled={busy || claimed || got < q.goal} onClick={() => run(async () => {
                const r = await act({ type: 'claim', quest: q.id });
                if (r) thank(r);
              })}>{claimed ? 'Đã nhận' : got >= q.goal ? 'Nhận' : `${got}/${q.goal}`}</button>
            </li>
          );
        })}
      </ul>
      <small>Điểm danh, nhiệm vụ, quầy chậu và đơn đặc biệt đổi mới sau {duration(midnight - now)}.</small>

      <h3>Sự kiện</h3>
      <div className="panel row">
        <span className="big" aria-hidden>{info.icon}</span>
        <span className="grow"><b>{info.name}</b>
          <small>{left <= 0 ? 'Hôm nay bạn đã nhận đủ quà sự kiện.' : now < e.from ? `Bắt đầu sau ${duration(e.from - now)}, quà là ${info.gift}` : s.extra.gift === e.id ? 'Bạn đã nhận quà lần này' : `Còn ${duration(e.to - now)}, quà là ${info.gift}`}</small>
        </span>
        {G.canGift(s, now) && <button className="primary" disabled={busy} onClick={() => run(takeGift)}>Nhận quà</button>}
      </div>

      <h3>Mục tiêu gần nhất</h3>
      <ul className="list">
        {t && <li><b>Mở tầng {s.tiers + 1}</b>
          <small>Cấp {Math.min(s.level, t.level)}/{t.level} · 🪙 {fmt(Math.min(s.gold, t.gold))}/{fmt(t.gold)}</small>
          <span className="meter"><i style={{ width: `${Math.min(s.level / t.level, s.gold / t.gold, 1) * 100}%` }} /></span></li>}
        {near && <li className="row"><span className="grow"><b>{near.a.icon} {near.a.name}</b><small>{fmt(near.have)}/{fmt(near.goal)} {near.a.unit}</small>
          <span className="meter"><i style={{ width: `${(near.have / near.goal) * 100}%` }} /></span></span><button onClick={openProfile}>Thành tích</button></li>}
      </ul>
      {ONLINE && <GiftCode />}
    </>
  );
}
