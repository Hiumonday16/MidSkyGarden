// Liệt kê các câu chưa có bản tiếng Anh: node tools/i18n_list.mjs [--all]
import { readFileSync, readdirSync } from 'node:fs';
import { wanted, wrap } from './i18n.mjs';
const en = JSON.parse(readFileSync('src/i18n/en.json', 'utf8')), plain = new Set(Object.keys(en.text).filter((k) => !/[À-ÖØ-öø-ỹ]/.test(k)));
for (const f of readdirSync('src', { recursive: true }).map((f) => `/src/${f.replaceAll('\\', '/')}`).filter(wanted)) {
  const keys = [...wrap(readFileSync(`.${f}`, 'utf8'), f, plain).keys].filter((k) => process.argv[2] === '--all' || !(k in en.text));
  if (keys.length) console.log(`# ${f}\n${keys.map((k) => JSON.stringify(k)).join('\n')}`);
}
