import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { wanted, wrap } from '../../tools/i18n.mjs';
import en from './en.json' with { type: 'json' };
import { parts } from './index';

const text = en.text, server = en.server;
const slots = (s) => [...new Set([...s.matchAll(/\{(\d+)/g)].map((m) => m[1]))].sort().join();
const files = readdirSync('src', { recursive: true }).map((f) => `/src/${f.replaceAll('\\', '/')}`).filter(wanted);

test('mọi câu trong giao diện đều có bản tiếng Anh, không có bản dịch thừa', () => {
  const plain = new Set(Object.keys(text).filter((k) => !/[À-ÖØ-öø-ỹ]/.test(k))), used = new Set();
  for (const f of files) for (const k of wrap(readFileSync(`.${f}`, 'utf8'), f, plain).keys) used.add(k);
  expect([...used].filter((k) => !(k in text))).toEqual([]);
  expect(Object.keys(text).filter((k) => !used.has(k))).toEqual([]);
});
test('bản dịch giữ đủ chỗ điền số', () => {
  for (const [k, v] of [...Object.entries(text), ...Object.entries(server)]) expect(slots(v), k).toBe(slots(k));
});
test('số ít và số nhiều', () => {
  expect(parts('{0} {0|pot|pots}', [1]).join('')).toBe('1 pot');
  expect(parts('{0} {0|pot|pots}', ['1,200']).join('')).toBe('1,200 pots');
});
