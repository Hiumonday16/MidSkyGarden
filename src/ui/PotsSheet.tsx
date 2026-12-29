import { useEffect, useRef, useState } from 'react';
import { ALBUMS, RACK_PRICE, KNACKS, MAX_PLUS, FUSE_SURE, FUSE_UP, POTS, PLUS_BONUS, RARITIES, SEASONS, potDef, type PotDef } from '../core/config';
import * as G from '../core/game';
import { sfx } from '../sound';
import { ONLINE, store, useGame } from '../store';
import { Nature, PotCard, PotImg, RarityTag, act, bonusText, fmt, pct, prizeText, useBusy, social, Perks, Power } from './bits';
import { Enhance } from './Enhance';
import { stacks } from './potlist';
import { toast } from './toast';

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
  const ready = G.albumsReady(useGame());
  const [tab, setTab] = useState<Tab>('enhance');
  const tabs: [Tab, string][] = [['enhance', 'Đập chậu'], ['fuse', 'Ghép chậu'], ...(ONLINE ? [['swap', 'Đổi mù'] as [Tab, string]] : []), ['album', 'Bộ sưu tập']];
  return (
    <>
      <div className="seg">{tabs.map(([k, name]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{name}{k === 'album' && ready > 0 && ' •'}</button>)}</div>
      {tab === 'enhance' ? <Enhance initial={initial} /> : tab === 'fuse' ? <Fuse /> : tab === 'swap' ? <Swap /> : <Album />}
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
                {(a!.plus > 0 || b!.plus > 0) && <small>Chậu mới +0, hoàn {pv.refund} Bụi Mây</small>}
                <button className="primary" disabled={busy || s.gold < pv.fee} onClick={() => { sfx('charge'); suspense(async () => {
                  const r = await act({ type: 'fuse', a: a!.id, b: b!.id });
                  if (r) { setIds([]); setWon(r); sfx(r.upgraded ? 'win' : 'harvest'); }
                }); }}>{busy ? 'Đang ghép…' : s.gold < pv.fee ? `Cần 🪙 ${fmt(pv.fee)}` : `Ghép chậu · 🪙 ${fmt(pv.fee)}`}</button>
              </>
            ) : <p>Chọn hai chậu cùng độ hiếm.</p>}
            {!pv?.ok && <table className="rates"><thead><tr><th>Lên bậc</th><th>Cùng mẫu</th><th>Khác mẫu</th></tr></thead><tbody>
              {FUSE_UP.twin.map((r, i) => <tr key={i}><td>{RARITIES[i + 1].name}</td><td>{pct(r)}</td><td>{pct(FUSE_UP.mixed[i])}</td></tr>)}
            </tbody></table>}
            {(!a || potDef(a.def).rarity === 3) && <small>Tối đa {FUSE_SURE - s.extra.fuseMiss} lần ghép Huyền Thoại ra Thần Thoại</small>}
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
      ) : <p>Chưa có chậu rảnh.</p>}
      {free.length > 1 && !free.some(twin) && <p className="muted">Hai chậu trùng mẫu dễ lên bậc hơn.</p>}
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
          : <p>Đổi một chậu +0 lấy chậu khác cùng độ hiếm.</p>}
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

