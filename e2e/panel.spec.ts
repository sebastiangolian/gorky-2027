import { expect, test, type Page } from '@playwright/test';
import { go, open, settled, veteran, watch } from './helpers';

// Names and numbers are the longest that the button gets, and every word it has of its own.
const WORDS = {
  'en-GB': { plain: ['Go', 'End', 'Light', 'Pump', 'Go back'], costs: ['Rook −1', 'Hessel −3', 'Hessel falls', 'Engine breaks', 'The engine breaks', 'The stove breaks', 'The bell breaks', '2 fall', '3 hurt'], yes: 'Go' },
  'pl-PL': { plain: ['Tak', 'Zakończ', 'Zapal', 'Pompuj', 'Wróć'], costs: ['Rook −1', 'Hessel −3', 'Hessel ginie', 'Dzwon się rozpada', 'Silnik się rozpada', 'Piecyk się rozpada', '2 giną', '3 ranne'], yes: 'Tak' },
};

/** From the title into a mission, in either language. */
const start = async (page: Page, mission = /(The Boiler House|Kotłownia)/): Promise<void> => {
  await page.getByRole('button', { name: /^(Continue|Graj dalej)/ }).tap();
  await page.getByRole('button', { name: mission }).first().tap();
  await page.getByRole('button', { name: /^(Go|Again|Ruszaj|Jeszcze raz)$/ }).tap();
  await page.waitForFunction(() => document.querySelector('.screens .skip') || (window.app.play && !document.querySelector('.screens.open')));
  for (let i = 0; i < 2; i++) if ((await page.locator('.screens .skip').count()) > 0) await page.locator('.screens .skip').tap();
  await settled(page);
};

/** A blow is aimed, so that the panel stands as it does with a yes on it. */
const aim = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const play = window.app.play!;
    const one = play.battle.units.find((unit) => unit.side === 'crew')!;
    play.select(one.id);
    play.choose(one.attacks[0]!);
    const { units, w, h } = play.battle;
    for (let i = 0; i < w * h && !document.querySelector('.hint .yes'); i++) {
      const cell = { x: i % w, y: Math.floor(i / w) };
      (play as unknown as { point: (at: unknown, under: unknown) => void }).point(cell, units.find((other) => other.x === cell.x && other.y === cell.y) ?? null);
    }
  });
  await expect(page.locator('.hint .yes')).toBeVisible();
};

/** The button as the game draws it for these words, and what of it is cut. */
const drawn = (page: Page, confirm: string, harm: string | null, fatal: boolean, snuffs = false) => page.evaluate((said) => {
  const play = window.app.play! as unknown as { state: () => object; hud: { draw: (state: object) => void } };
  (play.hud as unknown as { old: string }).old = '';
  play.hud.draw({ ...play.state(), ...said, spares: false, vain: false });
  const button = document.querySelector<HTMLElement>('.hint .yes')!;
  const box = button.getBoundingClientRect();
  const parts = [...button.querySelectorAll<HTMLElement>(':scope > *, b > svg')];
  const cut = button.scrollWidth > button.clientWidth || button.scrollHeight > button.clientHeight || parts.some((part) => {
    const own = part.getBoundingClientRect();
    return (part.tagName !== 'svg' && part.scrollWidth > part.clientWidth + 1) || own.left < box.left + 1 || own.right > box.right - 1 || own.top < box.top + 1 || own.bottom > box.bottom - 1;
  });
  const no = document.querySelector('.hint .no')!.getBoundingClientRect();
  return { cut, text: button.textContent!.replace(/\s+/g, ' ').trim(), size: [box.left, box.width, box.height, no.left].map(Math.round) };
}, { confirm, harm, fatal, snuffs });

