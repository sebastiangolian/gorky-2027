import { describe, expect, it } from 'vitest';
import { floodIn, run } from '../src/game/battle';
import { cellOf, distances, terrain } from '../src/game/board';
import { helped, HELPS } from '../src/game/helps';
import { missionById } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import type { Battle } from '../src/game/state';
import { together } from '../src/render/view';
import { declare, find, scene, veterans } from './helpers';

const watch = (map: string[], turn: number) => ({ ...scene(map, { goal: { kind: 'watch' }, flood: 11 }), turn });

it('the sea keeps to what the header says, also when somebody falls in that turn', () => {
  const b = watch(['.......', '.......', '.......', '.......', '.....s.', 'M....R.'], 12);
  b.units = b.units.map((one) => (one.kind === 'rook' ? { ...one, hp: 1 } : one));
  declare(b, 'shuck', 'pinch', { dir: 2 });
  expect(floodIn(b)).toBe(2);
  expect(run(b, { do: 'end' }).events.some((event) => event.t === 'terrain' && event.terrain === 'water')).toBe(false);
});

it('the splash of a person is shown in their own chain', () => {
  const b = watch(['.......', '.......', '.......', '.......', '.......', 'M....R.'], 11);
  const { events } = run(b, { do: 'end' });
  const from = events.findIndex(({ t }) => t === 'splash');
  const chains = together(events, from).map((chain) => chain.map((i) => `${events[i]!.t}${(events[i] as { id: number }).id}`));
  expect(chains).toEqual([['splash1', 'push1', 'hurt1'], ['splash2', 'push2', 'hurt2']]);
});

describe.each([['calm', 5], ['steady', 3], ['grim', 5]] as const)('in The Cisterns on %s', (level, wide) => {
  const mission = missionById('cisterns')!;
  const row = 8;

  it.each([['without', false], ['with', true]] as const)('everybody has to get through one hole, and the sea carries whoever does not to where the way goes on, %s the pump', (_, pump) => {
    const start = createBattle(pump ? helped(mission, HELPS.filter(({ to }) => to === mission.id)) : mission, veterans(), 1, level);
    expect(start.props.some(({ kind }) => kind === 'pump')).toBe(pump);
    // One hole: what is open in that row lies side by side.
    const open = Array.from({ length: start.w }, (_, x) => x).filter((x) => terrain(start, { x, y: row }) !== 'wall');
    expect([open.length, open.at(-1)! - open[0]! + 1]).toEqual([wide, wide]);
    const exits = start.terrain.flatMap((kind, i) => (kind === 'exit' ? [cellOf(start, i)] : []));
    const mara = find(start, 'mara');
    let thrown = 0;
    for (let i = row * start.w; i < start.terrain.length; i++) {
      const cell = cellOf(start, i);
      if (terrain(start, cell) === 'wall' || start.props.some((prop) => prop.x === cell.x && prop.y === cell.y)) continue;
      let b: Battle = { ...start, waves: {}, marks: [], units: [{ ...mara, ...cell, hp: 9, maxHp: 9 }] };
      for (let turn = 0; turn < 3; turn++) {
        const { battle, events } = run(b, { do: 'end' });
        for (const event of events) if (event.t === 'hurt') {
          expect([2, 3]).toContain(event.amount);
          if (event.amount === 3) thrown += 1;
        }
        b = battle;
        // Between the pump and the wall there is no way out, but the next row that goes under takes them along.
        const free = [b, run(b, { do: 'end' }).battle].some((then) => {
          const one = find(then, 'mara');
          return distances({ ...then, units: [] }, one, exits)[one.y * then.w + one.x]! < Infinity;
        });
        expect(free, `${cell.x},${cell.y}`).toBe(true);
      }
    }
    // Through a wide hole there is a way around the corner, so nobody is thrown over the wall.
    expect(thrown > 0).toBe(level === 'steady');
  });
});

describe('over a wall', () => {
  /** What the sea at the end of this turn does to Mara. */
  const wave = (map: string[]) => {
    const b = scene(map, { flood: 1 });
    const mara = find(b, 'mara');
    const { battle, events } = run(b, { do: 'end' });
    const after = find(battle, 'mara');
    return { lost: mara.hp - after.hp, x: after.x, y: after.y, hurts: events.filter((event) => event.t === 'hurt' && event.id === mara.id).length };
  };

  it('the sea takes one more: it is a way up, but not a cheap one', () => {
    expect(wave(['.....', '#####', '..M..'])).toEqual({ lost: 3, x: 2, y: 0, hurts: 1 });
    expect(wave(['.....', '%%%%%', '..M..']).lost).toBe(3);
    // The same over a lamp or a barrel.
    expect(wave(['.', 'o', 'M']).lost).toBe(3);
  });

  it('it takes 2 where the way is free, also around a corner or past somebody', () => {
    expect(wave(['.....', '.....', '..M..'])).toMatchObject({ lost: 2, x: 2, y: 1 });
    expect(wave(['.....', '#.###', '..M..'])).toMatchObject({ lost: 2, x: 1, y: 1 });
    expect(wave(['.', 'R', 'M'])).toMatchObject({ lost: 2, x: 0, y: 0 });
  });

  it('is what the board says before the turn ends, wherever people stand', () => {
    for (const id of ['cisterns', 'tide', 'patience', 'legs']) {
      const mission = missionById(id)!;
      for (let seed = 1; seed < 9; seed++) {
        let b = createBattle(mission, veterans(), seed);
        for (let turn = 0; turn < 7 && b.result === 'playing'; turn++) {
          const told = run(b, { do: 'end' });
          const again = run(b, { do: 'end' });
          expect(again.events).toEqual(told.events);
          for (const event of told.events) if (event.t === 'hurt' && event.cause === 'sea') expect([1, 2, 3]).toContain(event.amount);
          b = told.battle;
        }
      }
    }
  });
});
