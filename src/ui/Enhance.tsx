// Đập chậu: bốn nhịp búa, ánh sáng dồn theo từng nhịp rồi mới ra kết quả. Kết quả do luật quyết định ngay lúc bấm.
import { useEffect, useRef, useState } from 'react';
import { COMMON_POT_PRICE, ENHANCE, FIRE, FORGE, KEEPS, MAX_PLUS, PLUS_BONUS, RARITIES, TRAITS, TRAIT_COST, TRAIT_FROM, potDef, type TraitId } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { bus, store, useGame } from '../store';
import { Nature, PotCard, PotImg, Power, RarityTag, act, bonusText, fmt, pct, traitText, useBusy } from './bits';
import { Foot } from './frame';
import { sorted, stacks } from './potlist';
import { toast } from './toast';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Gõ, gõ, gõ nhanh, nín, kết quả (mili giây). */
const BEATS = [0, 620, 1120, 1500], END = 2350;
/** Màu sáng quanh chậu theo cấp đang lên. */
const glowOf = (plus: number) => (plus >= 14 ? '#ff9fd6' : plus >= 11 ? '#63b6ff' : plus >= 8 ? '#ffcf57' : plus >= 5 ? '#c4d3e2' : '#a5d98b');
interface Run { how: 'gold' | 'forge'; pot: G.Pot; fodder: G.Pot[]; beat: number; result: G.Struck | null; plus: number; over: boolean }

