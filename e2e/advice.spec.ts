import { expect, test, type Page } from '@playwright/test';
import { go, open, settled, veteran, watch } from './helpers';

const { crew: { mara, rook, juno } } = veteran();
/** Three missions won, and the Boiler House is next. */
const before = (rest: Parameters<typeof veteran>[0] = {}) => veteran({ stars: { landfall: 3, road: 2, infirmary: 3 }, crew: { mara: mara!, rook: rook!, juno: juno! }, met: ['shuck', 'wheeze', 'drudge', 'wickeater'], ...rest });
const ADVICE = 'First the Wick-eaters, then the other creatures';
const slow = { timeout: 60_000 };

const again = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Start this mission again' }).tap();
  await settled(page);
};

test('whoever begins a mission again is told what works there, once, and can close it', async ({ page }) => {
  const errors = watch(page);
  await open(page, before());
  await go(page, 'The Boiler House');
  await expect(page.locator('.hint')).toContainText('All four lamps have to burn', slow);
  await again(page);
  await expect(page.locator('.hint')).toContainText(`Juno: ${ADVICE}`, slow);
  await expect(page.locator('.hint img')).toBeVisible();
  // Nobody else talks at the same time.
  await expect(page.locator('.bark')).toHaveCount(0);
  // It is still there when the page has been closed.
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  await expect(page.locator('.hint')).toContainText(ADVICE, slow);
  const cross = page.locator('.hint').getByRole('button', { name: 'Close' });
  expect((await cross.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await cross.tap();
  await expect(page.locator('.hint')).toContainText('Mara.', slow);
  // Closed is closed.
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  await expect(page.locator('.hint')).not.toContainText(ADVICE);
  expect(errors).toEqual([]);
});

test('after a defeat the same is said instead of what hurt the last time, and on Grim nothing is', async ({ page }) => {
  await open(page, before());
  await go(page, 'The Boiler House');
  const lose = (): Promise<void> => page.evaluate(() => {
    const play = window.app.play!;
    const foe = play.battle.units.find(({ side }) => side === 'foe')!;
    play.battle = { ...play.battle, marks: [], units: [{ ...play.battle.units.find(({ kind }) => kind === 'mara')!, hp: 1, x: 3, y: 6 }, { ...foe, kind: 'shuck', attacks: ['pinch'], x: 2, y: 6, intents: [{ attack: 'pinch', aim: { dir: 1 } }] }] };
    void play.send({ do: 'end' });
  });
  await lose();
  await page.getByRole('button', { name: 'Try again' }).tap(slow);
  await settled(page);
  await expect(page.locator('.hint')).toContainText(ADVICE, slow);
  await expect(page.locator('.bark')).toHaveCount(0);
  // The first order is the end of it.
  await page.evaluate(() => { const play = window.app.play!; void play.send({ do: 'move', id: play.battle.units.find(({ kind }) => kind === 'mara')!.id, to: { x: 1, y: 7 } }); });
  await settled(page);
  await expect(page.locator('.hint')).not.toContainText(ADVICE);

  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('saltlight')!);
    saved.campaign.difficulty = 'grim';
    localStorage.clear();
    localStorage.setItem('saltlight', JSON.stringify(saved));
  });
  await page.reload();
  await go(page, 'The Boiler House');
  await again(page);
  await expect(page.locator('.hint')).toContainText(/\S/, slow);
  await expect(page.locator('.hint')).not.toContainText(ADVICE);
});

test('a lamp that goes out is told in a line of its own, and the number in the head line moves', async ({ page }) => {
  await open(page, before());
  await go(page, 'The Boiler House');
  await page.evaluate(() => {
    const play = window.app.play!;
    const eater = play.battle.units.find(({ kind }) => kind === 'wickeater')!;
    const lamps = play.battle.props.filter(({ kind }) => kind === 'lamp');
    const [one, two] = lamps.filter(({ y }) => y === 5);
    play.battle = {
      ...play.battle, marks: [], waves: { 9: ['shuck'] }, props: play.battle.props.map((prop) => (prop === one || prop === two ? { ...prop, lit: true } : prop)),
      units: [...play.battle.units.filter(({ side }) => side === 'crew'), { ...eater, x: one!.x, y: 4, intents: [{ attack: 'snuff', aim: { dir: 2 } }] }],
    };
    play.view.show(play.battle);
    play.refresh();
  });
  await expect(page.locator('.goal')).toContainText('2 of 4 lit', slow);
  // Every line that was there, and what the head line looked like: on a fast machine it is over before one can look.
  await page.evaluate(() => {
    const seen = ((window as unknown as { seen: string[] }).seen = [] as string[]);
    new MutationObserver(() => {
      const [line, count] = [document.querySelector('.lampline')?.textContent, document.querySelector('.goal .down')?.textContent];
      for (const text of [line, count && `down: ${count}`]) if (text && !seen.includes(text)) seen.push(text);
    }).observe(document.querySelector('.hud')!, { childList: true, subtree: true, characterData: true, attributes: true });
    void window.app.play!.send({ do: 'end' });
  });
  await expect(page.locator('.lampline')).toHaveText('Wick-eater puts out a lamp.', slow);
  await settled(page);
  // The next turn has begun, its hint is there, and the line still is as well.
  const both = await page.evaluate(() => [document.querySelector('.lampline')?.textContent, document.querySelector('.hint')?.textContent?.trim() !== '']);
  expect(both).toEqual(['Wick-eater puts out a lamp.', true]);
  await expect(page.locator('.goal')).toContainText('1 of 4 lit');
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(expect.arrayContaining(['Wick-eater puts out a lamp.', 'down: 1 of 4 lit']));
  // The lamps are what one has come for, so it stays however long somebody looks at the board, and goes with the first tap.
  await page.waitForTimeout(6000);
  await expect(page.locator('.lampline')).toHaveText('Wick-eater puts out a lamp.');
  await page.locator('.crew').getByRole('button', { name: /^Rook/ }).tap();
  await expect(page.locator('.lampline')).toHaveCount(0);
});

test('a tip that has been read gives way to whoever is picked', async ({ page }) => {
  await open(page, before());
  await go(page, 'The Boiler House');
  await expect(page.locator('.hint')).toContainText('All four lamps have to burn', slow);
  // As if a while had gone by.
  await page.evaluate(() => { (window.app.play as unknown as { reading: { since: number } }).reading.since -= 20_000; });
  await page.locator('.crew').getByRole('button', { name: /^Rook/ }).tap();
  await expect(page.locator('.hint')).toContainText('Rook.', slow);
  await expect(page.locator('.hint')).not.toContainText('All four lamps');
  await page.evaluate(() => { const play = window.app.play!; void play.send({ do: 'move', id: play.battle.units.find(({ kind }) => kind === 'rook')!.id, to: { x: 2, y: 7 } }); });
  await settled(page);
  await expect(page.locator('.hint')).not.toContainText('All four lamps');
});
