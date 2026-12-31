import { expect, test, type Page } from '@playwright/test';
import type { Campaign } from '../src/game/campaign';
import { go, open, seen, settled, skip, tapCell, veteran, watch } from './helpers';

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign as Campaign);
const flag = (page: Page) => page.locator('.pennon');

/** Every mission won. */
const everything = (): Campaign => veteran({ crew: { ...veteran().crew, edda: { hp: 6, upgrades: [] } }, stars: { ...veteran().stars, ...Object.fromEntries('lamp ebb wrecks channel legs tide nine castoff cargo lightship patience wake store office gallery rope boy constance shift'.split(' ').map((id) => [id, 3])) } });

/** One weak creature between Juno and Mara, and nobody else to come. */
const lastOne = (page: Page) => page.evaluate(() => {
  const play = window.app.play!;
  const [mara, rook, juno] = ['mara', 'rook', 'juno'].map((kind) => play.battle.units.find((one) => one.kind === kind)!);
  const shuck = play.battle.units.find(({ kind }) => kind === 'shuck')!;
  play.battle = { ...play.battle, waves: {}, marks: [], units: [{ ...mara!, x: 2, y: 5 }, { ...rook!, x: 1, y: 6 }, { ...juno!, x: 4, y: 5 }, { ...shuck, x: 3, y: 5, hp: 1, intents: [] }] };
  play.view.show(play.battle);
  play.refresh();
});

