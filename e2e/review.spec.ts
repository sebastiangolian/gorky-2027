import { expect, test, type Page } from '@playwright/test';
import type { Battle, Unit } from '../src/game/state';
import { go, open, tapCell, veteran, watch } from './helpers';

/** The battle from the inside, for boards that take long to reach by playing. */
interface Inside {
  battle: Battle; turns: Battle[]; rewinds: number; selected: number; tip: string | null; lesson: string | null;
  view: { show: (battle: Battle) => void };
  refresh: () => void; teach: () => void; choose: (attack: string) => void; rewind: () => void; restore: (battle: Battle) => void;
}
const hint = (page: Page) => page.locator('.hint');

test('a browser that blocks its storage still plays, and the language can be changed there', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await page.getByRole('button', { name: 'Polski' }).tap();
  await expect(page.getByRole('button', { name: 'Nowa gra' })).toBeVisible();
  await page.getByRole('button', { name: 'English' }).tap();
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('on the smallest lying phone nothing lies on the headings', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }';
    document.head.append(style);
  }));
  await open(page, veteran());
  const apart = (one: string, two: string) => page.evaluate(([a, b]) => {
    const words = (name: string): DOMRect => { const range = document.createRange(); range.selectNodeContents(document.querySelector(name)!); return range.getBoundingClientRect(); };
    const [first, second] = [words(a!), words(b!)];
    return first.right <= second.left || second.right <= first.left || first.bottom <= second.top + 1 || second.bottom <= first.top + 1;
  }, [one, two]);
  expect(await apart('.page h1', '.tongue')).toBe(true);
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  expect(await apart('.page h2', '.page .lead')).toBe(true);
});

test('what is said at the end of a turn is said about the right person', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Salt Road');
  const says = await page.evaluate(() => {
    const play = window.app.play! as unknown as Inside;
    const { battle } = play;
    const crew = battle.units.filter(({ side }) => side === 'crew');
    const mara = crew.find(({ kind }) => kind === 'mara')!;
    const shuck = battle.units.find(({ kind }) => kind === 'shuck')!;
    const foe = (id: number, dx: number): Unit => ({ ...shuck, id, x: mara.x + dx, y: mara.y - 1, intents: [] });
    // Walled in, and done with the blow.
    const around: Unit[] = [];
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const cell = { x: mara.x + dx, y: mara.y + dy };
      if (!crew.some(({ x, y }) => x === cell.x && y === cell.y) && cell.x >= 0 && cell.x < battle.w && cell.y >= 0 && cell.y < battle.h) around.push({ ...foe(900 + around.length, 0), ...cell });
    }
    play.tip = null;
    play.battle = { ...battle, units: [...crew.map((one) => ({ ...one, acted: true, moved: one !== mara })), ...around] };
    play.selected = mara.id;
    play.lesson = null;
    play.refresh();
    return document.querySelector('.hint')!.textContent!.trim();
  });
  expect(says).toBe('Everybody is done. End the turn.');
});

test('an explanation goes when the turn it was about is taken back', async ({ page }) => {
  await open(page, veteran({ learned: 'walk red crate dark ring back lampout lamp barrel tide brine gaff'.split(' ') }));
  await go(page, 'The Salt Road');
  const [there, after, learned] = await page.evaluate(() => {
    const play = window.app.play! as unknown as Inside;
    const { battle } = play;
    const water = battle.terrain.indexOf('water');
    const shore = [water - 1, water + 1, water - battle.w, water + battle.w].find((i) => battle.terrain[i] === 'floor')!;
    const shuck = battle.units.find(({ kind }) => kind === 'shuck')!;
    const crew = battle.units.filter(({ side }) => side === 'crew');
    play.tip = null;
    play.battle = { ...battle, units: [...crew, { ...shuck, x: shore % battle.w, y: Math.floor(shore / battle.w), intents: [] }] };
    play.teach();
    play.refresh();
    const text = () => document.querySelector('.hint')!.textContent!;
    const shown = text();
    play.restore({ ...battle, units: crew });
    return [shown, text(), (JSON.parse(localStorage.getItem('saltlight')!) as { campaign: { learned: string[] } }).campaign.learned];
  });
  expect(there).toContain('stands next to the water');
  expect(after).not.toContain('stands next to the water');
  // It comes back when there is such a creature again.
  expect(learned).not.toContain('sea');
});

test('everybody who is only pushed is counted', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Drowned Chapel');
  await page.evaluate(() => {
    const play = window.app.play! as unknown as Inside;
    const { battle } = play;
    const juno = battle.units.find(({ kind }) => kind === 'juno')!;
    const shuck = battle.units.find(({ kind }) => kind === 'shuck')!;
    const horn: Unit = { ...juno, x: 3, y: 6, attacks: ['foghorn'], charges: { foghorn: 1 } };
    play.battle = { ...battle, units: [horn, ...[-1, 0, 1].map((dx, i) => ({ ...shuck, id: 900 + i, x: 3 + dx, y: 5, intents: [] }))] };
    play.view.show(play.battle);
    play.selected = horn.id;
    play.refresh();
    play.choose('foghorn');
  });
  await expect(hint(page)).toContainText('Shuck is pushed ×3');
});

test('the board keeps still in the middle of a turn, and never turns where people have somewhere to go', async ({ page }) => {
  await open(page, veteran({ met: ['shuck'] }));
  await go(page, 'The Cisterns');
  const seen = await page.evaluate(async () => {
    const play = window.app.play! as unknown as Inside & { seen: number; screen: (cell: { x: number; y: number }) => { x: number; y: number }; stage: { sideways: boolean; travels: boolean } };
    const { battle } = play;
    const cell = (): number => { const [a, b] = [play.screen({ x: 2, y: 1 }), play.screen({ x: 3, y: 1 })]; return Math.round(Math.hypot(b.x - a.x, b.y - a.y)); };
    const before = cell();
    // Everybody has walked up, and four rows are left.
    play.battle = { ...battle, marks: [], units: battle.units.filter(({ side }) => side === 'crew').map((unit, i) => ({ ...unit, x: i + 1, y: 0 })), terrain: battle.terrain.map((kind, i) => (i >= 4 * battle.w && kind !== 'wall' ? 'water' as const : kind)) };
    play.view.show(play.battle);
    play.refresh();
    const during = cell();
    // The next turn begins.
    play.seen = 0;
    play.refresh();
    while (play.stage.travels) await new Promise((done) => setTimeout(done, 50));
    return { before, during, after: cell(), sideways: play.stage.sideways };
  });
  expect(seen.during).toBe(seen.before);
  expect(seen.after).toBeGreaterThanOrEqual(seen.before);
  expect(seen.sideways).toBe(false);
});

test('a purple ring says who comes up in it', async ({ page }) => {
  await open(page, veteran({ met: ['shuck', 'wheeze', 'drudge', 'wickeater'] }));
  await go(page, 'The Boiler House');
  await page.evaluate(() => {
    const play = window.app.play! as unknown as Inside;
    play.battle = { ...play.battle, marks: [{ x: 3, y: 4, foe: 'drudge' }], units: play.battle.units.filter(({ x, y }) => x !== 3 || y !== 4), props: play.battle.props.filter(({ x, y }) => x !== 3 || y !== 4) };
    play.view.show(play.battle);
    play.refresh();
  });
  await expect(page.locator('.shade')).toHaveCount(1);
  await tapCell(page, 3, 4);
  await expect(hint(page)).toContainText('this comes up here: Drudge');
});
