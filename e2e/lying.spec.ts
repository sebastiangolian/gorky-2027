import { expect, test, type Page } from '@playwright/test';
import { go, open, settled, tapCell, veteran, waterside, watch } from './helpers';

/** How wide and high a cell in the middle of the board is, and where the board ends, with everybody's head. */
const board = (page: Page) => page.evaluate(() => {
  const play = window.app.play!;
  const { w, h } = play.battle;
  const [cx, cy] = [(w - 1) / 2, (h - 1) / 2];
  const cell = (dx: number, dy: number) => { const [a, b] = [play.screen({ x: cx - dx, y: cy - dy }), play.screen({ x: cx + dx, y: cy + dy })]; return Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)); };
  const corners = [[-0.5, -0.5], [w - 0.5, -0.5], [-0.5, h - 0.5], [w - 0.5, h - 0.5]].map(([x, y]) => play.screen({ x: x!, y: y! }));
  const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
  const box = (what: string) => { const { left, right, top, bottom } = document.querySelector(what)!.getBoundingClientRect(); return { left, right, top, bottom }; };
  return { rows: h, wide: cell(0, 0.5), high: cell(0.5, 0), left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys), sideways: play.stage.sideways, pitch: play.stage.pitch, lens: play.stage.camera.fov, head: box('.top'), orders: box('.panel') };
});

/** What a cell measured, across and down, when the title still stood above the board. */
const BEFORE: Record<string, Record<string, readonly [number, number]>> = {
  '740x360': { 'The Infirmary': [37.7, 32.2], 'The Salt Road': [34.4, 29.3], 'The Cisterns': [31.7, 27] },
  '915x412': { 'The Infirmary': [46.7, 39.8], 'The Salt Road': [46.7, 39.8], 'The Cisterns': [44.4, 37.8] },
};

for (const [width, height] of [[740, 360], [915, 412]] as const) {
  test(`on a lying phone of ${width}×${height} the board gets the height of the screen, and its cells are a fifth larger`, async ({ page }) => {
    const errors = watch(page);
    await page.setViewportSize({ width, height });
    for (const [name, [wide, high]] of Object.entries(BEFORE[`${width}x${height}`]!)) {
      await page.addInitScript(() => localStorage.clear());
      await open(page, veteran());
      await go(page, name);
      const seen = await board(page);
      expect(seen.sideways, name).toBe(true);
      expect(seen.wide, name).toBeGreaterThan(wide * 1.2);
      expect(seen.high, name).toBeGreaterThan(high * 1.2);
      // Nothing of it lies under the orders, or beyond the edge.
      expect(Math.min(seen.left, seen.top), name).toBeGreaterThan(0);
      expect(seen.right, name).toBeLessThan(Math.min(seen.head.left, seen.orders.left));
      expect(seen.bottom, name).toBeLessThan(height);
      // The title stands over the orders, and they do not touch.
      expect(seen.head.left, name).toBeGreaterThan(width / 2);
      expect(seen.orders.top, name).toBeGreaterThanOrEqual(seen.head.bottom - 0.5);
    }
    expect(errors).toEqual([]);
  });
}

test('the board of a lying phone keeps out of the notch and off the line at the lower edge', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can pretend to have a notch.');
  await page.setViewportSize({ width: 844, height: 390 });
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 47, right: 47, top: 0, bottom: 21 } });
  await open(page, veteran());
  await go(page, 'The Cisterns');
  expect(await page.locator('.labels').evaluate((node) => getComputedStyle(node).paddingLeft)).toBe('47px');
  const seen = await board(page);
  expect(seen.left).toBeGreaterThan(47);
  expect(seen.bottom).toBeLessThan(390 - 21);
  expect(seen.right).toBeLessThan(seen.orders.left);
  expect(await page.locator('.hud button').evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)))).toBeLessThanOrEqual(844 - 47);
});

test('upright and on a tablet the camera looks at the board as before', async ({ page }) => {
  for (const [width, height, wide] of [[412, 865, 51.5], [1280, 800, 40.5]] as const) {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.clear());
    await open(page, veteran());
    await go(page, 'The Cisterns');
    const seen = await board(page);
    expect([seen.pitch, seen.lens, seen.sideways], `${width}`).toEqual([1.02, 26, false]);
    // There the board does not lie on its side, so across is the other way.
    expect(seen.high, `${width}`).toBeCloseTo(wide, 0);
    expect(seen.orders.top > seen.head.top || seen.head.left === 0, `${width}`).toBe(true);
  }
});

