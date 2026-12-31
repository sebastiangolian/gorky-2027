import { expect, test } from '@playwright/test';
import type { Campaign } from '../src/game/campaign';
import { go, lastBlow, open, settled, veteran, watch } from './helpers';

test('what two people did for each other is talked about by the fire, once, and stays in the notebook', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran());
  await go(page, 'The Infirmary');
  // Something is about to strike Juno, and Rook has a line on it. Another one keeps the battle going.
  await page.evaluate(() => {
    const play = window.app.play!;
    const [mara, rook, juno] = ['mara', 'rook', 'juno'].map((who) => play.battle.units.find(({ kind }) => kind === who)!);
    const shuck = play.battle.units.find(({ kind }) => kind === 'shuck')!;
    play.battle = { ...play.battle, waves: {}, marks: [], props: [], units: [{ ...mara!, x: 5, y: 7 }, { ...rook!, x: 0, y: 5 }, { ...juno!, x: 3, y: 5 }, { ...shuck, x: 2, y: 5, hp: 1, intents: [{ attack: 'pinch', aim: { dir: 1 } }] }, { ...shuck, id: 99, x: 6, y: 3, intents: [] }] };
    play.view.show(play.battle);
    play.refresh();
    return play.send({ do: 'attack', id: rook!.id, attack: 'rivet', at: { x: 2, y: 5 } });
  });
  // It is still known after a break.
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  expect(await page.evaluate(() => window.app.play!.battle.tally)).toEqual({ drowned: 0, lamps: 0, rings: 0, hurt: false });
  await lastBlow(page);
  // Nobody lost any health, and the break has not made anybody forget that.
  expect(await page.evaluate(() => localStorage.getItem('saltlight-feats'))).toContain('unhurt');
  await page.getByRole('button', { name: 'Go on' }).tap();
  const camp = page.getByRole('button', { name: /^Camp/ });
  await expect(camp).toContainText('Somebody by the fire');
  await expect(camp.getByRole('img', { name: 'Juno and Rook are talking' })).toBeVisible();
  await camp.tap();
  const fire = page.getByRole('button', { name: /^By the fire/ });
  await expect(fire).toContainText('Juno and Rook are talking');
  await fire.tap();
  await expect(page.locator('.say')).toContainText('It was right behind me');
  // The room they sit in is the camp.
  await expect(page.locator('.scene')).toHaveAttribute('data-place', /^camp/);
  for (const line of ['I had.', 'Do you always look behind people?', 'Behind boilers, mostly.']) {
    await page.locator('.say').tap();
    await expect(page.locator('.say')).toContainText(line);
  }
  await page.locator('.say').tap();
  await expect(page.getByRole('heading', { name: 'Camp' })).toBeVisible();
  // It keeps its place until one leaves, so that nothing moves under a finger.
  await expect(fire).toBeDisabled();

  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(camp).not.toContainText('fire');
  await page.getByRole('button', { name: 'Notes' }).tap();
  await page.getByRole('button', { name: /^Behind your back/ }).tap();
  await expect(page.locator('.say')).toContainText('It was right behind me');
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.locator('.paper')).toContainText('What was said by the fire');
  expect(errors).toEqual([]);
});

/** The second chapter, with everything in the boat house and a talk that waits. */
const late = (rest: Partial<Campaign> = {}): Campaign => veteran({
  stars: Object.fromEntries('landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs'.split(' ').map((id) => [id, 2])),
  crew: { ...veteran().crew, juno: { hp: 2, upgrades: [] }, edda: { hp: 6, upgrades: [] } }, home: ['photo', 'chair', 'cat', 'lanterns', 'gramophone', 'rug'],
  fire: { waits: 'even', heard: [], bonds: {} }, ...rest,
});

