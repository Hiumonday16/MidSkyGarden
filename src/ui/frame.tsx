// Khung chung của mọi bảng: đầu bảng, nút "?", phần giữa cuộn riêng và chân bảng giữ nút chính.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const FootContext = createContext<HTMLElement | null>(null);
/** Đặt nút chính ở chân bảng, luôn thấy mà không phải cuộn. Ngoài bảng thì hiện tại chỗ. */
export function Foot({ children }: { children: React.ReactNode }) {
  const el = useContext(FootContext);
  return el ? createPortal(children, el) : null;
}

export function SheetFrame({ title, small, dark, help, onClose, children }: { title: string; small?: boolean; dark?: boolean; help?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  const [asking, setAsking] = useState(false);
  const cb = useRef(onClose);
  cb.current = onClose;
  useEffect(() => {
    ref.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') cb.current(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className={`sheet ${small ? 'small' : ''} ${dark ? 'dark' : ''}`} role="dialog" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="sheet-head">
          <h2 className="grow">{title}</h2>
          {help && <button className="icon ask" aria-label="Giải thích bảng này" aria-expanded={asking} onClick={() => setAsking(!asking)}>?</button>}
          <button className="icon" aria-label="Đóng" onClick={onClose}>✕</button>
        </div>
        {asking && <p className="explain">{help}</p>}
        <FootContext.Provider value={foot}><div className="sheet-body">{children}</div></FootContext.Provider>
        <div className="sheet-foot" ref={setFoot} />
      </section>
    </>
  );
}

/** Tối đa hai câu ngắn cho mỗi bảng. */
export const HELP_TEXT: Record<string, string> = {
  slot: 'Chạm một cây để trồng. Cây hợp nhóm với chậu chín nhanh hơn.',
  crops: 'Cây bạn chọn sẽ trồng vào mọi chậu trống.',
  tier: 'Mỗi tầng thêm 8 ô và cây mới.',
  book: 'Chậu hợp nhóm nào thì trồng cây nhóm đó sẽ chín nhanh hơn.',
  bag: 'Bày nông sản lên quầy để bán. Hàng thừa ủ được thành phân.',
  pots: 'Đập chậu để thu gấp đôi nhiều hơn. Trượt thì rớt cấp, trừ khi bật Bảo vệ chậu.',
  orders: 'Gom đủ món rồi bấm Giao. Đơn trả cao hơn bán ở quầy.',
  shop: 'Quầy chậu đổi hàng mỗi ngày. Trang trí giúp cây chín nhanh hơn.',
  village: 'Xem xếp hạng, mua nông sản và thăm bạn bè.',
  today: 'Xong cả ba nhiệm vụ thì mở rương ngày.',
  stall: 'Bày hàng cho khách mua. Trưng chậu hiếm thì khách trả thêm.',
  wish: 'Chọn quà rồi ước. Nổ vàng 50% ra quà đã chọn, lệch thì lần sau chắc chắn.',
  play: 'Mỗi ngày có 3 lượt có thưởng.',
  journey: 'Xong ba việc để nhận quà và mở chặng sau.',
  helper: 'Người làm trông giúp một tầng cả khi bạn vắng.',
  sit: 'Đặt máy xuống 25 phút, xong thì cây kể chuyện. Đứng dậy sớm không mất gì.',
  folk: 'Giao đơn cho khách quen để được thêm tim. Đủ tim thì họ viết thư.',
  card: 'Kéo vườn tới chỗ đẹp rồi mở bảng này để chụp.',
  spot: 'Đặt đồ để tăng điểm Xanh mát. Đủ bộ được cộng thêm.',
};
