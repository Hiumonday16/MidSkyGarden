// Tết: phong bao mở dần theo ngày và cánh hoa bay. Ngày lấy từ TET trong config.
import { TET, groundDef } from '../core/config';
import * as G from '../core/game';
import { prefs } from '../prefs';
import { sfx } from '../sound';
import { useGame } from '../store';
import { Art, act, prizeText, useBusy } from './bits';
import { TET_LINES } from './stories';
import { thank } from './Today';
import { toast } from './toast';

export function TetPanel() {
  const s = useGame();
  const [busy, run] = useBusy();
  if (!G.isTet(s.daily.day)) return null;
  const n = G.tetOpened(s), ready = G.tetReady(s), all = n >= TET.prizes.length, wait = TET.from + n * TET.every - s.daily.day, last = TET_LINES[n - 1];
  return (
    <div className="panel tet">
      <div className="row"><b className="grow">Tết trên mây</b><small>{n}/{TET.prizes.length}</small></div>
      {last && <p><b>{last[0]}.</b> {last[1]}</p>}
      {ready ? <div className="row"><span className="grow">{prizeText({ ...TET.prizes[n], gold: TET.prizes[n].gold * s.tiers })}{n === TET.prizes.length - 1 && <> · <Art name={`ground-${TET.item}`} size={28} /> {groundDef(TET.item).name}</>}</span>
        <button className="primary" disabled={busy} onClick={() => run(async () => { const r = await act({ type: 'tet' }); if (r) { sfx('win'); thank(r); if (r.item) toast(`Bạn được tặng ${groundDef(r.item).name}`, 'good'); } })}>🧧 Mở phong bao</button></div>
        : <small>{all ? 'Bạn đã mở đủ phong bao. Chúc mừng năm mới!' : `Phong bao kế tiếp sau ${wait} ngày, lỡ thì mở bù được`}</small>}
    </div>
  );
}

const DRIFT = Array.from({ length: 12 }, (_, i) => ({ left: `${(i * 37 + 9) % 100}%`, animationDelay: `${-((i * 5.3) % 14)}s`, animationDuration: `${11 + ((i * 7) % 8)}s`, '--sway': `${((i * 29) % 90) - 30}px`, '--tint': i % 3 ? '#ffb3c6' : '#ffd95a' }) as React.CSSProperties);
/** Cánh đào và cánh mai bay, bỏ qua trên máy yếu. */
export const Petals = () => (prefs.lite ? null : <div className="petals" aria-hidden>{DRIFT.map((style, i) => <i key={i} style={style} />)}</div>);
