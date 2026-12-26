import { expect, test } from '@playwright/test';
import { lastBlow, newGame, open, seen, veteran } from './helpers';

test('battles leave nothing behind on the graphics card', async ({ page }) => {
  await open(page, veteran());
  const shapes = async (round: number): Promise<number> => page.evaluate(async (first) => {
    for (let i = 0; i < 4; i++) {
      window.app.watch(first + i);
      await new Promise((done) => setTimeout(done, 150));
    }
    window.app.title();
    await new Promise((done) => setTimeout(done, 300));
    return window.app.shapes;
  }, round);
  await shapes(0);
  const before = await shapes(10);
  // Other places have a few other things in them, but it must not add up.
  expect(await shapes(20)).toBeLessThan(before + 15);
});

test('nor does the last blow, however often it is shown once more', async ({ page }) => {
  await open(page);
  await newGame(page);
  const round = async (): Promise<number> => {
    // The same battle again, as if it had never been over.
    await page.evaluate(() => {
      const { play, screens } = window.app as unknown as { play: { over: boolean; battle: unknown; turns: unknown[] }; screens: { close: () => void } };
      screens.close();
      Object.assign(play, { over: false, battle: play.turns[0] });
    });
    await lastBlow(page);
    await expect(page.locator('.reel.opens')).toBeVisible();
    // Into the middle of the blow.
    await page.waitForTimeout(700);
    await seen(page);
    await expect(page.locator('.reel')).toHaveCount(0);
    return page.evaluate(() => window.app.shapes);
  };
  await round();
  const before = await round();
  await round();
  expect(await round()).toBeLessThan(before + 3);
});
