import { createRoot } from 'react-dom/client';
import '@fontsource-variable/nunito';
import './ui/style.css';
import { App } from './ui/App';
import { Loading } from './ui/Loading';
import { loadArt } from './game/art';
import { startGarden } from './game/GardenScene';
import { store } from './store';

const root = createRoot(document.getElementById('ui')!);
for (;;) {
  root.render(<Loading />);
  try { await Promise.all([store.start(), loadArt()]); break; } catch (e) {
    await new Promise<void>((retry) => root.render(<Loading error={(e as Error).message} retry={retry} />));
  }
}
root.render(<App />);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void store.refresh(); });

// Phaser vẽ chữ lên canvas nên phải đợi font tải xong.
await Promise.race([
  Promise.all([document.fonts.load('800 17px "Nunito Variable"', 'Tầng mây'), document.fonts.load('800 17px "Nunito Variable"', 'ay')]),
  new Promise((r) => setTimeout(r, 2500)),
]).catch(() => {});
startGarden(document.getElementById('garden')!);

if (import.meta.env.DEV) Object.assign(window, { __store: store });
