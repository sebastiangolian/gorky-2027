import { describe, expect, it } from 'vitest';
import { MANY_PL, PL } from '../src/lang/pl';
import { find, scene } from './helpers';
import { table } from './table';

describe('what costs our own only when the turn ends', () => {
  it('is said for the oil that leaves its own thrower in the fire, and the button is the red one', () => {
    const play = table(scene(['.....', '.....', '..H..', '.....', '.....']), 'hessel');
    play.choose('oil');
    play.point({ x: 2, y: 1 }, null);
    expect(play.shown.hint!.text).toContain('Hessel −1');
    expect(play.shown.hint!.text).not.toContain('nobody is hit');
    expect(play.shown.harm).toBe('Hessel −1');
    expect(play.shown.fatal).toBe(false);
  });

  it('has the skull when the fire is the end of him', () => {
    const b = scene(['.....', '.....', '..H..', '.....', '.....']);
    find(b, 'hessel').hp = 1;
    const play = table(b, 'hessel');
    play.choose('oil');
    play.point({ x: 2, y: 1 }, null);
    expect(play.shown.fatal).toBe(true);
    expect(play.shown.harm).toBe('Hessel falls');
  });

  it('is not said of fire somebody stands in already', () => {
    const b = scene(['.....', '.....', '..H..', '.....', '.....']);
    const { x, y } = find(b, 'hessel');
    b.fire[y * b.w + x] = 2;
    const play = table(b, 'hessel');
    play.choose('oil');
    play.point({ x: 2, y: 1 }, null);
    expect(play.shown.harm).toBeNull();
  });
});

describe('a burr that bursts beside a lit lamp', () => {
  const blow = (kind: 'dare' | 'goal' | 'neither') => {
    const b = scene(['.....', '.....', '.....', '..b..', '..M..'], kind === 'goal' ? { goal: { kind: 'lamps' } } : {});
    find(b, 'burr').hp = 1;
    b.props.push({ id: b.nextId++, kind: 'lamp', x: 1, y: 3, lit: true });
    if (kind === 'dare') b.dare = { id: 'ebb-lamps', kind: 'lamps', n: 0, pays: 1, count: 0, state: 'open' };
    const play = table(b, 'mara');
    play.choose('hook');
    play.point({ x: 2, y: 3 }, find(play.battle, 'burr'));
    return play.shown;
  };

  it.each(['dare', 'goal'] as const)('says so, and where the %s counts lamps the button warns', (kind) => {
    const shown = blow(kind);
    expect(shown.hint!.text).toContain('a lamp goes out');
    expect(shown.snuffs).toBe(true);
  });

  it('only says so where lamps count for nothing', () => {
    const shown = blow('neither');
    expect(shown.hint!.text).toContain('a lamp goes out');
    expect(shown.snuffs).toBe(false);
  });
});

it('the Polish lines say what they mean', () => {
  expect(MANY_PL['{name} can only walk {n} cells.']).toEqual(['{name} może przejść najwyżej {n} pole.', '{name} może przejść najwyżej {n} pola.', '{name} może przejść najwyżej {n} pól.']);
  expect(PL['Otherwise the dare is lost.']).toBe('Inaczej wyzwanie przepadnie.');
  expect(PL['Creatures in its light take full damage. Lighting it counts as the strike of this turn.']).toContain('Zapalenie lampy zużywa atak.');
});
