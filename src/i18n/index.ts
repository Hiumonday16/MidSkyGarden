// Ngôn ngữ của giao diện. Khóa của mỗi câu là chính câu tiếng Việt trong code; xem tools/i18n.mjs.
export type Lang = 'vi' | 'en';
export let lang: Lang = 'vi';
/** Cách viết số: 1.234,5 hay 1,234.5. */
export let locale = 'vi-VN';
let text: Record<string, string> = {}, server: Record<string, string> = {};

/** Phải gọi trước khi tải phần còn lại của game, vì nhiều bảng chữ được tạo ngay lúc tải. */
export async function setLang(l: Lang) {
  lang = l;
  document.documentElement.lang = l;
  if (l === 'vi') return;
  locale = 'en-US';
  ({ text, server } = (await import('./en.json')).default as { text: Record<string, string>; server: Record<string, string> });
}

const SLOT = /\{(\d+)(?:\|([^{}|]*)\|([^{}|]*))?\}/;
/** Chia một câu thành chữ và chỗ điền. `{0|cây|cây}` là dạng một và dạng nhiều theo giá trị thứ 0. */
export function parts<T>(message: string, args: readonly T[]): (string | T)[] {
  const out: (string | T)[] = [], bits = message.split(new RegExp(SLOT, 'g'));
  for (let i = 0; i < bits.length; i += 4) {
    if (bits[i]) out.push(bits[i]);
    if (bits[i + 1] === undefined) continue;
    const v = args[+bits[i + 1]];
    out.push(bits[i + 2] === undefined ? v : String(v) === '1' ? bits[i + 2] : bits[i + 3]);
  }
  return out;
}
export const find = (key: string) => text[key] ?? server[key] ?? key;
export const tr = (key: string, args?: readonly unknown[]) => (args ? parts(find(key), args).map(String).join('') : find(key));

let patterns: [RegExp, string][] | null = null;
/** Câu do server gửi: khớp nguyên câu, hoặc khớp câu có số ở giữa. */
export function trServer(message: string): string {
  if (lang === 'vi') return message;
  if (server[message] ?? text[message]) return find(message);
  patterns ??= Object.keys(server).filter((k) => SLOT.test(k)).map((k) => [new RegExp(`^${k.split(/\{\d+\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+)')}$`), k]);
  for (const [re, key] of patterns) { const m = re.exec(message); if (m) return parts(server[key], m.slice(1)).join(''); }
  return message;
}
