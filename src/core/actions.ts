// Mọi hành động của người chơi, gọi theo tên. Bản offline chạy file này; server chạy bản Python tương đương
// (server/app/rules.py). Hai bên được so khớp bằng server/tests/golden.json.
import type { BoostId, Metric, TraitId, WheelId } from './config';
import * as G from './game';
import type { GameState, Pot, Result, Rng } from './game';

export type Action =
  | { type: 'plant'; slots: number[]; crop: string }
  | { type: 'harvest'; slots: number[] }
  | { type: 'water'; slots: number[] }
  | { type: 'place'; slot: number; pot: number }
  | { type: 'take'; slot: number }
  | { type: 'move'; from: number; to: number }
  | { type: 'tier' }
  | { type: 'stock'; item: string; amount: number }
  | { type: 'stockAll'; keep: boolean }
  | { type: 'auto'; on: boolean }
  | { type: 'wish'; wheel: WheelId; n: number; ticket?: boolean }
  | { type: 'aim'; def: string }
  | { type: 'dig'; slot: number }
  | { type: 'boost'; item: BoostId; slot: number; /** Số món dùng liền, mặc định 1. */ n?: number }
  | { type: 'brew'; crop: string; n: number }
  | { type: 'trait'; pot: number; trait: TraitId }
  | { type: 'chest' | 'weekly' | 'comeback' }
  | { type: 'tidy'; spot: number }
  | { type: 'ground'; id: string }
  | { type: 'lay'; spot: number; id: string | null }
  | { type: 'shift'; from: number; to: number }
  | { type: 'style'; id: string }
  | { type: 'wear'; slot: string; id: string | null }
  | { type: 'treat'; who: string; crop: string }
  | { type: 'fill' }
  | { type: 'buy'; def: string; n: number }
  | { type: 'lock'; pot: number }
  | { type: 'enhance'; pot: number; safe?: boolean }
  | { type: 'forge'; pot: number; fodder: number[]; safe?: boolean }
  | { type: 'fuse'; a: number; b: number }
  | { type: 'recycle'; pots: number[] }
  | { type: 'decor'; def: string }
  | { type: 'deliver'; order: number }
  | { type: 'discard'; order: number }
  | { type: 'claim'; quest: string }
  | { type: 'rack'; ix: number }
  | { type: 'checkin' }
  | { type: 'achieve'; id: Metric }
  | { type: 'album'; id: string }
  | { type: 'gift' }
  | { type: 'stand'; ix: number; pot: number | null }
  | { type: 'shelf'; ix: number; item: string | null }
  | { type: 'addStand' }
  | { type: 'greet' }
  | { type: 'gemPot'; def: string }
  | { type: 'gemCrop'; crop: string }
  | { type: 'play'; score: number }
  | { type: 'chapter' }
  | { type: 'hire'; who: string; tier: number; crop: string | null; seeds: number }
  | { type: 'dismiss'; tier: number }
  | { type: 'buyHelper'; who: string }
  | { type: 'sit' | 'rise' | 'tet' }
  | { type: 'letter'; who: string }
  | ({ type: 'look' } & G.Look);

