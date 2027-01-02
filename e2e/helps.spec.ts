import { expect, test } from '@playwright/test';
import type { Battle } from '../src/game/state';
import { go, open, settled, skip, tapCell, veteran, watch } from './helpers';

const STORY = 'landfall road infirmary boilers toll raking engine cottage choir cisterns causeway lamp ebb wrecks channel legs tide nine castoff cargo lightship patience wake'.split(' ');
const ASIDE = 'store office gallery rope boy constance shift'.split(' ');

test('what waits from another mission is on the card, on the board and in what somebody says', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ stars: { landfall: 3, road: 2, infirmary: 3, boilers: 2 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  // Before: what can be had, and where.
  // The line names the other place, and one tap leads there.
  const link = page.getByRole('button', { name: 'Would be of use here: bandages (The Lamp Store). Show on the chart' });
  expect(await link.evaluate((one) => getComputedStyle(one, '::after').content)).toBe('"›"');
  await link.tap();
  // Another mission is on the card now: it says why, and leads back.
  await expect(page.locator('.about')).toContainText('The Lamp Store');
  await page.getByRole('button', { name: 'Reward: bandages for the mission “The Drowned Chapel”. Go back' }).tap();
  await expect(page.locator('.about > div > b')).toHaveText('The Drowned Chapel');
  await link.tap();
  // Somebody who looks elsewhere and comes back reads the usual line.
  await page.getByRole('button', { name: /^5\. The Drowned Chapel/ }).tap();
  await page.getByRole('button', { name: /^On the way: The Lamp Store/ }).tap();
  await expect(page.locator('.parcels.back')).toHaveCount(0);
  // What it does is said there, before it has been won.
  await page.locator('.parcels').tap();
  await expect(page.locator('.helps')).toContainText('Whoever walks there hurt gets 3 health back.');
  await page.locator('.dares .round').tap();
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

test('a battle saved before the raft was there says nothing of a raft', async ({ page }) => {
  await open(page, veteran({ stars: { ...veteran().stars, office: 2 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^11\. The Causeway/ }).tap();
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await settled(page);
  await expect(page.locator('.hint')).toContainText('a raft');
  // As the version before saved it: the help is written down, and the rubble still lies where the raft is now.
  const old = await page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('saltlight-battle')!) as { battle: { terrain: string[] }; turns: { terrain: string[] }[] };
    for (const battle of [kept.battle, ...kept.turns]) battle.terrain = battle.terrain.map((ground) => (ground === 'raft' ? 'rubble' : ground));
    return JSON.stringify(kept);
  });
  await page.addInitScript((battle) => localStorage.setItem('saltlight-battle', battle), old);
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await settled(page);
  expect(await page.evaluate(() => [window.app.play!.battle.helps, window.app.play!.battle.terrain.includes('raft')])).toEqual([['office-causeway'], false]);
  await expect(page.locator('.hint')).not.toContainText('a raft');
  // Long enough for whoever would have spoken.
  await page.waitForTimeout(2500);
  await expect(page.locator('.bark', { hasText: 'The raft of the harbour master' })).toHaveCount(0);
});

test('what would make a dare harder stays away from it, and the card says so', async ({ page }) => {
  await open(page, veteran({ stars: { ...veteran().stars, office: 2 } }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^11\. The Causeway/ }).tap();
  await expect(page.locator('.parcels')).toContainText('Waits here: a raft');
  await page.getByRole('button', { name: /^Dare/ }).tap();
  await page.getByRole('button', { name: /^The creatures fell 2 of their own/ }).tap();
  await expect(page.locator('.parcels')).toContainText('Not with this dare: a raft');
  // It has nothing else to say about this place, so there is no back to turn to.
  await expect(page.getByRole('button', { name: 'Not with this dare: a raft' })).toHaveCount(0);
  await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
  await settled(page);
  expect(await page.evaluate(() => { const { helps, terrain, dare } = window.app.play!.battle; return [helps, terrain.includes('raft'), dare?.id]; })).toEqual([undefined, false, 'causeway-own']);
});

test('after a defeat somebody points to what would help, the chart shines there, and winning it says what there is now', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ stars: { landfall: 3, road: 2, infirmary: 3, boilers: 2, toll: 2 } }));
  const lose = async (): Promise<void> => {
    await settled(page);
    await page.evaluate(() => {
      const play = window.app.play! as unknown as { battle: Battle; send: (command: { do: 'end' }) => Promise<void> };
      play.battle = { ...play.battle, props: play.battle.props.map((prop) => (prop.hp === undefined ? prop : { ...prop, hp: 1 })), units: play.battle.units.map((unit) => (unit.side === 'crew' ? unit : { ...unit, x: 3, y: 4, intents: [{ attack: 'pinch' as const, aim: { dir: 2 as const } }] })).filter((unit, i, all) => unit.side === 'crew' || all.findIndex(({ side }) => side === 'foe') === i) };
      void play.send({ do: 'end' });
    });
    await expect(page.locator('.lost')).toContainText('The engine is broken.', { timeout: 60_000 });
  };
  await go(page, 'The Raking Floors');
  await lose();
  await expect(page.locator('.lost .way')).toContainText('There are sandbags in the harbour office.');
  // The page is the same when it comes back.
  await page.reload();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.locator('.lost .way')).toContainText('There are sandbags in the harbour office.');
  expect(await page.evaluate(() => (window as unknown as { app: { campaign: { ways: string[] } } }).app.campaign.ways)).toEqual(['office-raking']);
  // Whoever takes the turn back has not been told anything yet.
  await page.getByRole('button', { name: /^Back to the start of turn/ }).first().tap();
  await lose();
  await expect(page.locator('.lost .way')).toContainText('There are sandbags in the harbour office.');
  // Trying again stays the first thing to do, and nobody says it twice.
  await page.getByRole('button', { name: 'Try again' }).tap();
  await lose();
  await expect(page.locator('.lost .way')).toHaveCount(0);
  await page.getByRole('button', { name: 'Leave', exact: true }).tap();
  await page.getByRole('button', { name: 'On the way: The Harbour Office, something useful waits there' }).tap();
  await expect(page.locator('.about')).toContainText('The Harbour Office');
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await skip(page);
  await settled(page);
  await page.evaluate(() => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    const [last] = play.battle.props.filter(({ kind }) => kind === 'crate');
    play.battle = { ...play.battle, props: [{ ...last!, x: mara.x, y: mara.y - 1 }], units: play.battle.units.filter(({ side }) => side === 'crew') };
    play.view.show(play.battle);
    void play.send({ do: 'move', id: mara.id, to: { x: mara.x, y: mara.y - 1 } });
  });
  await expect(page.locator('.gained')).toContainText('You have: sandbags for “The Raking Floors”, a raft for “The Causeway”', { timeout: 60_000 });
  await page.evaluate(() => window.app.chart());
  await expect(page.locator('.spot .lit')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the pump is worked with two taps by whoever stands beside it, and the sea waits a turn', async ({ page }) => {
  await open(page, veteran({ stars: { ...veteran().stars, rope: 2 } }));
  await go(page, 'The Cisterns');
  await page.evaluate(() => {
    const play = window.app.play!;
    const mara = play.battle.units.find(({ kind }) => kind === 'mara')!;
    play.battle = { ...play.battle, marks: [], waves: {}, units: [{ ...mara, x: 4, y: 9 }] };
    play.view.show(play.battle);
    play.select(mara.id);
  });
  await tapCell(page, 5, 9);
  await expect(page.locator('.hint')).toContainText('Work the pump?');
  // Two taps in one moment are one tap of an unsteady finger.
  await page.waitForTimeout(500);
  await tapCell(page, 5, 9);
  await settled(page);
  const lowest = () => page.evaluate(() => window.app.play!.battle.terrain.slice(70).every((kind) => kind === 'water'));
  await page.getByRole('button', { name: 'End turn' }).tap();
  await settled(page);
  expect(await lowest()).toBe(false);
  await tapCell(page, 5, 9);
  await expect(page.locator('.hint')).toContainText('It has given all it had.');
  await page.evaluate(() => void window.app.play!.send({ do: 'end' }));
  await settled(page);
  expect(await lowest()).toBe(true);
});

test('after a defeat somebody says what they know now, and after a win nobody does', async ({ page }) => {
  await open(page, veteran());
  // Nobody has a better advice for this place.
  await go(page, 'The Bell Rope');
  await page.evaluate(() => {
    const play = window.app.play! as unknown as { battle: Battle; send: (command: { do: 'end' }) => Promise<void> };
    play.battle = { ...play.battle, props: play.battle.props.map((prop) => (prop.hp === undefined ? prop : { ...prop, hp: 1 })), units: play.battle.units.map((unit) => (unit.side === 'crew' ? unit : { ...unit, x: 3, y: 4, intents: [{ attack: 'pinch' as const, aim: { dir: 2 as const } }] })).filter((unit, i, all) => unit.side === 'crew' || all.findIndex(({ side }) => side === 'foe') === i) };
    void play.send({ do: 'end' });
  });
  await expect(page.locator('.lost')).toContainText('The bell is broken.', { timeout: 60_000 });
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
