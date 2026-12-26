import { expect, test, type Page } from '@playwright/test';
import { go, lastBlow, newGame, open, veteran, watch } from './helpers';

const reel = (page: Page) => page.locator('.reel');
const result = (page: Page) => page.locator('.result.won .slip');
const saved = (page: Page): Promise<{ salvage: number; stars: Record<string, number> }> => page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign);
/** The slow picture is on the screen. */
const runs = (page: Page) => expect(page.locator('.filming .reel.opens')).toBeVisible();

test('the last blow is shown once more, and one tap leads to the result', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await newGame(page);
  await lastBlow(page);
  await runs(page);
  await expect(page.locator('.panel')).toBeHidden();
  // The creature is back, and everything is paid already.
  const { salvage, stars } = await saved(page);
  expect(stars.landfall).toBeGreaterThan(0);
  // The finger is where the button of the next page will be.
  const { width, height } = page.viewportSize()!;
  await page.touchscreen.tap(width / 2, height - 60);
  await expect(result(page)).toBeVisible();
  await expect(reel(page)).toHaveCount(0);
  await expect(result(page)).toBeVisible();
  await expect(page.locator('.filming')).toHaveCount(0);
  expect((await saved(page)).salvage).toBe(salvage);
  expect(errors).toEqual([]);
});

test('a second tap in a hurry does not throw the result away', async ({ page }) => {
  await open(page);
  await newGame(page);
  await lastBlow(page);
  await runs(page);
  const left = await page.evaluate(async () => {
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    /** A finger where the button is, whatever lies there. */
    const tap = (): void => {
      const { x, y, width, height } = document.querySelector('.result .big')!.getBoundingClientRect();
      (document.elementFromPoint(x + width / 2, y + height / 2) as HTMLElement).click();
    };
    document.querySelector<HTMLElement>('.reel')!.click();
    while (!document.querySelector('.result .big')) await wait(20);
    await wait(400);
    tap();
    // The same with the keyboard: the button has the focus.
    document.querySelector<HTMLElement>('.result .big')?.click();
    const stays = document.querySelector('.result.won') !== null;
    // Without a graphics card it can take seconds until the page is on the screen, and only then the time runs. Whoever goes on tapping gets through.
    for (const late = performance.now() + 60_000; document.querySelector('.result.won') && performance.now() < late;) {
      await wait(100);
      tap();
    }
    return [stays, document.querySelector('.result.won') === null];
  });
  expect(left).toEqual([true, true]);
});

test('it ends by itself, also on a phone that is turned in the middle of it', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await newGame(page);
  await lastBlow(page);
  await runs(page);
  await page.setViewportSize({ width: 740, height: 360 });
  await expect(result(page)).toBeVisible();
  await expect(reel(page)).toHaveCount(0);
  // Behind the page the battle is as it ended.
  expect(await page.evaluate(() => { const { view, battle } = window.app.play!; return [view.units.size === battle.units.length, view.speed]; })).toEqual([true, 1]);
  expect(errors).toEqual([]);
});

test('whoever closes the page during it has won once', async ({ page }) => {
  await open(page);
  await newGame(page);
  await lastBlow(page);
  await runs(page);
  const before = await saved(page);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('The Salt Road');
  const after = await saved(page);
  expect([after.salvage, after.stars]).toEqual([before.salvage, before.stars]);
});

test('any key ends it, and does nothing else', async ({ page }) => {
  await open(page);
  await newGame(page);
  await lastBlow(page);
  await runs(page);
  await page.keyboard.press('Enter');
  await expect(result(page)).toBeVisible();
  await expect(reel(page)).toHaveCount(0);
  await expect(result(page)).toBeVisible();
});

/** Goes to the result without it, not even for a moment. */
const straight = async (page: Page, end: () => Promise<void>): Promise<void> => {
  await page.evaluate(() => new MutationObserver(() => document.querySelector('.reel') && (document.documentElement.dataset.reel = 'yes')).observe(document.documentElement, { childList: true, subtree: true }));
  await end();
  await expect(result(page)).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-reel', 'yes');
};

test('whoever has won here before is not shown a plain blow again', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'Landfall');
  await straight(page, () => lastBlow(page));
});

test('whoever asked for less motion gets none of it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await newGame(page);
  await straight(page, () => lastBlow(page));
});

test('a walk through the gate is not shown again', async ({ page }) => {
  await open(page, veteran({ stars: { landfall: 1 } }));
  await go(page, 'The Salt Road');
  await straight(page, () => page.evaluate(() => {
    const play = window.app.play!;
    const { terrain, w, units } = play.battle;
    const [gate, ...exits] = terrain.flatMap((kind, i) => (kind === 'exit' ? [{ x: i % w, y: Math.floor(i / w) }] : []));
    const [first, ...rest] = units.filter(({ side }) => side === 'crew');
    play.battle = { ...play.battle, units: [{ ...first!, x: gate!.x, y: gate!.y + 1 }, ...rest.map((one, i) => ({ ...one, ...exits[i]! })), { ...units.find(({ side }) => side === 'foe')!, x: 3, y: 8, intents: [] }] };
    play.view.show(play.battle);
    void play.send({ do: 'move', id: first!.id, to: gate! });
  }));
});

test('a mission that is left during it takes it along', async ({ page }) => {
  await open(page);
  await newGame(page);
  await lastBlow(page);
  await runs(page);
  await page.evaluate(() => window.app.title());
  await expect(reel(page)).toHaveCount(0);
  await expect(page.locator('.filming')).toHaveCount(0);
  // The next battle is seen from where it should be.
  await go(page, 'The Salt Road');
  await expect(page.locator('.panel')).toBeVisible();
});
