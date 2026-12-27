const HOUR = 3_600_000;

let old = false;

/** There is a newer version than the one on the screen. */
export const outdated = (): boolean => old;

/** An installed game can stay open for days, and nobody reloads it. So it looks for a new version whenever it comes back to the front. */
export const keepFresh = async (): Promise<void> => {
  const { serviceWorker } = navigator;
  // On the first visit the worker that takes over belongs to this very page.
  const before = serviceWorker.controller;
  serviceWorker.addEventListener('controllerchange', () => {
    if (!before) return;
    // The page comes from the network, so it is often the new one already.
    void caches.match('./').then((page) => page?.text()).then((html) => {
      old = html !== undefined && !html.includes(import.meta.url.split('/').at(-1)!);
    }).catch(() => undefined);
  });
  const worker = await serviceWorker.register('./sw.js');
  let looked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - looked < HOUR) return;
    looked = Date.now();
    worker.update().catch(() => undefined);
  });
};
