import { useEffect, useRef, useState } from 'react';
import { ENHANCE, MAX_PLUS, PITY_STEP, POTS, PLUS_BONUS, RARITIES, potDef } from '../core/config';
import * as G from '../core/game';
import { store, useGame } from '../store';
import { PotCard, PotImg, RarityTag, act, fmt, pct, useBusy } from './bits';
import { toast } from './toast';

const sorted = (pots: G.Pot[]) =>
  [...pots].sort((a, b) => potDef(b.def).rarity - potDef(a.def).rarity || a.def.localeCompare(b.def) || b.plus - a.plus);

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

export function PotsSheet({ initial }: { initial?: number }) {
  const [tab, setTab] = useState<'enhance' | 'fuse' | 'album'>('enhance');
  return (
    <>
      <div className="seg">
        <button aria-pressed={tab === 'enhance'} onClick={() => setTab('enhance')}>Đập chậu</button>
        <button aria-pressed={tab === 'fuse'} onClick={() => setTab('fuse')}>Ghép chậu</button>
        <button aria-pressed={tab === 'album'} onClick={() => setTab('album')}>Bộ sưu tập</button>
      </div>
      {tab === 'enhance' ? <Enhance initial={initial} /> : tab === 'fuse' ? <Fuse /> : <Album />}
    </>
  );
}

function Enhance({ initial }: { initial?: number }) {
  const s = useGame();
  const [id, setId] = useState(initial ?? sorted(s.pots)[0]?.id);
  const [hitting, suspense] = useSuspense(450);
  const [waiting, run] = useBusy();
  const busy = hitting || waiting;
  const [result, setResult] = useState<'win' | 'lose' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const pot = G.findPot(s, id);
  const pick = (x: number) => { setId(x); setResult(null); setConfirm(false); };
  const cost = pot && ENHANCE[pot.plus];
  const rate = pot ? G.enhanceRate(pot) : 0;

  const hit = () => suspense(async () => {
    const r = await act({ type: 'enhance', pot: id! });
    setResult(r && (r.success ? 'win' : 'lose'));
  });

  return (
    <>
      {pot ? (
        <div className="panel center">
          <div className={`stage ${hitting ? 'shake' : result ?? ''}`} key={`${pot.id}-${pot.plus}-${pot.fails}-${hitting}`}>
            <PotImg def={pot.def} size={104} />
            {hitting && <span className="hammer" aria-hidden>🔨</span>}
          </div>
          <div><b>{potDef(pot.def).name} +{pot.plus}</b> <RarityTag def={pot.def} /></div>
          <div className="result" role="status">
            {hitting ? 'Đang đập…' : result === 'win' ? `Thành công! Chậu lên +${pot.plus}` : result === 'lose' ? `Trượt rồi. Chậu vẫn nguyên, lần sau tỷ lệ ${pct(rate)}` : `${pct(G.potBonus(pot))} cơ hội thu gấp đôi`}
          </div>
          {cost ? (
            <>
              <div className="stats">
                <span>Tỷ lệ lần này <b>{pct(rate)}</b></span>
                <span>Bonus <b>{pct(G.potBonus(pot))} → {pct(G.potBonus(pot) + PLUS_BONUS)}</b></span>
              </div>
              {rate < 1 && (
                <small>
                  {pot.fails > 0 ? `Đã trượt ${pot.fails} lần liên tiếp (tỷ lệ gốc ${pct(cost.rate)}). ` : ''}
                  Nếu trượt, lần sau {pct(Math.min(1, rate + PITY_STEP))}. Chắc chắn thành công trong tối đa {G.triesToSure(pot)} lần đập.
                </small>
              )}
              <button className="primary" disabled={busy || s.gold < cost.gold || s.dust < cost.dust} onClick={hit}>
                Đập lên +{pot.plus + 1} · 🪙 {fmt(cost.gold)} · ✨ {cost.dust}
              </button>
              {(s.gold < cost.gold || s.dust < cost.dust) && !busy && (
                <small>{s.gold < cost.gold ? `Thiếu ${fmt(cost.gold - s.gold)} Gold.` : ''} {s.dust < cost.dust ? `Thiếu ${cost.dust - s.dust} Bụi Mây, có thể tái chế chậu dư.` : ''}</small>
              )}
            </>
          ) : <p>Chậu đã đạt cấp tối đa +{MAX_PLUS}.</p>}
          <div className="row wrap">
            <button disabled={busy} onClick={() => run(() => act({ type: 'lock', pot: pot.id }))}>{pot.locked ? 'Bỏ khóa' : 'Khóa giữ lại'}</button>
            {G.isFree(s, pot) && (confirm
              ? <button className="danger" disabled={busy} onClick={() => run(async () => {
                  const r = await act({ type: 'recycle', pot: pot.id });
                  if (r) { toast(`+${r.dust} Bụi Mây`, 'good'); pick(sorted(store.state.pots)[0]?.id); }
                })}>Chắc chắn tái chế</button>
              : <button disabled={busy} onClick={() => setConfirm(true)}>Tái chế, nhận ✨ {RARITIES[potDef(pot.def).rarity].recycle}</button>)}
          </div>
        </div>
      ) : <p>Chọn một chậu bên dưới.</p>}
      <div className="grid">
        {sorted(s.pots).map((p) => <PotCard key={p.id} pot={p} selected={p.id === id} disabled={busy} onClick={() => pick(p.id)} />)}
      </div>
    </>
  );
}

