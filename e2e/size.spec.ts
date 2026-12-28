import { expect, test, type Page } from '@playwright/test';
import { cellAt, go, open, settled, tapCell, unit, veteran, watch } from './helpers';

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
  const place = await cellAt(page, x, y);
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

test('in a split screen with "Desktop site" on the game is not tiny either', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 412, height: 380 }, screen: { width: 412, height: 915 }, hasTouch: true, isMobile: true, baseURL: baseURL! });
  const page = await context.newPage();
  await desktopSite(page);
  await open(page, veteran());
  expect(await page.evaluate(() => innerWidth > innerHeight)).toBe(true);
  expect(await page.locator('#app').evaluate((node) => innerWidth / node.clientWidth)).toBeGreaterThan(2);
  await context.close();
});

/** Who is chosen in the battle. */
const chosen = (page: Page) => page.evaluate(() => (window.app.play! as unknown as { unit: { kind: string } | null }).unit?.kind);
/** The part of the window, across and down, between the outermost cells. */
const board = async (page: Page) => {
  const { w, h } = await page.evaluate(() => window.app.play!.battle);
  const corners = await Promise.all([[-0.5, -0.5], [w - 0.5, -0.5], [-0.5, h - 0.5], [w - 0.5, h - 0.5]].map(([x, y]) => cellAt(page, x!, y!)));
  const [across, down] = (['x', 'y'] as const).map((key) => corners.map((one) => one[key])) as [number[], number[]];
  const window_ = page.viewportSize()!;
  return { left: Math.min(...across), right: Math.max(...across) / window_.width, top: Math.min(...down), bottom: Math.max(...down) / window_.height, w: (Math.max(...across) - Math.min(...across)) / window_.width, h: (Math.max(...down) - Math.min(...down)) / window_.height };
};

for (const [width, height] of [[800, 1280], [1280, 800]] as const) {
  test(`on a tablet of ${width}×${height} the game fills the screen, letters are larger, and a finger finds its cell`, async ({ page }) => {
    const errors = watch(page);
    await page.setViewportSize({ width, height });
    await open(page, veteran());
    const upright = height > width;
    /** How high the letters of something are on the screen. */
    const letters = (what: string) => page.locator(what).first().evaluate((node) => parseFloat(getComputedStyle(node).fontSize) * (node.getBoundingClientRect().height / (node as HTMLElement).offsetHeight));
    const fills = await page.locator('#app').evaluate((node) => { const { left, top, width: w, height: h } = node.getBoundingClientRect(); return [left, top, w - innerWidth, h - innerHeight].every((off) => Math.abs(off) < 1); });
    expect(fills).toBe(true);
    expect(await letters('.title .stack .big')).toBeGreaterThan(24);
    if (upright) expect(await share(page, '.title .stack .big')).toBeGreaterThan(0.9);
    await page.getByRole('button', { name: 'Settings' }).tap();
    expect(await share(page, '.menu .stack')).toBeGreaterThan(0.85);
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
    await page.getByRole('button', { name: /^Continue/ }).tap();
    expect(await share(page, '.chart .page')).toBeCloseTo(1, 2);
    // The island is the largest thing on its page.
    const isle = (await page.locator('.isle').boundingBox())!;
    expect((isle.width * isle.height) / (width * height)).toBeGreaterThan(0.5);
    await page.getByRole('button', { name: /^Camp/ }).tap();
    expect(await share(page, '.camp .page')).toBeCloseTo(1, 2);
    await page.getByRole('button', { name: /^Back/ }).tap();
    await page.getByRole('button', { name: 'Title' }).tap();

    await go(page, 'The Salt Road');
    expect(await letters('.hint p')).toBeGreaterThan(20);
    if (upright) expect(await share(page, '.panel')).toBeCloseTo(1, 2);
    const seen = await board(page);
    expect(Math.min(seen.left, seen.top)).toBeGreaterThan(0);
    expect(Math.max(seen.right, seen.bottom)).toBeLessThan(1);
    expect(upright ? seen.w : seen.h).toBeGreaterThan(0.7);
    // As sharp as the screen allows, and not one pixel more.
    expect(await page.evaluate(() => { const { width: w, height: h } = document.querySelector('canvas')!; return [w, h].map((size, i) => Math.round(size / [innerWidth, innerHeight][i]! / Math.min(devicePixelRatio, 2.2) * 100) / 100); })).toEqual([1, 1]);
    const rook = await unit(page, 'rook');
    await tapCell(page, rook.x, rook.y);
    await expect.poll(() => chosen(page)).toBe('rook');

    // Turned in the middle of a battle: nothing is lost, and the finger finds the next one.
    const before = await page.evaluate(() => JSON.stringify(window.app.play!.battle));
    await page.setViewportSize({ width: height, height: width });
    await expect.poll(() => page.locator('#app').evaluate((node) => [Math.abs(node.getBoundingClientRect().width - innerWidth) < 1, innerWidth > innerHeight])).toEqual([true, upright]);
    await settled(page);
    expect(await page.evaluate(() => JSON.stringify(window.app.play!.battle))).toBe(before);
    expect(await chosen(page)).toBe('rook');
    const mara = await unit(page, 'mara');
    await tapCell(page, mara.x, mara.y);
    await expect.poll(() => chosen(page)).toBe('mara');
    expect(errors).toEqual([]);
  });
}

