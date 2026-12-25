import { describe, expect, it } from 'vitest';
import { ALL_MISSIONS, type Line } from '../src/game/missions';
import { staged } from '../src/ui/screens';

const say = (...who: Line[0][]): Line[] => who.map((one) => [one, 'Hm.']);

describe('sides of a talk', () => {
  it('lets two people talk to and fro', () => {
    const scene = staged(say('mara', 'rook', 'mara'));
    expect(scene.map(({ right }) => right)).toEqual([false, true, false]);
    expect(scene.map(({ other }) => other?.who)).toEqual([undefined, 'mara', 'rook']);
  });

  it('gives a third person the place of whoever has been silent longer', () => {
    const scene = staged(say('mara', 'rook', 'juno', 'rook'));
    expect(scene.map(({ right }) => right)).toEqual([false, true, false, true]);
    expect(scene[2]!.other?.who).toBe('rook');
    expect(scene[3]!.other?.who).toBe('juno');
  });

  it('never shows the same person twice', () => {
    for (const { before, after } of ALL_MISSIONS) {
      for (const lines of [before, after]) staged(lines).forEach(({ other }, i) => expect(other?.who === lines[i]![0] && other !== null).toBe(false));
    }
  });
});
