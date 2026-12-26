import { describe, expect, it } from 'vitest';
import { reachable } from '../src/game/board';
import { createFoe, heelIn, run } from '../src/game/battle';
import { buy, fighter, newCampaign } from '../src/game/campaign';
import type { Battle, Heel } from '../src/game/state';
import { attack, declare, find, has, play, scene } from './helpers';

const END = { do: 'end' } as const;
const HEEL: Heel = { every: 2, to: 1 };
const deck = (map: string[], turn = 2): Battle => ({ ...scene(map, { heel: HEEL }), turn });

describe('the Eel', () => {
  it('swims, and cannot be drowned', () => {
    const b = scene(['M.~~~', '....~', '.....']);
    b.units.push({ ...createFoe(b, 'eel', { x: 1, y: 0 }), intents: [] });
    expect(reachable(b, find(b, 'eel')).some(({ x, y }) => x === 3 && y === 0)).toBe(true);
    const after = attack(b, 'mara', 'hook', { x: 1, y: 0 });
    expect(find(after, 'eel')).toMatchObject({ x: 2, y: 0 });
    expect(after.events.some(({ t }) => t === 'splash')).toBe(false);
  });

  it('holds on to whoever it bites, who cannot walk but can strike', () => {
    const b = play(declare(scene(['.....', '.Me..', '.....']), 'eel', 'coil', { dir: 3 }), END);
    const mara = find(b, 'mara');
    expect(mara.hp).toBe(mara.maxHp - 1);
    expect(mara.held).toEqual([find(b, 'eel').id]);
    expect(mara.moved).toBe(true);
    expect(run(b, { do: 'move', id: mara.id, to: { x: 0, y: 1 } }).events).toEqual([]);
    // It does not walk away either.
    expect(find(b, 'eel')).toMatchObject({ x: 2, y: 1 });
    // One push, and she can walk in the same turn.
    const free = attack(b, 'mara', 'hook', { x: 2, y: 1 });
    expect(free.events).toContainEqual({ t: 'held', id: mara.id, by: null });
    expect(find(free, 'mara')).toMatchObject({ moved: false });
    expect(find(free, 'mara').held).toBeUndefined();
    expect(play(free, { do: 'move', id: mara.id, to: { x: 0, y: 1 } }).units).toBeTruthy();
  });

  it('lets go when a friend kills it, and keeps holding while it lives', () => {
    const start = declare(scene(['.....', '.Me.R', '.....']), 'eel', 'coil', { dir: 3 });
    find(start, 'eel').hp = 2;
    const b = play(start, END);
    const twice = play(b, END);
    expect(find(twice, 'mara').held).toEqual([find(twice, 'eel').id]);
    const free = attack(b, 'rook', 'rivet', { x: 2, y: 1 });
    expect(has(free, 'eel')).toBe(false);
    expect(find(free, 'mara').moved).toBe(false);
    expect(find(free, 'mara').held).toBeUndefined();
  });

  it('counts when there are two: somebody is free when both have let go', () => {
    const start = scene(['.....', 'eM..R', '.e...']);
    start.units.filter(({ kind }) => kind === 'eel').forEach((eel) => Object.assign(eel, { hp: 1, intents: [{ attack: 'coil', aim: { dir: eel.y === 1 ? 1 : 0 } }] }));
    const b = play(start, END);
    const mara = find(b, 'mara');
    expect(mara.held).toHaveLength(2);
    expect(b.events.filter(({ t }) => t === 'held')).toHaveLength(1);
    const once = attack(b, 'mara', 'hook', { x: 1, y: 2 });
    expect(find(once, 'mara')).toMatchObject({ moved: true, held: [b.units.find(({ kind, y }) => kind === 'eel' && y === 1)!.id] });
    const both = { ...once, units: once.units.map((unit) => (unit.kind === 'mara' ? { ...unit, acted: false } : unit)) };
    expect(find(attack(both, 'mara', 'hook', { x: 0, y: 1 }), 'mara').held).toBeUndefined();
  });

  it('comes up in the water, where nobody else can', () => {
    const at = (kind: 'eel' | 'shuck') => {
      const b = scene(['M...+', '.....'], { waves: { 2: [kind] } });
      return play(b, END).marks;
    };
    expect(at('eel')).toEqual([{ x: 4, y: 0, foe: 'eel' }]);
    expect(at('shuck')[0]).not.toMatchObject({ x: 4, y: 0 });
    const b = play(play(scene(['M...+', '.....'], { waves: { 2: ['eel'] } }), END), END);
    expect(has(b, 'eel')).toBe(true);
  });
});

