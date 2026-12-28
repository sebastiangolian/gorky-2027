import { expect, test } from '@playwright/test';
import { open, settled, veteran, watch } from './helpers';

const BEFORE_EBB = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp'.split(' ');
const slow = { timeout: 60_000 };

test('a night watch that is left waits, and one that is ended says what it came to', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran());
  const leave = async (): Promise<void> => {
    await page.getByRole('button', { name: 'Pause' }).tap();
    await page.getByRole('button', { name: 'Leave', exact: true }).tap();
  };
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('saltlight-watch') ?? 'null');
    if (saved) return;
    const { play } = window.app;
    play!.view.speed = 3;
    return play!.send({ do: 'end' });
  });
  await leave();
  await expect(page.locator('.page')).toContainText('The watch waits for you.', slow);
  await page.getByRole('button', { name: 'Leave, it can wait' }).tap();
  await expect(page.getByRole('button', { name: /^Another place/ })).toContainText('Go on, turn', slow);
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  await leave();
  await page.getByRole('button', { name: /^End the watch/ }).tap();
  await expect(page.locator('.watched')).toContainText('You held for', slow);
  await page.getByRole('button', { name: 'Leave', exact: true }).tap();
  await expect(page.getByRole('button', { name: /^Another place/ })).not.toContainText('Go on', slow);
  expect(errors).toEqual([]);
});

test('the chart says that the crew has changed, and leads to the card of who is new', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ stars: Object.fromEntries(BEFORE_EBB.map((id) => [id, 2])) }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  const line = page.getByRole('button', { name: /^Hessel stays in the camp\. Edda comes with you\./ });
  await line.tap();
  await expect(page.locator('.health')).toContainText('Edda', slow);
  await expect(page.locator('.health')).toContainText('goes next');
  await page.getByRole('button', { name: 'Hessel' }).tap();
  await expect(page.locator('.health')).toContainText('goes again right after');
  await expect(page.getByRole('button', { name: 'Edda' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the camp button stops shining once somebody has been there', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  const camp = page.getByRole('button', { name: /^Camp/ });
  await expect(camp).toHaveClass(/glow/, slow);
  await camp.tap();
  await page.getByRole('button', { name: 'Back to the chart' }).tap();
  await expect(camp).not.toHaveClass(/glow/, slow);
});