export interface Harvested { slot: number; crop: string; amount: number; dust: number; mutant: string | null; tip: number; egg: boolean }
export interface Results {
  dig: object; boost: { slots: number[]; n: number }; brew: { compost: number }; trait: object; aim: object; chest: G.Won; weekly: G.Won; comeback: G.Won;
  tidy: { clean: number }; ground: object; lay: object; shift: object; style: object; wear: object; treat: { liked: boolean; level: number; up: boolean };
  plant: { planted: number }; harvest: { items: Harvested[]; levelUps: number };
  water: { watered: number[] }; place: object; take: object; move: object; tier: object; lock: object;
  stock: object; stockAll: { stocked: number }; auto: object; wish: { pots: Pot[]; isNew: boolean[] };
  buy: { pot: Pot }; recycle: { dust: number };
  enhance: G.Struck; forge: G.Struck; fill: { placed: number };
  fuse: { pot: Pot; upgraded: boolean; isNew: boolean; refund: number };
  decor: object; discard: object;
  deliver: { gold: number; dust: number; gems: number; silt: number; levelUps: number }; claim: G.Won;
  rack: { pot: Pot }; checkin: G.Won; achieve: G.Won; album: G.Won; gift: { kind: G.EventKind; gold: number; dust: number; item: string | null };
  stand: object; shelf: object; addStand: object; look: object; greet: { guests: number; gold: number };
  gemPot: { pot: Pot }; gemCrop: object; play: { medal: number; gold: number; dust: number; gems: number; xp: number; levelUps: number }; chapter: G.Won & { xp: number; levelUps: number };
  sit: object; rise: G.Rested; letter: G.Won; tet: G.Won & { item: string | null };
  hire: object; dismiss: object; buyHelper: object;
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
        if (r.ok) { items.push({ slot, crop: r.crop, amount: r.amount, dust: r.dust, mutant: r.mutant, tip: r.tip, egg: r.egg }); levelUps += r.levelUps; } else error = r.error;
      }
      if (items.length) G.autoStock(s, now);
      return items.length ? { ok: true, items, levelUps } as Result : { ok: false, error };
    }
    case 'water': {
      const watered: number[] = [];
      let error = 'Không có cây để tưới';
      for (const slot of a.slots) { const r = G.water(s, slot, now); if (r.ok) watered.push(slot); else error = r.error; }
      return watered.length ? { ok: true, watered } as Result : { ok: false, error };
    }
    case 'place': return G.placePot(s, a.slot, a.pot);
    case 'take': return G.removePot(s, a.slot);
    case 'move': return G.movePot(s, a.from, a.to);
    case 'tier': return G.unlockTier(s);
    case 'stock': return G.stock(s, a.item, a.amount, now);
    case 'stockAll': return G.stockAll(s, a.keep, now);
    case 'auto': return G.setAuto(s, a.on, now);
    case 'wish': return G.wish(s, a.wheel, a.n, rng, a.ticket);
    case 'aim': return G.setAim(s, a.def);
    case 'dig': return G.dig(s, a.slot, now);
    case 'boost': return G.boost(s, a.item, a.slot, now, a.n);
    case 'brew': return G.brew(s, a.crop, a.n);
    case 'trait': return G.setTrait(s, a.pot, a.trait);
    case 'chest': return G.openChest(s, rng);
    case 'weekly': return G.openWeek(s, rng);
    case 'comeback': return G.comeback(s, rng);
    case 'tidy': return G.tidyUp(s, a.spot);
    case 'ground': return G.buyGround(s, a.id);
    case 'lay': return G.layGround(s, a.spot, a.id);
    case 'shift': return G.shiftGround(s, a.from, a.to);
    case 'style': return G.buyStyle(s, a.id);
    case 'wear': return G.wear(s, a.slot, a.id);
    case 'treat': return G.treat(s, a.who, a.crop);
    case 'buy': return G.buyPot(s, a.def, a.n);
    case 'fill': return G.fillSlots(s);
    case 'lock': return G.toggleLock(s, a.pot);
    case 'enhance': return G.enhance(s, a.pot, rng, a.safe);
    case 'forge': return G.forge(s, a.pot, a.fodder, rng, a.safe);
    case 'fuse': return G.fuse(s, a.a, a.b, rng);
    case 'recycle': return G.recycle(s, a.pots);
    case 'decor': return G.buyDecor(s, a.def);
    case 'deliver': return G.deliver(s, a.order, now, rng);
    case 'discard': return G.discard(s, a.order, now, rng);
    case 'claim': return G.claim(s, a.quest, rng);
    case 'rack': return G.buyRack(s, a.ix);
    case 'checkin': return G.checkIn(s, rng);
    case 'achieve': return G.achieve(s, a.id, rng);
    case 'album': return G.claimAlbum(s, a.id, rng);
    case 'gift': return G.takeGift(s, now, rng);
    case 'stand': return G.setStand(s, a.ix, a.pot, now);
    case 'shelf': return G.setShelf(s, a.ix, a.item, now);
    case 'addStand': return G.addStand(s);
    case 'greet': return G.greet(s, now);
    case 'gemPot': return G.buyGemPot(s, a.def);
    case 'gemCrop': return G.buyGemCrop(s, a.crop);
    case 'play': return G.playGame(s, a.score);
    case 'chapter': return G.nextChapter(s, rng);
    case 'hire': return G.hire(s, a.who, a.tier, a.crop, a.seeds, now, rng);
    case 'dismiss': return G.dismiss(s, a.tier);
    case 'buyHelper': return G.buyHelper(s, a.who);
    case 'sit': return G.sitDown(s, now);
    case 'rise': return G.standUp(s, now);
    case 'letter': return G.openLetter(s, a.who, rng);
    case 'tet': return G.openTet(s, rng);
    case 'look': return G.setLook(s, a);
  }
}

export const applyAction = <A extends Action>(s: GameState, a: A, now: number, rng: Rng) => {
  G.tick(s, now, rng);
  return run(s, a, now, rng) as ResultOf<A>;
};
