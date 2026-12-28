import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { open, settled, veteran, watch } from './helpers';

test('a new game begins with a film, and its first line is not said again', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  for (const text of ['For ninety years', 'Four nights ago', 'the salvage tug Petrel']) {
    await expect(page.locator('.tell')).toContainText(text);
    // Texts fade in.
    await page.waitForTimeout(1100);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id }) => id), text).toEqual([]);
    await page.locator('.tell').tap();
  }
  await expect(page.locator('.say')).toContainText('No radio');
  await page.getByRole('button', { name: 'Skip' }).tap();
  await settled(page);
  expect(errors).toEqual([]);
});

test('who left during the film comes back to it', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  await expect(page.locator('.tell')).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(page.getByRole('heading', { name: 'Varn Skerry' })).toBeVisible();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await expect(page.locator('.tell')).toContainText('For ninety years');
});

test('a phone turned during a film shows the other part of the picture', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  await page.locator('.tell').tap();
  const picture = page.locator('.screens.film svg').first();
  await expect(picture).toHaveAttribute('viewBox', '0 0 100 150');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(picture).toHaveAttribute('viewBox', '-30 43 160 72');
  // It is still the same picture.
  await expect(page.locator('.tell')).toContainText('Four nights ago');
});

test('people talk in front of a drawn place, which stays while they talk and turns with the phone', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  await page.getByRole('button', { name: 'Skip' }).tap();
  const picture = page.locator('.scene svg');
  await expect(picture).toBeVisible();
  await picture.evaluate((svg) => svg.setAttribute('data-same', 'yes'));
  await page.locator('.say').tap();
  await expect(picture).toHaveAttribute('data-same', 'yes');
  const standing = await picture.getAttribute('viewBox');
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: height, height: width });
  await expect(picture).not.toHaveAttribute('viewBox', standing!);
  await expect(page.locator('.scene')).toHaveCount(1);
  await page.getByRole('button', { name: 'Skip' }).tap();
  await settled(page);
  await expect(page.locator('.scene')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the place stays from the last blow through the talk, and the camp has one of its own', async ({ page }) => {
  await open(page, veteran({ stars: { landfall: 1, road: 1, infirmary: 1 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.locator('[data-go=camp]').tap();
  await expect(page.locator('.scene')).toHaveAttribute('data-place', /^camp/);
  // Whatever stands on it can be seen and tapped.
  await page.getByRole('button', { name: /^Rook/ }).tap();
  await expect(page.locator('.health b')).toContainText('Rook');
  await page.getByRole('button', { name: 'Back to the chart' }).tap();
  await expect(page.locator('.scene')).toHaveAttribute('data-place', /^cover/);
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await page.getByRole('button', { name: 'Skip' }).tap();
  await settled(page);
  await page.evaluate(() => {
    const play = window.app.play!;
    play.battle = { ...play.battle, goal: { kind: 'survive', turns: 1 }, units: play.battle.units.filter(({ side }) => side === 'crew'), marks: [] };
    void play.send({ do: 'end' });
  });
  await expect(page.locator('.result.won .slip')).toBeVisible();
  await page.locator('.scene').evaluate((scene) => scene.setAttribute('data-same', 'yes'));
  await page.getByRole('button', { name: 'Go on' }).tap();
  await expect(page.locator('.say')).toBeVisible();
  await expect(page.locator('.scene')).toHaveAttribute('data-same', 'yes');
});

test('the board is not drawn while a talk covers it, and is there when the battle begins', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  // Longer than a board is drawn behind a page.
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await expect(page.locator('.scene')).toBeVisible();
  const drawn = () => page.evaluate(() => (window.app as unknown as { stage: { renderer: { info: { render: { frame: number } } } } }).stage.renderer.info.render.frame);
  await expect.poll(async () => { const before = await drawn(); await page.waitForTimeout(400); return (await drawn()) - before; }).toBe(0);
  // It was drawn for a moment, or the battle would begin with a stutter.
  expect(await drawn()).toBeGreaterThan(0);
  const before = await drawn();
  await page.getByRole('button', { name: 'Skip' }).tap();
  await settled(page);
  await expect.poll(drawn).toBeGreaterThan(before);
});

test('a battle opens in a circle around whoever is chosen, and a tap too many on the talk moves nobody', async ({ page }) => {
  await open(page, veteran({ stars: { landfall: 1 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  // Both at once, as the circle is gone in a moment.
  const seen = await page.evaluate(() => {
    document.querySelector<HTMLElement>('.skip')!.click();
    const iris = document.querySelector<HTMLElement>('.iris')!;
    const [x, y] = ['--x', '--y'].map((name) => parseFloat(iris.style.getPropertyValue(name)));
    // A blue cell, if the board were listening.
    const play = window.app.play!;
    const unit = play.battle.units.find(({ side }) => side === 'crew')!;
    const before = JSON.stringify(play.battle);
    for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
      const cell = play.screen({ x: unit.x + dx!, y: unit.y + dy! });
      play.tap(cell.x, cell.y);
      play.tap(cell.x, cell.y);
    }
    return { inside: x! > 0 && x! < innerWidth && y! > 0 && y! < innerHeight, under: document.elementFromPoint(x!, y!)?.className !== 'iris', still: before === JSON.stringify(play.battle) && !play.busy };
  });
  expect(seen).toEqual({ inside: true, under: true, still: true });
  await expect(page.locator('.iris')).toHaveCount(0);
  expect(await page.evaluate(() => window.app.play!.deaf)).toBe(false);
});

test('the cover has the crew on it, lets the board rest, and is drawn anew for a phone that is turned', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran());
  const crew = page.locator('.scene .nod image');
  await expect(page.locator('.scene')).toHaveAttribute('data-place', /^cover/);
  await expect(crew.first()).toBeVisible();
  const people = async () => crew.evaluateAll((all) => all.map((one) => Number(one.getAttribute('x'))));
  const before = await people();
  expect(before.length).toBe(4);
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: Math.max(width, height), height: Math.min(width, height) });
  // Next to the menu, not behind it.
  await expect.poll(async () => (await crew.first().boundingBox())?.x ?? 0).toBeGreaterThan(Math.max(width, height) * 0.45);
  await page.getByRole('button', { name: 'Settings' }).tap();
  await expect(page.locator('.scene')).toHaveAttribute('data-place', /^cover/);
  expect(await page.evaluate(() => (window.app as unknown as { stage: { renderer: { info: { render: { frame: number } } } } }).stage.renderer.info.render.frame)).toBe(0);
  expect(errors).toEqual([]);
});

test('a talk is on the screen before its board is built, and skipping it at once or going back does no harm', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  const early = () => page.evaluate(() => {
    [...document.querySelectorAll<HTMLElement>('.about .yes')].at(-1)!.click();
    return { talk: document.querySelector('.say') !== null, board: window.app.play !== null };
  });
  expect(await early()).toEqual({ talk: true, board: false });
  await expect.poll(() => page.evaluate(() => window.app.play !== null)).toBe(true);
  // Back, and nothing is built behind the chart.
  await page.evaluate(() => history.back());
  await expect(page.locator('.about')).toBeVisible();
  await early();
  await page.evaluate(() => history.back());
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.app.play)).toBeNull();
  // Faster than the board.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('.about .yes')!.click();
    document.querySelector<HTMLElement>('.skip')!.click();
  });
  await settled(page);
  await expect(page.locator('.screens.open')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('one tap too many on a talk does not start the next mission', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: 'Notes' }).tap();
  await page.getByRole('button', { name: 'Landfall' }).tap();
  // To the notes, where a finger in a hurry would open the next talk.
  const found = await page.evaluate(async () => {
    document.querySelector<HTMLElement>('.skip')!.click();
    const next = (): void => document.querySelector<HTMLElement>('[data-go=tell]')!.click();
    next();
    const still = document.querySelector('.notes') !== null;
    // On a slow machine the page is seen later, and only then the time runs.
    for (const late = performance.now() + 60_000; document.querySelector('.notes') && performance.now() < late;) {
      await new Promise((done) => setTimeout(done, 100));
      document.querySelector<HTMLElement>('[data-go=tell]')?.click();
    }
    return [still, document.querySelector('.notes') !== null];
  });
  expect(found).toEqual([true, false]);
});

