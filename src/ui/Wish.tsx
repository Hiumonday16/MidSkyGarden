// Vòng quay Gold và Kim Cương: quay vòng, sao băng đổi màu theo độ hiếm cao nhất, rồi mở từng chậu.
import { useEffect, useRef, useState } from 'react';
import { RARITIES, WHEELS, WISH_COLORS, potDef, type WheelId } from '../core/config';
import type { Pot } from '../core/game';
import * as G from '../core/game';
import { sfx } from '../sound';
import { bus, store, useGame } from '../store';
import { PotImg, RarityTag, act, fmt, useBusy } from './bits';
import { toast } from './toast';

const INFO = {
  gold: { name: 'Vòng Gold', coin: '🪙', slices: [['clay', 0], ['mint', 1], ['pine', 0], ['bronze', 2], ['pebble', 0], ['bamboo', 1], ['slate', 0], ['crescent', 3], ['gear', 1], ['angel', 4]] },
  gem: { name: 'Vòng Kim Cương', coin: '💎', slices: [['gear', 1], ['amethyst', 2], ['aquarium', 1], ['lava', 3], ['frost', 1], ['dragon', 2], ['mint', 1], ['neon', 4], ['bamboo', 1], ['candy', 3]] },
} as const satisfies Record<WheelId, { name: string; coin: string; slices: readonly (readonly [string, number])[] }>;
const SLICE = 36, SPIN_MS = 2200;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rarityOf = (p: Pot) => potDef(p.def).rarity;
const canPay = (s: G.GameState, w: WheelId, n: number) => (w === 'gem' ? s.gems : s.gold) >= (n === 10 ? WHEELS[w].ten : WHEELS[w].cost);
export const percent = (odd: number) => `${(odd / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;

export interface WishShow { wheel: WheelId; n: number; pots: Pot[]; isNew: boolean[] }

export function WishSheet() {
  const s = useGame();
  const [wheel, setWheel] = useState<WheelId>('gem');
  const [turn, setTurn] = useState(0);
  const [busy, run] = useBusy();
  const w = WHEELS[wheel], { coin, slices } = INFO[wheel], left = w.pity.after - s.extra.wish[wheel];
  const ref = useRef(turn);

  const spin = (n: number) => run(async () => {
    const r = await act({ type: 'wish', wheel, n });
    if (!r) return;
    const best = Math.max(...r.pots.map(rarityOf)), at = slices.findIndex(([, k]) => k === best);
    if (!calm()) { // dừng ở ô cùng màu với chậu hiếm nhất
      const goal = 360 - (at + 0.5) * SLICE;
      ref.current += 5 * 360 + ((goal - ref.current) % 360 + 360) % 360;
      setTurn(ref.current);
      sfx('spin');
      await wait(SPIN_MS + 250);
    }
    bus.emit('wish', { wheel, n, pots: r.pots, isNew: r.isNew });
  });
  useEffect(() => bus.on('again', (n) => void spin(n)));

  return (
    <div className="wishing">
      <div className="seg">{(['gem', 'gold'] as const).map((id) => <button key={id} aria-pressed={id === wheel} disabled={busy} onClick={() => setWheel(id)}>{INFO[id].coin} {INFO[id].name}</button>)}</div>
      <div className={`wheel ${wheel}`}>
        <div className="disc" style={{ transform: `rotate(${turn}deg)`, transitionDuration: `${SPIN_MS}ms` }}>
          {slices.map(([def, k], i) => (
            <span key={def} style={{ transform: `rotate(${(i + 0.5) * SLICE}deg)`, '--slice': WISH_COLORS[k] === 'rainbow' ? undefined : WISH_COLORS[k] } as React.CSSProperties} className={k === 4 ? 'myth' : ''}><PotImg def={def} size={46} /></span>
          ))}
        </div>
        <b className="hub" aria-hidden>{coin}</b>
        <i className="pin" aria-hidden />
      </div>
      <div className="pulls">
        {[1, 10].map((n) => <button key={n} className={n === 10 ? 'primary charge' : ''} disabled={busy || !canPay(s, wheel, n)} onClick={() => spin(n)}><b>Quay {n}</b><span>{coin} {fmt(n === 10 ? w.ten : w.cost)}</span></button>)}
      </div>
      <p className="center-text">Quay 10 chỉ tính tiền 9 lượt và chắc chắn có ít nhất một chậu <b style={{ color: RARITIES[w.sure].color }}>{RARITIES[w.sure].name}</b> trở lên.
        {' '}Còn tối đa <b>{left}</b> lượt nữa là chắc chắn có chậu <b style={{ color: RARITIES[w.pity.rarity].color }}>{RARITIES[w.pity.rarity].name}</b> trở lên.</p>
      <h3>Tỷ lệ mỗi lượt</h3>
      <ul className="chances">{w.odds.map((odd, i) => odd > 0 && <li key={i}><i className={`dot r${i}`} />{RARITIES[i].name}<b>{percent(odd)}</b></li>)}</ul>
      <small>Các mẫu cùng độ hiếm có cơ hội ngang nhau. Các ô trên vòng chỉ để minh họa, tỷ lệ thật là bảng này. {wheel === 'gem' ? 'Kim Cương nhận từ điểm danh, nhiệm vụ, đơn đặc biệt, thành tích và mở tầng mới.' : ''}</small>
    </div>
  );
}

/** Màn ước nguyện phủ kín màn hình, mở sau khi vòng quay dừng. */
export function WishShowcase() {
  const [show, setShow] = useState<WishShow | null>(null);
  const [stage, setStage] = useState<'star' | 'open'>('star');
  const [open, setOpen] = useState(0);
  const [busy, run] = useBusy();
  const [sure, setSure] = useState(false);
  const s = useGame();
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => bus.on('wish', (r) => { setShow(r); setOpen(0); setSure(false); setStage(calm() ? 'open' : 'star'); }), []);

  const best = show ? Math.max(...show.pots.map(rarityOf)) : 0, total = show?.pots.length ?? 0;
  useEffect(() => { // sao rơi rồi mở ra
    if (!show || stage !== 'star') return;
    sfx('star');
    const glow = setTimeout(() => best && sfx(best >= 3 ? 'flash' : 'win'), 1150), t = setTimeout(() => setStage('open'), 2500);
    return () => { clearTimeout(glow); clearTimeout(t); };
  }, [show, stage, best]);
  useEffect(() => { // lật lần lượt từng chậu, chậu hiếm dừng lâu hơn
    if (!show || stage !== 'open' || open >= total) return;
    if (calm()) return setOpen(total);
    const r = rarityOf(show.pots[open]);
    const t = setTimeout(() => { setOpen(open + 1); sfx(r >= 3 ? 'flash' : r ? 'win' : 'tap'); }, total === 1 ? 60 : r >= 3 ? 620 : r === 2 ? 340 : 170);
    return () => clearTimeout(t);
  }, [show, stage, open, total]);
  const done = stage === 'open' && open >= total;
  useEffect(() => { if (show) main.current?.focus(); }, [show, done]);
  if (!show) return null;

  const { coin } = INFO[show.wheel];
  const mine = new Set(s.pots.filter((p) => G.isFree(s, p)).map((p) => p.id)), low = Math.min(...show.pots.map(rarityOf));
  const spare = show.pots.filter((p, i) => rarityOf(p) === low && low < 2 && !show.isNew[i] && mine.has(p.id));
  return (
    <div className={`wish b${best} ${stage}`} role="dialog" aria-modal="true" aria-label="Ước nguyện">
      <div className="night" aria-hidden />
      {stage === 'star' ? (
        <div className="falling" aria-hidden>
          <i className="comet big" />
          {show.pots.length > 1 && show.pots.map((p, i) => <i key={p.id} className={`comet r${rarityOf(p)}`} style={{ '--i': i, left: `${(i * 37) % 90}%` } as React.CSSProperties} />)}
          <i className="flare" />
        </div>
      ) : (
        <div className={`prizes ${total === 1 ? 'one' : ''}`}>
          {show.pots.map((p, i) => {
            const r = rarityOf(p);
            return (
              <div key={p.id} className={`prize r${r} ${i < open ? 'up' : ''}`}>
                {i < open ? <>{show.isNew[i] && <i className="new">Mới</i>}<PotImg def={p.def} size={total === 1 ? 170 : 74} /><b>{potDef(p.def).name}</b><RarityTag def={p.def} /></> : <span className="starlet" />}
              </div>
            );
          })}
        </div>
      )}
      <div className="wish-foot">
        {!done ? <button ref={main} onClick={() => { setStage('open'); setOpen(total); }}>Bỏ qua</button> : <>
          {spare.length > 0 && <button className={sure ? 'danger' : ''} disabled={busy} onClick={() => !sure ? setSure(true) : run(async () => {
            const r = await act({ type: 'recycle', pots: spare.map((p) => p.id) });
            if (r) { sfx('coin'); toast(`+${r.dust} Bụi Mây`, 'good'); }
          })}>{sure ? 'Chắc chắn tái chế' : 'Tái chế'} {spare.length} chậu {RARITIES[low].name}, nhận ✨ {spare.length * RARITIES[low].recycle}</button>}
          <button disabled={busy || !canPay(s, show.wheel, show.n)} onClick={() => { setShow(null); bus.emit('again', show.n); }}>Quay tiếp {coin} {fmt(show.n === 10 ? WHEELS[show.wheel].ten : WHEELS[show.wheel].cost)}</button>
          <button ref={main} className="primary" onClick={() => setShow(null)}>Xong</button>
        </>}
      </div>
    </div>
  );
}
export const wishReady = () => canPay(store.state, 'gem', 1);
