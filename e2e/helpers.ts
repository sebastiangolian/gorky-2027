import { expect, type Page } from '@playwright/test';
import type { App } from '../src/app';
import type { Campaign } from '../src/game/campaign';
import { LESSONS } from '../src/lessons';

declare global {
  interface Window {
    app: App;
  }
}

export const watch = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  return errors;
};

/** A saved game that is far enough to have everything open. */
export const veteran = (rest: Partial<Campaign> = {}): Campaign => ({
  difficulty: 'steady', salvage: 9, grim: [], watch: 0, met: [], home: [], learned: LESSONS.map(({ id }) => id),
  stars: { landfall: 3, road: 2, infirmary: 3, boilers: 1, toll: 2, raking: 1, engine: 3, cottage: 2, choir: 2, cisterns: 1, causeway: 2 },
  crew: { mara: { hp: 5, upgrades: ['mara-anchor'] }, rook: { hp: 8, upgrades: ['rook-worklamp'] }, juno: { hp: 6, upgrades: ['juno-patch'] }, hessel: { hp: 6, upgrades: ['hessel-foghorn'] } },
  ...rest,
});

export const open = async (page: Page, campaign?: Campaign): Promise<void> => {
  if (campaign) await page.addInitScript((saved) => { if (!localStorage.getItem('saltlight')) localStorage.setItem('saltlight', JSON.stringify({ campaign: saved, settings: {} })); }, campaign);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Saltlight' })).toBeVisible();
};

/** Past the film, if there is one, and past the conversation. */
export const skip = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Skip' }).tap();
  if ((await page.locator('.screens.talk').count()) > 0) await page.getByRole('button', { name: 'Skip' }).tap();
};

export const newGame = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  await skip(page);
  await settled(page);
};

/** From the title straight into a mission. Somebody who has begun it before hears no talk. */
export const go = async (page: Page, mission: string): Promise<void> => {
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: new RegExp(`^(\\d+\\.|On the way:) ${mission}`) }).tap();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await page.waitForFunction(() => document.querySelector('.screens .skip') || (window.app.play && !document.querySelector('.screens.open')));
  if ((await page.locator('.screens .skip').count()) > 0) await skip(page);
  await settled(page);
};

/** The board hears a finger: nothing moves, and what swallows the last taps of a film or a talk is gone. */
export const settled = (page: Page) => page.waitForFunction(() => window.app?.play && !window.app.play.busy && !window.app.play.deaf && !document.querySelector('.hush'), null, { timeout: 60_000 });

/** Ends the turn, also when nobody has done anything and the game asks. */
export const endTurn = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'End turn' }).tap();
  const idle = await page.evaluate(() => window.app.play!.battle.units.every((one) => one.side === 'foe' || (!one.moved && !one.acted)) && !window.app.play!.busy);
  if (idle) await page.getByRole('button', { name: 'End', exact: true }).tap();
};

/** Where a cell is in the window. On screens larger than a phone the game is enlarged. */
export const cellAt = (page: Page, x: number, y: number): Promise<{ x: number; y: number }> => page.evaluate(([cx, cy]) => {
  const canvas = document.querySelector<HTMLElement>('canvas')!;
  const { left, top, width } = canvas.getBoundingClientRect();
  const times = width / canvas.offsetWidth;
  const at = window.app.play!.screen({ x: cx!, y: cy! });
  return { x: left + at.x * times, y: top + at.y * times };
}, [x, y]);

/** A finger on the middle of a cell. */
export const tapCell = async (page: Page, x: number, y: number): Promise<void> => {
  const place = await cellAt(page, x, y);
  await page.touchscreen.tap(place.x, place.y);
};

export const unit = async (page: Page, kind: string) => {
  const found = await page.evaluate((wanted) => {
    const one = window.app.play!.battle.units.find((candidate) => candidate.kind === wanted);
    return one ? { x: one.x, y: one.y, hp: one.hp } : null;
  }, kind);
  expect(found, kind).not.toBeNull();
  return found!;
};

/** A cell beside the water for a creature, and the one behind it, from where Mara can push it in. */
export const waterside = (page: Page) => page.evaluate(() => {
  const { terrain, w, h } = window.app.play!.battle;
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? terrain[y * w + x] : undefined);
  return terrain.flatMap((_, i) => {
    const [x, y] = [i % w, Math.floor(i / w)];
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([dx, dy]) => (at(x, y) === 'floor' && at(x - dx!, y - dy!) === 'water' && at(x + dx!, y + dy!) === 'floor' ? [{ foe: { x, y }, mara: { x: x + dx!, y: y + dy! } }] : []));
  })[0]!;
});

/** The last blow is shown once more. One tap, and the page with the result is there. */
export const seen = (page: Page): Promise<void> => page.locator('.reel').tap();

/** Puts one creature with one health next to Mara, and nothing else will come. She strikes it, without waiting for what follows. */
export const lastBlow = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const shuck = play.battle.units.find(({ kind }) => kind === 'shuck')!;
    play.battle = { ...play.battle, waves: {}, marks: [], units: [...play.battle.units.filter(({ side }) => side === 'crew'), { ...shuck, x: mara.x, y: mara.y - 1, hp: 1, intents: [] }] };
    play.view.show(play.battle);
    play.refresh();
    void play.send({ do: 'attack', id: mara.id, attack: 'hook', at: { x: mara.x, y: mara.y - 1 } });
  });
};
