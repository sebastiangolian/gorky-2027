import { expect, test } from '@playwright/test';
import { go, open, veteran } from './helpers';

// On small screens a cell is hardly larger than a finger: the button for a hidden cell is only for those that a creature hides.
for (const [width, height] of [[412, 865], [320, 568]] as const) {
  test(`no button for a cell in plain sight, and one where a creature leaves no room, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, veteran({ met: ['shuck', 'drudge', 'undertow'] }));
    await go(page, 'The Cisterns');
    const found = await page.evaluate(async () => {
      const play = window.app.play! as any;
      const foe = play.battle.units.find(({ side }: any) => side === 'foe')!;
      const mara = play.battle.units.find(({ kind }: any) => kind === 'mara')!;
      const sent: string[] = [];
      play.send = async (command: any) => { sent.push(command.do === 'move' ? `${command.to.x},${command.to.y}` : command.do); };
      const { w, h } = play.battle;
      let next = 3000;
      const put = async (units: any[]): Promise<number[]> => {
        // The view keeps a figure as long as its number stays, so everybody gets a new one.
        const ids = units.map(() => next++);
        play.battle = { ...play.battle, terrain: play.battle.terrain.map(() => 'floor'), flood: null, props: [], marks: [], fire: play.battle.fire.map(() => 0), units: units.map((one, i) => ({ ...foe, intents: [], attacks: [], size: 1, hp: 3, ...one, id: ids[i] })) };
        play.view.show(play.battle);
        play.settle();
        const since = performance.now();
        // A figure answers once its picture is there and it has been posed.
        while (!ids.every((id) => play.view.units.get(id).figure.on(0, 0.3) !== null)) {
          if (performance.now() - since > 30_000) throw new Error(`no picture of ${units.map(({ kind }) => kind).join(', ')}`);
          await new Promise(requestAnimationFrame);
        }
        return ids;
      };
      await put([{ ...mara, x: 0, y: 0 }]);
      const hidden: string[] = [];
      for (let y = 1; y < h; y++) for (let x = 0; x < w; x++) if (!play.view.fair({ x, y })) hidden.push(`${x},${y}`);
      const wide = Math.abs(play.screen({ x: 3, y: 4 }).x - play.screen({ x: 2, y: 4 }).x);
      const behind: { kind: string; row: number; walks: number; button: number }[] = [];
      for (const [kind, size] of [['shuck', 1], ['drudge', 1], ['undertow', 2]] as const) for (const y of [2, 4]) {
        const [id] = await put([{ ...mara, x: 1, y, move: 6, moved: false, acted: false }, { kind, size, x: 3, y: y + 1 }]);
        const middle = play.screen({ x: 3, y });
        let [cell, walks, button] = [0, 0, 0];
        for (let dx = -0.45; dx <= 0.5; dx += 0.1) for (let dy = -0.45; dy <= 0.5; dy += 0.1) {
          const [px, py] = [middle.x + dx * wide, middle.y + dy * wide];
          const at = play.stage.pick(px, py);
          if (at?.x !== 3 || at?.y !== y) continue;
          cell += 1;
          play.select(id);
          sent.length = 0;
          play.tap(px, py);
          if (sent[0] === `3,${y}`) walks += 1;
          else if (document.querySelector('.hint .behind')) button += 1;
        }
        behind.push({ kind, row: y, walks: Math.round((walks / cell) * 100), button: Math.round((button / cell) * 100) });
      }
      return { hidden, behind };
    });
    expect(found.hidden, 'cells that count as hidden although nobody stands there').toEqual([]);
    for (const { kind, row, walks, button } of found.behind) {
      const where = `row ${row}: ${walks}% of the cell behind a ${kind} walks there`;
      // A Shuck is low, the other two hide most of what is behind them.
      if (kind === 'shuck') expect.soft(button, `${where}, and there is a button`).toBe(0);
      else expect.soft(button, `${where}, and there is no button`).toBeGreaterThan(0);
    }
  });
}

test('what is marked behind a creature is walked to, and the creature itself is still aimed at', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 865 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, veteran({ met: ['shuck', 'drudge'] }));
  await go(page, 'The Cisterns');
  const found = await page.evaluate(async () => {
    const play = window.app.play! as any;
    const foe = play.battle.units.find(({ side }: any) => side === 'foe')!;
    const mara = play.battle.units.find(({ kind }: any) => kind === 'mara')!;
    const sent: string[] = [];
    play.send = async (command: any) => { sent.push(command.do === 'move' ? `move ${command.to.x},${command.to.y}` : command.do); };
    const { w, h } = play.battle;
    let next = 3000;
    const result: Record<string, string[]> = {};
    for (const what of ['exit', 'chest', 'lamp', 'floor', 'moved'] as const) {
      // The creature stands one row below what is marked and, being tall, hides much of it.
      const ids = [next++, next++];
      const [x, y] = [3, 3];
      play.battle = {
        ...play.battle, goal: what === 'exit' || what === 'moved' ? { kind: 'exit' } : play.battle.goal, flood: null, marks: [], fire: play.battle.fire.map(() => 0),
        terrain: play.battle.terrain.map((_: unknown, i: number) => ((what === 'exit' || what === 'moved') && i === y * w + x ? 'exit' : 'floor')),
        props: what === 'chest' ? [{ id: 900, kind: 'crate', x, y, lit: false }] : what === 'lamp' ? [{ id: 901, kind: 'lamp', x, y, lit: false }] : [],
        units: [
          { ...mara, id: ids[0], x: what === 'lamp' ? 2 : 1, y, move: 6, moved: what === 'moved', acted: false,
            // Beside the lamp she stands cornerwise to the creature. With the swing spent she cannot strike it, and the lamp is meant.
            ...(what === 'lamp' ? { charges: { ...mara.charges, anchor: 0 } } : {}) },
          { ...foe, id: ids[1], kind: 'drudge', size: 1, hp: 3, maxHp: 3, x, y: y + 1, intents: [], attacks: [] },
        ],
      };
      play.view.show(play.battle);
      const since = performance.now();
      while (!ids.every((id) => play.view.units.get(id).figure.on(0, 0.3) !== null)) {
        if (performance.now() - since > 30_000) throw new Error('no picture');
        await new Promise(requestAnimationFrame);
      }
      // A point of the marked cell where it is the creature that is drawn.
      const middle = play.screen({ x, y });
      const wide = Math.abs(play.screen({ x: 4, y }).x - middle.x);
      let spot: [number, number] | null = null;
      for (let dy = 0.45; dy >= -0.45 && !spot; dy -= 0.05) for (const dx of [0, -0.1, 0.1]) {
        const [px, py] = [middle.x + dx * wide, middle.y + dy * wide];
        const at = play.stage.pick(px, py);
        if (at?.x === x && at.y === y && play.view.drawnAt(px, py, 0)?.id === ids[1]) { spot = [px, py]; break; }
      }
      if (!spot) throw new Error(`the creature hides nothing of the cell (${what}, ${w}x${h})`);
      const tap = (px: number, py: number): void => {
        sent.length = 0;
        play.settle();
        play.select(ids[0]);
        play.tap(px, py);
      };
      // A creature that is meant is aimed at, or read about where nothing reaches it.
      const said = (): string[] => [...sent, ...(play.pending ? [`asks ${play.pending.do}`] : []), ...(play.looked === ids[1] || play.pending?.do === 'attack' ? ['the creature'] : [])];
      tap(...spot);
      result[what] = said();
      if (what === 'lamp') {
        // The same finger once more is a yes, and not a blow at the creature.
        await new Promise((done) => setTimeout(done, 600));
        play.tap(...spot);
        result['lamp, again'] = [...sent];
      }
      const own = play.screen({ x, y: y + 1 });
      tap(own.x, own.y);
      result[`${what}, on the creature`] = said();
    }
    return result;
  });
  expect(found).toMatchObject({
    exit: ['move 3,3'], chest: ['move 3,3'], lamp: ['asks kindle'], 'lamp, again': ['kindle'],
    // Where nothing is marked, or nobody can go there now, the drawing is what is meant.
    floor: expect.arrayContaining(['the creature']), moved: expect.arrayContaining(['the creature']),
    'exit, on the creature': expect.arrayContaining(['the creature']), 'chest, on the creature': expect.arrayContaining(['the creature']), 'lamp, on the creature': expect.arrayContaining(['the creature']),
  });
});

test('a tap on the face of a creature that can be struck from here aims at it, whatever is marked behind it', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 865 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, veteran({ met: ['shuck', 'drudge', 'gaff'] }));
  await go(page, 'The Cisterns');
  for (const [kind, what, struck] of [['drudge', 'exit', false], ['drudge', 'chest', false], ['gaff', 'exit', false], ['gaff', 'chest', false], ['gaff', 'exit', true]] as const) {
    const where = `${kind} in front of the ${what}${struck ? ', after the blow of this turn' : ''}`;
    const face = await page.evaluate(async ({ kind, what, struck }) => {
      const play = window.app.play! as any;
      const kept = ((window as any).kept ??= { battle: play.battle, sent: [] as string[], next: 3000 });
      const base = kept.battle;
      play.send = async (command: any) => { kept.sent.push(command.do === 'move' ? `move ${command.to.x},${command.to.y}` : command.do); };
      const foe = base.units.find(({ side }: any) => side === 'foe');
      const mara = base.units.find((unit: any) => unit.kind === 'mara');
      const [x, y] = [3, 2];
      // The view keeps a figure as long as its number stays, so everybody gets a new one.
      const ids = [kept.next++, kept.next++];
      play.battle = {
        ...base, goal: what === 'exit' ? { kind: 'exit' } : base.goal, flood: null, marks: [], fire: base.fire.map(() => 0),
        terrain: base.terrain.map((_: unknown, i: number) => (what === 'exit' && i === y * base.w + x ? 'exit' : 'floor')),
        props: what === 'chest' ? [{ id: 900, kind: 'crate', x, y, lit: false }] : [],
        units: [
          { ...mara, id: ids[0], x: x + 1, y: y + 1, move: 3, moved: false, acted: struck },
          { ...foe, id: ids[1], kind, size: 1, hp: 3, maxHp: 3, x, y: y + 1, intents: [], attacks: [] },
        ],
      };
      play.view.show(play.battle);
      play.settle();
      const since = performance.now();
      while (!ids.every((id) => play.view.units.get(id).figure.on(0, 0.3) !== null)) {
        if (performance.now() - since > 30_000) throw new Error('no picture');
        await new Promise(requestAnimationFrame);
      }
      play.select(ids[0]);
      kept.sent.length = 0;
      const view = play.view.units.get(ids[1]);
      const cell = Math.abs(play.screen({ x: x + 1, y }).x - play.screen({ x, y }).x);
      const foot = play.stage.over(view.stand, 0, view.figure.near);
      const spot = { x: foot.x + view.figure.gaze.x * cell, y: foot.y - view.figure.gaze.y * cell };
      // Or this would prove nothing: the face stands in front of the marked cell.
      const at = play.stage.pick(spot.x, spot.y);
      if (at?.x !== x || at.y !== y) throw new Error(`the face of the ${kind} is in front of ${at?.x},${at?.y}`);
      // A point of the marked cell beside everybody, far enough that no finger there means the creature.
      let beside: { x: number; y: number } | null = null;
      for (let dy = -0.45; dy <= 0.45 && !beside; dy += 0.05) for (let dx = -0.45; dx <= 0.45 && !beside; dx += 0.05) {
        const point = { x: play.screen({ x, y }).x + dx * cell, y: play.screen({ x, y }).y + dy * cell };
        const there = play.stage.pick(point.x, point.y);
        if (there?.x === x && there.y === y && !play.view.drawnAt(point.x, point.y)) beside = point;
      }
      return { ...spot, beside, creature: ids[1] };
    }, { kind, what, struck });
    const state = () => page.evaluate((creature) => {
      const play = window.app.play! as any;
      return { sent: (window as any).kept.sent as string[], aimed: play.looked === creature || play.pending?.do === 'attack' };
    }, face.creature);
    await page.touchscreen.tap(face.x, face.y);
    if (struck) {
      // There is nothing left to strike with.
      expect((await state()).sent, where).toEqual(['move 3,2']);
      continue;
    }
    expect(await state(), where).toEqual({ sent: [], aimed: true });
    // The cell behind it is still to be had: by the button, or where it is to be seen beside the creature.
    const behind = page.locator('.hint .behind');
    if (await behind.count() > 0) await behind.tap();
    else {
      expect(face.beside, where).not.toBeNull();
      for (let taps = 0; taps < 2 && (await state()).sent.length === 0; taps++) {
        await page.waitForTimeout(600);
        await page.touchscreen.tap(face.beside!.x, face.beside!.y);
      }
    }
    expect((await state()).sent, where).toEqual(['move 3,2']);
  }
});

test('where two creatures overlap the one that can be hit is meant, and the blue frame of a hidden cell is seen through the creature', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 865 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, veteran({ met: ['shuck', 'drudge', 'gaff'] }));
  await go(page, 'The Cisterns');
  const put = (back: string | null) => page.evaluate(async (kind) => {
    const play = window.app.play! as any;
    const kept = ((window as any).kept ??= { battle: play.battle, next: 3000 });
    const foe = kept.battle.units.find(({ side }: any) => side === 'foe');
    const mara = kept.battle.units.find((unit: any) => unit.kind === 'mara');
    const ids = { mara: kept.next++, front: kept.next++, back: kept.next++ };
    const creature = { ...foe, size: 1, hp: 3, maxHp: 3, intents: [], attacks: [] };
    // Mara stands beside the one behind, and cornerwise to the one in front of it, which only her swing would reach.
    play.battle = {
      ...kept.battle, flood: null, marks: [], props: [], fire: kept.battle.fire.map(() => 0), terrain: kept.battle.terrain.map(() => 'floor'),
      units: [{ ...mara, id: ids.mara, x: 2, y: 3, move: 3, moved: false, acted: false, charges: { ...mara.charges, anchor: 0 } }, { ...creature, id: ids.front, kind: 'drudge', x: 3, y: 4 }, ...(kind ? [{ ...creature, id: ids.back, kind, x: 3, y: 3 }] : [])],
    };
    play.view.show(play.battle);
    play.settle();
    const all = play.battle.units.map(({ id }: any) => id);
    for (const late = performance.now() + 60_000; !all.every((id: number) => play.view.units.get(id).figure.on(0, 0.3) !== null);) {
      if (performance.now() > late) throw new Error('no picture');
      await new Promise(requestAnimationFrame);
    }
    play.select(ids.mara);
    // A point in the cell behind, where the one in front is drawn.
    const middle = play.screen({ x: 3, y: 3 });
    const wide = play.screen({ x: 4, y: 3 }).x - middle.x;
    for (let dy = 0.45; dy >= -0.45; dy -= 0.05) for (const dx of [0, -0.1, 0.1]) {
      const [x, y] = [middle.x + dx * wide, middle.y + dy * wide];
      const at = play.stage.pick(x, y);
      if (at?.x === 3 && at.y === 3 && play.view.drawnAt(x, y, 0)?.id === ids.front) return { x, y, ids };
    }
    throw new Error('the creature in front hides nothing of the cell');
  }, back);
  const state = (tapped: { x: number; y: number }, attack: string | null) => page.evaluate(({ x, y, attack: hand }) => {
    const play = window.app.play! as any;
    if (hand) play.choose(hand);
    play.tap(x, y);
    return { at: play.pending?.do === 'attack' ? play.pending.at : null, attack: play.pending?.attack, behind: document.querySelector('.hint .behind') !== null };
  }, { ...tapped, attack });

  // With the hook in hand, and with nothing in hand: it means the Gaff, which she can hit from here.
  expect(await state(await put('gaff'), 'hook')).toMatchObject({ at: { x: 3, y: 3 }, attack: 'hook' });
  expect((await state(await put('gaff'), null)).at).toEqual({ x: 3, y: 3 });
  // Nobody stands there: with the hook in hand the cell can still be had.
  expect(await state(await put(null), 'hook')).toEqual({ at: null, attack: undefined, behind: true });

  const through = () => page.evaluate(() => {
    const play = window.app.play! as any;
    play.settle();
    play.refresh();
    return play.view.frames.root.children.filter(({ name }: any) => name === 'through').map(({ position }: any) => `${position.x},${position.z}`);
  });
  await put(null);
  expect(await through()).toEqual(['3,3']);
  // The board on its side has other cells behind it.
  await page.setViewportSize({ width: 865, height: 412 });
  await expect.poll(() => page.evaluate(() => window.app.play!.stage.sideways), { timeout: 60_000 }).toBe(true);
  const turned = await page.evaluate(() => (window.app.play! as any).view.frames.root.children.filter(({ name }: any) => name === 'through').map(({ position }: any) => `${position.x},${position.z}`));
  expect(turned).toHaveLength(1);
  expect(turned).not.toEqual(['3,3']);
});