for (const [locale, words] of Object.entries(WORDS)) {
  test.describe(locale, () => {
    test.use({ locale });
    for (const [w, h] of [[320, 568], [412, 865], [740, 360], [865, 412]] as const) {
      test(`nothing on the yes is cut, and it keeps the yes and its size, at ${w}x${h}`, async ({ page }) => {
        const errors = watch(page);
        await page.setViewportSize({ width: w, height: h });
        await open(page, veteran());
        await start(page);
        await aim(page);
        for (const font of ['', 'Verdana']) {
          if (font) await page.addStyleTag({ content: `* { font-family: ${font} !important; }` });
          const { size } = await drawn(page, words.yes, null, false);
          for (const label of words.plain) {
            const got = await drawn(page, label, null, false);
            expect(got, `${label} ${font}`).toEqual({ cut: false, size, text: label });
          }
          for (const label of words.costs) {
            for (const fatal of [false, true]) {
              const got = await drawn(page, words.yes, label, fatal);
              expect(got, `${label} ${font}`).toEqual({ cut: false, size, text: `${words.yes} ${label}` });
            }
          }
          const lamp = await drawn(page, words.yes, null, false, true);
          expect({ cut: lamp.cut, size: lamp.size }, `lamp ${font}`).toEqual({ cut: false, size });
          expect(lamp.text.startsWith(`${words.yes} `)).toBe(true);
        }
        expect(errors).toEqual([]);
      });
    }
  });
}

const bossLine = (page: Page) => page.evaluate(() => {
  const long = document.querySelector('.boss .long')!;
  const width = (what: string) => Math.round((long.querySelector(what)?.getBoundingClientRect().width ?? 0));
  return { number: document.querySelector('.boss em')!.textContent, full: width('i') + width('s'), part: width('s') };
});

test('the bar of a great creature keeps its number while a blow is only proposed', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, veteran());
  await go(page, 'The Drowned Chapel');
  await expect(page.locator('.boss em')).toHaveText(/^\d+$/);
  const before = await bossLine(page);
  expect(before.part).toBe(0);
  // Rook is set down in a straight line with it, and aims.
  await page.evaluate(() => {
    const play = window.app.play!;
    const inner = play as unknown as { point: (at: unknown, under: unknown) => void; forecast: Map<number, { loss: number; threat: boolean }> };
    const { w, h } = play.battle;
    for (let i = 0; i < w * h; i++) {
      const cell = { x: i % w, y: Math.floor(i / w) };
      play.battle = { ...play.battle, units: play.battle.units.map((unit) => (unit.kind === 'rook' ? { ...unit, ...cell } : unit)) };
      const big = play.battle.units.find((unit) => unit.size === 2)!;
      const rook = play.battle.units.find((unit) => unit.kind === 'rook')!;
      play.select(rook.id);
      play.choose('rivet');
      inner.point({ x: big.x, y: big.y }, big);
      const coming = inner.forecast.get(big.id);
      if (coming && !coming.threat && coming.loss > 0) break;
    }
  });
  await expect(page.locator('.boss s')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.boss em')).toHaveText(new RegExp(`^${before.number} → \\d+$`));
  const now = await bossLine(page);
  expect(Math.abs(now.full - before.full)).toBeLessThanOrEqual(2);
  expect(await page.locator('.boss s').evaluate((part) => getComputedStyle(part).animationName)).toBe('taken');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await page.locator('.boss s').evaluate((part) => getComputedStyle(part).animationName)).toBe('none');
  expect(errors).toEqual([]);
});

test('whoever falls in the turn of the creatures is named, with what did it, when the next turn begins', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran());
  await go(page, 'The Boiler House');
  // A Shuck stands beside Mara, who has 1 health left. Rook is far away.
  const name = 'Mara';
  await page.evaluate(() => {
    const play = window.app.play!;
    const of = (kind: string) => play.battle.units.find((unit) => unit.kind === kind)!;
    const foe = play.battle.units.find((unit) => unit.side === 'foe')!;
    play.battle = { ...play.battle, terrain: play.battle.terrain.map(() => 'floor'), marks: [], units: [{ ...of('mara'), hp: 1, x: 3, y: 6 }, { ...of('rook'), x: 6, y: 0 }, { ...foe, kind: 'shuck', attacks: ['pinch'], x: 2, y: 6, intents: [{ attack: 'pinch', aim: { dir: 1 } }] }] };
    void play.send({ do: 'end' });
  });
  await page.waitForFunction(() => window.app.play!.battle.turn === 2 && !window.app.play!.busy, null, { timeout: 60_000 });
  await expect(page.locator('.lampline')).toContainText(new RegExp(`${name} is down: .*damage`));
  // It stays until the player goes on.
  await page.keyboard.press('Shift');
  await expect(page.locator('.lampline')).toHaveCount(0);
  expect(errors).toEqual([]);
});
