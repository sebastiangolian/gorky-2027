import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { worker } from '../scripts/offline';

it('installs the same game in both languages', () => {
  const read = (name: string): Record<string, unknown> => JSON.parse(readFileSync(`public/${name}`, 'utf8'));
  const bare = ({ lang, description, screenshots, ...rest }: Record<string, unknown>) => ({ ...rest, screenshots: (screenshots as { label: string }[]).map(({ label, ...shot }) => shot) });
  expect(bare(read('manifest.pl.webmanifest'))).toEqual(bare(read('manifest.webmanifest')));
});

describe('the service worker', () => {
  it('stores fresh files, not what the browser remembers of the version before', async () => {
    const stored: Request[] = [];
    const handlers: Record<string, (event: { waitUntil: (work: Promise<unknown>) => void }) => void> = {};
    const self = { addEventListener: (name: string, handler: (typeof handlers)[string]) => (handlers[name] = handler), skipWaiting: async () => undefined };
    const caches = { open: async () => ({ addAll: async (files: Request[]) => stored.push(...files) }) };
    class Asked extends Request {
      constructor(file: string, options?: RequestInit) {
        super(new URL(file, 'https://game.example/'), options);
      }
    }
    new Function('self', 'caches', 'Request', worker(['./', './a.js'], 'x'))(self, caches, Asked);
    let work: Promise<unknown> = Promise.resolve();
    handlers.install!({ waitUntil: (promise) => (work = promise) });
    await work;
    expect(stored.map(({ url, cache }) => [url, cache])).toEqual([
      ['https://game.example/', 'reload'],
      ['https://game.example/a.js', 'reload'],
    ]);
  });

  describe('gives the page', () => {
    const ask = async (network: () => Promise<unknown>, kept: string | undefined): Promise<unknown> => {
      const handlers: Record<string, (event: { request: unknown; respondWith: (answer: Promise<unknown>) => void }) => void> = {};
      const self = { addEventListener: (name: string, handler: (typeof handlers)[string]) => (handlers[name] = handler) };
      new Function('self', 'caches', 'fetch', 'location', worker(['./'], 'x'))(self, { match: async () => kept }, network, { origin: 'https://game.example' });
      let answer: Promise<unknown> = Promise.resolve();
      handlers.fetch!({ request: { method: 'GET', mode: 'navigate', url: 'https://game.example/' }, respondWith: (promise) => (answer = promise) });
      await vi.advanceTimersByTimeAsync(3000);
      let given: unknown = 'still waiting';
      void answer.then((page) => (given = page));
      await vi.advanceTimersByTimeAsync(1);
      return given;
    };
    const never = () => new Promise<string>(() => undefined);
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it('from the network when it answers, so that a new version shows up at once', async () => {
      expect(await ask(async () => 'new', 'kept')).toBe('new');
    });

    it('from the phone when there is no network, or one that does not answer', async () => {
      expect(await ask(() => Promise.reject(new Error('offline')), 'kept')).toBe('kept');
      expect(await ask(never, 'kept')).toBe('kept');
    });

    it('from the phone when the server has no page any more, or is out of order', async () => {
      for (const status of [404, 500, 503]) expect(await ask(async () => new Response('Site not found', { status }), 'kept'), String(status)).toBe('kept');
    });

    it('as the server sends it when nothing is kept, and a way elsewhere as well', async () => {
      const missing = new Response('Site not found', { status: 404 });
      expect(await ask(async () => missing, undefined)).toBe(missing);
      // What the browser hands over for a redirect has no status of its own.
      const elsewhere = { status: 0, type: 'opaqueredirect' };
      expect(await ask(async () => elsewhere, 'kept')).toBe(elsewhere);
    });

    it('from a slow network on the first visit, when nothing is kept yet', async () => {
      expect(await ask(() => new Promise((done) => setTimeout(() => done('new'), 3000)), undefined)).toBe('new');
    });
  });
});
