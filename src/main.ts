// Cửa vào: chọn ngôn ngữ trước, rồi mới tải game. Bảng chữ của game tạo ngay lúc tải nên phải biết ngôn ngữ từ đây.
import '@fontsource-variable/nunito';
import '@fontsource-variable/baloo-2';
import './ui/style.css';
import './ui/theme.css';
import { setLang, type Lang } from './i18n';
import { chosenLang, keepLang } from './lang';

const ui = document.getElementById('ui')!;

/** Lỗi giao diện gửi về nhật ký của server, tối đa ba lỗi mỗi lần mở trang, không kèm thông tin người chơi. */
if (import.meta.env.MODE === 'online') {
  let left = 3;
  const send = (message: string, at: string) => { if (left-- > 0) void fetch('/api/oops', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, at }) }).catch(() => {}); };
  addEventListener('error', (e) => { if (e.message) send(e.message, `${e.filename.split('/').pop()}:${e.lineno}:${e.colno}`); });
  addEventListener('unhandledrejection', (e) => send(String((e.reason as Error)?.message ?? e.reason), String((e.reason as Error)?.stack ?? '').split('\n')[1]?.trim() ?? ''));
}

/** Màn đầu tiên của người mới: chọn ngôn ngữ. Máy đặt tiếng gì thì nút đó nằm trên. */
function ask(): Promise<Lang> {
  const all: [Lang, string, string][] = [['vi', 'Tiếng Việt', 'Vào vườn'], ['en', 'English', 'Enter the garden']];
  if (!navigator.languages.some((l) => l.startsWith('vi'))) all.reverse();
  const main = document.createElement('main');
  main.className = 'loading pick';
  main.innerHTML = `<span aria-hidden="true">🪴</span><b>MidSkyGarden</b><h1>${all.map(([l]) => `<span lang="${l}">${l === 'vi' ? 'Chọn ngôn ngữ' : 'Choose your language'}</span>`).join('')}</h1>
    <div class="langs">${all.map(([l, name, sub], i) => `<button lang="${l}" data-lang="${l}" class="${i ? '' : 'primary'}">${name}<small>${sub}</small></button>`).join('')}</div>
    <p><span lang="vi">Đổi lại được trong Cài đặt.</span><span lang="en">You can change it in Settings.</span></p>
    <a href="/terms">Điều khoản · Terms</a> · <a href="/privacy">Riêng tư · Privacy</a>`;
  ui.replaceChildren(main);
  main.querySelector('button')!.focus({ preventScroll: true });
  return new Promise((done) => main.addEventListener('click', (e) => {
    const l = (e.target as HTMLElement).closest('button')?.dataset.lang as Lang | undefined;
    if (l) { keepLang(l); done(l); }
  }));
}

const lang = chosenLang() ?? await ask();
try {
  await setLang(lang);
  await import('./app');
} catch (e) { // bản cũ còn mở trong lúc web vừa cập nhật, hoặc mất mạng
  ui.innerHTML = `<div class="loading"><span aria-hidden="true">🪴</span><b>${lang === 'vi' ? 'Chưa tải được game' : 'Could not load the game'}</b><button class="primary">${lang === 'vi' ? 'Tải lại' : 'Reload'}</button></div>`;
  ui.querySelector('button')!.onclick = () => location.reload();
  throw e;
}
