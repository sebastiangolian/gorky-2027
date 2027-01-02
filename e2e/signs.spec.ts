import { expect, test, type Page } from '@playwright/test';
import { cellAt, go, open, settled, tapCell, veteran } from './helpers';

const slow = { timeout: 60_000 };

/**
 * Six creatures and three people close together: some threatened, one about to fall, one creature that will hit nobody, one in the
 * dark far away. Whoever is asked for is in hand.
 */
const crowd = (page: Page, who = 'mara'): Promise<void> => page.evaluate((chosen) => {
  const play = window.app.play!;
  const { battle } = play;
  const crew = battle.units.filter(({ side }) => side === 'crew');
  const foe = battle.units.find(({ side }) => side === 'foe')!;
  const pinch = (dir: 0 | 1 | 2 | 3) => [{ attack: 'pinch' as const, aim: { dir } }];
  const shuck = { ...foe, kind: 'shuck' as const, maxHp: 3, hp: 3, attacks: ['pinch' as const], intents: [] };
  const place: Record<string, [number, number, number]> = { mara: [3, 5, 5], rook: [2, 6, 2], juno: [4, 6, 6] };
  play.battle = {
    ...battle, goal: { kind: 'clear' }, marks: [], glows: [{ x: 3, y: 5, turns: 9 }], waves: { 9: ['shuck'] }, terrain: battle.terrain.map(() => 'floor' as const), fire: battle.fire.map(() => 0), props: [],
    units: [
      ...crew.map((one) => ({ ...one, x: place[one.kind]![0], y: place[one.kind]![1], hp: place[one.kind]![2], moved: false, acted: false })),
      { ...shuck, id: 901, x: 3, y: 4, hp: 3, intents: pinch(2) },
      { ...shuck, id: 902, x: 2, y: 5, hp: 2, intents: pinch(2) },
      { ...shuck, id: 903, x: 4, y: 5, hp: 1, intents: pinch(3) },
      { ...shuck, id: 904, x: 3, y: 6, hp: 3, intents: pinch(1) },
      { ...shuck, id: 905, x: 0, y: 1, hp: 2, intents: pinch(1) },
      { ...shuck, id: 906, kind: 'drudge' as const, x: 6, y: 1, hp: 12, maxHp: 12, intents: [] },
    ],
  };
  play.view.show(play.battle);
  play.select(crew.find(({ kind }) => kind === chosen)!.id);
}, who);

const start = async (page: Page, w: number, h: number): Promise<void> => {
  await page.setViewportSize({ width: w, height: h });
  await open(page, veteran({ met: ['shuck', 'wheeze', 'drudge', 'wickeater', 'burr'] }));
  await go(page, 'The Boiler House');
};

/** Every sign on the board, in pixels of the game. */
const signs = (page: Page) => page.evaluate(() => {
  const canvas = document.querySelector('canvas')!;
  const times = canvas.getBoundingClientRect().width / canvas.offsetWidth;
  return [...document.querySelectorAll<HTMLElement>('.label .signs b')].map((one) => {
    const { width, height } = one.getBoundingClientRect();
    return { kind: one.className, text: one.textContent, least: Math.min(width, height) / times, font: one.querySelector('svg') ? 99 : (parseFloat(getComputedStyle(one).fontSize) * height) / times / one.offsetHeight };
  });
});

