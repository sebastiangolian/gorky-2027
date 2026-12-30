import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { same } from '../src/core/grid';
import { cellOf, isLit, lightOf, reachable, targets, terrain } from '../src/game/board';
import type { Battle, Unit } from '../src/game/state';
import { crewFor, finish } from '../src/game/campaign';
import { taken } from '../src/game/dares';
import { CREW, CREW_KINDS } from '../src/game/kinds';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import { redCells } from '../src/lessons';
import { typical } from './typical';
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

  it('a Tender mends from the side where no people are', () => {
    for (let seed = 1; seed < 9; seed++) {
      const b = battleOf(['.......', '.......', '.......', '..Md..t', '.......', '.......']);
      const hurt = { ...b, random: seed, units: b.units.map((unit) => (unit.kind === 'drudge' ? { ...unit, hp: 1, move: 0 } : unit)) };
      const tender = one(run(hurt, { do: 'end' }).battle, 'tender');
      expect((tender.x - 3) ** 2 + (tender.y - 3) ** 2, `seed ${seed}`).toBeLessThanOrEqual(2);
      expect((tender.x - 2) ** 2 + (tender.y - 3) ** 2, `seed ${seed}`).toBeGreaterThan(4);
    }
  });

  it('a Tender goes to whoever is hurt', () => {
    // Away from the people, and past a creature that is well.
    const b = battleOf(['M......', '.......', '.......', 'h..t...', '.......', '.......', '......d']);
    const hurt = { ...b, units: b.units.map((unit) => (unit.kind === 'drudge' ? { ...unit, hp: 1, move: 0 } : unit.kind === 'hullback' ? { ...unit, move: 0 } : unit)) };
    const far = (battle: Battle): number => Math.abs(one(battle, 'tender').x - 6) + Math.abs(one(battle, 'tender').y - 6);
    expect(far(run(hurt, { do: 'end' }).battle)).toBeLessThan(far(hurt));
  });
});

