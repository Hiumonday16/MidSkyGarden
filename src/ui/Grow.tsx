// Bảng của một ô trồng, bảng chọn cây cho mọi chậu trống, và giúp vườn bạn bè.
import { useState } from 'react';
import { AID, BOOSTS, CROPS, GROUPS, SEASONS, SEASON_PCT, SLOTS_PER_TIER, STARS, STAR_CUT, WINGS_PCT, cropDef, potDef, type BoostId, type CropDef, type CropGroup } from '../core/config';
import * as G from '../core/game';
import { bus, store, useGame } from '../store';
import { sfx } from '../sound';
import type { Sheet } from './App';
import { locale } from '../i18n';
import { Art, CropImg, ITEMS, Nature, PotCard, PotImg, Power, RarityTag, act, bonusText, duration, fmt, guestOf, rarityPerks, social, traitText, useBusy, useNow } from './bits';
import { GroupTabs } from './CropBook';
import { Foot } from './frame';
import { stacks } from './potlist';
import { GemBuy } from './sheets';
import { CROP_STORIES } from './stories';
import { toast } from './toast';

/** Lý do game gợi ý trồng một loại cây. */
export function whyText(h: G.Hint) {
  if (h.why === 'order') return `đơn của ${guestOf(h.order!).name} còn thiếu ${h.n}`;
  if (h.why === 'quest') return `nhiệm vụ còn thiếu ${h.n} cây`;
  return 'lời nhất cho tới lúc bạn quay lại';
}

/** Danh sách cây để trồng. `ix` là ô sẽ trồng, dùng để tính giờ chín và cây hợp chậu. */
function CropList({ ix, busy, plant }: { ix: number; busy: boolean; plant: (crop: string) => void }) {
  const s = useGame(), now = store.now(), pot = G.findPot(s, s.slots[ix]?.pot ?? null);
  const need = G.lacking(s, now), quest = G.questsOf(s.daily.day).some((q) => q.kind === 'harvest' && !s.daily.claimed.includes(q.id) && G.questDone(s, q) < q.goal);
  const fits = (c: CropDef) => !!pot && G.fits(pot.def, c.id);
  const open = CROPS.filter((c) => G.cropUnlocked(s, c.id)).reverse(), quick = quest ? G.suggest({ ...s, orders: [] }, now, 30).crop : '';
  const rank = (c: CropDef) => (need[c.id] ? 2 : 0) + (fits(c) ? 1 : 0);
  open.sort((a, b) => rank(b) - rank(a));
  const [group, setGroup] = useState<CropGroup | ''>('');
  return (<>
    {open.length > 8 && <GroupTabs value={group} count={(g) => { const n = open.filter((c) => c.group === g).length; return n ? String(n) : ''; }} onPick={setGroup} />}
    <ul className="crops">
      {[...open, ...G.nextCrops(s)].filter((c) => !group || c.group === group).map((c) => {
        const time = duration(G.growMs(s, c.id, ix, now)), season = c.season !== undefined && G.inSeason(c.id, now);
        if (!G.cropUnlocked(s, c.id)) return (
          <li key={c.id} className="crop locked">
            <CropImg crop={c.id} /><span className="grow"><b>{c.name}</b><small>Mở ở cấp {c.level}, tầng {c.tier}. {time}, bán {fmt(c.price)}</small></span>
            <GemBuy price={G.gemCropPrice(c.id)} label={`Mở sớm ${c.name}`} onBuy={async () => { if (await act({ type: 'gemCrop', crop: c.id })) { sfx('level'); toast(`Đã mở khóa ${c.name}`, 'good'); } }}>Mở sớm</GemBuy>
          </li>
        );
        const cost = G.seedCost(s, c.id), stars = G.stars(s, c.id);
        return (
          <li key={c.id}>
            <button className="crop" data-guide="crop" disabled={busy || s.gold < cost} onClick={() => plant(c.id)}>
              <CropImg crop={c.id} size={44} />
              <span className="grow"><b>{c.name}</b>{stars > 0 && <span className="stars" aria-label={`${stars} sao thành thạo`}>{'★'.repeat(stars)}</span>}
                <small>{`${time} · bán ${fmt(c.price)} · ${c.xp} XP · ✨ ${(c.dust * 100).toLocaleString(locale)}%`}</small>
                {(need[c.id] || c.id === quick || fits(c) || season) && <span className="tags">
                  {need[c.id] > 0 && <i className="want">Đơn cần {need[c.id]}</i>}{c.id === quick && <i className="want">Nhiệm vụ</i>}
                  {fits(c) && <i className="fit">{GROUPS[c.group].icon} Hợp chậu</i>}{season && <i className="ripe">{SEASONS[c.season!].icon} Đúng vụ +{SEASON_PCT}%</i>}
                </span>}
              </span>
              <span>{cost ? `🪙 ${fmt(cost)}` : 'Miễn phí'}</span>
            </button>
          </li>
        );
      })}
    </ul>
  </>);
}

