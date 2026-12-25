import { describe, expect, it } from 'vitest';
import { Shapes } from '../src/render/shapes';

const lines = (shapes: Shapes): number => shapes.edges.length / 6;

describe('lines inside shapes', () => {
  it('draws the twelve edges of a box, once each', () => {
    expect(lines(new Shapes().box(0xffffff, 1, 1, 1))).toBe(12);
  });

  it('draws the rims of a tube, not its round side', () => {
    expect(lines(new Shapes().tube(0xffffff, 1, 1, 2, 10))).toBe(20);
  });

  it('draws nothing inside a ball', () => {
    expect(lines(new Shapes().ball(0xffffff, 1, 2))).toBe(0);
  });
});