describe('the Ballast', () => {
  it('is too heavy for a push, but rolls when the deck tilts, and hits what stops it', () => {
    const b = deck(['.q....#', 'M....J.']);
    expect(find(attack({ ...b, units: b.units.map((unit) => (unit.kind === 'mara' ? { ...unit, x: 0, y: 0 } : unit)) }, 'mara', 'hook', { x: 1, y: 0 }), 'ballast')).toMatchObject({ x: 1, y: 0 });
    expect(find(play(b, END), 'ballast').x).toBeGreaterThan(3);
    const row = deck(['q...J.']);
    const after = play(row, END);
    // Juno slides first, up to the rail, and it comes after.
    expect(find(after, 'juno')).toMatchObject({ x: 5, hp: find(row, 'juno').hp - 2 });
    expect(after.events).toContainEqual(expect.objectContaining({ t: 'hurt', cause: 'roll', amount: 2 }));
  });

  it('goes over the side where the rail is missing', () => {
    expect(has(play(deck(['M.q..~']), END), 'ballast')).toBe(false);
    expect(has(play(deck(['M.q..~'], 1), END), 'ballast')).toBe(true);
  });

  it('shares the deck with barrels, which stop at a chest', () => {
    const b = play(deck(['o..$..', 'M.....']), END);
    expect(b.props.find(({ kind }) => kind === 'barrel')).toMatchObject({ x: 2, y: 0 });
  });

  it('sets off a barrel, and does not hurt the wall', () => {
    const b = play(deck(['q..o.#', 'M.....']), END);
    expect(b.events.some(({ t }) => t === 'boom')).toBe(true);
    expect(find(play(deck(['q..#', 'M...']), END), 'ballast')).toMatchObject({ hp: 6 });
  });
});

describe('the Wake', () => {
  const ship = (turn = 2): Battle => {
    const b = deck(['.....', '~~.~~', '~~.~~', '..M..'].map((row) => row.replace('~~.', '~~..').replace('..M..', '..M...').replace('.....', '......')), turn);
    b.units.push({ ...createFoe(b, 'wake', { x: 0, y: 1 }), intents: [] });
    return b;
  };

  it('pulls the deck towards it, dives, and comes up on the other side', () => {
    const b = ship();
    expect(heelIn(b)).toEqual({ turns: 0, dir: 3 });
    const after = play(b, END);
    expect(after.events).toContainEqual({ t: 'heel', dir: 3 });
    expect(after.events).toContainEqual({ t: 'dive', id: find(b, 'wake').id, to: { x: 4, y: 1 } });
    expect(find(after, 'mara').x).toBe(1);
    expect(heelIn(after)).toEqual({ turns: 1, dir: 1 });
    // Without a tilt it stays.
    expect(find(play(ship(1), END), 'wake')).toMatchObject({ x: 0, y: 1 });
  });

  it('is hurt by a barrel that slides into it', () => {
    const b = ship();
    b.props.push({ id: 80, kind: 'barrel', x: 2, y: 1, lit: false }, { id: 81, kind: 'lamp', x: 3, y: 2, lit: true });
    const after = play(b, END);
    expect(find(after, 'wake').hp).toBe(44 - 8);
    expect(after.props.some(({ kind }) => kind === 'barrel')).toBe(false);
  });

  it('pays for every barrel in its rows, also when one sets off the other', () => {
    for (const [one, two] of [[{ x: 2, y: 1 }, { x: 2, y: 2 }], [{ x: 2, y: 1 }, { x: 3, y: 1 }]]) {
      const b = ship();
      b.props.push({ id: 80, kind: 'barrel', ...one!, lit: false }, { id: 81, kind: 'barrel', ...two!, lit: false });
      const after = play(b, END);
      expect(find(after, 'wake').hp).toBe(44 - 16);
      expect(after.props).toEqual([]);
    }
  });
});

it('sells sea legs only to those who are about to sail', () => {
  const crew = { ...newCampaign('steady'), salvage: 9 };
  expect(buy(crew, 'mara-grip')).toBe(crew);
  const sailor = buy({ ...crew, stars: { nine: 1 } }, 'mara-grip');
  expect(sailor.salvage).toBe(6);
  expect(fighter(sailor, 'mara').grip).toBe(true);
  expect(fighter(sailor, 'rook').grip).toBeUndefined();
});