/** Chọn một loại cây để trồng vào mọi chậu trống. */
export function CropsSheet({ close, slots }: { close: () => void; slots: number[] }) {
  useGame();
  const [busy, run] = useBusy();
  if (!slots.length) return <p>Mọi chậu đều đang có cây.</p>;
  return <><p>Trồng vào {slots.length} chậu đang trống.</p>
    <CropList ix={slots[0]} busy={busy} plant={(crop) => run(async () => { const r = await act({ type: 'plant', slots, crop }); if (r) { sfx('plant'); toast(`Đã trồng ${r.planted} cây ${cropDef(crop).name}`, 'good'); close(); } })} /></>;
}

export function SlotSheet({ ix, close, open }: { ix: number; close: () => void; open: (s: Sheet) => void }) {
  const s = useGame();
  const now = useNow(250);
  const [busy, run] = useBusy();
  const [sure, setSure] = useState(false);
  const slot = s.slots[ix];
  if (!slot) return null;
  const pot = G.findPot(s, slot.pot);

  if (!pot) {
    const free = s.pots.filter((p) => !G.isPlaced(s, p.id));
    const holes = s.slots.filter((x) => x.pot === null).length;
    return free.length ? (
      <>
        <p>Chọn một chậu cho ô này.</p>
        <div className="grid">{stacks(free).sort((a, b) => G.potPower(b.pots[0]) - G.potPower(a.pots[0])).map(({ key, pots }) => <PotCard key={key} pot={pots[0]} count={pots.length} disabled={busy} onClick={() => run(() => act({ type: 'place', slot: ix, pot: pots[0].id }))} />)}</div>
        {holes > 1 && <Foot><button className="primary" disabled={busy} onClick={() => run(async () => { if (await act({ type: 'fill' })) close(); })}>Đặt chậu tốt nhất vào {Math.min(holes, free.length)} ô trống</button></Foot>}
      </>
    ) : <><p>Bạn chưa có chậu rảnh nào.</p><Foot><button className="primary" onClick={() => open({ kind: 'shop' })}>Mua chậu</button></Foot></>;
  }

  const plant = slot.plant, resting = (slot.rest ?? 0) - now, grown = plant ? G.plantProgress(plant, now) : 0, near = G.nearPct(s, ix);
  const { bag, today } = s.extra, left = (['sundial', 'silt', 'compost'] as BoostId[]).filter((k) => !plant?.used?.includes(k)), items = left.filter((k) => bag[k] > 0);
  const plan = plant ? G.boostPlan(s, plant, now) : null;
  /** Dùng lần lượt các món cho cây này, rồi đóng bảng và diễn từng món. */
  const speedUp = (list: BoostId[]) => run(async () => {
    const shown: { item: BoostId; slots: number[] }[] = [];
    for (const item of list) { const r = await act({ type: 'boost', item, slot: ix }); if (!r) break; shown.push({ item, slots: r.slots }); }
    if (!shown.length) return;
    close(); sfx('water');
    shown.forEach((b, i) => setTimeout(() => bus.emit('boost', b), i * 1500));
    toast(`Đã dùng ${shown.map((b) => ITEMS[b.item].name).join(', ')}`, 'good');
  });
  const crop = plant && cropDef(plant.crop), wet = plant ? G.afterWater(plant, now) : 0;
  return (
    <div className="cols">
      <section>
        <div className="row">
          <PotImg def={pot.def} plus={pot.plus} size={84} />
          <div className="grow">
            <b className={pot.plus >= 16 ? 'seven' : ''}>{potDef(pot.def).name}{pot.plus ? ` +${pot.plus}` : ''}</b> <RarityTag def={pot.def} />
            <div className="muted">{bonusText(G.potBonus(pot))}</div>
            {traitText(pot) && <small>{traitText(pot)}</small>}
          </div>
        </div>
        <Nature def={pot.def} crop={plant?.crop} />
        {potDef(pot.def).rarity > 0 && <small>{rarityPerks(potDef(pot.def).rarity).slice(1).join(' · ')}</small>}
        {near > 0 && <small>🤝 Chậu bên cạnh cho thêm {near}% cơ hội thu gấp đôi</small>}
        {G.winged(s, ix) && <small>🪽 Được đôi cánh cùng tầng che chở, chín nhanh thêm {WINGS_PCT}%</small>}
        <Power def={pot.def} />
        <div className="row">
          <button className="grow" onClick={() => open({ kind: 'pots', potId: pot.id })}>Đập chậu</button>
          {!plant && <button className="grow" disabled={busy} onClick={() => run(async () => { if (await act({ type: 'take', slot: ix })) close(); })}>Cất chậu vào kho</button>}
        </div>
      </section>
      <section>
        {plant && crop ? <>
          <div className="panel">
            <div className="row"><CropImg crop={plant.crop} size={52} /><span className="grow"><b>{crop.name}</b><small><Mastery crop={plant.crop} /></small></span></div>
            {now >= plant.readyAt ? <p>Đã chín, chạm vào cây để thu hoạch.</p> : <><p>Còn {duration(plant.readyAt - now)}</p><div className="meter"><i style={{ width: `${grown * 100}%` }} /></div></>}
            {CROP_STORIES[crop.id] && <p className="tale">{CROP_STORIES[crop.id]}</p>}
          </div>
          {now < plant.readyAt && <>
            {plant.helped && <small>💚 Bạn bè đã giúp cây này.</small>}
            <h3>Tăng tốc</h3>
            {!left.length ? <small>Cây này đã dùng đủ ba món.</small> : items.length ? <>
              {plan!.items.length > 1 && <button className="charge" disabled={busy} onClick={() => speedUp(plan!.items)}>⏱️ Dùng cả {plan!.items.length} món: {leftText(plan!.readyAt - now)}</button>}
              <div className="boosts">{items.map((k) => (
                <button key={k} disabled={busy || today.boosts >= BOOSTS.perDay} onClick={() => speedUp([k])}>
                  <Art name={`item-${k}`} size={40} /><span className="grow"><b>{ITEMS[k].name} ×{bag[k]}</b><small>{ITEMS[k].text}</small><small className="after">{leftText(G.afterBoost(plant, k, now) - now)}</small></span></button>
              ))}</div>
              <small>Mỗi món dùng một lần cho mỗi cây · hôm nay {today.boosts}/{BOOSTS.perDay}</small>
            </> : <small>Kiếm thêm từ nhiệm vụ, đơn hàng và cây đậu.</small>}
            <div className="row"><Art name="item-shovel" size={36} /><small className="grow">{sure ? 'Cây lớn quá nửa, đào sẽ mất cây.' : 'Đào bỏ: mất hạt, ô nghỉ 1 phút'}</small>
              <button className={sure ? 'danger' : ''} disabled={busy} onClick={() => (grown > 0.5 && !sure ? setSure(true) : run(async () => { if (await act({ type: 'dig', slot: ix })) { sfx('plant'); close(); bus.emit('boost', { item: 'dig', slots: [ix] }); } }))}>{sure ? 'Vẫn đào' : 'Đào cây'}</button></div>
            <Foot><button className="water" disabled={plant.watered} onClick={() => { bus.emit('water', ix); close(); }}>{plant.watered ? '💧 Đã tưới' : (plant.readyAt - wet > 60_000 ? `💧 Tưới nước: ${leftText(wet - now)}` : '💧 Tưới nước, cây đã nhanh tối đa')}</button></Foot>
          </>}
        </> : resting > 0 ? <div className="panel"><p>Ô vừa đào đang nghỉ, còn {duration(resting)} nữa thì trồng lại được.</p></div>
          : <CropList ix={ix} busy={busy} plant={(c) => run(async () => { if (await act({ type: 'plant', slots: [ix], crop: c })) { sfx('plant'); close(); } })} />}
      </section>
    </div>
  );
}

