// Màn đập chậu phủ kín màn hình: chậu lên bục, bốc lửa trắng dần, rồi mới lộ kết quả.
// Kết quả do luật quyết định ngay lúc bấm; màn này chỉ để xem, chạm là bỏ qua được.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { PLUS_BONUS, potDef } from '../core/config';
import * as G from '../core/game';
import { PotImg, RarityTag, fmt, pct } from './bits';

/** Lên bục, bốc cháy, kết quả (mili giây). Cấp cao thì cháy lâu hơn một chút. */
export const riseMs = 750, burnMs = (plus: number) => (plus >= 10 ? 2300 : plus >= 5 ? 1900 : 1500);
export type Phase = 'rise' | 'burn' | 'end';
export interface Show { pot: G.Pot; fodder: G.Pot[]; safe: boolean; gold: number; dust: number; phase: Phase; result: G.Struck | null; /** Cấp đang hiện trên huy hiệu. */ plus: number }

const many = (n: number, f: (i: number) => React.CSSProperties) => Array.from({ length: n }, (_, i) => <i key={i} style={f(i)} />);
const css = (x: Record<string, string | number>) => x as React.CSSProperties;

export function ForgeShow({ show, again, onAgain, onSkip, onClose }: { show: Show; /** Lý do chưa đập tiếp được, hoặc chữ trên nút. */ again: { label: string; ok: boolean }; onAgain: () => void; onSkip: () => void; onClose: () => void }) {
  const { pot, fodder, phase, result: r, plus } = show, name = potDef(pot.def).name;
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => { main.current?.focus(); }, [phase]);
  const end = phase === 'end' && r, mood = end ? (r.success ? 'won' : r.saved ? 'saved' : 'lost') : phase;
  const title = !end ? '' : r.success ? 'Nâng cấp thành công' : r.saved ? 'Đã bảo vệ chậu' : 'Nâng cấp thất bại';
  const spent = [show.gold > 0 && `🪙 ${fmt(show.gold)}`, show.dust > 0 && `✨ ${show.dust}`, fodder.length > 0 && `${fodder.length} phôi`].filter(Boolean).join(' · ');
  return createPortal(
    <div className={`show ${mood}`} role="dialog" aria-modal="true" aria-label={title || `Đang đập ${name}`} onClick={end ? undefined : onSkip}>
      {end && <div className="show-back" aria-hidden />}
      <div className="show-mid">
        <h2 role="status">{title}</h2>
        <div className="show-stage">
          {end && r.success && <span className="show-rays" aria-hidden />}
          <span className="podium" aria-hidden />
          <span className="show-glow" aria-hidden />
          <div className="show-pot"><PotImg def={pot.def} plus={end ? plus : pot.plus} size={220} /><span className="white" aria-hidden><PotImg def={pot.def} plus={pot.plus} size={220} /></span></div>
          {phase === 'rise' && fodder.map((f, i) => <span key={f.id} className="feed" style={css({ '--x': `${(i - (fodder.length - 1) / 2) * 130}px`, '--d': `${i * 90}ms` })} aria-hidden><PotImg def={f.def} plus={f.plus} size={64} /></span>)}
          {phase === 'burn' && <span className="flames" aria-hidden>{many(20, (i) => css({ '--x': `${((i * 53) % 150) - 75}px`, '--d': `${-((i * 137) % 900)}ms`, '--s': 0.7 + ((i * 7) % 5) / 7 }))}</span>}
          {end && (r.success || r.saved) && [-1, 1].map((side) => <span key={side} className="works" style={css({ '--side': side })} aria-hidden>{many(16, (i) => css({ '--a': `${i * 22.5}deg`, '--r': `${64 + (i % 3) * 26}px`, '--d': `${(i % 2) * 380}ms` }))}</span>)}
          {end && !r.success && !r.saved && <span className="smoke" aria-hidden>{many(9, (i) => css({ '--x': `${((i * 41) % 150) - 75}px`, '--d': `${i * 170}ms` }))}</span>}
        </div>
        <div className="show-level" aria-live="polite"><b key={plus}>+{plus}</b>{end && r.success && <small>từ +{r.from}</small>}{end && !r.success && <small>{r.saved ? 'giữ nguyên cấp' : r.from ? `từ +${r.from}` : 'không đổi'}</small>}</div>
        <div><b>{name}</b> <RarityTag def={pot.def} /></div>
        <p>{!end ? 'Chạm để xem ngay' : <>{r.success && `Thu thêm ${pct(G.potBonus(pot))} → ${pct(G.potBonus(pot) + PLUS_BONUS)}`}{r.success && spent && <br />}{spent && `Đã dùng ${spent}`}</>}</p>
      </div>
      <div className="show-foot">
        {end ? <><button ref={main} disabled={!again.ok} onClick={onAgain}>{again.label}</button><button className="primary" onClick={onClose}>Xong</button></> : <button ref={main} onClick={(e) => { e.stopPropagation(); onSkip(); }}>Bỏ qua</button>}
      </div>
    </div>, document.getElementById('ui')!);
}
