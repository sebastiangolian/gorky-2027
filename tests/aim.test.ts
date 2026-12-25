import { describe, expect, it } from 'vitest';
import { crewPicture } from '../src/render/figures/crew';
import type { Mood } from '../src/render/figures/figure';
import { foePicture } from '../src/render/figures/foes';

/** Degrees above the horizon to which a part points, found by a piece of its drawing. */
const points = (svg: string, piece: string): number => {
  const place = [...svg.matchAll(/<g transform="matrix\(([^)]+)\)[^>]*>(.*?)<\/g>/gs)].find(([, , draw]) => draw!.includes(piece));
  const [a, b] = place![1]!.split(' ').map(Number);
  return (Math.atan2(-b!, a!) * 180) / Math.PI;
};
const [ACROSS, UP, DOWN] = [Math.PI / 2, Math.PI, 0];

describe('attacks point at their target', () => {
  const hook = (turn: number): number => points(crewPicture('mara', { action: 'strike', using: 'hook', k: 0.5, turn } satisfies Partial<Mood>, turn === UP), 'M-52 -4');
  it('holds the hook across, up and down', () => {
    expect(Math.abs(hook(ACROSS))).toBeLessThan(20);
    expect(hook(UP)).toBeGreaterThan(60);
    expect(hook(DOWN)).toBeLessThan(-60);
  });

  it('turns the snout of a Wheeze before it spits', () => {
    const own = /<g transform="matrix\([^)]+\)[^>]*>(.*?)<\/g>/gs;
    const parts = (turn: number): string[] => [...foePicture('wheeze', { turn }).matchAll(own)].map(([all]) => all);
    expect(parts(UP)).not.toEqual(parts(ACROSS));
    expect(parts(DOWN)).not.toEqual(parts(ACROSS));
  });
});