export function Enhance({ initial }: { initial?: number }) {
  const s = useGame();
  const [id, setId] = useState<number | undefined>(initial ?? sorted(s.pots)[0]?.id);
  const [picking, setPicking] = useState(false);
  const [way, setWay] = useState<'gold' | 'forge'>('gold');
  const [fodder, setFodder] = useState<number[]>([]);
  const [waiting, run] = useBusy();
  const [confirm, setConfirm] = useState(false);
  const [go, setGo] = useState<Run | null>(null);
  const live = useRef<{ timers: number[]; result: Promise<G.Struck | null> | null; done: boolean }>({ timers: [], result: null, done: true });
  useEffect(() => () => { // đóng bảng giữa chừng: kết quả vẫn tính, chỉ báo bằng một dòng
    const l = live.current;
    l.timers.forEach(clearTimeout);
    if (!l.done) void l.result?.then((r) => r && toast(r.success ? `Đập thành công, chậu lên +${r.plus}` : `Đập trượt, chậu còn +${r.plus}`, r.success ? 'good' : 'info'));
  }, []);

  const pot = go && !go.over ? go.pot : G.findPot(s, id ?? null);
  const striking = !!go && !go.over, busy = striking || waiting;
  const pick = (x?: number) => { setId(x); setGo(null); setConfirm(false); setFodder((f) => f.filter((y) => y !== x)); setPicking(false); };
  if (!pot) return <Chooser pick={pick} id={id} />;

  const max = pot.plus >= MAX_PLUS, cost = ENHANCE[Math.min(pot.plus, MAX_PLUS - 1)], keep = G.keepOf(pot.plus);
  const free = s.pots.filter((p) => p.id !== pot.id && G.isFree(s, p));
  const used = striking ? go.fodder : fodder.map((f) => free.find((p) => p.id === f)).filter((p) => !!p);
  const goldRate = G.enhanceRate(pot), fires = way === 'gold' || G.firesUp(pot, used), full = pot.fails >= FIRE;
  const forgeRate = used.length && full && fires ? 1 : G.forgeRate(pot, used), rate = way === 'gold' ? goldRate : forgeRate;

  const finish = async () => {
    const l = live.current;
    l.timers.forEach(clearTimeout);
    l.timers = [];
    const r = await l.result;
    if (l.done) return;
    l.done = true;
    if (!r) return setGo(null);
    setFodder([]);
    setGo((g) => g && { ...g, result: r, plus: r.success ? r.plus : r.from, over: true });
    sfx(r.success ? (r.plus >= 12 ? 'flash' : 'win') : 'fizzle');
    navigator.vibrate?.(r.success ? [40, 40, 120] : 180);
    if (r.success) {
      const mine = store.state.pots.find((p) => p.id === pot.id)!, slot = store.state.slots.findIndex((x) => x.pot === mine.id);
      if (r.plus === 15 && slot >= 0) bus.emit('shine', slot);
      if (r.plus === MAX_PLUS || (r.plus === TRAIT_FROM && !mine.trait)) l.timers.push(window.setTimeout(() => bus.emit('feat', mine.id), 900));
    } else for (let n = r.from - 1; n >= r.plus; n--) l.timers.push(window.setTimeout(() => { setGo((g) => g && { ...g, plus: n }); sfx('tap'); }, 350 + (r.from - n) * 150)); // số cấp chạy lùi rồi dừng
  };
  const strike = () => {
    const how = way, target = { ...pot }, list = used.map((p) => ({ ...p }));
    const l = live.current;
    l.timers.forEach(clearTimeout);
    setGo({ how, pot: target, fodder: list, beat: 0, result: null, plus: pot.plus, over: false });
    l.done = false;
    l.result = act(how === 'gold' ? { type: 'enhance', pot: pot.id } : { type: 'forge', pot: pot.id, fodder: list.map((p) => p.id) });
    if (calm()) { l.timers = [window.setTimeout(() => void finish(), 500)]; return; }
    if (how === 'forge') sfx('charge');
    l.timers = BEATS.map((at, i) => window.setTimeout(() => {
      setGo((g) => g && { ...g, beat: i + 1 });
      if (i < 3) { sfx('hammer'); navigator.vibrate?.(25 + i * 15); }
    }, at));
    l.timers.push(window.setTimeout(() => void finish(), END));
  };

  const auto = () => {
    const list = G.autoFodder(s, pot);
    setGo(null);
    setFodder(list.map((p) => p.id));
    if (!list.length) toast('Không có chậu Thường hay Hiếm nào rảnh. Chậu quý hơn thì bạn tự chạm để chọn', 'bad');
  };
  const buy = () => run(async () => {
    const r = await act({ type: 'buy', def: 'clay', n: 1 });
    if (r) { sfx('coin'); setFodder((f) => [...f, r.pot.id].slice(0, FORGE.maxFodder)); }
  });

  const r = go?.over ? go.result : null, shownPlus = go ? go.plus : pot.plus;
  const mood = striking ? `strike b${go.beat} ${go.how}` : r ? `${r.success ? 'forge-win' : 'forge-lose'}` : '';
  const poor = way === 'gold' && (s.gold < cost.gold || s.dust < cost.dust);
  const risk = goldRate >= 1 && way === 'gold' ? 'Lần này chắc chắn lên cấp.' : pot.plus > keep ? pot.plus - 1 === keep ? `Trượt thì về +${keep}.` : `Trượt thì về một cấp từ +${keep} tới +${pot.plus - 1}.` : 'Trượt thì giữ nguyên cấp.';
  return (
    <>
      <div className="forge">
        <div className="forge-pot" onClick={striking ? () => void finish() : undefined}>
          <div className={`stage ${mood}`} key={`${pot.id}-${striking ? 'x' : r ? `${r.success}-${r.from}` : ''}`} style={{ '--glow': glowOf(pot.plus + (r?.success ? 0 : 1)) } as React.CSSProperties}>
            <span className="aura" aria-hidden />
            <PotImg def={pot.def} plus={shownPlus} size={168} />
            {striking && go.how === 'gold' && go.beat < 4 && <span className="hammer" key={go.beat} aria-hidden>🔨</span>}
            {striking && go.how === 'forge' && go.fodder.map((p, i) => <span className={`fly f${i}`} key={p.id} aria-hidden><PotImg def={p.def} plus={p.plus} size={46} /></span>)}
            {r && <span className="sparks" aria-hidden>{Array.from({ length: pot.plus >= 12 ? 18 : 10 }, (_, i) => <i key={i} style={{ '--a': `${i * (pot.plus >= 12 ? 20 : 36)}deg` } as React.CSSProperties} />)}</span>}
          </div>
          <div><b className={shownPlus >= 16 ? 'seven' : ''}>{potDef(pot.def).name} +{shownPlus}</b> <RarityTag def={pot.def} /></div>
          <div className="result" role="status">{striking ? (go.beat >= 4 ? '…' : 'Đang đập, chạm để xem ngay') : r ? (r.success ? `Thành công! Chậu lên +${r.plus}` : r.plus < r.from ? `Trượt rồi, chậu về +${r.plus}` : `Trượt rồi, chậu vẫn +${r.plus}`) : bonusText(G.potBonus(pot))}</div>
          {!go && traitText(pot) && <small>{traitText(pot)}</small>}
        </div>

        <div className="forge-side">
          <div className="seg">
            <button aria-pressed={way === 'gold'} disabled={busy} onClick={() => { setWay('gold'); setGo(null); }}>Gold và Bụi Mây</button>
            <button aria-pressed={way === 'forge'} disabled={busy} onClick={() => { setWay('forge'); setGo(null); }}>Bằng phôi</button>
          </div>
          {max ? <p>Chậu đã đạt cấp tối đa +{MAX_PLUS}.</p> : <>
            {way === 'forge' && <>
              <div className="sockets">
                {Array.from({ length: FORGE.maxFodder }, (_, i) => {
                  const f = used[i];
                  return f ? <button key={i} className="socket" disabled={busy} aria-label={`Bỏ phôi ${potDef(f.def).name} +${f.plus}`} onClick={() => setFodder((x) => x.filter((y) => y !== f.id))}>{!striking && <PotImg def={f.def} plus={f.plus} size={54} />}</button>
                    : <span key={i} className="socket">Phôi</span>;
                })}
                <b className="rate">{used.length ? pct(forgeRate) : '–'}<small>tối đa {pct(FORGE.cap[pot.plus])}</small></b>
              </div>
              <div className="row">
                <button className="grow" disabled={busy} onClick={auto}>Tự chọn phôi</button>
                <button className="grow" disabled={busy || used.length >= FORGE.maxFodder || s.gold < COMMON_POT_PRICE} onClick={buy}>Mua phôi 🪙 {COMMON_POT_PRICE}</button>
              </div>
            </>}
            {way === 'gold' && <div className="stats"><span>Tỷ lệ <b>{pct(rate)}</b></span><span>Thu thêm <b>{pct(G.potBonus(pot))} → {pct(G.potBonus(pot) + PLUS_BONUS)}</b></span></div>}
            <Track plus={shownPlus} keep={keep} />
            <small>{risk}</small>
            <div className="fire" title={`Trượt đủ ${FIRE} lần thì lần sau chắc chắn lên cấp`}>
              <span>🔥 Lửa lò {pot.fails}/{FIRE}</span>
              <span className="embers" aria-hidden>{Array.from({ length: FIRE }, (_, i) => <i key={i} className={i < pot.fails ? 'on' : ''} />)}</span>
            </div>
            {full ? <small>Lửa đã đầy, lần này chắc chắn lên cấp{way === 'forge' && !fires ? ` nếu phôi đạt từ ${pct(ENHANCE[pot.plus].rate)}` : ''}.</small>
              : way === 'forge' && used.length > 0 && !fires ? <small>Phôi dưới {pct(ENHANCE[pot.plus].rate)} thì không thêm vạch lửa.</small> : null}
          </>}
        </div>
      </div>

      {!max && <Foot>
        <button className={`primary ${way === 'forge' ? 'charge' : ''}`} data-guide="strike" disabled={busy || (way === 'gold' ? poor : !used.length)} onClick={strike}>
          {way === 'gold' ? `Đập lên +${pot.plus + 1} · 🪙 ${fmt(cost.gold)} · ✨ ${cost.dust}` : used.length ? `Dồn sức lên +${pot.plus + 1} · ${pct(rate)}` : 'Chọn phôi để đập'}
        </button>
        {way === 'gold' && poor && !busy && <small>{s.gold < cost.gold ? `Thiếu ${fmt(cost.gold - s.gold)} Gold. ` : ''}{s.dust < cost.dust ? `Thiếu ${cost.dust - s.dust} Bụi Mây, thử đập bằng phôi.` : ''}</small>}
      </Foot>}

      {pot.plus >= TRAIT_FROM && !busy && <TraitPicker pot={pot} />}
      <div className="row wrap">
        <button disabled={busy} onClick={() => setPicking(!picking)}>{picking ? 'Giữ chậu này' : 'Chọn chậu khác'}</button>
        <button disabled={busy} onClick={() => run(() => act({ type: 'lock', pot: pot.id }))}>{pot.locked ? '🔒 Bỏ khóa' : 'Khóa giữ lại'}</button>
        {G.isFree(s, pot) && (confirm
          ? <button className="danger" disabled={busy} onClick={() => run(async () => {
              const got = await act({ type: 'recycle', pots: [pot.id] });
              if (got) { toast(`+${got.dust} Bụi Mây`, 'good'); pick(sorted(store.state.pots)[0]?.id); }
            })}>Chắc chắn tái chế</button>
          : <button disabled={busy} onClick={() => setConfirm(true)}>Tái chế, nhận ✨ {RARITIES[potDef(pot.def).rarity].recycle}</button>)}
      </div>
      {way === 'forge' && !max && !picking ? <>
        <h3>Chọn phôi</h3>
        <div className="grid">
          {stacks(free).map(({ key, pots }) => {
            const left = pots.filter((p) => !fodder.includes(p.id)), low = potDef(pots[0].def).rarity < potDef(pot.def).rarity;
            return <PotCard key={key} pot={pots[0]} count={left.length} selected={left.length < pots.length} disabled={busy || !left.length || used.length >= FORGE.maxFodder}
              note={`Thêm ${pct(Math.min(1, (G.fodderWorth(pot, pots[0]) * 100) / G.forgeNeed(pot)))}${low ? ' ↓' : ''}`} onClick={() => { setGo(null); setFodder([...used.map((p) => p.id), left[0].id]); }} />;
          })}
        </div>
        {free.length ? <small>Phôi có dấu ↓ kém bậc hơn chậu chính nên chỉ tính một phần giá trị. Dùng xong thì phôi mất.</small>
          : <p className="muted">Chưa có chậu rảnh. Chậu đang ở trong vườn hoặc đã khóa không làm phôi được.</p>}
      </> : <Chooser pick={pick} id={id} busy={busy} />}
      <small>Nhịp búa chỉ để hồi hộp, bấm sớm hay muộn không đổi tỷ lệ.</small>
      <Nature def={pot.def} /><Power def={pot.def} />
    </>
  );
}

