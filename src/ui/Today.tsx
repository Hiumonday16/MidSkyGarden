// Bảng Hôm nay: điểm danh, nhiệm vụ, sự kiện và mục tiêu gần nhất.
import { ACHIEVEMENTS, CHECKIN, COMEBACK, DAY_CHEST, DAY_OFFSET_HOURS, EVENTS, RARITIES, SEASONS, SEASON_PCT, TIERS, WEEK_CHEST, WEEK_TASKS, potDef } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { ONLINE, useGame } from '../store';
import { Art, act, bagText, duration, fmt, itemName, prizeText, short, useBusy, useNow } from './bits';
import { GreenPanel } from './Decor';
import { Foot } from './frame';
import { TASKS } from './Journey';
import { toast } from './toast';

export const EVENT_INFO: Record<G.EventKind, { icon: string; name: string; gift: string }> = {
  meteor: { icon: '🌠', name: 'Mưa sao băng', gift: 'Bụi Mây' },
  rainbow: { icon: '🌈', name: 'Cầu vồng ghé vườn', gift: 'Gold' },
  butterfly: { icon: '🦋', name: 'Bướm vàng', gift: 'một nông sản Vàng' },
};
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

export const WEATHER_INFO: Record<G.Sky, { icon: string; name: string; text: string }> = {
  sun: { icon: '☀️', name: 'Nắng ấm', text: 'Cây trồng lúc này chín nhanh thêm 10%' }, rain: { icon: '🌧️', name: 'Mưa rào', text: 'Mọi cây được tưới sẵn' }, after: { icon: '🌈', name: 'Sau mưa', text: 'Cơ hội đột biến gấp đôi' },
};
export async function openChest() { const r = await act({ type: 'chest' }); if (r) thank(r); }
/** Xong hết nhiệm vụ ngày và chưa mở rương. */
export const chestReady = (s: G.GameState) => !s.extra.today.chest && G.questsOf(s.daily.day).every((q) => G.questDone(s, q) >= q.goal);
export async function checkIn() { const r = await act({ type: 'checkin' }); if (r) thank(r); }
/** Số việc trong ngày đang chờ nhận thưởng. */
export const todayCalls = (s: G.GameState, now: number) => (s.extra.checkin.day !== s.daily.day ? 1 : 0) + (G.canGift(s, now) ? 1 : 0) + (chestReady(s) ? 1 : 0) + (G.weekReady(s) ? 1 : 0) + (s.extra.back ? 1 : 0)
  + G.questsOf(s.daily.day).filter((q) => G.questDone(s, q) >= q.goal && !s.daily.claimed.includes(q.id)).length;
export const achReady = (s: G.GameState) => ACHIEVEMENTS.filter((a) => G.achStep(s, a.id) < a.goals.length && G.metric(s, a.id) >= a.goals[G.achStep(s, a.id)]);

