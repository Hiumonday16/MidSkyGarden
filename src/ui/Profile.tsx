// Trang cá nhân của mình và hồ sơ rút gọn của người khác.
import { useEffect, useState } from 'react';
import { ACHIEVEMENTS, ACH_PRIZES, ALBUM_POT, CROPS, POTS, RARITIES, potDef } from '../core/config';
import * as G from '../core/game';
import type { Profile } from '../core/social';
import * as remote from '../remote';
import { ONLINE, store, useGame } from '../store';
import { MembersOnly, NameForm, ShareLink } from './Account';
import type { Sheet } from './App';
import { Avatar, PotImg, act, fmt, prizeText, social, useBusy } from './bits';
import { tr } from '../i18n';
import { toast } from './toast';
import { thank } from './Today';
import { visit } from './Village';

/** Gửi cả bộ vẻ ngoài, chỉ đổi phần được chọn. */
export const changeLook = (next: Partial<G.Look>) => {
  const { look, shop } = store.state.extra;
  return act({ type: 'look', avatar: look.avatar, title: look.title, awning: shop.awning, sign: shop.sign, hello: shop.hello, ...next });
};

function Card({ avatar, name, title, level, tiers, onAvatar }: { avatar: string; name: string; title: string; level: number; tiers: number; onAvatar?: () => void }) {
  return (
    <div className="who">
      {onAvatar ? <button className="face" aria-label="Đổi ảnh đại diện" onClick={onAvatar}><Avatar look={avatar} size={76} /></button> : <span className="face"><Avatar look={avatar} size={76} /></span>}
      <div className="grow"><h3>{name}</h3><span className="title">{tr(title)}</span><small>Cấp {level} · {tiers} tầng mây</small></div>
    </div>
  );
}
const Figures = ({ rows }: { rows: [string, string | number][] }) =>
  <dl className="figures">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{typeof v === 'number' ? fmt(v) : v}</dd></div>)}</dl>;

type Tab = 'me' | 'achievements';
export function ProfileSheet({ open, initial = 'me' }: { open: (s: Sheet) => void; initial?: Tab }) {
  const s = useGame();
  const [tab, setTab] = useState<Tab>(initial);
  const [picking, setPicking] = useState(false);
  const [naming, setNaming] = useState(false);
  const [busy, run] = useBusy();
  const { look, shop } = s.extra, a = store.account;
  const shown = shop.stands.map((id) => G.findPot(s, id)).filter((p) => !!p);
  const faces = [...CROPS.filter((c) => G.cropUnlocked(s, c.id)).map((c) => `crop:${c.id}`), ...POTS.filter((p) => s.discovered.includes(p.id)).map((p) => `pot:${p.id}`)];
  return (
    <>
      <div className="row">
        <div className="seg grow">
          <button aria-pressed={tab === 'me'} onClick={() => setTab('me')}>Hồ sơ</button>
          <button aria-pressed={tab === 'achievements'} onClick={() => setTab('achievements')}>Thành tích</button>
        </div>
      </div>
      {tab === 'achievements' ? <Achievements /> : (
        <>
          <Card avatar={look.avatar} name={a.name ?? 'Người làm vườn'} title={look.title} level={s.level} tiers={s.tiers} onAvatar={() => setPicking(!picking)} />
          {picking && <div className="faces">{faces.map((f) => (
            <button key={f} aria-pressed={f === look.avatar} aria-label={f.startsWith('pot') ? potDef(f.slice(4)).name : CROPS.find((c) => c.id === f.slice(5))!.name} disabled={busy}
              onClick={() => run(async () => { if (await changeLook({ avatar: f })) setPicking(false); })}><Avatar look={f} size={46} /></button>
          ))}</div>}
          <div className="row wrap start">
            <button onClick={() => setPicking(!picking)}>{picking ? 'Đóng chọn ảnh' : 'Đổi ảnh'}</button>
            {a.signedIn && a.name && <button onClick={() => setNaming(!naming)}>{naming ? 'Thôi đổi tên' : 'Đổi tên'}</button>}
          </div>
          {naming && <NameForm done={() => setNaming(false)} />}
          <label className="row">Danh hiệu
            <select className="grow" value={look.title} disabled={busy} onChange={(e) => { const title = e.target.value; void run(() => changeLook({ title })); }}>
              {G.titlesOf(s).map((t) => <option key={t} value={t}>{tr(t)}</option>)}
            </select>
          </label>
          <button onClick={() => open({ kind: 'card' })}>📮 Làm bưu thiếp từ vườn của bạn</button>
          <h3>Chậu tủ</h3>
          {shown.length ? <div className="showcase">{shown.map((p) => <figure key={p.id}><PotImg def={p.def} plus={p.plus} size={78} /><figcaption>{potDef(p.def).name}{p.plus > 0 && ` +${p.plus}`}</figcaption></figure>)}</div>
            : <p className="muted">Chậu bày ở Tiệm Mây sẽ hiện ở đây.</p>}
          <button onClick={() => open({ kind: 'stall' })}>Sắp xếp Tiệm Mây</button>
          <h3>Số liệu</h3>
          <Figures rows={[['Giá trị vườn', G.gardenValue(s)], ['Thu hoạch', s.stats.harvests], ['Đơn đã giao', s.stats.delivered], ['Mẫu chậu', `${s.discovered.length}/${POTS.length}`],
            ['Sao thành thạo', G.metric(s, 'stars')], ['Đột biến', s.extra.mutants], ['Khách đã mua', shop.served], ['Tim nhận được', s.stats.hearts]]} />
          {ONLINE && (a.signedIn && a.name ? <ShareLink /> : <MembersOnly>{null}</MembersOnly>)}
        </>
      )}
    </>
  );
}

