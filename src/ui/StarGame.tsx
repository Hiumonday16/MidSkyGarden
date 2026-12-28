// Trò chơi nhỏ: kéo chậu qua lại để hứng sao rơi, tránh mây giông.
import { useEffect, useRef, useState } from 'react';
import { PLAY, potDef } from '../core/config';
import * as G from '../core/game';
import { drawArt, drawPot } from '../game/art';
import { sfx } from '../sound';
import { useGame } from '../store';
import { levelUp } from './App';
import { act, prizeText } from './bits';

const MEDALS = ['Một nắm sao', 'Giỏ sao Đồng', 'Giỏ sao Bạc', 'Giỏ sao Vàng'];
const KINDS = { star: { r: 17, score: 1 }, big: { r: 24, score: 3 }, storm: { r: 27, score: -3 } } as const;
interface Drop { kind: keyof typeof KINDS; x: number; y: number; vy: number; sway: number; spin: number }
interface Pop { x: number; y: number; text: string; bad: boolean; at: number }
type End = { score: number; best: number; prize: string | null };

function starPath(c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = turn + (i * Math.PI) / 5 - Math.PI / 2, k = i % 2 ? r * 0.5 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  c.closePath();
}

export function StarSheet({ close, start }: { close: () => void; start: () => void }) {
  const s = useGame(), left = PLAY.perDay - s.extra.today.plays;
  return (
    <>
      <p>Trong {PLAY.seconds} giây, kéo chậu sang trái phải để hứng sao. Sao nhỏ 1 điểm, sao lớn 3 điểm, mây giông trừ 3 điểm.</p>
      <ul className="list">
        {[...PLAY.medals].reverse().map((m, i) => {
          const xp = Math.floor((G.xpNeed(s) * m.xpPct) / 100);
          return <li key={m.score} className="row"><b className="grow">{MEDALS[PLAY.medals.length - 1 - i]}<small>{m.score ? `Từ ${m.score} điểm` : 'Chơi là có'}</small></b><span>{prizeText({ gold: m.gold * s.tiers, dust: m.dust, gems: m.gems, xp })}</span></li>;
        })}
      </ul>
      <button className="primary" onClick={() => { close(); start(); }}>{left > 0 ? `Chơi, còn ${left} lượt có thưởng` : 'Chơi cho vui'}</button>
      {left <= 0 && <small>Hôm nay bạn đã nhận đủ {PLAY.perDay} lượt thưởng. Chơi thêm không có quà.</small>}
    </>
  );
}