function Chooser({ pick, id, busy }: { pick: (id?: number) => void; id?: number; busy?: boolean }) {
  const s = useGame();
  return (
    <>
      <h3>Chọn chậu để nâng</h3>
      <div className="grid">
        {stacks(s.pots).map(({ key, pots }) => <PotCard key={key} pot={pots[0]} count={pots.length} selected={pots.some((p) => p.id === id)} disabled={busy}
          onClick={() => pick(pots[(pots.findIndex((p) => p.id === id) + 1) % pots.length].id)} />)}
      </div>
    </>
  );
}
/** Thanh 16 cấp, có cột mốc giữ cấp. */
function Track({ plus, keep }: { plus: number; keep: number }) {
  return (
    <div className="track" role="img" aria-label={`Cấp +${plus}, mốc giữ cấp +${keep}`}>
      {Array.from({ length: MAX_PLUS }, (_, i) => <i key={i} className={`${i < plus ? 'on' : ''} ${KEEPS.includes(i + 1) ? 'keep' : ''}`}>{KEEPS.includes(i + 1) && <small>+{i + 1}</small>}</i>)}
    </div>
  );
}

export function TraitPicker({ pot, done }: { pot: G.Pot; done?: () => void }) {
  const s = useGame();
  const [busy, run] = useBusy();
  const [sure, setSure] = useState<TraitId | null>(null);
  return (
    <div className="traits">
      <h3>{pot.trait ? 'Thuộc tính của chậu' : 'Chọn một thuộc tính'}</h3>
      <div className="trait-row">{(Object.keys(TRAITS) as TraitId[]).map((id) => {
        const t = TRAITS[id], mine = pot.trait === id, pay = !!pot.trait && !mine;
        return (
          <button key={id} aria-pressed={mine} disabled={busy || mine || (pay && s.dust < TRAIT_COST)} onClick={() => (pay && sure !== id ? setSure(id) : run(async () => {
            if (await act({ type: 'trait', pot: pot.id, trait: id })) { sfx('level'); toast(`Chậu đã có ${t.name}`, 'good'); setSure(null); done?.(); }
          }))}>
            <span className="big" aria-hidden>{t.icon}</span><b>{t.name}</b><small>{t.pct[Math.min(2, Math.max(0, pot.plus - TRAIT_FROM))]}% {t.text}</small><small>Lên +16 là {t.pct[2]}%</small>
            {pay && <b>{sure === id ? 'Đổi thật?' : 'Đổi'} ✨ {TRAIT_COST}</b>}
          </button>
        );
      })}</div>
      {!pot.trait && <small>Lần chọn đầu miễn phí, đổi lại tốn {TRAIT_COST} Bụi Mây.</small>}
    </div>
  );
}

