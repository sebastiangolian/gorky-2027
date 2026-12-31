import { expect, test, type Page } from '@playwright/test';
import type { Command } from '../src/game/state';
import { go, open, settled, unit, veteran, watch } from './helpers';

const slow = { timeout: 60_000 };
const { crew: { mara, rook } } = veteran();
/** The first two missions are won, and the third is next. */
const third = (rest: Parameters<typeof veteran>[0] = {}) => veteran({ stars: { landfall: 3, road: 2 }, crew: { mara: mara!, rook: rook! }, met: ['shuck', 'wheeze', 'drudge'], ...rest });
const bulb = (page: Page) => page.getByRole('button', { name: 'Show me one good move' });
const yes = (page: Page) => page.locator('.hint .yes');
/** What waits for a yes. */
const pending = (page: Page) => page.evaluate(() => (window.app.play as unknown as { pending: Command | null }).pending);
/** The first moments after it has come up do not count: that is where the light bulb was. */
const agree = async (page: Page): Promise<void> => {
  await expect(yes(page)).toBeVisible(slow);
  await page.waitForFunction(() => { const play = window.app.play as unknown as { hasty: boolean }; return !play.hasty; }, null, slow);
  await yes(page).tap();
};

/** Mara two steps from a creature that has one health left, and nothing else. */
const alone = (page: Page): Promise<void> => page.evaluate(() => {
  const play = window.app.play!;
  const [mara, rook] = ['mara', 'rook'].map((kind) => play.battle.units.find((one) => one.kind === kind)!);
  const shuck = play.battle.units.find(({ side }) => side === 'foe')!;
  play.battle = { ...play.battle, marks: [], waves: { 9: ['shuck'] }, units: [{ ...mara!, x: 3, y: 7, attacks: ['hook'] }, { ...rook!, x: 5, y: 7, moved: true, acted: true }, { ...shuck, kind: 'shuck', x: 3, y: 4, hp: 1, intents: [] }] };
  play.view.show(play.battle);
  play.select(mara!.id);
});

