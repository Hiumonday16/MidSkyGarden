// Ngồi cùng vườn: đặt máy xuống 25 phút. Server đo giờ, cây không chín nhanh hơn.
import { useEffect, useState } from 'react';
import { SIT, cropDef, groundDef } from '../core/config';
import * as G from '../core/game';
import { ambience, sfx, type Air } from '../sound';
import { prefs, setPrefs } from '../prefs';
import { useGame } from '../store';
import { Art, act, prizeText, useBusy, useNow } from './bits';
import { Foot } from './frame';
import { TALES } from './stories';

const AIRS: [Air, string][] = [['leaves', 'Tiếng lá'], ['rain', 'Tiếng mưa'], ['off', 'Yên lặng']];
function AirPick() {
  const [air, set] = useState(prefs.air);
  return <div className="seg">{AIRS.map(([k, name]) => <button key={k} aria-pressed={air === k} onClick={() => { setPrefs({ air: k }); set(k); ambience(k); }}>{name}</button>)}</div>;
}
/** Số chuyện đã nghe, không tính lượt lặp lại. */
const heard = (n: number) => Math.min(n, TALES.length);

export function SitSheet({ close }: { close: () => void }) {
  const s = useGame();
  const [busy, run] = useBusy();
  const [open, setOpen] = useState<number | null>(null);
  const { n } = s.extra.sit, left = SIT.perDay - s.extra.today.sits, next = SIT.marks.find((m) => m.n > n);
  useEffect(() => () => ambience('off'), []);
  return (
    <>
      <p>Đặt máy xuống, học hay nghỉ {SIT.minutes} phút cùng khu vườn.</p>
      <div className="panel">
        <b>{left > 0 ? `Mỗi lần: ${prizeText({ gold: SIT.gold * s.tiers, dust: SIT.dust })}` : 'Hôm nay đã nhận đủ quà, vẫn ngồi nghe chuyện được'}</b>
        {left > 0 && <small>Còn {left} lần có quà hôm nay</small>}
      </div>
      <AirPick />
      {next && <div className="panel row"><Art name={`ground-${next.item}`} size={56} /><div className="grow"><b>{groundDef(next.item).name}</b><small>Ngồi đủ {next.n} lần thì được tặng</small><div className="meter"><i style={{ width: `${(n / next.n) * 100}%` }} /></div></div><b>{n}/{next.n}</b></div>}
      {n > 0 && <><h3>Chuyện đã nghe {heard(n)}/{TALES.length}</h3>
        <ul className="list">{TALES.slice(0, heard(n)).map(([title, text], i) => <li key={title}><button className="link" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>{title}</button>{open === i && <p className="tale">{text}</p>}</li>)}</ul></>}
      <Foot><button className="primary" disabled={busy} onClick={() => run(async () => { if (await act({ type: 'sit' })) { sfx('plant'); close(); } })}>Ngồi xuống {SIT.minutes} phút</button></Foot>
    </>
  );
}

const clock = (ms: number) => { const sec = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
/** Màn hình lúc đang ngồi và lúc đứng dậy. Mở lại game giữa chừng vẫn đếm tiếp. */
export function Resting() {
  const s = useGame(), now = useNow(500);
  const [busy, run] = useBusy();
  const [sure, setSure] = useState(false);
  const [end, setEnd] = useState<(G.Rested & { n: number }) | null>(null);
  const { from, n } = s.extra.sit, left = from + G.SIT_MS - now, over = from > 0 && left <= 0;
  useEffect(() => { if (!from) return; ambience(prefs.air); return () => ambience('off'); }, [from]);
  useEffect(() => { if (over) sfx('level'); }, [over]);
  if (!from && !end) return null;
  const plant = s.slots.find((x) => x.plant)?.plant?.crop ?? 'sunflower';
  const rise = () => run(async () => { const r = await act({ type: 'rise' }); setSure(false); if (r?.done) { sfx('win'); setEnd({ ...r, n: n + 1 }); } });
  if (!from && end) {
    const [title, text] = TALES[(end.n - 1) % TALES.length];
    return (
      <div className="rest" role="dialog" aria-modal="true" aria-label="Cây kể chuyện">
        <Art name={`icon-${plant}`} size={110} />
        <small>{cropDef(plant).name} kể</small><h2>{title}</h2><p className="tale">{text}</p>
        {end.gold > 0 && <b>+{prizeText(end)}</b>}
        {end.item && <div className="row"><Art name={`ground-${end.item}`} size={64} /><b>Bạn được tặng {groundDef(end.item).name}</b></div>}
        <button className="primary" autoFocus onClick={() => setEnd(null)}>Về vườn</button>
      </div>
    );
  }
  return (
    <div className="rest" role="dialog" aria-modal="true" aria-label="Ngồi cùng vườn">
      <div className="ring" style={{ '--p': Math.min(1, Math.max(0, 1 - left / G.SIT_MS)) } as React.CSSProperties}><Art name={`icon-${plant}`} size={104} /></div>
      {over ? <><h2>Đủ giờ rồi</h2><p>Có cây muốn kể bạn nghe một chuyện.</p><button className="primary" autoFocus disabled={busy} onClick={rise}>Nghe chuyện</button></> : <>
        <b className="count" role="timer">{clock(left / s.clock.speed)}</b>
        <p>Bạn cứ làm việc của mình, vườn vẫn lớn.</p>
        <AirPick />
        {sure ? <div className="row"><button onClick={() => setSure(false)}>Ngồi tiếp</button><button disabled={busy} onClick={rise}>Đứng dậy, chưa có quà</button></div> : <button onClick={() => setSure(true)}>Đứng dậy</button>}
      </>}
    </div>
  );
}
