import { expect, test, type Page } from '@playwright/test';
import type { AttackId } from '../src/game/attacks';
import type { Battle } from '../src/game/state';
import { endTurn, go, lastBlow, newGame, open, seen, settled, tapCell, unit, veteran, watch, waterside } from './helpers';
import { LESSONS } from '../src/lessons';

test('a turn is played with one finger', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await newGame(page);

  const start = await unit(page, 'mara');
  await tapCell(page, 1, 6);
  await settled(page);
  expect(await unit(page, 'mara')).toMatchObject({ x: 1, y: 6 });
  await page.getByRole('button', { name: 'Undo move' }).tap();
  expect(await unit(page, 'mara')).toEqual(start);

  // The first tap shows what will happen. Here nobody would be hit, so the second one is not enough: that is for the button.
  // Rook has walked already: to a cell that he can still go to he would go.
  await page.evaluate(() => { window.app.play!.battle.units.find(({ kind }) => kind === 'rook')!.moved = true; });
  await page.getByRole('button', { name: /^Rook/ }).tap();
  await page.getByRole('button', { name: /Rivet gun/ }).tap();
  await tapCell(page, 4, 6);
  await expect(page.locator('.hint')).toContainText('Rivet gun: nobody is hit, and the action is gone.');
  await tapCell(page, 4, 6);
  await expect(page.locator('.yes.nudge')).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Nothing was done' })).toHaveText('Nothing was done: it would hit nobody. The button "Go" does it anyway.');
  expect(await page.evaluate(() => window.app.play!.battle.units.find(({ kind }) => kind === 'rook')!.acted)).toBe(false);
  await page.getByRole('button', { name: 'Go, hits nobody' }).tap();
  await settled(page);
  expect(await page.evaluate(() => window.app.play!.battle.units.find(({ kind }) => kind === 'rook')!.acted)).toBe(true);

  await endTurn(page);
  await settled(page);
  await expect(page.locator('.goal')).toContainText('Turn 2');
  // The clock is rare, so it asks.
  await page.getByRole('button', { name: 'Take back a turn' }).tap();
  await expect(page.locator('.hint')).toContainText('Back to the start of turn 1?');
  await page.getByRole('button', { name: 'Go back' }).tap();
  await expect(page.locator('.goal')).toContainText('Turn 1');
  expect(errors).toEqual([]);
});

test('a tap made while somebody walks is carried out when they stand', async ({ page }) => {
  await open(page);
  await newGame(page);
  await tapCell(page, 1, 6);
  await page.getByRole('button', { name: /^Rook/ }).tap();
  await settled(page);
  await expect(page.getByRole('button', { name: /Rivet gun/ })).toBeVisible();

  // The ground is only for hurrying: nobody is sent anywhere by an impatient finger.
  const before = await unit(page, 'rook');
  await page.evaluate(() => { window.app.play!.battle.units.find(({ kind }) => kind === 'rook')!.moved = true; });
  await page.getByRole('button', { name: /Rivet gun/ }).tap();
  await tapCell(page, 4, 6);
  // Both at once: on a slow machine the blow would be over before the tap.
  expect(await page.evaluate(() => {
    const play = window.app.play!;
    const tap = (x: number, y: number): void => { const place = play.screen({ x, y }); play.tap(place.x, place.y); };
    void play.confirm();
    const { busy } = play;
    tap(3, 7);
    return busy;
  })).toBe(true);
  await settled(page);
  expect(await unit(page, 'rook')).toEqual(before);
});

test('a won mission opens the next one and is saved', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await newGame(page);
  // One creature left, next to Mara.
  await page.evaluate(() => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const shuck = play.battle.units.find(({ kind }) => kind === 'shuck')!;
    play.battle = { ...play.battle, waves: {}, marks: [], units: [...play.battle.units.filter(({ side }) => side === 'crew'), { ...shuck, x: mara.x, y: mara.y - 1, hp: 1, intents: [] }] };
    play.view.show(play.battle);
    play.refresh();
  });
  const mara = await unit(page, 'mara');
  await tapCell(page, mara.x, mara.y - 1);
  await expect(page.locator('.hint')).toContainText('Shuck falls');
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await seen(page);
  await expect(page.getByRole('heading', { name: 'Landfall' })).toBeVisible();
  await page.getByRole('button', { name: 'Go on' }).tap();
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.locator('.about')).toContainText('The Salt Road');

  await page.reload();
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('The Salt Road');
  expect(errors).toEqual([]);
});

test('a new game asks before it replaces one with stars', async ({ page }) => {
  await open(page, veteran());
  const stars = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('saltlight')!).campaign.stars).length);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Calm/ }).tap();
  await expect(page.locator('p.lead')).toContainText('11 missions, 22 stars');
  await page.getByRole('button', { name: 'Keep my game' }).tap();
  expect(await stars()).toBe(11);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Calm/ }).tap();
  await page.getByRole('button', { name: 'Start again' }).tap();
  expect(await stars()).toBe(0);
});

test('salvage is spent in the camp', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await page.getByRole('button', { name: /^Treat/ }).tap();
  await expect(page.locator('.health')).toContainText('7 of 7');
  await page.getByRole('button', { name: 'Get Long hook' }).tap();
  await expect(page.locator('.purse')).toContainText('5');
  // A slip of the finger costs nothing.
  await page.getByRole('button', { name: 'Give Long hook back' }).tap();
  await expect(page.locator('.purse')).toContainText('8');
  await page.getByRole('button', { name: 'Get Long hook' }).tap();
  await page.getByRole('button', { name: /^Rook/ }).tap();
  await page.getByRole('button', { name: /^Mara/ }).tap();
  // Also after a look at what the others could have had.
  await expect(page.getByRole('button', { name: 'Give Long hook back' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to the chart' }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  // Once they have left the camp it is one of the things that Mara has.
  await expect(page.locator('.owned')).toContainText('Long hook');
  // What it does can still be read.
  await expect(page.locator('.owned [open]')).toHaveCount(0);
  await page.locator('.owned summary').first().tap();
  await expect(page.locator('.owned [open]')).toContainText('New attack');
  await expect(page.getByRole('button', { name: /Long hook/ })).toHaveCount(0);
});

for (const [width, height] of [[320, 568], [412, 865], [740, 360]] as const) {
  test(`the board stays where it is through a whole turn, whatever the panel says, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, veteran());
    await go(page, 'The Cisterns');
    const seen = await page.evaluate(() => {
      const play = window.app.play! as unknown as { battle: Battle; tell: () => void; looked: number | null; lesson: string | null; refresh: () => void; settle: () => void; select: (id: number) => void; choose: (attack: AttackId) => void; screen: (cell: { x: number; y: number }) => { x: number; y: number } };
      const { battle } = play;
      const places: string[] = [];
      let [most, low] = [0, Infinity];
      const look = (): void => {
        const [one, two] = [play.screen({ x: 0, y: 0 }), play.screen({ x: battle.w - 1, y: battle.h - 1 })];
        places.push([one.x, one.y, two.x, two.y].map((n) => n.toFixed(1)).join());
        const [text, box, panel] = [document.querySelector('.hint p'), document.querySelector('.hint')!, document.querySelector('.panel')!];
        most = Math.max(most, box.getBoundingClientRect().height);
        // On a phone that lies the panel is beside the board.
        if (panel.getBoundingClientRect().left < innerWidth * 0.4) low = Math.min(low, panel.getBoundingClientRect().top - two.y);
        if (text && text.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom + 1) places.push('the words run over');
      };
      play.settle();
      play.refresh();
      look();
      for (const unit of battle.units.filter(({ side }) => side === 'crew')) {
        play.select(unit.id);
        look();
        for (const attack of unit.attacks) { play.choose(attack); look(); play.settle(); }
      }
      for (const foe of battle.units.filter(({ side }) => side === 'foe')) {
        play.settle();
        play.looked = foe.id;
        play.refresh();
        look();
        play.tell();
        look();
      }
      // Longer than anything there is, and in letters larger than here.
      play.settle();
      for (const [length, size] of [[60, 14], [400, 14], [400, 20]] as const) {
        document.querySelector<HTMLElement>('.hud')!.style.setProperty('font-size', `${size}px`);
        play.lesson = 'word '.repeat(length / 5);
        play.refresh();
        look();
      }
      return { places: [...new Set(places)], most, low };
    });
    expect(seen.places).toHaveLength(1);
    expect(seen.low).toBeGreaterThan(8);
  });
}

for (const [name, width, height] of [['a small phone', 320, 568], ['a phone on its side', 740, 360], ['a computer', 1280, 800]] as const) {
  test(`everything fits on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, veteran());
    // The tallest board, everybody with three attacks.
    await go(page, 'The Cisterns');
    const layout = await page.evaluate(() => {
      const panel = document.querySelector('.panel')!.getBoundingClientRect();
      const play = window.app.play!;
      const { w, h } = play.battle;
      const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => play.screen({ x: x!, y: y! }));
      const buttons = [...document.querySelectorAll<HTMLElement>('.hud button')].filter((button) => button.getClientRects().length > 0).map((button) => ({ name: button.textContent, box: button.getBoundingClientRect(), cut: [...button.querySelectorAll<HTMLElement>('b, small, span')].some((text) => text.getBoundingClientRect().right > button.getBoundingClientRect().right + 1) }));
      return { panel: { left: panel.left, top: panel.top }, corners, buttons: buttons.map(({ name: text, box, cut }) => ({ text, cut, left: box.left, right: box.right, top: box.top, bottom: box.bottom })) };
    });
    for (const corner of layout.corners) {
      expect(corner.x).toBeGreaterThan(0);
      expect(corner.x).toBeLessThan(width);
      expect(corner.y).toBeGreaterThan(0);
      expect(corner.y < layout.panel.top || corner.x < layout.panel.left).toBe(true);
    }
    for (const button of layout.buttons) {
      expect(button.left, button.text!).toBeGreaterThanOrEqual(0);
      expect(button.right, button.text!).toBeLessThanOrEqual(width);
      expect(button.bottom, button.text!).toBeLessThanOrEqual(height);
      // Big enough for a finger.
      expect(button.bottom - button.top, button.text!).toBeGreaterThanOrEqual(44);
      expect(button.right - button.left, button.text!).toBeGreaterThanOrEqual(39);
      expect(button.cut, `${button.text} is cut`).toBe(false);
    }
  });
}

