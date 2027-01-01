// Bưu thiếp: chụp khung vườn đang xem, thêm tên, ngày và lời nhắn. Ảnh tạo ngay trên máy, không gửi lên server.
import { useEffect, useRef, useState } from 'react';
import * as G from '../core/game';
import { snapGarden } from '../game/GardenScene';
import { locale } from '../i18n';
import { store, useGame } from '../store';
import { useBusy } from './bits';
import { Foot } from './frame';
import { toast } from './toast';

const W = 1080, H = 1350, PAD = 54, PHOTO = W - PAD * 2;
const WORDS = ['Hôm nay vườn mình thế này', 'Nhớ bạn, ghé chơi nhé', 'Chúc một ngày thật nhẹ', 'Cây lớn rồi nè'];
const TET_WORDS = ['Chúc mừng năm mới', 'Chúc bạn bốn mùa có hoa'];

function draw(cv: HTMLCanvasElement, photo: HTMLImageElement, words: string, name: string, line: string) {
  const c = cv.getContext('2d')!, font = (size: number) => `700 ${size}px "Baloo 2 Variable", "Nunito Variable", sans-serif`;
  const fit = (text: string, size: number, max: number) => { c.font = font(size); while (size > 20 && c.measureText(text).width > max) c.font = font(size -= 2); };
  cv.width = W; cv.height = H;
  c.fillStyle = '#fff6e0'; c.fillRect(0, 0, W, H);
  c.strokeStyle = '#a8692f'; c.lineWidth = 10; c.strokeRect(18, 18, W - 36, H - 36);
  const side = Math.min(photo.width, photo.height);
  c.imageSmoothingQuality = 'high';
  c.save(); c.beginPath(); c.roundRect(PAD, PAD, PHOTO, PHOTO, 28); c.clip();
  c.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, PAD, PAD, PHOTO, PHOTO); c.restore();
  c.strokeStyle = '#5b3418'; c.lineWidth = 6; c.beginPath(); c.roundRect(PAD, PAD, PHOTO, PHOTO, 28); c.stroke();
  c.textAlign = 'left'; c.fillStyle = '#4a2814';
  fit(words, 62, PHOTO); c.fillText(words, PAD + 6, PAD + PHOTO + 92);
  c.fillStyle = '#76553a';
  fit(name, 42, PHOTO); c.fillText(name, PAD + 6, PAD + PHOTO + 156);
  fit(line, 32, PHOTO * 0.56); c.fillText(line, PAD + 6, H - 62);
  c.textAlign = 'right'; c.fillStyle = '#2f7d22'; c.font = font(32); c.fillText('MidSkyGarden', W - PAD - 6, H - 62);
}

export function Postcard() {
  const s = useGame(), cv = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState('');
  const list = G.isTet(s.daily.day) ? [...TET_WORDS, ...WORDS] : WORDS;
  const [words, setWords] = useState(list[0]);
  const [named, setNamed] = useState(true);
  const [busy, run] = useBusy();
  const mine = store.account.name, title = named && mine ? `Vườn của ${mine}` : 'Gửi từ Lưng Trời';
  const line = `${new Date().toLocaleDateString(locale)} · ${s.tiers} tầng mây`;
  useEffect(() => { let on = true; snapGarden().then((p) => on && setPhoto(p), (e: Error) => on && setError(e.message)); return () => { on = false; }; }, []);
  useEffect(() => { if (photo && cv.current) draw(cv.current, photo, words, title, line); }, [photo, words, title, line]);
  const send = (share: boolean) => run(async () => {
    const blob = await new Promise<Blob | null>((ok) => cv.current!.toBlob(ok, 'image/jpeg', 0.92));
    if (!blob) return toast('Không tạo được ảnh', 'bad');
    const file = new File([blob], 'midskygarden.jpg', { type: 'image/jpeg' });
    if (share) { try { await navigator.share({ files: [file] }); } catch (e) { if ((e as Error).name !== 'AbortError') toast('Không mở được phần chia sẻ', 'bad'); } return; }
    const a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast('Đã lưu bưu thiếp', 'good');
  });
  const canShare = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] });
  return (
    <>
      {error ? <p>{error}</p> : <canvas ref={cv} className="card" width={W} height={H} role="img" aria-label={`Bưu thiếp: ${words}`} />}
      <div className="chips">{list.map((w) => <button key={w} aria-pressed={w === words} onClick={() => setWords(w)}>{w}</button>)}</div>
      {mine && <label className="row"><input type="checkbox" checked={named} onChange={(e) => setNamed(e.target.checked)} /><span className="grow">Ghi tên {mine} lên bưu thiếp</span></label>}
      <small>Ảnh chụp đúng chỗ bạn đang xem trong vườn.</small>
      <Foot>
        <button className={canShare ? '' : 'primary'} disabled={busy || !photo} onClick={() => send(false)}>Lưu ảnh</button>
        {canShare && <button className="primary" disabled={busy || !photo} onClick={() => send(true)}>Chia sẻ</button>}
      </Foot>
    </>
  );
}
