// Xếp và gộp danh sách chậu, dùng chung cho các bảng chọn chậu.
import { potDef } from '../core/config';
import * as G from '../core/game';
import { store } from '../store';

export const sorted = (pots: G.Pot[]) =>
  [...pots].sort((a, b) => potDef(b.def).rarity - potDef(a.def).rarity || a.def.localeCompare(b.def) || b.plus - a.plus);

export interface Stack { key: string; pots: G.Pot[] }
/** Gộp các chậu giống hệt nhau vào một thẻ, vì vườn lớn có thể có vài trăm chậu. */
export function stacks(pots: G.Pot[]): Stack[] {
  const by = new Map<string, Stack>();
  for (const p of sorted(pots)) {
    const key = `${p.def}+${p.plus}/${p.trait ?? ''}/${p.locked ? 'khoa' : G.isPlaced(store.state, p.id) ? 'vuon' : 'kho'}`;
    const s = by.get(key);
    if (s) s.pots.push(p); else by.set(key, { key, pots: [p] });
  }
  return [...by.values()];
}
