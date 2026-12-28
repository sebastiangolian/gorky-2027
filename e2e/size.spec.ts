import { expect, test, type Page } from '@playwright/test';
import { go, open, settled, unit, veteran, watch } from './helpers';

/** Chrome with "Desktop site" on takes no notice of the viewport tag: 980 px, whatever the phone. */
const desktopSite = (page: Page) => page.route('/', async (route) => {
  const answer = await route.fetch();
  await route.fulfill({ response: answer, body: (await answer.text()).replace(/<meta name="viewport"[^>]*>/, '') });
});

/** How much of the width of the window something takes. */
const share = (page: Page, what: string) => page.locator(what).first().evaluate((node) => node.getBoundingClientRect().width / innerWidth);

test('with "Desktop site" on a phone the game is as large as without, and a finger finds its cell', async ({ page, browserName }) => {
  const errors = watch(page);
  await desktopSite(page);
  await open(page, veteran());
  expect(await page.evaluate(() => innerWidth)).toBeGreaterThan(900);
  const fills = await page.locator('#app').evaluate((node) => { const { left, top, width, height } = node.getBoundingClientRect(); return [left, top, width - innerWidth, height - innerHeight].every((off) => Math.abs(off) < 1); });
  expect(fills).toBe(true);
  expect(await share(page, '.page')).toBeCloseTo(1, 1);
  expect(await share(page, '.title .stack .big')).toBeGreaterThan(0.85);
  // The styles for narrow phones ask about the phone.
  expect(await page.evaluate(() => [...document.styleSheets].flatMap(({ cssRules }) => [...cssRules]).some((rule) => rule instanceof CSSMediaRule && rule.media.mediaText.includes('430px')))).toBe(false);

  // Playwright cannot tap on a shrunk page in WebKit, not even on one with nothing but a button.
  if (browserName === 'webkit') return;
  await go(page, 'The Salt Road');
  expect(await share(page, '.panel')).toBeGreaterThan(0.9);
  const { x, y } = await unit(page, 'rook');
  const place = await page.evaluate(([cx, cy]) => {
    const { left, top, width } = document.querySelector('canvas')!.getBoundingClientRect();
    const times = width / (document.querySelector('canvas') as HTMLElement).offsetWidth;
    const at = window.app.play!.screen({ x: cx!, y: cy! });
    return { x: left + at.x * times, y: top + at.y * times };
  }, [x, y]);
  // A real finger, in the pixels of the page.
  await page.evaluate((at) => {
    const finger = { clientX: at.x, clientY: at.y, isPrimary: true, bubbles: true, pointerId: 1 };
    document.elementFromPoint(at.x, at.y)!.dispatchEvent(new PointerEvent('pointerup', finger));
  }, place);
  await settled(page);
  expect(await page.evaluate(() => { const play = window.app.play! as unknown as { unit: { kind: string } | null }; return play.unit?.kind; })).toBe('rook');
  // On its side the page is hardly wider than the phone, and nothing is enlarged any more.
  await page.setViewportSize({ width: 915, height: 412 });
  await expect.poll(() => page.locator('#app').evaluate((node) => [(node as HTMLElement).style.transform, node.clientWidth === innerWidth])).toEqual(['', true]);
  expect(errors).toEqual([]);
});
