import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/lessons';
import { scene } from './helpers';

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