for (const [width, height] of [[740, 360], [568, 320]] as const) test(`a long text stays between the title and the orders at ${width}×${height}, also in wide letters`, async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }';
    document.head.append(style);
  }));
  await page.setViewportSize({ width, height });
  await open(page, veteran());
  await go(page, 'The Cisterns');
  const [mara] = await page.evaluate(() => {
    const play = window.app.play!;
    const one = play.battle.units.find(({ kind }) => kind === 'mara')!;
    play.select(one.id);
    play.choose('anchor');
    return [one];
  });
  await tapCell(page, mara!.x, mara!.y);
  const boxes = () => page.evaluate(() => {
    const box = (one: Element) => one.getBoundingClientRect();
    const words = document.querySelector('.hint p')!;
    return { head: box(document.querySelector('.top')!).bottom, hint: box(document.querySelector('.hint')!).top, words: box(words).top, reads: words.clientHeight, last: box(document.querySelector('.end')!).bottom, buttons: [...document.querySelectorAll('.hint button')].map((one) => box(one).height) };
  });
  // The longest there is, with a yes and a no under it.
  await page.evaluate(() => {
    const play = window.app.play! as unknown as { state: (short?: boolean) => { hint: { title: string; text: string }; confirm: string }; refresh: () => void };
    const real = play.state.bind(play);
    play.state = (short) => ({ ...real(short), confirm: 'Go', hint: { title: 'A long one.', text: 'So much that it cannot all be read at once. '.repeat(9) } });
    play.refresh();
  });
  const seen = await boxes();
  expect(seen.hint).toBeGreaterThanOrEqual(seen.head - 0.5);
  expect(seen.words).toBeGreaterThanOrEqual(seen.head - 0.5);
  expect(seen.reads).toBeGreaterThan(24);
  expect(seen.last).toBeLessThanOrEqual(height);
  expect(Math.min(...seen.buttons)).toBeGreaterThanOrEqual(44);
  // What does not fit can be scrolled, and one sees that it goes on.
  await expect(page.locator('.hint')).toHaveClass(/further/);
});

test('a yes that costs a friend is red and says who falls', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Salt Road');
  const { foe, mara } = await waterside(page);
  const set = (hp: number) => page.evaluate(([at, stands, left]) => {
    const play = window.app.play!;
    const kind = (name: string) => play.battle.units.find((one) => one.kind === name)!;
    // Beside the creature that is swung at stands Rook.
    const rook = { x: at.x + at.x - stands.x, y: at.y + at.y - stands.y };
    play.battle = { ...play.battle, terrain: play.battle.terrain.map(() => 'floor'), props: [], marks: [], waves: {}, units: [{ ...kind('mara'), ...stands, attacks: ['hook', 'anchor'], charges: { anchor: 2 } }, { ...kind('rook'), ...rook, hp: left }, { ...kind('shuck'), ...at, hp: 3, intents: [] }] };
    play.view.show(play.battle);
    play.select(kind('mara').id);
    play.choose('anchor');
  }, [foe, mara, hp] as const);
  await set(1);
  await tapCell(page, foe.x, foe.y);
  const yes = page.locator('.hint .yes');
  await expect(yes).toHaveText('Go Rook falls');
  await expect(yes).toHaveAccessibleName('Go, hurts your own side: Rook falls');
  // Red, and not a paler orange: hardly any green in it.
  const [red, green] = (await yes.evaluate((one) => getComputedStyle(one).backgroundColor)).match(/\d+/g)!.map(Number);
  expect(red! / green!).toBeGreaterThan(4);
  await page.evaluate(() => window.app.play!.cancel());
  await set(6);
  await tapCell(page, foe.x, foe.y);
  await expect(yes).toHaveText(/^Go Rook −\d$/);
  // The orange one of a blow that saves more than it costs does not sound like the red one.
  await page.evaluate(() => {
    const play = window.app.play! as unknown as { state: (short?: boolean) => object; cancel: () => void };
    const real = play.state.bind(play);
    play.state = (short) => ({ ...real(short), spares: true });
    play.cancel();
  });
  await set(6);
  await tapCell(page, foe.x, foe.y);
  await expect(yes).toHaveAccessibleName(/^Go, costs your own side less than it saves: Rook −\d$/);
  await settled(page);
});

test('beside the list of the camp the person stays in sight, and who sat by the fire keeps the place on the page', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await open(page, veteran({ fire: { waits: 'even', heard: [], bonds: {} } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  const down = () => page.locator('.camp .page').evaluate((one) => { one.scrollTop = one.scrollHeight; return one.scrollTop; });
  expect(await down()).toBeGreaterThan(40);
  await expect(page.locator('.health b').first()).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.people .chosen')).toBeInViewport({ ratio: 0.8 });
  await page.locator('.camp .page').evaluate((one) => { one.scrollTop = 20; });
  const place = () => page.locator('.list .card').nth(1).evaluate((one) => one.getBoundingClientRect().top);
  const before = await place();
  // Not with a finger, which would scroll the page first.
  await page.getByRole('button', { name: /^By the fire/ }).evaluate((one: HTMLElement) => one.click());
  await page.getByRole('button', { name: 'Skip' }).tap();
  const fire = page.getByRole('button', { name: /^By the fire/ });
  await expect(fire).toBeDisabled();
  await expect(fire).toContainText('You have heard this.');
  expect(Math.abs(await place() - before)).toBeLessThan(2);
  // With the next visit it is gone.
  await page.getByRole('button', { name: /^Back/ }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await expect(fire).toHaveCount(0);
});