test('a dare is taken on the chart, won, and paid for', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ met: ['shuck', 'wheeze', 'drudge'], stars: { ...veteran().stars, infirmary: 3 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  // Where the game begins there is nothing to dare.
  await page.getByRole('button', { name: /^1\./ }).tap();
  await expect(page.locator('.about .dared')).toHaveCount(0);
  await page.getByRole('button', { name: /^3\./ }).tap();
  await page.getByRole('button', { name: 'Dare', exact: true }).tap();
  await page.getByRole('button', { name: /Juno deals the last blow/ }).tap();
  await expect(page.locator('.about')).toContainText('Juno deals the last blow');
  await expect(page.locator('.about .dared')).toHaveAttribute('aria-pressed', 'true');
  // A visit to the camp does not change anybody's mind.
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await page.getByRole('button', { name: 'Back to the chart' }).tap();
  await page.getByRole('button', { name: 'Again' }).tap();
  await settled(page);
  await expect(flag(page)).toHaveAccessibleName('Dare: Juno deals the last blow. Only a blow counts. A fire, the sea or another creature must not be faster.');
  // Whose blow it has to be is seen without reading, and nobody gives advice against it.
  await expect(flag(page).locator('img')).toHaveCount(1);
  await expect(page.locator('.hint')).not.toContainText('let the others hit them');
  await lastOne(page);

  // The flag warns before the wrong person strikes.
  await page.getByRole('button', { name: /^Mara, / }).tap();
  await tapCell(page, 3, 5);
  await expect(page.locator('.hint')).toContainText('That is the end of the dare.');
  await expect(flag(page)).toHaveClass(/risk/);
  // It is this order that is dangerous, not the end of the turn.
  await expect(flag(page)).toHaveAccessibleName(/That is the end of the dare\.$/);
  await page.getByRole('button', { name: /^Juno, / }).tap();
  await tapCell(page, 3, 5);
  await expect(page.locator('.hint')).not.toContainText('the dare');
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  // The yard was cleared long ago, but this blow is worth seeing twice.
  await seen(page);
  await expect(page.locator('.earned .good').last()).toHaveText('Juno deals the last blow');
  await expect(page.locator('.result .purse')).toContainText('+1 salvage');
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  expect(await saved(page)).toMatchObject({ salvage: 10, dares: ['infirmary-last'] });

  // The chart keeps a flag, and the notebook the count.
  await page.getByRole('button', { name: 'Go on' }).tap();
  // It is open at the mission that was played once more, not at the next one of the story.
  await expect(page.locator('.about div > b')).toHaveText('The Infirmary');
  const spot = page.getByRole('button', { name: /^3\./ });
  await expect(spot).toHaveAccessibleName(/dares won: 1/);
  await spot.tap();
  await page.getByRole('button', { name: 'Dare, 1 of 1 dares won here' }).tap();
  await expect(page.getByRole('button', { name: /Juno deals the last blow/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Back', exact: true }).tap();
  await page.getByRole('button', { name: 'Notes' }).tap();
  await expect(page.locator('.paper')).toContainText(/1 of \d+ won/);
  expect(errors).toEqual([]);
});

test('a dare that is lost comes back with the turn, and survives a reload', async ({ page }) => {
  await open(page, everything());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^22\./ }).tap();
  await page.getByRole('button', { name: 'Dare', exact: true }).tap();
  await page.getByRole('button', { name: /you lose 1 health at most/ }).tap();
  await page.getByRole('button', { name: 'Again' }).tap();
  await settled(page);
  // What may still be lost, not what has been.
  await expect(flag(page)).toContainText(/^1!?$/);
  await page.evaluate(() => {
    const play = window.app.play!;
    const rook = play.battle.units.find(({ kind }) => kind === 'rook')!;
    const shuck = play.battle.units.find(({ kind }) => kind === 'shuck')!;
    const pinch = (id: number, x: number, dir: 1 | 3) => ({ ...shuck, id, x, y: 7, intents: [{ attack: 'pinch' as const, aim: { dir } }] });
    play.battle = { ...play.battle, marks: [], units: [...[...play.battle.units.filter(({ side, kind }) => side === 'crew' && kind !== 'rook'), { ...rook, x: 3, y: 7, hp: 7 }].map((one) => ({ ...one, moved: true, acted: true })), pinch(901, 2, 1), pinch(902, 4, 3)] };
    (play as unknown as { turns: unknown[] }).turns = [play.battle];
    play.view.show(play.battle);
    play.refresh();
  });
  await expect(flag(page)).toHaveClass(/risk/);
  // Everybody is done and nobody would fall, so without the dare nothing would be asked.
  await page.getByRole('button', { name: 'End turn' }).tap();
  await expect(page.locator('.hint')).toContainText('That is the end of the dare. End the turn anyway?');
  await page.getByRole('button', { name: 'End', exact: true }).tap();
  await settled(page);
  await expect(flag(page)).toHaveClass(/lost/);
  await flag(page).tap();
  await expect(page.locator('.hint')).toContainText('That is over. The mission still counts.');
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  await expect(flag(page)).toHaveClass(/lost/);
  await page.getByRole('button', { name: /^Take back a turn/ }).tap();
  await page.getByRole('button', { name: 'Go back' }).tap();
  await settled(page);
  await expect(flag(page)).toContainText(/^1!?$/);
});

test('a walk that would win the battle and lose the dare asks first, and then one can try again', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^2\./ }).tap();
  await page.getByRole('button', { name: 'Dare', exact: true }).tap();
  await page.getByRole('button', { name: /The creatures fell 2 of their own/ }).tap();
  await page.getByRole('button', { name: 'Again' }).tap();
  await settled(page);
  const gate = await page.evaluate(() => {
    const play = window.app.play!;
    const { terrain, w, units } = play.battle;
    const [one, two] = terrain.flatMap((kind, i) => (kind === 'exit' ? [{ x: i % w, y: Math.floor(i / w) }] : []));
    const [first, second] = units.filter(({ side }) => side === 'crew');
    play.battle = { ...play.battle, marks: [], units: [{ ...first!, x: one!.x, y: one!.y + 1 }, { ...second!, ...two! }, { ...units.find(({ side }) => side === 'foe')!, x: 3, y: 8, intents: [] }] };
    play.view.show(play.battle);
    play.select(first!.id);
    return one!;
  });
  const now = () => page.evaluate(() => window.app.play!.battle.result);
  await tapCell(page, gate.x, gate.y);
  await expect(page.locator('.hint')).toContainText('That is the end of the dare. Walk there anyway?');
  await expect(flag(page)).toHaveClass(/risk/);
  // No is an answer too, and other walks need none.
  await page.getByRole('button', { name: 'Cancel' }).tap();
  expect(await now()).toBe('playing');
  await tapCell(page, gate.x, gate.y);
  // An unsteady finger that taps twice has not read the question yet.
  await page.evaluate(({ x, y }) => { const play = window.app.play!; const at = play.screen({ x, y }); play.cancel(); play.tap(at.x, at.y); play.tap(at.x, at.y); }, gate);
  expect(await now()).toBe('playing');
  await expect(page.locator('.hint')).toContainText('That is the end of the dare. Walk there anyway?');
  await page.waitForTimeout(500);
  await tapCell(page, gate.x, gate.y);
  await expect(page.locator('.earned')).toContainText('Not this time');
  await expect(page.getByRole('button', { name: 'Go on' })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).tap();
  await settled(page);
  expect(await page.evaluate(() => window.app.play!.battle)).toMatchObject({ turn: 1, dare: { id: 'road-own', state: 'open', count: 0 } });
});

