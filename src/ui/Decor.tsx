// Điểm Xanh mát, đồ trang trí, nền trời, mái tiệm và trang phục.
import { useState } from 'react';
import { DECOR, GREEN, GROUND, SETS, SPOTS, STYLES, groundDef, type StyleDef } from '../core/config';
import * as G from '../core/game';
import { helperArt, sceneUrl } from '../game/art';
import { sfx } from '../sound';
import { bus, useGame } from '../store';
import { Art, act, fmt, useBusy } from './bits';
import { Foot } from './frame';
import { GemBuy } from './sheets';
import { toast } from './toast';

export function GreenPanel() {
  const s = useGame(), g = G.greenOf(s), cur = GREEN.levels[g.level], next = GREEN.levels[g.level + 1];
  const parts: [string, number, number, string][] = [['Trang trí', g.decor, GREEN.decor, 'Đặt đồ'], ['Sạch sẽ', g.clean, GREEN.clean, 'Quét chỗ bẩn'], ['Tươi tốt', g.lush, GREEN.kinds + GREEN.watered, 'Trồng và tưới']];
  return (
    <div className="panel green">
      <div className="row"><b className="grow">🍃 Xanh mát: {cur.name}</b><b>{g.total}/100</b></div>
      <div className="parts">{parts.map(([name, have, max, how]) => <div key={name}><small><b>{name}</b> {have}/{max}</small><div className="meter"><i style={{ width: `${(have / max) * 100}%` }} /></div><small>{how}</small></div>)}</div>
      <small>{cur.fast ? `Cây chín nhanh ${cur.fast}% · khách đông ${cur.guests}%` : 'Trang trí để cây chín nhanh hơn'}{next && ` · ${next.at} điểm: ${next.name}`}</small>
    </div>
  );
}

/** Thanh điểm trang trí hiện ngay ngoài vườn. */
export function GreenBar({ open }: { open: () => void }) {
  const g = G.greenOf(useGame());
  return <button className="greenbar" aria-label={`Trang trí ${g.total} trên 100 điểm, mở phần trang trí`} onClick={open}><span aria-hidden>🍃</span><span className="name">{GREEN.levels[g.level].name}</span><span className="meter"><i style={{ width: `${g.total}%` }} /></span>{g.total}/100</button>;
}

export function DecorShop({ close, decorate }: { close: () => void; decorate: () => void }) {
  const s = useGame();
  const [busy, run] = useBusy();
  const { placed } = s.extra.ground, room = s.tiers * SPOTS - Object.keys(placed).length;
  return (
    <>
      <GreenPanel />
      {Object.keys(SETS).map((set) => {
        const list = GROUND.filter((x) => x.set === set), have = list.filter((x) => Object.values(placed).includes(x.id)).length;
        return (
          <section key={set} className="shelfline">
            <div className="row"><h3 className="grow">Bộ {SETS[set]}</h3><small>{have}/{list.length} · đủ bộ +{GREEN.set} điểm</small></div>
            <div className="goods">{list.map((x) => {
              const own = s.extra.ground.owned[x.id] ?? 0, left = G.groundLeft(s, x.id), open = s.tiers >= x.tier;
              return (
                <div key={x.id} className="ware">
                  <Art name={`ground-${x.id}`} size={72} /><b>{x.name}</b>
                  <small>{open ? `+${own ? Math.floor(x.green / 2) : x.green} điểm${own ? ` · có ${own}${left ? `, ${left} trong kho` : ''}` : ''}` : `Cần tầng ${x.tier}`}</small>
                  <button aria-label={`Mua ${x.name}`} disabled={busy || !open || s.gold < x.price} onClick={() => run(async () => { if (await act({ type: 'ground', id: x.id })) { sfx('coin'); toast(`Đã mua ${x.name}. Bấm Sắp xếp vườn để đặt`, 'good'); } })}>🪙 {fmt(x.price)}</button>
                </div>
              );
            })}</div>
          </section>
        );
      })}
      <section className="shelfline">
        <h3>Cây cảnh cạnh tên tầng</h3>
        <div className="goods">{DECOR.map((d) => {
          const owned = s.decor.includes(d.id), open = s.tiers >= d.tier;
          return (
            <div key={d.id} className="ware">
              <Art name={`decor-${d.id}`} size={72} /><b>{d.name}</b><small>{open ? `+${GREEN.tree} điểm` : `Cần tầng ${d.tier}`}</small>
              <button aria-label={owned ? `Xem ${d.name}` : `Mua ${d.name}`} disabled={busy || (!owned && (!open || s.gold < d.price))} onClick={() => run(async () => {
                if (!owned && !(await act({ type: 'decor', def: d.id }))) return;
                if (!owned) toast(`${d.name} đã có trong vườn`, 'good');
                close();
                bus.emit('toTier', d.tier - 1);
              })}>{owned ? 'Xem' : `🪙 ${fmt(d.price)}`}</button>
            </div>
          );
        })}</div>
      </section>
      <Foot><button className="primary" onClick={decorate}>Sắp xếp vườn{room ? `, còn ${room} chỗ trống` : ''}</button></Foot>
    </>
  );
}