test('the night watch ends with a result and keeps the best one', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ watch: 1 }));
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  await page.evaluate(() => {
    const play = window.app.play!;
    const [mara] = play.battle.units.filter(({ kind }) => kind === 'mara');
    const shuck = { ...mara!, id: 999, side: 'foe' as const, kind: 'shuck' as const, x: mara!.x, y: mara!.y - 1, hp: 3, maxHp: 3, facing: 2 as const, attacks: ['pinch' as const], intents: [{ attack: 'pinch' as const, aim: { dir: 2 as const } }] };
    play.battle = { ...play.battle, turn: 6, marks: [], units: [{ ...mara!, hp: 1 }, shuck] };
    play.view.show(play.battle);
    play.refresh();
  });
  // Ending the turn would cost a life, so the game asks once.
  await page.getByRole('button', { name: 'End turn' }).tap();
  await expect(page.locator('.hint')).toContainText('Mara has not struck yet, and will fall. End the turn anyway?');
  await page.getByRole('button', { name: 'End', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Your longest watch' })).toBeVisible();
  // One turn can be taken back, also the one that lost everything.
  await expect(page.locator('.fell')).toContainText(/Mara, turn 6: Shuck, \d+ damage/);
  await page.getByRole('group', { name: 'Take back' }).getByRole('button').last().tap();
  await settled(page);
  await expect(page.locator('.screens.open')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Take back a turn/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Leave' }).tap();
  await page.getByRole('button', { name: 'Leave, it can wait' }).tap();
  await expect(page.getByRole('button', { name: /^Another place/ })).toContainText('Best: 5 turns');
  expect(errors).toEqual([]);
});

test('a battle goes on after the page was closed', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await newGame(page);
  await endTurn(page);
  await settled(page);
  const before = await page.evaluate(() => JSON.stringify(window.app.play!.battle));
  await page.reload();
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('Landfall, turn 2');
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  expect(await page.evaluate(() => JSON.stringify(window.app.play!.battle))).toBe(before);

  // Whoever leaves is asked once, and the battle can wait.
  const leave = async (): Promise<void> => {
    await page.getByRole('button', { name: 'Pause' }).tap();
    await page.getByRole('button', { name: 'Leave' }).tap();
    await expect(page.getByRole('heading', { name: 'Leave the battle?' })).toBeVisible();
  };
  await leave();
  await page.getByRole('button', { name: 'Leave, the battle waits' }).tap();
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('Landfall, turn 2');
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  expect(await page.evaluate(() => JSON.stringify(window.app.play!.battle))).toBe(before);
  // Given up on purpose it is gone.
  await leave();
  await page.getByRole('button', { name: /^Give the battle up/ }).tap();
  await expect(page.locator('.screens.chart, .chart').first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Continue/ })).not.toContainText('turn');
  expect(errors).toEqual([]);
});

test('a new creature is introduced once', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Causeway');
  await expect(page.locator('.hint')).toContainText('New: Hullback.');
  await endTurn(page);
  await settled(page);
  await expect(page.locator('.hint')).not.toContainText('Hullback');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign.met)).toContain('hullback');
});

test('the story ends with the lamp burning', async ({ page }) => {
  test.slow();
  const errors = watch(page);
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await page.getByRole('button', { name: 'Skip' }).tap();
  await settled(page);
  await page.evaluate(() => {
    const play = window.app.play!;
    play.battle = { ...play.battle, marks: [], units: play.battle.units.map((one) => (one.kind === 'undertow' ? { ...one, hp: 1, x: 2, y: 6, intents: [] } : one)) };
    play.view.show(play.battle);
    play.refresh();
  });
  await page.getByRole('button', { name: /^Rook/ }).tap();
  await tapCell(page, 2, 7);
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  // The longest scene of the game, and CI draws it without a graphics card.
  await expect(page.getByRole('heading', { name: 'The Great Lamp' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Go on' }).tap();
  await expect(page.locator('.tell')).toContainText('The lens turned once');
  await page.locator('.tell').tap();
  await expect(page.locator('.tell')).toContainText('somebody sneezed');
  await page.locator('.tell').tap();
  await expect(page.locator('.say')).toContainText('Count it');
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.locator('p.lead')).toHaveText('The light is burning. The sea has gone out.');
  expect(errors).toEqual([]);
});

test('a turn can be played with the keyboard alone', async ({ page }) => {
  await open(page);
  await newGame(page);
  const start = await unit(page, 'mara');
  await page.keyboard.press('1');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press(' ');
  await settled(page);
  expect(await unit(page, 'mara')).toMatchObject({ x: start.x - 1, y: start.y - 1 });
  await page.keyboard.press('2');
  // He has walked already, or he would walk to that cell instead of shooting at nobody.
  await page.evaluate(() => { window.app.play!.battle.units.find(({ kind }) => kind === 'rook')!.moved = true; });
  await page.keyboard.press('q');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press(' ');
  await expect(page.locator('.hint')).toContainText('Rivet gun:');
  await page.keyboard.press('Enter');
  await settled(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('.goal')).toContainText('Turn 2');
});

test('a browser that cannot draw says so', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.locator('p.lead')).toContainText('needs WebGL 2');
});

/** One blow from winning Landfall. */
const nearlyWon = async (page: Page): Promise<void> => {
  await open(page);
  await newGame(page);
  await lastBlow(page);
};

test('a win counts from the last blow, not from the last picture', async ({ page }) => {
  await nearlyWon(page);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('The Salt Road');
});

test('a battle that was left does not come back', async ({ page }) => {
  await nearlyWon(page);
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Start this mission again' }).tap();
  await page.waitForTimeout(2500);
  await expect(page.locator('.screens.open')).toHaveCount(0);
  await expect(page.locator('.goal')).toContainText('Turn 1');
});

test('a night watch and a mission are kept side by side', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Raking Floors');
  await page.reload();
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('The Raking Floors, turn 1');
  await expect(page.getByRole('button', { name: /^Night watch/ })).toContainText('Go on, turn 1');
});

test('a deadly end of turn asks also while an attack is being aimed', async ({ page }) => {
  await open(page);
  await newGame(page);
  await page.evaluate(() => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const shuck = play.battle.units.find(({ kind }) => kind === 'shuck')!;
    play.battle = { ...play.battle, units: [...play.battle.units.filter(({ side }) => side === 'crew').map((one) => (one.kind === 'mara' ? { ...one, hp: 1 } : one)), { ...shuck, x: mara.x, y: mara.y - 1, intents: [{ attack: 'pinch', aim: { dir: 2 } }] }] };
    play.view.show(play.battle);
    play.refresh();
  });
  const mara = await unit(page, 'mara');
  await tapCell(page, mara.x, mara.y - 1);
  await expect(page.locator('.hint')).toContainText('Boat hook:');
  await page.getByRole('button', { name: 'End turn' }).tap();
  await expect(page.locator('.hint')).toContainText('Mara has not struck yet, and will fall.');
});

test('a finger on the head of a creature means the creature, not the cell behind it', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await open(page, veteran({ met: ['drudge', 'shuck'] }));
  await go(page, 'The Salt Road');
  const wrong = await page.evaluate(() => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const drudge = play.battle.units.find(({ kind }) => kind === 'drudge')!;
    // Two cells away with free ground all around: every cell behind it can be walked to.
    play.battle = { ...play.battle, terrain: play.battle.terrain.map(() => 'floor'), props: [], marks: [], units: [{ ...mara, x: 3, y: 6, move: 5 }, { ...drudge, x: 3, y: 4, intents: [] }] };
    play.view.show(play.battle);
    play.refresh();
    const foot = play.screen({ x: 3, y: 4 });
    const head = play.view.head(drudge.id)!;
    const missed: (number | string)[] = [];
    let tried = 0;
    for (const k of [0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) {
      const [x, y] = [foot.x + (head.x - foot.x) * k, foot.y + (head.y - foot.y) * k];
      // In the middle of the cell behind it as well, as long as something of the creature is drawn there.
      if (play.view.drawnAt(x, y, 0)?.id !== drudge.id) continue;
      tried += 1;
      play.select(mara.id);
      play.tap(x, y);
      if (play.busy || !document.querySelector('.hint')!.textContent!.includes('Drudge')) missed.push(k);
      play.cancel();
      play.cancel();
    }
    return tried > 2 ? missed : ['nothing was tried'];
  });
  expect(wrong).toEqual([]);
});

test('a finger on the ground of a blue cell walks there, whatever stands in front of it', async ({ page }) => {
  await open(page, veteran({ met: ['drudge', 'shuck'] }));
  await go(page, 'The Salt Road');
  const wrong = await page.evaluate(() => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const drudge = play.battle.units.find(({ kind }) => kind === 'drudge')!;
    // Mara stands beside a dark lamp, and a creature in front of other free cells.
    play.battle = { ...play.battle, terrain: play.battle.terrain.map(() => 'floor'), marks: [], props: [{ id: 900, kind: 'lamp', x: 2, y: 5, lit: false }], units: [{ ...mara, x: 3, y: 5, move: 5 }, { ...drudge, x: 4, y: 4, intents: [] }] };
    play.view.show(play.battle);
    play.refresh();
    const sent: string[] = [];
    play.send = async (command) => { sent.push(JSON.stringify(command)); };
    const cell = play.screen({ x: 1, y: 4 }).x - play.screen({ x: 0, y: 4 }).x;
    const missed: string[] = [];
    // The middle of the cell behind the lamp, and free ground on both sides of what stands there.
    for (const [x, y, aside] of [[2, 4, 0], [2, 4, 0.42], [2, 4, -0.42], [4, 3, 0.44], [4, 3, -0.44]] as const) {
      play.select(mara.id);
      const place = play.screen({ x, y });
      play.tap(place.x + aside * cell, place.y);
      if (sent.pop() !== JSON.stringify({ do: 'move', id: mara.id, to: { x, y } })) missed.push(`${x},${y} ${aside}`);
      play.cancel();
      play.cancel();
    }
    return missed;
  });
  expect(wrong).toEqual([]);
});

