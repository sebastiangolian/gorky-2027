import { expect, test, type Page } from '@playwright/test';
import { scene } from '../tests/helpers';
import { endTurn, go, open, settled, tapCell, veteran, watch } from './helpers';

/** Mara with Rook beside her and a creature over the corner: only the anchor gets to it, and it goes through Rook. */
const corner = (page: Page, rook: number) => page.evaluate((hp) => {
  const play = window.app.play!;
  const { w, terrain, units } = play.battle;
  const [mara, engineer] = ['mara', 'rook'].map((kind) => units.find((one) => one.kind === kind)!);
  const shuck = { ...units.find(({ side }) => side === 'foe')!, kind: 'shuck' as const, size: 1 as const, hp: 3, maxHp: 3, intents: [] };
  const land = [...terrain];
  for (let y = 3; y <= 6; y++) for (let x = 1; x <= 4; x++) land[y * w + x] = 'floor';
  play.battle = { ...play.battle, terrain: land, waves: {}, marks: [], props: [], units: [{ ...mara!, x: 2, y: 5 }, { ...engineer!, x: 1, y: 5, hp }, { ...shuck, x: 3, y: 4 }] };
  play.view.show(play.battle);
  play.refresh();
}, rook);

const start = async (page: Page): Promise<void> => {
  await open(page, veteran());
  await go(page, 'The Boiler House');
};

test('a tap out of reach does not put a blow on friends in the place of the chosen one', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await corner(page, 8);
  await page.getByRole('button', { name: /^Boat hook/ }).tap();
  await tapCell(page, 3, 4);
  await expect(page.locator('.hint')).toContainText('Out of reach. Boat hook only hits the next cell.');
  await expect(page.locator('.hint .yes')).toHaveCount(0);
  await expect(page.locator('.hint')).not.toContainText('instead');
  expect(errors).toEqual([]);
});

test('a tap with nothing in hand says that the other blow would hurt our own side', async ({ page }) => {
  await start(page);
  await corner(page, 8);
  await page.evaluate((barrel) => {
    const play = window.app.play!;
    const [mara, engineer, shuck] = play.battle.units;
    const other = { ...engineer!, id: 900, x: 4, y: 6 };
    play.battle = { ...play.battle, props: [barrel], units: [{ ...mara!, x: 2, y: 6, charges: { ...mara!.charges, harpoon: 0 } }, { ...engineer!, x: 3, y: 3 }, { ...shuck!, x: 3, y: 6 }, other] };
    play.view.show(play.battle);
    play.refresh();
  }, { ...scene(['o']).props[0]!, id: 901, x: 3, y: 5 });
  for (let tap = 0; tap < 2; tap++) {
    await tapCell(page, 3, 6);
    await expect(page.locator('.hint')).toContainText('Boat hook would also hurt your own side.');
    await expect(page.locator('.hint .yes')).toHaveCount(0);
  }
});

test('the red button has a skull only when somebody falls', async ({ page }) => {
  await start(page);
  for (const [hp, fatal] of [[8, false], [2, true]] as const) {
    await corner(page, hp);
    await page.getByRole('button', { name: /^Anchor swing/ }).tap();
    const yes = page.locator('.hint .yes.harm');
    await expect(yes).toContainText(fatal ? 'Rook falls' : 'Rook −2');
    // The skull is the only sign with these sockets.
    await expect(yes.locator('svg circle')).toHaveCount(fatal ? 2 : 0);
    await page.locator('.hint .no').tap();
  }
});

test('a dare that is lost is said in words, with the reason', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const play = window.app.play!;
    const { units } = play.battle;
    play.battle = { ...play.battle, waves: {}, dare: { id: 'boilers-swift', kind: 'swift', n: 1, pays: 1, count: 0, state: 'open' }, units: units.map((one) => (one.side === 'foe' ? { ...one, intents: [] } : one)) };
    play.view.show(play.battle);
    play.refresh();
  });
  await endTurn(page);
  await expect(page.locator('.lampline')).toHaveText('The dare is lost: too late.', { timeout: 60_000 });
  await settled(page);
});

for (const [w, h] of [[412, 865], [320, 568]] as const) {
  test(`what happened so far says who is who, on ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, veteran());
    await page.getByRole('button', { name: /^Continue/ }).tap();
    await page.getByRole('button', { name: 'Notes' }).tap();
    await page.getByRole('button', { name: 'What happened so far' }).tap();
    const faces = page.locator('.faces li');
    await expect(faces).toHaveText(['Mara', 'Rook', 'Juno', 'Hessel']);
    const boxes = await faces.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect));
    expect(new Set(boxes.map(({ y }) => Math.round(y))).size).toBe(1);
    expect(Math.max(...boxes.map(({ right }) => right))).toBeLessThanOrEqual(w);
    await expect(page.getByRole('button', { name: 'Back' })).toBeInViewport();
  });
}
