// Âm thanh tạo bằng Web Audio, không cần file. Trình duyệt chỉ cho phát sau lần chạm đầu tiên.
const KEY = 'vuon-lung-troi/am-thanh';
export interface SoundSettings { fx: boolean; music: boolean }
let settings: SoundSettings = { fx: true, music: true };
try { settings = { ...settings, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* dùng mặc định */ }

let ctx: AudioContext | null = null;
let fxOut: GainNode, musicOut: GainNode;

function wake() {
  if (!ctx) {
    ctx = new AudioContext();
    fxOut = new GainNode(ctx, { gain: 0.5 });
    musicOut = new GainNode(ctx, { gain: 0 });
    fxOut.connect(ctx.destination);
    // Tiếng vọng nhẹ cho nhạc nền
    const delay = new DelayNode(ctx, { delayTime: 0.42, maxDelayTime: 1 }), back = new GainNode(ctx, { gain: 0.32 });
    musicOut.connect(ctx.destination);
    musicOut.connect(delay); delay.connect(back); back.connect(delay); back.connect(ctx.destination);
    play();
  }
  if (document.hidden) return;
  void ctx.resume();
}
addEventListener('pointerdown', wake, { passive: true });
addEventListener('keydown', wake);
document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx?.suspend(); else void ctx?.resume(); });

