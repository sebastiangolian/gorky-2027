import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Battle } from '../src/game/state';
import { riddleOf } from '../src/game/today';
import { go, lastBlow, open, seen, settled, tapCell, veteran } from './helpers';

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

for (const [width, height] of [[320, 568], [390, 664], [740, 360], [800, 1280], [1280, 800]] as const) {
  test(`pages fit on ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, veteran());
    for (const [name, next] of PAGES) {
      await next(page);
      const room = await page.evaluate(() => {
        const open_ = document.querySelector('.page');
        const buttons = [...document.querySelectorAll<HTMLElement>('.page button')].map((button) => button.getBoundingClientRect());
        return { wide: document.documentElement.scrollWidth, over: open_ ? open_.scrollHeight - open_.clientHeight : 0, sideways: open_ ? open_.scrollWidth - open_.clientWidth : 0, small: buttons.filter((box) => box.height > 0 && (box.height < 44 || box.width < 44)).length };
      });
      expect(room.wide, name).toBeLessThanOrEqual(width);
      expect(room.sideways, name).toBeLessThanOrEqual(0);
      expect(room.small, `${name}: buttons too small for a finger`).toBe(0);
      if (WHOLE.includes(name)) expect(room.over, name).toBeLessThanOrEqual(1);
    }
  });
}

test('the chart fits on a small phone with every mission, and says when the sea has come back over one', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const story = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience wake'.split(' ');
  await open(page, veteran({ difficulty: 'grim', stars: Object.fromEntries(story.map((id) => [id, 3])) }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  for (const chart of ['Sea bed', 'Homeward', 'Island']) {
    for (const spot of await page.locator('.spot:not([aria-disabled])').all()) {
      await spot.dispatchEvent('click');
      const name = await page.locator('.about b').first().textContent();
      expect(await page.evaluate(() => { const open_ = document.querySelector('.page')!; return open_.scrollHeight - open_.clientHeight; }), name!).toBeLessThanOrEqual(1);
    }
    await page.getByRole('button', { name: chart, exact: true }).tap();
  }
  await page.getByRole('button', { name: 'Sea bed', exact: true }).tap();
  await page.getByRole('button', { name: /The Constance/ }).dispatchEvent('click');
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(page.locator('.talk')).toContainText('This was before the sea came home.');
});

test('the way out of a long page is always in sight', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: 'How to play' }).tap();
  await expect(page.getByRole('button', { name: 'Got it' })).toBeInViewport({ ratio: 1 });
});

test('nobody writes into the notebook, or is counted in the plural, before it is time', async ({ page }) => {
  const { crew } = veteran();
  await open(page, veteran({ met: ['shuck', 'wheeze'], stars: { landfall: 3, road: 3 }, crew: { mara: crew.mara!, rook: crew.rook! } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  // There is one chest in the yard of the infirmary.
  await expect(page.locator('.about')).toContainText('nobody falls · the chest');
  await page.getByRole('button', { name: 'Notes' }).tap();
  await expect(page.locator('.paper ul:not(.tricks) li b')).toHaveText(['Shuck', 'Wheeze']);
  // Juno knows something about the second one, but nobody has met her.
  await expect(page.locator('.paper cite')).toHaveText(['Rook']);
});

test('the notebook gives a kind that is tougher wherever it comes up the health it has there', async ({ page }) => {
  await open(page, veteran({ met: ['shuck', 'choir'] }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: 'Notes' }).tap();
  // Some Shucks are tougher and some are not.
  await expect(page.locator('.paper ul:not(.tricks) li small')).toHaveText([/^3 to 5 health/, /^11 health/]);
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
  await expect(page.locator('.tell')).toContainText('For ninety years');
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

test('the level can be changed in the middle of a game', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: /^How dark is the night/ }).tap();
  await page.getByRole('button', { name: /^Grim/ }).tap();
  await expect(page.getByRole('button', { name: /^How dark is the night/ })).toContainText('Grim');
  await page.getByRole('button', { name: 'Back' }).tap();
  await go(page, 'Landfall');
  expect(await page.evaluate(() => window.app.play!.battle.grim)).toBe(true);
});

test('after the last film the game says what is left to do', async ({ page }) => {
  const stars = Object.fromEntries('landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience'.split(' ').map((id) => [id, 2]));
  await open(page, veteran({ stars, grim: ['landfall'], crew: { ...veteran().crew, edda: { hp: 6, upgrades: [] } } }));
  await go(page, 'The Wake');
  await page.evaluate(() => {
    const play = window.app.play!;
    // One blow is enough, and it stands next to Mara.
    play.battle = { ...play.battle, marks: [], units: play.battle.units.filter(({ kind, side }) => side === 'crew' || kind === 'wake').map((one) => (one.side === 'foe' ? { ...one, hp: 1, intents: [] } : one)) };
    const wake = play.battle.units.find(({ kind }) => kind === 'wake')!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    Object.assign(mara, { x: wake.x + 2, y: wake.y });
    play.view.show(play.battle);
    void play.send({ do: 'attack', id: mara.id, attack: 'hook', at: { x: wake.x + 1, y: wake.y } });
  });
  // It is driven off, not killed.
  await expect.poll(() => page.evaluate(() => [...window.app.play!.view.units.values()].filter(({ unit }) => unit.kind === 'wake').length)).toBe(0);
  await seen(page);
  await page.getByRole('button', { name: 'Go on' }).tap();
  while ((await page.getByRole('heading', { name: 'The light is burning' }).count()) === 0) {
    await page.getByRole('button', { name: 'Skip' }).tap({ timeout: 2000 }).catch(() => undefined);
  }
  await expect(page.locator('.left .stack button')).toHaveCount(7);
  // The five of them are there, all of them on the screen, and so is all that is left to do.
  for (const [width, height] of [[412, 865], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.locator('.page').evaluate((one) => one.scrollWidth - one.clientWidth)).toBe(0);
    await expect(page.locator('.left .cast img')).toHaveCount(5);
    for (const one of await page.locator('.left .cast img, .left .stack button').all()) await expect(one).toBeInViewport({ ratio: 0.99 });
  }
  await expect(page.locator('.left p')).toContainText('and everybody came home.');
  await expect(page.getByRole('button', { name: /^Won on Grim/ })).toContainText('1 of ');
  await page.getByRole('button', { name: /places nobody has been to/ }).tap();
  // It leads to one of them, not to the last mission again.
  await expect(page.locator('.about .yes')).toHaveText('Go');
});

test('a blow that hurts friends waits for the red button, and the board only offers it if nothing else reaches', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'Landfall');
  const mara = await page.evaluate(() => {
    const play = window.app.play!;
    const people = play.battle.units.filter(({ side }) => side === 'crew');
    const foe = play.battle.units.find(({ side }) => side === 'foe')!;
    const [one, two] = people;
    play.battle = { ...play.battle, waves: {}, marks: [], props: [], units: [
      { ...one!, x: 2, y: 4, attacks: ['hook', 'anchor'], charges: { anchor: 1 }, mods: { anchor: { damage: 5 } } }, { ...two!, x: 3, y: 4 }, { ...foe, x: 1, y: 4, hp: 5, intents: [] },
    ], terrain: play.battle.terrain.map((kind, i) => (i >= 21 && i < 42 ? 'floor' : kind)) };
    play.view.show(play.battle);
    play.select(one!.id);
    return one!.id;
  });
  const state = () => page.evaluate((id) => { const play = window.app.play!; return { acted: play.battle.units.find((one) => one.id === id)!.acted, busy: play.busy }; }, mara);
  await tapCell(page, 1, 4);
  await expect(page.locator('.hint')).toContainText('Boat hook:');
  await page.getByRole('button', { name: /^Anchor/ }).tap();
  await expect(page.locator('.yes.harm')).toBeVisible();
  // The first tap on the board after the button only looks.
  await tapCell(page, 1, 4);
  await tapCell(page, 1, 4);
  await expect(page.locator('.yes.nudge')).toBeVisible();
  expect(await state()).toEqual({ acted: false, busy: false });
  // It can be seen without motion as well, and heard, also the second time.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await page.locator('.yes.nudge').evaluate((button) => { const { animationName, outlineStyle, outlineWidth } = getComputedStyle(button); return [animationName, outlineStyle, outlineWidth]; })).toEqual(['none', 'solid', '3px']);
  await expect(page.getByRole('button', { name: /^Go, hurts your own side: Rook/ })).toBeVisible();
  const why = page.getByRole('alert').filter({ hasText: 'Held back' });
  await expect(why).toHaveText('Held back: it would hurt friends too. The button "Rook −5" does it anyway.');
  const said = await why.evaluate((one) => one.textContent);
  await tapCell(page, 1, 4);
  expect(await why.evaluate((one) => one.textContent)).not.toBe(said);
  await page.locator('.yes.harm').tap();
  await expect.poll(state).toEqual({ acted: true, busy: false });
  await expect(why).toHaveCount(0);
});

test('a barrel says before it is put down that it will roll into the Wake, and whether something sets it off first', async ({ page }) => {
  const stars = Object.fromEntries('landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience'.split(' ').map((id) => [id, 2]));
  await open(page, veteran({ stars, crew: { ...veteran().crew, edda: { hp: 6, upgrades: [] } } }));
  await go(page, 'The Wake');
  /** Edda stands below its rows, in the turn in which the deck tilts. */
  const aim = (crowd: boolean) => page.evaluate((near) => {
    const play = window.app.play!;
    const wake = play.battle.units.find(({ kind }) => kind === 'wake')!;
    const edda = play.battle.units.find(({ kind }) => kind === 'edda')!;
    play.battle = { ...play.battle, turn: 2, marks: [], props: play.battle.props.filter(({ kind }) => kind !== 'barrel'), units: [
      { ...edda, x: 3, y: wake.y + 2 }, { ...wake, intents: near ? [{ attack: 'surge', aim: { dir: 1 } }] : [] },
    ] };
    play.view.show(play.battle);
    play.select(edda.id);
    play.choose('keg');
    return { x: 3, y: wake.y + 1 };
  }, crowd);
  const cell = await aim(false);
  await tapCell(page, cell.x, cell.y);
  await expect(page.locator('.hint')).toContainText('it rolls into The Wake: −8');
  await expect(page.locator('.label.foe .own')).toHaveText('−8');
  await aim(true);
  await tapCell(page, cell.x, cell.y);
  await expect(page.locator('.hint')).toContainText('The Wake sets it off first. End your turns outside its lane');
});

test('on a lying phone nothing of a long page is out of reach above the edge', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await open(page, veteran());
  await go(page, 'The Cisterns');
  await page.evaluate(() => {
    // Longer than any phone, whatever the font.
    const fates = Array.from({ length: 9 }, () => ({ kind: 'mara' as const, turn: 3, how: 'Pinch 2, Pinch 2, knocked into something 1', sea: false }));
    (window.app as unknown as { screens: { lost: (...rest: unknown[]) => void } }).screens.lost('Nobody is left standing.', ['mara', 'rook', 'juno', 'hessel'], fates, { rewind: { turns: [1, 2, 3, 4, 5], best: 3, left: 1, to: () => undefined }, again: () => undefined, back: () => undefined });
  });
  await expect(page.locator('.turns')).toContainText('This can be done once');
  const top = await page.getByRole('heading', { name: 'The dark closes in' }).evaluate((node) => node.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(0);
});

test('the chart says who is hurt, and Grim leads to the first mission that is still to be won there', async ({ page }) => {
  const stars = Object.fromEntries('landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine'.split(' ').map((id) => [id, 2]));
  const { crew } = veteran();
  await open(page, veteran({ stars, grim: ['landfall'], crew: { ...crew, rook: { hp: 2, upgrades: [] }, edda: { hp: 6, upgrades: [] } } }));
  await page.evaluate(() => (window.app as unknown as { left: () => void }).left());
  await page.getByRole('button', { name: /^Won on Grim/ }).tap();
  await page.getByRole('button', { name: /^Grim/ }).tap();
  await expect(page.locator('.about')).toContainText('The Salt Road');
  await expect(page.locator('.about')).toContainText('Grim: +2 salvage');
  await expect(page.locator('.chart h2')).toContainText('Grim');
  await expect(page.getByRole('button', { name: /^Camp/ })).toContainText('Rook is hurt');
  await expect(page.getByRole('img', { name: /^Goes: / })).toHaveAccessibleName(/Hurt: Rook, 2 of 8 health/);
});

test('a trick done in the middle of a turn is praised when the turn is over, where the orders are, and hides nothing that is needed', async ({ page }) => {
  for (const [w, h] of [[320, 568], [412, 865], [740, 360]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await open(page, veteran({ met: ['toll', 'shuck'] }));
    await go(page, 'The Drowned Chapel');
    await page.evaluate(() => {
      const play = window.app.play! as unknown as { battle: Battle; view: { show: (battle: Battle) => void }; options: { onPlayed: () => string[] }; send: (command: unknown) => Promise<void>; refresh: () => void };
      const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
      play.battle.units = [...play.battle.units.filter(({ side }) => side === 'crew'), ...play.battle.units.filter(({ kind }) => kind === 'toll')];
      play.view.show(play.battle);
      let had = ['lamps', 'own'];
      play.options.onPlayed = () => { const now = had; had = []; return now; };
      return play.send({ do: 'move', id: mara.id, to: { x: mara.x, y: mara.y - 1 } });
    });
    await settled(page);
    expect(await page.locator('.toast').count()).toBe(0);
    // It is there for a moment only, so the page itself waits for it and looks.
    const { over, names } = await page.evaluate(async () => {
      const play = window.app.play!;
      document.head.append(Object.assign(document.createElement('style'), { textContent: '.toast { animation: none !important; }' }));
      // The line about the lamps is there at the same time.
      const { tell } = play.hud;
      play.hud.tell = (text, stays) => tell.call(play.hud, text || 'Wick-eater puts out 2 lamps.', stays);
      void play.send({ do: 'end' });
      while (!document.querySelector('.toast')) await new Promise(requestAnimationFrame);
      const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
      const notes = [...document.querySelectorAll('.toast p')].map((one) => one.getBoundingClientRect());
      const hidden = ['.goal', '.boss', '.lampline', '.row', '.rewind', '.pause'].filter((selector) => {
        const other = box(selector);
        return other && other.width > 0 && notes.some((one) => one.left < other.right - 1 && other.left < one.right - 1 && one.top < other.bottom - 1 && other.top < one.bottom - 1);
      });
      const outside = notes.some(({ left, right, top, bottom }) => left < 0 || right > innerWidth || top < box('.panel')!.top - 1 || bottom > innerHeight);
      return { over: hidden.concat(outside ? ['outside'] : []), names: [...document.querySelectorAll('.toast b')].map((one) => one.textContent) };
    });
    expect(names).toEqual(['Lamplighter', 'Bad neighbours']);
    expect(over, `${w}x${h}`).toEqual([]);
    await settled(page);
    await expect(page.locator('.toast')).toHaveCount(0);
    await page.evaluate(() => { localStorage.removeItem('saltlight-battle'); });
  }
});

test('on a lying phone whoever is hurt can be treated without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await open(page, veteran({ stars: { landfall: 1, road: 1, infirmary: 1, boilers: 1 }, met: ['toll', 'shuck'] }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.locator('[data-go=camp]').tap();
  const treat = (await page.getByRole('button', { name: /^Treat/ }).boundingBox())!;
  expect(treat.y + treat.height).toBeLessThanOrEqual(360);
});

test('the way into a mission and its dares lie well apart', async ({ page }) => {
  await open(page, veteran());
  for (const [w, h] of [[320, 568], [412, 865], [740, 360], [1280, 800]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.reload();
    await page.getByRole('button', { name: /^Continue/ }).tap();
    const [go, dare] = await Promise.all(['.about .yes', '.about .dared'].map(async (one) => (await page.locator(one).boundingBox())!));
    expect(dare!.y - go!.y - go!.height, `${w}x${h}`).toBeGreaterThanOrEqual(20);
    expect(dare!.height).toBeGreaterThanOrEqual(43.5);
    expect(dare!.y + dare!.height).toBeLessThanOrEqual(h);
  }
});

test('a chest that nobody went to is a star with a reason', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'Landfall');
  await lastBlow(page);
  await expect(page.locator('.earned')).toContainText('The chest opened', { timeout: 60_000 });
  await expect(page.locator('.earned')).toContainText('The crew fetched it after the fight.');
});

test('what is left of the salvage makes the boat house a home', async ({ page }) => {
  const story = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp'.split(' ');
  const { crew } = veteran();
  // Wider than any font a phone comes with.
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.02em; }';
    document.head.append(style);
  }));
  await open(page, veteran({ salvage: 14, stars: Object.fromEntries(story.map((id) => [id, 2])), crew: { ...crew, edda: { hp: 6, upgrades: [] } } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await page.getByRole('button', { name: /^The boat house/ }).tap();
  // A first tap shows it and spends nothing.
  await page.getByRole('button', { name: /^Biscuits ?9$/ }).tap();
  await expect(page.locator('.says.eyed')).toContainText('Biscuits');
  await expect(page.locator('.purse')).toContainText('14');
  await page.getByRole('button', { name: /^Buy ?9$/ }).tap();
  await expect(page.getByRole('status')).toHaveText('Edda I wrote down biscuits. Nobody said anything about a cat.');
  await expect(page.locator('.purse')).toContainText('5');
  await expect(page.getByRole('button', { name: /^Armchair ?6$/ })).toBeDisabled();
  for (const [width, height] of [[320, 568], [390, 844], [740, 360]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => { const one = document.querySelector('.page')!; return one.scrollWidth - one.clientWidth; }), `${width}`).toBe(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`), `${width}`).toEqual([]);
  }
  // It is still there after the page was closed, and says it again when it is asked.
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await page.getByRole('button', { name: /^The boat house/ }).tap();
  await page.getByRole('button', { name: 'Biscuits', exact: true }).tap();
  await expect(page.getByRole('status')).toContainText('Nobody said anything about a cat.');
});

