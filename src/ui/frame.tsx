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

/** Tối đa ba câu cho mỗi bảng. */
export const HELP_TEXT: Record<string, string> = {
  slot: 'Chạm một loại cây để trồng ngay. Cây hợp nhóm với chậu nằm trên đầu và chín nhanh hơn. Cây khách đang cần có nhãn "Đơn cần".',
  crops: 'Cây bạn chọn sẽ được trồng vào mọi chậu đang trống. Game gợi ý sẵn một loại theo đơn hàng, nhiệm vụ và giờ bạn hay quay lại.',
  tier: 'Mỗi tầng mây có thêm 8 ô đặt chậu và cây mới. Cần đủ cấp và đủ Gold.',
  bag: 'Nông sản đã hái nằm ở đây. Bày lên quầy thì cứ mỗi phút có một khách ghé mua, cả lúc bạn không mở game. Hàng thừa có thể ủ thành phân.',
  pots: 'Đập chậu tăng cơ hội thu gấp đôi. Trượt thì rớt ngẫu nhiên về một cấp thấp hơn. Bật Bảo vệ chậu và trả thêm Gold thì trượt vẫn giữ nguyên cấp.',
  orders: 'Gom đủ món khách cần rồi bấm Giao. Đơn trả cao hơn bán ở quầy. Vườn càng giá trị thì khách trả càng nhiều.',
  shop: 'Quầy chậu đổi hàng mỗi ngày. Trang trí làm vườn xanh mát hơn, nhờ đó cây chín nhanh hơn một chút và khách tới đông hơn.',
  village: 'Xem xếp hạng, mua nông sản của người khác và thăm bạn bè. Bạn bè tưới cây giúp nhau được mỗi ngày.',
  today: 'Điểm danh, nhiệm vụ và rương của hôm nay. Xong cả ba nhiệm vụ thì mở thêm rương ngày. Ngày mới bắt đầu lúc nửa đêm.',
  stall: 'Bày hàng lên quầy cho khách mua. Trưng chậu hiếm trên bệ thì khách trả thêm tiền.',
  wish: 'Chọn một chậu Huyền Thoại làm quà. Đủ 80 lượt thì chắc chắn nổ vàng, 50% ra đúng quà đã chọn. Nếu lệch, lần nổ vàng sau chắc chắn ra quà đó.',
  play: 'Mỗi ngày có 3 lượt có thưởng. Chơi thêm vẫn được nhưng không có quà.',
  journey: 'Xong ba việc của một chặng thì nhận quà, kinh nghiệm và mở chặng sau.',
  helper: 'Người làm trông giúp một tầng cả khi bạn không mở game. Họ chỉ dùng hạt bạn đưa, hết ca thì trả lại tiền hạt thừa. Tặng quà mỗi ngày để thân hơn.',
  spot: 'Đặt đồ trang trí để tăng điểm Xanh mát. Món thứ hai giống nhau chỉ tính nửa điểm. Đủ một bộ thì được cộng thêm.',
};
