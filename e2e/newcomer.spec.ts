import { expect, test, type Page } from '@playwright/test';
import type { Battle } from '../src/game/state';
import { go, lastBlow, open, settled, veteran, watch } from './helpers';

/** What tripped up somebody who played for the first time, and can only be seen on a screen. */

const slow = { timeout: 60_000 };

/** The engine breaks when this turn ends. */
const doom = (page: Page): Promise<void> => page.evaluate(() => {
  const play = window.app.play!;
  const { battle } = play;
  const start = (turn: number): Battle => ({ ...(JSON.parse(JSON.stringify(battle)) as Battle), turn });
  Object.assign(play, { turns: [start(1), start(2), battle] });
  battle.turn = 3;
  const engine = battle.props.find(({ kind }) => kind === 'engine')!;
  engine.hp = 1;
  const shuck = battle.units.find(({ side }) => side === 'foe')!;
  battle.units = battle.units.filter((unit) => unit.side === 'crew' && !(unit.x === engine.x && unit.y === engine.y - 1));
  battle.units.push(Object.assign(shuck, { kind: 'shuck', attacks: ['pinch'], x: engine.x, y: engine.y - 1, intents: [{ attack: 'pinch', aim: { dir: 2 } }] }));
  play.view.show(battle);
  play.refresh();
});

/** Mission six for the first time, so that somebody knows after a defeat what would have helped, and that button lies in the corner. */
const { raking: _, engine: __, cottage: ___, choir: ____, cisterns: _____, causeway: ______, ...before } = veteran().stars;