test('the end of the story comes after the last mission also when its dare was lost, and that dare waits on the chart', async ({ page }) => {
  const { wake: _, ...stars } = { wake: 0, ...everything().stars, castoff: 2, cargo: 2, lightship: 2, patience: 2 };
  await open(page, { ...everything(), stars, learned: [...veteran().learned, 'begun-wake'] });
  await page.evaluate(() => (window.app as unknown as { chart: () => void }).chart());
  await expect(page.locator('.about')).toContainText('The Wake');
  await page.getByRole('button', { name: 'Dare', exact: true }).tap();
  await page.getByRole('button', { name: /Edda deals the last blow/ }).tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await settled(page);
  // Mara was faster.
  await page.evaluate(() => {
    const play = window.app.play!;
    const wake = play.battle.units.find(({ kind }) => kind === 'wake')!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    play.battle = { ...play.battle, marks: [], waves: {}, units: [...play.battle.units.filter(({ side, kind }) => side === 'crew' && kind !== 'mara'), { ...mara, x: wake.x + 2, y: wake.y }, { ...wake, hp: 1, intents: [] }] };
    play.view.show(play.battle);
    void play.send({ do: 'attack', id: mara.id, attack: 'hook', at: { x: wake.x + 1, y: wake.y } });
  });
  await seen(page);
  await expect(page.locator('.earned')).toContainText('Not this time');
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Go on' }).tap();
  await page.getByRole('button', { name: 'Skip' }).tap();
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.getByRole('heading', { name: 'The light is burning' })).toBeVisible();
  await expect(page.locator('.left')).toBeVisible();
});

test('a dare that is met jumps once, turns gold, and nothing takes it away', async ({ page }) => {
  await open(page, everything());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: 'Island' }).tap();
  await page.getByRole('button', { name: 'Sea bed' }).tap();
  await page.getByRole('button', { name: /^14\./ }).tap();
  await page.getByRole('button', { name: 'Dare', exact: true }).tap();
  await page.getByRole('button', { name: /Let the sea have 4 creatures/ }).tap();
  await page.getByRole('button', { name: 'Again' }).tap();
  await settled(page);
  await expect(flag(page)).toContainText('0/4');
  await page.evaluate(() => {
    const play = window.app.play!;
    const { terrain, w, units, dare } = play.battle;
    const mara = units.find(({ kind }) => kind === 'mara')!;
    const shuck = units.find(({ kind }) => kind === 'shuck')!;
    const land = [...terrain];
    land[5 * w + 1] = land[5 * w + 2] = 'floor';
    land[5 * w + 3] = 'water';
    play.battle = { ...play.battle, terrain: land, marks: [], dare: { ...dare!, count: 3 }, units: [{ ...mara, x: 1, y: 5 }, { ...units.find(({ kind }) => kind === 'rook')!, x: 1, y: 8 }, { ...shuck, x: 2, y: 5, intents: [] }, { ...shuck, id: 950, x: 5, y: 1, intents: [] }] };
    play.view.show(play.battle);
    play.refresh();
    void play.send({ do: 'attack', id: mara.id, attack: 'hook', at: { x: 2, y: 5 } });
  });
  await expect(flag(page)).toHaveClass(/met/);
  await expect(flag(page).locator('.news')).toHaveCount(1);
  await expect(flag(page)).toHaveAccessibleName(/That is done\. Now win the mission\.$/);
  // On the page after a reload it is gold, but nothing has just happened.
  await settled(page);
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  await expect(flag(page)).toHaveClass(/met/);
  await expect(flag(page).locator('.news')).toHaveCount(0);
});

