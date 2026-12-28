// Ước nguyện: banner của tuần, rồi sao rơi, mây đỡ ngôi sao sáng nhất và người chơi hái nó xuống.
import { useEffect, useRef, useState } from 'react';
import { DAY_OFFSET_HOURS, FEATURED, POTS, RARITIES, WHEELS, WISH_COLORS, potDef, type Rarity, type WheelId } from '../core/config';
import type { Pot } from '../core/game';
import * as G from '../core/game';
import { sfx } from '../sound';
import { bus, store, useGame, type Events } from '../store';
import { Art, Perks, PotImg, Power, RarityTag, act, duration, fmt, useBusy, useNow } from './bits';
import { Foot } from './frame';
import { sceneUrl } from '../game/art';
import { toast } from './toast';

const INFO = {
  gem: { name: 'Lời ước trăng sao', coin: '💎', money: 'Kim Cương' },
  gold: { name: 'Lời ước nắng mai', coin: '🪙', money: 'Gold' },
} as const satisfies Record<WheelId, { name: string; coin: string; money: string }>;
const FALL_MS = 2300, CATCH_MS = 3200;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rarityOf = (p: Pot) => potDef(p.def).rarity;
const canPay = (s: G.GameState, w: WheelId, n: number) => (w === 'gem' ? s.gems : s.gold) >= (n === 10 ? WHEELS[w].ten : WHEELS[w].cost);
/** Có đủ vé thì dùng vé thay tiền. */
const ticketOf = (w: WheelId) => (w === 'gem' ? 'gemTicket' : 'goldTicket') as 'gemTicket' | 'goldTicket';
const useTicket = (s: G.GameState, w: WheelId, n: number) => s.extra.bag[ticketOf(w)] >= G.ticketsFor(w, n);
const Price = ({ s, wheel, n }: { s: G.GameState; wheel: WheelId; n: number }) => useTicket(s, wheel, n)
  ? <span className="price"><Art name={`item-${ticketOf(wheel)}`} size={26} /> {G.ticketsFor(wheel, n)} vé</span>
  : <span className="price">{INFO[wheel].coin} {fmt(n === 10 ? WHEELS[wheel].ten : WHEELS[wheel].cost)}</span>;
