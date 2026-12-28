// Người làm vườn: chọn người, chọn cây trồng lại, chuẩn bị túi hạt rồi giao một tầng.
import { useState } from 'react';
import { CROPS, HELP, HELPERS, PALS, SLOTS_PER_TIER, cropDef, helperDef, type HelperDef } from '../core/config';
import * as G from '../core/game';
import { helperArt } from '../game/art';
import { sfx } from '../sound';
import { store, useGame } from '../store';
import { Art, CropImg, act, duration, fmt, useBusy, useNow } from './bits';
import { StyleRow, outfit } from './Decor';
import { Foot } from './frame';
import { HELPER_LINES } from './stories';
import { GemBuy } from './sheets';
import { toast } from './toast';

const Face = ({ id, size }: { id: string; size: number }) => <Art name={helperArt(id, 'wave', store.state.extra.wear[id])} size={size} />;
const skills = (h: HelperDef) => [h.pick && 'hái', h.plant && 'trồng lại', h.water && 'tưới'].filter(Boolean).join(', ');
const hours = (h: number) => duration(h * 3_600_000);

/** Lời nói hợp với thời tiết và mức thân thiết. */
function lineOf(id: string, level: number, now: number) {
  const l = HELPER_LINES[id], sky = G.weatherAt(now)?.kind;
  if (sky === 'rain') return l.rain;
  if (sky === 'sun') return l.sun;
  if (G.phaseOf(now) === 3) return l.night;
  return level ? l.pals[Math.min(level, 4) - 1] : l.hello;
}
/** Trò chuyện, tặng quà mỗi ngày và đổi trang phục. */
function Friend({ id }: { id: string }) {
  const s = useGame(), now = useNow(5000);
  const [busy, run] = useBusy();
  const [open, setOpen] = useState(false);
  const pal = s.extra.pals[id] ?? { xp: 0, day: 0 }, level = G.palLevel(pal.xp), like = PALS.likes[id], given = pal.day === s.daily.day, h = helperDef(id);
  const other = Object.keys(s.produce).filter((c) => !c.includes('.') && c !== like && s.produce[c] >= PALS.n).sort((a, b) => cropDef(a).price - cropDef(b).price)[0];
  const give = (crop: string) => run(async () => {
    const r = await act({ type: 'treat', who: id, crop });
    if (r) { sfx(r.up ? 'level' : 'coin'); toast(r.up ? `Bạn và ${h.name} thân hơn rồi, mức ${r.level}` : r.liked ? `${h.name} rất thích món này!` : `${h.name} cảm ơn bạn`, 'good'); }
  });
  return (
    <div className="panel">
      <p className="say">“{lineOf(id, level, now)}”</p>
      <div className="row"><b className="grow">Thân thiết {'💚'.repeat(level)}{'🤍'.repeat(PALS.levels.length - level)}</b><small>{level < PALS.levels.length ? `${pal.xp}/${PALS.levels[level]}` : 'Bạn thân'}</small></div>
      <div className="row">
        <button className="grow gift" disabled={busy || given || (s.produce[like] ?? 0) < PALS.n} onClick={() => give(like)}>{given ? 'Đã tặng hôm nay' : <><CropImg crop={like} size={24} /> <span>Tặng {PALS.n} {cropDef(like).name}</span></>}</button>
        {!given && other && <button className="grow gift" disabled={busy} onClick={() => give(other)}><CropImg crop={other} size={24} /> <span>Tặng {PALS.n} {cropDef(other).name}</span></button>}
        <button aria-expanded={open} onClick={() => setOpen(!open)}>👕</button>
      </div>
      {!given && <small>{h.name} thích {cropDef(like).name} nhất. Mỗi ngày tặng một lần.</small>}
      {level >= PALS.levels.length && <p className="tale">{HELPER_LINES[id].story}</p>}
      {open && <StyleRow slot={id} plain="Thường ngày" preview={(x) => outfit(id, x)} />}
    </div>
  );
}

