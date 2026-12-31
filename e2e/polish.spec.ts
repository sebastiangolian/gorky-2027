import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Battle } from '../src/game/state';
import { open, settled, tapCell, unit, veteran, watch } from './helpers';

test.use({ locale: 'pl-PL' });

/** Letters on some phones and on Linux are wider than on a Mac. */
const wide = (page: Page) => page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style');
  style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.02em; }';
  document.head.append(style);
}));

const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).first().tap();

/** Every page, in the order a player opens them. */
const PAGES: [string, (page: Page) => Promise<void>][] = [
  ['title', async () => undefined],
  ['settings', (page) => tap(page, 'Ustawienia')],
  ['help', (page) => tap(page, 'Jak grać')],
  ['move', async (page) => { await tap(page, 'Jasne'); await tap(page, /^Przenieś grę/); }],
  ['difficulty', async (page) => { await tap(page, 'Wstecz'); await tap(page, 'Wstecz'); await tap(page, 'Nowa gra'); }],
  ['watches', async (page) => { await tap(page, 'Wstecz'); await tap(page, /^Nocna warta/); }],
  ['chart', async (page) => { await tap(page, 'Wstecz'); await tap(page, /^Graj dalej/); }],
  ['camp', (page) => tap(page, /^Obóz/)],
  ['notes', async (page) => { await tap(page, /^(Wstecz|Wróć)/); await tap(page, 'Notatki'); }],
  ['talk', async (page) => { await tap(page, /^(Wstecz|Wróć)/); await tap(page, 'Ruszaj'); }],
  ['battle', async (page) => { await tap(page, 'Pomiń'); await settled(page); }],
];

test('a phone set to Polish gets the game in Polish, and a turn can be played in it', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
  await tap(page, 'Nowa gra');
  await tap(page, /^Zwykła/);
  await expect(page.locator('.film')).toContainText('światło');
  await tap(page, 'Pomiń');
  await expect(page.locator('.talk')).toContainText('Kapitan');
  await tap(page, 'Pomiń');
  await settled(page);
  await expect(page.locator('.goal')).toContainText('Oczyśćcie molo');
  const { x, y } = await unit(page, 'mara');
  await tapCell(page, x, y - 1);
  await settled(page);
  expect(await unit(page, 'mara')).toMatchObject({ x, y: y - 1 });
  await tap(page, 'Koniec tury');
  await settled(page);
  await expect(page.locator('.goal')).toContainText('Tura 2');
  expect(errors).toEqual([]);
});

test('the language can be changed, is remembered, and the game goes on where it was', async ({ page }) => {
  await open(page, veteran());
  await expect(page.getByRole('button', { name: /^Graj dalej/ })).toContainText('Wielka lampa');
  await tap(page, 'English');
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('The Great Lamp');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  // The choice of the player counts for more than the language of the phone.
  await page.reload();
  await tap(page, 'Settings');
  await tap(page, /^Language/);
  await expect(page.getByRole('button', { name: /^Graj dalej/ })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign.stars.landfall)).toBe(3);
});

test('the same thing that happens to many is said once', async ({ page }) => {
  await open(page, veteran());
  await tap(page, /^Graj dalej/);
  await page.getByRole('button', { name: /^5\./ }).tap();
  await tap(page, 'Jeszcze raz');
  await settled(page);
  await page.evaluate(() => {
    const play = window.app.play! as unknown as { battle: Battle; selected: number; view: { show: (battle: Battle) => void }; refresh: () => void; choose: (attack: string) => void };
    const { battle } = play;
    const mara = battle.units.find(({ kind }) => kind === 'mara')!;
    const shuck = battle.units.find(({ kind }) => kind === 'shuck')!;
    const around = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => ({ x, y }))).filter(({ x, y }) => x !== 0 || y !== 0);
    play.battle = { ...battle, units: [{ ...mara, x: 3, y: 6 }, ...around.map(({ x, y }, i) => ({ ...shuck, id: 900 + i, x: 3 + x, y: 6 + y, hp: i < 6 ? 1 : 3, intents: [] }))] };
    play.view.show(play.battle);
    play.selected = mara.id;
    play.refresh();
    play.choose('anchor');
  });
  await expect(page.locator('.hint')).toContainText('Kotwica: Szczypaki ×6 giną, dwa Szczypaki po −2 i odrzut');
});