test('whoever stays at home is not on the card, and the keyboard finds its way back from the list', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^5\./ }).tap();
  const goes = page.locator('.about .goes');
  await expect(goes).toHaveAccessibleName(/Goes: Mara, Rook, Juno/);
  const button = page.getByRole('button', { name: 'Dare', exact: true });
  await button.focus();
  await page.keyboard.press('Enter');
  await page.locator('.dares .round').focus();
  await page.keyboard.press('Enter');
  await expect(button).toBeFocused();
  await button.tap();
  await page.getByRole('button', { name: /Juno stays in the camp/ }).tap();
  await expect(goes).toHaveAccessibleName(/^Goes: Mara, Rook(\. |$)/);
  await expect(goes.locator('img')).toHaveCount(2);
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await page.getByRole('button', { name: 'Juno' }).tap();
  await expect(page.locator('.health')).toContainText('stays at home next');
  await page.getByRole('button', { name: 'Mara' }).tap();
  await expect(page.locator('.health')).toContainText('goes next');
});

test.describe('in Polish', () => {
  test.use({ locale: 'pl-PL', viewport: { width: 320, height: 568 } });
  const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).first().tap();
  /** Letters on some phones are wider than on a Mac. */
  const wide = (page: Page) => page.addStyleTag({ content: '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.02em; }' });

  test('the dares of every mission fit on a small phone', async ({ page }) => {
    await open(page, everything());
    await wide(page);
    await tap(page, /^Graj dalej/);
    let seen = 0;
    for (const chart of ['Wyspa', 'Dno morza', 'Do domu']) {
      if ((await page.locator('h2').textContent()) !== (chart === 'Wyspa' ? 'Varn Skerry' : chart)) await tap(page, chart);
      const found = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.spot')].flatMap((spot) => {
        const page = document.querySelector('.page')!;
        const over = (): number => Math.max(page.scrollHeight - page.clientHeight, page.scrollWidth - page.clientWidth);
        spot.click();
        const button = document.querySelector<HTMLElement>('.about .dared');
        if (!button) return [];
        button.click();
        const open = over();
        const all = document.querySelectorAll<HTMLElement>('.dares [data-go=dare]').length;
        document.querySelector<HTMLElement>('.dares [data-go=dare]')!.click();
        return [{ name: spot.getAttribute('aria-label'), all, over: Math.max(open, over()) }];
      }));
      for (const { name, all, over } of found) {
        expect(over, name!).toBeLessThanOrEqual(1);
        seen += all;
      }
    }
    expect(seen).toBeGreaterThan(30);
  });

  test('the flag makes the line at the top no longer than it can be without one', async ({ page }) => {
    /** How high the line is in a mission, on which chart, and with which dare. */
    const line = async (chart: string, spot: RegExp, dare?: RegExp): Promise<number> => {
      await page.evaluate(() => localStorage.removeItem('saltlight-battle'));
      await page.reload();
      await wide(page);
      await tap(page, /^Graj dalej/);
      while ((await page.locator('h2').textContent()) !== chart) await page.locator('.leaf').tap();
      await page.getByRole('button', { name: spot }).tap();
      if (dare) {
        await tap(page, 'Wyzwanie');
        await tap(page, dare);
      }
      await tap(page, 'Jeszcze raz');
      await settled(page);
      await expect(flag(page)).toBeVisible({ visible: dare !== undefined });
      return page.locator('.goal > div').first().evaluate((one: HTMLElement) => one.offsetHeight);
    };
    await open(page, everything());
    const most = await line('Do domu', /^20\./);
    expect(await line('Do domu', /^20\./, /Utopcie/)).toBeLessThanOrEqual(most);
    expect(await line('Do domu', /^21\./, /najpóźniej w turze/)).toBeLessThanOrEqual(most);
    expect(await line('Do domu', /^21\./, /Niech stwory zabiją/)).toBeLessThanOrEqual(most);
    expect(await line('Do domu', /^22\./, /Nie straćcie razem/)).toBeLessThanOrEqual(most);
    // Four faces.
    expect(await line('Do domu', /^23\./, /Każdy pokonuje/)).toBeLessThanOrEqual(most);
    expect(await line('Dno morza', /^17\./, /Utopcie/)).toBeLessThanOrEqual(most);
  });
});