for (const [w, h, least, font] of [[412, 865, 16, 11], [320, 568, 14, 10], [740, 360, 14, 10], [1280, 800, 16, 11]] as const) {
  test(`every sign on a crowded board can be read at ${w}x${h}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await start(page, w, h);
    await crowd(page);
    await expect(page.locator('.label.foe .hp')).toHaveCount(6, slow);
    const all = await signs(page);
    for (const one of all) {
      expect(one.least, `${one.kind} ${one.text}`).toBeGreaterThanOrEqual(least);
      expect(one.font, `${one.kind} ${one.text}`).toBeGreaterThanOrEqual(font);
    }
    // What each creature has left, as a number, and who is about to lose what: Rook has two left.
    expect(all.filter(({ kind }) => kind === 'hp').map(({ text }) => text).sort()).toEqual(['1', '12', '2', '2', '3', '3']);
    expect(all.filter(({ kind }) => kind === 'threat').map(({ text }) => text)).toEqual(['−4', '−2']);
    await expect(page.locator('.label .falls')).toHaveCount(1);
    expect(all.filter(({ kind }) => kind === 'plan')).toHaveLength(4);
    expect(all.filter(({ kind }) => kind === 'plan spent').map(({ text }) => text)).toEqual(['2']);
    // Nothing else is said unasked, apart from the health of whoever is chosen.
    expect(all.filter(({ kind }) => !['hp', 'hp ours', 'threat', 'plan', 'plan spent'].includes(kind))).toEqual([]);
  });
}

test('what is quiet comes large and in words when a creature is tapped, and goes again', async ({ page }) => {
  await start(page, 412, 865);
  await crowd(page);
  await expect(page.locator('.label.foe .hp')).toHaveCount(6, slow);
  await expect(page.locator('.label .dark')).toHaveCount(0);
  const usual = (await signs(page)).find(({ kind }) => kind === 'plan spent')!;
  await tapCell(page, 0, 1);
  await expect(page.locator('.label.marked .dark')).toBeVisible(slow);
  // Why comes first and alone, also with another tap, and everything else with the button for it.
  await expect(page.locator('.hint p')).toHaveText('Shuck. Out of reach. Harpoon flies in a straight line only.');
  await tapCell(page, 0, 1);
  await expect(page.locator('.hint p.nudge')).toHaveText('Shuck. Out of reach. Harpoon flies in a straight line only.');
  await page.getByRole('button', { name: 'More' }).tap();
  await expect(page.locator('.hint')).toContainText('Shuck, 2 of 3 health.');
  await expect(page.locator('.hint')).toContainText('Its blow hits nobody now.');
  await expect(page.locator('.hint')).toContainText('Half damage in the dark.');
  expect((await signs(page)).find(({ kind }) => kind === 'plan spent')!.least).toBeGreaterThan(usual.least + 2);
  await page.evaluate(() => window.app.play!.cancel());
  await expect(page.locator('.label .dark')).toHaveCount(0, slow);
  // It also comes for whom the attack in hand can reach, and only for them.
  await page.evaluate(() => {
    const play = window.app.play!;
    play.battle = { ...play.battle, units: play.battle.units.filter(({ id, side }) => side === 'crew' || id > 904).map((one) => (one.id === 905 ? { ...one, x: 3 } : one)) };
    play.view.show(play.battle);
    play.choose('harpoon');
  });
  await expect(page.locator('.label.foe .dark')).toHaveCount(1, slow);
  await page.evaluate(() => window.app.play!.cancel());
  await expect(page.locator('.label .dark')).toHaveCount(0, slow);
});

// On a lying phone the drop is half the size: at the full size it lay on cells that have to be tapped.
for (const [w, h, least] of [[412, 865, 44], [320, 568, 38], [740, 360, 22]] as const) {
  test(`that one of the crew is about to fall is seen before everything else at ${w}x${h}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await start(page, w, h);
    await crowd(page);
    const pin = page.locator('.label .falls');
    await expect(pin).toHaveCount(1, slow);
    // It says who, with a face, and is not a sign among the others: it is more than twice as large, round, and nothing lies on it or under it.
    await expect(pin.locator('img')).toHaveCount(1);
    const places = () => page.evaluate(() => {
      const play = window.app.play!;
      const canvas = document.querySelector('canvas')!.getBoundingClientRect();
      const [x, y] = [canvas.left, canvas.top];
      const middle = document.querySelector('.label .falls')!.getBoundingClientRect();
      const face = document.querySelector('.label .falls img')!.getBoundingClientRect();
      const rook = play.battle.units.find(({ kind }) => kind === 'rook')!;
      const foot = play.screen(rook);
      const signs = [...document.querySelectorAll('.label .signs')].map((one) => one.getBoundingClientRect());
      const r = face.width / 2;
      return {
        wide: face.width * 1.4,
        beside: Math.hypot(middle.x - x - foot.x, middle.y - y - foot.y) / (play.screen({ x: 1, y: 4 }).x - play.screen({ x: 0, y: 4 }).x || 40),
        under: signs.filter((one) => one.left < middle.x + r && one.right > middle.x - r && one.top < middle.y + r && one.bottom > middle.y - r).length,
        above: [...document.querySelectorAll('.label')].filter((one) => Number(getComputedStyle(one).zIndex) >= 3).length,
        inside: middle.x - r > 0 && middle.x + r < innerWidth && middle.y - r > document.querySelector('.goal')!.getBoundingClientRect().bottom - 8,
      };
    });
    await expect.poll(async () => (await places()).under, slow).toBe(0);
    const seen = await places();
    expect(seen.wide).toBeGreaterThanOrEqual(least);
    expect(seen.beside).toBeLessThan(2.4);
    expect(seen.above).toBe(1);
    expect(seen.inside).toBe(true);
    // The faces below say it as well, and a screen reader hears it once.
    await expect(page.getByRole('button', { name: /^Rook, 2 of 8 health, will fall when the turn ends$/ }).locator('.skull')).toBeVisible();
    await expect(page.locator('.crew .falls')).toHaveCount(1);
    await expect(page.getByText('Rook will fall when the turn ends.')).toHaveCount(1);
    // Out of danger there is nothing left of it.
    await page.evaluate(() => {
      const play = window.app.play!;
      play.battle = { ...play.battle, units: play.battle.units.map((one) => (one.kind === 'rook' ? { ...one, x: 0, y: 7 } : one)) };
      play.view.show(play.battle);
      play.refresh();
    });
    await expect(page.locator('.falls')).toHaveCount(0, slow);
    await expect(page.getByText('Rook will fall when the turn ends.')).toHaveCount(0);
  });
}