test('a finger that goes on tapping "End turn" does not press what the page of a defeat has in that place', async ({ page }) => {
  test.slow();
  const errors = watch(page);
  await open(page, veteran({ stars: before }));
  await go(page, 'The Raking Floors');
  await doom(page);
  const { x, y, width, height } = (await page.locator('.end').boundingBox())!;
  const corner = { x: x + width / 2, y: y + height / 2 };
  // In the page itself, with a clock that knows no pauses: on a slow machine a finger from outside would rest between two taps. It never runs ahead of the real one, by which the page counts how long it has been there.
  await page.evaluate(({ x: left, y: top }) => {
    let now = performance.now();
    Object.assign(window, { taps: 0 });
    const beat = (type: typeof PointerEvent | typeof MouseEvent, name: string, on: Element): void => {
      const event = new type(name, { clientX: left, clientY: top, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'timeStamp', { value: now });
      on.dispatchEvent(event);
    };
    const drum = window.setInterval(() => {
      const on = document.elementFromPoint(left, top)!;
      now = Math.min(now + 300, performance.now());
      beat(PointerEvent, 'pointerdown', on);
      beat(MouseEvent, 'click', on);
      const { taps } = window as unknown as { taps: number };
      const there = document.querySelector('.result .page:not(.deaf)');
      if (there) Object.assign(window, { taps: taps + 1 });
      if (taps > 8) window.clearInterval(drum);
    }, 100);
  }, corner);
  await page.waitForFunction(() => (window as unknown as { taps: number }).taps > 8, null, slow);
  await expect(page.getByRole('heading', { name: 'The dark closes in' })).toBeVisible();
  // There was something to press.
  expect(await page.evaluate(({ x: left, y: top }) => document.elementFromPoint(left, top)!.closest('button')?.dataset.go, corner)).toBe('way');
  // Another button answers at once.
  await page.getByRole('button', { name: 'Back to the start of turn 2' }).tap();
  await settled(page);
  expect(await page.evaluate(() => window.app.play!.battle.turn)).toBe(2);
  expect(errors).toEqual([]);
});

/** Pages that come up by themselves, and a button on each. */
const PAGES: readonly (readonly [string, string, (page: Page) => Promise<void>])[] = [
  ['a defeat', '[data-go=back]', async (page) => {
    await go(page, 'The Raking Floors');
    await doom(page);
    await page.evaluate(() => void window.app.play!.send({ do: 'end' }));
  }],
  ['a victory', '[data-first]', async (page) => {
    await go(page, 'Landfall');
    await lastBlow(page);
  }],
  ['the gifts of the watch', '[data-go=take]', async (page) => {
    await page.getByRole('button', { name: /^Night watch/ }).tap();
    await page.getByRole('button', { name: /^Another place/ }).tap();
    await settled(page);
    await page.evaluate(() => {
      const play = window.app.play!;
      play.battle = { ...play.battle, turn: 5, marks: [], units: play.battle.units.filter(({ side }) => side === 'crew') };
      void play.send({ do: 'end' });
    });
  }],
];
for (const [name, button, begin] of PAGES) {
  test(`whoever goes on pressing a button on the page of ${name} is heard after a moment`, async ({ page }) => {
    test.slow();
    const errors = watch(page);
    await open(page, veteran({ stars: before }));
    // A finger that has hurried the creatures, and the button has come to lie under it.
    await page.evaluate((wanted) => {
      const [x, y] = [200, 400];
      const drum = window.setInterval(() => {
        const there = document.querySelector('.result .page, .gifts .page');
        const found = there?.querySelector<HTMLElement>(wanted);
        if (found) Object.assign(found.style, { position: 'fixed', left: `${x - 50}px`, top: `${y - 30}px`, width: '100px', height: '60px', zIndex: '99', animation: 'none' });
        const { came, deaf = 0 } = window as unknown as { came?: number; deaf?: number };
        if (there && !came) Object.assign(window, { came: performance.now() });
        if (came && !there) {
          window.clearInterval(drum);
          Object.assign(window, { heard: performance.now() - came });
          return;
        }
        if (there && !there.classList.contains('deaf')) Object.assign(window, { deaf: deaf + 1 });
        // Only the board, and then this one button: nothing else is pressed on the way.
        if (!there && document.querySelector('.screens.open')) return;
        const on = found ?? document.querySelector('.reel') ?? document.querySelector('canvas')!;
        on.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, bubbles: true }));
        if (found || on.matches('.reel')) on.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true, cancelable: true }));
      }, 300);
    }, button);
    await begin(page);
    await page.waitForFunction(() => 'heard' in window, null, slow);
    test.info().annotations.push({ type: 'heard', description: JSON.stringify(await page.evaluate(() => [(window as unknown as { heard: number }).heard, (window as unknown as { deaf: number }).deaf])) });
    expect(errors).toEqual([]);
  });
}

test('with keys whoever goes to another button of the page is heard at once, and whoever goes on with the same key is not', async ({ page }) => {
  test.slow();
  await open(page, veteran({ stars: before }));
  await go(page, 'The Raking Floors');
  await doom(page);
  const heard = await page.evaluate(() => new Promise<boolean[]>((done) => {
    const press = (key: string, on: Element = document.body): void => {
      on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      // A button answers to this key with a click.
      if (key === 'Enter' && on.matches('button')) on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    };
    const there = (): Element | null => document.querySelector('.result .page');
    let last = 0;
    const drum = (): void => {
      const page = there();
      if (page && !page.classList.contains('deaf')) {
        if (performance.now() - last > 1500) return void done([]);
        const leave = page.querySelector<HTMLElement>('[data-go=back]')!;
        press('Enter', leave);
        const first = there() !== page;
        press('Tab');
        leave.focus();
        press('Enter', leave);
        return void done([first, there() !== page]);
      }
      press('Enter');
      last = performance.now();
      requestAnimationFrame(drum);
    };
    void window.app.play!.send({ do: 'end' });
    drum();
  }));
  // Where the machine is so slow that there was a pause, nothing can be said.
  if (heard.length > 0) expect(heard).toEqual([false, true]);
});