for (const locale of ['pl-PL', 'en-GB']) test.describe(`the camp in ${locale}`, () => {
  test.use({ locale });
  test('two faces on the button say that somebody talks, also when somebody is hurt, and the way into the boat house is always there', async ({ page }) => {
    await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.02em; }';
      document.head.append(style);
    }));
    await open(page, late());
    for (const [width, height] of [[320, 568], [390, 844], [740, 360]] as const) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => (window.app as unknown as { chart: () => void }).chart());
      const camp = page.locator('[data-go=camp]');
      await expect(camp).toContainText(/Rany: Juno|Juno is hurt/);
      await expect(camp.locator('.two img')).toHaveCount(2);
      // Nothing hangs out of the button.
      const spill = await camp.evaluate((button) => {
        const box = button.getBoundingClientRect();
        const text = document.createRange();
        text.selectNodeContents(button.querySelector('small')!);
        const [words, two] = [text.getBoundingClientRect(), button.querySelector('.two')!.getBoundingClientRect()];
        return { right: words.right - box.right, bottom: words.bottom - box.bottom, top: box.top - words.top, over: two.right - words.left };
      });
      for (const [side, far] of Object.entries(spill)) expect(far, `${width} ${side}`).toBeLessThanOrEqual(0);
      await camp.tap();
      for (const who of ['mara', 'rook', 'juno', 'hessel', 'edda']) {
        await page.locator(`.people [data-value=${who}]`).tap();
        const far = await page.evaluate(() => { const one = document.querySelector('.page')!; one.scrollTop = 9999; return { over: one.scrollWidth - one.clientWidth }; });
        expect(far.over, `${width} ${who}`).toBeLessThanOrEqual(0);
        // At the end of the list it is still there, and it is what a finger finds.
        await expect(page.locator('.house')).toBeInViewport({ ratio: 1 });
        expect(await page.locator('.house').evaluate((house) => { const { x, y, width: w, height: h } = house.getBoundingClientRect(); return h >= 44 && house.contains(document.elementFromPoint(x + w / 2, y + h / 2)); })).toBe(true);
      }
    }
  });
});

test('while two talk by the fire they are the only people in the room, and what can be bought stays where it is', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, late({ salvage: 20 }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await expect(page.locator('.scene svg g.nod')).toHaveCount(6);
  await page.getByRole('button', { name: /^By the fire/ }).tap();
  await expect(page.locator('.scene')).toHaveAttribute('data-place', /talking/);
  // The two, and the cat.
  await expect(page.locator('.scene svg g.nod')).toHaveCount(3);
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.locator('.scene svg g.nod')).toHaveCount(6);
  await page.getByRole('button', { name: /^Edda/ }).tap();
  const list = () => page.locator('.list .card b').allTextContents();
  const before = await list();
  await page.locator('.page').evaluate((one) => { one.scrollTop = 60; });
  await page.getByRole('button', { name: 'Get Powder keg' }).tap();
  // The Back room can be had now. It waits in its place until somebody comes in again, and so does the page.
  expect(await list()).toEqual(before);
  expect(await page.locator('.page').evaluate((one) => one.scrollTop)).toBe(60);
  await page.getByRole('button', { name: 'Back to the chart' }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await page.getByRole('button', { name: /^Edda/ }).tap();
  const after = await list();
  expect(after.indexOf('Back room')).toBeLessThan(before.indexOf('Back room'));
});

test('after a defeat the page still knows everybody who fell before the game was closed, and two people talk about it', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ stars: { landfall: 3, road: 2, infirmary: 3 } }));
  await go(page, 'The Boiler House');
  /** Everybody named here falls to a ring under their feet when the turn ends. */
  const fall = (who: readonly string[]) => page.evaluate((kinds) => {
    const play = window.app.play!;
    const crew = play.battle.units.filter(({ side }) => side === 'crew').map((one) => ({ ...one, hp: kinds.includes(one.kind) ? 1 : 8 }));
    play.battle = { ...play.battle, waves: {}, props: [], units: crew, marks: crew.filter(({ kind }) => kinds.includes(kind)).map(({ x, y }) => ({ x, y, foe: 'shuck' as const })), goal: { kind: 'survive', turns: 99 } };
    play.view.show(play.battle);
    return play.send({ do: 'end' });
  }, who);
  await fall(['mara']);
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  await fall(['rook', 'juno']);
  await expect(page.locator('p.lead')).toHaveText('Nobody is left standing.');
  await expect(page.locator('.fell li')).toHaveText(['Mara, turn 1: ring, 1 damage', 'Rook, turn 2: ring, 1 damage', 'Juno, turn 2: ring, 1 damage']);
  await page.getByRole('button', { name: 'Leave' }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await page.getByRole('button', { name: /^By the fire/ }).tap();
  await expect(page.locator('.say')).toContainText('What did you do when I was down?');
  expect(errors).toEqual([]);
});
