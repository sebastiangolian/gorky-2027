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

it('nobody smiles at a sad or bitter line', () => {
  const said = ALL_MISSIONS.flatMap(({ before, after }) => [...before, ...after]).filter(([who]) => who !== null);
  // Calm people smile a little.
  const smiles = said.filter(([, , feeling = 'calm']) => feeling === 'calm' || feeling === 'glad').map(([, text]) => text);
  for (const words of ['They never wanted to for us', 'Goodnight, Anna', 'Good night, Patience.', 'Take your time, Keeper', 'Somebody will want to know that he tried', 'I hid three barrels', 'Every one of those crabs', 'wish we had gone another way', 'a good long shift']) {
    expect(said.filter(([, text]) => text.includes(words)), words).toHaveLength(1);
    expect(smiles.filter((text) => text.includes(words)), words).toEqual([]);
  }
});
