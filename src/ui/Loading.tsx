import { useEffect, useState } from 'react';

/** Màn hình chờ trước khi có dữ liệu vườn. */
export function Loading({ error, retry, home }: { error?: string; retry?: () => void; home?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(t); }, []);
  return (
    <div className="loading" role="status">
      <span aria-hidden>🪴</span>
      <b>{error ?? 'Đang mở vườn…'}</b>
      {error ? <button className="primary" onClick={retry}>Thử lại</button> : slow && <small>Server đang thức dậy, có thể mất khoảng một phút.</small>}
      {error && home && <a href="./">Về vườn của bạn</a>}
    </div>
  );
}
