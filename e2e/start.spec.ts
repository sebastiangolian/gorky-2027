import { expect, test } from '@playwright/test';

test('the game opens', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app')).toContainText('Saltlight');
});
