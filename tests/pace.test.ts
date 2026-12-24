import { describe, expect, it } from 'vitest';
import { due, Pace } from '../src/pace';

const run = (seconds: number, frames: number, quality: 'low' | 'medium' | 'high' = 'high') => {
  const pace = new Pace();
  return Array.from({ length: frames }, () => pace.add(seconds, quality)).filter(Boolean);
};

describe('picture quality', () => {
  it('stays when the phone keeps up', () => expect(run(1 / 60, 600)).toEqual([]));
  it('goes down one step after a while of slow frames', () => expect(run(1 / 25, 90)).toEqual(['medium']));
  it('cannot go below the lowest', () => expect(run(1 / 10, 600, 'low')).toEqual([]));
  it('does not care about pauses', () => expect(run(2, 600)).toEqual([]));
});

describe('pictures a second', () => {
  /** How many a screen of this speed shows in one second. */
  const shown = (hertz: number, moving: boolean): number => {
    let last = 0;
    let count = 0;
    for (let i = 1; i <= hertz; i++) {
      const now = (i * 1000) / hertz;
      if (!due(now - last, moving)) continue;
      last = now;
      count += 1;
    }
    return count;
  };

  it('stay smooth while something moves, also on fast screens', () => {
    expect(shown(60, true)).toBe(60);
    expect(shown(90, true)).toBe(90);
    expect(shown(120, true)).toBe(60);
  });
  it('are halved while nothing does', () => {
    for (const hertz of [60, 90, 120]) expect(shown(hertz, false)).toBe(30);
  });
});
