// Sổ cây trồng: mọi cây xếp theo nhóm và nhóm nhỏ, chạm một cây để xem chi tiết.
import { useState } from 'react';
import { GROUPS, SEASONS, SEASON_PCT, cropDef, type CropGroup } from '../core/config';
import * as G from '../core/game';
import { store, useGame } from '../store';
import { CropImg, duration, fmt } from './bits';
import { GROUP_ORDER, KINDS, regionOf } from './croplist';
import { CROP_STORIES } from './stories';

/** Hàng nút lọc theo nhóm cây, dùng chung cho Sổ cây trồng và bảng chọn cây. */
export function GroupTabs({ value, count, onPick }: { value: CropGroup | ''; count: (g: CropGroup) => string; onPick: (g: CropGroup | '') => void }) {
  return (
    <div className="chips" role="group" aria-label="Lọc theo nhóm cây">
      <button aria-pressed={!value} onClick={() => onPick('')}>Tất cả</button>
      {GROUP_ORDER.map((g) => { const n = count(g); return n ? <button key={g} aria-pressed={value === g} onClick={() => onPick(g)}>{GROUPS[g].icon} {GROUPS[g].name} <small>{n}</small></button> : null; })}
    </div>
  );
}

export function CropBook() {
  const s = useGame(), now = store.now();
  const [group, setGroup] = useState<CropGroup | ''>(''), [pick, setPick] = useState('');
  const ids = (g: CropGroup) => KINDS.filter(([k]) => k === g).flatMap(([, , all]) => all), open = (id: string) => G.cropUnlocked(s, id);
  const c = pick ? cropDef(pick) : null;
  return (
    <>
      <GroupTabs value={group} count={(g) => `${ids(g).filter(open).length}/${ids(g).length}`} onPick={(g) => { setGroup(g); setPick(''); }} />
      {GROUP_ORDER.filter((g) => !group || g === group).map((g) => (
        <section key={g} className="bookgroup">
          <h3>{GROUPS[g].icon} {GROUPS[g].name}</h3>
          {KINDS.filter(([k]) => k === g).map(([, name, all]) => (
            <div key={name} className="kind"><small>{name}</small>
              <div className="plants">{all.map((id) => (
                <button key={id} className={open(id) ? '' : 'later'} aria-pressed={pick === id} aria-label={cropDef(id).name} onClick={() => setPick(pick === id ? '' : id)}>
                  <CropImg crop={id} size={44} /><b>{cropDef(id).name}</b>{G.inSeason(id, now) && <i>{SEASONS[cropDef(id).season!].icon}</i>}</button>))}</div>
              {c && all.includes(c.id) && <div className="panel row">
                <CropImg crop={c.id} size={64} />
                <span className="grow"><b>{c.name}</b>
                  <small>{open(c.id) ? `${duration(c.minutes * 60_000)} · hạt ${fmt(c.seed)} · bán ${fmt(c.price)} · ${c.xp} XP` : `Mở ở cấp ${c.level}, tầng ${c.tier}`}</small>
                  <small>{c.season !== undefined ? `${SEASONS[c.season].icon} Vụ ${SEASONS[c.season].name}, đúng vụ bán thêm ${SEASON_PCT}%` : 'Trồng quanh năm'}</small>
                  {regionOf(c.id) && <small>📍 {regionOf(c.id)}</small>}
                  {CROP_STORIES[c.id] && <small className="tale">{CROP_STORIES[c.id]}</small>}</span></div>}
            </div>))}
        </section>))}
    </>
  );
}

