// Mọi hành động của người chơi, gọi theo tên. Bản offline chạy file này; server chạy bản Python tương đương
// (server/app/rules.py). Hai bên được so khớp bằng server/tests/golden.json.
import { CROPS, type Metric } from './config';
import * as G from './game';
import type { GameState, Pot, Result, Rng } from './game';

export type Action =
  | { type: 'plant'; slots: number[]; crop: string }
  | { type: 'harvest'; slots: number[] }
  | { type: 'water'; slots: number[] }
  | { type: 'place'; slot: number; pot: number }
  | { type: 'take'; slot: number }
  | { type: 'tier' }
  | { type: 'sell'; crop: string; amount: number }
  | { type: 'sellAll' }
  | { type: 'fill' }
  | { type: 'buy'; def: string; n: number }
  | { type: 'lock'; pot: number }
  | { type: 'enhance'; pot: number }
  | { type: 'forge'; pot: number; fodder: number[] }
  | { type: 'fuse'; a: number; b: number }
  | { type: 'recycle'; pot: number }
  | { type: 'decor'; def: string }
  | { type: 'deliver'; order: number }
  | { type: 'discard'; order: number }
  | { type: 'claim'; quest: string }
  | { type: 'rack'; ix: number }
  | { type: 'checkin' }
  | { type: 'achieve'; id: Metric }
  | { type: 'gift' }
  | { type: 'stand'; ix: number; pot: number | null }
  | { type: 'shelf'; ix: number; item: string | null }
  | { type: 'addStand' }
  | { type: 'greet' }
  | ({ type: 'look' } & G.Look);

export interface Harvested { slot: number; crop: string; amount: number; dust: number; mutant: string | null }
interface Won { gold: number; dust: number; pot?: Pot }
export interface Results {
  plant: { planted: number }; harvest: { items: Harvested[]; levelUps: number };
  water: { watered: number[] }; place: object; take: object; tier: object; lock: object;
  sell: { gold: number }; sellAll: { gold: number };
  buy: { pot: Pot }; recycle: { dust: number };
  enhance: { success: boolean; plus: number }; forge: { success: boolean; plus: number }; fill: { placed: number };
  fuse: { pot: Pot; upgraded: boolean; isNew: boolean; refund: number };
  decor: object; discard: object;
  deliver: { gold: number; dust: number; levelUps: number }; claim: Won;
  rack: { pot: Pot }; checkin: Won; achieve: Won; gift: { kind: G.EventKind; gold: number; dust: number; item: string | null };
  stand: object; shelf: object; addStand: object; look: object; greet: { guests: number; gold: number; dust: number };
}
export type ResultOf<A extends Action> = Result<Results[A['type']]>;

function run(s: GameState, a: Action, now: number, rng: Rng): Result {
  switch (a.type) {
    case 'plant': { // trồng được bao nhiêu hay bấy nhiêu, chỉ báo lỗi khi không trồng được cây nào
      let planted = 0;
      for (const ix of a.slots) {
        const r = G.plantCrop(s, ix, a.crop, now);
        if (r.ok) planted++; else if (!planted) return r; else break;
      }
      return { ok: true, planted } as Result;
    }
    case 'harvest': {
      const items: Harvested[] = [];
      let levelUps = 0, error = 'Không có cây để thu hoạch';
      for (const slot of a.slots) {
        const r = G.harvest(s, slot, now, rng);
        if (r.ok) { items.push({ slot, crop: r.crop, amount: r.amount, dust: r.dust, mutant: r.mutant }); levelUps += r.levelUps; } else error = r.error;
      }
      return items.length ? { ok: true, items, levelUps } as Result : { ok: false, error };
    }
    case 'sellAll': {
      let gold = 0;
      for (const c of CROPS) if (s.produce[c.id]) { const r = G.sell(s, c.id, s.produce[c.id]); if (r.ok) gold += r.gold; }
      return gold ? { ok: true, gold } as Result : { ok: false, error: 'Kho đang trống' };
    }
    case 'water': {
      const watered: number[] = [];
      let error = 'Không có cây để tưới';
      for (const slot of a.slots) { const r = G.water(s, slot, now); if (r.ok) watered.push(slot); else error = r.error; }
      return watered.length ? { ok: true, watered } as Result : { ok: false, error };
    }
    case 'place': return G.placePot(s, a.slot, a.pot);
    case 'take': return G.removePot(s, a.slot);
    case 'tier': return G.unlockTier(s);
    case 'sell': return G.sell(s, a.crop, a.amount);
    case 'buy': return G.buyPot(s, a.def, a.n);
    case 'fill': return G.fillSlots(s);
    case 'lock': return G.toggleLock(s, a.pot);
    case 'enhance': return G.enhance(s, a.pot, rng);
    case 'forge': return G.forge(s, a.pot, a.fodder, rng);
    case 'fuse': return G.fuse(s, a.a, a.b, rng);
    case 'recycle': return G.recycle(s, a.pot);
    case 'decor': return G.buyDecor(s, a.def);
    case 'deliver': return G.deliver(s, a.order, now, rng);
    case 'discard': return G.discard(s, a.order, now, rng);
    case 'claim': return G.claim(s, a.quest, rng);
    case 'rack': return G.buyRack(s, a.ix);
    case 'checkin': return G.checkIn(s, rng);
    case 'achieve': return G.achieve(s, a.id, rng);
    case 'gift': return G.takeGift(s, now, rng);
    case 'stand': return G.setStand(s, a.ix, a.pot, now);
    case 'shelf': return G.setShelf(s, a.ix, a.item, now);
    case 'addStand': return G.addStand(s);
    case 'greet': return G.greet(s, now, rng);
    case 'look': return G.setLook(s, a);
  }
}

export const applyAction = <A extends Action>(s: GameState, a: A, now: number, rng: Rng) => {
  G.tick(s, now, rng);
  return run(s, a, now, rng) as ResultOf<A>;
};