function Achievements() {
  const s = useGame();
  const [busy, run] = useBusy();
  return (
    <>
      <p>Xong mốc thứ hai của một thành tích thì nhận thêm danh hiệu.</p>
      <ul className="list">
        {ACHIEVEMENTS.map((a) => {
          const step = G.achStep(s, a.id), goal = a.goals[step], have = G.metric(s, a.id), prize = ACH_PRIZES[step];
          const gift = goal === undefined ? '' : a.id === 'album' && step === a.goals.length - 1 ? `${prizeText(prize)} · 🪴 chậu ${potDef(ALBUM_POT).name}`
            : [prizeText({ ...prize, gold: prize.gold * s.tiers }), prize.pot !== undefined && `🪴 chậu ${RARITIES[prize.pot].name}`].filter(Boolean).join(' · ');
          return (
            <li key={a.id} className="row">
              <span className="big" aria-hidden>{a.icon}</span>
              <span className="grow">
                <b>{a.name}</b> <span className="pips" aria-label={`${step} trên ${a.goals.length} mốc`}>{a.goals.map((_, i) => <i key={i} className={i < step ? 'on' : ''} />)}</span>
                <small>{goal === undefined ? `${fmt(have)} ${a.unit}, đã xong hết` : `${fmt(Math.min(have, goal))}/${fmt(goal)} ${a.unit} · ${gift}`}{step === 1 && ` · danh hiệu ${tr(a.title)}`}</small>
                {goal !== undefined && <span className="meter"><i style={{ width: `${Math.min(1, have / goal) * 100}%` }} /></span>}
              </span>
              {goal !== undefined && have >= goal && <button className="primary" disabled={busy} onClick={() => run(async () => { const r = await act({ type: 'achieve', id: a.id }); if (r) thank(r); })}>Nhận</button>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Hồ sơ của người chơi khác, mở từ bảng xếp hạng hoặc danh sách bạn. */
export function OtherProfile({ name, back, close }: { name: string; back: () => void; close: () => void }) {
  const [p, setP] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [busy, run] = useBusy();
  useEffect(() => { remote.profile(name).then(setP, (e: Error) => setError(e.message)); }, [name]);
  const steps = p ? ACHIEVEMENTS.filter((a) => p.achieved[a.id]) : [];
  return (
    <>
      <div className="row"><button onClick={back}>‹ Quay lại</button></div>
      {!p ? <p className="muted">{error || 'Đang tải…'}</p> : (
        <>
          <Card avatar={p.avatar} name={p.name} title={p.title} level={p.level} tiers={p.tiers} />
          {!p.me && <div className="row wrap start">
            {(p.friend || p.code) && <button className="primary" disabled={busy} onClick={() => run(() => visit(p.friend ? { name: p.name } : { code: p.code! }, close))}>Thăm vườn và tiệm</button>}
            {!p.friend && store.account.name && <button disabled={busy} onClick={() => run(async () => { if (await social({ type: 'befriend', name: p.name })) toast('Đã gửi lời mời', 'good'); })}>Kết bạn</button>}
          </div>}
          {p.showcase.length > 0 && <><h3>Chậu tủ</h3><div className="showcase">{p.showcase.map((x, i) => <figure key={i}><PotImg def={x.def} plus={x.plus} size={78} /><figcaption>{potDef(x.def).name}{x.plus > 0 && ` +${x.plus}`}</figcaption></figure>)}</div></>}
          {steps.length > 0 && <><h3>Thành tích</h3><div className="medals">{steps.map((a) => <span key={a.id}>{a.icon} {a.name} <b>{p.achieved[a.id]}/{a.goals.length}</b></span>)}</div></>}
          <Figures rows={[['Giá trị vườn', p.value], ['Thu hoạch', p.harvests], ['Đơn đã giao', p.delivered], ['Mẫu chậu', `${p.album}/${POTS.length}`], ['Tim', p.hearts]]} />
        </>
      )}
    </>
  );
}
