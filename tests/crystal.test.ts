import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { at, blockAt, isLit, lightOf, shining, terrain } from '../src/game/board';
import { missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import { DIRS, step } from '../src/core/grid';
import { about } from '../src/lessons';
import { find, scene } from './helpers';

describe('crystals', () => {
  // A lamp, a crystal in its light, and two more that only the first can reach.
  const cave = () => scene(['M......', 'l.c....', '...c...', '....c.s', '.......']);

  it('are dark until a lamp burns near them, and pass the light on to each other', () => {
    const b = cave();
    expect(shining(b)).toEqual([]);
    const { battle, events } = run(b, { do: 'kindle', id: find(b, 'mara').id, lamp: b.props[0]!.id });
    expect(shining(battle)).toEqual([[2, 1], [3, 2], [4, 3]].map(([x, y]) => at(b, { x: x!, y: y! })));
    // Far out of the reach of the lamp itself.
    expect(lightOf(b)[at(b, { x: 5, y: 4 })]).toBe(0);
    expect(lightOf(battle)[at(b, { x: 5, y: 4 })]).toBe(1);
    expect(events.filter(({ t }) => t === 'flash')).toHaveLength(1);
  });

  it('say what has to happen first when they shine already', () => {
    const b = cave();
    const text = (now: typeof b): string => about(now, { x: 2, y: 1 })!.text;
    expect(text(b)).toContain('A lamp, a flare or fire near it makes it shine');
    const { battle } = run(b, { do: 'kindle', id: find(b, 'mara').id, lamp: b.props[0]!.id });
    expect(text(battle)).toContain('It shines now. When it goes dark and light wakes it again');
    // And that is what the rules do: a lamp that is lit beside one that shines already hurts nobody.
    const [near, far] = [scene(['..s....', 'M.c.l..', '...J...']), scene(['..s....', 'l.c.l..', 'M..J...'])];
    const flash = (now: typeof b, x: number): boolean => run(now, { do: 'kindle', id: find(now, 'juno').id, lamp: now.props.find((prop) => prop.x === x)!.id }).events.some(({ t }) => t === 'flash');
    Object.assign(find(near, 'juno'), { x: 4, y: 2 });
    Object.assign(find(far, 'juno'), { x: 4, y: 2 });
    far.props.find((prop) => prop.x === 0)!.lit = true;
    expect([flash(near, 4), flash(far, 4)]).toEqual([true, false]);
  });

  it('do not answer to a lantern', () => {
    const b = scene(['.Mc....', '.......']);
    expect(isLit(b, find(b, 'mara'))).toBe(true);
    expect(shining(b)).toEqual([]);
  });

  it('hurt creatures next to them when they begin to shine, once, and nobody of the crew', () => {
    const b = scene(['M......', 'l.c.J..', '.s.c.s.', '.......', '......s']);
    const { battle, events } = run(b, { do: 'kindle', id: find(b, 'mara').id, lamp: b.props[0]!.id });
    const hurt = events.flatMap((event) => (event.t === 'hurt' ? [event] : []));
    // The first stands next to one crystal, the second next to none, the third far away.
    expect(hurt).toEqual([expect.objectContaining({ amount: 1, cause: 'crystal' })]);
    expect(find(battle, 'juno').hp).toBe(find(b, 'juno').hp);
    // They shine already, so nothing happens again.
    const later = run(battle, { do: 'move', id: find(b, 'juno').id, to: { x: 5, y: 1 } });
    expect(later.events.some(({ t }) => t === 'flash')).toBe(false);
  });

  it('are as sharp as spikes', () => {
    const b = scene(['.Msc...', '.......']);
    find(b, 'shuck').hp = find(b, 'shuck').maxHp = 6;
    const { events } = run(b, { do: 'attack', id: find(b, 'mara').id, attack: 'hook', at: { x: 2, y: 0 } });
    expect(events).toContainEqual(expect.objectContaining({ t: 'hurt', cause: 'crystal', amount: 2 }));
  });

  it('of the gallery answer to each of its lamps, and nobody who lights one stands where a single creature shuts them in', () => {
    const mission = missionById('gallery')!;
    const b = createBattle(mission, mission.crew.map(recruit), 1);
    const lamps = b.props.filter(({ kind }) => kind === 'lamp');
    expect(lamps).toHaveLength(4);
    const around = (cell: { x: number; y: number }) => DIRS.map((dir) => step(cell, dir)).filter((next) => terrain(b, next) === 'floor' && !blockAt(b, next));
    for (const lamp of lamps) {
      const lit = { ...b, props: b.props.map((prop) => (prop.id === lamp.id ? { ...prop, lit: true } : prop)) };
      expect(shining(lit).length, `${lamp.x},${lamp.y}`).toBeGreaterThan(1);
      expect(around(lamp).some((cell) => around(cell).length > 1), `${lamp.x},${lamp.y}`).toBe(true);
    }
  });
});

describe('ways around', () => {
  const ways = (id: string) => {
    const mission = missionById(id)!;
    const b = createBattle(mission, mission.crew.map(recruit), 1);
    const open = (cell: { x: number; y: number }) => terrain(b, cell) === 'floor' && blockAt(b, cell)?.kind !== 'lamp';
    const around = (cell: { x: number; y: number }) => DIRS.map((dir) => step(cell, dir)).filter(open);
    return { lamps: b.props.filter(({ kind }) => kind === 'lamp'), around };
  };

  it('lead out of every cell beside a channel lamp on two sides, so that one creature shuts nobody in there', () => {
    const { lamps, around } = ways('channel');
    expect(lamps).toHaveLength(4);
    for (const lamp of lamps) for (const cell of around(lamp)) expect(around(cell).length, `${cell.x},${cell.y}`).toBeGreaterThan(1);
  });

  it('lead back down from the water of the harbour office, where people were shut in between two creatures', () => {
    expect(ways('office').around({ x: 5, y: 5 })).toHaveLength(3);
  });
});
