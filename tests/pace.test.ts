import { describe, expect, it } from 'vitest';
import { Pace } from '../src/pace';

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
