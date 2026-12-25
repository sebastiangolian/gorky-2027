import { describe, expect, it } from 'vitest';
import { awake } from '../src/render/shift';
import { salted } from '../src/ui/drawn';
import { MEN, shiftMan } from '../src/ui/shift';

describe('the night shift', () => {
  it('wakes up two by two while the stove burns', () => {
    expect([1, 2, 3, 6, 9].map((turn) => awake({ turn, result: 'playing' }))).toEqual([0, 2, 4, 10, 10]);
  });

  it('is all awake at the end, and all salt without the stove', () => {
    expect(awake({ turn: 6, result: 'won' })).toBe(11);
    expect(awake({ turn: 4, result: 'lost' })).toBe(0);
  });

  it('has no colour left under the salt, but keeps its lines', () => {
    for (const man of MEN) {
      const salt = salted(shiftMan(man, 'asleep'));
      expect(salt).not.toContain(`fill="${man.coat}"`);
      expect(salt).toContain('#17121a');
    }
  });
});