test('another level is offered after a second defeat, and after three clean wins', async ({ page }) => {
  await open(page, veteran({ lost: 'boilers' }));
  await go(page, 'The Boiler House');
  await page.evaluate(async () => {
    const play = window.app.play!;
    play.battle = { ...play.battle, units: play.battle.units.map((one) => (one.side === 'crew' ? { ...one, hp: 1 } : one)), marks: play.battle.units.filter(({ side }) => side === 'crew').map(({ x, y }) => ({ x, y, foe: 'shuck' as const })) };
    await play.send({ do: 'end' });
  });
  // The page may be closed here.
  await expect(page.getByRole('button', { name: /^Switch to Calm/ })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign.lost)).toBe('boilers');
  await page.getByRole('button', { name: /^Switch to Calm/ }).tap();
  await settled(page);
  expect(await page.evaluate(() => [JSON.parse(localStorage.getItem('saltlight')!).campaign.difficulty, window.app.play!.battle.turn])).toEqual(['calm', 1]);

  await page.evaluate(() => localStorage.clear());
  await page.addInitScript((saved) => localStorage.setItem('saltlight', JSON.stringify({ campaign: saved, settings: {} })), veteran({ clean: 2, stars: { landfall: 3 } }));
  await page.goto('/');
  await go(page, 'The Salt Road');
  await page.evaluate(async () => {
    const play = window.app.play!;
    play.battle = { ...play.battle, crates: 9, turn: 1, units: play.battle.units.filter(({ side }) => side === 'crew').map((one, i) => ({ ...one, ...play.battle.terrain.flatMap((kind, at) => (kind === 'exit' ? [{ x: at % play.battle.w, y: Math.floor(at / play.battle.w) }] : []))[i]! })) };
    await play.send({ do: 'end' });
  });
  // It asks, and stands apart from the button that goes on.
  const offer = page.getByRole('button', { name: /^Switch to Grim/ });
  await expect(offer).toContainText('Do you want tougher creatures?');
  const way = page.getByRole('button', { name: 'Go on' });
  await expect.poll(async () => {
    const [one, other] = [(await way.boundingBox())!, (await offer.boundingBox())!];
    return other.y - one.y - one.height;
  }).toBeGreaterThanOrEqual(16);
  await offer.tap();
  const { difficulty, learned } = await page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign);
  expect([difficulty, learned.includes('level-grim')]).toEqual(['grim', true]);
});

