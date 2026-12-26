import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { at, isLit, lightOf, shining } from '../src/game/board';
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
});
