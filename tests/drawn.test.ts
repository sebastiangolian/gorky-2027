import { describe, expect, it } from 'vitest';
import { CREW, type CrewKind } from '../src/game/kinds';
import { ALL_MISSIONS, type Feeling } from '../src/game/missions';
import { drawn } from '../src/ui/drawn';

const FEELINGS: Feeling[] = ['calm', 'glad', 'worried', 'stern', 'surprised'];

describe('portraits', () => {
  it.each(Object.keys(CREW) as CrewKind[])('%s has a face of their own for every feeling', (kind) => {
    const faces = FEELINGS.map((feeling) => decodeURIComponent(drawn(kind, 'still', false, feeling)));
    expect(new Set(faces).size).toBe(FEELINGS.length);
    for (const face of [...faces, ...FEELINGS.map((feeling) => decodeURIComponent(drawn(kind, 'talk', false, feeling)))]) expect(face).not.toMatch(/NaN|undefined/);
  });

  it('are used: nobody tells the whole story with one face', () => {
    const felt = ALL_MISSIONS.flatMap(({ before, after }) => [...before, ...after]).map(([, , feeling = 'calm']) => feeling);
    for (const feeling of FEELINGS) expect(felt.filter((one) => one === feeling).length).toBeGreaterThan(8);
  });
});
