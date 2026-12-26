import { expect, test } from '@playwright/test';
import type { Battle } from '../src/game/state';
import { go, open, settled, skip, veteran, watch } from './helpers';

const STORY = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience wake'.split(' ');
const ASIDE = 'store office gallery rope boy constance shift'.split(' ');

test('what waits from another mission is on the card, on the board and in what somebody says', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ stars: { landfall: 3, road: 2, infirmary: 3, boilers: 2 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  // Before: what can be had, and where.
  await expect(page.getByRole('button', { name: 'Could wait here: bandages' })).toBeVisible();
  await page.getByRole('button', { name: 'Could wait here: bandages' }).tap();
  await expect(page.locator('.helps')).toContainText('Still to be had: The Lamp Store');
  await page.getByRole('button', { name: 'Back', exact: true }).tap();
  await page.getByRole('button', { name: 'On the way: The Lamp Store' }).tap();
  await expect(page.locator('.about')).toContainText('Of use later: bandages');
  // Afterwards it waits, and whoever plays sees where.
  await page.evaluate(() => {
    const { app } = window as unknown as { app: { campaign: { stars: Record<string, number> }; chart: () => void } };
    app.campaign.stars.store = 2;
    app.chart();
  });
  await page.getByRole('button', { name: /^5\. The Drowned Chapel/ }).tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await skip(page);
  await settled(page);
  await expect(page.locator('.hint')).toContainText('The Lamp Store: bandages.');
  await expect(page.locator('.bark')).toContainText('Bandages from the store.');
  expect(await page.evaluate(() => window.app.play!.battle.props.some(({ kind, x, y }) => kind === 'medicine' && x === 3 && y === 6))).toBe(true);
  // The first order is enough of that.
  await page.evaluate(() => { const play = window.app.play!; void play.send({ do: 'move', id: play.battle.units.find(({ kind }) => kind === 'mara')!.id, to: { x: 2, y: 7 } }); });
  await settled(page);
  await expect(page.locator('.hint')).not.toContainText('The Lamp Store');
  expect(errors).toEqual([]);
});

test('what would make a dare harder stays away from it, and the card says so', async ({ page }) => {
  await open(page, veteran({ stars: { ...veteran().stars, rope: 2 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^10\. The Cisterns/ }).tap();
  await expect(page.locator('.parcels')).toContainText('Waits here: a pump');
  await page.getByRole('button', { name: /^Dare/ }).tap();
  await page.getByRole('button', { name: /^Let the sea have 6 creatures/ }).tap();
  await expect(page.locator('.parcels')).toContainText('Not with this dare: a pump');
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await settled(page);
  expect(await page.evaluate(() => { const { helps, flood, dare } = window.app.play!.battle; return [helps, flood, dare?.id]; })).toEqual([undefined, 1, 'cisterns-drown']);
});

test('after a defeat somebody says what they know now, and after a win nobody does', async ({ page }) => {
  await open(page, veteran());
  await go(page, 'The Raking Floors');
  await page.evaluate(() => {
    const play = window.app.play! as unknown as { battle: Battle; send: (command: { do: 'end' }) => Promise<void> };
    play.battle = { ...play.battle, props: play.battle.props.map((prop) => (prop.hp === undefined ? prop : { ...prop, hp: 1 })), units: play.battle.units.map((unit) => (unit.side === 'crew' ? unit : { ...unit, x: 3, y: 4, intents: [{ attack: 'pinch' as const, aim: { dir: 2 as const } }] })).filter((unit, i, all) => unit.side === 'crew' || all.findIndex(({ side }) => side === 'foe') === i) };
    void play.send({ do: 'end' });
  });
  await expect(page.locator('.lost')).toContainText('The engine is broken.', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Try again' }).tap();
  await expect(page.locator('.bark')).toContainText('They come for it, not for us.');
});

for (const [width, height] of [[320, 568], [390, 664], [740, 360]] as const) test(`in Polish the parcels fit on ${width}×${height}, on both sides of the card`, async ({ browser }) => {
  const page = await (await browser.newContext({ locale: 'pl-PL', viewport: { width, height }, hasTouch: true })).newPage();
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.02em; }';
    document.head.append(style);
  }));
  await open(page, veteran());
  let seen = 0;
  for (const aside of [ASIDE, []]) {
    for (const id of [...STORY.slice(4), ...ASIDE]) {
      const found = await page.evaluate(([won, one]) => {
        const { app } = window as unknown as { app: { campaign: { stars: Record<string, number> }; screens: { point: (id: string) => void }; chart: () => void } };
        app.campaign.stars = Object.fromEntries((won as string[]).map((name) => [name, 2]));
        app.screens.point(one as string);
        app.chart();
        const paper = document.querySelector('.page')!;
        const over = (): number => Math.max(paper.scrollHeight - paper.clientHeight, paper.scrollWidth - paper.clientWidth);
        const button = document.querySelector<HTMLElement>('.parcels');
        if (!button) return null;
        const box = button.getBoundingClientRect();
        const front = over();
        // Neither the faces nor the big button lie under the finger.
        const free = button.contains(document.elementFromPoint(box.right - 14, box.top + box.height / 2));
        const faces = document.querySelector('.about .goes')!.getBoundingClientRect();
        const clear = document.querySelector('.about .parcels .parcel')!.getBoundingClientRect().left >= faces.right || box.bottom <= faces.top + 8;
        button.click();
        return { front, back: over(), high: box.height, wide: box.width, free, clear };
      }, [[...STORY.slice(0, Math.max(STORY.indexOf(id), 18)), ...aside].filter((name) => name !== id), id] as const);
      if (!found) continue;
      seen += 1;
      expect(found, id).toMatchObject({ free: true, clear: true });
      expect(Math.max(found.front, found.back), id).toBeLessThanOrEqual(1);
      expect(Math.min(found.high, found.wide), id).toBeGreaterThanOrEqual(44);
    }
  }
  expect(seen).toBeGreaterThan(20);
});