test('a riddle can be tried as often as one likes, and stays solved', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Riddles/ }).tap();
  await expect(page.locator('.riddles li button:enabled')).toHaveCount(13);
  await page.getByRole('button', { name: /One for the sea/ }).tap();
  await settled(page);
  await expect(page.locator('.hint')).toContainText('The sea does half of the work');
  const left = () => page.evaluate(() => window.app.play!.battle.units.filter(({ side }) => side === 'foe').length);
  const give = (command: object) => page.evaluate(async (order) => {
    const { units } = window.app.play!.battle;
    const { who, ...rest } = order as { who: string };
    await window.app.play!.send({ ...rest, id: units.find(({ kind }) => kind === who)!.id } as never);
  }, command);
  // A blow can be undone here too.
  await give({ who: 'rook', do: 'attack', attack: 'rivet', at: { x: 2, y: 3 } });
  expect(await left()).toBe(1);
  await page.getByRole('button', { name: 'Undo' }).tap();
  expect(await left()).toBe(2);
  // A turn that did not work out is not the end of it. After the second one there is a hint.
  await give({ who: 'mara', do: 'move', to: { x: 3, y: 2 } });
  for (const text of ['The sea does half of the work', 'boat hook']) {
    await page.evaluate(() => window.app.play!.send({ do: 'end' }));
    await expect(page.locator('.hint')).toContainText(text);
    expect(await page.evaluate(() => [window.app.play!.battle.turn, window.app.play!.battle.result, window.app.play!.battle.units.find(({ kind }) => kind === 'mara')!.y])).toEqual([1, 'playing', 2]);
  }
  await give({ who: 'mara', do: 'attack', attack: 'hook', at: { x: 3, y: 1 } });
  await give({ who: 'rook', do: 'attack', attack: 'rivet', at: { x: 2, y: 3 } });
  await expect(page.locator('p.lead')).toHaveText('Solved. 1 of 24.');
  await page.getByRole('button', { name: 'All riddles' }).tap();
  await expect(page.locator('.riddles .has')).toHaveCount(1);
  await page.reload();
  // The one for today comes first.
  await expect(page.getByRole('button', { name: /^Riddles/ })).toContainText('One for today');
  await page.evaluate(() => { const now = new Date(); localStorage.setItem('saltlight-today', JSON.stringify({ day: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, best: 1, streak: 1, record: 1 })); });
  await page.reload();
  await expect(page.getByRole('button', { name: /^Riddles/ })).toContainText('1 of 24 solved');
  // Nothing of it is a battle to go on with.
  await expect(page.getByRole('button', { name: /^Continue/ })).not.toContainText('turn');
});

