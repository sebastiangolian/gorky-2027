import { expect, test } from '@playwright/test';
import { settled, tapCell, unit, watch } from './helpers';

test('a turn is played with one finger', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await settled(page);

  await tapCell(page, 1, 6);
  expect(await unit(page, 'mara')).toMatchObject({ x: 1, y: 6 });
  await page.getByRole('button', { name: 'Undo move' }).tap();
  expect(await unit(page, 'mara')).toMatchObject({ x: 1, y: 8 });

  // The first tap shows what will happen, the second one does it.
  await page.getByRole('button', { name: /^Rook/ }).tap();
  await page.getByRole('button', { name: /Rivet gun/ }).tap();
  await tapCell(page, 2, 5);
  await expect(page.locator('.hint')).toContainText('nobody is hit');
  await tapCell(page, 2, 5);
  await expect(page.getByRole('button', { name: /Rivet gun|Mirror|Boat hook/ }).first()).toBeVisible();

  await page.getByRole('button', { name: 'End turn' }).tap();
  await settled(page);
  await expect(page.locator('.goal')).toContainText('Turn 2');
  await page.getByRole('button', { name: 'Take back a turn' }).tap();
  await expect(page.locator('.goal')).toContainText('Turn 1');
  expect(errors).toEqual([]);
});

for (const [name, width, height] of [['a small phone', 320, 568], ['a phone on its side', 740, 360], ['a computer', 1280, 800]] as const) {
  test(`everything fits on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await settled(page);
    const layout = await page.evaluate(() => {
      const panel = document.querySelector('.panel')!.getBoundingClientRect();
      const { w, h } = window.play.battle;
      const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => window.play.screen({ x: x!, y: y! }));
      const buttons = [...document.querySelectorAll<HTMLElement>('.hud button')].map((button) => button.getBoundingClientRect());
      return { panel: { left: panel.left, top: panel.top }, corners, buttons: buttons.map(({ left, top, right, bottom }) => ({ left, top, right, bottom })) };
    });
    for (const corner of layout.corners) {
      expect(corner.x).toBeGreaterThan(0);
      expect(corner.x).toBeLessThan(width);
      expect(corner.y).toBeGreaterThan(0);
      expect(corner.y < layout.panel.top || corner.x < layout.panel.left).toBe(true);
    }
    for (const button of layout.buttons) {
      expect(button.left).toBeGreaterThanOrEqual(0);
      expect(button.right).toBeLessThanOrEqual(width);
      expect(button.bottom).toBeLessThanOrEqual(height);
      // Big enough for a finger.
      expect(button.bottom - button.top).toBeGreaterThanOrEqual(44);
      expect(button.right - button.left).toBeGreaterThanOrEqual(39);
    }
  });
}