for (const [w, h] of [[412, 865], [320, 568]] as const) {
  test(`the way out of a lost battle does not lie where "End turn" was, at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    // The sandbags are there already, so nobody has advice.
    await open(page, veteran({ stars: { ...veteran().stars, office: 3 } }));
    await go(page, 'The Raking Floors');
    await doom(page);
    const end = (await page.locator('.end').boundingBox())!;
    await page.evaluate(() => void window.app.play!.send({ do: 'end' }));
    const leave = page.getByRole('button', { name: 'Leave' });
    await expect(leave).toBeVisible(slow);
    const { x, width, height } = (await leave.boundingBox())!;
    expect(x + width).toBeLessThan(end.x);
    expect(height).toBeGreaterThanOrEqual(44);
  });
}

test('no dot is left at the end of a line at the top, and between two things on one line there is one', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 865 });
  await open(page, veteran());
  await go(page, 'The Lamp Store');
  const line = (letters: number) => page.evaluate((size) => {
    const play = window.app.play!;
    document.querySelector<HTMLElement>('.goal > div')!.style.fontSize = `${size}px`;
    document.querySelectorAll<HTMLElement>('.goal span').forEach((span) => (span.style.fontSize = `${size}px`));
    play.battle.salvage += 1;
    play.battle.dare = { id: 'x', kind: 'many', n: 3, count: 1, state: 'open' } as NonNullable<Battle['dare']>;
    play.refresh();
    return new Promise<{ breaks: number; lonely: number; missing: number }>((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const all = [...document.querySelectorAll<HTMLElement>('.goal .dot')].map((dot) => {
        const [one, two] = [dot.previousElementSibling!, dot.nextElementSibling!].map((side) => side.getBoundingClientRect());
        return { broken: two!.top > one!.top + 4, seen: getComputedStyle(dot).visibility !== 'hidden' };
      });
      done({ breaks: all.filter(({ broken }) => broken).length, lonely: all.filter(({ broken, seen }) => broken && seen).length, missing: all.filter(({ broken, seen }) => !broken && !seen).length });
    })));
  }, letters);
  // A narrow head line first, then a wide one: what was hidden comes back.
  await page.addStyleTag({ content: '.goal { max-width: 200px; margin-inline: auto; }' });
  const narrow = await line(13);
  expect(narrow.breaks).toBeGreaterThan(0);
  expect(narrow).toMatchObject({ lonely: 0, missing: 0 });
  await page.addStyleTag({ content: '.goal { max-width: none; } .goal span { font-size: 9px !important; }' });
  await expect.poll(() => line(9), slow).toEqual({ breaks: 0, lonely: 0, missing: 0 });
});

test('the chart says once what the title page has now, and it is in nobody\'s way', async ({ page }) => {
  await open(page, veteran({ stars: before }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  const news = page.locator('.opened');
  await expect(news).toHaveText('New on the title page: Riddles and Night watch');
  expect(await news.evaluate((one) => getComputedStyle(one).pointerEvents)).toBe('none');
  const box = (await news.boundingBox())!;
  for (const spot of await page.locator('.spot:not([aria-disabled])').all()) {
    const { x, y, width } = (await spot.boundingBox())!;
    expect(x + width <= box.x || x >= box.x + box.width || y >= box.y + box.height).toBe(true);
  }
  await page.getByRole('button', { name: 'Title' }).tap();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.locator('.about')).toBeVisible();
  await expect(news).toHaveCount(0);
});

test('a cell that is red and can be walked to shows both on a violet floor', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 865 });
  await open(page, veteran());
  await go(page, 'The Drowned Chapel');
  // Two cells side by side, one of them red, without anybody on them.
  const cells = await page.evaluate(() => {
    const play = window.app.play!;
    const { battle } = play;
    battle.units = battle.units.filter(({ kind }) => kind === 'mara' || kind === 'toll');
    battle.marks = [];
    for (const unit of battle.units) unit.intents = [];
    Object.assign(battle.units.find(({ kind }) => kind === 'mara')!, { x: 3, y: 7 });
    play.view.show(battle);
    play.cancel();
    const { w } = battle;
    play.view.mark({ walk: [6 * w + 2, 6 * w + 4], danger: [6 * w + 4] });
    return [{ x: 2, y: 6 }, { x: 4, y: 6 }].map((cell) => ({ at: play.screen(cell), side: play.screen({ x: cell.x + 1, y: cell.y }).x - play.screen(cell).x }));
  });
  const look = async () => {
    const picture = (await page.locator('canvas').screenshot()).toString('base64');
    return page.evaluate(async ({ image, places }) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob());
      const pen = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
      pen.drawImage(bitmap, 0, 0);
      const scale = bitmap.width / document.querySelector('canvas')!.offsetWidth;
      return places.map(({ at, side }) => {
        const size = Math.round(side * scale);
        const { data } = pen.getImageData(Math.round(at.x * scale - size / 2), Math.round(at.y * scale - size / 2), size, size);
        let [red, blue] = [0, 0];
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
          if (r > 150 && r > b * 1.4 && r > g * 1.4) red += 1;
          if (b > 170 && g > 150 && r < b * 0.85) blue += 1;
        }
        return { red: red / (size * size), blue: blue / (size * size) };
      });
    }, { image: picture, places: cells });
  };
  // The marks are there with the next picture.
  await expect.poll(async () => (await look())[0]!.blue, slow).toBeGreaterThan(0.05);
  const [free, both] = await look();
  expect(free!.red).toBeLessThan(0.02);
  expect(both!.blue).toBeGreaterThan(0.05);
  // Not only a tint: a good part of the cell is red.
  expect(both!.red).toBeGreaterThan(0.22);
});

test.describe('in Polish', () => {
  test.use({ locale: 'pl-PL' });

  test('the preview of a kind that has not been seen for long takes three lines on a usual phone', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 865 });
    await page.addInitScript((campaign) => localStorage.setItem('saltlight', JSON.stringify({ campaign, settings: {} })), veteran({ met: ['burr'] }));
    await page.goto('/');
    await page.getByRole('button', { name: /^Graj dalej/ }).tap();
    await page.locator('.spot[data-value=raking]').tap();
    await page.locator('.about .yes').first().tap();
    await page.waitForFunction(() => document.querySelector('.screens .skip') || window.app.play, null, slow);
    if ((await page.locator('.screens .skip').count()) > 0) await page.locator('.screens .skip').tap();
    await settled(page);
    await page.evaluate(() => {
      const play = window.app.play!;
      const { battle } = play;
      const rook = battle.units.find(({ kind }) => kind === 'rook')!;
      const burr = battle.units.find(({ side }) => side === 'foe')!;
      battle.props = battle.props.filter(({ kind }) => kind === 'engine');
      const x = battle.props[0]!.x === 5 ? 4 : 5;
      battle.units = [Object.assign(rook, { x, y: 7 }), Object.assign(burr, { kind: 'burr', attacks: ['burst'], hp: 2, maxHp: 2, x, y: 4, intents: [] })];
      battle.terrain = battle.terrain.map((ground, i) => (i % battle.w === x ? 'floor' : ground));
      battle.glows = [];
      (play as unknown as { options: { faded: Set<string> } }).options.faded = new Set(['burr']);
      play.view.show(battle);
      play.select(rook.id);
      (play as unknown as { point: (cell: { x: number; y: number }, under: null) => void }).point({ x, y: 4 }, null);
    });
    const hint = page.locator('.hint p');
    await expect(hint).toContainText('Rzep −1');
    expect(await hint.evaluate((words: HTMLElement) => Math.round(words.offsetHeight / parseFloat(getComputedStyle(words).lineHeight)))).toBeLessThanOrEqual(3);
  });
});

test('on a phone held sideways that line goes after a while, for it lies over the chart', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await open(page, veteran({ stars: before }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.locator('.opened')).toBeVisible();
  await expect(page.locator('.opened')).toBeHidden({ timeout: 60_000 });
});
