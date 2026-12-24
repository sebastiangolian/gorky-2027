import { expect, test } from '@playwright/test';
import { open, veteran } from './helpers';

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