const WAYS = ['Mua ở Cửa hàng bất cứ lúc nào', 'Quầy chậu mỗi ngày, nhiệm vụ, hoặc ghép hai chậu Thường', 'Ước nguyện, mua bằng Kim Cương, hoặc ghép hai chậu Hiếm', 'Ước nguyện, mua bằng Kim Cương, hoặc ghép hai chậu Cực Hiếm', 'Không bán. Ước nguyện, hoặc ghép hai chậu Huyền Thoại'];
function Album() {
  const s = useGame();
  const [open, setOpen] = useState<string | null>(null);
  const [theme, setTheme] = useState(true);
  const [busy, run] = useBusy();
  if (open) return <PotDetail id={open} back={() => setOpen(null)} />;
  const card = (p: PotDef) => {
    const known = s.discovered.includes(p.id), best = Math.max(0, ...s.pots.filter((x) => x.def === p.id).map((x) => x.plus));
    return (
      <button key={p.id} className={`pot-card ${known ? '' : p.rarity >= 3 ? 'unknown' : 'missing'}`} style={{ '--rarity': RARITIES[p.rarity].color } as React.CSSProperties} onClick={() => setOpen(p.id)}>
        <PotImg def={p.id} plus={known ? best : 0} />
        <span className="pot-name">{p.name}</span>
        <small>{known ? (best ? `Cao nhất +${best}` : 'Đã có') : 'Chưa có'}</small>
        {p.knack && <i className="knack" title={p.knack === 'season' ? `Mùa ${SEASONS[p.season!].name}` : KNACKS[p.knack].when}>{KNACKS[p.knack].icon}</i>}
      </button>
    );
  };
  const claim = (id: string) => run(async () => { const r = await act({ type: 'album', id }); if (r) { sfx('level'); toast(`Đủ bộ! ${prizeText(r)}`, 'good'); } });
  return (
    <>
      <div className="row"><p className="grow">Đã có {s.discovered.length}/{POTS.length} mẫu</p>
        <div className="seg small"><button aria-pressed={theme} onClick={() => setTheme(true)}>Chủ đề</button><button aria-pressed={!theme} onClick={() => setTheme(false)}>Độ hiếm</button></div></div>
      {theme ? [...ALBUMS].sort((a, b) => +G.albumReady(s, b.id) - +G.albumReady(s, a.id)).map((x) => {
        const have = G.albumHave(s, x.id), all = x.pots.length, taken = s.extra.albums.includes(x.id);
        return (
          <section key={x.id} className="shelfline">
            <div className="row"><h3 className="grow">{x.icon} {x.name}</h3><small>{have}/{all}</small></div>
            <div className="row reward"><small className="grow">{taken ? '✅ Đã nhận quà' : `Đủ bộ: ${prizeText(x.prize)}`}</small>
              {G.albumReady(s, x.id) && <button className="primary" disabled={busy} onClick={() => claim(x.id)}>Nhận quà</button>}</div>
            {!taken && <div className="meter"><i style={{ width: `${(have / all) * 100}%` }} /></div>}
            <div className="grid">{x.pots.map((id) => card(potDef(id)))}</div>
          </section>
        );
      }) : RARITIES.map((r, rarity) => {
        const all = POTS.filter((p) => p.rarity === rarity);
        return (
          <section key={r.name} className="shelfline">
            <div className="row"><h3 className="grow" style={{ color: r.color }}>{r.name}</h3><small>{all.filter((p) => s.discovered.includes(p.id)).length}/{all.length}</small></div>
            <div className="grid">{all.map(card)}</div>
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
        {hidden ? <p>“{d.hint}”</p> : <p className="tale">{d.story}</p>}
        {known ? <small>{plus > best ? 'Chưa đạt cấp này. ' : ''}{bonusText(base + plus * PLUS_BONUS)}</small> : <small>Chậu này khởi đầu với {bonusText(base).toLowerCase()}.</small>}
        {d.rarity > 0 && <Perks rarity={d.rarity} />}
        {!hidden && <><Nature def={id} /><Power def={id} /></>}
      </div>
      {known ? (
        <div className="levels">{Array.from({ length: MAX_PLUS + 1 }, (_, i) => (
          <button key={i} className={i > best ? 'later' : ''} aria-pressed={i === plus} aria-label={`Cấp +${i}${i > best ? ', chưa đạt' : ''}`} onClick={() => setPlus(i)}>
            <PotImg def={id} plus={i} size={52} /><small>+{i}{i > best && ' 🔒'}</small></button>
        ))}</div>
      ) : (
        <><h3>Cách có được</h3><p>{id === 'angel' ? 'Mốc cuối của thành tích Nhà sưu tầm, hoặc ghép hai chậu Huyền Thoại.' : `${WAYS[d.rarity]}.`}{d.rarity === 1 ? ` Giá ở quầy: 🪙 ${fmt(RACK_PRICE[d.rarity])}.` : ''}</p></>
      )}
    </>
  );
}