test('what the salvage was paid for is said in Polish', async ({ page }) => {
  await open(page, veteran());
  await page.evaluate(() => {
    const { app } = window as unknown as { app: { screens: { won: (...all: unknown[]) => void } } };
    const mission = { id: 'landfall', name: 'Lądowanie', goalText: '', crew: ['mara'], map: ['$.$'] };
    app.screens.won((window.app as unknown as { campaign: unknown }).campaign, mission, { stars: 3, nobodyFell: true, extra: true, salvage: 10, parts: [['mission', 2], ['chests', 2], ['stars', 2], ['great creature', 2], ['Grim', 2]], joined: null, helps: [], chance: [], turns: null }, null, 1, [], { go: () => undefined });
  });
  await expect(page.locator('.earned')).toContainText('Wszystkie skrzynie otwarte');
  await expect(page.locator('.purse')).toContainText('+10 złomu');
  await expect(page.locator('.purse')).toContainText('misja +2 · skrzynie +2 · gwiazdki +2 · wielki stwór +2 · mroczna noc +2');
});

test('a game that did not arrive says so in Polish', async ({ page }) => {
  await page.route(/\.js$/, (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#boot')).toContainText('Gra nie dotarła.');
  await expect(page.getByRole('button', { name: 'Spróbuj jeszcze raz' })).toBeVisible();
});

test.describe('on a phone in another language', () => {
  test.use({ locale: 'de-DE' });
  test('the game speaks English, and Polish is one tap away', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
    await tap(page, 'Polski');
    await expect(page.getByRole('button', { name: 'Nowa gra' })).toBeVisible();
  });
});

for (const [width, height] of [[320, 568], [390, 664], [740, 360]] as const) {
  test(`Polish pages fit on ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await wide(page);
    await open(page, veteran());
    for (const [name, next] of PAGES) {
      await next(page);
      const room = await page.evaluate(() => {
        const one = document.querySelector('.page');
        const buttons = [...document.querySelectorAll<HTMLElement>('.page button, .hud button')].filter((button) => button.getClientRects().length > 0);
        return {
          wide: document.documentElement.scrollWidth, over: one ? one.scrollHeight - one.clientHeight : 0, sideways: one ? one.scrollWidth - one.clientWidth : 0,
          // Words that stick out of what they stand on.
          out: buttons.flatMap((button) => [...button.querySelectorAll('span, small')].filter((text) => { const a = text.getBoundingClientRect(); const b = button.getBoundingClientRect(); return a.width > 0 && (a.right > b.right + 1 || a.left < b.left - 1 || a.bottom > b.bottom + 1); }).map((text) => text.textContent)),
        };
      });
      expect(room.wide, name).toBeLessThanOrEqual(width);
      expect(room.sideways, name).toBeLessThanOrEqual(0);
      expect(room.out, name).toEqual([]);
      if (['title', 'chart', 'talk', 'battle'].includes(name)) expect(room.over, name).toBeLessThanOrEqual(1);
      if (width !== 390) continue;
      await page.waitForTimeout(250);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`), name).toEqual([]);
    }
  });
}

test('the Polish chart fits on a small phone with every mission', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await wide(page);
  const story = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience wake'.split(' ');
  await open(page, veteran({ difficulty: 'grim', salvage: 140, stars: Object.fromEntries(story.map((id) => [id, 3])) }));
  await tap(page, /^Graj dalej/);
  for (const chart of ['Dno morza', 'Do domu', 'Wyspa']) {
    for (const spot of await page.locator('.spot:not([aria-disabled])').all()) {
      await spot.dispatchEvent('click');
      const name = await page.locator('.about b').first().textContent();
      expect(await page.evaluate(() => { const one = document.querySelector('.page')!; return [one.scrollHeight - one.clientHeight, one.scrollWidth - one.clientWidth]; }), name!).toEqual([0, 0]);
      // Neither the mission nor the place ends in three dots.
      expect(await page.evaluate(() => [...document.querySelectorAll('.chart header h2, .about > div > b')].filter((one) => one.scrollWidth > one.clientWidth).map((one) => one.textContent)), name!).toEqual([]);
    }
    await tap(page, chart);
  }
});

test('the words about health in the camp have room to stand in lines on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await wide(page);
  await open(page, veteran({ salvage: 3 }));
  await tap(page, /^Graj dalej/);
  await tap(page, /^Obóz/);
  // The button to treat somebody stands below them, not beside them.
  const [words, button] = await Promise.all([page.locator('.health > div').boundingBox(), page.locator('.health > .yes').boundingBox()]);
  expect(words!.width).toBeGreaterThan(180);
  expect(button!.y).toBeGreaterThanOrEqual(words!.y + words!.height - 1);
});