/** Màn riêng khi chậu lên +14 (chọn thuộc tính) và +16. */
export function Feat() {
  const s = useGame();
  const [id, setId] = useState<number | null>(null);
  useEffect(() => bus.on('feat', (x) => { setId(x); sfx('flash'); }), []);
  const pot = G.findPot(s, id);
  if (!pot) return null;
  const top = pot.plus >= MAX_PLUS;
  return (
    <div className="reveal lit" role="dialog" aria-modal="true" aria-label={`${potDef(pot.def).name} +${pot.plus}`} style={{ '--rarity': RARITIES[potDef(pot.def).rarity].color } as React.CSSProperties}>
      <div className="rays" aria-hidden />
      <PotImg def={pot.def} plus={pot.plus} size={210} />
      <h2 className={top ? 'seven' : ''}>{potDef(pot.def).name} +{pot.plus}</h2>
      {top ? <><p>Cấp cao nhất! Chim Lạc bay quanh chậu, bạn bè sẽ thấy tin mừng này.</p>{pot.trait && <p>{traitText(pot)}</p>}</> : <TraitPicker pot={pot} done={() => setId(null)} />}
      <button className={top ? 'primary' : ''} onClick={() => setId(null)}>{top ? 'Tuyệt quá' : 'Để sau'}</button>
    </div>
  );
}
