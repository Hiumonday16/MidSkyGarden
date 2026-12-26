import { useState } from 'react';
import { COMMON_POT_PRICE, CROPS, POTS, TIERS, cropDef, potDef } from '../core/config';
import * as G from '../core/game';
import { ONLINE, bus, store, useGame } from '../store';
import type { Sheet } from './App';
import { PotCard, PotImg, RarityTag, act, duration, fmt, pct, useBusy, useNow } from './bits';
import { toast } from './toast';

export function SlotSheet({ ix, close, open, onPlant }: { ix: number; close: () => void; open: (s: Sheet) => void; onPlant: (c: string) => void }) {
  const s = useGame();
  const now = useNow(250);
  const [busy, run] = useBusy();
  const slot = s.slots[ix];
  if (!slot) return null;
  const pot = G.findPot(s, slot.pot);

  if (!pot) {
    const free = s.pots.filter((p) => !G.isPlaced(s, p.id));
    return free.length ? (
      <>
        <p>Chọn chậu để đặt vào ô này.</p>
        <div className="grid">
          {free.map((p) => <PotCard key={p.id} pot={p} disabled={busy} onClick={() => run(() => act({ type: 'place', slot: ix, pot: p.id }))} />)}
        </div>
      </>
    ) : (
      <>
        <p>Bạn chưa có chậu rảnh nào.</p>
        <button className="primary" onClick={() => open({ kind: 'shop' })}>Mua chậu</button>
      </>
    );
  }

  const plant = slot.plant;
  return (
    <>
      <div className="row">
        <PotImg def={pot.def} size={64} />
        <div className="grow">
          <b>{potDef(pot.def).name}{pot.plus ? ` +${pot.plus}` : ''}</b> <RarityTag def={pot.def} />
          <div className="muted">{pct(G.potBonus(pot))} cơ hội thu gấp đôi</div>
        </div>
        <button onClick={() => open({ kind: 'pots', potId: pot.id })}>Đập chậu</button>
      </div>
      {plant ? (
        <div className="panel">
          <b>{cropDef(plant.crop).icon} {cropDef(plant.crop).name}</b>
          {now >= plant.readyAt ? <p>Đã chín, chạm vào cây để thu hoạch.</p> : (
            <>
              <p>Còn {duration(plant.readyAt - now)}</p>
              <div className="meter"><i style={{ width: `${G.plantProgress(plant, now) * 100}%` }} /></div>
              <button className="primary" disabled={busy || plant.watered}
                onClick={() => run(async () => { if (await act({ type: 'water', slot: ix })) { bus.emit('fx', { slot: ix, text: '💧', burst: '💧' }); close(); } })}>
                {plant.watered ? 'Đã tưới' : 'Tưới nước, giảm 10% thời gian còn lại'}
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <ul className="list">
            {CROPS.map((c) => {
              const unlocked = G.cropUnlocked(s, c.id);
              const cost = G.seedCost(s, c.id);
              return (
                <li key={c.id}>
                  <button className="crop" disabled={busy || !unlocked || s.gold < cost}
                    onClick={() => run(async () => { if (await act({ type: 'plant', slots: [ix], crop: c.id })) { onPlant(c.id); close(); } })}>
                    <span className="big">{unlocked ? c.icon : '🔒'}</span>
                    <span className="grow"><b>{c.name}</b>
                      <small>{unlocked ? `${duration(c.minutes * 60_000)} · bán ${fmt(c.price)} · ${c.xp} XP · ✨\u00a0${(c.dust * 100).toLocaleString('vi-VN')}%` : `Cần cấp ${c.level}, tầng ${c.tier}`}</small>
                    </span>
                    <span>{cost ? `🪙 ${fmt(cost)}` : 'Miễn phí'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button disabled={busy} onClick={() => run(async () => { if (await act({ type: 'take', slot: ix })) close(); })}>Cất chậu vào kho</button>
        </>
      )}
    </>
  );
}

export function TierSheet({ close }: { close: () => void }) {
  const s = useGame();
  const [busy, run] = useBusy();
  const t = TIERS[s.tiers];
  if (!t) return <p>Bạn đã mở hết các tầng mây.</p>;
  const crops = CROPS.filter((c) => c.tier === s.tiers + 1);
  const okLevel = s.level >= t.level, okGold = s.gold >= t.gold;
  return (
    <>
      <h3>Tầng {s.tiers + 1} · {t.name}</h3>
      <p>Thêm 6 ô đặt chậu và cây mới: {crops.map((c) => `${c.icon} ${c.name}`).join(', ')}.</p>
      <ul className="checks">
        <li>{okLevel ? '✅' : '⬜'} Cấp {t.level} (bạn đang cấp {s.level})</li>
        <li>{okGold ? '✅' : '⬜'} {fmt(t.gold)} Gold (bạn có {fmt(s.gold)})</li>
      </ul>
      <button className="primary" disabled={busy || !okLevel || !okGold}
        onClick={() => run(async () => { if (await act({ type: 'tier' })) { toast(`Đã mở ${t.name}!`, 'good'); close(); } })}>
        Mở tầng
      </button>
    </>
  );
}

export function BagSheet() {
  const s = useGame();
  const items = CROPS.filter((c) => s.produce[c.id] > 0);
  const total = items.reduce((a, c) => a + c.price * s.produce[c.id], 0);
  const [busy, run] = useBusy();
  const sell = (a: { type: 'sell'; crop: string; amount: number } | { type: 'sellAll' }) => run(async () => {
    const r = await act(a);
    if (r) toast(`+${fmt(r.gold)} Gold`, 'good');
  });
  if (!items.length) return <p>Kho đang trống. Thu hoạch cây để có nông sản mang bán.</p>;
  return (
    <>
      <ul className="list">
        {items.map((c) => (
          <li key={c.id} className="row">
            <span className="big">{c.icon}</span>
            <span className="grow"><b>{c.name} × {s.produce[c.id]}</b><small>{fmt(c.price)} Gold mỗi cái</small></span>
            <button aria-label={`Bán 1 ${c.name}`} disabled={busy} onClick={() => sell({ type: 'sell', crop: c.id, amount: 1 })}>Bán 1</button>
            <button aria-label={`Bán hết ${c.name}`} disabled={busy} onClick={() => sell({ type: 'sell', crop: c.id, amount: s.produce[c.id] })}>Bán hết</button>
          </li>
        ))}
      </ul>
      <button className="primary" disabled={busy} onClick={() => sell({ type: 'sellAll' })}>Bán tất cả, nhận {fmt(total)} Gold</button>
    </>
  );
}

export function ShopSheet() {
  const s = useGame();
  const [busy, run] = useBusy();
  return (
    <>
      <p>Mỗi chậu Thường giá {fmt(COMMON_POT_PRICE)} Gold. Hai chậu cùng mẫu ghép chắc chắn lên bậc Tốt.</p>
      <ul className="list">
        {POTS.filter((p) => p.rarity === 0).map((p) => (
          <li key={p.id} className="row">
            <PotImg def={p.id} />
            <span className="grow"><b>{p.name}</b><small>Đang có {s.pots.filter((x) => x.def === p.id).length}</small></span>
            <button aria-label={`Mua ${p.name}`} disabled={busy || s.gold < COMMON_POT_PRICE}
              onClick={() => run(async () => { if (await act({ type: 'buy', def: p.id })) toast(`Đã mua ${p.name}`, 'good'); })}>
              🪙 {fmt(COMMON_POT_PRICE)}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function SettingsSheet({ close }: { close: () => void }) {
  const s = useGame();
  const [confirm, setConfirm] = useState(false);
  const [busy, run] = useBusy();
  const copy = async () => {
    const st = s.stats;
    const text = [
      `Vườn Lưng Trời · báo cáo chơi thử M1 (${ONLINE ? `online, mã vườn ${store.player}` : 'offline'})`,
      `Thời gian từ lúc bắt đầu: ${Math.round((Date.now() - st.startedAt) / 60000)} phút (tốc độ hiện tại x${s.clock.speed})`,
      `Cấp ${s.level}, ${s.tiers} tầng, ${s.gold} Gold, ${s.dust} Bụi Mây`,
      `Thu hoạch ${st.harvests}, bán ${st.sold}, kiếm ${st.goldEarned} Gold`,
      `Đập chậu ${st.enhances} lần (trượt ${st.enhanceFails}), fusion ${st.fusions}, tái chế ${st.recycles}`,
      `Bộ sưu tập ${s.discovered.length}/${POTS.length}, chậu cao nhất +${Math.max(0, ...s.pots.map((p) => p.plus))}`,
    ].join('\n');
    try { await navigator.clipboard.writeText(text); toast('Đã sao chép báo cáo', 'good'); }
    catch { toast('Trình duyệt không cho sao chép', 'bad'); }
  };
  return (
    <>
      {ONLINE ? (
        <p className="muted">Vườn được lưu trên server (mã {store.player}). Hãy chơi bằng cùng một trình duyệt để mở lại đúng vườn này.</p>
      ) : <>
      <h3>Tốc độ thời gian</h3>
      <div className="seg">
        {[1, 10, 60].map((v) => (
          <button key={v} aria-pressed={s.clock.speed === v} onClick={() => store.setSpeed(v)}>
            {v === 1 ? 'Bình thường' : `Nhanh ×${v}`}
          </button>
        ))}
      </div>
      <p className="muted">Chỉ có trong bản offline. Tiến trình được lưu trong trình duyệt này.</p>
      </>}
      <h3>Sau khi chơi</h3>
      <button onClick={copy}>Sao chép báo cáo chơi thử</button>
      <h3>Chơi lại</h3>
      {confirm
        ? <div className="row"><span className="grow">Xóa toàn bộ tiến trình?</span>
            <button onClick={() => setConfirm(false)}>Giữ lại</button>
            <button className="danger" disabled={busy} onClick={() => run(async () => {
              try { await store.reset(); close(); } catch (e) { toast((e as Error).message, 'bad'); }
            })}>Xóa và chơi lại</button></div>
        : <button onClick={() => setConfirm(true)}>Chơi lại từ đầu</button>}
    </>
  );
}