export function StarGame({ onClose }: { onClose: () => void }) {
  const s = useGame();
  const cv = useRef<HTMLCanvasElement>(null);
  const [round, setRound] = useState(0);
  const [end, setEnd] = useState<End | null>(null);
  const [waiting, setWaiting] = useState(false);
  const pot = useRef([...s.pots].sort((a, b) => potDef(b.def).rarity - potDef(a.def).rarity || b.plus - a.plus)[0]);
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (end) again.current?.focus(); }, [end]);

  useEffect(() => {
    const el = cv.current!, c = el.getContext('2d')!, k = Math.min(2, devicePixelRatio || 1);
    let W = 0, H = 0, x = 0, goal = 0, score = 0, combo = 0, best = 0, clock = -1.6, last = performance.now(), next = 0, raf = 0, over = false, hurt = 0, alive = true, held = false;
    const keys = new Set<string>(), drops: Drop[] = [], pops: Pop[] = [];
    const size = () => { W = el.clientWidth; H = el.clientHeight; el.width = W * k; el.height = H * k; };
    size();
    x = goal = W / 2;
    const potImg = pot.current && drawPot(pot.current.def, 0, 84 * k), cloud = drawArt('cloud-1', 150 * k);
    const move = (e: PointerEvent) => { goal = e.clientX - el.getBoundingClientRect().left; };
    const down = (e: KeyboardEvent) => { if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) { keys.add(e.key); e.preventDefault(); } if (e.key === 'Escape') onClose(); }, up = (e: KeyboardEvent) => keys.delete(e.key);
    const leave = () => { held = true; }, back = () => { held = false; last = performance.now(); };
    addEventListener('pointermove', move); addEventListener('pointerdown', move);
    document.documentElement.addEventListener('mouseleave', leave); document.documentElement.addEventListener('mouseenter', back);
    addEventListener('blur', leave); addEventListener('focus', back); addEventListener('pointerdown', back);
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('resize', size);

    const finish = async () => {
      over = true;
      const total = Math.max(0, score);
      let prize: string | null = null;
      if (canWin.current) {
        setWaiting(true);
        const r = await act({ type: 'play', score: total });
        if (r) { prize = prizeText(r); levelUp(r.levelUps); }
        if (!alive) return;
        setWaiting(false);
      }
      sfx(G.medalOf(total) >= 2 ? 'win' : 'level');
      setEnd({ score: total, best, prize });
    };
    const frame = (t: number) => {
      const dt = held ? 0 : Math.min(0.05, (t - last) / 1000); // rời cửa sổ hoặc sang tab khác thì trò chơi tạm dừng
      last = t; clock += dt;
      const speed = Math.max(300, W * 0.9);
      if (keys.has('ArrowLeft') || keys.has('a')) goal = Math.max(30, x - speed * dt * 2.2);
      if (keys.has('ArrowRight') || keys.has('d')) goal = Math.min(W - 30, x + speed * dt * 2.2);
      x += (Math.min(W - 30, Math.max(30, goal)) - x) * Math.min(1, dt * 16);
      const heat = Math.min(1, Math.max(0, clock) / PLAY.seconds), ground = H - 74;
      if (clock > 0 && clock < PLAY.seconds - 1 && clock > next) {
        next = clock + 0.62 - 0.27 * heat;
        const v = Math.random(), kind = v < 0.13 + heat * 0.13 ? 'storm' : v > 0.88 ? 'big' : 'star';
        drops.push({ kind, x: 30 + Math.random() * (W - 60), y: -30, vy: H * (0.34 + 0.2 * heat + Math.random() * 0.1) * (kind === 'big' ? 1.25 : 1), sway: Math.random() * 6, spin: Math.random() * 3 });
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i], def = KINDS[d.kind];
        d.y += d.vy * dt; d.x += Math.sin(clock * 2 + d.sway) * 22 * dt; d.spin += dt * 2;
        if (Math.abs(d.x - x) < 44 + def.r * 0.6 && Math.abs(d.y - (ground - 44)) < 30) {
          drops.splice(i, 1);
          score += def.score;
          if (d.kind === 'storm') { combo = 0; hurt = 0.35; sfx('lose'); } else { combo++; best = Math.max(best, combo); sfx('catch', combo % 7); }
          pops.push({ x: d.x, y: ground - 90, text: def.score > 0 ? `+${def.score}` : String(def.score), bad: def.score < 0, at: clock });
        } else if (d.y > H + 40) { drops.splice(i, 1); if (d.kind !== 'storm') combo = 0; }
      }
      hurt = Math.max(0, hurt - dt);

      c.setTransform(k, 0, 0, k, 0, 0);
      c.clearRect(0, 0, W, H);
      for (const d of drops) {
        const r = KINDS[d.kind].r;
        if (d.kind === 'storm') {
          c.fillStyle = '#4a4468'; c.strokeStyle = '#cfc7f2'; c.lineWidth = 2.5;
          c.beginPath(); c.arc(d.x - r * 0.6, d.y + 3, r * 0.55, 0, 7); c.arc(d.x + r * 0.6, d.y + 3, r * 0.55, 0, 7); c.arc(d.x, d.y - 5, r * 0.78, 0, 7); c.stroke(); c.fill();
          c.fillStyle = '#ffd93b'; c.beginPath();
          for (const [px, py] of [[4, 2], [-8, 18], [0, 18], [-5, 34], [11, 13], [3, 13], [9, 2]]) c.lineTo(d.x + px, d.y + py);
          c.fill();
          continue;
        }
        const g = c.createRadialGradient(d.x, d.y, r * 0.3, d.x, d.y, r * 2);
        g.addColorStop(0, d.kind === 'big' ? '#ffb03bbb' : '#fff0a499'); g.addColorStop(1, d.kind === 'big' ? '#ffb03b00' : '#fff0a400');
        c.fillStyle = g; c.fillRect(d.x - r * 2, d.y - r * 2, r * 4, r * 4);
        starPath(c, d.x, d.y, r, d.spin * 0.5);
        c.lineJoin = 'round'; c.fillStyle = d.kind === 'big' ? '#ffb52e' : '#ffe98a'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); c.fill();
      }
      const shake = hurt ? Math.sin(clock * 70) * 5 : 0;
      c.drawImage(cloud, x - 75 + shake, ground - 26, 150, (150 * cloud.height) / cloud.width);
      if (potImg) c.drawImage(potImg, x - 46 + shake, ground - 74, 92, (92 * potImg.height) / potImg.width);
      c.textAlign = 'center';
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i], a = (clock - p.at) / 0.8;
        if (a > 1) { pops.splice(i, 1); continue; }
        c.globalAlpha = 1 - a; c.font = '800 24px "Nunito Variable", sans-serif'; c.lineWidth = 5; c.strokeStyle = '#1c1748'; c.fillStyle = p.bad ? '#ff9d9d' : '#fff';
        c.strokeText(p.text, p.x, p.y - a * 40); c.fillText(p.text, p.x, p.y - a * 40); c.globalAlpha = 1;
      }
      c.fillStyle = '#fff'; c.font = '800 34px "Nunito Variable", sans-serif'; c.fillText(String(Math.max(0, score)), W / 2, 46);
      c.font = '700 15px "Nunito Variable", sans-serif';
      c.fillText(combo > 4 ? `${combo} sao liền tay` : 'điểm', W / 2, 68);
      c.fillStyle = '#ffffff33'; c.fillRect(20, 84, W - 40, 6); c.fillStyle = '#ffc53d'; c.fillRect(20, 84, (W - 40) * (1 - Math.min(1, Math.max(0, clock) / PLAY.seconds)), 6);
      if (clock < 0) { c.fillStyle = '#fff'; c.font = '800 30px "Nunito Variable", sans-serif'; c.fillText(clock < -0.6 ? 'Chuẩn bị' : 'Hứng sao!', W / 2, H * 0.42); }
      if (held) { c.fillStyle = '#120e3ab8'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.font = '800 24px "Nunito Variable", sans-serif'; c.fillText('Tạm dừng', W / 2, H * 0.42); c.font = '700 16px "Nunito Variable", sans-serif'; c.fillText('Đưa chuột trở lại để chơi tiếp', W / 2, H * 0.42 + 28); }
      if (clock >= PLAY.seconds + 1 && !over) void finish();
      if (!over) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('resize', size); removeEventListener('pointermove', move); removeEventListener('pointerdown', move); document.documentElement.removeEventListener('mouseleave', leave); document.documentElement.removeEventListener('mouseenter', back); removeEventListener('blur', leave); removeEventListener('focus', back); removeEventListener('pointerdown', back); };
  }, [round]);

  const left = PLAY.perDay - s.extra.today.plays;
  const canWin = useRef(left > 0);
  canWin.current = left > 0;
  return (
    <div className="wish stargame" role="dialog" aria-modal="true" aria-label="Hứng sao">
      <div className="night" aria-hidden />
      <canvas ref={cv} />
      {!end && <button className="leave" onClick={onClose} aria-label="Thoát trò chơi">✕</button>}
      {(end || waiting) && <div className="over">{waiting ? <p>Đang đếm sao…</p> : <>
        <h2>{MEDALS[G.medalOf(end!.score)]}</h2>
        <b className="points">{end!.score} điểm</b>
        <p>Liền tay nhiều nhất {end!.best} sao</p>
        <p className="won">{end!.prize ? `Bạn nhận được ${end!.prize}` : 'Lượt này không có thưởng'}</p>
        <div className="row wrap">
          <button ref={again} onClick={() => { setEnd(null); setRound(round + 1); }}>{left > 0 ? `Chơi tiếp, còn ${left} lượt có thưởng` : 'Chơi tiếp cho vui'}</button>
          <button className="primary" onClick={onClose}>Về vườn</button>
        </div>
      </>}</div>}
    </div>
  );
}