const leftText = (ms: number) => (ms > 0 ? `còn ${duration(ms)}` : 'chín ngay');

/** Trồng một loại đủ nhiều thì lên sao và chín nhanh hơn. */
function Mastery({ crop }: { crop: string }) {
  const s = useGame(), n = G.stars(s, crop), grown = s.extra.grown[crop] ?? 0;
  return <><span className="stars">{'★'.repeat(n)}{'☆'.repeat(STARS.length - n)}</span> {n < STARS.length ? `Thu hoạch ${fmt(grown)}/${fmt(STARS[n])} để lên sao, mỗi sao chín nhanh hơn ${STAR_CUT}%` : 'Đã thành thạo'}</>;
}

/** Chạm vào một cây khi thăm vườn: bạn bè thì tưới hoặc bón phân giúp được. */
export function AidSheet({ ix, close }: { ix: number; close: () => void }) {
  const mine = useGame();
  const now = useNow(500);
  const [busy, run] = useBusy();
  const g = store.visiting!, slot = g.state.slots[ix], plant = slot?.plant, pot = G.findPot(g.state, slot?.pot ?? null);
  const { helps } = mine.extra.today, here = helps[g.name] ?? 0, all = Object.values(helps).reduce((a, n) => a + n, 0);
  const help = (how: 'water' | 'feed') => run(async () => {
    const r = await social({ type: 'aid', name: g.name, slot: ix, how });
    if (r) { sfx('water'); if (how === 'water') bus.emit('watering', [ix]); else bus.emit('boost', { item: 'compost', slots: [ix] }); toast(`Đã giúp ${g.name}, +${r.xp} XP`, 'good'); close(); }
    await store.revisit();
  });
  const growing = !!plant && now < plant.readyAt;
  return (
    <>
      <div className="row">
        {pot && <PotImg def={pot.def} plus={pot.plus} size={84} />}
        <div className="grow">{pot && <><b className={pot.plus >= 16 ? 'seven' : ''}>{potDef(pot.def).name}{pot.plus ? ` +${pot.plus}` : ''}</b> <RarityTag def={pot.def} /></>}
          <p>{!plant ? 'Chậu đang trống.' : growing ? `${cropDef(plant.crop).name}, còn ${duration(plant.readyAt - now)}` : `${cropDef(plant.crop).name} đã chín, chờ chủ vườn hái.`}</p></div>
        {plant && <CropImg crop={plant.crop} size={52} />}
      </div>
      {!g.friend ? <p>{store.player ? 'Kết bạn với chủ vườn thì bạn tưới và bón phân giúp được.' : 'Mở vườn của bạn rồi kết bạn để giúp nhau tưới cây.'}</p> : growing && <>
        {plant.helped ? <p>Cây này đã có người giúp rồi.</p> : <Foot>
          <button className="water" disabled={busy || plant.watered || here >= AID.perGarden || all >= AID.perDay} onClick={() => help('water')}>{plant.watered ? '💧 Cây đã được tưới' : `💧 Tưới giúp, +${AID.waterXp} XP`}</button>
          <button className="primary" disabled={busy || !mine.extra.bag.compost || here >= AID.perGarden || all >= AID.perDay} onClick={() => help('feed')}>🌱 Bón phân giúp, +{AID.feedXp} XP</button>
        </Foot>}
        <small>Bón phân tốn 1 Phân hữu cơ (có {mine.extra.bag.compost}) · hôm nay đã giúp {here}/{AID.perGarden}, tất cả {all}/{AID.perDay}</small>
      </>}
    </>
  );
}
export const tierOf = (ix: number) => `Ô ${(ix % SLOTS_PER_TIER) + 1}, tầng ${Math.floor(ix / SLOTS_PER_TIER) + 1}`;