export const percent = (odd: number) => `${(odd / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
/** Tỷ lệ từng chậu, giữ đủ chữ số cho chậu rất hiếm. */
const tiny = (odd: number) => `${(odd / 100).toLocaleString('vi-VN', { maximumSignificantDigits: 3 })}%`;
export const wishReady = () => canPay(store.state, 'gem', 1) || store.state.extra.bag.gemTicket > 0 || store.state.extra.bag.goldTicket > 0;

const Star = ({ color, size }: { color: string; size?: number }) => (
  <svg viewBox="0 0 100 100" width={size} height={size} overflow="visible" aria-hidden>
    <path d="M50 5c4 0 6 3 8 8l8 18c1 3 3 4 6 4l19 2c9 1 11 8 5 14L82 64c-2 2-3 4-2 7l4 18c2 9-4 13-12 8L55 88c-3-2-7-2-10 0l-17 9c-8 5-14 1-12-8l4-18c1-3 0-5-2-7L4 51c-6-6-4-13 5-14l19-2c3 0 5-1 6-4l8-18c2-5 4-8 8-8Z"
      fill={color === 'rainbow' ? 'url(#seven)' : color} stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
    <path d="M42 30c-3 7-8 11-15 13" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".8" />
  </svg>
);

export function WishSheet() {
  const s = useGame();
  const now = useNow(1000);
  const [wheel, setWheel] = useState<WheelId>('gem');
  const w = WHEELS[wheel], { name, money } = INFO[wheel], left = w.pity.after - s.extra.wish[wheel];
  const day = G.dayOf(now), stars = G.featured(wheel, day), monday = (G.weekOf(day) + 1) * 7 - 3;
  const picked = wheel === 'gem' ? [G.aimOf(s), stars[1]] : stars;
  const each = (def: string) => { const r = potDef(def).rarity; return w.odds[r] * (FEATURED.share + (1 - FEATURED.share) / POTS.filter((p) => p.rarity === r).length); };
  const [top, second] = stars.map(potDef);
  const [info, setInfo] = useState(false), [aiming, setAiming] = useState(false), [busy, run] = useBusy();
  const gem = wheel === 'gem', aim = G.aimOf(s), tickets = s.extra.bag[ticketOf(wheel)], full = left <= 1;
  const hero = gem ? potDef(aim) : top;
  const until = `Đổi sau ${duration((monday - day - 1) * 86_400_000 + (day + 1) * 86_400_000 - DAY_OFFSET_HOURS * 3_600_000 - now)}`;
  if (info) return <BannerInfo wheel={wheel} stars={picked} each={each} until={until} back={() => setInfo(false)} />;
  return (
    <div className="wishing">
      <div className="banners">
        {(['gem', 'gold'] as const).map((id) => (
          <button key={id} className={`mini ${id}`} aria-pressed={id === wheel} onClick={() => setWheel(id)}><PotImg def={G.featured(id, day)[0]} size={44} /><span>{INFO[id].name}</span></button>
        ))}
      </div>
      <div className={`banner ${wheel}`} key={wheel} style={{ backgroundImage: `url(${sceneUrl(`banner-${wheel}`)})` }}>
        <div className="hero"><PotImg def={hero.id} size={210} /></div>
        <div className="side-pot"><PotImg def={second.id} size={96} /></div>
        <div className="banner-text">
          <h3>{name}</h3>
          <span>{gem ? 'Quà bạn chọn' : 'Nổi bật tuần này'}</span>
          <b>{hero.name}</b><RarityTag def={hero.id} />
          {gem && <button className="choose" aria-expanded={aiming} onClick={() => setAiming(!aiming)}>🎯 {aiming ? 'Đóng' : s.extra.wish.aim ? 'Đổi quà' : 'Chọn quà'}</button>}
          {gem && <span>Nổi bật tuần này</span>}
          <b>{second.name}</b><RarityTag def={second.id} />
        </div>
        <small className="until">{until}</small>
      </div>
      {aiming && gem && <div className="panel"><small>Đổi quà không mất số lượt đã tích và bảo hiểm.</small><div className="grid">{POTS.filter((p) => p.rarity === 3).map((p) => (
        <button key={p.id} className="pot-card" aria-pressed={p.id === aim} disabled={busy} style={{ '--rarity': RARITIES[3].color } as React.CSSProperties} onClick={() => run(async () => { if (p.id === aim || await act({ type: 'aim', def: p.id })) setAiming(false); })}>
          <PotImg def={p.id} size={64} /><span className="pot-name">{p.name}</span><small>{s.discovered.includes(p.id) ? 'Đã có' : 'Chưa có'}</small></button>))}</div></div>}
      <div className="pity">
        {gem ? <span>{full ? <>Lượt tới <b>chắc chắn nổ vàng</b></> : <>Còn tối đa <b>{left}</b> lượt là <b>chắc chắn nổ vàng</b></>} (Huyền Thoại trở lên)</span>
          : <span>{full ? <>Lượt tới <b>chắc chắn</b> có</> : <>Còn tối đa <b>{left}</b> lượt là chắc chắn có</>} {RARITIES[w.pity.rarity].name} trở lên</span>}
        <span className="meter"><i style={{ width: `${(s.extra.wish[wheel] / w.pity.after) * 100}%` }} /></span>
        {gem && <span className="aim-steps"><i className={s.extra.wish.sure ? 'off' : 'on'}>Nổ vàng: 50% ra {hero.name}</i><span aria-hidden>lệch →</span><i className={s.extra.wish.sure ? 'on' : 'off'}>Lần sau: 100%</i></span>}
        {gem && s.extra.wish.sure && <span>Lần trước đã lệch, nên lần nổ vàng tới chắc chắn ra <b>{hero.name}</b>.</span>}
      </div>
      <div className="row"><button className="grow" onClick={() => setInfo(true)}>ℹ️ Chi tiết và tỷ lệ</button></div>
      <Foot>
        <div className="pulls">
          {[1, 10].map((n) => <button key={n} className={n === 10 ? 'primary charge' : ''} disabled={!useTicket(s, wheel, n) && !canPay(s, wheel, n)} onClick={() => bus.emit('wish', { wheel, n, ticket: useTicket(s, wheel, n) })}><b>Ước {n} lần</b><Price s={s} wheel={wheel} n={n} /></button>)}
        </div>
        {tickets > 0 && <small>Bạn còn {tickets} vé. Có đủ vé thì dùng vé trước.</small>}
      </Foot>
      {!canPay(s, wheel, 1) && !tickets && <p className="center-text">Bạn chưa đủ {money} cho một lần ước.</p>}
      <p className="center-text">Ước 10 lần chỉ tính tiền 9 lần và chắc chắn có ít nhất một chậu {RARITIES[w.sure].name} trở lên.</p>
      <h3>Tỷ lệ mỗi lần ước</h3>
      <ul className="chances">{w.odds.map((odd, i) => odd > 0 && (
        <li key={i}><i className={`dot r${i}`} />{RARITIES[i].name}{picked.map(potDef).filter((p) => p.rarity === i).map((p) => <small key={p.id}>riêng {p.name} {percent(each(p.id))}</small>)}<b>{percent(odd)}</b></li>
      ))}</ul>
      <small>Khi trúng độ hiếm của chậu nổi bật hoặc quà đã chọn thì có {FEATURED.share * 100}% ra đúng chậu đó, phần còn lại chia đều cho mọi mẫu cùng độ hiếm. {wheel === 'gem' && 'Kim Cương nhận từ hành trình, điểm danh, nhiệm vụ, hứng sao, đơn đặc biệt, thành tích và mở tầng mới.'}</small>
    </div>
  );
}

/** Trang chi tiết: luật của banner, tác dụng từng độ hiếm và tỷ lệ ra từng chậu. */
function BannerInfo({ wheel, stars, each, until, back }: { wheel: WheelId; stars: string[]; each: (def: string) => number; until: string; back: () => void }) {
  const s = useGame(), w = WHEELS[wheel], { name, coin } = INFO[wheel];
  const rate = (id: string) => (stars.includes(id) ? each(id) : (w.odds[potDef(id).rarity] - (stars.some((x) => potDef(x).rarity === potDef(id).rarity) ? w.odds[potDef(id).rarity] * FEATURED.share : 0)) / POTS.filter((p) => p.rarity === potDef(id).rarity).length);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ block: 'nearest' }); }, []); // ngoặc nhọn là bắt buộc: Chrome mới trả về Promise
  return (
    <div className="wishing" ref={top}>
      <div className="row"><button onClick={back}>‹ Quay lại banner</button></div>
      <h3>{name}</h3>
      <ul className="facts">
        <li>{wheel === 'gem' ? 'Chậu Huyền Thoại do bạn chọn, chậu Cực Hiếm nổi bật' : 'Hai chậu nổi bật'} đổi mỗi thứ Hai. {until}.</li>
        <li>Ước 1 lần {coin} {fmt(w.cost)}, ước 10 lần {coin} {fmt(w.ten)} và chắc chắn có một chậu {RARITIES[w.sure].name} trở lên.</li>
        <li>Tối đa {w.pity.after} lượt là chắc chắn có một chậu {RARITIES[w.pity.rarity].name} trở lên.</li>
        <li>Trúng độ hiếm của chậu nổi bật thì {FEATURED.share * 100}% ra đúng chậu đó.{wheel === 'gem' && ' Lệch khỏi quà đã chọn thì lần Huyền Thoại sau chắc chắn đúng.'}</li>
      </ul>
      {([4, 3, 2, 1, 0] as Rarity[]).filter((r) => w.odds[r] > 0).map((r) => (
        <section key={r} className="tierinfo">
          <div className="row"><h3 className="grow"><i className={`dot r${r}`} /> {RARITIES[r].name}</h3><b>{percent(w.odds[r])}</b></div>
          <Perks rarity={r} />
          <ul className="potrows">
            {POTS.filter((p) => p.rarity === r).sort((a, b) => Number(stars.includes(b.id)) - Number(stars.includes(a.id))).map((p) => (
              <li key={p.id} className={stars.includes(p.id) ? 'star' : ''}>
                <PotImg def={p.id} size={54} />
                <span className="grow"><b>{p.name}</b><small>{[stars.includes(p.id) && (wheel === 'gem' && r === 3 ? 'Quà bạn chọn' : 'Nổi bật tuần này'), s.discovered.includes(p.id) ? 'Đã có' : 'Chưa có'].filter(Boolean).join(' · ')}</small></span>
                <b>{tiny(rate(p.id))}</b>
                <Power def={p.id} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <small>Các tác dụng tính ở cấp +0. Mỗi cấp đập thêm 5% cơ hội thu gấp đôi.</small>
    </div>
  );
}

type Stage = 'fall' | 'catch' | 'open';
/** Màn ước nguyện phủ kín màn hình. Mở ngay lúc bấm, chờ server trả kết quả trong lúc sao đang rơi. */
export function WishShowcase() {
  const [ask, setAsk] = useState<Events['wish'] | null>(null);
  const [won, setWon] = useState<{ pot: Pot; isNew: boolean }[] | null>(null);
  const [stage, setStage] = useState<Stage>('fall');
  const [tone, setTone] = useState(0);
  const [picked, setPicked] = useState(false);
  const [open, setOpen] = useState(0);
  const [busy, run] = useBusy();
  const [sure, setSure] = useState(false);
  const s = useGame();
  const main = useRef<HTMLButtonElement>(null);
  const asking = useRef(false);

  useEffect(() => bus.on('wish', async ({ wheel, n, ticket }) => {
    if (asking.current) return;
    asking.current = true;
    setAsk({ wheel, n, ticket }); setWon(null); setOpen(0); setTone(0); setSure(false); setPicked(false); setStage('fall');
    sfx('star');
    const r = await act({ type: 'wish', wheel, n, ticket }).finally(() => { asking.current = false; });
    // Chậu tốt nhất luôn nằm cuối.
    if (r) setWon(r.pots.map((pot, i) => ({ pot, isNew: r.isNew[i] })).sort((a, b) => rarityOf(a.pot) - rarityOf(b.pot))); else setAsk(null);
  }), []);

  const total = won?.length ?? 0, best = won ? rarityOf(won[total - 1].pot) : 0;
  const [fell, setFell] = useState(false);
  useEffect(() => {
    if (!ask) return;
    setFell(false);
    const t = setTimeout(() => setFell(true), calm() ? 0 : FALL_MS);
    return () => clearTimeout(t);
  }, [ask]);
  useEffect(() => { if (fell && won && stage === 'fall') setStage(calm() ? 'open' : 'catch'); }, [fell, won, stage]);

  useEffect(() => { // ngôi sao cuối sáng dần lên từng bậc cho tới bậc thật
    if (stage !== 'catch' || picked || tone >= best) return;
    const t = setTimeout(() => { setTone(tone + 1); sfx('rise', tone); }, tone ? 520 : 1150);
    return () => clearTimeout(t);
  }, [stage, tone, best, picked]);
  const settled = stage === 'catch' && tone >= best;
  const pick = () => { if (stage === 'catch' && !picked) { setTone(best); setPicked(true); sfx(best >= 3 ? 'flash' : 'win'); } }; // chạm lúc nào cũng hái được
  useEffect(() => { // không chạm thì mây tự đưa sao xuống
    if (!settled || picked) return;
    const t = setTimeout(() => { setPicked(true); sfx(best >= 3 ? 'flash' : 'win'); }, CATCH_MS);
    return () => clearTimeout(t);
  }, [settled, picked, best]);
  useEffect(() => {
    if (!picked || stage !== 'catch') return;
    const t = setTimeout(() => setStage('open'), 760);
    return () => clearTimeout(t);
  }, [picked, stage]);

  useEffect(() => { // lật lần lượt từng chậu, chậu cuối dừng lâu nhất
    if (!won || stage !== 'open' || open >= total) return;
    if (calm()) return setOpen(total);
    const r = rarityOf(won[open].pot), last = open === total - 1;
    const t = setTimeout(() => { setOpen(open + 1); sfx(r >= 3 ? 'flash' : r ? 'win' : 'tap'); }, total === 1 ? 60 : last ? 900 : r >= 3 ? 520 : 190);
    return () => clearTimeout(t);
  }, [won, stage, open, total]);
  const done = stage === 'open' && !!won && open >= total;
  useEffect(() => { if (ask) main.current?.focus(); }, [ask, done, stage]);
  if (!ask) return null;

  const byTicket = useTicket(s, ask.wheel, ask.n), color = WISH_COLORS[tone];
  const pots = won?.map((x) => x.pot) ?? [], mine = new Set(s.pots.filter((p) => G.isFree(s, p)).map((p) => p.id)), low = Math.min(...pots.map(rarityOf));
  const spare = done ? won!.filter((x) => rarityOf(x.pot) === low && low < 2 && !x.isNew && mine.has(x.pot.id)).map((x) => x.pot) : [];
  return (
    <div className={`wish b${stage === 'fall' ? 0 : stage === 'catch' ? tone : best} ${stage}`} role="dialog" aria-modal="true" aria-label="Ước nguyện" onClick={stage === 'catch' ? pick : undefined}>
      <svg width="0" height="0" className="defs" aria-hidden><linearGradient id="seven" x1="0" y1="0" x2="1" y2="1">{['#ff7d9c', '#ffd166', '#8ce99a', '#74c7ff', '#c79bff'].map((c, i) => <stop key={c} offset={i / 4} stopColor={c} />)}</linearGradient></svg>
      <div className="night" aria-hidden />
      {stage !== 'open' && <div className="sky" aria-hidden>
        {Array.from({ length: 16 + ask.n }, (_, i) => (
          <i key={i} className="faller" style={{ left: `${(i * 61 + 9) % 96}%`, animationDelay: `${(i * 0.61803) % 1 * 1.35}s`, '--size': `${15 + ((i * 7) % 4) * 6}px` } as React.CSSProperties}><Star color="#fff3c4" /></i>
        ))}
        {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`bank k${i}`}><Art name={`cloud-${i}`} size={300} /></span>)}
      </div>}
      {stage === 'catch' && (
        <div className={`lucky ${settled ? 'settled' : ''} ${picked ? 'picked' : ''}`} aria-hidden>
          <i className="halo" />
          <span className="wishstar" key={tone} style={{ color: color === 'rainbow' ? '#ff8fd0' : color }}><Star color={color} size={116} /></span>
          <span className="lap"><Art name="cloud-1" size={250} /></span>
          <i className="flare" />
        </div>
      )}
      {stage === 'open' && (
        <div className={`prizes ${total === 1 ? 'one' : ''}`}>
          {won!.map(({ pot: p, isNew }, i) => (
            <div key={p.id} className={`prize ${i < open || i < total - 1 ? `r${rarityOf(p)}` : `r${best}`} ${i < open ? 'up' : ''}`}>
              {i < open ? <>{isNew && <i className="new">Mới</i>}<PotImg def={p.def} size={total === 1 ? 170 : 74} /><b>{potDef(p.def).name}</b><RarityTag def={p.def} /></> : <span className="starlet"><Star color={WISH_COLORS[rarityOf(p)]} size={i === total - 1 ? 52 : 34} /></span>}
            </div>
          ))}
        </div>
      )}
      <div className="wish-foot">
        {done ? <>
          {spare.length > 0 && <button className={sure ? 'danger' : ''} disabled={busy} onClick={() => !sure ? setSure(true) : run(async () => {
            const r = await act({ type: 'recycle', pots: spare.map((p) => p.id) });
            if (r) { sfx('coin'); toast(`+${r.dust} Bụi Mây`, 'good'); }
          })}>{sure ? 'Chắc chắn tái chế' : 'Tái chế'} {spare.length} chậu {RARITIES[low].name}, nhận ✨ {spare.length * RARITIES[low].recycle}</button>}
          <button className="again" disabled={busy || (!byTicket && !canPay(s, ask.wheel, ask.n))} onClick={() => bus.emit('wish', { ...ask, ticket: byTicket })}>Ước tiếp <Price s={s} wheel={ask.wheel} n={ask.n} /></button>
          <button ref={main} className="primary" onClick={() => { setAsk(null); }}>Xong</button>
        </> : <>
          {stage === 'catch' && !picked && <button ref={main} className="primary charge" onClick={(e) => { e.stopPropagation(); pick(); }}>Hái ngôi sao này</button>}
          <button disabled={!won} onClick={(e) => { e.stopPropagation(); setStage('open'); setOpen(total); }}>Bỏ qua</button>
        </>}
      </div>
    </div>
  );
}
