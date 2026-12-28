// Hành trình: từng chặng một, mỗi chặng ba việc.
import { JOURNEY, RARITIES, type Metric } from '../core/config';
import * as G from '../core/game';
import { useGame } from '../store';
import { act, fmt, prizeText, useBusy } from './bits';
import { levelUp } from './App';
import { Foot } from './frame';
import { thank } from './Today';

export const TASKS: Partial<Record<Metric, (n: string) => string>> = {
  harvests: (n) => `Thu hoạch ${n} cây`, delivered: (n) => `Giao ${n} đơn hàng`, enhances: (n) => `Đập chậu ${n} lần`, served: (n) => `Đón ${n} khách ở Tiệm Mây`,
  fusions: (n) => `Ghép chậu ${n} lần`, tiers: (n) => `Mở ${n} tầng mây`, wishes: (n) => `Ước nguyện ${n} lần`, plays: (n) => `Hứng sao ${n} lượt có thưởng`,
  level: (n) => `Lên cấp ${n}`, helped: (n) => `Người làm vườn giúp ${n} việc`, album: (n) => `Sưu tầm ${n} mẫu chậu`, stars: (n) => `Đạt ${n} sao thành thạo`,
  best: (n) => `Có một chậu +${n}`, mutants: (n) => `Gặp ${n} lần đột biến`,
};

export function JourneySheet() {
  const s = useGame();
  const [busy, run] = useBusy();
  const at = s.extra.journey, c = JOURNEY[at];
  return (
    <>
      {c ? (
        <div className="panel">
          <small>Chặng {at + 1}/{JOURNEY.length}</small>
          <h3>{c.name}</h3>
          <p>{c.story}</p>
          <ul className="list">
            {c.tasks.map(([id, goal]) => {
              const have = Math.min(goal, G.metric(s, id));
              return <li key={id}><div className="row"><span className="grow">{have >= goal ? '✅ ' : ''}{TASKS[id]!(fmt(goal))}</span><b>{fmt(have)}/{fmt(goal)}</b></div><span className="meter"><i style={{ width: `${(have / goal) * 100}%` }} /></span></li>;
            })}
          </ul>
          <p>Quà: {[prizeText({ ...c.prize, gold: c.prize.gold * s.tiers, xp: Math.floor((G.xpNeed(s) * c.xpPct) / 100) }), c.prize.pot !== undefined && `🪴 một chậu ${RARITIES[c.prize.pot].name}`].filter(Boolean).join(' · ')}</p>
          <Foot><button className="primary" disabled={busy || !G.chapterReady(s)} onClick={() => run(async () => { const r = await act({ type: 'chapter' }); if (r) { thank(r); levelUp(r.levelUps); } })}>Nhận quà và đi tiếp</button></Foot>
        </div>
      ) : <p>Bạn đã đi hết {JOURNEY.length} chặng. Các chặng mới sẽ có ở bản sau.</p>}
      <ol className="trail">
        {JOURNEY.map((x, i) => <li key={x.name} className={i < at ? 'got' : i === at ? 'now' : ''}><i aria-hidden>{i < at ? '★' : i + 1}</i>{i <= at + 1 ? x.name : 'Chưa mở'}</li>)}
      </ol>
    </>
  );
}
