import { expect, test } from '@playwright/test';
import type { Campaign } from '../src/game/campaign';
import { go, open, settled, skip, tapCell, unit, veteran, watch } from './helpers';

const { stars, crew } = veteran();
/** The lamp burns. `done` more missions of the second chapter are over. */
const ashore = (done = 0): Campaign => veteran({
  stars: { ...stars, lamp: 2, ...Object.fromEntries(['ebb', 'wrecks', 'channel', 'legs', 'tide'].slice(0, done).map((id) => [id, 1])) },
  crew: { ...crew, ...(done > 0 ? { edda: { hp: 6, upgrades: ['edda-keg'] } } : {}) },
});

test('the sea bed opens when the lamp burns, and the island stays a tap away', async ({ page }) => {
  const errors = watch(page);
  await open(page, ashore());
  await expect(page.locator('.lead')).toHaveText('The light is burning. The sea has gone out.');
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.getByRole('heading', { name: 'Sea bed' })).toBeVisible();
  await expect(page.locator('.about')).toContainText('The Long Ebb');
  await page.getByRole('button', { name: 'Island' }).tap();
  await expect(page.getByRole('heading', { name: 'Varn Skerry' })).toBeVisible();
  await expect(page.locator('.about')).toContainText('The Great Lamp');
  await page.getByRole('button', { name: 'Sea bed' }).tap();
  await expect(page.locator('.about')).toContainText('The Long Ebb');
  expect(errors).toEqual([]);
});

test('Edda drags a friend and rolls out a barrel', async ({ page }) => {
  const errors = watch(page);
  await open(page, ashore(1));
  await go(page, "The Ships' Graveyard");
  await page.getByRole('button', { name: /^Edda/ }).tap();
  await page.getByRole('button', { name: /Life line/ }).tap();
  const hessel = await unit(page, 'hessel');
  await tapCell(page, hessel.x, hessel.y);
  // Hessel stands next to her already.
  await expect(page.locator('.hint')).toContainText('Life line: nobody is hit.');
  await page.getByRole('button', { name: /Powder keg/ }).tap();
  const edda = await unit(page, 'edda');
  await tapCell(page, edda.x, edda.y - 1);
  await expect(page.locator('.hint')).toContainText('Powder keg: a barrel here.');
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await settled(page);
  expect(await page.evaluate(([x, y]) => window.app.play!.battle.props.some((prop) => prop.kind === 'barrel' && prop.x === x && prop.y === y), [edda.x, edda.y - 1])).toBe(true);
  expect(errors).toEqual([]);
});

test('the second chapter ends when Number Nine stops', async ({ page }) => {
  test.slow();
  const errors = watch(page);
  await open(page, ashore(5));
  await go(page, 'Number Nine');
  await page.evaluate(() => {
    const play = window.app.play!;
    play.battle = { ...play.battle, marks: [], units: play.battle.units.map((one) => (one.kind === 'auger' ? { ...one, hp: 1, x: 1, y: 6, intents: [] } : one)) };
    play.view.show(play.battle);
    play.refresh();
  });
  await page.getByRole('button', { name: /^Rook/ }).tap();
  await tapCell(page, 2, 7);
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Number Nine' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Go on' }).tap();
  await expect(page.locator('.tell')).toContainText('The drill stopped');
  await skip(page);
  await expect(page.locator('.lead')).toHaveText('The light on Varn Skerry is burning.');
  expect(errors).toEqual([]);
});

test('Tam waits off the way, and when he falls it is over', async ({ page }) => {
  const errors = watch(page);
  await open(page, ashore(2));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: 'On the way: The Boy Who Counted' }).tap();
  await page.getByRole('button', { name: /^Go$/ }).tap();
  await skip(page);
  await settled(page);
  await expect(page.locator('.crew button')).toHaveCount(4);
  await page.evaluate(() => {
    const play = window.app.play!;
    const tam = play.battle.units.find(({ kind }) => kind === 'tam')!;
    const shuck = { ...tam, id: 999, side: 'foe' as const, kind: 'shuck' as const, x: tam.x + 1, hp: 3, maxHp: 3, facing: 3 as const, attacks: ['pinch' as const], intents: [{ attack: 'pinch' as const, aim: { dir: 3 as const } }] };
    play.battle = { ...play.battle, units: [...play.battle.units.map((unit) => (unit === tam ? { ...tam, hp: 1 } : unit)), shuck] };
    play.view.show(play.battle);
    play.refresh();
  });
  await page.getByRole('button', { name: 'End turn' }).tap();
  await page.getByRole('button', { name: 'End', exact: true }).tap();
  await expect(page.locator('.screens')).toContainText('Tam has to be carried home.');
  expect(errors).toEqual([]);
});