/** Việc đã làm trong ca, viết thành một câu. */
function Report({ job }: { job: G.Job }) {
  const got = Object.entries(job.got);
  return (
    <>
      <p>{got.length || job.planted || job.watered ? `Đã ${[got.length && 'hái', job.planted && `trồng ${fmt(job.planted)} cây`, job.watered && `tưới ${fmt(job.watered)} lần`].filter(Boolean).join(', ')}.` : 'Chưa có cây nào cần làm.'}</p>
      {got.length > 0 && <div className="needs">{got.map(([c, n]) => <span key={c}><CropImg crop={c} />{fmt(n)}</span>)}</div>}
      {job.xp > 0 && <small>Nông sản đã vào Kho, bạn được {fmt(job.xp)} XP.</small>}
    </>
  );
}

export function HelperSheet({ tier, go }: { tier: number; go: (tier: number) => void }) {
  const s = useGame();
  const now = useNow(1000);
  const [busy, run] = useBusy();
  const [who, setWho] = useState<string | null>(null);
  const [crop, setCrop] = useState<string | null>(null);
  const [bag, setBag] = useState<number | null>(null);
  const jobs = s.extra.helpers.jobs, room = G.helperRoom(s), working = jobs.filter((j) => !j.done).length;
  const job = jobs.find((j) => j.tier === tier);
  const tabs = (
    <div className="levels tiers">{Array.from({ length: s.tiers }, (_, t) => {
      const j = jobs.find((x) => x.tier === t);
      return <button key={t} aria-pressed={t === tier} onClick={() => { setWho(null); go(t); }}>{j ? <Face id={j.who} size={26} /> : <span className="none">·</span>}<small>Tầng {t + 1}{j?.done ? ' ✓' : ''}</small></button>;
    })}</div>
  );
  if (room < 1) return <p>Mở tầng {HELP.from} thì có người tới xin phụ vườn.</p>;

  if (job) {
    const h = helperDef(job.who), all = h.hours * 3_600_000;
    return (
      <>
        {tabs}
        <div className="panel">
          <div className="row"><Face id={job.who} size={72} /><div className="grow"><h3>{h.name}</h3><small>{job.done ? `Đã xong ca ở tầng ${tier + 1}` : `Đang làm ở tầng ${tier + 1}, còn ${duration(job.until - now)}`}</small></div></div>
          {!job.done && <div className="meter"><i style={{ width: `${Math.min(1, 1 - (job.until - now) / all) * 100}%` }} /></div>}
          <Report job={job} />
          {!job.done && job.crop && <p>Túi hạt còn {fmt(job.seeds)} hạt {cropDef(job.crop).name}.{job.seeds ? ' Hết ca thì tiền hạt thừa được trả lại.' : ''}</p>}
          <button className={job.done ? 'primary' : ''} disabled={busy} onClick={() => run(async () => { if (await act({ type: 'dismiss', tier })) sfx('tap'); })}>{job.done ? 'Cảm ơn và giao ca mới' : `Cho nghỉ sớm${job.crop && job.seeds && cropDef(job.crop).seed ? `, nhận lại 🪙 ${fmt(job.seeds * cropDef(job.crop).seed)}` : ''}`}</button>
          {!job.done && helperDef(job.who).feePct > 0 && <small>Cho nghỉ sớm không trả lại tiền thuê.</small>}
        </div>
        <Friend id={job.who} />
      </>
    );
  }

  const h = who ? helperDef(who) : null;
  const placed = s.slots.slice(tier * SLOTS_PER_TIER, (tier + 1) * SLOTS_PER_TIER).filter((x) => x.pot !== null).length;
  const list = CROPS.filter((c) => G.cropUnlocked(s, c.id));
  // Cây lời nhất tính theo số vòng 30 phút người làm phải chờ.
  const rounds = (c: { minutes: number }) => Math.ceil(c.minutes / HELP.round);
  const pick = crop ?? [...list].sort((a, b) => (b.price - b.seed) / rounds(b) - (a.price - a.seed) / rounds(a))[0].id;
  const need = h ? placed * (Math.floor((G.roundsOf(h.id) - 1) / rounds(cropDef(pick))) + 1) : 0, seeds = Math.min(bag ?? need, SLOTS_PER_TIER * (h ? G.roundsOf(h.id) : 0));
  const fee = h ? G.helperFee(s, h.id) : 0, cost = fee + (h?.plant ? seeds * cropDef(pick).seed : 0);
  return (
    <>
      {tabs}
      <p>Giao tầng {tier + 1} cho một người trông giúp. Đang có {working}/{room} người làm{room < HELPERS.length ? `, thêm một chỗ ở tầng ${HELP.from + HELP.every * room}` : ''}.</p>
      <div className="cols">
      <ul className="list">
        {HELPERS.map((x) => {
          const ready = G.helperReady(s, x.id), other = jobs.find((j) => j.who === x.id && !j.done);
          return (
            <li key={x.id}>
              {ready ? (
                <button className="crop" aria-pressed={who === x.id} disabled={busy || !!other} onClick={() => { setWho(x.id); setBag(null); }}>
                  <Face id={x.id} size={50} /><span className="grow"><b>{x.name}</b><small>{other ? `Đang ở tầng ${other.tier + 1}, còn ${duration(other.until - now)}` : `Biết ${skills(x)}. Ca ${hours(x.hours)}`}</small></span>
                  <span>{G.helperFee(s, x.id) ? `🪙 ${fmt(G.helperFee(s, x.id))}` : 'Miễn phí'}</span>
                </button>
              ) : (
                <div className="crop locked"><Face id={x.id} size={50} /><span className="grow"><b>{x.name}</b><small>Biết {skills(x)}. Ca {hours(x.hours)}{x.gems ? ', ở lại mãi' : ''}</small></span>
                  {x.gems ? <GemBuy price={x.gems} label={`Mời ${x.name}`} onBuy={async () => { if (await act({ type: 'buyHelper', who: x.id })) { sfx('level'); toast(`${x.name} đã về vườn bạn`, 'good'); } }}>Mời về</GemBuy> : <span>Cần tầng {x.tiers}</span>}</div>
              )}
            </li>
          );
        })}
      </ul>
      <section>
      {!h && <p className="muted">Chọn một người để giao việc, tặng quà hoặc đổi trang phục.</p>}
      {h && (
        <div className="panel">
          <h3>Giao việc cho {h.name}</h3>
          {!placed && <p>Tầng này chưa có chậu nào, hãy đặt chậu trước.</p>}
          {h.plant && placed > 0 && <>
            <b>Trồng lại cây gì?</b>
            <div className="faces">{list.map((c) => <button key={c.id} aria-label={c.name} aria-pressed={c.id === pick} onClick={() => { setCrop(c.id); setBag(null); }}><CropImg crop={c.id} /></button>)}</div>
            <label className="slide"><span>Túi hạt: {fmt(seeds)} hạt {cropDef(pick).name}</span><b>🪙 {fmt(seeds * cropDef(pick).seed)}</b>
              <input type="range" min={0} max={need} value={seeds} onChange={(e) => setBag(+e.target.value)} /></label>
            <small>{h.name} chỉ dùng hạt trong túi, không lấy thêm Gold của bạn. Hạt thừa được trả lại tiền khi hết ca.</small>
          </>}
          {!h.plant && h.pick && <small>{h.name} không trồng lại, chậu đã hái sẽ để trống tới khi bạn về.</small>}
          <Foot><button className="primary" disabled={busy || !placed || working >= room || s.gold < cost} onClick={() => run(async () => {
            if (await act({ type: 'hire', who: h.id, tier, crop: h.plant && seeds > 0 ? pick : null, seeds: h.plant ? seeds : 0 })) { sfx('plant'); toast(`${h.name} bắt đầu làm ở tầng ${tier + 1}`, 'good'); setWho(null); }
          })}>{working >= room ? 'Đã đủ người làm' : `Giao ca ${hours(h.hours)}`}{cost ? ` · 🪙 ${fmt(cost)}` : ''}</button></Foot>
          {s.gold < cost && <small>Bạn cần thêm {fmt(cost - s.gold)} Gold, hoặc bớt hạt trong túi.</small>}
        </div>
      )}
      {h && <Friend id={h.id} />}
      </section>
      </div>
      <small>Người làm đi một vòng mỗi {duration(HELP.round * 60_000)}. Cây họ hái cho {HELP.xpPct}% XP, không ra Bụi Mây hay đột biến và không tính vào nhiệm vụ.</small>
    </>
  );
}
/** Số ca đã xong đang chờ xem. */
export const shiftsDone = () => store.state.extra.helpers.jobs.filter((j) => j.done).length;
