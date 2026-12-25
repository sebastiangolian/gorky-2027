import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { open, settled, watch } from './helpers';

test('a new game begins with a film, and its first line is not said again', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  for (const text of ['For ninety years', 'Four nights ago', 'the salvage tug Petrel']) {
    await expect(page.locator('.tell')).toContainText(text);
    // Texts fade in.
    await page.waitForTimeout(1100);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id }) => id), text).toEqual([]);
    await page.locator('.tell').tap();
  }
  await expect(page.locator('.say')).toContainText('No radio');
  await page.getByRole('button', { name: 'Skip' }).tap();
  await settled(page);
  expect(errors).toEqual([]);
});

test('who left during the film comes back to it', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  await expect(page.locator('.tell')).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(page.getByRole('heading', { name: 'Varn Skerry' })).toBeVisible();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await expect(page.locator('.tell')).toContainText('For ninety years');
});
