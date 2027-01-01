// Khách quen: giao đơn thì được tim, đủ tim thì họ viết thư.
import { useState } from 'react';
import { FOLK, GUESTS } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { useGame } from '../store';
import { Art, act, prizeText, useBusy } from './bits';
import { LETTERS } from './stories';
import { thank } from './Today';

const WHO = Object.keys(FOLK.who);
const nameOf = (who: string) => GUESTS[FOLK.who[who]];
const Face = ({ who, size }: { who: string; size: number }) => <Art name={`guest-${FOLK.who[who]}`} size={size} />;
/** Tổng số thư chưa mở. */
export const letters = (s: G.GameState) => WHO.reduce((a, w) => a + Math.max(0, G.lettersOf(s, w)), 0);
const have = (s: G.GameState, who: string) => s.extra.folk[who] ?? { n: 0, read: 0 };
/** Số tim của lá thư kế tiếp, hoặc null khi đã đủ năm lá. */
const nextAt = (s: G.GameState, who: string) => FOLK.at.find((n) => n > have(s, who).n) ?? null;

/** Số tim của khách quen, hiện ngay trên đơn của họ. */
export function Hearts({ order }: { order: number }) {
  const s = useGame(), who = G.folkOf(order);
  if (!who) return null;
  const next = nextAt(s, who);
  return <small>💗 {next ? `${have(s, who).n}/${next}` : have(s, who).n}</small>;
}

export function FolkRow({ open }: { open: (who: string) => void }) {
  const s = useGame();
  return (
    <>
      <h3>Khách quen</h3>
      <div className="folk">{WHO.map((w) => {
        const wait = G.lettersOf(s, w), next = nextAt(s, w);
        return <button key={w} onClick={() => open(w)}><Face who={w} size={52} /><b>{nameOf(w)}</b><small>{wait > 0 ? '💌 Có thư mới' : next ? `💗 ${have(s, w).n}/${next}` : '💗 Bạn thân'}</small></button>;
      })}</div>
    </>
  );
}

export function FolkSheet({ who, go }: { who: string; go: (who: string) => void }) {
  const s = useGame();
  const [busy, run] = useBusy();
  const { read } = have(s, who), wait = G.lettersOf(s, who), next = nextAt(s, who), l = LETTERS[who];
  const [at, setAt] = useState(Math.max(0, read - 1));
  const gift = FOLK.prizes[read];
  return (
    <>
      <div className="seg">{WHO.map((w) => <button key={w} aria-pressed={w === who} onClick={() => go(w)}>{nameOf(w)}{G.lettersOf(s, w) > 0 && ' •'}</button>)}</div>
      <div className="row"><Face who={who} size={84} /><div className="grow"><h3>{l.title}</h3>
        <small>{wait > 0 ? 'Bạn có thư mới' : next ? `💗 ${have(s, who).n}/${next}, giao thêm đơn của ${nameOf(who)} để có thư` : 'Bạn đã đọc hết thư'}</small></div></div>
      {wait > 0 && <button className="primary" disabled={busy} onClick={() => run(async () => { const r = await act({ type: 'letter', who }); if (r) { sfx('level'); thank(r); setAt(read); } })}>💌 Mở thư · {prizeText({ ...gift, gold: gift.gold * s.tiers })}</button>}
      {read > 0 ? <>
        <article className="letter" key={at}><small>Thư {at + 1}/{l.text.length}</small><p>{l.text[at]}</p><b>{nameOf(who)}</b></article>
        <div className="levels">{l.text.map((_, i) => <button key={i} aria-label={`Thư ${i + 1}`} aria-pressed={i === at} disabled={i >= read} onClick={() => setAt(i)}>{i < read ? i + 1 : '🔒'}</button>)}</div>
      </> : wait < 1 && <p>Giao đơn cho {nameOf(who)} {FOLK.at[0]} lần để nhận lá thư đầu tiên.</p>}
    </>
  );
}
