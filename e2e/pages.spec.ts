import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { go, open, settled, veteran } from './helpers';

/** Every page, in the order a player opens them. */
const PAGES: [string, (page: Page) => Promise<void>][] = [
  ['title', async () => undefined],
  ['settings', (page) => page.getByRole('button', { name: 'Settings' }).tap()],
  ['help', (page) => page.getByRole('button', { name: 'How to play' }).tap()],
  ['move', async (page) => {
    await page.getByRole('button', { name: 'Got it' }).tap();
    await page.getByRole('button', { name: /^Move the game/ }).tap();
  }],
  ['difficulty', async (page) => {
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
    await page.getByRole('button', { name: 'New game' }).tap();
  }],
  ['watches', async (page) => {
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
    await page.getByRole('button', { name: /^Night watch/ }).tap();
  }],
  ['chart', async (page) => {
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
    await page.getByRole('button', { name: /^Continue/ }).tap();
  }],
  ['camp', (page) => page.getByRole('button', { name: /^Camp/ }).tap()],
  ['notes', async (page) => {
    await page.getByRole('button', { name: /^Back/ }).tap();
    await page.getByRole('button', { name: 'Notes' }).tap();
  }],
  ['talk', async (page) => {
    await page.getByRole('button', { name: /^Back/ }).tap();
    await page.getByRole('button', { name: 'Go', exact: true }).tap();
  }],
  ['battle', async (page) => {
    await page.getByRole('button', { name: 'Skip' }).tap();
    await settled(page);
  }],
];

test('no page has accessibility problems', async ({ page }) => {
  await open(page, veteran());
  for (const [name, next] of PAGES) {
    await next(page);
    // Colours of buttons fade when they change.
    await page.waitForTimeout(250);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`), name).toEqual([]);
  }
});

/** Pages that have to be seen whole, without scrolling. */
const WHOLE = ['title', 'chart', 'talk', 'battle'];

for (const [width, height] of [[320, 568], [390, 664], [740, 360]] as const) {
  test(`pages fit on ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, veteran());
    for (const [name, next] of PAGES) {
      await next(page);
      const room = await page.evaluate(() => {
        const open_ = document.querySelector('.page');
        const buttons = [...document.querySelectorAll<HTMLElement>('.page button')].map((button) => button.getBoundingClientRect());
        return { wide: document.documentElement.scrollWidth, over: open_ ? open_.scrollHeight - open_.clientHeight : 0, sideways: open_ ? open_.scrollWidth - open_.clientWidth : 0, small: buttons.filter((box) => box.height < 44 || box.width < 44).length };
      });
      expect(room.wide, name).toBeLessThanOrEqual(width);
      expect(room.sideways, name).toBeLessThanOrEqual(0);
      expect(room.small, `${name}: buttons too small for a finger`).toBe(0);
      if (WHOLE.includes(name)) expect(room.over, name).toBeLessThanOrEqual(1);
    }
  });
}

test('the way out of a long page is always in sight', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: 'How to play' }).tap();
  await expect(page.getByRole('button', { name: 'Got it' })).toBeInViewport({ ratio: 1 });
});

test('the notebook knows the creatures that were met, and what was said', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await open(page, veteran({ met: ['shuck', 'toll'] }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: 'Notes' }).tap();
  await expect(page.locator('.paper ul:not(.tricks) li b')).toHaveText(['Shuck', 'The Toll']);
  await expect(page.locator('.paper')).toContainText(/\d+ more pages are still empty\./);
  await page.getByRole('button', { name: 'Landfall' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: /^Back/ })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Landfall' }).tap();
  await expect(page.locator('.say')).toContainText('For ninety years');
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.locator('.paper')).toBeVisible();
  await page.getByRole('button', { name: /^Back/ }).tap();
  await expect(page.getByRole('heading', { name: 'Varn Skerry' })).toBeVisible();
});

test('a game goes to another device as a line of text', async ({ page, browser }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { (window as unknown as { copied: string }).copied = text; } } }));
  await open(page, veteran({ salvage: 13 }));
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: /^Move the game/ }).tap();
  await page.getByRole('button', { name: /^Copy the code/ }).tap();
  await expect(page.getByRole('button', { name: /^Copy the code/ })).toContainText('Copied');
  const code = await page.evaluate(() => (window as unknown as { copied: string }).copied);

  const other = await (await browser.newContext({ hasTouch: true, isMobile: test.info().project.use.isMobile, viewport: { width: 390, height: 844 } })).newPage();
  await other.goto(page.url());
  await other.getByRole('button', { name: 'Settings' }).tap();
  await other.getByRole('button', { name: /^Move the game/ }).tap();
  // Without its menu nobody could paste on a phone.
  expect(await other.locator('textarea').evaluate((box) => box.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))).toBe(true);
  await other.getByLabel('A code from another device').fill(code.slice(0, -20));
  await other.getByRole('button', { name: /^Use this code/ }).tap();
  await expect(other.getByRole('alert')).toContainText('not a whole code');
  await other.getByLabel('A code from another device').fill(`Here it is: ${code}`);
  await other.getByRole('button', { name: /^Use this code/ }).tap();
  await other.getByRole('button', { name: /^Continue/ }).tap();
  await expect(other.locator('.purse')).toContainText('13');
  await other.close();
});