test('whoever begins again a battle with a dare that is gone gets the one that is there now', async ({ page }) => {
  // Far enough that the chart opens on the Long Ebb.
  await open(page, veteran({ crew: { ...veteran().crew, edda: { hp: 6, upgrades: [] } }, stars: { ...veteran().stars, lamp: 3 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.locator('.about b').first()).toContainText('Long Ebb');
  await page.locator('.chart .yes').tap();
  await page.waitForFunction(() => document.querySelector('.screens .skip') || (window.app.play && !document.querySelector('.screens.open')));
  if ((await page.locator('.screens .skip').count()) > 0) await skip(page);
  await settled(page);
  // As a battle lies there that was begun before the dare was replaced.
  await page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('saltlight-battle')!);
    kept.battle.dare = { id: 'ebb-drown', kind: 'drown', n: 3, pays: 2, count: 0, state: 'open' };
    kept.turns = [kept.battle];
    localStorage.setItem('saltlight-battle', JSON.stringify(kept));
  });
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  const dare = () => page.evaluate(() => window.app.play!.battle.dare?.id);
  // It goes on as it began.
  expect(await dare()).toBe('ebb-drown');
  await page.evaluate(() => (window.app.play as any).options.onPause());
  await page.locator('.screens.open [data-go=again]').tap();
  // It asks once more.
  if ((await page.locator('.screens.open [data-go=again]').count()) > 0) await page.locator('.screens.open [data-go=again]').tap();
  await expect.poll(dare, { timeout: 60_000 }).toBe('ebb-lamps');
});

test('what is a dare here counts also when nobody was dared, and says so', async ({ page }) => {
  await open(page, veteran({ met: ['shuck', 'wheeze', 'drudge'], stars: { ...veteran().stars, infirmary: 3 } }));
  await go(page, 'The Infirmary');
  await expect(flag(page)).toBeHidden();
  await lastOne(page);
  await page.getByRole('button', { name: /^Juno, / }).tap();
  await tapCell(page, 3, 5);
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(page.locator('.earned .good').last()).toHaveText('Juno deals the last blowThat was a dare here. It counts.');
  expect((await saved(page)).dares).toEqual(['infirmary-last']);
});

test('when the story is over the chart shows where a dare is still to be had, and before that only what was won', async ({ page }) => {
  const pale = (name: RegExp) => page.getByRole('button', { name }).locator('em b .flag');
  await open(page, { ...everything(), dares: ['toll-last'] });
  await page.getByRole('button', { name: /^Continue/ }).tap();
  // From the way home to the island.
  await page.locator('[data-go=leaf]').tap();
  const toll = page.getByRole('button', { name: /^5\. The Drowned Chapel/ });
  await expect(toll).toHaveAccessibleName(/dares won: 1, dares still open: 1/);
  await expect(toll.locator('em .flag')).toHaveCount(2);
  await expect(pale(/^5\. The Drowned Chapel/)).toHaveCount(1);
  // Pale, and not gold like the one that was won.
  const [won, left] = await Promise.all([toll.locator('em > .flag'), toll.locator('em b .flag')].map((one) => one.evaluate((flag) => getComputedStyle(flag).color)));
  expect(left).not.toBe(won);
  // Nobody is dared in the first one.
  await expect(pale(/^1\./)).toHaveCount(0);
  // In another game the story still goes on.
  const early = await page.context().newPage();
  await open(early, veteran({ dares: ['toll-last'] }));
  await early.evaluate(() => { const kept = JSON.parse(localStorage.getItem('saltlight')!); kept.campaign.stars = { landfall: 3, road: 2, infirmary: 3, boilers: 1, toll: 2 }; localStorage.setItem('saltlight', JSON.stringify(kept)); });
  await early.goto('/');
  await early.getByRole('button', { name: /^Continue/ }).tap();
  await expect(early.getByRole('button', { name: /^5\. The Drowned Chapel/ }).locator('em .flag')).toHaveCount(1);
});
