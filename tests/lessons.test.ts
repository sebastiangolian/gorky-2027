import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { about, blasts, fates, inVain, LESSONS, reasons, redCells } from '../src/lessons';
import { declare, find, scene } from './helpers';

describe('explanations', () => {
  const fits = (id: string, map: string[]): boolean => LESSONS.find((lesson) => lesson.id === id)!.when(scene(map), { threatened: false, canRewind: false });

  it('of water and spikes wait for a creature that can be pushed in', () => {
    expect(fits('sea', ['M..s~'])).toBe(true);
    expect(fits('spikes', ['M..s^'])).toBe(true);
    // Too heavy, or flying.
    for (const letter of ['h', 'k', 'C']) {
      expect(fits('sea', [`M..${letter}~`])).toBe(false);
      expect(fits('spikes', [`M..${letter}^`])).toBe(false);
    }
  });
});

describe('red cells', () => {
  it('cover everything an explosion will reach, also where nobody stands', () => {
    // The Shuck hits the barrel, and the barrel hits everything around it.
    const b = declare(scene(['.....', '.so..', '.....', 'M....']), 'shuck', 'pinch', { dir: 1 });
    const { events } = run(b, { do: 'end' });
    const around = [1, 2, 3, 6, 7, 8, 11, 12, 13];
    expect(blasts(b, events).sort((one, two) => one - two)).toEqual(around);
    expect(around.every((cell) => redCells(b, events).danger.has(cell))).toBe(true);
    expect(redCells(b, events).danger.has(15)).toBe(false);
  });
});

describe('what somebody is about to lose', () => {
  const why = (b: ReturnType<typeof scene>): string => reasons(b, run(b, { do: 'end' }).events, find(b, 'mara').id);

  it('names the attack and the knock that follows', () => {
    const b = declare(scene(['h..M#']), 'hullback', 'ram', { dir: 1 });
    expect(why(b)).toBe('Ram 3, knocked into something 1');
  });

  it('does not take the blow on the second one for the knock of the first', () => {
    // Number Nine runs into both of them, and each has a wall behind.
    const b = declare(scene(['A..J#', '...M#']), 'auger', 'bore', { dir: 1 });
    expect(why(b)).toBe('Bore 3, knocked into something 1');
    expect(reasons(b, run(b, { do: 'end' }).events, find(b, 'juno').id)).toBe('Bore 3, knocked into something 1');
  });

  it('names the water, the spikes, the fire and the ring', () => {
    expect(why(declare(scene(['h..M~']), 'hullback', 'ram', { dir: 1 }))).toBe('Ram 3, water 2');
    expect(why(declare(scene(['h..M^', '.....']), 'hullback', 'ram', { dir: 1 }))).toContain('spikes 2');
    const b = scene(['M....']);
    b.fire[0] = 1;
    b.marks = [{ x: 0, y: 0, foe: 'shuck' }];
    expect(why(b)).toBe('fire 1, ring 1');
  });
});

describe('how somebody fell', () => {
  it('names the attack, the turn, and the sea only when it was the sea', () => {
    const b = declare(scene(['s....', 'M....', '.....', '.....'], { flood: 5 }), 'shuck', 'pinch', { dir: 2 });
    find(b, 'mara').hp = 1;
    expect(fates(b, run(b, { do: 'end' }).events)).toEqual([{ kind: 'mara', turn: 1, how: 'Pinch 1', sea: false }]);
    const low = scene(['s....', '.....', '.....', 'M....'], { flood: 1 });
    find(low, 'mara').hp = 1;
    expect(fates(low, run(low, { do: 'end' }).events)).toMatchObject([{ kind: 'mara', sea: true }]);
  });
});

it('a lamp whose light is swallowed still burns, and says so', () => {
  const b = scene(['L.m..L', 'M.....']);
  expect(about(b, { x: 0, y: 0 })!.text).toContain('take full damage');
  const near = scene(['Lm...L', 'M.....']);
  expect(about(near, { x: 0, y: 0 })!.text).toContain('Murk swallows its light');
  expect(about(near, { x: 5, y: 0 })!.text).toContain('take full damage');
});

describe('an attack in vain', () => {
  const at = (map: string[], kind: 'mara' | 'juno', attack: 'hook' | 'flare', x: number, y: number): boolean => {
    const b = scene(map);
    return inVain(b, { do: 'attack', id: find(b, kind).id, attack, at: { x, y } });
  };

  it('is one at an empty cell, or at a lamp of our own', () => {
    expect(at(['M..'], 'mara', 'hook', 1, 0)).toBe(true);
    expect(at(['ML.'], 'mara', 'hook', 1, 0)).toBe(true);
    expect(at(['Ms.'], 'mara', 'hook', 1, 0)).toBe(false);
    expect(at(['Mo.'], 'mara', 'hook', 1, 0)).toBe(false);
  });

  it('is never one that brings light', () => {
    expect(at(['J...'], 'juno', 'flare', 3, 0)).toBe(false);
  });
});
