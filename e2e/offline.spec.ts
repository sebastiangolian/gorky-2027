import { expect, test } from '@playwright/test';
import { newGame, open } from './helpers';

test('after the first visit the game works without a network', async ({ page, context }) => {
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise<void>((done) => {
    if (navigator.serviceWorker.controller) done();
    else navigator.serviceWorker.addEventListener('controllerchange', () => done(), { once: true });
  })));
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Saltlight' })).toBeVisible();
  await newGame(page);
  await expect(page.locator('.goal')).toContainText('Clear the pier');
});
