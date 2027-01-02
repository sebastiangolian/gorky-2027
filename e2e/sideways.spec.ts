import { expect, test, type Page } from '@playwright/test';
import { go, open, veteran, watch } from './helpers';

const box = async (page: Page, what: string): Promise<number[]> => {
  const found = (await page.locator(what).boundingBox())!;
  return [found.x, found.y, found.width, found.height].map(Math.round);
};

/** The yes and the cross of a blow, as the panel draws them for what would be said on the button. */
const measure = async (page: Page, label: string | null): Promise<{ no: number[]; yes: number[]; gap: number; cut: boolean }> => {
  // As the game draws it, so that a yes that costs has the word above what it costs.
  await page.evaluate((words) => {
    const play = window.app.play! as unknown as { state: () => object; hud: { old: string; draw: (state: object) => void } };
    play.hud.old = '';
    play.hud.draw({ ...play.state(), confirm: 'Go', harm: words, fatal: false, snuffs: false, spares: false, vain: false });
  }, label);
  const [no, yes] = [await box(page, '.hint .no'), await box(page, '.hint .yes')];
  const cut = await page.locator('.hint .yes').evaluate((button) => button.scrollWidth > button.clientWidth || button.scrollHeight > button.clientHeight || button.querySelector('span')!.scrollWidth > button.clientWidth || button.querySelector('span')!.getBoundingClientRect().bottom > button.getBoundingClientRect().bottom);
  return { no, yes, gap: yes[0]! - no[0]! - no[2]!, cut };
};

const LABELS = ['Juno −2', 'Hessel −3', 'Hessel falls', 'Engine breaks', '2 hurt', 'A lamp goes out', 'Juno −2', 'Hessel ginie', 'Dzwon pęknie', 'Silnik pęknie', 'Lampa zgaśnie', '2 ranne'];

for (const [w, h] of [[412, 865], [320, 568], [865, 412]] as const) {
  test(`the cross stays where it is whatever the yes says, at ${w}x${h}`, async ({ page }) => {
    const errors = watch(page);
    await page.setViewportSize({ width: w, height: h });
    await open(page, veteran());
    await go(page, 'The Boiler House');
    await page.evaluate(() => {
      const play = window.app.play!;
      const one = play.battle.units.find((unit) => unit.side === 'crew')!;
      play.select(one.id);
      play.choose(one.attacks[0]!);
    });
    // Any blow will do: what the button says is set by hand.
    await page.evaluate(() => {
      const play = window.app.play!;
      const { units, w: wide, h: high } = play.battle;
      for (let i = 0; i < wide * high && !document.querySelector('.hint .yes'); i++) {
        const cell = { x: i % wide, y: Math.floor(i / wide) };
        (play as unknown as { point: (at: unknown, under: unknown) => void }).point(cell, units.find((one) => one.x === cell.x && one.y === cell.y) ?? null);
      }
    });
    await expect(page.locator('.hint .yes')).toBeVisible();
    for (const font of ['', 'Verdana']) {
      if (font) await page.addStyleTag({ content: `* { font-family: ${font} !important; }` });
      const plain = await measure(page, null);
      expect(plain.gap).toBeGreaterThanOrEqual(8);
      for (const label of LABELS) {
        const harmful = await measure(page, label);
        expect(harmful, `${label} ${font}`).toEqual({ ...plain, cut: false });
      }
    }
    expect(errors).toEqual([]);
  });
}

test('a finger that goes on after a talk does nothing at first, and is heard after a moment', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  await page.getByRole('button', { name: 'Skip' }).waitFor();
  // Without waiting as Playwright's own taps do: they would sit out whatever lies over the page.
  const swallowed = await page.evaluate(async () => {
    const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
    while (document.querySelector('.screens .skip')) {
      document.querySelector<HTMLElement>('.screens .skip')!.click();
      await pause(0);
    }
    const first = document.elementFromPoint(innerWidth / 2, innerHeight / 3)!.className.toString();
    // Whoever never rests is heard after a while all the same. How long that takes is not measured here: a slow machine draws one picture in a second.
    for (let tap = 0; tap < 100 && document.querySelector('.hush'); tap++) {
      document.querySelector('.hush')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      await pause(100);
    }
    return { first, still: document.querySelectorAll('.hush').length };
  });
  expect(swallowed).toEqual({ first: 'hush', still: 0 });
});
