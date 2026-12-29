import { expect, test } from '@playwright/test';
import type { Campaign } from '../src/game/campaign';
import { endTurn, go, open, seen, settled, skip, tapCell, unit, veteran, watch } from './helpers';

const { stars, crew } = veteran();
/** The lamp burns. `done` more missions of the second chapter are over. */
const ashore = (done = 0): Campaign => veteran({
  stars: { ...stars, lamp: 2, ...Object.fromEntries(['ebb', 'wrecks', 'channel', 'legs', 'tide'].slice(0, done).map((id) => [id, 1])) },
  crew: { ...crew, ...(done > 0 ? { edda: { hp: 6, upgrades: ['edda-keg'] } } : {}) },
});

test('the sea bed opens when the lamp burns, and the island stays a tap away', async ({ page }) => {
  const errors = watch(page);
  await open(page, ashore());
  await expect(page.locator('p.lead')).toHaveText('The light is burning. The sea has gone out.');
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

test('what happened on the sea bed was before the sea came home, as soon as the chart shows it back', async ({ page }) => {
  await open(page, ashore(5));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^On the way: The Boy Who Counted/ }).tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(page.locator('.say')).toContainText('This was before the sea came home.');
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
  await expect(page.locator('.hint')).toContainText('Life line: nobody is hit, and the action is gone.');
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
  await seen(page);
  await expect(page.getByRole('heading', { name: 'Number Nine' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Go on' }).tap();
  await expect(page.locator('.tell')).toContainText('The drill stopped');
  await skip(page);
  await expect(page.locator('p.lead')).toHaveText('The light is burning. The Petrel is on her way home.');
  // The third chapter has a chart of its own, and the others are still there.
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.getByRole('heading', { name: 'Homeward' })).toBeVisible();
  await expect(page.locator('.about')).toContainText('Casting Off');
  await expect(page.locator('.spot:not([disabled])')).toHaveCount(1);
  for (const chart of ['Island', 'Sea bed', 'Homeward']) await page.getByRole('button', { name: chart, exact: true }).tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(page.locator('.tell')).toContainText('A week later the Petrel cast off.');
  await skip(page);
  await settled(page);
  await expect(page.getByRole('button', { name: 'deck tilts in 2 turns, to the right' })).toBeVisible();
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

test('the chart and the camp say who goes, and a talk goes on wherever it is tapped', async ({ page }) => {
  const errors = watch(page);
  await open(page, ashore(1));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.getByRole('img', { name: 'Goes: Mara, Rook, Hessel, Edda' })).toBeVisible();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await expect(page.locator('.health')).toContainText('goes next');
  await page.getByRole('button', { name: 'Juno' }).tap();
  await expect(page.locator('.health')).toContainText('stays at home next');
  await expect(page.locator('.health')).toContainText('goes again right after: The Channel Lights');
  await page.getByRole('button', { name: 'Back to the chart' }).tap();
  await page.getByRole('button', { name: /^Go$/ }).tap();
  const line = await page.locator('.say .text').textContent();
  await page.touchscreen.tap(60, 260);
  await expect(page.locator('.say .text')).not.toHaveText(line!);
  await skip(page);
  await settled(page);
  await expect(page.locator('.goal')).toContainText('creatures: 4, more to come');
  expect(errors).toEqual([]);
});

test('three in a column each keep their signs in their own cell', async ({ page }) => {
  await open(page, ashore(1));
  await go(page, "The Ships' Graveyard");
  // Three creatures right behind each other.
  await page.evaluate(() => {
    const play = window.app.play!;
    const { units } = play.battle;
    const rook = units.find(({ kind }) => kind === 'rook')!;
    const shuck = units.find(({ kind }) => kind === 'shuck')!;
    play.battle = { ...play.battle, marks: [], units: [...[-1, 0, 1].map((down) => ({ ...shuck, id: 900 + down, hp: 2 + down, x: rook.x, y: rook.y + down })), { ...rook, x: rook.x === 0 ? 6 : 0 }] };
    play.view.show(play.battle);
    play.refresh();
  });
  /** How far the lower edge of every heart is from the feet of its owner, in cells, whether it is theirs, and whether two of them touch. */
  const labels = () => page.evaluate(() => {
    const play = window.app.play!;
    const [one, next] = [0, 1].map((x) => play.view.screen({ x, y: 4 }));
    const boxes = [...document.querySelectorAll('.label.foe .hp')].map((heart) => ({ text: heart.textContent, ...heart.getBoundingClientRect().toJSON() as DOMRect })).sort((a, b) => a.bottom - b.bottom);
    const feet = play.battle.units.map((unit) => play.view.screen(unit).y).slice(0, 3);
    return boxes.length === 3 && boxes.every((box, i) => box.text === String(i + 1) && Math.abs(box.bottom - feet[i]!) < (next!.x - one!.x) * 0.6 && (i === 0 || box.top >= boxes[i - 1]!.bottom - 3));
  });
  await expect.poll(labels).toBe(true);
});

test('on the landing stage those that never strike go into the water by themselves, and that is known before', async ({ page }) => {
  test.slow();
  const errors = watch(page);
  await open(page, { ...ashore(3), met: ['tender'] });
  await go(page, 'The Landing Stage');
  await page.evaluate(() => {
    const play = window.app.play!;
    const { w, terrain, units } = play.battle;
    play.battle = { ...play.battle, turn: 6, marks: [], waves: {}, terrain: terrain.map((kind, i) => (i >= 8 * w ? 'water' as const : kind)), props: play.battle.props.filter(({ y }) => y < 8), units: units.filter(({ side, kind }) => side === 'crew' || kind === 'tender').map((one, i) => (one.side === 'crew' ? { ...one, y: 5, x: 1 + i } : one)) };
    play.view.show(play.battle);
    play.refresh();
  });
  await expect(page.locator('.hint')).toContainText('The others go into the water by themselves when the turn ends, and the mission is won.');
  await endTurn(page);
  // Without a graphics card everybody walks slowly.
  await expect(page.locator('.screens.open')).toBeVisible({ timeout: 60_000 });
  expect(await page.evaluate(() => window.app.play?.battle.result ?? 'won')).toBe('won');
  expect(errors).toEqual([]);
});
