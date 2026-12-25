import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { isLit, lightOf, targets } from '../src/game/board';
import type { Battle, Unit } from '../src/game/state';
import { declare, scene as battleOf, veterans } from './helpers';

const one = (b: Battle, kind: string): Unit => b.units.find((unit) => unit.kind === kind)!;
const count = (b: Battle, kind: string): number => b.units.filter((unit) => unit.kind === kind).length;

describe('Edda', () => {
  it('cracks the crust with a weight, over a wall', () => {
    const b = battleOf(['.......', '..s....', '..#....', '..D....']);
    const edda = one(b, 'edda');
    const shuck = one(b, 'shuck');
    expect(isLit(b, shuck)).toBe(false);
    const { battle } = run(b, { do: 'attack', id: edda.id, attack: 'weight', at: shuck });
    expect(one(battle, 'shuck').hp).toBe(shuck.hp - 2);
  });

  it('drags a friend next to her without hurting', () => {
    const b = battleOf(['D...R', '.....', '..s..']);
    const rook = one(b, 'rook');
    const { battle, events } = run(b, { do: 'attack', id: one(b, 'edda').id, attack: 'rope', at: rook });
    expect(one(battle, 'rook')).toMatchObject({ x: 1, y: 0, hp: rook.hp });
    expect(events.some(({ t }) => t === 'hurt')).toBe(false);
  });

  it('rolls out a barrel, but not where it would lock somebody in', () => {
    const b = battleOf(['.....', 'D....', '....s']);
    const edda = one(b, 'edda');
    const { battle } = run(b, { do: 'attack', id: edda.id, attack: 'keg', at: { x: 1, y: 1 } });
    expect(battle.props).toMatchObject([{ kind: 'barrel', x: 1, y: 1 }]);
    const narrow = battleOf(['##.##', 'D....', '##s##']);
    expect(targets(narrow, one(narrow, 'edda'), 'keg')).toEqual([]);
  });
});

describe('creatures of the sea bed', () => {
  it('a Murk swallows lamps and lanterns around it, but not fire and flares', () => {
    const b = battleOf(['.......', '..Lm...', '.....M.', '.......']);
    const murk = one(b, 'murk');
    expect(isLit(b, murk)).toBe(false);
    // Two cells away the lamp still shines.
    expect(lightOf(b)[1 * b.w + 1]).toBe(1);
    expect(isLit({ ...b, glows: [{ x: murk.x, y: murk.y, turns: 1 }] }, murk)).toBe(true);
    const fire = [...b.fire];
    fire[murk.y * b.w + murk.x] = 1;
    expect(isLit({ ...b, fire }, murk)).toBe(true);
  });

  it('a Brood falls apart into two Shucks, unless it drowns', () => {
    const b = battleOf(['.....', '.rR..', '.....', '....s']);
    const weak = { ...b, units: b.units.map((unit) => (unit.kind === 'brood' ? { ...unit, hp: 1 } : unit)) };
    const { battle, events } = run(weak, { do: 'attack', id: one(b, 'rook').id, attack: 'rivet', at: one(b, 'brood') });
    expect(count(battle, 'brood')).toBe(0);
    expect(count(battle, 'shuck')).toBe(3);
    expect(events.filter(({ t }) => t === 'emerge')).toHaveLength(2);

    const shore = battleOf(['.....', '~rM..', '.....', '....s']);
    const drowned = run(shore, { do: 'attack', id: one(shore, 'mara').id, attack: 'hook', at: one(shore, 'brood') }).battle;
    expect(count(drowned, 'brood')).toBe(0);
    expect(count(drowned, 'shuck')).toBe(1);
  });

  it('a mission is not over while the small ones are left', () => {
    const b = battleOf(['.....', '.rR..', '.....'], { goal: { kind: 'clear' } });
    const weak = { ...b, units: b.units.map((unit) => (unit.kind === 'brood' ? { ...unit, hp: 1 } : unit)) };
    expect(run(weak, { do: 'attack', id: one(b, 'rook').id, attack: 'rivet', at: one(b, 'brood') }).battle.result).toBe('playing');
  });

  it('a Tender mends the creatures around it, not itself, and never attacks', () => {
    const b = battleOf(['td....', '......', '......', '....d.', '......', '.....M']);
    const hurt = { ...b, units: b.units.map((unit) => (unit.side === 'foe' ? { ...unit, hp: 1, move: 0 } : unit)) };
    const { battle } = run(hurt, { do: 'end' });
    expect(battle.units.filter(({ side }) => side === 'foe').map(({ kind, hp }) => [kind, hp])).toEqual([['tender', 1], ['drudge', 3], ['drudge', 1]]);
    expect(one(battle, 'tender').intents).toEqual([]);
  });

  it('a Tender goes to whoever is hurt', () => {
    const b = battleOf(['.......', 't......', '.......', '.......', '......d', '.......', 'M......']);
    const hurt = { ...b, units: b.units.map((unit) => (unit.kind === 'drudge' ? { ...unit, hp: 1, move: 0 } : unit)) };
    const far = (battle: Battle): number => Math.abs(one(battle, 'tender').x - 6) + Math.abs(one(battle, 'tender').y - 4);
    expect(far(run(hurt, { do: 'end' }).battle)).toBeLessThan(far(hurt));
  });
});

it('everybody of the crew has three attacks when fully equipped', () => {
  for (const { attacks } of veterans()) expect(attacks).toHaveLength(3);
});

describe('Number Nine', () => {
  const crash = (map: string[], dir: 0 | 1 | 2 | 3): Battle => run(declare(battleOf(map), 'auger', 'bore', { dir }), { do: 'end' }).battle;

  it('runs until any part of it is stopped, and hits the whole row', () => {
    const b = declare(battleOf(['.....', '.A...', '.....', '.....', '.R...', '.....', '.....']), 'auger', 'bore', { dir: 2 });
    const { events } = run(b, { do: 'end' });
    expect(events.find(({ t }) => t === 'move')).toMatchObject({ path: [{ x: 1, y: 2 }] });
    expect(events.find(({ t }) => t === 'hurt')).toMatchObject({ amount: 3 });
    expect(events.find(({ t }) => t === 'push')).toMatchObject({ to: { x: 1, y: 5 } });
  });

  it('goes through rubble, but not through a wall', () => {
    const through = crash(['A.%..', '.....', 'M....'], 1);
    expect(through.terrain).not.toContain('rubble');
    const map = ['A.#..', '.....', '.....', '....M'];
    const { events } = run(declare(battleOf(map), 'auger', 'bore', { dir: 1 }), { do: 'end' });
    expect(events.find(({ t }) => t === 'boom')).toBeUndefined();
    expect(events.filter(({ t }) => t === 'terrain')).toEqual([]);
  });

  it('is hurt by a barrel in its way', () => {
    const after = crash(['A...o', '.....', '.....', '.....', 'M....'], 1);
    expect(one(after, 'auger').hp).toBeLessThan(one(after, 'auger').maxHp);
    expect(after.props).toEqual([]);
  });

  it('attacks twice from half health down, and runs last', () => {
    const b = battleOf(['A....', '.....', '.....', 'M....', '.R...']);
    const tired = (hp: number): string[] => {
      const { battle } = run({ ...b, units: b.units.map((unit) => (unit.kind === 'auger' ? { ...unit, hp, move: 0 } : unit)) }, { do: 'end' });
      return one(battle, 'auger').intents.map(({ attack }) => attack);
    };
    expect(tired(34)).toHaveLength(1);
    expect(tired(12)).toEqual(['spoil', 'bore']);
  });
});
