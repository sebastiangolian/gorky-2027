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
