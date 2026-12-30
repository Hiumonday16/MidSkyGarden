import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { i18n } from './tools/i18n.mjs';

const root = fileURLToPath(new URL('.', import.meta.url)).replaceAll('\\', '/').replace(/\/$/, '');
const en = JSON.parse(readFileSync(`${root}/src/i18n/en.json`, 'utf8'));

export default defineConfig({
  base: './',
  plugins: [...(process.env.VITEST ? [] : [i18n(root, en)]), react({ jsxImportSource: 'game' })], // test chạy trên câu tiếng Việt gốc
  resolve: { alias: [{ find: /^game\/(jsx-runtime|jsx-dev-runtime)$/, replacement: `${root}/src/ui/jsx/$1.ts` }] },
  server: { port: 5173, strictPort: true, proxy: { '/api': 'http://localhost:5000' } },
  build: { chunkSizeWarningLimit: 2000 },
});
