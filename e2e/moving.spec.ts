import { expect, test, type Page } from '@playwright/test';
import { seal } from '../src/travel';
import { open, settled, veteran, watch } from './helpers';

const STORY = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience wake'.split(' ');
const slow = { timeout: 60_000 };
const use = async (page: Page, code: string): Promise<void> => {
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: /^Move the game/ }).tap();
  await page.getByLabel('A code from another device').fill(code);
  await page.getByRole('button', { name: /^Use this code/ }).tap();
};

test('a waiting watch goes to another device with the game, and what came is said', async ({ page, browser }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { (window as unknown as { copied: string }).copied = text; } } }));
  await open(page, veteran());
  await page.evaluate(() => window.app.watch(3));
  await settled(page);
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: /^Move the game/ }).tap();
  await expect(page.locator('.move')).toContainText('turns already played cannot be taken back there');
  await page.getByRole('button', { name: /^Copy the code/ }).tap();
  await expect(page.getByRole('button', { name: /^Copy the code/ })).toContainText('Copied', slow);
  const code = await page.evaluate(() => (window as unknown as { copied: string }).copied);

  const other = await (await browser.newContext({ hasTouch: true, isMobile: test.info().project.use.isMobile, viewport: { width: 320, height: 568 } })).newPage();
  const errors = watch(other);
  await other.goto(page.url());
  await other.getByRole('button', { name: 'Settings' }).tap();
  await other.getByRole('button', { name: /^Move the game/ }).tap();
  // A code that was cut off says so, and changes nothing.
  await other.getByLabel('A code from another device').fill(code.slice(0, -20));
  await other.getByRole('button', { name: /^Use this code/ }).tap();
  await expect(other.getByRole('alert')).toContainText('not a whole code');
  // The same words once more are read out only when they were gone for a moment.
  await other.evaluate(() => { (window as unknown as { heard: string[] }).heard = []; new MutationObserver((all) => { for (const { target } of all) (window as unknown as { heard: string[] }).heard.push(target.textContent!); }).observe(document.querySelector('[role=alert]')!, { childList: true, characterData: true, subtree: true }); });
  await other.getByRole('button', { name: /^Use this code/ }).tap();
  await expect.poll(() => other.evaluate(() => (window as unknown as { heard: string[] }).heard.at(-1)), slow).toContain('not a whole code');
  expect(await other.evaluate(() => (window as unknown as { heard: string[] }).heard[0])).toBe('');
  expect(await other.evaluate(() => localStorage.getItem('saltlight-watch'))).toBeNull();
  await other.getByLabel('A code from another device').fill(code);
  await other.getByRole('button', { name: /^Use this code/ }).tap();
  await expect(other.getByRole('status')).toHaveText('Game moved here: mission 12, 22 stars. A night watch is waiting.', slow);
  await expect(other.getByRole('button', { name: /^Night watch/ })).toContainText('Go on, turn 1');
  await other.getByRole('button', { name: /^Night watch/ }).tap();
  await other.getByRole('button', { name: /^Another place/ }).tap();
  await settled(other);
  expect(errors).toEqual([]);
  await other.close();
});

test('while a watch waits, a lamp on the chart leads to it, and is in the way of no mission', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, veteran({ stars: Object.fromEntries(STORY.map((id) => [id, 1])) }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  const lamp = page.getByRole('button', { name: 'Night watch: Go on, turn 1' });
  await expect(page.locator('.lantern')).toHaveCount(0);
  await page.evaluate(() => window.app.watch(3));
  await settled(page);
  await page.evaluate(() => window.app.chart());
  for (let sheet = 0; sheet < 3; sheet++) {
    await expect(lamp).toBeVisible();
    const boxes = (which: string) => page.locator(which).evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect));
    const [[sign], others] = [await boxes('.lantern'), await boxes('.spot, .leaf')];
    expect(Math.min(sign!.width, sign!.height)).toBeGreaterThanOrEqual(44);
    // The rules for the drawing of the chart do not reach the picture on the sign.
    expect((await boxes('.lantern svg'))[0]!.width).toBe(24);
    expect(await page.locator('.lantern path').first().evaluate((one) => getComputedStyle(one).stroke)).not.toBe('rgb(12, 19, 24)');
    expect(others.filter((one) => one.left < sign!.right && one.right > sign!.left && one.top < sign!.bottom && one.bottom > sign!.top)).toEqual([]);
    await page.locator('.leaf').tap();
  }
  await lamp.tap();
  await expect(page.getByRole('button', { name: /^Another place/ })).toContainText('Go on, turn 1');
  // Back to where one came from.
  await page.getByRole('button', { name: 'Back' }).tap();
  await expect(page.locator('.screens.chart')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the line that leads to another mission adds no height to the card of a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, veteran({ stars: { landfall: 3, road: 2, infirmary: 3, boilers: 2 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^Would be of use here: bandages/ }).tap();
  const back = page.getByRole('button', { name: /^Reward: .* “The Drowned Chapel”/ });
  expect((await back.boundingBox())!.height).toBeLessThanOrEqual(48);
  await expect(page.locator('.about .yes')).toBeInViewport();
});

test('on a phone on its side the faces of the crew are whole', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await open(page, veteran());
  await page.evaluate(() => window.app.watch(3));
  await settled(page);
  const faces = await page.locator('.row .crew button').evaluateAll((all) => all.map((one) => {
    const [face, count] = [one.querySelector('img')!, one.querySelector(':scope > b')!];
    const { width } = face.getBoundingClientRect();
    // The face is a square as wide as its place, as far down as it is told to stand. The number begins about where it ends.
    const ends = face.getBoundingClientRect().top + parseFloat(getComputedStyle(face).objectPosition.split(' ')[1]!) + width;
    return { fit: getComputedStyle(face).objectFit, width, under: ends - count.getBoundingClientRect().top };
  }));
  expect(faces).toHaveLength(4);
  for (const { fit, width, under } of faces) {
    expect(fit).toBe('contain');
    expect(under).toBeLessThanOrEqual(6);
    expect(width).toBeGreaterThanOrEqual(36);
  }
});

