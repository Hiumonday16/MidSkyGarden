// Ngôn ngữ đã chọn trên máy này. File riêng vì cần đọc trước khi tải game.
import type { Lang } from './i18n';

const KEY = 'vuon-lung-troi/ngon-ngu';
/** Chưa chọn thì trả về null. Người đã chơi từ trước khi có tiếng Anh vẫn giữ tiếng Việt, không bị hỏi lại. */
export function chosenLang(): Lang | null {
  try {
    const l = localStorage.getItem(KEY);
    if (l === 'vi' || l === 'en') return l;
    return localStorage.getItem('vuon-lung-troi/may-nay') ? 'vi' : null;
  } catch { return null; }
}
export function keepLang(l: Lang) { try { localStorage.setItem(KEY, l); } catch { /* chế độ riêng tư: lần sau hỏi lại */ } }