test('in a corner full of signs a creature that hurts nobody still has its heart, with the number or small and without it', async ({ page }) => {
  await start(page, 412, 865);
  await crowd(page);
  await expect(page.locator('.label.foe .hp')).toHaveCount(6, slow);
  await page.evaluate(() => {
    const play = window.app.play!;
    // Mara has struck, so nothing is in her reach any more.
    play.battle = { ...play.battle, units: play.battle.units.map((one) => (one.id === 904 ? { ...one, intents: [] } : one.kind === 'mara' ? { ...one, acted: true } : one)) };
    play.view.show(play.battle);
    play.refresh();
  });
  // The one beside the crowd that does nothing either keeps its heart: there is room for it.
  // It is the one sign that may be left out. How much room there is decides labels.ts.
  await expect(page.locator('.label.foe .signs.may .hp')).toHaveCount(1, slow);
  await expect(page.locator('.label.foe .hp')).toHaveCount(6);
  // Looked at, it is there for certain.
  await tapCell(page, 3, 6);
  await expect(page.locator('.label.foe .signs.may')).toHaveCount(0, slow);
  await expect(page.locator('.label.foe .hp')).toHaveCount(6);
});

test('the pointer to whoever the signs are about stays as long for the one that is looked at', async ({ page }) => {
  await start(page, 412, 865);
  await crowd(page);
  await expect(page.locator('.label.foe .hp')).toHaveCount(6, slow);
  await page.evaluate(() => {
    const play = window.app.play! as unknown as { looked: number; refresh: () => void };
    play.looked = 903;
    play.refresh();
  });
  await expect(page.locator('.label.marked .signs')).toHaveCount(1, slow);
  // Whether one is needed depends on who stands where, so its way is given here: what is drawn has to go all of it.
  const drawn = await page.evaluate(() => {
    const signs = document.querySelector('.label.marked .signs')!;
    const lead = document.createElement('i');
    lead.className = 'lead';
    lead.style.width = '31px';
    lead.innerHTML = '<svg viewBox="0 0 10 10"></svg>';
    signs.append(lead);
    const width = getComputedStyle(lead.firstElementChild!).width;
    lead.remove();
    return width;
  });
  expect(drawn).toBe('31px');
});