test('the light bulb shows one good move, a step at a time, and nothing is done without a yes', async ({ page }) => {
  const errors = watch(page);
  await open(page, third());
  await go(page, 'The Infirmary');
  await alone(page);
  const box = (await bulb(page).boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await bulb(page).tap();
  // First the walk, with the reason, said by whoever would go.
  await expect(page.locator('.hint')).toContainText(/Mara: I stand here, then Boat hook: Shuck falls/, slow);
  await expect(page.locator('.hint img')).toBeVisible();
  await expect(bulb(page)).toHaveCount(0);
  const walk = await pending(page);
  expect(walk).toMatchObject({ do: 'move' });
  expect(await unit(page, 'mara')).toMatchObject({ x: 3, y: 7 });
  // A no puts it away, and the same can be seen again as long as nothing has been done.
  await page.locator('.hint .no').tap();
  expect(await pending(page)).toBeNull();
  await bulb(page).tap();
  await agree(page);
  await settled(page);
  expect(await unit(page, 'mara')).toMatchObject({ ...(walk as Extract<Command, { do: 'move' }>).to });
  // Then the blow, with the usual preview.
  await expect(page.locator('.hint')).toContainText(/Boat hook: Shuck falls/, slow);
  await expect(page.locator('.attacks .chosen')).toHaveCount(1);
  await agree(page);
  await expect.poll(() => page.evaluate(() => window.app.play!.battle.units.filter(({ side }) => side === 'foe').length), slow).toBe(0);
  expect(errors).toEqual([]);
});

test('it is there once a turn, and two quick taps are no yes', async ({ page }) => {
  await open(page, third());
  await go(page, 'The Infirmary');
  await page.keyboard.press('h');
  await expect(yes(page)).toBeVisible(slow);
  const before = await page.evaluate(() => {
    const play = window.app.play!;
    const { battle } = play;
    // As if it had only just come up.
    (play as unknown as { posed: { at: number } }).posed.at = performance.now();
    document.querySelector<HTMLElement>('.hint .yes')!.click();
    return play.battle === battle && !play.busy;
  });
  expect(before).toBe(true);
  for (let i = 0; i < 2 && (await yes(page).count()) > 0; i++) {
    await agree(page);
    await settled(page);
  }
  await expect(page.locator('.hint')).toContainText(/\S/, slow);
  await expect(bulb(page)).toHaveCount(0);
  await page.evaluate(() => void window.app.play!.send({ do: 'end' }));
  await settled(page);
  await expect(bulb(page)).toBeVisible(slow);
});

const again = async (page: Page): Promise<void> => {
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  await expect(page.locator('.crew button').first()).toBeVisible();
};

test('opening the page again brings no new one: what was shown can be seen again, and a step or a turn taken back does what it did', async ({ page }) => {
  await open(page, third());
  await go(page, 'The Infirmary');
  await alone(page);
  await bulb(page).tap();
  await expect(yes(page)).toBeVisible(slow);
  const walk = await pending(page);
  await again(page);
  await bulb(page).tap();
  await expect(yes(page)).toBeVisible(slow);
  expect(await pending(page)).toEqual(walk);
  await agree(page);
  await settled(page);
  if ((await pending(page)) !== null) await page.locator('.hint .no').tap();
  await expect(bulb(page)).toHaveCount(0);
  await again(page);
  await expect(bulb(page)).toHaveCount(0);
  await page.evaluate(() => window.app.play!.undo());
  await bulb(page).tap();
  await expect(yes(page)).toBeVisible(slow);
  expect(await pending(page)).toEqual(walk);
});

test('a turn taken back may be asked about again, also after a step that was taken back', async ({ page }) => {
  await open(page, third());
  await go(page, 'The Infirmary');
  const step = () => page.evaluate(() => { const play = window.app.play!; const one = play.battle.units.find(({ kind }) => kind === 'mara')!; void play.send({ do: 'move', id: one.id, to: { x: one.x, y: one.y - 1 } }); });
  await step();
  await settled(page);
  await bulb(page).tap();
  await expect(yes(page)).toBeVisible(slow);
  await page.locator('.hint .no').tap();
  await page.evaluate(() => window.app.play!.undo());
  // Once a turn, also on the board before.
  await expect(bulb(page)).toHaveCount(0);
  await again(page);
  await expect(bulb(page)).toHaveCount(0);
  await step();
  await settled(page);
  await page.evaluate(() => window.app.play!.rewind());
  await settled(page);
  await expect(bulb(page)).toBeVisible(slow);
});

test('whoever does something else has made up their mind', async ({ page }) => {
  await open(page, third());
  await go(page, 'The Infirmary');
  // Both in one go: a fast computer is done before a second tap.
  const thinks = await page.evaluate(() => {
    const play = window.app.play as unknown as { thought: unknown; pending: unknown; ask: () => void; select: (id: number) => void; battle: { units: { id: number; kind: string }[] } };
    play.ask();
    const before = play.thought !== null;
    play.select(play.battle.units.find(({ kind }) => kind === 'rook')!.id);
    return [before, play.thought !== null, play.pending];
  });
  expect(thinks).toEqual([true, false, null]);
  await page.evaluate(() => new Promise((done) => setTimeout(done, 400)));
  expect(await pending(page)).toBeNull();
  await expect(bulb(page)).toBeVisible();
});

test('it is explained in the third mission at the latest', async ({ page }) => {
  await open(page, third({ learned: ['walk', 'red', 'gaff', 'lampout'] }));
  await go(page, 'The Infirmary');
  // What the mission is about comes first, and after the first order the button.
  await expect(page.locator('.hint')).toContainText('Juno throws flares', slow);
  await page.evaluate(() => { const play = window.app.play!; void play.send({ do: 'move', id: play.battle.units.find(({ kind }) => kind === 'juno')!.id, to: { x: 1, y: 1 } }); });
  await settled(page);
  await expect(page.locator('.hint')).toContainText('Tap the light bulb', slow);
});

test('it is explained once to whoever begins again', async ({ page }) => {
  const learned = ['walk', 'red', 'gaff', 'lampout'];
  await open(page, third({ stars: { landfall: 3 }, learned }));
  await go(page, 'The Salt Road');
  const hint = page.locator('.hint');
  await expect(bulb(page)).toBeVisible(slow);
  await expect(hint).not.toContainText('light bulb');
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Start this mission again' }).tap();
  await settled(page);
  // First what works here. When that has been closed and somebody has gone a step, the button.
  await expect(hint).toContainText('Only strike those ahead', slow);
  await page.evaluate(() => { const play = window.app.play!; const one = play.battle.units.find(({ kind }) => kind === 'mara')!; void play.send({ do: 'move', id: one.id, to: { x: one.x, y: one.y - 1 } }); });
  await settled(page);
  await expect(hint).toContainText('Tap the light bulb', slow);
  await expect(page.locator('.idea.new')).toBeVisible();
  await bulb(page).tap();
  await expect(yes(page)).toBeVisible(slow);
  await page.locator('.hint .no').tap();
  await expect(hint).not.toContainText('light bulb');
  await page.evaluate(() => void window.app.play!.send({ do: 'end' }));
  await settled(page);
  await expect(hint).not.toContainText('light bulb');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign.learned)).toContain('idea');
});