function Fuse() {
  const s = useGame();
  const [ids, setIds] = useState<number[]>([]);
  const [busy, suspense] = useSuspense(650);
  const [won, setWon] = useState<{ pot: G.Pot; upgraded: boolean; isNew: boolean; refund: number } | null>(null);
  const free = sorted(s.pots.filter((p) => G.isFree(s, p) && potDef(p.def).rarity < 3));
  const [a, b] = ids.map((id) => G.findPot(s, id));
  const pv = a && b ? G.fusePreview(s, a.id, b.id) : null;
  const toggle = (id: number) => { setWon(null); setIds((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id].slice(0, 2))); };
  const fresh = (defs: string[]) => defs.length > 0 && defs.every((d) => !s.discovered.includes(d));
  const twin = (p: G.Pot) => free.some((q) => q.id !== p.id && q.def === p.def);

  return (
    <>
      <div className="panel center">
        {won ? (
          <>
            <div className="stage win"><PotImg def={won.pot.def} size={112} /></div>
            <div><b>{potDef(won.pot.def).name}</b> <RarityTag def={won.pot.def} /></div>
            <div className="result" role="status">
              {won.upgraded ? 'Lên bậc!' : 'Ra chậu cùng bậc.'}{won.isNew ? ' Mẫu mới cho bộ sưu tập.' : ''}{won.refund ? ` Hoàn ${won.refund} Bụi Mây.` : ''}
            </div>
            <button onClick={() => setWon(null)}>Ghép tiếp</button>
          </>
        ) : (
          <>
            <div className={`fuse-row ${busy ? 'merge' : ''}`}>
              <div className="socket">{a ? <PotImg def={a.def} size={80} /> : 'Chậu 1'}</div>
              <span className="big">+</span>
              <div className="socket">{b ? <PotImg def={b.def} size={80} /> : 'Chậu 2'}</div>
            </div>
            {pv?.ok ? (
              <>
                <div className="odds">
                  <b>{pct(pv.upRate)} lên bậc:</b> {pv.up.map((d) => <PotImg key={d} def={d} size={34} />)}
                  {pv.same.length > 0 && <><b>{pct(1 - pv.upRate)} cùng bậc:</b> {pv.same.map((d) => <PotImg key={d} def={d} size={34} />)}</>}
                </div>
                {(fresh(pv.up) || fresh(pv.same)) && <small>Còn mẫu chưa khám phá nên {pv.same.length && !(fresh(pv.up) && fresh(pv.same)) ? (fresh(pv.up) ? 'khi lên bậc ' : 'khi ra cùng bậc ') : ''}chắc chắn nhận mẫu mới.</small>}
                {(a!.plus > 0 || b!.plus > 0) && <small>Chậu mới bắt đầu ở +0. Bạn được hoàn {pv.refund} Bụi Mây.</small>}
                <button className="primary" disabled={busy || s.gold < pv.fee} onClick={() => suspense(async () => {
                  const r = await act({ type: 'fuse', a: a!.id, b: b!.id });
                  if (r) { setIds([]); setWon(r); }
                })}>{busy ? 'Đang ghép…' : s.gold < pv.fee ? `Cần 🪙 ${fmt(pv.fee)}` : `Ghép chậu · 🪙 ${fmt(pv.fee)}`}</button>
              </>
            ) : <p>Chọn hai chậu cùng độ hiếm. Cùng mẫu thì chắc chắn lên bậc, khác mẫu thì 40%.</p>}
          </>
        )}
      </div>
      {free.length ? (
        <div className="grid">
          {free.map((p) => (
            <PotCard key={p.id} pot={p} selected={ids.includes(p.id)} onClick={() => toggle(p.id)}
              disabled={busy || (!ids.includes(p.id) && (ids.length === 2 || (!!a && potDef(a.def).rarity !== potDef(p.def).rarity)))} />
          ))}
        </div>
      ) : <p>Chưa có chậu rảnh. Chậu đang đặt trong vườn hoặc đã khóa không ghép được.</p>}
      {free.length > 1 && !free.some(twin) && <p className="muted">Mẹo: mua thêm một chậu trùng mẫu để ghép chắc chắn lên bậc.</p>}
    </>
  );
}

function Album() {
  const s = useGame();
  return (
    <>
      <p>Đã tìm thấy {s.discovered.length} trên {POTS.length} mẫu chậu.</p>
      <div className="grid">
        {POTS.map((p) => {
          const known = s.discovered.includes(p.id);
          return (
            <div key={p.id} className={`pot-card ${known ? '' : 'unknown'}`} style={{ '--rarity': RARITIES[p.rarity].color } as React.CSSProperties}>
              <PotImg def={p.id} />
              <span className="pot-name">{known ? p.name : 'Chưa rõ'}</span>
              <small>{RARITIES[p.rarity].name}</small>
            </div>
          );
        })}
      </div>
    </>
  );
}
