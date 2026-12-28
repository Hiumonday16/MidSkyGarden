// Bảng bên trái vườn: việc nên làm tiếp, hành trình và nhiệm vụ hôm nay.
import { useEffect, useState } from 'react';
import { JOURNEY, TIERS } from '../core/config';
import * as G from '../core/game';
import { ONLINE, store, useGame } from '../store';
import type { Sheet } from './App';
import { TASKS } from './Journey';
import { wishReady } from './Wish';
import { fmt } from './bits';

type Step = [text: string, open?: Sheet, button?: string];
/** Việc nên làm tiếp theo của người mới; hết phần này thì trả về null. */
function next(s: G.GameState): Step | null {
  const st = s.stats, pots: Sheet = { kind: 'pots' }, goods = s.extra.shop.goods.length;
  const growing = s.slots.some((x) => x.plant);
  if (!st.harvests && !growing) return ['Chạm vào một chậu để trồng cà rốt'];
  if (!st.harvests) return ['Bấm giọt nước trên cây để tưới cho mau chín, rồi chạm vào cây chín để thu hoạch'];
  if (!st.enhances) return ['Đập một chậu lên +1 để tăng cơ hội thu gấp đôi', pots, 'Mở Chậu'];
  if (!st.fusions) return ['Ghép hai chậu cùng mẫu lên bậc Hiếm', pots, 'Mở Chậu'];
  if (!st.sold && goods) return ['Khách mây đang tới mua. Tiền nằm ở Tiệm Mây, chờ một chút rồi thu', { kind: 'stall' }, 'Mở Tiệm Mây'];
  if (!st.sold) return ['Mở Kho, chạm vào cà rốt rồi bày lên quầy để khách tới mua', { kind: 'bag' }, 'Mở Kho'];
  if (!st.delivered) return ['Gom đủ nông sản rồi giao đơn hàng, khách trả cao hơn bán ở quầy', { kind: 'orders' }, 'Xem đơn hàng'];
  if (s.tiers < 2) return [`Lên cấp ${TIERS[1].level} và gom ${fmt(TIERS[1].gold)} Gold để mở tầng 2`, { kind: 'tier' }, 'Xem tầng 2'];
  if (!s.extra.wish.n && wishReady()) return ['Bạn có sẵn Kim Cương để ước nguyện lấy chậu hiếm', { kind: 'wish' }, 'Ước nguyện'];
  if (!s.extra.helpers.n && !s.extra.helpers.jobs.length) return ['Thỏ Mây muốn phụ vườn, giao cho bạn ấy một tầng', { kind: 'helper', tier: 0 }, 'Giao việc'];
  if (s.extra.shop.stands.every((x) => x === null) && G.fillable(s)) return ['Trưng một chậu dư ở Tiệm Mây, tiệm đẹp thì khách trả thêm', { kind: 'stall' }, 'Mở Tiệm Mây'];
  return null;
}
const TIPS = [
  'Nhấn giữ một chậu rồi kéo sang ô khác để đổi chỗ, cây đang trồng đi theo chậu',
  'Kéo chậu lên sát mép trên hoặc mép dưới thì vườn tự cuộn sang tầng khác',
  'Chậu hiếm làm phôi thì tỷ lệ đập thành công cao hơn hẳn',
  'Hai chậu cùng mẫu dễ ghép lên bậc hơn hai chậu khác mẫu',
  'Tưới cây ngay khi vừa trồng thì rút ngắn được nhiều thời gian nhất',
  'Đơn đặc biệt đổi mới mỗi ngày và trả cao hơn đơn thường',
];
const WIDE = 1530, // rộng hơn mức này thì bảng nằm gọn ngoài vườn, không che chậu
   KEY = 'vuon-lung-troi/quests';
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export function Quests({ now, open, quiet }: { now: number; open: (s: Sheet) => void; /** Chỗ này đang có tin khác thì không hiện gợi ý. */ quiet: boolean }) {
  const s = useGame();
  const [show, setShow] = useState(() => (innerWidth >= WIDE ? saved() !== 'closed' : false));
  useEffect(() => { // thu cửa sổ nhỏ lại thì bảng tự gập, để khỏi che vườn
    const fit = () => { if (innerWidth < WIDE) setShow(false); };
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);
  const toggle = (on: boolean) => { setShow(on); if (innerWidth >= WIDE) try { localStorage.setItem(KEY, on ? 'open' : 'closed'); } catch { /* không lưu được thì thôi */ } };
  const step = next(s), chapter = s.stats.harvests ? JOURNEY[s.extra.journey] : undefined, chapterDone = G.chapterReady(s);
  const daily = s.stats.harvests ? G.questsOf(s.daily.day).map((q) => ({ q, got: Math.min(q.goal, G.questDone(s, q)), claimed: s.daily.claimed.includes(q.id) })) : [];
  const calls = (chapterDone ? 1 : 0) + daily.filter((x) => x.got >= x.q.goal && !x.claimed).length;
  const tip = TIPS[Math.floor(now / store.state.clock.speed / 20_000) % TIPS.length];
  const go = (x: Sheet) => { if (innerWidth < WIDE) setShow(false); open(x); };

  if (!show) return (
    <>
      <button className="quest-tab" aria-label="Mở nhiệm vụ" onClick={() => toggle(true)}><span aria-hidden>📋</span>{calls > 0 && <i className="badge" aria-label={`${calls} phần thưởng chờ nhận`}>{calls}</i>}</button>
      {step && !quiet && <p className="hint">{step[0]}</p>}
    </>
  );
  return (
    <aside className="quests" aria-label="Nhiệm vụ và chỉ dẫn">
      <div className="quests-head"><h3>📋 Nhiệm vụ</h3><button className="icon" aria-label="Thu gọn nhiệm vụ" onClick={() => toggle(false)}>‹</button></div>
      <section className="next">
        <b>{step ? 'Nên làm tiếp' : 'Mẹo nhỏ'}</b>
        <p>{step ? step[0] : tip}</p>
        {step?.[1] && <button className="primary" onClick={() => go(step[1]!)}>{step[2]}</button>}
      </section>
      {chapter && <section>
        <small>Hành trình, chặng {s.extra.journey + 1}/{JOURNEY.length}</small>
        <b>{chapter.name}</b>
        <ul>{chapter.tasks.map(([id, goal]) => { const have = Math.min(goal, G.metric(s, id)); return <Line key={id} text={TASKS[id]!(fmt(goal))} have={have} goal={goal} />; })}</ul>
        <button className={chapterDone ? 'primary' : ''} onClick={() => go({ kind: 'journey' })}>{chapterDone ? 'Nhận quà' : 'Xem hành trình'}</button>
      </section>}
      {daily.length > 0 && <section>
        <b>Nhiệm vụ hôm nay</b>
        <ul>{daily.map(({ q, got, claimed }) => <Line key={q.id} text={q.name} have={got} goal={q.goal} done={claimed} />)}</ul>
        <button className={daily.some((x) => x.got >= x.q.goal && !x.claimed) ? 'primary' : ''} onClick={() => go({ kind: 'today' })}>{daily.some((x) => x.got >= x.q.goal && !x.claimed) ? 'Nhận thưởng' : 'Xem phần thưởng'}</button>
      </section>}
    </aside>
  );
}
function Line({ text, have, goal, done }: { text: string; have: number; goal: number; done?: boolean }) {
  return <li><div className="row"><span className="grow">{have >= goal ? '✅ ' : ''}{text}</span><b>{done ? 'Đã nhận' : `${fmt(have)}/${fmt(goal)}`}</b></div><span className="meter"><i style={{ width: `${(have / goal) * 100}%` }} /></span></li>;
}
/** Bản thử chạy nhanh hơn game thật, ghi rõ để khỏi nhầm số giờ. */
export const FastTag = () => { const { speed } = useGame().clock; return speed > 1 ? <span className="fast-tag">{ONLINE ? 'Máy thử' : 'Bản thử'} · giờ chạy nhanh ×{speed}</span> : null; };
