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
          { ...mara, id: ids[0], x: what === 'lamp' ? 2 : 1, y, move: 6, moved: what === 'moved', acted: false },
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
