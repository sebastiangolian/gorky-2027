import { describe, expect, it } from 'vitest';
import { bend, box, shape } from '../src/ui/sketch';

/** The points where the pen changes direction. */
const corners = (d: string): number[][] => [...d.matchAll(/([MLQ])([^A-Z]*)/gi)].map(([, , rest]) => rest!.trim().split(/[ ,]+/).map(Number).slice(-2));

describe('the hand that draws', () => {
  it('keeps every corner in its place, and only bends what is between them', () => {
    const { d, w, h } = bend('M2 3h10v6h-10z');
    expect(corners(d)).toEqual([[2, 3], [12, 3], [12, 9], [2, 9], [2, 3]]);
    expect(d).toContain('Q');
    expect([w, h]).toEqual([10, 6]);
  });

  it('draws the same thing in the same way every time', () => expect(bend('M0 0l9 4-3 8z')).toEqual(bend('M0 0l9 4-3 8z')));

  it('understands numbers without a space, more pairs after a letter, and curves', () => {
    expect(corners(bend('M1.5.5l4-3 2.500.5').d)).toEqual([[1.5, 0.5], [5.5, -2.5], [8, -2]]);
    expect(bend('M0 0q5-4 10 0t10 0a2 1 0 0 1 4 0').w).toBe(24);
  });

  it('gives a side in the shade only to what is large enough to have one, and not to the ground', () => {
    expect(box(0, 0, 8, 6, '#fff')).toContain('#shade');
    expect(box(0, 0, 1, 6, '#fff')).not.toContain('#shade');
    expect(box(-60, 0, 220, 60, '#fff')).not.toContain('#shade');
    expect(shape('M0 0h9v9z', 'none')).not.toContain('#shade');
  });
});