test('the riddle in which a friend has to be pushed can be solved with a finger', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  await open(page, veteran({ stars: { landfall: 1, road: 1, infirmary: 1, boilers: 1, toll: 1, raking: 1, engine: 1, cottage: 1, choir: 1, cisterns: 1, causeway: 1, lamp: 1, ebb: 1, wrecks: 1 } }));
  await page.getByRole('button', { name: /^Riddles/ }).tap();
  await page.getByRole('button', { name: /A friendly push/ }).tap();
  await settled(page);
  const walk = async (who: string, x: number, y: number) => {
    await page.getByRole('button', { name: new RegExp(`^${who},`) }).tap();
    await tapCell(page, x, y);
    await settled(page);
  };
  const strike = async (skill: RegExp, x: number, y: number) => {
    await page.locator('.attacks').getByRole('button', { name: skill }).tap();
    await tapCell(page, x, y);
    // Where a friend is hurt on purpose, its name says so.
    await page.getByRole('button', { name: /^Go(, hurts your own side: .*)?$/ }).tap();
    await page.waitForFunction(() => !window.app.play || !window.app.play.busy);
  };
  await walk('Mara', 4, 4);
  // The text stays while there is something to do.
  await expect(page.locator('.hint')).toContainText('Unless it drowns');
  await strike(/^Boat hook/, 5, 4);
  await walk('Rook', 3, 3);
  await strike(/^Arc welder/, 3, 2);
  await walk('Edda', 6, 1);
  await strike(/^Life line/, 2, 1);
  await expect(page.locator('p.lead')).toContainText('Solved');
  expect(errors).toEqual([]);
});