test('a window that is pulled larger in the middle of a battle takes the board along without a jump', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: false, isMobile: false, baseURL: baseURL! });
  const page = await context.newPage();
  await page.addInitScript((saved) => localStorage.setItem('saltlight', JSON.stringify({ campaign: saved, settings: {} })), veteran());
  await page.goto('/');
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.getByRole('button', { name: /^2\. The Salt Road/ }).click();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).click();
  // Whoever has won there hears no talk.
  await settled(page);
  const cell = async () => { const [one, two] = [await cellAt(page, 2, 4), await cellAt(page, 3, 4)]; return Math.hypot(two.x - one.x, two.y - one.y) / page.viewportSize()!.height; };
  const first = await cell();
  for (const [width, height] of [[1290, 726], [1360, 765], [1600, 900], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.locator('#app').evaluate((node) => Math.abs(node.getBoundingClientRect().height - innerHeight) < 1)).toBe(true);
    await expect.poll(async () => Math.abs((await cell()) / first - 1), `${width}×${height}`).toBeLessThan(0.02);
  }
  // Keys are still explained where there are some.
  await page.evaluate(() => window.app.title());
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.locator('.help .keys')).toBeVisible();
  await context.close();
});

for (const locale of ['en-GB', 'pl-PL']) for (const [width, height] of [[915, 412], [740, 360]] as const) {
  test.describe(() => {
    test.use({ locale, viewport: { width, height } });
    test(`on a lying phone the name of the chart is whole, ${locale}, ${width}×${height}`, async ({ page }) => {
      const story = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine'.split(' ');
      await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }';
        document.head.append(style);
      }));
      for (const difficulty of ['calm', 'grim'] as const) {
        await page.goto('/');
        await page.evaluate((saved) => localStorage.setItem('saltlight', JSON.stringify({ campaign: saved, settings: {} })), veteran({ difficulty, salvage: 128, stars: Object.fromEntries(story.map((id) => [id, 3])) }));
        await page.reload();
        await page.locator('.title .big').tap();
        const names: string[] = [];
        for (let i = 0; i < 3; i++) {
          const head = await page.locator('.chart header').evaluate((node) => {
            const [name, level, purse] = [node.querySelector('h2')!, node.querySelector('h2 small')!, node.querySelector('.purse')!];
            const words = document.createRange();
            words.selectNodeContents(name.firstChild!);
            const [text, frame, beside, won] = [words, node, level, purse].map((one) => one.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect, DOMRect];
            return { name: name.textContent!, cut: name.scrollWidth > name.clientWidth, lines: Math.round(text.height / parseFloat(getComputedStyle(name).fontSize) / 1.15), inside: Math.max(text.right, beside.right, won.right) <= frame.right + 1, beside: beside.left >= text.right && beside.top < text.bottom, clear: won.top >= text.bottom - 3 };
          });
          names.push(head.name);
          expect({ ...head, name: '' }, head.name).toEqual({ name: '', cut: false, lines: 1, inside: true, beside: true, clear: true });
          await page.locator('.leaf').tap();
        }
        expect(new Set(names).size).toBe(3);
      }
    });
  });
}