for (const [width, height] of [[412, 865], [320, 568]] as const) {
  test(`whatever is drawn of a creature means the creature, and the cell behind it can be walked to all the same, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, veteran({ met: ['drudge', 'shuck', 'gaff', 'murk', 'tender'] }));
    await go(page, 'The Salt Road');
    const found = await page.evaluate(async () => {
      const play = window.app.play!;
      const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
      const drudge = play.battle.units.find(({ kind }) => kind === 'drudge')!;
      const sent: string[] = [];
      play.send = async (command) => { sent.push(command.do === 'move' ? `${command.to.x},${command.to.y}` : command.do); };
      const said = [];
      for (const kind of ['gaff', 'murk', 'drudge', 'tender'] as const) {
        play.battle = { ...play.battle, terrain: play.battle.terrain.map(() => 'floor'), props: [], marks: [], units: [{ ...mara, x: 1, y: 6, move: 5 }, { ...drudge, kind, id: 950, x: 3, y: 6, intents: [] }] };
        play.view.show(play.battle);
        // Its picture has to be there.
        while (play.view.drawnAt(play.screen({ x: 3, y: 6 }).x, play.screen({ x: 3, y: 6 }).y - 6, 0)?.id !== 950) await new Promise((done) => setTimeout(done, 50));
        const [middle, side] = [play.screen({ x: 3, y: 5 }), play.screen({ x: 4, y: 5 })];
        const cell = side.x - middle.x;
        const result = { kind, fair: play.view.fair({ x: 3, y: 5 }), body: 0, wrong: 0, walks: 0, button: 0 };
        for (let dx = -0.48; dx < 0.5; dx += 0.08) for (let dy = -0.4; dy < 0.45; dy += 0.08) {
          const [x, y] = [middle.x + dx * cell, middle.y + dy * cell];
          play.select(mara.id);
          const drawn = play.view.drawnAt(x, y, 0)?.id === 950;
          play.tap(x, y);
          const walked = sent.pop() === '3,5';
          const card = document.querySelector('.hint')!.textContent!.toLowerCase().includes(kind);
          if (drawn) result.body += 1;
          if (drawn && (walked || !card)) result.wrong += 1;
          if (walked) result.walks += 1;
          const behind = document.querySelector<HTMLElement>('.hint .behind');
          if (behind) {
            behind.click();
            if (sent.pop() === '3,5') result.button += 1;
          }
        }
        said.push(result);
      }
      return said;
    });
    for (const { kind, fair, body, wrong, walks, button } of found) {
      expect(wrong, kind).toBe(0);
      // One of the two ways there is always there.
      expect(walks + button, kind).toBeGreaterThan(0);
      // Where a finger does not get to the ground there is the button.
      if (!fair) expect(button, kind).toBeGreaterThan(0);
      if (kind === 'gaff' || kind === 'tender') expect(body, kind).toBeGreaterThan(3);
    }
    // Otherwise that would say nothing.
    if (width === 320) expect(found.some(({ fair }) => !fair)).toBe(true);
  });
}

test('the signs of those who stand still stay where they are while somebody walks past', async ({ page }) => {
  await open(page, veteran({ met: ['drudge', 'shuck', 'wheeze'] }));
  await go(page, 'The Salt Road');
  const jumps = await page.evaluate(async () => {
    const play = window.app.play!;
    const [mara, rook] = ['mara', 'rook'].map((kind) => play.battle.units.find((one) => one.kind === kind)!);
    const shuck = play.battle.units.find(({ kind }) => kind === 'shuck')!;
    const kinds = ['shuck', 'drudge', 'angler', 'burr', 'gaff', 'wheeze', 'hullback', 'brood', 'murk', 'tender'] as const;
    const cells = [[1, 3], [3, 3], [5, 3], [1, 5], [3, 5], [5, 5], [0, 4], [6, 4], [2, 6], [4, 6]] as const;
    const { shown } = play.hud as unknown as { shown: Map<number, { tags: { spot?: number }[] }> };
    let jumps = 0;
    for (let round = 0; round < 4; round++) {
      const others = cells.map(([x, y], i) => ({ ...shuck, id: 700 + round * 20 + i, kind: kinds[(i + round) % 10]!, x, y, hp: 3, maxHp: 5, intents: [{ attack: 'pinch' as const, aim: { dir: 0 as const } }] }));
      play.battle = { ...play.battle, terrain: play.battle.terrain.map(() => 'floor'), props: [], marks: [], units: [{ ...mara!, x: 1, y: 4, move: 4, hp: 4 }, { ...rook!, x: 3, y: 7, hp: 3 }, ...others] };
      play.view.show(play.battle);
      play.select(mara!.id);
      const places = (): (number | undefined)[] => others.flatMap(({ id }) => shown.get(id)?.tags.map(({ spot }) => spot) ?? []);
      await new Promise((done) => setTimeout(done, 400));
      const walk = play.send({ do: 'move', id: mara!.id, to: { x: 5, y: 4 } });
      const { at } = play.view.units.get(mara!.id)!;
      const near = (x: number): boolean => Math.abs(at.x - x) < 0.5;
      // From the first step to the last one. When all of them rest everybody may look for a better place.
      while (near(1)) await new Promise(requestAnimationFrame);
      let before = places();
      while (!near(5)) {
        await new Promise(requestAnimationFrame);
        const now = places();
        jumps += now.filter((spot, i) => spot !== before[i]).length;
        before = now;
      }
      await walk;
    }
    return jumps;
  });
  expect(jumps).toBe(0);
});

test('signs go while blows fall, and come back when everything rests', async ({ page }) => {
  await open(page, veteran({ met: ['drudge', 'shuck'] }));
  await go(page, 'The Salt Road');
  const seen = () => page.evaluate(() => [...document.querySelectorAll('.label')].filter((label) => label.childElementCount > 0).map((label) => getComputedStyle(label).opacity));
  expect(new Set(await seen())).toEqual(new Set(['1']));
  const [during, walking] = await page.evaluate(async () => {
    const play = window.app.play!;
    const look = async (): Promise<string[]> => {
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      return [...document.querySelectorAll('.label')].map((label) => getComputedStyle(label).opacity);
    };
    const blow = play.send({ do: 'end' });
    const first = await look();
    await blow;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const walk = play.send({ do: 'move', id: mara.id, to: { x: mara.x, y: mara.y - 1 } });
    const second = await look();
    await walk;
    return [first, second];
  });
  expect(new Set(during)).toEqual(new Set(['0']));
  expect(new Set(walking)).toEqual(new Set(['1']));
  await settled(page);
  expect(new Set(await seen())).toEqual(new Set(['1']));
});

test('whoever stands behind a great creature is seen through it', async ({ page }) => {
  await open(page, veteran({ met: ['toll', 'shuck'] }));
  await go(page, 'The Drowned Chapel');
  const through = (y: number) => page.evaluate(async (row) => {
    const play = window.app.play!;
    const toll = play.battle.units.find(({ size }) => size === 2)!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    play.battle = { ...play.battle, props: [], marks: [], units: [{ ...toll, kind: 'undertow', id: 700 + row, x: 2, y: 4, intents: [] }, { ...toll, kind: 'shuck', id: 800 + row, x: 2, y: row, size: 1, hp: 3, maxHp: 3, intents: [] }, mara] };
    play.view.show(play.battle);
    play.refresh();
    // It comes with the frames, and a slow machine has few of them.
    const until = performance.now() + 1500;
    for (let frames = 0; frames < 30 || performance.now() < until; frames++) await new Promise(requestAnimationFrame);
    return play.view.units.get(800 + row)!.through;
  }, y);
  expect(await through(3)).toBeGreaterThan(0.9);
  expect(await through(1)).toBeLessThan(0.1);
});

test('things are explained once, when they first appear', async ({ page }) => {
  await open(page);
  await newGame(page);
  const hint = page.locator('.hint');
  await expect(hint).toContainText('Tap a blue cell to walk');
  await tapCell(page, 1, 6);
  await settled(page);
  await expect(hint).not.toContainText('Tap a blue cell to walk.');
  const learned = () => page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign.learned as string[]);
  expect(await learned()).toContain('walk');
  await endTurn(page);
  await settled(page);
  await tapCell(page, 1, 5);
  await settled(page);
  const all = await learned();
  expect(new Set(all).size).toBe(all.length);
  expect(all).toContain('crate');
});

test('the first red cells are explained before the creature that made them', async ({ page }) => {
  await open(page);
  await newGame(page);
  const hint = page.locator('.hint');
  for (let turn = 1; turn < 4 && !(await page.evaluate(() => { const { play } = window.app; return [...(play as unknown as { foresee: () => Map<number, unknown> }).foresee().keys()].some((id) => play!.battle.units.find((one) => one.id === id)?.side === 'crew'); })); turn += 1) {
    await endTurn(page);
    await settled(page);
  }
  await expect(hint).toContainText('Red cells are hit when you end the turn.');
  // Whoever has read about a creature by themselves is not told again.
  await page.evaluate(() => { const play = window.app.play!; const { x, y } = play.battle.units.find(({ side }) => side === 'foe')!; const place = play.screen({ x, y }); play.tap(place.x, place.y); });
  await expect(hint).toContainText('Pinches whatever is next to it.');
  await endTurn(page);
  await settled(page);
  await expect(hint).not.toContainText('New: Shuck');
});

test('an arrow in front of everything points at the creature an explanation is about, until something else is done', async ({ page }) => {
  await open(page, veteran({ learned: 'walk red crate dark ring back lampout lamp barrel tide brine gaff idea'.split(' '), met: ['shuck', 'wheeze', 'drudge', 'wickeater', 'angler', 'gaff', 'burr'] }));
  await go(page, 'The Salt Road');
  const { foe: shore, mara } = await waterside(page);
  await page.evaluate(([place, behind]) => {
    const play = window.app.play! as unknown as { battle: Battle; view: { show: (battle: Battle) => void }; teach: () => void; refresh: () => void; tip: string | null };
    const { battle } = play;
    const foe = battle.units.find(({ kind }) => kind === 'shuck')!;
    play.battle = { ...battle, units: [...battle.units.filter(({ side }) => side === 'crew').map((one) => (one.kind === 'mara' ? { ...one, ...behind } : one)), { ...foe, ...place, intents: [] }] };
    play.view.show(play.battle);
    play.tip = null;
    play.teach();
    play.refresh();
  }, [shore, mara] as const);
  await expect(page.locator('.hint')).toContainText('The creature the arrow points at stands next to the water.');
  const arrow = page.locator('.label .points');
  await expect(arrow).toHaveCount(1, { timeout: 60_000 });
  // Its tip is on the creature: less than a cell away from the middle of the body.
  await expect.poll(() => page.evaluate((cell) => {
    const play = window.app.play!;
    const { x, y } = document.querySelector('.label .points')!.getBoundingClientRect();
    const [foot, next] = [play.screen(cell), play.screen({ x: cell.x, y: cell.y + 1 })];
    return Math.hypot(x - foot.x, y - foot.y) / Math.abs(next.y - foot.y);
  }, shore), { timeout: 60_000 }).toBeLessThan(2.2);
  await page.evaluate(() => window.app.play!.choose('hook'));
  await expect(arrow).toHaveCount(0, { timeout: 60_000 });
});

test('a win because nobody was left says so, and a first watch says what it is about', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await expect(page.locator('p.lead')).toHaveText('Creatures keep coming, all night. How many turns can you hold?');
  await page.getByRole('button', { name: 'Back', exact: true }).tap();
  await go(page, 'The Salt Road');
  await page.evaluate(() => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const shuck = play.battle.units.find(({ kind }) => kind === 'shuck')!;
    play.battle = { ...play.battle, waves: {}, marks: [], units: [...play.battle.units.filter(({ side }) => side === 'crew'), { ...shuck, x: mara.x, y: mara.y - 1, hp: 1, intents: [] }] };
    play.view.show(play.battle);
    play.refresh();
  });
  const mara = await unit(page, 'mara');
  await tapCell(page, mara.x, mara.y - 1);
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'The Salt Road' })).toBeVisible();
  await expect(page.locator('.rest')).toHaveText('Nobody was left to fight, so the crew did the rest by themselves.');
});

test('a tap on the ground says what is there', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Boiler House');
  const place = await page.evaluate(() => window.app.play!.battle.props.find(({ kind }) => kind === 'barrel')!);
  await tapCell(page, place.x, place.y);
  await expect(page.locator('.hint')).toContainText('Barrel.');
});

test('a page closed during the conversation starts with the conversation again', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Continue/ })).not.toContainText('turn');
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^1\. Landfall/ }).tap();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
});

test('a closed mission on the chart says which one comes first', async ({ page }) => {
  await open(page, veteran({ stars: { landfall: 3, road: 2 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  const closed = page.locator('.spot[data-value=toll]');
  await expect(closed).toHaveAttribute('aria-disabled', 'true');
  // Phones with wider letters than this computer has.
  await page.addStyleTag({ content: '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
  const before = await page.locator('.isle').boundingBox();
  await closed.tap({ force: true });
  await expect(page.locator('.about')).toContainText('Mission 3 comes first.');
  await expect(page.locator('.about')).toContainText('The Infirmary');
  // The chart does not move under the finger.
  expect(await page.locator('.isle').boundingBox()).toEqual(before);
  await page.locator('.spot[data-value=road]').tap();
  await expect(page.locator('.about')).not.toContainText('comes first');
});

test('a mission that was begun before starts at once, and its talk is in the notebook', async ({ page }) => {
  await open(page);
  await newGame(page);
  // Lost at once.
  await page.evaluate(async () => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const foe = play.battle.units.find(({ side }) => side === 'foe')!;
    play.battle = { ...play.battle, marks: [], units: [{ ...mara, hp: 1, x: 3, y: 5 }, { ...foe, kind: 'shuck', attacks: ['pinch'], x: 2, y: 5, intents: [{ attack: 'pinch', aim: { dir: 1 } }] }] };
    await play.send({ do: 'end' });
  });
  await page.getByRole('button', { name: 'Leave' }).tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await settled(page);
  await expect(page.locator('.screens.open')).toHaveCount(0);
  expect(await page.evaluate(() => window.app.play!.battle.turn)).toBe(1);
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Leave' }).tap();
  await page.getByRole('button', { name: 'Notes' }).tap();
  await page.getByRole('button', { name: 'Landfall' }).tap();
  await expect(page.locator('.tell')).toContainText('For ninety years');
  // Through all of it: what comes after the battle is not given away.
  while ((await page.locator('.paper').count()) === 0) {
    await expect(page.locator('.page')).not.toContainText('It broke like crockery');
    await page.locator('[data-go=next]').tap();
  }
});

test('a battle from an older version counts as begun once it goes on', async ({ page }) => {
  await open(page);
  await newGame(page);
  // Older versions did not write down which missions have been begun.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('saltlight')!);
    saved.campaign.learned = saved.campaign.learned.filter((id: string) => !id.startsWith('begun-'));
    localStorage.setItem('saltlight', JSON.stringify(saved));
  });
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Leave' }).tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await settled(page);
  await expect(page.locator('.screens.open')).toHaveCount(0);
});

test('an explanation waits while a new creature is introduced', async ({ page }) => {
  await open(page, veteran({ learned: ['walk'] }));
  await go(page, 'The Boiler House');
  await expect(page.locator('.hint')).toContainText('New: ');
  // The chart has said what the title page has, and that is all.
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('saltlight')!).campaign.learned as string[]).filter((id) => !id.startsWith('opened-')))).toEqual(['walk']);
});

test('the back button of the phone goes one step back, and never out of a battle', async ({ page }) => {
  await open(page, veteran({ met: ['hullback', 'burr', 'angler', 'shuck', 'wheeze', 'drudge'] }));
  const back = () => page.evaluate(() => history.back());
  // From the camp to the chart, and to the title.
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await back();
  await expect(page.getByRole('heading', { name: 'Varn Skerry' })).toBeVisible();
  await back();
  await expect(page.getByRole('heading', { name: 'Saltlight' })).toBeVisible();

  // Out of the conversation before a mission nobody has begun yet.
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^\d+\. The Great Lamp/ }).tap();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  await back();
  await expect(page.getByRole('heading', { name: 'Varn Skerry' })).toBeVisible();

  // In a battle: first the chosen attack, then the pause, then back to the battle.
  await page.getByRole('button', { name: /^\d+\. The Causeway/ }).tap();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await settled(page);
  await page.getByRole('button', { name: /^Boat hook/ }).tap();
  await expect(page.locator('.hint')).toContainText('Boat hook');
  await back();
  await expect(page.locator('.hint')).not.toContainText('Boat hook');
  await expect(page.getByRole('heading', { name: 'Paused' })).toHaveCount(0);
  await back();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await back();
  await expect(page.getByRole('heading', { name: 'Paused' })).toHaveCount(0);
  expect(await page.evaluate(() => window.app.play!.busy)).toBe(false);
});

test('a long press opens no menu of the browser', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Causeway');
  const opens = await page.evaluate(() => [...document.querySelectorAll('canvas, .hud button')].map((one) => one.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))));
  expect(opens.length).toBeGreaterThan(5);
  expect(opens).not.toContain(true);
});

test('the chart remembers the chosen mission after a visit to the camp', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^On the way: The Lamp Store/ }).tap();
  await expect(page.locator('.about')).toContainText('The Lamp Store');
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await page.getByRole('button', { name: 'Back to the chart' }).tap();
  await expect(page.locator('.about')).toContainText('The Lamp Store');
});

test('a lamp is lit by a tap on its head, and an attack that does not reach says so', async ({ page }) => {
  await open(page, veteran({ met: ['shuck', 'wheeze', 'drudge', 'wickeater', 'burr'] }));
  await go(page, 'The Boiler House');
  // Mara stands below a dark lamp. Rook has a creature too far away for the welder, but not for the rivets.
  const head = await page.evaluate(() => {
    const play = window.app.play!;
    const battle = structuredClone(play.battle);
    const [mara, rook] = ['mara', 'rook'].map((kind) => battle.units.find((unit) => unit.kind === kind)!);
    const foe = battle.units.find((unit) => unit.side === 'foe')!;
    battle.terrain = battle.terrain.map(() => 'floor');
    battle.marks = [];
    battle.units = [mara!, rook!, foe];
    battle.props = [{ id: 900, kind: 'lamp', x: 1, y: 4, lit: false }];
    Object.assign(mara!, { x: 1, y: 5 });
    Object.assign(rook!, { x: 5, y: 7 });
    Object.assign(foe, { x: 5, y: 3, intents: [] });
    play.battle = battle;
    play.view.show(battle);
    play.select(mara!.id);
    const foot = play.screen({ x: 1, y: 4 });
    const behind = play.screen({ x: 1, y: 3 });
    return { x: foot.x + (behind.x - foot.x) * 0.75, y: foot.y + (behind.y - foot.y) * 0.75 };
  });
  // Mara's own head stands in front of that cell. She is chosen already, so it is the lamp that is meant.
  const lamps = await page.evaluate(() => {
    const play = window.app.play!;
    return [0, 0.15, 0.3, 0.42].map((k) => {
      // The board may give way to a longer text.
      const [foot, near] = [play.screen({ x: 1, y: 4 }), play.screen({ x: 1, y: 5 })];
      const [x, y] = [foot.x + (near.x - foot.x) * k, foot.y + (near.y - foot.y) * k];
      const behind = play.view.drawnAt(x, y)?.kind;
      play.tap(x, y);
      const lit = document.querySelector('.hint')!.textContent!.includes('Light the lamp?');
      play.cancel();
      return { lit, behind };
    });
  });
  expect(lamps.map(({ lit }) => lit)).toEqual([true, true, true, true]);
  expect(lamps.map(({ behind }) => behind)).toContain('mara');
  await page.touchscreen.tap(head.x, head.y);
  await expect(page.locator('.hint')).toContainText('Light the lamp?');
  await page.getByRole('button', { name: 'Cancel' }).tap();

  await page.getByRole('button', { name: /^Rook,/ }).tap();
  await page.getByRole('button', { name: /^Arc welder/ }).tap();
  await tapCell(page, 5, 3);
  await expect(page.locator('.hint')).toContainText('Arc welder does not reach here. Rivet gun instead:');
});

test('a lamp is lit by a tap on the middle of its cell, whoever stands below it with their head in front of it', async ({ page }) => {
  await open(page, veteran({ met: ['shuck', 'wheeze', 'drudge', 'wickeater', 'burr'] }));
  await go(page, 'The Boiler House');
  let covered = 0;
  for (const [width, height] of [[320, 568], [390, 844], [740, 360]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    for (const who of ['mara', 'rook', 'juno']) {
      const seen = await page.evaluate((kind) => {
        const play = window.app.play!;
        const battle = structuredClone(play.battle);
        const one = battle.units.find((unit) => unit.kind === kind)!;
        battle.terrain = battle.terrain.map(() => 'floor');
        battle.marks = [];
        battle.props = [{ id: 900, kind: 'lamp', x: 2, y: 4, lit: false }];
        for (const [i, unit] of battle.units.entries()) Object.assign(unit, { x: i % 7, y: i < 7 ? 0 : 1, intents: [] });
        Object.assign(one, { x: 2, y: 5, acted: false, moved: false });
        play.battle = battle;
        play.view.show(battle);
        play.select(one.id);
        const at = play.screen({ x: 2, y: 4 });
        const head = play.view.drawnAt(at.x, at.y)?.kind;
        play.tap(at.x, at.y);
        const lit = document.querySelector('.hint')!.textContent!.includes('Light the lamp?');
        play.cancel();
        return { head, lit };
      }, who);
      expect(seen.lit, `${who} at ${width}, behind ${seen.head}`).toBe(true);
      if (seen.head === who) covered += 1;
    }
  }
  // Otherwise this would say nothing.
  expect(covered).toBeGreaterThan(0);
});

test('an empty turn asks first, and a target out of reach keeps the attack in hand', async ({ page }) => {
  await open(page, veteran({ met: ['shuck', 'wheeze', 'drudge', 'angler', 'burr', 'hullback', 'toll'] }));
  await go(page, 'The Drowned Chapel');
  await page.getByRole('button', { name: 'End turn' }).tap();
  await expect(page.locator('.hint')).toContainText('End the turn anyway?');
  await page.getByRole('button', { name: 'Cancel' }).tap();
  expect(await page.evaluate(() => window.app.play!.battle.turn)).toBe(1);

  // Without harpoons nothing of hers reaches that far.
  await page.evaluate(() => {
    const play = window.app.play!;
    play.battle = structuredClone(play.battle);
    play.battle.units.find((one) => one.kind === 'mara')!.charges.harpoon = 0;
  });
  await page.getByRole('button', { name: /^Mara,/ }).tap();
  await page.getByRole('button', { name: /^Boat hook/ }).tap();
  const toll = (await unit(page, 'toll'))!;
  await tapCell(page, toll.x, toll.y);
  await expect(page.locator('.hint')).toContainText('Boat hook only hits the next cell.');
  await expect(page.getByRole('button', { name: /^Boat hook/ })).toHaveAttribute('aria-pressed', 'true');
});

test('the game does not say that everybody is done while somebody can still get out of the way', async ({ page }) => {
  await open(page);
  await newGame(page);
  const now = (moved: boolean): Promise<void> => page.evaluate((all) => {
    const play = window.app.play!;
    // Nothing to explain, so that the usual advice shows.
    const inner = play as unknown as { lesson: string | null; options: object };
    Object.assign(inner, { lesson: null, options: { ...inner.options, tips: {} } });
    play.battle = structuredClone(play.battle);
    for (const one of play.battle.units) if (one.side === 'crew') Object.assign(one, { acted: true, moved: all || one.kind !== 'mara' });
    const mara = play.battle.units.find((one) => one.kind === 'mara')!;
    // A creature right behind her that means to hit her.
    const foe = play.battle.units.find((one) => one.side === 'foe')!;
    Object.assign(foe, { x: mara.x, y: mara.y - 1, intents: [{ attack: 'pinch', aim: { dir: 2 } }] });
    play.refresh();
    play.select(play.battle.units.find((one) => one.kind === 'rook')!.id);
  }, moved);
  await now(false);
  await expect(page.locator('.hint')).toContainText('Mara can still walk out of the way.');
  await expect(page.locator('.end')).not.toHaveClass(/ready/);
  await now(true);
  await expect(page.locator('.hint')).toContainText('Everybody is done. End the turn.');
  await expect(page.locator('.end')).toHaveClass(/ready/);
});

test('whoever talks moves, and stops when the line is over or motion is not wanted', async ({ page }) => {
  await open(page, veteran());
  const talk = async () => {
    await page.getByRole('button', { name: /^Continue/ }).tap();
    await page.getByRole('button', { name: /^\d+\. The Great Lamp/ }).tap();
    await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
    await expect(page.locator('.say img')).toBeVisible();
    return page.evaluate(async () => {
      const seen = new Set<string>();
      for (let i = 0; i < 20; i++) {
        seen.add(document.querySelector<HTMLImageElement>('.say img')!.src);
        await new Promise((done) => setTimeout(done, 60));
      }
      return seen.size;
    });
  };
  expect(await talk()).toBeGreaterThan(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  expect(await talk()).toBe(1);
});

for (const [name, viewport] of [['an upright', { width: 390, height: 844 }], ['a lying', { width: 844, height: 390 }]] as const) {
  test(`people turn their faces to the player between orders on ${name} phone`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page);
    await newGame(page);
    // Everybody walks away from the camera, so without this one sees only backs.
    const away = (): Promise<number> => page.evaluate(() => {
      const { view } = window.app.play! as unknown as { view: { stage: { camera: { position: { x: number; z: number } } }; units: Map<number, { at: { x: number; z: number }; turn: number; unit: { side: string } }> } };
      const eye = view.stage.camera.position;
      return Math.max(...[...view.units.values()].filter(({ unit: { side } }) => side === 'crew').map(({ at, turn }) => {
        const far = turn - Math.atan2(eye.x - at.x, eye.z - at.z);
        return Math.abs(Math.atan2(Math.sin(far), Math.cos(far)));
      }));
    });
    await expect.poll(away).toBeLessThan(1);
    await tapCell(page, 1, 6);
    await settled(page);
    await expect.poll(away).toBeLessThan(1);
  });
}

test('a lying phone shows whoever is chosen, an upright one has no room for it', async ({ page }) => {
  // It gets the height that the words leave, also with letters as wide as some phones have.
  await page.setViewportSize({ width: 932, height: 430 });
  await open(page);
  await page.addStyleTag({ content: '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
  await newGame(page);
  const picture = page.locator('.who img');
  await expect(picture).toBeVisible();
  const first = await picture.getAttribute('src');
  await page.locator('.crew button').nth(1).tap();
  await expect(picture).not.toHaveAttribute('src', first!);
  // The buttons keep their place under it, even on the smallest one.
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator('.end')).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(picture).toBeHidden();
});

test('the watch of the day is the same after a break, is remembered and can be shared', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { (window as unknown as { copied: string }).copied = text; } } });
  });
  await open(page, veteran());
  const begin = async (name: RegExp): Promise<void> => {
    await page.getByRole('button', { name: /^Night watch/ }).tap();
    await page.getByRole('button', { name }).tap();
    await settled(page);
  };
  const place = (): Promise<string> => page.evaluate(() => JSON.stringify([window.app.play!.battle.terrain, window.app.play!.battle.units]));
  await begin(/^Take the watch/);
  const first = await place();
  await page.reload();
  await begin(/^Go on, turn 1/);
  expect(await place()).toBe(first);

  await page.evaluate(() => {
    const play = window.app.play!;
    const [mara] = play.battle.units;
    const shuck = { ...mara!, id: 999, side: 'foe' as const, kind: 'shuck' as const, x: mara!.x, y: mara!.y - 1, hp: 3, maxHp: 3, facing: 2 as const, attacks: ['pinch' as const], intents: [{ attack: 'pinch' as const, aim: { dir: 2 as const } }] };
    play.battle = { ...play.battle, turn: 8, marks: [], units: [{ ...mara!, hp: 1 }, shuck] };
    play.view.show(play.battle);
    play.refresh();
  });
  await page.getByRole('button', { name: 'End turn' }).tap();
  await page.getByRole('button', { name: 'End', exact: true }).tap();
  // The first watch of a night beats nothing.
  await expect(page.getByRole('heading', { name: 'The watch is over' })).toBeVisible();
  await expect(page.locator('.watched .lead')).toContainText('Turns held: 7. The crew fell in turn 8.');
  await page.getByRole('button', { name: 'Tell somebody' }).tap();
  await expect(page.getByRole('button', { name: /^Tell somebody/ })).toContainText('Copied');
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toContain('I held for 7 turns');
  await page.getByRole('button', { name: 'Leave' }).tap();
  await expect(page.locator('.tonight')).toContainText('Tonight: 7 turns');
  await page.reload();
  await expect(page.getByRole('button', { name: /^Night watch/ })).toContainText('Tonight: 7 turns');
  expect(errors).toEqual([]);
});

test('a watch page left open over midnight offers the new night, and does not begin the old one', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 31, 23, 58) });
  await open(page, veteran());
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await expect(page.locator('.tonight')).toContainText('31 January');
  await page.clock.setSystemTime(new Date(2027, 1, 1, 0, 3));
  await page.getByRole('button', { name: /^Take the watch/ }).tap();
  await expect(page.locator('.tonight')).toContainText('1 February');
  expect(await page.evaluate(() => window.app.play)).toBeNull();
});

test('what is guarded shows its health and what it would lose, and the game asks before it breaks', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran());
  await go(page, 'The Bell Rope');
  await page.evaluate(() => {
    const play = window.app.play!;
    const bell = play.battle.props.find(({ kind }) => kind === 'bell')!;
    const [shuck] = play.battle.units.filter(({ kind }) => kind === 'shuck');
    const units = play.battle.units.map((unit) => (unit === shuck ? { ...unit, x: bell.x - 1, y: bell.y, intents: [{ attack: 'pinch' as const, aim: { dir: 1 as const } }] } : { ...unit, intents: [] }));
    play.battle = { ...play.battle, units, props: play.battle.props.map((prop) => (prop === bell ? { ...bell, hp: 2 } : prop)) };
    play.view.show(play.battle);
    play.refresh();
  });
  await expect(page.locator('.label.ward .hp')).toHaveText('2');
  // It would break: no number, and a skull. A small one while somebody may still walk past, a large one at the question.
  await expect(page.locator('.label.ward .fall')).toBeVisible();
  await expect(page.locator('.label .falls.thing')).toHaveCount(0);
  await expect(page.locator('.label.ward .threat')).toHaveCount(0);
  await page.getByRole('button', { name: 'End turn' }).tap();
  await expect(page.locator('.hint')).toContainText('The bell will break.');
  await expect(page.locator('.label .falls.thing svg').first()).toBeVisible();
  await page.getByRole('button', { name: 'End', exact: true }).tap();
  await expect(page.locator('.screens')).toContainText('The bell is broken.');
  expect(errors).toEqual([]);
});

test('hurting a friend is said in red, and a finger on a friend chooses them instead', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Choir');
  await page.evaluate(() => {
    const play = window.app.play!;
    const place: Record<string, [number, number]> = { hessel: [1, 6], juno: [1, 4], mara: [4, 6], rook: [5, 6] };
    const crew = play.battle.units.filter(({ side }) => side === 'crew').map((unit) => ({ ...unit, x: place[unit.kind]![0], y: place[unit.kind]![1] }));
    const [voice] = play.battle.units.filter(({ kind }) => kind === 'choir');
    play.battle = { ...play.battle, marks: [], units: [...crew, { ...voice!, x: 1, y: 3, intents: [] }] };
    play.view.show(play.battle);
    play.refresh();
  });
  await page.getByRole('button', { name: /^Hessel/ }).tap();
  await page.getByRole('button', { name: /Mirror/ }).tap();
  await tapCell(page, 1, 3);
  await expect(page.locator('.hint .harm').first()).toContainText('Juno');
  await expect(page.locator('.yes.harm')).toBeVisible();
  await expect(page.locator('.signs .friend')).toHaveCount(1);
  await page.getByRole('button', { name: 'Cancel' }).tap();
  // Oil on Mara alone would only burn her.
  await page.getByRole('button', { name: /^Hessel/ }).tap();
  await page.getByRole('button', { name: /Lamp oil/ }).tap();
  await tapCell(page, 4, 6);
  await expect(page.getByRole('button', { name: /^Mara/ })).toHaveAttribute('aria-pressed', 'true');
});

test('three skills fit beside the board of a lying phone', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await open(page, veteran());
  await go(page, 'The Choir');
  const spills = await page.evaluate(() => [...document.querySelectorAll('.attacks button')].flatMap((button) => {
    const room = button.getBoundingClientRect();
    return [...button.querySelectorAll('b, small')].filter((text) => { const box = text.getBoundingClientRect(); return box.top < room.top || box.bottom > room.bottom || box.right > room.right; }).map((text) => text.textContent);
  }));
  await expect(page.locator('.attacks button')).toHaveCount(3);
  expect(spills).toEqual([]);
});

test('something is on the screen before the game has arrived', async ({ page }) => {
  let go = (): void => undefined;
  const wait = new Promise<void>((done) => { go = done; });
  await page.route(/\.js$/, async (route) => { await wait; await route.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('#boot')).toContainText('Saltlight');
  go();
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await expect(page.locator('#boot')).toHaveCount(0);
});

test('a game that did not arrive says so and can be fetched again', async ({ page }) => {
  await page.route(/\.js$/, (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#boot')).toContainText('Check the connection');
  await page.unroute(/\.js$/);
  await page.getByRole('button', { name: 'Try again' }).tap();
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
});

test('a lost battle says who fell to what, and goes on from the turn one chooses', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Cisterns');
  await page.evaluate(async () => {
    const play = window.app.play!;
    while (play.battle.result === 'playing') {
      // The third turn is the last.
      if (play.battle.turn === 3) play.battle = { ...play.battle, units: play.battle.units.map((one) => (one.side === 'crew' ? { ...one, hp: 1 } : one)), marks: play.battle.units.filter(({ side }) => side === 'crew').map(({ x, y }) => ({ x, y, foe: 'shuck' as const })) };
      await play.send({ do: 'end' });
    }
  });
  await expect(page.getByRole('heading', { name: 'The dark closes in' })).toBeVisible();
  // Rings were the end of it, but the water had taken most before.
  await expect(page.locator('p.lead')).toHaveText('The sea was faster.');
  await expect(page.locator('.fell li').first()).toContainText(/turn \d/);
  const turns = page.getByRole('group', { name: 'Take back' }).getByRole('button');
  await expect(turns).toHaveText(['1', '2', '3']);
  // Closing the page does not take that away, and nobody loses twice.
  const campaign = () => page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign);
  const lost = await campaign();
  expect(lost).toMatchObject({ lost: 'cisterns', ended: { of: 'cisterns' } });
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.getByRole('heading', { name: 'The dark closes in' })).toBeVisible();
  await expect(page.locator('.fell li').first()).toContainText(/turn \d/);
  await expect(turns).toHaveText(['1', '2', '3']);
  expect(await campaign()).toEqual(lost);
  await page.getByRole('button', { name: 'Back to the start of turn 2' }).tap();
  await settled(page);
  expect(await page.evaluate(() => [window.app.play!.battle.turn, window.app.play!.battle.units.filter(({ side }) => side === 'crew').length])).toEqual([2, 4]);
  await expect(page.getByRole('button', { name: /^Take back a turn/ })).toBeDisabled();
  expect(await campaign()).not.toHaveProperty('ended');
});

test('after a quiet turn of the watch one of three things can be chosen, also after the page was closed', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  await page.evaluate(async () => {
    const play = window.app.play!;
    play.battle = { ...play.battle, turn: 5, marks: [], units: play.battle.units.filter(({ side }) => side === 'crew') };
    await play.send({ do: 'end' });
  });
  const cards = page.locator('.gifts .card');
  await expect(page.getByRole('heading', { name: 'A quiet hour' })).toBeVisible();
  await expect(cards).toHaveCount(3);
  // The choice depends on who stands where. The page steps aside, and nothing can be ordered meanwhile.
  const look = page.getByRole('button', { name: 'Look at the board' });
  await look.tap();
  await expect(cards.first()).toBeHidden();
  const back = page.getByRole('button', { name: 'Back to the choice' });
  expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(60);
  const turn = () => page.evaluate(() => JSON.stringify(window.app.play!.battle));
  const before = await turn();
  await page.touchscreen.tap(195, 420);
  await page.keyboard.press('Enter');
  await expect(cards.first()).toBeHidden();
  await back.tap();
  await expect(cards.first()).toBeVisible();
  await look.tap();
  await page.goBack();
  await expect(cards.first()).toBeVisible();
  expect(await turn()).toBe(before);
  const names = await cards.allTextContents();
  await page.reload();
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await expect(cards).toHaveText(names);
  await cards.nth(1).tap();
  await settled(page);
  await expect(page.locator('.screens.open')).toHaveCount(0);
  expect(await page.evaluate(() => [window.app.play!.battle.gifts?.length, window.app.play!.battle.taken?.length, window.app.play!.battle.turn])).toEqual([0, 1, 6]);
  // Nothing was done in this turn, so the clock goes to the one before: here the first, as this test jumped from there.
  await page.evaluate(() => window.app.play!.rewind());
  expect(await page.evaluate(() => [window.app.play!.battle.turn, window.app.play!.chances])).toEqual([1, null]);
});

test('after the way home there is a watch on the Petrel, kept beside the other one', async ({ page }) => {
  const story = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience'.split(' ');
  const stars = (more: string[]) => Object.fromEntries([...story, ...more].map((id) => [id, 2]));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { (window as unknown as { copied: string }).copied = text; } } });
  });
  await open(page, veteran({ stars: stars([]) }));
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await expect(page.getByRole('button', { name: /^Another place/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^On the Petrel/ })).toHaveCount(0);
  await page.evaluate((all) => { const saved = JSON.parse(localStorage.getItem('saltlight')!); saved.campaign.stars = all; localStorage.setItem('saltlight', JSON.stringify(saved)); }, stars(['wake']));
  await page.reload();
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  await page.reload();
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^On the Petrel/ }).tap();
  await settled(page);
  await expect(page.getByRole('button', { name: /^deck tilts in 2 turns/ })).toBeVisible();
  expect(await page.evaluate(() => [window.app.play!.theme, window.app.play!.battle.goal.kind])).toEqual(['deck', 'watch']);
  // It ends, and has a record of its own.
  await page.evaluate(async () => {
    const play = window.app.play!;
    const [mara] = play.battle.units.filter(({ side }) => side === 'crew');
    const foe = play.battle.units.find(({ side }) => side === 'foe')!;
    play.battle = { ...play.battle, turn: 4, marks: [], units: [{ ...mara!, hp: 1, x: 3, y: 8 }, { ...foe, kind: 'shuck', attacks: ['pinch'], x: 2, y: 8, intents: [{ attack: 'pinch', aim: { dir: 1 } }] }] };
    await play.send({ do: 'end' });
  });
  await page.getByRole('button', { name: 'Tell somebody' }).tap();
  await expect(page.getByRole('button', { name: /^Tell somebody/ })).toContainText('Copied');
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toContain('on the Petrel for 3 turns. Can');
  await page.getByRole('button', { name: 'Leave' }).tap();
  await expect(page.getByRole('button', { name: /^On the Petrel/ })).toContainText('Best: 3 turns');
  await expect(page.getByRole('button', { name: /^Another place/ })).toContainText('Go on, turn 1');
});

test('a turn can still be taken back to its start after the page was closed in the middle of it', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  const starts = await page.evaluate(async () => {
    const play = window.app.play!;
    await play.send({ do: 'end' });
    const start = JSON.stringify(play.battle);
    const unit = play.battle.units.find(({ side }) => side === 'crew')!;
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (play.battle.units.find(({ id }) => id === unit.id)!.moved === false) await play.send({ do: 'move', id: unit.id, to: { x: unit.x + x, y: unit.y + y } });
    return { start, now: JSON.stringify(play.battle) };
  });
  expect(starts.now).not.toBe(starts.start);
  const again = async (): Promise<void> => {
    await page.reload();
    await page.getByRole('button', { name: /^Night watch/ }).tap();
    await page.getByRole('button', { name: /^Another place/ }).tap();
    await settled(page);
  };
  const now = () => page.evaluate(() => JSON.stringify(window.app.play!.battle));
  await again();
  expect(await now()).toBe(starts.now);
  // A step as well, without the clock.
  const undo = page.getByRole('button', { name: 'Undo move' });
  await undo.tap();
  expect(await now()).toBe(starts.start);
  await expect(undo).toBeDisabled();
  await page.evaluate(async (step) => {
    const play = window.app.play!;
    const { units } = JSON.parse(step) as typeof play.battle;
    const one = units.find(({ side }) => side === 'crew')!;
    await play.send({ do: 'move', id: one.id, to: { x: one.x, y: one.y } });
  }, starts.now);
  expect(await now()).toBe(starts.now);
  await again();
  await page.evaluate(() => window.app.play!.rewind());
  expect(await now()).toBe(starts.start);
});

test('a blow that will hit nobody is hollow, and the sea says where it throws people', async ({ page }) => {
  await open(page, veteran({ met: ['shuck'] }));
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  const plan = page.locator('.label.foe .plan');
  const place = (far: number) => page.evaluate((x) => {
    const play = window.app.play!;
    const { battle } = play;
    const [mara, foe] = [battle.units.find(({ side }) => side === 'crew')!, battle.units.find(({ kind }) => kind === 'shuck')!];
    const low = battle.h - 1;
    const b = { ...battle, props: [], marks: [], fire: battle.fire.map(() => 0), terrain: battle.terrain.map(() => 'floor' as const), flood: battle.turn, units: [{ ...mara, x: 1 + x, y: low - 1 }, { ...foe, x: 0, y: low - 1, intents: [{ attack: 'pinch' as const, aim: { dir: 1 as const } }] }] };
    play.battle = b;
    play.view.show(b);
    (play as unknown as { select: (id: number) => void; refresh: () => void }).select(mara.id);
    (play as unknown as { refresh: () => void }).refresh();
  }, far);
  await place(0);
  await expect(plan).toHaveCount(1);
  await expect(plan).not.toHaveClass(/spent/);
  await place(2);
  await expect(plan).toHaveClass(/spent/);
  // How hard it would hit can still be read.
  await expect(plan).toHaveText('2');
  // As soon as the creatures move, their numbers are about new blows.
  await page.evaluate(() => { window.app.play!.busy = true; });
  await expect(plan).not.toHaveClass(/spent/);
  await page.evaluate(() => { window.app.play!.busy = false; });
  // Now in the row that goes under water.
  await page.evaluate(() => {
    const play = window.app.play!;
    play.battle = { ...play.battle, units: play.battle.units.map((unit) => (unit.side === 'crew' ? { ...unit, y: play.battle.h - 1 } : unit)) };
    play.view.show(play.battle);
    (play as unknown as { refresh: () => void }).refresh();
  });
  await expect(page.locator('.hud')).toContainText('Goes with the sea to where the arrow points, for 2 health');
});

test('somebody has a word to say about a creature that drowns, until the next tap', async ({ page }) => {
  await open(page, veteran({ met: ['shuck'] }));
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  const said = page.locator('.bark');
  await page.evaluate(async () => {
    const play = window.app.play!;
    const { battle } = play;
    const [mara, foe] = [battle.units.find(({ side }) => side === 'crew')!, battle.units.find(({ kind }) => kind === 'shuck')!];
    const terrain = battle.terrain.map((_, i) => (i === battle.w * 4 ? 'water' as const : 'floor' as const));
    play.battle = { ...battle, props: [], marks: [], waves: { 9: ['shuck'] }, terrain, units: [{ ...mara, x: 2, y: 4 }, { ...foe, x: 1, y: 4, intents: [] }, { ...foe, id: 99, x: 5, y: 0, intents: [] }] };
    play.view.show(play.battle);
    await play.send({ do: 'attack', id: mara.id, attack: 'hook', at: { x: 1, y: 4 } });
  });
  await expect(said).toHaveText(/Back where you came from|Man overboard/);
  const box = (await said.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  // Two lines, not one word in each.
  expect(box.height).toBeLessThan(70);
  await page.touchscreen.tap(20, 400);
  await expect(said).toHaveCount(0);
});

test('a balloon after one\'s own order waits for the salvage, and hides nobody who is about to strike', async ({ page }) => {
  await open(page, veteran({ met: ['shuck'] }));
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  const seen = await page.evaluate(async () => {
    const play = window.app.play!;
    const { battle } = play;
    const [mara, foe] = [battle.units.find(({ side }) => side === 'crew')!, battle.units.find(({ kind }) => kind === 'shuck')!];
    const pinch = [{ attack: 'pinch' as const, aim: { dir: 2 as const } }];
    play.battle = { ...battle, props: [{ id: 90, kind: 'crate' as const, x: 2, y: 4, lit: false }], marks: [], waves: { 9: ['shuck'] }, terrain: battle.terrain.map(() => 'floor' as const), units: [{ ...mara, x: 1, y: 4 }, { ...foe, x: 2, y: 3, intents: pinch }, { ...foe, id: 99, x: 5, y: 0, intents: [] }] };
    play.view.show(play.battle);
    Math.random = () => 0;
    await play.send({ do: 'move', id: mara.id, to: { x: 2, y: 4 } });
    const early = document.querySelectorAll('.bark').length;
    for (const late = performance.now() + 60_000; !document.querySelector('.bark') && performance.now() < late;) await new Promise((done) => setTimeout(done, 100));
    const box = document.querySelector('.bark')?.getBoundingClientRect();
    return { early, over: document.querySelectorAll('.float').length, box: box && { left: box.left, right: box.right, top: box.top, bottom: box.bottom }, foe: play.screen({ x: 2, y: 3 }) };
  });
  expect(seen.early).toBe(0);
  expect(seen.box).toBeDefined();
  const { box, foe } = seen;
  expect(box!.left > foe.x || box!.right < foe.x || box!.top > foe.y || box!.bottom < foe.y - 40).toBe(true);
});

test('when the sea has taken most of a watch, the board does not turn, and what is dry stays in sight', async ({ page }) => {
  await open(page, veteran({ met: ['shuck'] }));
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  const seen = await page.evaluate(async () => {
    const play = window.app.play!;
    const { battle } = play;
    const cell = () => { const [a, b] = [play.screen({ x: 2, y: 2 }), play.screen({ x: 3, y: 2 })]; return Math.hypot(b.x - a.x, b.y - a.y); };
    // Every cell that is still dry can be seen, and a tap on it finds it.
    const found = (rows: number) => battle.terrain.every((_, i) => {
      const [x, y] = [i % battle.w, Math.floor(i / battle.w)];
      const at = play.screen({ x, y });
      const back = play.stage.pick(at.x, at.y);
      return y >= rows || (at.x > 0 && at.x < innerWidth && at.y > 60 && at.y < innerHeight && back?.x === x && back.y === y);
    });
    // On a slow machine the camera takes longer.
    const there = async (): Promise<void> => { while (play.stage.travels) await new Promise((done) => setTimeout(done, 50)); };
    const standing = battle.units.map((unit, i) => ({ ...unit, x: i % battle.w, y: Math.floor(i / battle.w), intents: [] }));
    const [before, high] = [cell(), play.screen({ x: 3, y: 1.5 }).y];
    (play as unknown as { seen: number }).seen = 0;
    play.battle = { ...battle, units: standing, terrain: battle.terrain.map((_, i) => (i >= 4 * battle.w ? 'water' as const : 'floor' as const)) };
    play.view.show(play.battle);
    play.refresh();
    const first = cell();
    await there();
    const near = { cell: cell(), found: found(4), sideways: play.stage.sideways, middle: play.screen({ x: 3, y: 1.5 }).y };
    play.battle = battle;
    play.view.show(battle);
    play.refresh();
    await there();
    return { before, first, near, high, after: cell(), found: found(battle.h) };
  });
  // It travels, and does not jump.
  expect(Math.abs(seen.first - seen.before)).toBeLessThan(seen.before * 0.1);
  expect(seen.near.sideways, 'the board has turned').toBe(false);
  expect(seen.near.cell).toBeGreaterThanOrEqual(seen.before - 1);
  // The rows that are left come to the middle.
  expect(seen.near.middle).toBeGreaterThan(seen.high + seen.before);
  expect(seen.near.found).toBe(true);
  expect(seen.after).toBeCloseTo(seen.before, 0);
  expect(seen.found).toBe(true);
});

test('what is said in the creatures\' turn is gone when the new numbers have to be read', async ({ page }) => {
  await open(page, veteran({ met: ['shuck', 'hullback'] }));
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  const seen = await page.evaluate(async () => {
    const play = window.app.play!;
    const { battle } = play;
    const [mara, foe] = [battle.units.find(({ side }) => side === 'crew')!, battle.units.find(({ kind }) => kind === 'shuck')!];
    play.battle = { ...battle, props: [], marks: [], waves: { 9: ['shuck'] }, terrain: battle.terrain.map(() => 'floor' as const), units: [{ ...mara, x: 5, y: 6 }, { ...foe, x: 2, y: 2, hp: 1, intents: [] }, { ...foe, id: 99, x: 1, y: 2, intents: [{ attack: 'pinch' as const, aim: { dir: 1 as const } }] }] };
    play.view.show(play.battle);
    const heard: string[] = [];
    const look = window.setInterval(() => { const text = document.querySelector('.bark')?.textContent; if (text && play.busy) heard.push(text); }, 50);
    await play.send({ do: 'end' });
    window.clearInterval(look);
    return { heard: new Set(heard).size, often: heard.length, left: document.querySelectorAll('.bark').length };
  });
  expect(seen.heard).toBe(1);
  // Long enough to be read.
  expect(seen.often).toBeGreaterThan(20);
  expect(seen.left).toBe(0);
});

test('what is special about a mission is said after a new creature was introduced, and nobody is told to light a lamp instead of walking away', async ({ page }) => {
  await open(page, veteran({ stars: { landfall: 1 }, met: ['shuck'], learned: ['walk', 'red'] }));
  await go(page, 'The Salt Road');
  const hint = page.locator('.hint');
  await expect(hint).toContainText('New: ');
  const walk = () => page.evaluate(async () => {
    const play = window.app.play!;
    const one = play.battle.units.find(({ side, moved }) => side === 'crew' && !moved)!;
    await play.send({ do: 'move', id: one.id, to: { x: one.x, y: one.y - 1 } });
  });
  await walk();
  await settled(page);
  await expect(hint).toContainText('You win when everyone stands on a green cell');
  // Then it has been read.
  await walk();
  await settled(page);
  await expect(hint).not.toContainText('green cell');
  await page.evaluate(() => {
    const play = window.app.play! as unknown as { battle: Battle; lesson: string | null; select: (id: number) => void; refresh: () => void };
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    play.lesson = null;
    play.battle = { ...play.battle, units: play.battle.units.map((unit) => (unit === mara ? { ...unit, x: 3, y: 4, moved: false, acted: false } : unit)), props: [{ id: 990, kind: 'lamp', x: 3, y: 3, lit: false }] };
    play.select(mara.id);
    play.refresh();
  });
  await expect(hint).toContainText('Tap a blue cell to move, choose an attack, or tap the lamp to light it.');
});

test('the tip of a mission goes with the first attack as well, and comes back with the turn', async ({ page }) => {
  await open(page, veteran({ stars: { landfall: 1 }, met: ['shuck', 'wheeze', 'drudge', 'burr'] }));
  await go(page, 'The Salt Road');
  const hint = page.locator('.hint');
  await expect(hint).toContainText('You win when everyone stands on a green cell');
  await page.evaluate(async () => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const foe = play.battle.units.find(({ side }) => side === 'foe')!;
    play.battle = { ...play.battle, units: play.battle.units.map((unit) => (unit === foe ? { ...unit, x: mara.x, y: mara.y - 1, hp: 9, maxHp: 9 } : unit)) };
    play.view.show(play.battle);
    // First the attack stands on the panel, and only then it is sent.
    const command = { do: 'attack' as const, id: mara.id, attack: 'hook' as const, at: { x: mara.x, y: mara.y - 1 } };
    (play as unknown as { pending: unknown }).pending = command;
    play.refresh();
    await play.send(command);
  });
  await settled(page);
  await expect(hint).not.toContainText('green cell');
  await page.evaluate(() => window.app.play!.rewind());
  await expect(hint).toContainText('You win when everyone stands on a green cell');
});

test('with one dry row left the board stays as it was, a bar of the browser does not turn it either, and arrows stay on it', async ({ page }) => {
  await open(page, veteran({ met: ['shuck'] }));
  await page.getByRole('button', { name: /^Night watch/ }).tap();
  await page.getByRole('button', { name: /^Another place/ }).tap();
  await settled(page);
  const flood = (rows: number) => page.evaluate(async (dry) => {
    const play = window.app.play!;
    const { battle } = play;
    const units = battle.units.filter(({ side }) => side === 'crew').map((unit, i) => ({ ...unit, x: i, y: 0 }));
    // As if a turn had just begun: in the middle of one the camera does not come nearer.
    (play as unknown as { seen: number }).seen = 0;
    play.battle = { ...battle, units, props: [], marks: [], terrain: battle.terrain.map((_, i) => (i >= dry * battle.w ? 'water' as const : 'floor' as const)) };
    play.view.show(play.battle);
    play.refresh();
    while (play.stage.travels) await new Promise((done) => setTimeout(done, 50));
    const [a, b] = [play.screen({ x: 2, y: 0 }), play.screen({ x: 3, y: 0 })];
    return { cell: Math.hypot(b.x - a.x, b.y - a.y), sideways: play.stage.sideways };
  }, rows);
  const two = await flood(2);
  const one = await flood(1);
  expect([two.sideways, one.sideways]).toEqual([false, false]);
  expect(one.cell).toBeGreaterThanOrEqual(two.cell - 1);
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width, height: height - 60 });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.app.play!.stage.sideways)).toBe(false);
  await flood(4);
  const row = await page.evaluate(() => {
    const play = window.app.play!;
    for (let i = 0; i < 9; i++) play.key('ArrowDown');
    return (play as unknown as { cursor: { y: number } }).cursor.y;
  });
  expect(row).toBe(3);
  // Turning the phone may turn it.
  await page.setViewportSize({ width: height, height: width });
  await expect.poll(() => page.evaluate(() => window.app.play!.stage.sideways), { timeout: 60_000 }).toBe(true);
});

test('while the dark is explained, the creatures in it are marked', async ({ page }) => {
  await open(page, veteran({ met: ['shuck', 'wheeze', 'drudge', 'burr', 'wickeater', 'angler', 'gaff', 'bloom'], learned: veteran().learned.filter((id) => id !== 'dark') }));
  await go(page, 'The Boiler House');
  const walk = async (who: string) => {
    await page.evaluate((kind) => { const play = window.app.play!; const one = play.battle.units.find((unit) => unit.kind === kind)!; return play.send({ do: 'move', id: one.id, to: { x: one.x, y: one.y - 1 } }); }, who);
    await settled(page);
  };
  await expect(page.locator('.labels .dark')).toHaveCount(0);
  await walk('mara');
  await expect(page.locator('.hint')).toContainText('Creatures marked ½ stand in the dark');
  await expect(page.locator('.labels .dark').first()).toBeVisible();
  // They are grey, and after the next order that has to be enough.
  await walk('rook');
  await expect(page.locator('.labels .dark')).toHaveCount(0);
});

test('on a deck that tilts, the arrows show who will slide, and then the picture agrees with the rules', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ met: ['shuck', 'wheeze', 'drudge', 'burr'], learned: LESSONS.map(({ id }) => id).filter((id) => id !== 'heel') }));
  await go(page, 'Landfall');
  await page.evaluate(() => {
    const play = window.app.play!;
    const crew = play.battle.units.filter(({ side }) => side === 'crew');
    play.battle = { ...play.battle, heel: { every: 2, to: 1 }, marks: [], units: play.battle.units.filter(({ side }) => side === 'foe').map((unit) => ({ ...unit, intents: [], asleep: true })).concat(crew as never) };
    play.view.show(play.battle);
    play.refresh();
  });
  await expect(page.getByRole('button', { name: 'deck tilts in 1 turn, to the right' })).toBeVisible();
  await page.evaluate(() => window.app.play!.send({ do: 'end' }));
  await settled(page);
  await expect(page.getByRole('button', { name: 'deck tilts after this turn, to the right' })).toHaveClass(/now/);
  await expect(page.locator('.hint')).toContainText('First the creatures strike, then the deck tilts');
  const places = () => page.evaluate(() => window.app.play!.battle.units.filter(({ side }) => side === 'crew').map(({ id, x, y }) => ({ id, x, y })));
  const before = await places();
  await page.evaluate(() => window.app.play!.send({ do: 'end' }));
  await settled(page);
  const after = await places();
  expect(after.some(({ x }, i) => x === before[i]!.x + 1)).toBe(true);
  expect(after.every(({ x, y }, i) => y === before[i]!.y && x - before[i]!.x >= 0 && x - before[i]!.x <= 1)).toBe(true);
  // Up again, with a hint of the side that comes next.
  const leans = await page.evaluate(() => window.app['stage'].leans);
  expect(leans).toBeLessThan(0);
  expect(leans).toBeGreaterThan(-0.05);
  expect(errors).toEqual([]);
});

test('whoever an eel holds cannot walk, and can again once it is gone', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ met: ['shuck', 'wheeze', 'drudge', 'burr', 'eel'] }));
  await go(page, 'Landfall');
  await page.evaluate(() => {
    const play = window.app.play!;
    const crew = play.battle.units.filter(({ side }) => side === 'crew');
    const mara = crew.find(({ kind }) => kind === 'mara')!;
    const eel = { ...play.battle.units.find(({ side }) => side === 'foe')!, id: 90, kind: 'eel' as const, hp: 1, maxHp: 3, attacks: ['coil' as const], x: mara.x, y: mara.y - 1, intents: [{ attack: 'coil' as const, aim: { dir: 2 as const } }] };
    play.battle = { ...play.battle, marks: [], waves: { 9: ['shuck'] }, units: [...crew, eel] };
    play.view.show(play.battle);
    play.refresh();
  });
  await page.evaluate(() => window.app.play!.send({ do: 'end' }));
  await settled(page);
  expect(await page.evaluate(() => window.app.play!.battle.units.filter(({ held }) => held?.includes(90)).map(({ kind }) => kind))).toEqual(['mara']);
  await page.getByRole('button', { name: /^Mara/ }).tap();
  await expect(page.locator('.hint')).toContainText('Eel holds on');
  await expect(page.locator('.signs .held')).toHaveCount(1);
  // Nobody has done anything in this turn, so the game asks before it ends.
  await page.getByRole('button', { name: 'End turn' }).tap();
  await expect(page.getByRole('button', { name: 'End', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).tap();
  await page.getByRole('button', { name: /^Mara/ }).tap();
  const [x, y] = await page.evaluate(() => { const eel = window.app.play!.battle.units.find(({ id }) => id === 90)!; return [eel.x, eel.y]; });
  await tapCell(page, x!, y!);
  await tapCell(page, x!, y!);
  await settled(page);
  await expect(page.locator('.signs .held')).toHaveCount(0);
  await expect(page.locator('.hint')).toContainText('Can still walk');
  expect(errors).toEqual([]);
});

test('when the deck tilts and the sea rises in the same turn, the arrow ends where somebody really ends up', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const story = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship'.split(' ');
  await open(page, veteran({ stars: Object.fromEntries(story.map((id) => [id, 2])), crew: { ...veteran().crew, edda: { hp: 6, upgrades: [] } } }));
  await go(page, 'Good Night, Patience');
  const [arrow, end, leans] = await page.evaluate(() => {
    const play = window.app.play!;
    const rook = play.battle.units.find(({ kind }) => kind === 'rook')!;
    // The second turn, with Rook in the row that goes next.
    play.battle = { ...play.battle, turn: 2, marks: [], units: [{ ...rook, x: 3, y: 10, hp: 8 }] };
    play.view.show(play.battle);
    play.refresh();
    const own = play as unknown as { thrown: { from: { x: number; y: number }; to: { x: number; y: number } }[] };
    const track = own.thrown.filter(({ from }) => from.x === 3 && from.y === 10).map(({ to }) => to);
    void play.send({ do: 'end' });
    const { x, y } = play.battle.units.find(({ kind }) => kind === 'rook')!;
    return [track, { x, y }, window.app['stage'].leans] as const;
  });
  expect(arrow).toEqual([end]);
  expect(end.y).toBe(9);
  await settled(page);
  // Everybody has to be there at the same time, and it says how many are.
  await expect(page.locator('.goal')).toContainText('0 of 1 there');
  // Who asked for less motion has a picture that stands still.
  expect(leans).toBe(0);
});

test('the little ship at the top says what it means, by itself on the first night and whenever it is tapped', async ({ page }) => {
  const errors = watch(page);
  const story = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience wake'.split(' ');
  await open(page, veteran({ met: [], learned: LESSONS.map(({ id }) => id).filter((id) => id !== 'ship'), stars: Object.fromEntries(story.map((id) => [id, 2])) }));
  await page.evaluate(() => window.app.watch(3, true));
  await settled(page);
  const hint = page.locator('.hint');
  await expect(hint).toContainText('The little ship at the top');
  const ship = page.getByRole('button', { name: /^deck tilts in 2 turns, / });
  await expect(ship).toHaveAccessibleName('deck tilts in 2 turns, to the right');
  /** Where the arrow points on the screen: the picture of it is drawn to the right. */
  const points = () => page.locator('.tilt .way').evaluate((way) => { const { a, b } = new DOMMatrix(getComputedStyle(way).transform); return [Math.round(a), Math.round(b)]; });
  const [there, here] = [() => page.evaluate(() => { const [one, two] = [2, 3].map((x) => window.app.play!.screen({ x, y: 4 })); return [Math.sign(Math.round((two!.x - one!.x) / 20)), Math.sign(Math.round((two!.y - one!.y) / 20))]; }), points];
  // Both are read again each time, as the board may still be turning. As text, because -0 is not 0 for toEqual.
  const agree = async (): Promise<boolean> => String(await here()) === String(await there());
  await expect.poll(agree).toBe(true);
  await ship.tap();
  await expect(hint).toContainText('In 2 turns the deck tilts to the right. Everybody slides one cell that way, and overboard where the rail is missing.');
  await page.setViewportSize({ width: 740, height: 360 });
  await expect(hint).toContainText('In 2 turns the deck tilts towards the top.');
  await expect(ship).toHaveAccessibleName('deck tilts in 2 turns, towards the top');
  await expect.poll(agree).toBe(true);
  for (const [width, height] of [[740, 360], [390, 844], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    const box = (await page.locator('.tilt').boundingBox())!;
    expect(Math.min(box.width, box.height), `${width}`).toBeGreaterThanOrEqual(44);
    // The line under the name of the place did not get any higher for it. Over the orders of a lying phone the name takes two lines.
    expect(await page.locator('.goal').evaluate((goal) => goal.getBoundingClientRect().height)).toBeLessThan(width === 740 ? 60 : 56);
  }
  // Once more, and it is gone again.
  await ship.tap();
  await expect(hint).toContainText('The little ship at the top');
  await page.evaluate(async () => { const play = window.app.play!; const mara = play.battle.units.find(({ kind }) => kind === 'mara')!; await play.send({ do: 'move', id: mara.id, to: { x: mara.x, y: mara.y - 1 } }); });
  await expect(hint).toContainText('New: ');
  // The sea gets rougher.
  await page.evaluate(async () => { const play = window.app.play!; play.battle = { ...play.battle, turn: 6, marks: [], units: play.battle.units.filter(({ side }) => side === 'crew') }; await play.send({ do: 'end' }); });
  await settled(page);
  await expect(hint).toContainText('From now on the deck tilts every 2 turns.');
  expect(errors).toEqual([]);
});

test('nobody smiles when all have fallen, not even after the longest watch', async ({ page }) => {
  await open(page, veteran({ watch: 1 }));
  await page.evaluate(() => window.app.watch(3));
  await settled(page);
  await page.evaluate(async () => {
    const play = window.app.play!;
    const [mara] = play.battle.units.filter(({ side }) => side === 'crew');
    const foe = play.battle.units.find(({ side }) => side === 'foe')!;
    play.battle = { ...play.battle, turn: 4, marks: [], units: [{ ...mara!, hp: 1, x: 3, y: 8 }, { ...foe, kind: 'shuck', attacks: ['pinch'], x: 2, y: 8, intents: [{ attack: 'pinch', aim: { dir: 1 } }] }] };
    await play.send({ do: 'end' });
  });
  await expect(page.getByRole('heading', { name: 'Your longest watch' })).toBeVisible();
  await expect(page.locator('.cast img').first()).toHaveClass('tired');
  await expect(page.locator('.cast .glad, .cast .calm')).toHaveCount(0);
});
