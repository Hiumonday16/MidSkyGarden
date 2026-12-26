import { useEffect, useRef, useState } from 'react';
import type { Action } from '../core/actions';
import { RARITIES, potDef } from '../core/config';
import { isPlaced, type Pot } from '../core/game';
import type { SocialAction, SocialResult } from '../core/social';
import { artUrl, potUrl } from '../game/art';
import { store } from '../store';
import { toast } from './toast';

export const fmt = (n: number) => n.toLocaleString('vi-VN');
export const pct = (n: number) => (n > 0 && n < 0.01 ? `${(Math.ceil(n * 1000) / 10).toLocaleString('vi-VN')}%` : `${Math.round(n * 100)}%`);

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

/** Chạy một hành động; nếu bị từ chối thì báo lý do và trả về null. */
export async function act<A extends Action>(action: A) {
  const r = await store.do(action);
  if (r.ok) return r;
  toast((r as { error: string }).error, 'bad');
  return null;
}

/** Như act, cho hành động giữa nhiều người chơi. */
export async function social<A extends SocialAction>(action: A) {
  const r: SocialResult<A> = await store.social(action);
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
  <img src={artUrl(name)} width={size} height={size} alt="" draggable={false} />;
export const PotImg = ({ def, plus = 0, size = 56 }: { def: string; plus?: number; size?: number }) =>
  <img src={potUrl(def, plus)} width={size} height={size} alt="" draggable={false} />;
export const CropImg = ({ crop, size = 38 }: { crop: string; size?: number }) => <Art name={`icon-${crop}`} size={size} />;

export function RarityTag({ def }: { def: string }) {
  const r = RARITIES[potDef(def).rarity];
  return <span className="rarity" style={{ background: r.color }}>{r.name}</span>;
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
      <small>{note ?? (placed ? 'Trong vườn' : pot.locked ? '🔒 Đã khóa' : RARITIES[d.rarity].name)}</small>
    </button>
  );
}
