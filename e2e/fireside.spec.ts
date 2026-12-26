import { expect, test } from '@playwright/test';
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
  await lastBlow(page);
  await page.getByRole('button', { name: 'Go on' }).tap();
  const camp = page.getByRole('button', { name: /^Camp/ });
  await expect(camp).toContainText('Somebody by the fire');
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
  await expect(fire).toHaveCount(0);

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
