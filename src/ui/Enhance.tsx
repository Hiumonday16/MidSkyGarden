// Đập chậu: chọn chậu, cách đập và bảo vệ. Hoạt cảnh nằm ở ForgeShow.
import { useEffect, useRef, useState } from 'react';
import { COMMON_POT_PRICE, ENHANCE, FORGE, MAX_PLUS, PLUS_BONUS, RARITIES, TRAITS, TRAIT_COST, TRAIT_FROM, potDef, type TraitId } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { bus, store, useGame } from '../store';
import { Nature, PotCard, PotImg, Power, RarityTag, act, bonusText, fmt, pct, traitText, useBusy } from './bits';
import { ForgeShow, burnMs, riseMs, type Show } from './ForgeShow';
import { sorted, stacks } from './potlist';
import { toast } from './toast';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function Enhance({ initial }: { initial?: number }) {
  const s = useGame();
  const [id, setId] = useState<number | undefined>(initial ?? sorted(s.pots)[0]?.id);
  const [picking, setPicking] = useState(false);
  const [way, setWay] = useState<'gold' | 'forge'>('gold');
  const [fodder, setFodder] = useState<number[]>([]);
  const [waiting, run] = useBusy();
  const [confirm, setConfirm] = useState(false);
  const [safe, setSafe] = useState(false);
  const [go, setGo] = useState<Show | null>(null);
  const live = useRef<{ timers: number[]; result: Promise<G.Struck | null> | null; done: boolean; feat: number | null }>({ timers: [], result: null, done: true, feat: null });
  useEffect(() => () => { // đóng bảng giữa chừng: kết quả vẫn tính, chỉ báo bằng một dòng
    const l = live.current;
    l.timers.forEach(clearTimeout);
    if (l.feat !== null) bus.emit('feat', l.feat);
    if (!l.done) void l.result?.then((r) => r && toast(r.success ? `Đập thành công, chậu lên +${r.plus}` : `Đập trượt, chậu còn +${r.plus}`, r.success ? 'good' : 'info'));
  }, []);

  const pot = go?.phase !== 'end' && go ? go.pot : G.findPot(s, id ?? null), busy = !!go || waiting;
  const pick = (x?: number) => { setId(x); setConfirm(false); setFodder((f) => f.filter((y) => y !== x)); setPicking(false); };
  if (!pot) return <Chooser pick={pick} id={id} />;

  const max = pot.plus >= MAX_PLUS, cost = ENHANCE[Math.min(pot.plus, MAX_PLUS - 1)];
  const free = s.pots.filter((p) => p.id !== pot.id && G.isFree(s, p));
  const used = fodder.map((f) => free.find((p) => p.id === f)).filter((p) => !!p);
  const fee = G.protectFee(pot), guard = safe && fee > 0;
  const gold = (way === 'gold' ? cost.gold : 0) + (guard ? fee : 0), dust = way === 'gold' ? cost.dust : 0;
  const rate = way === 'gold' ? G.enhanceRate(pot) : G.forgeRate(pot, used);
  const poor = s.gold < gold || s.dust < dust, able = !max && !poor && (way === 'gold' || used.length > 0);

  const finish = async () => {
    const l = live.current;
    l.timers.forEach(clearTimeout);
    l.timers = [];
    const r = await l.result;
    if (l.done) return;
    l.done = true;
    if (!r) return setGo(null);
    setFodder([]);
    setGo((g) => g && { ...g, result: r, plus: r.success ? r.plus : r.from, phase: 'end' });
    sfx(r.success ? (r.plus >= 12 ? 'flash' : 'win') : r.saved ? 'rise' : 'fizzle');
    navigator.vibrate?.(r.success ? [40, 40, 120] : 180);
    if (r.success) {
      const mine = store.state.pots.find((p) => p.id === pot.id)!, slot = store.state.slots.findIndex((x) => x.pot === mine.id);
      if (r.plus === 15 && slot >= 0) bus.emit('shine', slot);
      if (r.plus === MAX_PLUS || (r.plus === TRAIT_FROM && !mine.trait)) l.feat = mine.id; // màn chúc mừng chờ đóng màn đập
    } else for (let n = r.from - 1; n >= r.plus; n--) l.timers.push(window.setTimeout(() => { setGo((g) => g && { ...g, plus: n }); sfx('tap'); }, 450 + (r.from - n) * 110)); // số cấp chạy lùi rồi dừng
  };
  const strike = () => {
    const list = used.map((p) => ({ ...p })), l = live.current;
    l.timers.forEach(clearTimeout);
    if (l.feat !== null) return leave();
    setGo({ pot: { ...pot }, fodder: way === 'forge' ? list : [], safe: guard, gold, dust, phase: 'rise', result: null, plus: pot.plus });
    l.done = false;
    l.result = act(way === 'gold' ? { type: 'enhance', pot: pot.id, safe: guard } : { type: 'forge', pot: pot.id, fodder: list.map((p) => p.id), safe: guard });
    if (calm()) { l.timers = [window.setTimeout(() => void finish(), 500)]; return; }
    sfx('hammer');
    l.timers = [
      window.setTimeout(() => { setGo((g) => g && { ...g, phase: 'burn' }); sfx('charge'); navigator.vibrate?.(30); }, riseMs),
      window.setTimeout(() => void finish(), riseMs + burnMs(pot.plus)),
    ];
  };
  const leave = () => {
    const l = live.current;
    l.timers.forEach(clearTimeout);
    setGo(null);
    if (l.feat !== null) { bus.emit('feat', l.feat); l.feat = null; }
  };

  const auto = () => {
    const list = G.autoFodder(s, pot);
    setFodder(list.map((p) => p.id));
    if (!list.length) toast('Không có chậu Thường hay Hiếm nào rảnh. Chậu quý hơn thì bạn tự chạm để chọn', 'bad');
  };
  const buy = () => run(async () => {
    const r = await act({ type: 'buy', def: 'clay', n: 1 });
    if (r) { sfx('coin'); setFodder((f) => [...f, r.pot.id].slice(0, FORGE.maxFodder)); }
  });

  const risk = rate >= 1 ? 'Lần này chắc chắn lên cấp.' : !pot.plus ? 'Trượt thì chậu vẫn +0.' : guard ? `Trượt thì chậu vẫn giữ +${pot.plus}.` : pot.plus === 1 ? 'Trượt thì về +0.' : `Trượt thì rớt ngẫu nhiên về +0 tới +${pot.plus - 1}.`;
  const next = way === 'forge' && !used.length ? { label: 'Chọn phôi tiếp', ok: true } : { label: max ? 'Đã tối đa' : `Đập tiếp lên +${pot.plus + 1}${gold ? ` · 🪙 ${fmt(gold)}` : ''}`, ok: able };
  return (
    <>
      <div className="forge">
        <div className="forge-pot">
          <PotImg def={pot.def} plus={pot.plus} size={168} />
          <div><b className={pot.plus >= 16 ? 'seven' : ''}>{potDef(pot.def).name} +{pot.plus}</b> <RarityTag def={pot.def} /></div>
          <div className="result">{bonusText(G.potBonus(pot))}</div>
          {traitText(pot) && <small>{traitText(pot)}</small>}
        </div>

        <div className="forge-side">
          <div className="seg">
            <button aria-pressed={way === 'gold'} disabled={busy} onClick={() => setWay('gold')}>Gold và Bụi Mây</button>
            <button aria-pressed={way === 'forge'} disabled={busy} onClick={() => setWay('forge')}>Bằng phôi</button>
          </div>
          {max ? <p>Chậu đã đạt cấp tối đa +{MAX_PLUS}.</p> : <>
            {way === 'forge' && <>
              <div className="sockets">
                {Array.from({ length: FORGE.maxFodder }, (_, i) => {
                  const f = used[i];
                  return f ? <button key={i} className="socket" disabled={busy} aria-label={`Bỏ phôi ${potDef(f.def).name} +${f.plus}`} onClick={() => setFodder((x) => x.filter((y) => y !== f.id))}><PotImg def={f.def} plus={f.plus} size={54} /></button>
                    : <span key={i} className="socket">Phôi</span>;
                })}
                <b className="rate">{used.length ? pct(rate) : '–'}<small>tối đa {pct(FORGE.cap[pot.plus])}</small></b>
              </div>
              <div className="row">
                <button className="grow" disabled={busy} onClick={auto}>Tự chọn phôi</button>
                <button className="grow" disabled={busy || used.length >= FORGE.maxFodder || s.gold < COMMON_POT_PRICE} onClick={buy}>Mua phôi 🪙 {COMMON_POT_PRICE}</button>
              </div>
            </>}
            {way === 'gold' && <div className="stats"><span>Tỷ lệ <b>{pct(rate)}</b></span><span>Thu thêm <b>{pct(G.potBonus(pot))} → {pct(G.potBonus(pot) + PLUS_BONUS)}</b></span></div>}
            <Track plus={pot.plus} />
            {fee > 0 && <button className="guard" role="switch" aria-checked={safe} disabled={busy} onClick={() => setSafe(!safe)}><span aria-hidden>🛡️</span><span className="grow">Bảo vệ chậu<small>Trượt vẫn giữ cấp, phí trả mỗi lần đập</small></span><b>🪙 {fmt(fee)}</b><i aria-hidden /></button>}
            <small>{risk}</small>
            <button className={`primary strike ${way === 'forge' ? 'charge' : ''}`} data-guide="strike" disabled={busy || !able} onClick={strike}>
              {way === 'forge' && !used.length ? 'Chọn phôi để đập' : `Đập lên +${pot.plus + 1}`}{gold > 0 && ` · 🪙 ${fmt(gold)}`}{dust > 0 && ` · ✨ ${dust}`}
            </button>
            {poor && !busy && <small>{s.gold < gold ? `Thiếu ${fmt(gold - s.gold)} Gold. ` : ''}{s.dust < dust ? `Thiếu ${dust - s.dust} Bụi Mây, thử đập bằng phôi.` : ''}</small>}
          </>}
        </div>
      </div>
      {go && <ForgeShow show={go} again={next} onSkip={() => void finish()} onClose={leave} onAgain={() => (way === 'forge' && !used.length ? leave() : strike())} />}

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
              note={`Thêm ${pct(Math.min(1, (G.fodderWorth(pot, pots[0]) * 100) / G.forgeNeed(pot)))}${low ? ' ↓' : ''}`} onClick={() => { setFodder([...used.map((p) => p.id), left[0].id]); }} />;
          })}
        </div>
        {free.length ? <small>Phôi có dấu ↓ kém bậc hơn chậu chính nên chỉ tính một phần giá trị. Dùng xong thì phôi mất.</small>
          : <p className="muted">Chưa có chậu rảnh. Chậu đang ở trong vườn hoặc đã khóa không làm phôi được.</p>}
      </> : <Chooser pick={pick} id={id} busy={busy} />}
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
/** Thanh 16 cấp. */
const Track = ({ plus }: { plus: number }) => (
  <div className="track" role="img" aria-label={`Cấp +${plus} trên +${MAX_PLUS}`}>{Array.from({ length: MAX_PLUS }, (_, i) => <i key={i} className={i < plus ? 'on' : ''} />)}</div>
);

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
      <div className="lit-pot"><div className="rays" aria-hidden /><PotImg def={pot.def} plus={pot.plus} size={210} /></div>
      <h2 className={top ? 'seven' : ''}>{potDef(pot.def).name} +{pot.plus}</h2>
      {top ? <><p>Cấp cao nhất! Chim Lạc bay quanh chậu, bạn bè sẽ thấy tin mừng này.</p>{pot.trait && <p>{traitText(pot)}</p>}</> : <TraitPicker pot={pot} done={() => setId(null)} />}
      <button className={top ? 'primary' : ''} onClick={() => setId(null)}>{top ? 'Tuyệt quá' : 'Để sau'}</button>
    </div>
  );
}