test('nothing out of a code or a saved game is run on a page', async ({ page }) => {
  await open(page, veteran());
  await page.evaluate(() => window.app.watch(3));
  await settled(page);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('saltlight-watch')!));
  const mark = '<img src=x onerror="window.taken=1">';
  const board = kept.battle;
  board.turn = mark;
  await page.reload();
  // A battle like that is not taken, and what is left of the game is offered.
  await use(page, seal({ campaign: { ...veteran(), lost: mark }, daily: null, feats: [mark], riddles: [mark], today: null, battles: { watch: kept } }));
  await expect(page.getByRole('alert')).toContainText('Not everything in this code is known here', slow);
  await page.getByRole('button', { name: /^Use this code/ }).tap();
  await expect(page.locator('.came')).toContainText('did not come through whole', slow);
  // The pages themselves, with a mark for every number and every name that nobody has looked at before.
  const left = await page.evaluate(async (mark) => {
    const app = window.app as any;
    const found: string[] = [];
    const look = (where: string): void => { if (document.querySelector('img[src=x]')) found.push(where); };
    const visit = (where: string, go: () => void): void => {
      go();
      look(where);
    };
    const { campaign } = app;
    const changes: [string, object][] = [
      ['salvage', { salvage: mark }], ['stars', { stars: { ...campaign.stars, landfall: mark } }], ['health', { crew: { ...campaign.crew, mara: { hp: mark, upgrades: [mark] } } }], ['records', { watch: mark, sea: mark }],
      ['names', { lost: mark, learned: [mark], seen: [mark], home: [mark], dares: [mark], met: [mark], grim: [mark], ways: [mark], ended: { of: mark, how: mark } }], ['fire', { fire: { heard: [mark], waits: mark, of: mark, bonds: { [mark]: mark } } }],
    ];
    for (const [name, change] of changes) for (const where of ['title', 'chart', 'camp', 'home', 'left', 'watches', 'riddling', 'options']) visit(`${name} on ${where}`, () => { app.campaign = { ...campaign, ...change }; app[where](); });
    app.campaign = campaign;
    app.daily = { day: mark, best: mark, streak: mark, record: mark };
    app.today = app.daily;
    for (const where of ['title', 'watches', 'riddling']) visit(`daily on ${where}`, () => app[where]());
    app.daily = app.today = null;
    app.watch(3);
    const { play } = app;
    const plain = play.battle;
    const units = (change: object): object => ({ units: plain.units.map((unit: object) => ({ ...unit, ...change })) });
    const boards: [string, object][] = [
      ['turn', { turn: mark }], ['beaten', { beaten: mark }], ['hp', units({ hp: mark })], ['maxHp', units({ maxHp: mark })], ['charges', units({ charges: { harpoon: mark, arc: mark, flare: mark, patch: mark } })],
      ['mods', units({ mods: Object.fromEntries(['hook', 'harpoon', 'rivet', 'pinch', 'spit'].map((id) => [id, { text: mark, name: mark, damage: mark, range: mark, charges: mark }])) })], ['stuck', units({ stuck: mark, held: [mark], count: mark })],
      ['dare', { dare: { id: 'toll-hurt', kind: 'hurt', n: mark, count: mark, pays: mark, state: 'open' } }], ['goal', { goal: { kind: 'survive', turns: mark } }], ['fallen', { fallen: ['mara'], falls: [{ kind: 'mara', turn: mark, blows: [{ amount: mark, by: mark, with: mark, cause: mark }], sea: false }] }],
    ];
    for (const [name, change] of boards) {
      visit(`board: ${name}`, () => { play.battle = { ...plain, ...change }; play.dare = null; play.old = ''; play.rewinds = mark; play.refresh(); });
      for (const unit of plain.units.slice(0, 3)) visit(`board: ${name}, chosen`, () => play.select(unit.id));
      visit(`board: ${name}, an attack`, () => play.choose(plain.units[0].attacks[0]));
      visit(`board: ${name}, a creature`, () => { play.looked = plain.units.find((unit: { side: string }) => unit.side === 'foe').id; play.more = true; play.refresh(); });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      look(`board: ${name}, the signs`);
      visit(`result: ${name}`, () => app.watchOver('watch', 'pier', { ...plain, ...change }, false, { turns: [mark], best: mark, left: mark, to: () => {} }));
      app.screens.close();
    }
    return found;
  }, mark);
  expect(left).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { taken?: number }).taken)).toBeUndefined();
});

test('the way to another mission and back keeps the dare, and does not stop on the button that begins', async ({ page }) => {
  await open(page, veteran({ stars: { landfall: 3, road: 2, infirmary: 3, boilers: 2 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.locator('.dared').tap();
  await page.locator('[data-go=dare]').first().tap();
  const line = page.getByRole('button', { name: /^Would be of use here: bandages/ });
  const task = await page.locator('.about .task').textContent();
  await line.focus();
  await page.keyboard.press('Enter');
  const back = page.getByRole('button', { name: /^Reward: .* “The Drowned Chapel”/ });
  await expect(back).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(line).toBeFocused();
  await expect(page.locator('.dared')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.about .task')).toHaveText(task!);
});
