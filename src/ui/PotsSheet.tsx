import { useEffect, useRef, useState } from 'react';
import { COMMON_POT_PRICE, RACK_PRICE, ENHANCE, FORGE, MAX_PLUS, PITY_STEP, FUSE_SURE, FUSE_UP, POTS, PLUS_BONUS, POWERS, RARITIES, potDef } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { ONLINE, store, useGame } from '../store';
import { PotCard, PotImg, RarityTag, act, bonusText, fmt, pct, social, useBusy, Perks, Power, rarityPerks } from './bits';
import { toast } from './toast';

const sorted = (pots: G.Pot[]) =>
  [...pots].sort((a, b) => potDef(b.def).rarity - potDef(a.def).rarity || a.def.localeCompare(b.def) || b.plus - a.plus);

interface Stack { key: string; pots: G.Pot[] }
/** Gộp các chậu giống hệt nhau vào một thẻ, vì vườn lớn có thể có vài trăm chậu. */
function stacks(pots: G.Pot[]): Stack[] {
  const by = new Map<string, Stack>();
  for (const p of sorted(pots)) {
    const key = `${p.def}+${p.plus}/${p.locked ? 'khoa' : G.isPlaced(store.state, p.id) ? 'vuon' : 'kho'}`;
    const s = by.get(key);
    if (s) s.pots.push(p); else by.set(key, { key, pots: [p] });
  }
  return [...by.values()];
}

/** Chạy hoạt cảnh ngắn rồi mới ra kết quả. Đóng bảng giữa chừng thì không mất gì. */
function useSuspense(ms: number) {
  const [busy, setBusy] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [busy, (done: () => Promise<void>) => {
    setBusy(true);
    timer.current = window.setTimeout(async () => { await done(); setBusy(false); }, ms);
  }] as const;
}

