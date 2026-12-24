import { expect, test } from '@playwright/test';
import { open, settled, veteran, watch } from './helpers';

/** Somebody who taps everywhere without thinking must not be able to break anything. */
for (const [name, width, height] of [['upright', 390, 844], ['on its side', 740, 360]] as const) {
  test(`random taps on a phone ${name}`, async ({ page }) => {
    const errors = watch(page);
    await page.setViewportSize({ width, height });
    await open(page, veteran());
    await page.evaluate(() => window.app.watch(7));
    await settled(page);
    let seed = 1;
    const next = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const end = Date.now() + 12_000;
    while (Date.now() < end) {
      const buttons = page.locator((await page.locator('.screens.open').count()) ? '.screens button:enabled' : '.panel button:enabled');
      const count = await buttons.count();
      if (count > 0 && next() < 0.35) await buttons.nth(Math.floor(next() * count)).tap({ timeout: 700 }).catch(() => undefined);
      else await page.touchscreen.tap(next() * width, next() * height);
      const wrong = await page.evaluate(() => {
        const battle = window.app.play?.battle;
        if (!battle) return null;
        const places = battle.units.filter(({ size }) => size === 1).map(({ x, y }) => `${x},${y}`);
        if (new Set(places).size !== places.length) return 'two on one cell';
        return battle.units.some(({ hp, maxHp }) => hp <= 0 || hp > maxHp) ? 'impossible health' : null;
      });
      expect(wrong).toBeNull();
    }
    expect(errors).toEqual([]);
  });
}
