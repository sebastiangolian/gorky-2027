import { expect, test, type Page } from '@playwright/test';
import { go, open, veteran, watch } from './helpers';

const skills = (page: Page) => page.locator('.attacks button').evaluateAll((all) => all.map((one) => { const { left, width } = one.getBoundingClientRect(); return [Math.round(left), Math.round(width)]; }));

test('a skill that is bought later takes the end of the row, and the others stay where they were', async ({ page }) => {
  const errors = watch(page);
  const { crew } = veteran();
  await open(page, veteran({ crew: { ...crew, mara: { hp: 5, upgrades: [] } } }));
  await go(page, 'Landfall');
  const two = await skills(page);
  await page.evaluate(() => localStorage.clear());
  await page.addInitScript((saved) => localStorage.setItem('saltlight', JSON.stringify({ campaign: saved, settings: {} })), veteran());
  await page.reload();
  await go(page, 'Landfall');
  const three = await skills(page);
  expect([two.length, three.length]).toEqual([2, 3]);
  expect(three.slice(0, 2)).toEqual(two);
  expect(errors).toEqual([]);
});

test('on a lying phone the drop over whoever will fall is small', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 915, height: 412 });
  await open(page, veteran());
  await go(page, 'The Infirmary');
  const drop = async () => {
    await page.evaluate(() => {
      const play = window.app.play!;
      const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
      const foe = play.battle.units.find(({ side }) => side === 'foe')!;
      play.battle = { ...play.battle, marks: [], units: [{ ...mara, hp: 1, x: 3, y: 6 }, { ...foe, kind: 'shuck', size: 1, attacks: ['pinch'], x: 2, y: 6, intents: [{ attack: 'pinch', aim: { dir: 1 } }] }] };
      // Nobody is chosen who may still walk, or there is only a small skull.
      play.battle.units[0]!.moved = true;
      play.refresh();
    });
    await expect(page.locator('.pin .drop')).toHaveCount(1);
    // It grows, and on a slow machine for long: as large as it gets is where it no longer changes.
    return page.evaluate(async () => {
      const size = (): number => { const box = document.querySelector('.pin .drop')!.getBoundingClientRect(); return Math.max(box.width, box.height); };
      const frames = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) await new Promise((done) => requestAnimationFrame(done)); };
      for (let last = -1, still = 0; still < 3;) {
        await frames(10);
        await new Promise((done) => setTimeout(done, 250));
        const now = size();
        still = now > 20 && Math.abs(now - last) < 0.5 ? still + 1 : 0;
        last = now;
      }
      return size();
    });
  };
  const lying = await drop();
  expect(lying).toBeLessThan(48);
  await page.setViewportSize({ width: 412, height: 865 });
  const upright = await drop();
  expect(upright).toBeGreaterThan(48);
  expect(errors).toEqual([]);
});