type Tab = 'enhance' | 'fuse' | 'swap' | 'album';
export function PotsSheet({ initial }: { initial?: number }) {
  const [tab, setTab] = useState<Tab>('enhance');
  const tabs: [Tab, string][] = [['enhance', 'Đập chậu'], ['fuse', 'Ghép chậu'], ...(ONLINE ? [['swap', 'Đổi mù'] as [Tab, string]] : []), ['album', 'Bộ sưu tập']];
  return (
    <>
      <div className="seg">{tabs.map(([k, name]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{name}</button>)}</div>
      {tab === 'enhance' ? <Enhance initial={initial} /> : tab === 'fuse' ? <Fuse /> : tab === 'swap' ? <Swap /> : <Album />}
    </>
  );
}

type Show = { how: 'gold' | 'forge'; win: boolean } | null;

function Enhance({ initial }: { initial?: number }) {
  const s = useGame();
  const [id, setId] = useState<number | undefined>(initial ?? sorted(s.pots)[0]?.id);
  const [swapMain, setSwapMain] = useState(false);
  const [way, setWay] = useState<'gold' | 'forge'>('gold');
  const [fodder, setFodder] = useState<number[]>([]);
  const [hitting, hammer] = useSuspense(620);
  const [charging, charge] = useSuspense(1500);
  const [waiting, run] = useBusy();
  const busy = hitting || charging || waiting;
  const [shown, setShown] = useState<Show>(null);
  const [confirm, setConfirm] = useState(false);
  const pot = G.findPot(s, id ?? null);
  const pick = (x?: number) => { setId(x); setShown(null); setConfirm(false); setFodder((f) => f.filter((y) => y !== x)); setSwapMain(false); };
  if (!pot) return <p>Chọn một chậu bên dưới.</p>;

  const max = pot.plus >= MAX_PLUS, feeding = way === 'forge' && !max && !swapMain;
  const cost = ENHANCE[pot.plus];
  const free = s.pots.filter((p) => p.id !== pot.id && G.isFree(s, p));
  const used = fodder.map((f) => free.find((p) => p.id === f)).filter((p) => !!p);
  const goldRate = G.enhanceRate(pot), forgeRate = G.forgeRate(pot, used);

  const byGold = () => {
    setShown(null); sfx('hammer'); setTimeout(() => sfx('hammer'), 310);
    hammer(async () => {
      const r = await act({ type: 'enhance', pot: pot.id });
      if (!r) return;
      setShown({ how: 'gold', win: r.success }); sfx(r.success ? 'win' : 'lose');
    });
  };
  const byForge = () => {
    setShown(null); sfx('charge');
    charge(async () => {
      const r = await act({ type: 'forge', pot: pot.id, fodder: used.map((p) => p.id) });
      setFodder([]);
      if (!r) return;
      setShown({ how: 'forge', win: r.success }); sfx(r.success ? 'flash' : 'fizzle');
    });
  };
  /** Thêm phôi rẻ nhất trong kho cho tới khi chạm trần hoặc đủ 3 chậu. */
  const auto = () => {
    const cheap = [...free].filter((p) => potDef(p.def).rarity === 0 && p.plus <= pot.plus).sort((a, b) => G.forgePrice(a) - G.forgePrice(b));
    const n = [1, 2, 3].find((k) => G.forgeRate(pot, cheap.slice(0, k)) >= FORGE.cap[pot.plus]) ?? FORGE.maxFodder;
    setFodder(cheap.slice(0, n).map((p) => p.id));
    if (!cheap.length) toast('Không có chậu Thường nào rảnh để làm phôi', 'bad');
  };
  const buy = () => run(async () => {
    const r = await act({ type: 'buy', def: 'clay', n: 1 });
    if (r) { sfx('coin'); setFodder((f) => [...f, r.pot.id].slice(0, FORGE.maxFodder)); }
  });

  const mood = hitting ? 'hitting' : charging ? 'charging' : shown ? `${shown.how}-${shown.win ? 'win' : 'lose'}` : '';
  const doubled = bonusText(G.potBonus(pot));
  const status = hitting ? 'Đang đập…' : charging ? 'Đang dồn sức…'
    : shown?.win ? `Thành công! Chậu lên +${pot.plus}`
    : shown ? (shown.how === 'gold' ? `Trượt rồi. Chậu vẫn +${pot.plus}, lần sau tỷ lệ ${pct(goldRate)}` : `Phôi đã tan. Chậu vẫn +${pot.plus}`)
    : doubled;

  return (
    <>
      <div className="forge">
        <div className="forge-pot">
          <div className={`stage ${mood}`} key={`${pot.id}-${mood}-${pot.plus}-${pot.fails}`}>
            <span className="aura" aria-hidden />
            <PotImg def={pot.def} plus={pot.plus} size={148} />
            {hitting && <span className="hammer" aria-hidden>🔨</span>}
            {charging && used.map((p, i) => <span className={`fly f${i}`} key={p.id} aria-hidden><PotImg def={p.def} plus={p.plus} size={46} /></span>)}
            {shown && <span className="sparks" aria-hidden>{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--a': `${i * 36}deg` } as React.CSSProperties} />)}</span>}
          </div>
          <div><b>{potDef(pot.def).name} +{pot.plus}</b> <RarityTag def={pot.def} /></div>
          <div className="result" role="status">{status}</div>
          {status === doubled && <small>{[...rarityPerks(potDef(pot.def).rarity).slice(1), potDef(pot.def).power && `🪄 ${POWERS[potDef(pot.def).power!].name}`].filter(Boolean).join(' · ')}</small>}
        </div>

        <div className="forge-side">
          <div className="seg">
            <button aria-pressed={way === 'gold'} disabled={busy} onClick={() => { setWay('gold'); setShown(null); }}>Gold và Bụi Mây</button>
            <button aria-pressed={way === 'forge'} disabled={busy} onClick={() => { setWay('forge'); setShown(null); }}>Bằng phôi</button>
          </div>
          {max ? <p>Chậu đã đạt cấp tối đa +{MAX_PLUS}.</p> : way === 'gold' ? (
            <>
              <div className="stats">
                <span>Tỷ lệ <b>{pct(goldRate)}</b></span>
                <span>Thu thêm <b>{pct(G.potBonus(pot))} → {pct(G.potBonus(pot) + PLUS_BONUS)}</b></span>
              </div>
              <small>
                {goldRate < 1 ? `Trượt thì giữ nguyên cấp, lần sau ${pct(Math.min(1, goldRate + cost.rate * PITY_STEP))}. ` : 'Lần này chắc chắn thành công. '}
                {pot.fails > 0 && `Đã trượt ${pot.fails} lần liên tiếp.`}
              </small>
              <button className="primary" disabled={busy || s.gold < cost.gold || s.dust < cost.dust} onClick={byGold}>
                Đập lên +{pot.plus + 1} · 🪙 {fmt(cost.gold)} · ✨ {cost.dust}
              </button>
              {(s.gold < cost.gold || s.dust < cost.dust) && !busy && (
                <small>{s.gold < cost.gold ? `Thiếu ${fmt(cost.gold - s.gold)} Gold. ` : ''}{s.dust < cost.dust ? `Thiếu ${cost.dust - s.dust} Bụi Mây, thử nâng bằng phôi.` : ''}</small>
              )}
            </>
          ) : (
            <>
              <div className="sockets">
                {Array.from({ length: FORGE.maxFodder }, (_, i) => {
                  const f = used[i];
                  return f
                    ? <button key={i} className="socket" disabled={busy} aria-label={`Bỏ phôi ${potDef(f.def).name} +${f.plus}`} onClick={() => setFodder((x) => x.filter((y) => y !== f.id))}>{!charging && <PotImg def={f.def} plus={f.plus} size={54} />}</button>
                    : <span key={i} className="socket">Phôi</span>;
                })}
                <b className="rate">{used.length ? pct(forgeRate) : '–'}<small>tối đa {pct(FORGE.cap[pot.plus])}</small></b>
              </div>
              <div className="row">
                <button className="grow" disabled={busy} onClick={auto}>Tự chọn phôi</button>
                <button className="grow" disabled={busy || used.length >= FORGE.maxFodder || s.gold < COMMON_POT_PRICE} onClick={buy}>Mua phôi 🪙 {COMMON_POT_PRICE}</button>
              </div>
              <button className="primary charge" disabled={busy || !used.length} onClick={byForge}>Dồn sức lên +{pot.plus + 1}</button>
              <small>{used.length && forgeRate < 0.05 ? 'Phôi này quá yếu so với chậu, nên dùng phôi cấp gần bằng.' : 'Trượt thì chậu giữ nguyên cấp nhưng mất phôi. Phôi cấp cao hoặc hiếm cho tỷ lệ cao hơn.'}</small>
            </>
          )}
        </div>
      </div>

      <div className="row wrap">
        <button disabled={busy} onClick={() => run(() => act({ type: 'lock', pot: pot.id }))}>{pot.locked ? 'Bỏ khóa' : 'Khóa giữ lại'}</button>
        {G.isFree(s, pot) && (confirm
          ? <button className="danger" disabled={busy} onClick={() => run(async () => {
              const r = await act({ type: 'recycle', pots: [pot.id] });
              if (r) { toast(`+${r.dust} Bụi Mây`, 'good'); pick(sorted(store.state.pots)[0]?.id); }
            })}>Chắc chắn tái chế</button>
          : <button disabled={busy} onClick={() => setConfirm(true)}>Tái chế, nhận ✨ {RARITIES[potDef(pot.def).rarity].recycle}</button>)}
      </div>

      {feeding ? (
        <>
          <div className="row"><h3 className="grow">Chọn phôi</h3><button disabled={busy} onClick={() => setSwapMain(true)}>Đổi chậu chính</button></div>
          <div className="grid">
            {stacks(free).map(({ key, pots }) => {
              const left = pots.filter((p) => !fodder.includes(p.id));
              return <PotCard key={key} pot={pots[0]} count={left.length} selected={left.length < pots.length} disabled={busy || !left.length || used.length >= FORGE.maxFodder}
                note={`Giá trị ${fmt(G.forgePrice(pots[0]))}`} onClick={() => { setShown(null); setFodder([...used.map((p) => p.id), left[0].id]); }} />;
            })}
          </div>
          {!free.length && <p className="muted">Chưa có chậu rảnh. Chậu đang ở trong vườn hoặc đã khóa không làm phôi được.</p>}
        </>
      ) : <h3>Chọn chậu để nâng</h3>}
      {!feeding && (
        <div className="grid">
          {stacks(s.pots).map(({ key, pots }) => <PotCard key={key} pot={pots[0]} count={pots.length} selected={pots.some((p) => p.id === id)} disabled={busy}
            onClick={() => pick(pots[(pots.findIndex((p) => p.id === id) + 1) % pots.length].id)} />)}
        </div>
      )}
    </>
  );
}

function Fuse() {
  const s = useGame();
  const [ids, setIds] = useState<number[]>([]);
  const [busy, suspense] = useSuspense(650);
  const [won, setWon] = useState<{ pot: G.Pot; upgraded: boolean; isNew: boolean; refund: number } | null>(null);
  const free = s.pots.filter((p) => G.isFree(s, p) && potDef(p.def).rarity < 4);
  const [a, b] = ids.map((id) => G.findPot(s, id));
  const pv = a && b ? G.fusePreview(s, a.id, b.id) : null;
  const drop = (id: number) => { setWon(null); setIds((x) => x.filter((y) => y !== id)); };
  const fresh = (defs: string[]) => defs.length > 0 && defs.every((d) => !s.discovered.includes(d));
  const twin = (p: G.Pot) => free.some((q) => q.id !== p.id && q.def === p.def);

  return (
    <>
      <div className="panel center">
        {won ? (
          <>
            <div className="stage gold-win"><span className="aura" aria-hidden /><PotImg def={won.pot.def} size={112} /></div>
            <div><b>{potDef(won.pot.def).name}</b> <RarityTag def={won.pot.def} /></div>
            <div className="result" role="status">
              {won.upgraded ? 'Lên bậc!' : 'Ra chậu cùng bậc.'}{won.isNew ? ' Mẫu mới cho bộ sưu tập.' : ''}{won.refund ? ` Hoàn ${won.refund} Bụi Mây.` : ''}
            </div>
            <button onClick={() => setWon(null)}>Ghép tiếp</button>
          </>
        ) : (
          <>
            <div className={`fuse-row ${busy ? 'merge' : ''}`}>
              {[a, b].map((p, i) => p
                ? <button key={i} className="socket wide" disabled={busy} aria-label={`Bỏ ${potDef(p.def).name}`} onClick={() => drop(p.id)}><PotImg def={p.def} plus={p.plus} size={80} /></button>
                : <span key={i} className="socket wide">Chậu {i + 1}</span>)}
            </div>
            {pv?.ok ? (
              <>
                <div className="odds">
                  <b>{pct(pv.upRate)} lên bậc:</b> {pv.up.map((d) => <PotImg key={d} def={d} size={34} />)}
                  {pv.same.length > 0 && <><b>{pct(1 - pv.upRate)} cùng bậc:</b> {pv.same.map((d) => <PotImg key={d} def={d} size={34} />)}</>}
                </div>
                {(fresh(pv.up) || fresh(pv.same)) && <small>Còn mẫu chưa khám phá nên {pv.same.length && !(fresh(pv.up) && fresh(pv.same)) ? (fresh(pv.up) ? 'khi lên bậc ' : 'khi ra cùng bậc ') : ''}chắc chắn nhận mẫu mới.</small>}
                {(a!.plus > 0 || b!.plus > 0) && <small>Chậu mới bắt đầu ở +0. Bạn được hoàn {pv.refund} Bụi Mây.</small>}
                <button className="primary" disabled={busy || s.gold < pv.fee} onClick={() => { sfx('charge'); suspense(async () => {
                  const r = await act({ type: 'fuse', a: a!.id, b: b!.id });
                  if (r) { setIds([]); setWon(r); sfx(r.upgraded ? 'win' : 'harvest'); }
                }); }}>{busy ? 'Đang ghép…' : s.gold < pv.fee ? `Cần 🪙 ${fmt(pv.fee)}` : `Ghép chậu · 🪙 ${fmt(pv.fee)}`}</button>
              </>
            ) : <p>Ghép hai chậu cùng độ hiếm để khám phá chậu mới. Trượt thì nhận lại một chậu cùng bậc.</p>}
            {!pv?.ok && <table className="rates"><thead><tr><th>Lên bậc</th><th>Cùng mẫu</th><th>Khác mẫu</th></tr></thead><tbody>
              {FUSE_UP.twin.map((r, i) => <tr key={i}><td>{RARITIES[i + 1].name}</td><td>{pct(r)}</td><td>{pct(FUSE_UP.mixed[i])}</td></tr>)}
            </tbody></table>}
            {(!a || potDef(a.def).rarity === 3) && <small>Ghép Huyền Thoại: còn tối đa {FUSE_SURE - s.extra.fuseMiss} lần là chắc chắn ra Thần Thoại.</small>}
          </>
        )}
      </div>
      {free.length ? (
        <div className="grid">
          {stacks(free).map(({ key, pots }) => {
            const left = pots.filter((p) => !ids.includes(p.id));
            return <PotCard key={key} pot={pots[0]} count={left.length} selected={left.length < pots.length}
              onClick={() => { setWon(null); setIds((x) => [...x, left[0].id].slice(0, 2)); }}
              disabled={busy || !left.length || ids.length === 2 || (!!a && potDef(a.def).rarity !== potDef(pots[0].def).rarity)} />;
          })}
        </div>
      ) : <p>Chưa có chậu rảnh. Chậu đang đặt trong vườn hoặc đã khóa không ghép được.</p>}
      {free.length > 1 && !free.some(twin) && <p className="muted">Mẹo: hai chậu trùng mẫu thì tỷ lệ lên bậc cao hơn nhiều.</p>}
    </>
  );
}

function Swap() {
  const s = useGame();
  const [id, setId] = useState<number>();
  const [busy, suspense] = useSuspense(700);
  const [got, setGot] = useState<{ pot: G.Pot; isNew: boolean } | null>(null);
  const free = s.pots.filter((p) => G.isFree(s, p) && !p.plus);
  const pot = free.find((p) => p.id === id);
  const left = store.account.swaps;
  return (
    <>
      <div className="panel center">
        <div className={`stage ${busy ? 'hitting' : got ? 'gold-win' : ''}`} key={`${got?.pot.id}-${busy}`}>
          <span className="aura" aria-hidden />
          {got ? <PotImg def={got.pot.def} size={112} /> : pot ? <PotImg def={pot.def} size={112} /> : <span className="mystery" aria-hidden>🎁</span>}
        </div>
        {got
          ? <div role="status"><b>{potDef(got.pot.def).name}</b> <RarityTag def={got.pot.def} />{got.isNew && <div>Mẫu mới cho bộ sưu tập.</div>}</div>
          : <p>Bỏ một chậu +0 vào hộp, nhận một chậu khác mẫu cùng độ hiếm mà người khác để lại.</p>}
        <button className="primary" disabled={busy || !pot || !left} onClick={() => { sfx('charge'); suspense(async () => {
          const r = await social({ type: 'swap', pot: pot!.id });
          if (r) { setGot(r); setId(undefined); sfx('win'); }
        }); }}>{left ? `Đổi chậu · còn ${left} lần hôm nay` : 'Đã đổi đủ 3 lần hôm nay'}</button>
      </div>
      {free.length ? (
        <div className="grid">
          {stacks(free).map(({ key, pots }) => <PotCard key={key} pot={pots[0]} count={pots.length} selected={pots.some((p) => p.id === id)} disabled={busy}
            onClick={() => { setGot(null); setId(pots[0].id); }} />)}
        </div>
      ) : <p>Chưa có chậu +0 nào rảnh để đổi.</p>}
    </>
  );
}

const WAYS = ['Mua ở Cửa hàng bất cứ lúc nào', 'Quầy chậu mỗi ngày, nhiệm vụ, hoặc ghép hai chậu Thường', 'Quầy chậu mỗi ngày, hoặc ghép hai chậu Hiếm', 'Thỉnh thoảng có ở quầy chậu, hoặc ghép hai chậu Cực Hiếm', 'Không bán. Ghép hai chậu Huyền Thoại'];
function Album() {
  const s = useGame();
  const [open, setOpen] = useState<string | null>(null);
  if (open) return <PotDetail id={open} back={() => setOpen(null)} />;
  return (
    <>
      <p>Đã tìm thấy {s.discovered.length} trên {POTS.length} mẫu chậu. Bấm vào một mẫu để xem kỹ.</p>
      {RARITIES.map((r, rarity) => {
        const all = POTS.filter((p) => p.rarity === rarity);
        return (
          <section key={r.name} className="shelfline">
            <div className="row"><h3 className="grow" style={{ color: r.color }}>{r.name}</h3><small>{all.filter((p) => s.discovered.includes(p.id)).length}/{all.length}</small></div>
            <div className="grid">
              {all.map((p) => {
                const known = s.discovered.includes(p.id), best = Math.max(0, ...s.pots.filter((x) => x.def === p.id).map((x) => x.plus));
                return (
                  <button key={p.id} className={`pot-card ${known ? '' : rarity >= 3 ? 'unknown' : 'missing'}`} style={{ '--rarity': r.color } as React.CSSProperties} onClick={() => setOpen(p.id)}>
                    <PotImg def={p.id} plus={known ? best : 0} />
                    <span className="pot-name">{p.name}</span>
                    <small>{known ? (best ? `Cao nhất +${best}` : 'Đã có') : 'Chưa có'}</small>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}

/** Chậu đã có thì xem trước đủ 16 cấp; chưa có thì xem cách kiếm. */
function PotDetail({ id, back }: { id: string; back: () => void }) {
  const s = useGame();
  const d = potDef(id), known = s.discovered.includes(id), hidden = !known && d.rarity >= 3;
  const best = Math.max(0, ...s.pots.filter((x) => x.def === id).map((x) => x.plus));
  const [plus, setPlus] = useState(best);
  const base = RARITIES[d.rarity].bonus;
  return (
    <>
      <div className="row"><button onClick={back}>‹ Bộ sưu tập</button></div>
      <div className={`panel center ${hidden ? 'unknown' : ''}`}>
        <PotImg def={id} plus={known ? plus : 0} size={168} />
        <div><b>{d.name}{known && plus > 0 ? ` +${plus}` : ''}</b> <RarityTag def={id} /></div>
        {hidden && <p>“{d.hint}”</p>}
        {known ? <small>{plus > best ? 'Chưa đạt cấp này. ' : ''}{bonusText(base + plus * PLUS_BONUS)}</small> : <small>Chậu này khởi đầu với {bonusText(base).toLowerCase()}.</small>}
        {d.rarity > 0 && <Perks rarity={d.rarity} />}
        {!hidden && <Power def={id} />}
      </div>
      {known ? (
        <div className="levels">{Array.from({ length: MAX_PLUS + 1 }, (_, i) => (
          <button key={i} className={i > best ? 'later' : ''} aria-pressed={i === plus} aria-label={`Cấp +${i}${i > best ? ', chưa đạt' : ''}`} onClick={() => setPlus(i)}>
            <PotImg def={id} plus={i} size={52} /><small>+{i}{i > best && ' 🔒'}</small></button>
        ))}</div>
      ) : (
        <><h3>Cách có được</h3><p>{id === 'angel' ? 'Mốc cuối của thành tích Nhà sưu tầm, hoặc ghép hai chậu Huyền Thoại.' : `${WAYS[d.rarity]}.`}{d.rarity > 0 && RACK_PRICE[d.rarity] ? ` Giá ở quầy: 🪙 ${fmt(RACK_PRICE[d.rarity])}.` : ''}</p></>
      )}
    </>
  );
}