/** Mua và đổi các kiểu của một chỗ mặc. */
export function StyleRow({ slot, plain, preview }: { slot: string; plain: string; preview: (id: string | null) => React.ReactNode }) {
  const s = useGame();
  const [busy, run] = useBusy();
  const [sure, setSure] = useState('');
  const now = s.extra.wear[slot] ?? null;
  const put = (id: string | null) => run(async () => { if (await act({ type: 'wear', slot, id })) sfx('plant'); });
  const buy = async (x: StyleDef) => { if (await act({ type: 'style', id: x.id })) { sfx('level'); toast(`Đã đổi sang ${x.name}`, 'good'); } };
  return (
    <div className="goods">
      <div className="ware">{preview(null)}<b>{plain}</b><button aria-pressed={!now} disabled={busy || !now} onClick={() => put(null)}>{now ? 'Dùng' : 'Đang dùng'}</button></div>
      {STYLES.filter((x) => x.slot === slot).map((x) => {
        const own = s.extra.styles.includes(x.id);
        return (
          <div key={x.id} className="ware">{preview(x.id)}<b>{x.name}</b>
            {own ? <button aria-pressed={now === x.id} disabled={busy || now === x.id} onClick={() => put(x.id)}>{now === x.id ? 'Đang dùng' : 'Dùng'}</button>
              : x.gems ? <GemBuy price={x.gems} label={`Mua ${x.name}`} onBuy={() => buy(x)} />
              : <button disabled={busy || s.gold < x.gold} onClick={() => (x.gold >= 10_000 && sure !== x.id ? setSure(x.id) : run(async () => { await buy(x); setSure(''); }))}>{sure === x.id ? 'Mua thật? ' : ''}🪙 {fmt(x.gold)}</button>}
          </div>
        );
      })}
    </div>
  );
}
export function StyleShop() {
  return (
    <>
      <p>Chỉ để đẹp.</p>
      <h3>Nền trời</h3>
      <StyleRow slot="scene" plain="Trời mây" preview={(id) => <span className="scene" style={{ backgroundImage: `url(${sceneUrl(id ? `bg-${id}` : 'bg-1')})` }} />} />
      <h3>Mặt tiệm</h3>
      <StyleRow slot="front" plain="Mái che" preview={(id) => (id ? <Art name={`front-${id}`} size={104} /> : <span className="big" aria-hidden>🏮</span>)} />
    </>
  );
}
export const outfit = (who: string, id: string | null) => <Art name={helperArt(who, 'wave', id ?? undefined)} size={92} />;

/** Chọn món cho một chỗ đặt đồ. */
export function SpotSheet({ spot, close, shop }: { spot: number; close: () => void; shop: () => void }) {
  const s = useGame();
  const [busy, run] = useBusy();
  const here = s.extra.ground.placed[spot], list = GROUND.filter((x) => G.groundLeft(s, x.id) > 0);
  const lay = (id: string | null) => run(async () => { if (await act({ type: 'lay', spot, id })) { sfx('plant'); close(); } });
  return (
    <>
      {here && <div className="row"><Art name={`ground-${here}`} size={64} /><b className="grow">{groundDef(here).name}</b><button disabled={busy} onClick={() => lay(null)}>Cất vào kho</button></div>}
      {list.length ? <><p>{here ? 'Đổi sang món khác' : 'Chọn một món để đặt vào đây'}</p>
        <div className="goods">{list.map((x) => <button key={x.id} className="ware" disabled={busy} onClick={() => lay(x.id)}><Art name={`ground-${x.id}`} size={72} /><b>{x.name}</b><small>còn {G.groundLeft(s, x.id)}</small></button>)}</div></>
        : <p>Trong kho không còn món nào.</p>}
      <Foot><button onClick={shop}>Mua đồ trang trí</button></Foot>
    </>
  );
}