export const sound = {
  get settings() { return settings; },
  set(next: Partial<SoundSettings>) {
    settings = { ...settings, ...next };
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* chế độ riêng tư */ }
    if (next.music !== undefined) play();
  },
};

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function note(out: AudioNode, freq: number, at: number, len: number, gain: number, type: OscillatorType = 'sine', slide = 1) {
  const o = new OscillatorNode(ctx!, { type, frequency: freq }), g = new GainNode(ctx!, { gain: 0 });
  if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, at + len);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + len + 0.02);
}
function noise(at: number, len: number, gain: number, freq: number, type: BiquadFilterType = 'bandpass', to = freq) {
  const buf = ctx!.createBuffer(1, Math.ceil(ctx!.sampleRate * len), ctx!.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = new AudioBufferSourceNode(ctx!, { buffer: buf }), f = new BiquadFilterNode(ctx!, { type, frequency: freq, Q: 0.9 });
  f.frequency.exponentialRampToValueAtTime(to, at + len);
  s.connect(f).connect(new GainNode(ctx!, { gain })).connect(fxOut);
  s.start(at);
}

const FX = {
  harvest: (t: number) => { note(fxOut, hz(76), t, 0.14, 0.25, 'triangle'); note(fxOut, hz(83), t + 0.07, 0.22, 0.25, 'triangle'); },
  plant: (t: number) => { noise(t, 0.12, 0.35, 500, 'lowpass'); note(fxOut, 190, t, 0.14, 0.3, 'sine', 1.7); },
  water: (t: number) => { noise(t + 0.15, 0.5, 0.22, 2600); for (let i = 0; i < 5; i++) note(fxOut, 900 + Math.random() * 900, t + 0.2 + i * 0.08, 0.07, 0.07, 'sine', 1.6); },
  coin: (t: number) => { note(fxOut, hz(88), t, 0.09, 0.16, 'square'); note(fxOut, hz(93), t + 0.07, 0.25, 0.14, 'square'); },
  hammer: (t: number) => { note(fxOut, 210, t, 0.16, 0.5, 'triangle', 0.45); noise(t, 0.06, 0.6, 2400); },
  charge: (t: number) => { note(fxOut, 130, t, 1.5, 0.16, 'sawtooth', 5); note(fxOut, 196, t, 1.5, 0.14, 'sine', 5); },
  win: (t: number) => [72, 76, 79, 84, 88].forEach((n, i) => note(fxOut, hz(n), t + i * 0.075, 0.5, 0.22, 'triangle')),
  flash: (t: number) => { noise(t, 0.5, 0.35, 1200, 'highpass', 7000); [79, 84, 88, 91, 96].forEach((n, i) => note(fxOut, hz(n), t + i * 0.05, 0.9, 0.17, 'triangle')); },
  lose: (t: number) => { note(fxOut, hz(62), t, 0.28, 0.25, 'triangle'); note(fxOut, hz(57), t + 0.16, 0.45, 0.25, 'triangle', 0.92); },
  fizzle: (t: number) => { noise(t, 0.7, 0.35, 2200, 'lowpass', 160); note(fxOut, 320, t, 0.6, 0.2, 'sine', 0.3); },
  level: (t: number) => [67, 72, 76, 79, 84].forEach((n, i) => note(fxOut, hz(n), t + i * 0.1, 0.6, 0.2, 'triangle')),
  rise: (t: number, step = 0) => [0, 4, 7].forEach((n, i) => note(fxOut, hz(74 + step * 4 + n), t + i * 0.06, 0.55, 0.2, 'triangle')),
  catch: (t: number, step = 0) => note(fxOut, hz(79 + Math.min(12, step * 2)), t, 0.16, 0.2, 'triangle', 1.05),
  star: (t: number) => { noise(t, 1.1, 0.2, 5200, 'bandpass', 900); note(fxOut, 1500, t, 1.1, 0.14, 'sine', 0.35); [84, 88, 91, 96].forEach((n, i) => note(fxOut, hz(n), t + 0.9 + i * 0.09, 0.7, 0.1, 'sine')); },
  tap: (t: number) => note(fxOut, 620, t, 0.05, 0.1, 'sine', 1.3),
};
export function sfx(name: keyof typeof FX, step = 0) {
  if (!settings.fx || !ctx || ctx.state !== 'running') return;
  FX[name](ctx.currentTime + 0.005, step);
}

// ---- Tiếng nền lúc ngồi cùng vườn: mưa và lá, tạo từ tiếng ồn nên không cần file ----
export type Air = 'rain' | 'leaves' | 'off';
let airStop: (() => void) | null = null;
export function ambience(kind: Air) {
  airStop?.();
  airStop = null;
  if (kind === 'off' || !ctx) return;
  const c = ctx, rate = c.sampleRate, buf = c.createBuffer(1, rate * 4, rate), d = buf.getChannelData(0);
  let soft = 0;
  for (let i = 0; i < d.length; i++) { const white = Math.random() * 2 - 1; soft = soft * 0.97 + white * 0.03; d[i] = kind === 'rain' ? white * 0.5 + soft * 3 : soft * 6; }
  for (let i = 0, n = rate / 4; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n); // nối đầu với cuối cho khỏi nghe tiếng giật
  const src = new AudioBufferSourceNode(c, { buffer: buf, loop: true, loopEnd: 3.75 }), gain = new GainNode(c, { gain: 0 });
  const tone = new BiquadFilterNode(c, { type: 'lowpass', frequency: kind === 'rain' ? 3200 : 900 });
  const sway = new OscillatorNode(c, { frequency: kind === 'rain' ? 0.07 : 0.13 }), depth = new GainNode(c, { gain: kind === 'rain' ? 0.03 : 0.11 });
  gain.gain.setTargetAtTime(kind === 'rain' ? 0.16 : 0.2, c.currentTime, 0.8);
  sway.connect(depth).connect(gain.gain);
  src.connect(tone).connect(gain).connect(c.destination);
  src.start(); sway.start();
  airStop = () => { gain.gain.cancelScheduledValues(c.currentTime); gain.gain.setTargetAtTime(0, c.currentTime, 0.3); depth.gain.setTargetAtTime(0, c.currentTime, 0.1); src.stop(c.currentTime + 1.5); sway.stop(c.currentTime + 1.5); };
}

// ---- Nhạc nền: hộp nhạc chậm, bốn hợp âm lặp lại, giai điệu mỗi vòng một khác ----
const CHORDS = [[48, 64, 67, 71], [45, 60, 64, 69], [41, 60, 65, 69], [43, 59, 62, 67]];
const SCALE = [72, 74, 76, 79, 81, 84, 86, 88];
let timer = 0, nextBar = 0, bar = 0, step = 3;
function play() {
  clearInterval(timer);
  if (!ctx) return;
  musicOut.gain.cancelScheduledValues(ctx.currentTime);
  musicOut.gain.setTargetAtTime(settings.music ? 0.16 : 0, ctx.currentTime, 0.4);
  if (!settings.music) return;
  nextBar = Math.max(nextBar, ctx.currentTime + 0.2);
  timer = window.setInterval(schedule, 500);
}
function schedule() {
  while (nextBar < ctx!.currentTime + 1.5) {
    const len = 3.2, chord = CHORDS[bar % 4];
    if (nextBar < ctx!.currentTime) nextBar = ctx!.currentTime + 0.1; // vừa quay lại tab
    chord.forEach((n, i) => note(musicOut, hz(n), nextBar + i * 0.05, len * 1.15, i ? 0.13 : 0.3, i ? 'sine' : 'triangle'));
    for (let i = 0; i < 8; i++) {
      if (i && Math.random() < 0.45) continue;
      step = Math.min(SCALE.length - 1, Math.max(0, step + Math.floor(Math.random() * 5) - 2));
      note(musicOut, hz(SCALE[step]), nextBar + (i * len) / 8, 1.1, 0.2, 'sine');
      note(musicOut, hz(SCALE[step] + 12), nextBar + (i * len) / 8, 0.4, 0.05, 'sine');
    }
    bar++; nextBar += len;
  }
}
