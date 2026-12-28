import { useEffect, useRef, useState } from 'react';
import type { Action } from '../core/actions';
import { POWERS, RARITIES, cropDef, potDef, type Rarity } from '../core/config';
import { isPlaced, itemCrop, mutantOf, type Pot } from '../core/game';
import type { SocialAction, SocialResult } from '../core/social';
import { artUrl, potUrl } from '../game/art';
import { bus, store } from '../store';
import { toast } from './toast';

export const fmt = (n: number) => n.toLocaleString('vi-VN');
/** Số dư trên thanh trên: từ 100 nghìn thì viết gọn. */
export const short = (n: number) => (n < 1e5 ? fmt(n) : n < 1e6 ? `${fmt(Math.floor(n / 1e3))}K` : `${fmt(Math.floor(n / 1e4) / 100)}tr`);
export const pct = (n: number) => (n > 0 && n < 0.01 ? `${(Math.ceil(n * 1000) / 10).toLocaleString('vi-VN')}%` : `${Math.round(n * 100)}%`);

/** Cơ hội thu thêm của một chậu. Trên 100% thì chắc chắn gấp đôi, phần dư là cơ hội gấp ba. */
export const bonusText = (b: number) => (b >= 1 ? `Luôn thu gấp đôi${b > 1 ? `, ${pct(b - 1)} gấp ba` : ''}` : `${pct(b)} cơ hội thu gấp đôi`);

/** Thời lượng thật người chơi phải chờ, đã tính tốc độ chơi thử. */
export function duration(gameMs: number) {
  const sec = Math.ceil(gameMs / store.state.clock.speed / 1000);
  if (sec < 60) return `${sec} giây`;
  if (sec < 3600) return sec % 60 ? `${Math.floor(sec / 60)} phút ${sec % 60} giây` : `${sec / 60} phút`;
  const m = Math.round(sec / 60);
  return m % 60 ? `${Math.floor(m / 60)} giờ ${m % 60} phút` : `${m / 60} giờ`;
}

export function useNow(ms: number) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), ms); return () => clearInterval(t); }, [ms]);
  return store.now();
}

export const itemName = (item: string) => { const m = mutantOf(item); return cropDef(itemCrop(item)).name + (m ? ` ${m.name}` : ''); };
export const prizeText = ({ gold = 0, dust = 0, gems = 0, xp = 0 }: { gold?: number; dust?: number; gems?: number; xp?: number }) => [gold && `🪙 ${fmt(gold)}`, dust && `✨ ${dust}`, gems && `💎 ${gems}`, xp && `${fmt(xp)} XP`].filter(Boolean).join(' · ');

/** Lần đầu có một mẫu Huyền Thoại trở lên thì mở màn riêng. */
function celebrate(r: object, known: string[]) {
  const pot = (r as { pot?: Pot }).pot;
  if (pot && potDef(pot.def).rarity >= 3 && !known.includes(pot.def)) bus.emit('reveal', pot.def);
}

/** Chạy một hành động; nếu bị từ chối thì báo lý do và trả về null. */
export async function act<A extends Action>(action: A) {
  const known = store.state.discovered.slice();
  const r = await store.do(action);
  if (r.ok) { celebrate(r, known); return r; }
  toast((r as { error: string }).error, 'bad');
  return null;
}

/** Như act, cho hành động giữa nhiều người chơi. */
export async function social<A extends SocialAction>(action: A) {
  const known = store.state.discovered.slice();
  const r: SocialResult<A> = await store.social(action);
  if (r.ok) celebrate(r, known);
  if (r.ok) return r as Extract<SocialResult<A>, { ok: true }>;
  toast((r as { error: string }).error, 'bad');
  return null;
}

/** Khóa nút trong lúc chờ server, để bấm nhanh hai lần không thành hai hành động. */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  return [busy, async (job: () => Promise<unknown>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try { await job(); } finally { lock.current = false; setBusy(false); }
  }] as const;
}

export const Art = ({ name, size }: { name: string; size: number }) =>
  <img src={artUrl(name, size)} width={size} height={size} alt="" draggable={false} />;
export const PotImg = ({ def, plus = 0, size = 56 }: { def: string; plus?: number; size?: number }) =>
  <img src={potUrl(def, plus, size)} width={size} height={size} alt="" draggable={false} />;
export const CropImg = ({ crop, size = 38 }: { crop: string; size?: number }) => <Art name={`icon-${crop}`} size={size} />;

/** Ảnh đại diện: `pot:clay` hoặc `crop:carrot`. */
export const Avatar = ({ look, size }: { look: string; size: number }) =>
  look.startsWith('pot:') ? <PotImg def={look.slice(4)} size={size} /> : <CropImg crop={look.slice(5)} size={size} />;

export function RarityTag({ def }: { def: string }) {
  const r = RARITIES[potDef(def).rarity];
  return <span className="rarity" style={{ background: r.color }}>{r.name}</span>;
}

/** Tác dụng chung của một độ hiếm, tính ở cấp +0. */
export function rarityPerks(rarity: Rarity) {
  const r = RARITIES[rarity];
  return [
    r.bonus > 0 && `🌾 ${pct(r.bonus)} cơ hội thu gấp đôi`, r.fast > 0 && `⏱️ Cây chín nhanh hơn ${r.fast}%`,
    r.dust > 0 && `✨ Cơ hội Bụi Mây tăng ${r.dust}%`, r.luck > 100 && `🌈 Dễ ra đột biến gấp ${(r.luck / 100).toLocaleString('vi-VN')} lần`,
  ].filter((x) => x !== false);
}
export const Perks = ({ rarity }: { rarity: Rarity }) => {
  const all = rarityPerks(rarity);
  return all.length ? <ul className="perks">{all.map((x) => <li key={x}>{x}</li>)}</ul> : <small>Chưa có tác dụng thêm, nâng cấp để tăng cơ hội thu gấp đôi.</small>;
};
/** Phép riêng của chậu Thần Thoại. */
export function Power({ def }: { def: string }) {
  const { power } = potDef(def);
  return power ? <p className="power"><b>Phép riêng: {POWERS[power].name}</b>{POWERS[power].text}</p> : null;
}

export function PotCard({ pot, count = 1, note, selected, disabled, onClick }: { pot: Pot; count?: number; note?: string; selected?: boolean; disabled?: boolean; onClick: () => void }) {
  const d = potDef(pot.def);
  const placed = isPlaced(store.state, pot.id);
  return (
    <button className="pot-card" aria-pressed={!!selected} disabled={disabled} onClick={onClick}
      style={{ '--rarity': RARITIES[d.rarity].color } as React.CSSProperties}>
      <PotImg def={pot.def} plus={pot.plus} />
      <span className="pot-name">{d.name}{pot.plus > 0 && ` +${pot.plus}`}</span>
      {count > 1 && <b className="plus">×{count}</b>}
      <small>{note ?? (placed ? (store.state.extra.shop.stands.includes(pot.id) ? 'Ở Tiệm Mây' : 'Trong vườn') : pot.locked ? '🔒 Đã khóa' : RARITIES[d.rarity].name)}</small>
    </button>
  );
}