describe('creatures that never strike', () => {
  const left = (map: string[], rest: Parameters<typeof battleOf>[1] = {}) => run(battleOf(map, { goal: { kind: 'clear' }, ...rest }), { do: 'end' });
  const gone = ({ events }: ReturnType<typeof run>) => events.flatMap((event) => (event.t === 'leave' ? [event] : []));

  it('go into the water by themselves when nothing else is left, and the mission is won', () => {
    const after = left(['M......', '....t..', '..t....', '~~~~~~~']);
    expect(after.battle.result).toBe('won');
    expect(gone(after)).toHaveLength(2);
    // Each of them walks to the edge, and then in.
    expect(gone(after)[0]).toMatchObject({ path: [{ x: 4, y: 2 }], into: { x: 4, y: 3 } });
    expect(gone(after)[1]).toMatchObject({ path: [], into: { x: 2, y: 3 } });
    expect(after.events.some(({ t }) => t === 'die')).toBe(false);
  });

  it('go into the ground where there is no water, or no way to it', () => {
    expect(gone(left(['M..t..']))).toMatchObject([{ path: [], into: null }]);
    expect(gone(left(['M..t#~']))).toMatchObject([{ path: [], into: null }]);
  });

  it('stay as long as there is somebody to look after, or somebody still to come', () => {
    expect(gone(left(['M.....t', '......s', '~~~~~~~']))).toEqual([]);
    expect(gone(left(['M.....t', '.......', '~~~~~~~'], { waves: { 3: ['shuck'] } }))).toEqual([]);
    const cracked = battleOf(['M.....t', '.......', '~~~~~~~'], { goal: { kind: 'clear' } });
    cracked.marks = [{ x: 3, y: 0, foe: 'shuck' }];
    expect(gone(run(cracked, { do: 'end' }))).toEqual([]);
    // A Bloom does not strike either, but it calls those that do.
    expect(gone(left(['M.....t', '....f..', '~~~~~~~']))).toEqual([]);
  });

  it('do not end a riddle or a watch', () => {
    expect(left(['M.....t', '~~~~~~~'], { goal: { kind: 'riddle' } }).battle.result).toBe('lost');
    const watch = left(['M.....t', '~~~~~~~'], { goal: { kind: 'watch' } });
    expect(gone(watch)).toEqual([]);
    expect(watch.battle.result).toBe('playing');
  });

  it('count for no dare, but do not spoil the last blow', () => {
    const b = battleOf(['.......', '.Ms...t', '.......', '~~~~~~~'], { goal: { kind: 'clear' } });
    one(b, 'shuck').hp = 1;
    const end = (kind: 'last' | 'drown', who?: 'mara' | 'rook') => {
      const start = { ...b, dare: taken({ id: 'here', kind, n: kind === 'drown' ? 1 : 0, pays: 1, ...(who ? { who } : {}) }) };
      const struck = run(start, { do: 'attack', id: one(b, 'mara').id, attack: 'hook', at: { x: 2, y: 1 } }).battle;
      expect(struck).toMatchObject({ result: 'playing', dare: { state: 'open' } });
      return run(struck, { do: 'end' }).battle;
    };
    expect(end('last', 'mara')).toMatchObject({ result: 'won', dare: { state: 'won' } });
    expect(end('last', 'rook')).toMatchObject({ result: 'won', dare: { state: 'failed' } });
    expect(end('drown')).toMatchObject({ result: 'won', dare: { state: 'failed', count: 0 } });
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
    const map = ['A..#..', '......', '......', '.....M'];
    const { events } = run(declare(battleOf(map), 'auger', 'bore', { dir: 1 }), { do: 'end' });
    // One step, up to the wall. After that it walks on its own.
    expect(events.find(({ t }) => t === 'move')).toMatchObject({ path: [{ x: 1, y: 0 }] });
    expect(events.find(({ t }) => t === 'attack')).toMatchObject({ cells: [{ x: 2, y: 0 }, { x: 2, y: 1 }] });
  });

  it('shows in red where its second attack lands after the first one has cleared the way', () => {
    const b = battleOf(['......', '......', '..DA..', '......', '.M....']);
    const [edda, auger] = [one(b, 'edda'), one(b, 'auger')];
    const both = { ...b, units: b.units.map((unit) => (unit === auger ? { ...unit, intents: [{ attack: 'spoil' as const, aim: { dx: edda.x - auger.x, dy: edda.y - auger.y } }, { attack: 'bore' as const, aim: { dir: 3 as const } }] } : { ...unit, hp: 1 })) };
    const { events, battle } = run(both, { do: 'end' });
    expect(one(battle, 'edda')).toBeUndefined();
    const { danger } = redCells(both, events);
    // To the edge, with nobody left to stop it.
    expect([12, 18].map((cell) => danger.has(cell))).toEqual([true, true]);
    expect(redCells(both, events, edda.id).danger.size).toBe(0);
  });

  it('is hurt by a barrel in its way', () => {
    const after = crash(['A...o', '.....', '.....', '.....', 'M....'], 1);
    expect(one(after, 'auger').hp).toBeLessThan(one(after, 'auger').maxHp);
    expect(after.props).toEqual([]);
  });

  it('jams on a barrel: 8 damage, and a turn in which it does nothing', () => {
    const after = crash(['A...o', '.....', '.....', '.....', 'M....'], 1);
    const drill = one(after, 'auger');
    // Two of them, and the fire under it.
    expect(drill.maxHp - drill.hp).toBeGreaterThanOrEqual(8);
    expect(drill).toMatchObject({ stuck: 2, intents: [] });
    const next = one(run(after, { do: 'end' }).battle, 'auger');
    expect(next.intents.length).toBeGreaterThan(0);
  });

  it('does not see barrels, only people behind them', () => {
    const b = battleOf(['A....', '.....', '..o..', '.....', '.M...', '.....', '.....']);
    const still = { ...b, units: b.units.map((unit) => (unit.kind === 'auger' ? { ...unit, move: 0, attacks: ['bore' as const] } : unit)), props: b.props.map((prop) => ({ ...prop, x: 1 })) };
    const { battle } = run(still, { do: 'end' });
    expect(one(battle, 'auger').intents).toMatchObject([{ attack: 'bore', aim: { dir: 2 } }]);
    // The preview shows what comes of it.
    const { battle: after, events } = run(battle, { do: 'end' });
    expect(events.some(({ t }) => t === 'stuck')).toBe(true);
    expect(one(after, 'mara').hp).toBe(one(battle, 'mara').hp);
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

describe('Tam', () => {
  it('has to come through it: when he falls, it is over', () => {
    const b = declare(battleOf(['B.E', 's..', 'M.E']), 'shuck', 'pinch', { dir: 0 });
    const weak = { ...b, units: b.units.map((unit) => (unit.kind === 'tam' ? { ...unit, hp: 1 } : unit)) };
    const { battle } = run(weak, { do: 'end' });
    expect(battle.fallen).toEqual(['tam']);
    expect(battle.result).toBe('lost');
  });

  it('has rafts between him and the others that carry him, and nobody who comes after him, and there is a way round without them', () => {
    for (const level of ['calm', 'steady', 'grim'] as const) {
      const mission = missionById('boy')!;
      const b = createBattle(mission, mission.crew.map(recruit), 1, level);
      const tam = one(b, 'tam');
      const brood = b.units.find(({ kind }) => kind === 'brood')!;
      const rafts = b.terrain.flatMap((kind, i) => (kind === 'raft' ? [cellOf(b, i)] : []));
      expect(rafts).toHaveLength(3);
      const alone = { ...b, units: [] };
      const ways = (unit: Unit): boolean[] => rafts.map((cell) => reachable(alone, { ...unit, move: 40 }).some((to) => same(to, cell)));
      expect(ways(tam)).toEqual([true, true, true]);
      expect(ways(brood)).toEqual([false, false, false]);
      // In his first turn he can shout it onto one of them. The others are still there, and without any he gets home by the sides.
      const near = run(b, { do: 'move', id: tam.id, to: { x: 2, y: 1 } }).battle;
      const loud = run(near, { do: 'attack', id: tam.id, attack: 'shout', at: { x: 2, y: 0 } }).battle;
      expect(loud.units.some(({ kind }) => kind === 'brood')).toBe(false);
      expect(loud.terrain.filter((kind) => kind === 'raft')).toHaveLength(2);
      const bare = { ...alone, terrain: b.terrain.map((kind) => (kind === 'raft' ? 'water' as const : kind)) };
      expect(reachable(bare, { ...tam, move: 40 }).some((to) => terrain(bare, to) === 'exit')).toBe(true);
    }
  });

  it('goes home afterwards and does not join the crew', () => {
    const mission = missionById('boy')!;
    const campaign = typical(mission, 'steady');
    delete campaign.crew.tam;
    const battle = { ...createBattle(mission, crewFor(campaign, mission), 1), result: 'won' as const };
    expect(one(battle, 'tam').hp).toBe(CREW.tam.hp);
    expect(finish(campaign, mission, battle).campaign.crew.tam).toBeUndefined();
    expect(CREW_KINDS).not.toContain('tam');
  });
});

it('on Grim more of them come, and later, but only there', () => {
  const ebb = ALL_MISSIONS.filter(({ grimmer }) => grimmer);
  expect(ebb.length).toBeGreaterThan(3);
  for (const mission of ebb) {
    const [calm, grim] = (['calm', 'grim'] as const).map((level) => Object.values(createBattle(mission, mission.crew.map(recruit), 1, level).waves).flat().length);
    expect(grim! - calm!, mission.name).toBe(Object.values(mission.grimmer!).flat().length);
    expect(calm).toBe(Object.values(mission.waves!).flat().length);
  }
});

it('on the landing stage the sea comes back in the third turn, one row after the other', () => {
  // People who can stand it, or the battle would be over before that.
  let battle = createBattle(missionById('legs')!, veterans().map((one) => ({ ...one, hp: 99, maxHp: 99 })), 1);
  const wet = () => battle.terrain.filter((kind) => kind === 'water').length;
  const seen = Array.from({ length: 5 }, () => {
    battle = run(battle, { do: 'end' }).battle;
    return wet();
  });
  expect(seen.slice(0, 2)).toEqual([0, 0]);
  expect(seen[2]).toBeGreaterThan(0);
  expect(seen[4]).toBeGreaterThan(seen[3]!);
});
