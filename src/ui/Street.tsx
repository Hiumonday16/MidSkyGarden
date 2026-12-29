// Phố Mây: ghé tiệm của bạn bè, tiệm nhiều tim trong tuần và tiệm lạ.
import { AWNINGS } from '../core/config';
import type { ShopCard, Street as StreetData } from '../core/social';
import { tr } from '../i18n';
import * as remote from '../remote';
import { store, useGame } from '../store';
import { ShareLink } from './Account';
import { Avatar, fmt, useBusy } from './bits';
import { HowTo } from './HowTo';
import { Wait, useRemote, visit } from './Village';

/** Mặt tiền nhỏ: mái che, bảng tên, chủ tiệm. */
function Front({ x, go, busy }: { x: ShopCard; go: (x: ShopCard) => void; busy: boolean }) {
  const [a, b] = (AWNINGS.find((v) => v.id === x.awning) ?? AWNINGS[0]).colors;
  return (
    <button className={`front ${x.star ? 'star' : ''}`} disabled={busy || x.me} onClick={() => go(x)} aria-label={`Ghé tiệm của ${x.name}`}>
      <i className="eave" style={{ background: `repeating-linear-gradient(90deg, ${a} 0 14px, ${b} 14px 28px)` }} />
      <span className="face"><Avatar look={x.avatar} size={46} /></span>
      <b>{['', '🥇 ', '🥈 ', '🥉 '][x.star]}{tr(x.sign)}</b>
      <small>{x.me ? 'Tiệm của bạn' : x.name}</small>
      <small>💗 {fmt(x.week || x.hearts)}{x.week > 0 && ' tuần này'}</small>
    </button>
  );
}
export function Street({ close }: { close: () => void }) {
  useGame();
  const [data, load, error] = useRemote<StreetData>(remote.street);
  const [busy, run] = useBusy();
  if (!data) return <Wait error={error} retry={load} />;
  const go = (x: ShopCard) => run(() => visit(x.code ? { code: x.code } : { name: x.name }, close, true));
  const row = (title: string, all: ShopCard[], empty: string) => <><h3>{title}</h3>{all.length ? <div className="street">{all.map((x) => <Front key={x.name} x={x} go={go} busy={busy} />)}</div> : <p className="muted">{empty}</p>}</>;
  return (
    <>
      <HowTo id="street" steps={[
        'Chạm một tiệm để ghé, xem đồ trưng bày và mua nông sản.',
        'Tặng 💗 để cả hai cùng có Gold, mỗi ngày 5 tim.',
        'Muốn có khách ghé tiệm mình thì bật link chia sẻ ở cuối bảng.',
      ]} />
      <button className="primary" disabled={busy || !data.others.length} onClick={() => go(data.others[Math.floor(Math.random() * data.others.length)])}>🎲 Ghé một tiệm bất kỳ</button>
      {row('Nhiều tim tuần này', data.top, 'Tuần này chưa tiệm nào có tim.')}
      <small>Top 3 mỗi tuần nhận mái che và danh hiệu riêng.</small>
      {row('Tiệm của bạn bè', data.friends, 'Chưa có bạn bè nào.')}
      {row('Đi dạo', data.others, 'Chưa có tiệm nào khác mở cửa.')}
      {store.account.name && !data.mine && <div className="panel"><b>Mở tiệm cho khách trên phố</b><ShareLink /></div>}
    </>
  );
}