test('the riddle of the day counts tries and days, and can be told about', async ({ page }) => {
  await open(page, veteran());
  const day = await page.evaluate(() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; });
  const yesterday = new Date(Date.parse(`${day}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  await page.evaluate((last) => localStorage.setItem('saltlight-today', JSON.stringify({ day: last, best: 2, streak: 4, record: 5 })), yesterday);
  await page.reload();
  await page.getByRole('button', { name: /^Riddles/ }).tap();
  await expect(page.locator('.today')).toContainText('4 days in a row');
  await page.locator('.today').tap();
  await settled(page);
  // Neither leaving while it is shown nor a reload makes it the first try again.
  await page.evaluate(() => void window.app.play!.send({ do: 'end' }));
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Leave' }).tap();
  await page.locator('.today').tap();
  await settled(page);
  await page.evaluate(() => { const { play } = window.app; play!.view.speed = 3; return play!.send({ do: 'end' }); });
  // Whoever hurried that along does not hurry their own next step.
  expect(await page.evaluate(() => window.app.play!.view.speed)).toBe(1);
  await expect(page.locator('.hint')).toContainText('can begin');
  await page.reload();
  await page.getByRole('button', { name: /^Riddles/ }).tap();
  await page.locator('.today').tap();
  await settled(page);
  const solve = page.evaluate(async (steps) => {
    for (const step of steps) {
      const { battle } = window.app.play!;
      const [who, what, where = ''] = step.split(' ');
      const [x, y] = where.split(',').map(Number);
      const id = battle.units.find(({ kind }) => kind === who)?.id;
      // Some days take many steps, and a slow machine draws each of them for seconds.
      window.app.play!.view.speed = 3;
      await window.app.play!.send((step === 'end' ? { do: 'end' } : what === 'to' ? { do: 'move', id, to: { x, y } } : { do: 'attack', id, attack: what, at: { x, y } }) as never);
    }
  }, riddleOf(day).way.split('; '));
  await seen(page);
  await solve;
  await expect(page.locator('p.lead')).toHaveText('Solved after 3 tries. 5 days in a row.');
  await expect(page.getByRole('button', { name: 'Tell somebody' })).toBeVisible();
  await page.getByRole('button', { name: 'All riddles' }).tap();
  await expect(page.locator('.today em')).toBeVisible();
  // None of the eighteen was solved with it.
  await expect(page.locator('.riddles ol .has')).toHaveCount(0);
});

test('riddles that were solved stay open in a new game', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('saltlight-riddles', '["bath"]'); localStorage.setItem('saltlight-today', '{"day":"2026-01-05","best":1,"streak":1,"record":1}'); });
  await open(page, veteran({ stars: {} }));
  await expect(page.getByRole('button', { name: /^Riddles/ })).toContainText('One for today');
  await page.getByRole('button', { name: /^Riddles/ }).tap();
  await expect(page.getByRole('button', { name: /The riddle of the day/ })).toBeEnabled();
  await expect(page.locator('.riddles ol button:enabled')).toHaveCount(1);
  await expect(page.locator('.riddles ol button:enabled')).toContainText('Cold bath');
});

test('sea legs are only offered to a crew that is about to sail', async ({ page }) => {
  await open(page, veteran());
  await page.evaluate(() => (window.app as unknown as { camp: () => void }).camp());
  await expect(page.locator('.list')).toContainText('Long hook');
  await expect(page.locator('.list')).not.toContainText('Sea legs');
  await page.evaluate(() => { const app = window.app as unknown as { campaign: { stars: Record<string, number> }; camp: () => void }; app.campaign.stars.nine = 1; app.camp(); });
  await expect(page.locator('.list')).toContainText('Sea legs');
});

test('the notes tell only of tricks whose things have come up', async ({ page }) => {
  const { crew } = veteran();
  await open(page, veteran({ stars: { landfall: 3 }, crew: { mara: crew.mara!, rook: crew.rook! } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: 'Notes' }).tap();
  await expect(page.locator('.tricks li')).toHaveCount(6);
  await expect(page.locator('.tricks')).not.toContainText(/barrels|Life line|night watch/);
  await expect(page.locator('.paper')).toContainText('6 more tricks are still to be found out about.');
});

test('how to play begins with what has been met, and the rest is one button away', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: 'How to play' }).tap();
  const titles = page.locator('.help dt:visible');
  await expect(titles).toHaveText([/Each turn$/, /Red, hatched cells$/, /Health$/, /Portraits$/, /Taking back$/, /Push and pull$/, /Creatures$/, /Level$/]);
  await page.getByRole('button', { name: 'The rest of the rules' }).tap();
  await expect(page.locator('.help dt')).toHaveCount(18);
  await expect(page.getByText('Night watch', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'The rest of the rules' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Got it' })).toBeInViewport({ ratio: 1 });
});

test('the level can be changed from the pause page of a mission, and of nothing else', async ({ page }) => {
  const { crew } = veteran();
  await open(page, veteran({ stars: { landfall: 3 }, crew: { mara: crew.mara!, rook: crew.rook! } }));
  await go(page, 'The Salt Road');
  const state = () => page.evaluate(() => {
    const { difficulty, learned } = JSON.parse(localStorage.getItem('saltlight')!).campaign;
    const play = window.app.play!;
    return { difficulty, begun: learned.includes('begun-road'), turn: play.battle.turn, health: play.battle.units.find(({ kind }) => kind === 'mara')!.maxHp };
  });
  const before = await state();
  await page.getByRole('button', { name: 'Pause' }).tap();
  // What has come up in this mission is on the first page of the rules.
  await page.getByRole('button', { name: 'How to play' }).tap();
  await expect(page.locator('.help dt:visible').filter({ hasText: 'Chests' })).toHaveCount(1);
  await page.getByRole('button', { name: 'What has not come up yet' }).tap();
  await page.getByRole('button', { name: 'Got it' }).tap();
  await page.getByRole('button', { name: /^How dark is the night/ }).tap();
  await expect(page.locator('.levels')).toContainText('This battle goes on as it is.');
  // It would say the opposite of the line above.
  await expect(page.locator('.levels')).not.toContainText('From the next mission on.');
  await page.getByRole('button', { name: /^Calm/ }).tap();
  await expect(page.getByRole('button', { name: /^How dark is the night/ })).toContainText('Calm');
  await page.getByRole('button', { name: 'Continue' }).tap();
  expect(await state()).toEqual({ ...before, difficulty: 'calm' });
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Start this mission again' }).tap();
  await settled(page);
  expect((await state()).health).toBe(before.health + 3);

  await page.evaluate(() => localStorage.clear());
  await page.addInitScript((saved) => localStorage.setItem('saltlight', JSON.stringify({ campaign: saved, settings: {} })), veteran());
  await page.goto('/');
  await page.getByRole('button', { name: /^Riddles/ }).tap();
  await page.getByRole('button', { name: /One for the sea/ }).tap();
  await settled(page);
  await page.getByRole('button', { name: 'Pause' }).tap();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^How dark is the night/ })).toHaveCount(0);
});

test('a bought upgrade shows that it can be tapped', async ({ page }) => {
  await open(page, veteran({ stars: { landfall: 3 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  const tag = page.locator('.owned summary').first();
  const arrow = () => tag.evaluate((one) => {
    const { borderBottomWidth, transform } = getComputedStyle(one, '::after');
    return [parseFloat(borderBottomWidth), transform];
  });
  const shut = await arrow();
  expect(shut[0]).toBeGreaterThan(1);
  await tag.tap();
  await expect(page.locator('.owned details').first()).toHaveAttribute('open', '');
  await expect.poll(arrow).not.toEqual(shut);
});

test('opening the rules that have not come up takes the keyboard to them', async ({ page }) => {
  await open(page, veteran({ stars: { landfall: 3 } }));
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: 'How to play' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'What has not come up yet' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.rest-of')).toBeFocused();
});

test('after three clean wins from the ninth mission on, a darker night is spoken of once, and nothing changes by itself', async ({ page }) => {
  const stars = Object.fromEntries(['landfall', 'road', 'infirmary', 'boilers', 'toll', 'raking', 'engine', 'cottage', 'choir', 'cisterns'].map((id) => [id, 3]));
  await open(page, veteran({ clean: 2, stars }));
  await go(page, 'The Causeway');
  await page.evaluate(async () => {
    const play = window.app.play!;
    play.battle = { ...play.battle, crates: 9, turn: 1, waves: {}, marks: [], units: play.battle.units.filter(({ side }) => side === 'crew') };
    await play.send({ do: 'end' });
  });
  const offer = page.getByRole('button', { name: /^How dark is the night\?/ });
  await expect(offer).toContainText('This is going smoothly, so you can make the night darker.', { timeout: 60_000 });
  await expect(page.getByRole('button', { name: /^Switch to/ })).toHaveCount(0);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign);
  expect((await saved()).learned).toContain('darker-night');
  // To where the level is changed, and back again with nothing changed.
  await offer.tap();
  await page.getByRole('button', { name: 'Back', exact: true }).tap();
  expect((await saved()).difficulty).toBe('steady');
  await offer.tap();
  await page.getByRole('button', { name: /^Grim/ }).tap();
  await expect(page.getByRole('button', { name: 'Go on' })).toBeVisible();
  await expect(offer).toHaveCount(0);
  expect((await saved()).difficulty).toBe('grim');
});

test('everybody keeps their place among the portraits', async ({ page }) => {
  await open(page, veteran());
  await go(page, "The Keeper's Cottage");
  // Hessel begins furthest up on this map, and is still the fourth.
  const names = await page.locator('.crew button').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!.split(',')[0]));
  expect(names).toEqual(['Mara', 'Rook', 'Juno', 'Hessel']);
});

test('the way in and the dares stay where they are, whatever the card of a mission says', async ({ page }) => {
  const stars = Object.fromEntries('landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience wake store office gallery rope boy constance shift'.split(' ').map((id) => [id, 2]));
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    if (location.hash === '#wide') style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }';
    document.head.append(style);
  }));
  await open(page, veteran({ stars, dares: ['cottage-own', 'cottage-last'], crew: { ...veteran().crew, mara: { hp: 1, upgrades: [] }, edda: { hp: 6, upgrades: [] } } }));
  for (const [w, h] of [[320, 568], [412, 865], [740, 360]] as const) for (const hash of ['', '#wide']) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/${hash}`);
    await page.reload();
    await page.getByRole('button', { name: /^Continue/ }).tap();
    const seen = await page.evaluate(() => {
      const box = (of: string): DOMRect | undefined => document.querySelector(of)?.getBoundingClientRect();
      const found: { go: number; dare?: number }[] = [];
      for (let sheet = 0; sheet < 3; sheet++) {
        for (const spot of document.querySelectorAll<HTMLElement>('.spot[data-go=pick]')) {
          spot.click();
          const dare = box('.about .dared');
          found.push({ go: box('.about .yes')!.bottom, ...(dare ? { dare: dare.top } : {}) });
        }
        document.querySelector<HTMLElement>('[data-go=leaf]')!.click();
      }
      return found;
    });
    const [go, dares] = [seen.map((one) => one.go), seen.flatMap(({ dare }) => dare ?? [])];
    expect(seen.length).toBeGreaterThan(20);
    // Not one that begins a mission where another card has its dares, and hardly a step apart.
    expect(Math.max(...go), `${w}x${h}${hash}`).toBeLessThan(Math.min(...dares));
    expect(Math.max(...go) - Math.min(...go), `${w}x${h}${hash}`).toBeLessThan(12);
  }
});

test('the card of a great creature begins with this turn, and shows when it goes on below the edge', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const stars = Object.fromEntries('landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience'.split(' ').map((id) => [id, 2]));
  await open(page, veteran({ stars, met: ['wake'], crew: { ...veteran().crew, edda: { hp: 6, upgrades: [] } } }));
  await go(page, 'The Wake');
  await page.evaluate(() => {
    const play = window.app.play! as any;
    play.settle();
    play.looked = play.battle.units.find(({ kind }: any) => kind === 'wake').id;
    play.tell();
  });
  const hint = page.locator('.hint');
  await expect(hint).toHaveClass(/further/);
  // There are some lines of it to be seen.
  expect((await hint.locator('p').boundingBox())!.height).toBeGreaterThan(40);
  const text = (await hint.locator('p').textContent())!;
  expect(text.indexOf('This turn:')).toBeGreaterThan(-1);
  expect(text.indexOf('This turn:')).toBeLessThan(text.indexOf('When the deck tilts'));
  await hint.locator('p').evaluate((words) => { words.scrollTop = words.scrollHeight; });
  await expect(hint).not.toHaveClass(/further/);
});