test('a great creature is seen from close by before the first battle with it, by whoever hears the talk out', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ stars: { landfall: 1, road: 1, infirmary: 1, boilers: 1 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  for (let i = 0; i < 3; i++) await page.locator('.say').tap();
  await expect(page.locator('.tell strong')).toHaveText('The Toll');
  await expect(page.locator('.scene')).toHaveCount(0);
  await page.waitForTimeout(1100);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: height, height: width });
  await expect(page.locator('.meet svg')).toHaveAttribute('viewBox', '-30 43 160 72');
  await expect(page.locator('.meet svg')).toHaveCount(1);
  await page.locator('.tell').tap();
  await settled(page);
  // Not introduced a second time on the board.
  await expect(page.locator('.banner.show')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the notes stand before the cover again after an old talk was read', async ({ page }) => {
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: 'Notes' }).tap();
  await page.getByRole('button', { name: 'The Boiler House' }).tap();
  await expect(page.locator('.scene')).toHaveAttribute('data-place', /^works/);
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.locator('.scene')).toHaveAttribute('data-place', /^cover/);
});

test('films and the first sight of a great creature can be seen again from the notes', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran());
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: 'Notes' }).tap();
  await page.getByRole('button', { name: 'The Drowned Chapel' }).tap();
  for (let i = 0; i < 3; i++) await page.locator('.say').tap();
  await expect(page.locator('.tell strong')).toHaveText('The Toll');
  await page.locator('.tell').tap();
  await expect(page.locator('.tell')).toContainText('It went over slowly');
  await page.locator('.tell').tap();
  await expect(page.locator('.tell')).toContainText('something very small');
  await page.locator('.tell').tap();
  await expect(page.locator('.say')).toContainText('First quiet since we landed');
  for (let i = 0; i < 2; i++) await page.locator('.say').tap();
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible();
  // Skip leads back at once, also in a film.
  await page.getByRole('button', { name: 'Landfall' }).tap();
  await expect(page.locator('.tell')).toContainText('For ninety years');
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('what is tapped while a great creature shows itself is not done later', async ({ page }) => {
  await open(page, veteran({ stars: { landfall: 1, road: 1, infirmary: 1, boilers: 1 }, met: ['toll', 'shuck', 'wheeze'] }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await page.getByRole('button', { name: 'Skip' }).tap();
  // By a call: a finger of the test may come too late.
  const later = await page.evaluate(() => {
    const play = window.app.play!;
    const busy = play.busy;
    document.querySelector<HTMLElement>('.end')!.click();
    return { busy, turn: play.battle.turn };
  });
  expect(later).toEqual({ busy: true, turn: 1 });
  await settled(page);
  await page.evaluate(async () => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    await play.send({ do: 'move', id: mara.id, to: { x: mara.x, y: mara.y - 1 } });
  });
  await settled(page);
  expect(await page.evaluate(() => window.app.play!.battle.turn)).toBe(1);
});

test('without motion a tap too many on the talk moves nobody either, and the crab is in the picture', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, veteran({ stars: { landfall: 1 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  // A moment later, as a finger would be. The clock stands still, or a slow machine would be too late.
  expect(await page.evaluate(async () => {
    const now = performance.now();
    performance.now = () => now;
    document.querySelector<HTMLElement>('.skip')!.click();
    await new Promise((done) => setTimeout(done, 80));
    const { deaf } = window.app.play!;
    delete (performance as { now?: unknown }).now;
    return deaf;
  })).toBe(true);
  await settled(page);
  await page.evaluate(() => (window.app as unknown as { screens: { film: (id: string, done: () => void) => void } }).screens.film('bell', () => undefined));
  await page.locator('.tell').tap();
  await page.waitForTimeout(400);
  const crab = (await page.locator('.scuttle').boundingBox())!;
  expect(crab.x).toBeGreaterThan(0);
  expect(crab.x + crab.width).toBeLessThan(page.viewportSize()!.width);
});

test('a film and a talk show quietly how far they have got', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  for (let i = 1; i <= 3; i++) {
    const tell = page.locator('.tell');
    await expect(tell.locator('.steps b')).toHaveCount(3);
    await expect(tell.locator('.steps b.gone')).toHaveCount(i);
    // Said to whoever listens, and the dots themselves are not.
    await expect(tell).toHaveAccessibleName(new RegExp(`, ${i} of 3$`));
    await tell.tap();
  }
  const say = page.locator('.say');
  await expect(say).toContainText('No radio');
  const lines = await say.locator('.steps b').count();
  expect(lines).toBeGreaterThan(1);
  await expect(say).toHaveAccessibleName(new RegExp(`, 1 of ${lines}$`));
  await say.tap();
  await expect(say.locator('.steps b.gone')).toHaveCount(2);
  // Too many dots to take in at a look are two numbers.
  await page.evaluate(() => (window.app as unknown as { screens: { talk: (lines: string[][], done: () => void) => void } }).screens.talk(Array.from({ length: 9 }, () => ['mara', 'Aye.']), () => undefined));
  await expect(say.locator('.steps')).toHaveText('1/9');
  await expect(say.locator('.steps b')).toHaveCount(0);
});
