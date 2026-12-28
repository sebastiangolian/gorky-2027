import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

/** The service worker. `FILES` and `VERSION` are filled in by the build. */
export const worker = (files: string[], version: string): string => `
const CACHE = 'saltlight-${version}';
const PATIENCE = 3000;
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  // Past the memory of the browser, which may still hold files of the version before.
  const fresh = FILES.map((file) => new Request(file, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(fresh)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('saltlight-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // The page itself comes from the network when there is one, so a new version shows up at once.
  // A network that is there but does not answer, as in a train, must not keep anybody waiting.
  if (request.mode === 'navigate') {
    const kept = () => caches.match('./');
    // An error page of the server is no better than no network: a game that is kept goes first.
    const page = fetch(request).then((got) => (got.status >= 400 ? kept().then((hit) => hit ?? got) : got));
    const late = new Promise((done) => setTimeout(done, PATIENCE)).then(kept).then((hit) => hit ?? page);
    event.respondWith(Promise.race([page, late]).catch(kept));
  }
  else event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)));
});
`;

const list = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? list(join(folder, entry.name)) : [join(folder, entry.name)]));

/** Makes the built game work without a network after the first visit. */
export const offline = (): Plugin => {
  let folder = 'dist';
  // Only the phone and other pages ask for these, never the game.
  const aside = /(sw\.js|\.map|share\.jpg|shot-\w+\.jpg)$/;
  return {
    name: 'offline',
    apply: 'build',
    configResolved: (config) => {
      folder = config.build.outDir;
    },
    closeBundle: () => {
      const files = list(folder).filter((file) => !aside.test(file)).sort();
      const hash = createHash('sha256');
      for (const file of files) hash.update(file).update(readFileSync(file));
      const urls = files.map((file) => `./${relative(folder, file).replaceAll('\\', '/')}`).map((url) => (url === './index.html' ? './' : url));
      writeFileSync(join(folder, 'sw.js'), worker(urls, hash.digest('hex').slice(0, 12)));
    },
  };
};
