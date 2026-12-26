import { expect, test, type Page } from '@playwright/test';
import type { Campaign } from '../src/game/campaign';
import { endTurn, open, settled, tapCell, veteran, watch } from './helpers';

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign as Campaign);
const flag = (page: Page) => page.locator('.pennon');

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
  await open(page, veteran({ stars: { ...veteran().stars, infirmary: 3 } }));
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
  await expect(flag(page)).toHaveAccessibleName('Dare: Juno deals the last blow. So far so good.');
  await lastOne(page);

  // The flag warns before the wrong person strikes.
  await page.getByRole('button', { name: /^Mara, / }).tap();
  await tapCell(page, 3, 5);
  await expect(page.locator('.hint')).toContainText('That is the end of the dare.');
  await expect(flag(page)).toHaveClass(/risk/);
  await page.getByRole('button', { name: /^Juno, / }).tap();
  await tapCell(page, 3, 5);
  await expect(page.locator('.hint')).not.toContainText('the dare');
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(page.locator('.earned .good').last()).toHaveText('Juno deals the last blow');
  await expect(page.locator('.result .purse')).toContainText('+1 salvage');
  expect(await saved(page)).toMatchObject({ salvage: 10, dares: ['infirmary-last'] });

  // The chart keeps a flag, and the notebook the count.
  await page.getByRole('button', { name: 'Go on' }).tap();
  const spot = page.getByRole('button', { name: /^3\./ });
  await expect(spot).toHaveAccessibleName(/dares won: 1/);
  await spot.tap();
  await page.getByRole('button', { name: 'Dare', exact: true }).tap();
  await expect(page.getByRole('button', { name: /Juno deals the last blow/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Back', exact: true }).tap();
  await page.getByRole('button', { name: 'Notes' }).tap();
  await expect(page.locator('.paper')).toContainText(/1 of \d+ won/);
  expect(errors).toEqual([]);
});

test('a dare that is lost comes back with the turn, and survives a reload', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^10\./ }).tap();
  await page.getByRole('button', { name: 'Dare', exact: true }).tap();
  await page.getByRole('button', { name: /you lose 3 health at most/ }).tap();
  await page.getByRole('button', { name: 'Again' }).tap();
  await settled(page);
  await expect(flag(page)).toContainText('0/3');
  await page.evaluate(() => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const shuck = play.battle.units.find(({ kind }) => kind === 'shuck')!;
    const pinch = (id: number, x: number, dir: 1 | 3) => ({ ...shuck, id, x, y: 7, intents: [{ attack: 'pinch' as const, aim: { dir } }] });
    play.battle = { ...play.battle, marks: [], units: [...play.battle.units.filter(({ side, kind }) => side === 'crew' && kind !== 'mara'), { ...mara, x: 3, y: 7, hp: 7 }, pinch(901, 2, 1), pinch(902, 4, 3)] };
    (play as unknown as { turns: unknown[] }).turns = [play.battle];
    play.view.show(play.battle);
    play.refresh();
  });
  await expect(flag(page)).toHaveClass(/risk/);
  await endTurn(page);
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
  await expect(flag(page)).toContainText('0/3');
});

test.describe('in Polish', () => {
  test.use({ locale: 'pl-PL', viewport: { width: 320, height: 568 } });
  const everything = (): Campaign => veteran({ crew: { ...veteran().crew, edda: { hp: 6, upgrades: [] } }, stars: { ...veteran().stars, ...Object.fromEntries('lamp ebb wrecks channel legs tide nine castoff cargo lightship patience wake store office gallery rope boy constance shift'.split(' ').map((id) => [id, 3])) } });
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
    expect(await line('Do domu', /^20\./, /Oddajcie morzu/)).toBeLessThanOrEqual(most);
    expect(await line('Do domu', /^21\./, /najpóźniej w turze/)).toBeLessThanOrEqual(most);
    expect(await line('Dno morza', /^16\./, /Oddajcie morzu/)).toBeLessThanOrEqual(most);
  });
});
