import { createRoot } from 'react-dom/client';
import '@fontsource-variable/nunito';
import './ui/style.css';
import { App } from './ui/App';
import { Loading } from './ui/Loading';
import { loadArt } from './game/art';
import { startGarden } from './game/GardenScene';
import { trackAway } from './prefs';
import { ONLINE, store } from './store';

const root = createRoot(document.getElementById('ui')!);
// Link vườn công khai dạng /?vuon=MÃ: chỉ xem, không tạo vườn mới cho khách ghé qua.
const code = ONLINE ? new URLSearchParams(location.search).get('vuon') : null;
for (;;) {
  root.render(<Loading />);
  try { await Promise.all([code ? store.visit({ code }) : store.start(), loadArt()]); break; } catch (e) {
    await new Promise<void>((retry) => root.render(<Loading error={(e as Error).message} retry={retry} home={!!code} />));
  }
}
trackAway();
root.render(<App />);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !store.visiting) void store.refresh(); });

// Phaser vẽ chữ lên canvas nên phải đợi font tải xong.
await Promise.race([
  Promise.all([document.fonts.load('800 17px "Nunito Variable"', 'Tầng mây'), document.fonts.load('800 17px "Nunito Variable"', 'ay')]),
  new Promise((r) => setTimeout(r, 2500)),
]).catch(() => {});
startGarden(document.getElementById('garden')!);

if (import.meta.env.DEV) Object.assign(window, { __store: store });
