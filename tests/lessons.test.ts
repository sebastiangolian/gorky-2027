import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { about, LESSONS, reasons } from '../src/lessons';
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

describe('what somebody is about to lose', () => {
  const why = (b: ReturnType<typeof scene>): string => reasons(b, run(b, { do: 'end' }).events, find(b, 'mara').id);

  it('names the attack and the crash that follows', () => {
    const b = declare(scene(['h..M#']), 'hullback', 'ram', { dir: 1 });
    expect(why(b)).toBe('Ram 3, crash 1');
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

it('a lamp whose light is swallowed still burns, and says so', () => {
  const b = scene(['L.m..L', 'M.....']);
  expect(about(b, { x: 0, y: 0 })!.text).toContain('take full damage');
  const near = scene(['Lm...L', 'M.....']);
  expect(about(near, { x: 0, y: 0 })!.text).toContain('Murk swallows its light');
  expect(about(near, { x: 5, y: 0 })!.text).toContain('take full damage');
});
