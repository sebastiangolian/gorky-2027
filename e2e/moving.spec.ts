import { expect, test } from '@playwright/test';
import { open, settled, veteran, watch } from './helpers';

const STORY = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience wake'.split(' ');
const slow = { timeout: 60_000 };

test('a waiting watch goes to another device with the game, and what came is said', async ({ page, browser }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { (window as unknown as { copied: string }).copied = text; } } }));
  await open(page, veteran());
  await page.evaluate(() => window.app.watch(3));
  await settled(page);
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: /^Move the game/ }).tap();
  await expect(page.locator('.move')).toContainText('turns already played cannot be taken back there');
  await page.getByRole('button', { name: /^Copy the code/ }).tap();
  await expect(page.getByRole('button', { name: /^Copy the code/ })).toContainText('Copied', slow);
  const code = await page.evaluate(() => (window as unknown as { copied: string }).copied);

  const other = await (await browser.newContext({ hasTouch: true, isMobile: test.info().project.use.isMobile, viewport: { width: 320, height: 568 } })).newPage();
  const errors = watch(other);
  await other.goto(page.url());
  await other.getByRole('button', { name: 'Settings' }).tap();
  await other.getByRole('button', { name: /^Move the game/ }).tap();
  // A code that was cut off says so, and changes nothing.
  await other.getByLabel('A code from another device').fill(code.slice(0, -20));
  await other.getByRole('button', { name: /^Use this code/ }).tap();
  await expect(other.getByRole('alert')).toContainText('not a whole code');
  expect(await other.evaluate(() => localStorage.getItem('saltlight-watch'))).toBeNull();
  await other.getByLabel('A code from another device').fill(code);
  await other.getByRole('button', { name: /^Use this code/ }).tap();
  await expect(other.getByRole('status')).toHaveText('Game moved here: mission 12, 22 stars. A night watch is waiting.', slow);
  await expect(other.getByRole('button', { name: /^Night watch/ })).toContainText('Go on, turn 1');
  await other.getByRole('button', { name: /^Night watch/ }).tap();
  await other.getByRole('button', { name: /^Another place/ }).tap();
  await settled(other);
  expect(errors).toEqual([]);
  await other.close();
});

test('while a watch waits, a lamp on the chart leads to it, and is in the way of no mission', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, veteran({ stars: Object.fromEntries(STORY.map((id) => [id, 1])) }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  const lamp = page.getByRole('button', { name: 'Night watch: Go on, turn 1' });
  await expect(page.locator('.lantern')).toHaveCount(0);
  await page.evaluate(() => window.app.watch(3));
  await settled(page);
  await page.evaluate(() => window.app.chart());
  for (let sheet = 0; sheet < 3; sheet++) {
    await expect(lamp).toBeVisible();
    const boxes = (which: string) => page.locator(which).evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect));
    const [[sign], others] = [await boxes('.lantern'), await boxes('.spot, .leaf')];
    expect(Math.min(sign!.width, sign!.height)).toBeGreaterThanOrEqual(44);
    // The rules for the drawing of the chart do not reach the picture on the sign.
    expect((await boxes('.lantern svg'))[0]!.width).toBe(24);
    expect(await page.locator('.lantern path').first().evaluate((one) => getComputedStyle(one).stroke)).not.toBe('rgb(12, 19, 24)');
    expect(others.filter((one) => one.left < sign!.right && one.right > sign!.left && one.top < sign!.bottom && one.bottom > sign!.top)).toEqual([]);
    await page.locator('.leaf').tap();
  }
  await lamp.tap();
  await expect(page.getByRole('button', { name: /^Another place/ })).toContainText('Go on, turn 1');
  // Back to where one came from.
  await page.getByRole('button', { name: 'Back' }).tap();
  await expect(page.locator('.screens.chart')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the line that leads to another mission adds no height to the card of a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, veteran({ stars: { landfall: 3, road: 2, infirmary: 3, boilers: 2 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^Would be of use here: bandages/ }).tap();
  const back = page.getByRole('button', { name: /^Back to “The Drowned Chapel”/ });
  expect((await back.boundingBox())!.height).toBeLessThanOrEqual(48);
  await expect(page.locator('.about .yes')).toBeInViewport();
});

test('on a phone on its side the faces of the crew are whole', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await open(page, veteran());
  await page.evaluate(() => window.app.watch(3));
  await settled(page);
  const faces = await page.locator('.row .crew button').evaluateAll((all) => all.map((one) => {
    const [face, count] = [one.querySelector('img')!, one.querySelector(':scope > b')!];
    const { width } = face.getBoundingClientRect();
    // The face is a square as wide as its place, as far down as it is told to stand. The number begins about where it ends.
    const ends = face.getBoundingClientRect().top + parseFloat(getComputedStyle(face).objectPosition.split(' ')[1]!) + width;
    return { fit: getComputedStyle(face).objectFit, width, under: ends - count.getBoundingClientRect().top };
  }));
  expect(faces).toHaveLength(4);
  for (const { fit, width, under } of faces) {
    expect(fit).toBe('contain');
    expect(under).toBeLessThanOrEqual(6);
    expect(width).toBeGreaterThanOrEqual(36);
  }
});
