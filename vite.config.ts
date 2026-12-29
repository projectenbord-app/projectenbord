import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// Alleen in de build: de dev-server heeft inline stijlen en een websocket nodig.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' blob:",
  "media-src blob:",
  "manifest-src 'self'",
  "worker-src 'self'",
  "connect-src 'self' https://api.github.com https://raw.githubusercontent.com",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
});

// Vult de service worker met de bestanden van deze build. De versie volgt uit de inhoud.
const serviceWorker = (): Plugin => ({
  name: 'service-worker',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundel) {
    const hash = createHash('sha256');
    const publiek = readdirSync('public').sort();
    for (const b of publiek) hash.update(b).update(readFileSync(`public/${b}`));
    const gebouwd = Object.values(bundel).sort((a, b) => a.fileName.localeCompare(b.fileName));
    for (const b of gebouwd) hash.update(b.fileName).update(b.type === 'chunk' ? b.code : b.source);
    const bestanden = ['./', ...[...publiek, ...gebouwd.map((b) => b.fileName).filter((n) => n !== 'index.html')].map((n) => `./${n}`)];
    const bron = readFileSync('src/sw.js', 'utf8');
    hash.update(readFileSync('index.html')).update(CSP);
    hash.update(bron);
    this.emitFile({
      type: 'asset',
      fileName: 'sw.js',
      source: bron.replace(/^\/\/ __VERSIE__.*\r?\n/m, '').replace('__VERSIE__', JSON.stringify(hash.digest('hex').slice(0, 12))).replace('__BESTANDEN__', JSON.stringify(bestanden)),
    });
  },
});

export default defineConfig({
  base: './', // relatief, dus ook goed op een subpad van GitHub Pages
  build: { assetsInlineLimit: 0 },
  plugins: [csp(), serviceWorker()],
  server: { port: 5190, strictPort: true },
  preview: { port: 5191, strictPort: true },
});