test('a trick is praised when it is done, and is written down', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'Landfall');
  await page.evaluate(() => {
    const play = window.app.play!;
    play.battle = { ...play.battle, waves: {}, marks: [], units: play.battle.units.filter(({ side }) => side === 'crew').concat(play.battle.units.filter(({ side }) => side === 'foe').slice(0, 1).map((unit) => ({ ...unit, x: 0, y: 0, hp: 1, move: 0, intents: [] }))) };
    play.battle.terrain[0] = 'water';
    // The last creature is gone after this turn, and nobody was hurt.
    play.battle.units = play.battle.units.filter(({ side }) => side === 'crew');
    play.view.show(play.battle);
    play.refresh();
    void play.send({ do: 'move', id: play.battle.units[0]!.id, to: { x: play.battle.units[0]!.x, y: play.battle.units[0]!.y - 1 } });
  });
  await expect(page.locator('.toast')).toContainText('Not a scratch');
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: 'Notes' }).tap();
  await expect(page.locator('.tricks .has')).toHaveText([/Not a scratch/]);
});

test('the faces on the buttons know what is coming', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'Landfall');
  await settled(page);
  const face = () => page.locator('.crew img').first().getAttribute('src');
  const calm = await face();
  await page.evaluate(() => {
    const play = window.app.play!;
    const [first] = play.battle.units.filter(({ side }) => side === 'crew');
    play.battle = { ...play.battle, units: play.battle.units.map((one) => (one === first ? { ...one, hp: 1 } : one)) };
    play.refresh();
  });
  await expect.poll(face).not.toBe(calm);
});

test('every page fits a small phone with wide letters', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    // Wider than any font a phone comes with.
    style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }';
    document.head.append(style);
  }));
  const fits = async (name: string) => {
    await expect(page.locator('.page')).toHaveCSS('font-family', /Verdana/);
    expect(await page.evaluate(() => {
      const one = document.querySelector('.page')!;
      const edge = one.getBoundingClientRect().right + 1;
      return [one.scrollWidth - one.clientWidth, ...[...one.querySelectorAll('button, p, h2')].filter((node) => !node.closest('.isle') && node.getBoundingClientRect().right > edge).map((node) => node.textContent)];
    }), name).toEqual([0]);
  };
  await open(page, veteran());
  await fits('title');
  await page.getByRole('button', { name: 'Settings' }).tap();
  await fits('settings');
  await page.getByRole('button', { name: /^Move the game/ }).tap();
  await fits('move the game');
  await page.goto('/');
  await page.getByRole('button', { name: 'New game' }).tap();
  await fits('new game');
  await page.goto('/');
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await fits('chart');
});

test('the camera is on its way back as soon as the player may act', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'Landfall');
  await settled(page);
  const goals = await page.evaluate(async () => {
    const play = window.app.play!;
    const { stage } = play as unknown as { stage: { look: (cell: unknown) => void; zoomGoal: number } };
    const seen: number[] = [];
    const look = stage.look.bind(stage);
    stage.look = (cell) => { look(cell); seen.push(stage.zoomGoal); };
    await play.view.play([{ t: 'attack', id: play.battle.units.find(({ side }) => side === 'crew')!.id, attack: 'hook', cells: [{ x: 0, y: 0 }], hits: [], aim: { dir: 3 } }]);
    return [seen[0], stage.zoomGoal];
  });
  expect(goals).toEqual([1, 0]);
});

test('nobody stands on the board any more when the crew talks about it', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Raking Floors');
  await settled(page);
  await page.evaluate(() => {
    const play = window.app.play!;
    play.battle = { ...play.battle, waves: {}, marks: [], units: play.battle.units.map((one) => ({ ...one, intents: [] })) };
    play.view.show(play.battle);
  });
  const left = await page.evaluate(async () => {
    const play = window.app.play!;
    const foes = () => [...play.view.units.values()].filter(({ unit }) => unit.side === 'foe').length;
    const before = foes();
    await play.view.cheer();
    return [before > 0, foes()];
  });
  expect(left).toEqual([true, 0]);
});