test('it is not there on Grim, in a watch and in a riddle', async ({ page }) => {
  await open(page, veteran({ difficulty: 'grim' }));
  await go(page, 'The Boiler House');
  await expect(page.locator('.hint')).toContainText(/\S/, slow);
  await expect(bulb(page)).toHaveCount(0);
  await page.keyboard.press('h');
  expect(await page.evaluate(() => (window.app.play as unknown as { thought: unknown }).thought)).toBeNull();
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('saltlight')!);
    saved.campaign.difficulty = 'steady';
    localStorage.clear();
    localStorage.setItem('saltlight', JSON.stringify(saved));
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Saltlight' })).toBeVisible();
  await page.evaluate(() => window.app.watch(5));
  await settled(page);
  await expect(page.locator('.crew button').first()).toBeVisible();
  await expect(bulb(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Saltlight' })).toBeVisible();
  await page.evaluate(() => window.app.riddleToday());
  await settled(page);
  await expect(page.locator('.crew button').first()).toBeVisible();
  await expect(bulb(page)).toHaveCount(0);
  // The same page on Steady has it.
  await page.reload();
  await go(page, 'The Boiler House');
  await expect(bulb(page)).toBeVisible(slow);
});

test('once it has been used it stays, faint, and a tap says when the next one comes', async ({ page }) => {
  await open(page, third());
  await go(page, 'The Infirmary');
  await alone(page);
  await bulb(page).tap();
  await expect(page.locator('.hint b')).toContainText('1/2', slow);
  await agree(page);
  await settled(page);
  // The second yes says that it is the second.
  await expect(page.locator('.hint b')).toContainText('2/2', slow);
  await page.locator('.hint .no').tap();
  const used = page.getByRole('button', { name: 'Hint: used this turn' });
  await expect(used).toHaveAttribute('aria-disabled', 'true');
  // Unavailable to Playwright as well, so it has to be told to tap all the same.
  await used.tap({ force: true });
  await expect(page.locator('.hint')).toContainText('The hint for this turn is used.', slow);
  expect(await pending(page)).toBeNull();
});

test('the light bulb is at the other end from the yes, so that a slow double tap agrees to nothing', async ({ page }) => {
  for (const [width, height] of [[320, 568], [412, 865], [740, 360], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await open(page, third());
    await go(page, 'The Infirmary');
    await alone(page);
    const was = (await bulb(page).boundingBox())!;
    expect(Math.min(was.width, was.height), `${width}x${height}`).toBeGreaterThanOrEqual(44);
    await bulb(page).tap();
    await expect(yes(page)).toBeVisible(slow);
    const agreeing = (await yes(page).boundingBox())!;
    // In the order of every other preview: the no, then the yes. Beside a lying board the yes may take a line of its own.
    expect(await page.locator('.hint button').evaluateAll((all) => all.map(({ className }) => className.trim()))).toEqual(['no', 'yes']);
    const there = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('.yes, .no')?.className ?? '', [was.x + was.width / 2, was.y + was.height / 2]);
    expect(there, `${width}x${height}`).toBe('');
    expect(was.x + was.width, `${width}x${height}`).toBeLessThan(agreeing.x);
    await page.evaluate(() => localStorage.clear());
  }
});

test.describe('in Polish on a phone of 412', () => {
  test.use({ locale: 'pl-PL', viewport: { width: 412, height: 865 } });

  test('a lamp says whom it shields, in three lines at most, and again at the second step', async ({ page }) => {
    await page.addInitScript((saved) => { if (!localStorage.getItem('saltlight')) localStorage.setItem('saltlight', JSON.stringify({ campaign: saved, settings: {} })); }, veteran());
    await page.goto('/');
    await page.getByRole('button', { name: /^Graj dalej/ }).tap();
    await page.getByRole('button', { name: /^(\d+\.|Po drodze:) Kotłownia/ }).tap();
    await page.getByRole('button', { name: /^(Ruszaj|Jeszcze raz)$/ }).tap();
    await page.waitForFunction(() => document.querySelector('.screens .skip') || (window.app.play && !document.querySelector('.screens.open')), null, slow);
    if ((await page.locator('.screens .skip').count()) > 0) await page.locator('.screens .skip').tap();
    await settled(page);
    // A gaff has picked Mara, and Rook can put a lamp in between.
    await page.evaluate(() => {
      const play = window.app.play!;
      const [mara, rook] = ['mara', 'rook'].map((kind) => play.battle.units.find((one) => one.kind === kind)!) as [typeof play.battle.units[number], typeof play.battle.units[number]];
      const foe = play.battle.units.find(({ side }) => side === 'foe')!;
      const does = [{ do: 'move', id: rook.id, to: { x: 3, y: 6 } }, { do: 'attack', id: rook.id, attack: 'worklamp', at: { x: 3, y: 7 } }] as const;
      play.battle = { ...play.battle, marks: [], shown: { turn: play.battle.turn, idea: { id: rook.id, does } }, units: [{ ...mara, x: 5, y: 7 }, { ...rook, x: 2, y: 6, attacks: ['rivet', 'arc', 'worklamp'], charges: { arc: 3, worklamp: 2 } }, { ...foe, kind: 'gaff', x: 1, y: 7, hp: 3, intents: [{ attack: 'quill', aim: { who: mara.id } }] }] };
      play.view.show(play.battle);
      play.select(rook.id);
    });
    await page.locator('.idea').tap();
    const hint = page.locator('.hint p');
    await expect(hint).toHaveText(/^1\/2 · Rook:\s+Podejdę i\s+postawię lampę\. Zasłoni Marę\.$/, slow);
    const lines = await hint.evaluate((p) => { const range = document.createRange(); range.selectNodeContents(p); return new Set([...range.getClientRects()].map(({ bottom }) => Math.round(bottom / 4))).size; });
    expect(lines).toBeLessThanOrEqual(3);
    await agree(page);
    await settled(page);
    await expect(hint).toContainText('Zasłoni Marę.', slow);
  });
});