export function TodaySheet({ openProfile, openCode }: { openProfile: () => void; openCode: () => void }) {
  const s = useGame();
  const now = useNow(1000);
  const [busy, run] = useBusy();
  const { n, day } = s.extra.checkin, done = day === s.daily.day;
  const place = done ? (n - 1) % CHECKIN.length : n % CHECKIN.length; // ô của hôm nay trong vòng 7 ngày
  const midnight = (G.dayOf(now) + 1) * 86_400_000 - DAY_OFFSET_HOURS * 3_600_000;
  const e = G.eventAt(now), info = EVENT_INFO[e.kind], left = EVENTS.perDay - s.extra.today.gifts;
  const season = G.seasonOf(now), sky = G.weatherAt(now), ahead = G.nextWeather(now), monday = midnight + ((G.weekOf(G.dayOf(now)) + 1) * 7 - 3 - G.dayOf(now) - 1) * 86_400_000;
  const t = TIERS[s.tiers];
  const near = ACHIEVEMENTS.map((a) => ({ a, goal: a.goals[G.achStep(s, a.id)], have: G.metric(s, a.id) }))
    .filter((x) => x.goal !== undefined && x.have < x.goal).sort((x, y) => y.have / y.goal - x.have / x.goal)[0];

  return (
    <>
      {s.extra.back && <div className="panel row"><Art name="item-weekChest" size={56} /><span className="grow"><b>Mừng bạn quay lại!</b><small>{prizeText({ ...COMEBACK.prize, gold: COMEBACK.prize.gold * s.tiers })}</small></span>
        <button className="primary" disabled={busy} onClick={() => run(async () => { const r = await act({ type: 'comeback' }); if (r) thank(r); })}>Nhận</button></div>}
      <div className="week" role="list" aria-label="Bảy ngày điểm danh">
        {CHECKIN.map((p, i) => (
          <div key={i} role="listitem" className={i < place || (done && i === place) ? 'got' : i === place ? 'now' : ''}>
            <small>Ngày {i + 1}</small>
            {[p.gold && `🪙 ${short(p.gold * s.tiers)}`, p.dust && `✨ ${p.dust}`, p.gems && `💎 ${p.gems}`].filter(Boolean).map((x) => <b key={x as string}>{x}</b>)}
            {p.bag && <small>{bagText(p.bag)}</small>}{p.pot !== undefined && <small>Chậu {RARITIES[p.pot].name}</small>}
          </div>
        ))}
      </div>
      <small>Mỗi ngày cây đậu cạnh Tiệm Mây lớn một nấc. Nghỉ vài hôm thì cây chỉ ngủ, không héo.</small>
      {!done && <Foot><button className="primary" disabled={busy} onClick={() => run(checkIn)}>Điểm danh hôm nay</button></Foot>}

      <div className="cols"><section>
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
      <div className="panel row">
        <Art name="item-chest" size={52} />
        <span className="grow"><b>Rương ngày</b><small>Xong cả ba nhiệm vụ: {prizeText({ ...DAY_CHEST, gold: DAY_CHEST.gold * s.tiers })}</small></span>
        <button className={chestReady(s) ? 'primary' : ''} disabled={busy || !chestReady(s)} onClick={() => run(openChest)}>{s.extra.today.chest ? 'Đã mở' : 'Mở'}</button>
      </div>
      <small>Điểm danh, nhiệm vụ và quầy chậu đổi mới sau {duration(midnight - now)}.</small>

      <h3>Nhiệm vụ tuần</h3>
      <ul className="list">{WEEK_TASKS.map(([id, goal], i) => { const have = Math.min(goal, s.extra.week.done ? goal : G.weekDone(s, i)); return (
        <li key={id}><div className="row"><span className="grow">{have >= goal ? '✅ ' : ''}{TASKS[id]!(fmt(goal))}</span><b>{fmt(have)}/{fmt(goal)}</b></div><span className="meter"><i style={{ width: `${(have / goal) * 100}%` }} /></span></li>); })}</ul>
      <div className="panel row">
        <Art name="item-weekChest" size={52} />
        <span className="grow"><b>Rương tuần</b><small>{prizeText(WEEK_CHEST)}. Đếm lại từ thứ Hai.</small></span>
        <button className={G.weekReady(s) ? 'primary' : ''} disabled={busy || !G.weekReady(s)} onClick={() => run(async () => { const r = await act({ type: 'weekly' }); if (r) thank(r); })}>{s.extra.week.done ? 'Đã mở' : 'Mở'}</button>
      </div>
      </section><section>
      <h3>Trời hôm nay</h3>
      <div className="panel">
        <div className="row"><span className="big" aria-hidden>{SEASONS[season].icon}</span><span className="grow"><b>Mùa {SEASONS[season].name}</b><small>Cây đúng vụ bán đắt hơn {SEASON_PCT}%. Mùa mới sau {duration(monday - now)}.</small></span></div>
        <div className="row"><span className="big" aria-hidden>{WEATHER_INFO[(sky ?? ahead).kind].icon}</span><span className="grow"><b>{sky ? `Đang ${WEATHER_INFO[sky.kind].name.toLowerCase()}, còn ${duration(sky.to - now)}` : `${WEATHER_INFO[ahead.kind].name} sau ${duration(ahead.from - now)}`}</b><small>{WEATHER_INFO[(sky ?? ahead).kind].text}</small></span></div>
      </div>
      <GreenPanel />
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
      {ONLINE && <button onClick={openCode}>🎟️ Nhập mã quà tặng</button>}
      </section></div>
    </>
  );
}