test('that somebody is held is shown for whoever is chosen', async ({ page }) => {
  await start(page, 412, 865);
  await crowd(page);
  await page.evaluate(() => {
    const play = window.app.play!;
    play.battle = { ...play.battle, units: play.battle.units.map((one) => (one.kind === 'juno' ? { ...one, held: [903] } : one)) };
    play.view.show(play.battle);
    play.refresh();
  });
  await expect(page.locator('.label.foe .hp')).toHaveCount(6, slow);
  await expect(page.locator('.label .held')).toHaveCount(0);
  await page.getByRole('button', { name: /^Juno/ }).tap();
  await expect(page.locator('.label.crew .held')).toBeVisible(slow);
  await expect(page.locator('.hint')).toContainText('holds on: no walking');
});

for (const [w, h] of [[412, 865], [320, 568]] as const) {
  test(`the attack chosen stays and the line says what would kill, at ${w}x${h}`, async ({ page }) => {
    await start(page, w, h);
    await crowd(page, 'rook');
    const { hint, yes } = { hint: page.locator('.hint'), yes: page.locator('.hint .yes') };
    /** All of the text is in the panel, and the panel on the screen. */
    const fits = async (): Promise<void> => {
      expect(await page.evaluate(() => {
        const [text, box] = [document.querySelector('.hint p')!, document.querySelector('.hint')!].map((one) => one.getBoundingClientRect());
        return text!.top >= box!.top - 1 && text!.bottom <= box!.bottom + 1 && text!.width > 90 && box!.right <= innerWidth && document.querySelector('.panel')!.getBoundingClientRect().bottom <= innerHeight + 1;
      })).toBe(true);
    };
    // In the light, so that the gun takes 2 of 3 and the welder all of it.
    await page.evaluate(() => { const play = window.app.play!; play.battle = { ...play.battle, glows: [{ x: 3, y: 6, turns: 9 }] }; play.view.show(play.battle); });
    await page.getByRole('button', { name: /^Rivet gun/ }).tap();
    await tapCell(page, 3, 6);
    await expect(hint).toContainText('Rivet gun: Shuck −2. Arc welder would kill it.', slow);
    await expect(page.getByRole('button', { name: /^Rivet gun/ })).toHaveAttribute('aria-pressed', 'true');
    const box = (await yes.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await fits();
    await page.locator('.hint .no').tap();
    // One that does not get there gives way to the best one that does.
    await page.getByRole('button', { name: /^Work lamp/ }).tap();
    await tapCell(page, 3, 6);
    await expect(hint).toContainText('Work lamp needs an empty cell. Arc welder instead: Shuck falls.', slow);
    await fits();
    await yes.tap();
    await settled(page);
    // Whoever has struck hears that, beside the light bulb.
    await page.getByRole('button', { name: /^Rook/ }).tap();
    await tapCell(page, 0, 1);
    await expect(hint).toContainText('Rook has already acted this turn.', slow);
    await fits();
  });
}

for (const [w, h] of [[412, 865], [320, 568], [740, 360]] as const) {
  test(`the button for more about a creature is there in reach and out of reach, large enough for a finger, at ${w}x${h}`, async ({ page }) => {
    await start(page, w, h);
    await crowd(page);
    const more = page.getByRole('button', { name: 'More' });
    const { battle } = { battle: () => page.evaluate(() => JSON.stringify(window.app.play!.battle.units)) };
    const before = await battle();
    for (const [x, y, title] of [[0, 1, 'Shuck.'], [3, 4, 'Boat hook:']] as const) {
      await page.evaluate(() => window.app.play!.select(window.app.play!.battle.units.find(({ kind }) => kind === 'mara')!.id));
      await tapCell(page, x, y);
      await expect(page.locator('.hint')).toContainText(title, slow);
      const box = (await more.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      await more.tap();
      await expect(page.locator('.hint')).toContainText('Pinches whatever is next to it.', slow);
      await expect(more).toHaveCount(0);
    }
    expect(await battle()).toBe(before);
  });
}

test('a chest is seen behind the creature on it, and says what it gave and to whom, without salvage in a mission won before', async ({ page }) => {
  await start(page, 412, 865);
  await crowd(page);
  const beside = () => page.evaluate(() => {
    const play = window.app.play! as unknown as { view: { props: Map<number, { root: { position: { x: number; z: number } } }> } };
    const { x, z } = play.view.props.get(700)!.root.position;
    return Math.hypot(x, z - 1);
  });
  await page.evaluate(() => {
    const play = window.app.play!;
    const chest = { kind: 'crate' as const, lit: false };
    play.battle = { ...play.battle, props: [{ ...chest, id: 700, x: 0, y: 1 }, { ...chest, id: 701, x: 3, y: 7 }], units: play.battle.units.map((one) => (one.kind === 'mara' ? { ...one, y: 8, charges: { ...one.charges, harpoon: 1 } } : one)) };
    play.view.show(play.battle);
    play.select(play.battle.units.find(({ kind }) => kind === 'mara')!.id);
  });
  await expect.poll(beside, slow).toBeGreaterThan(0.4);
  await tapCell(page, 3, 7);
  await expect(page.locator('.lampline')).toHaveText('Mara opens a chest: Harpoon +1.', slow);
});

test('the red cross on a burning cell is seen as well as on any other', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, 412, 865);
  const [plain, burning] = [{ x: 2, y: 4 }, { x: 4, y: 4 }];
  // A Gaff goes after Mara, and nothing on the board is any shelter from it.
  const light = (cells: readonly { x: number; y: number }[]) => page.evaluate((fires) => {
    const play = window.app.play!;
    const { battle } = play;
    const [mara, foe] = [battle.units.find(({ kind }) => kind === 'mara')!, battle.units.find(({ side }) => side === 'foe')!];
    const gaff = { ...foe, id: 901, kind: 'gaff' as const, x: 3, y: 2, hp: 3, maxHp: 3, attacks: ['quill' as const], intents: [{ attack: 'quill' as const, aim: { who: mara.id } }] };
    play.battle = {
      ...battle, goal: { kind: 'clear' }, marks: [], glows: [], waves: { 9: ['shuck'] }, terrain: battle.terrain.map(() => 'floor' as const), props: [],
      fire: battle.fire.map((_, i) => (fires.some(({ x, y }) => i === y * battle.w + x) ? 2 : 0)), units: [{ ...mara, x: 3, y: 5, moved: false, acted: false }, gaff],
    };
    play.view.show(play.battle);
    play.select(mara.id);
  }, cells);
  /** How many pixels in the middle of a cell have the pale red of the cross. No flame has it: those are orange, with far less blue. */
  const red = async ({ x, y }: { x: number; y: number }): Promise<number> => {
    const at = await cellAt(page, x, y);
    const picture = (await page.screenshot({ clip: { x: at.x - 14, y: at.y - 14, width: 28, height: 28 } })).toString('base64');
    return page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height);
      const pen = canvas.getContext('2d')!;
      pen.drawImage(image, 0, 0);
      const { data: all } = pen.getImageData(0, 0, image.width, image.height);
      let sum = 0;
      for (let i = 0; i < all.length; i += 4) if (all[i]! > 215 && all[i + 1]! > 110 && all[i + 1]! < 190 && all[i + 2]! > 100 && all[i + 2]! < 185) sum += 1;
      return sum;
    }, picture);
  };
  await light([]);
  await expect.poll(() => red(plain), slow).toBeGreaterThan(40);
  const whole = await red(burning);
  expect(whole).toBeGreaterThan(40);
  await light([burning]);
  await expect.poll(() => red(plain), slow).toBeGreaterThan(40);
  await expect.poll(() => red(burning), slow).toBeGreaterThan(whole * 0.75);
});
