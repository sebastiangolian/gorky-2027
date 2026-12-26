import { describe, expect, it } from 'vitest';
import { createFoe, run } from '../src/game/battle';
import { at, distances, goalLamps, lightOf, reachable, targets, unitById, wardOf } from '../src/game/board';
import type { Battle, Goal } from '../src/game/state';
import { UPGRADES } from '../src/game/campaign';
import { hunted } from '../src/lessons';
import { attack, declare, find, has, play, scene } from './helpers';

const END = { do: 'end' } as const;

describe('light', () => {
  it('halves damage to creatures in the dark', () => {
    const dark = attack(scene(['s...M']), 'mara', 'harpoon', { x: 0, y: 0 });
    expect(find(dark, 'shuck').hp).toBe(2);
    const lit = attack(scene(['s...M', 'L....']), 'mara', 'harpoon', { x: 0, y: 0 });
    expect(find(lit, 'shuck').hp).toBe(1);
  });

  it('comes from the lantern of every crew member', () => {
    expect(find(attack(scene(['.sM']), 'mara', 'hook', { x: 1, y: 0 }), 'shuck').hp).toBe(1);
  });

  it('does not pass through walls', () => {
    const b = scene(['L#.', '...', '..M']);
    expect(lightOf(b)[at(b, { x: 2, y: 0 })]).toBe(0);
    expect(lightOf(b)[at(b, { x: 1, y: 1 })]).toBe(1);
  });

  it('stays for two turns after a flare', () => {
    let b = attack(scene(['...s...', '.......', '.......', '...J...']), 'juno', 'flare', { x: 3, y: 1 });
    const cell = at(b, { x: 3, y: 0 });
    expect(lightOf(b)[cell]).toBe(1);
    b = play(b, END);
    expect(lightOf(b)[cell]).toBe(1);
    find(b, 'juno').x = 6;
    b = play(b, END);
    expect(b.glows).toHaveLength(0);
  });

  it('goes out when a wick-eater reaches the lamp, and a person can light it again', () => {
    let b = declare(scene(['kL.M']), 'wickeater', 'snuff', { dir: 1 });
    b = play(b, END);
    expect(b.props[0]!.lit).toBe(false);
    find(b, 'mara').x = 2;
    b = play(b, { do: 'kindle', id: find(b, 'mara').id, lamp: b.props[0]!.id });
    expect(b.props[0]!.lit).toBe(true);
  });
});

describe('pushing', () => {
  it('drowns creatures and only hurts the crew', () => {
    expect(has(attack(scene(['~sM']), 'mara', 'hook', { x: 1, y: 0 }), 'shuck')).toBe(false);
    const b = play(declare(scene(['h.M~']), 'hullback', 'ram', { dir: 1 }), END);
    // Rammed for 3, pushed in for 2, and back on the edge.
    expect(find(b, 'mara')).toMatchObject({ x: 2, hp: 2 });
  });

  it('hurts both sides of a collision', () => {
    const b = attack(scene(['wdM']), 'mara', 'hook', { x: 1, y: 0 });
    expect(find(b, 'drudge')).toMatchObject({ x: 1, hp: 2 });
    expect(find(b, 'wheeze').hp).toBe(1);
  });

  it('leaves flying creatures above the water', () => {
    const b = scene(['~kM']);
    find(b, 'wickeater').hp = 3;
    expect(has(attack(b, 'mara', 'hook', { x: 1, y: 0 }), 'wickeater')).toBe(true);
  });

  it('does not move heavy creatures', () => {
    expect(find(attack(scene(['.hM']), 'mara', 'hook', { x: 1, y: 0 }), 'hullback').x).toBe(1);
  });

  it('turns an attack against another creature', () => {
    // The shuck pinches to the right. Pushed one row up, it pinches the wheeze instead of Rook.
    const b = declare(scene(['.w', 'sR', 'M.']), 'shuck', 'pinch', { dir: 1 });
    const after = play(attack(b, 'mara', 'hook', { x: 0, y: 1 }), END);
    expect(find(after, 'rook').hp).toBe(8);
    expect(has(after, 'wheeze')).toBe(false);
  });

  it('drags a harpooned creature next to Mara, or into the sea on the way', () => {
    expect(find(attack(scene(['d...M']), 'mara', 'harpoon', { x: 0, y: 0 }), 'drudge').x).toBe(3);
    expect(has(attack(scene(['d.~.M']), 'mara', 'harpoon', { x: 0, y: 0 }), 'drudge')).toBe(false);
  });
});

describe('the ground', () => {
  it('blows up barrels in a chain', () => {
    const b = attack(scene(['so.o.s', '......', '.R....'].map((row) => row)), 'rook', 'rivet', { x: 1, y: 0 });
    expect(b.props).toHaveLength(1);
    const chain = attack(scene(['soo.s', '.R...']), 'rook', 'rivet', { x: 1, y: 0 });
    expect(chain.props).toHaveLength(0);
  });

  it('carries the arc through brine to everyone in the pool, friends included', () => {
    const b = attack(scene(['.....', '.d,,s', '.R.,M'].map((row) => row.replace('d', ','))), 'rook', 'arc', { x: 1, y: 1 });
    expect(find(b, 'shuck').hp).toBeLessThanOrEqual(3);
    const pool = scene(['Rs.d']);
    pool.terrain = ['floor', 'brine', 'brine', 'brine'];
    const after = attack(pool, 'rook', 'arc', { x: 1, y: 0 });
    expect(has(after, 'shuck')).toBe(false);
    // The drudge stands in the dark.
    expect(find(after, 'drudge').hp).toBe(3);
  });

  it('burns whoever stays in a fire', () => {
    const b = attack(scene(['..d..', '.....', '..H..']), 'hessel', 'oil', { x: 2, y: 0 });
    expect(find(b, 'drudge').hp).toBeLessThan(5);
    const hp = find(b, 'drudge').hp;
    expect(play(b, END).events.some((event) => event.t === 'hurt' && event.hp === hp - 1)).toBe(true);
  });

  it('gives salvage and spent charges to whoever opens a crate', () => {
    const b = scene(['M$.']);
    find(b, 'mara').charges.harpoon = 0;
    const after = play(b, { do: 'move', id: find(b, 'mara').id, to: { x: 1, y: 0 } });
    expect(after.salvage).toBe(1);
    expect(find(after, 'mara').charges.harpoon).toBe(1);
  });

  it('floods from below and takes creatures with it', () => {
    const b = scene(['..E', '...', 'M.d'], { flood: 1 });
    const after = play(b, END);
    expect(has(after, 'drudge')).toBe(false);
    expect(find(after, 'mara')).toMatchObject({ y: 1, hp: 5 });
  });
});

describe('creatures', () => {
  it('coming up are kept down by whoever stands on the crack', () => {
    const b = scene(['M..']);
    b.marks = [{ x: 0, y: 0, foe: 'shuck' }, { x: 2, y: 0, foe: 'wheeze' }];
    const after = play(b, END);
    expect(has(after, 'shuck')).toBe(false);
    expect(has(after, 'wheeze')).toBe(true);
    expect(find(after, 'mara').hp).toBe(6);
  });

  it('peal around themselves, but not next to themselves', () => {
    const b = play(declare(scene(['TT..M', 'TTR..'].map((row, y) => (y === 0 ? 'T...M' : row.replace('TT', '..')))), 'toll', 'peal', { dir: 0 }), END);
    expect(find(b, 'rook').hp).toBe(8);
    expect(find(b, 'mara').hp).toBeGreaterThanOrEqual(5);
  });

  it('of the choir heal in the dark and not in the light', () => {
    const b = scene(['C....', '.....', '....M']);
    find(b, 'choir').hp = 3;
    expect(find(play(b, END), 'choir').hp).toBe(5);
    b.props.push({ id: 99, kind: 'lamp', x: 1, y: 0, lit: true });
    expect(find(play(b, END), 'choir').hp).toBe(3);
  });

  it('of the choir do not heal in a turn that began for them in the light, also when it goes out before they would', () => {
    const b = scene(['C....', '.....', '....M']);
    find(b, 'choir').hp = 3;
    // The last turn of a flare: it is bright while the player looks, and out a moment later.
    b.glows.push({ x: 0, y: 0, turns: 1 });
    const after = play(b, END);
    expect(find(after, 'choir').hp).toBe(3);
    expect(after.glows).toEqual([]);
    expect(find(play(after, END), 'choir').hp).toBe(5);
  });
});

describe('a creature', () => {
  it('that goes off with a bang says that it was no barrel', () => {
    const b = scene(['M.b..']);
    find(b, 'burr').hp = 1;
    expect(attack(b, 'mara', 'harpoon', { x: 2, y: 0 }).events.filter(({ t }) => t === 'boom')).toEqual([{ t: 'boom', at: { x: 2, y: 0 }, thorns: true }]);
  });

  it('that blows itself up hurts people once', () => {
    const b = play(declare(scene(['bR']), 'burr', 'burst', { dir: 1 }), END);
    expect(find(b, 'rook').hp).toBe(6);
  });

  it('of the choir never has more health than at the start', () => {
    const b = scene(['C....', '.....', '....M']);
    find(b, 'choir').hp = 8;
    expect(find(play(b, END), 'choir').hp).toBe(9);
  });

  it('as big as The Toll looks for a way that is wide enough', () => {
    const b = scene(['..#....', '..#....', '..#..M.', '.......', '.......']);
    b.units.push({ ...find(b, 'mara'), id: 50, side: 'foe', kind: 'toll', size: 2, x: 0, y: 0 });
    const far = distances(b, find(b, 'toll'), [{ x: 5, y: 2 }]);
    expect(far[at(b, { x: 0, y: 0 })]).toBeLessThan(Infinity);
    b.terrain[at(b, { x: 2, y: 3 })] = 'wall';
    expect(distances(b, find(b, 'toll'), [{ x: 5, y: 2 }])[at(b, { x: 0, y: 0 })]).toBe(Infinity);
  });

  it('as big as The Toll finds people who stand in the last row', () => {
    const b = scene(['.......', '.......', '.......', '.......', '...M...']);
    b.units.push({ ...find(b, 'mara'), id: 50, side: 'foe', kind: 'toll', size: 2, x: 0, y: 0 });
    expect(distances(b, find(b, 'toll'), [{ x: 3, y: 4 }])[at(b, { x: 0, y: 0 })]).toBeLessThan(Infinity);
  });
});

describe('the sea', () => {
  it('takes whoever has no dry place left', () => {
    const b = scene(['E#', 'MR'], { flood: 1 });
    const after = play(b, END);
    expect(after.units.filter(({ side }) => side === 'crew')).toHaveLength(1);
    expect(after.fallen).toHaveLength(1);
  });

  it('may carry somebody onto a crate, which is then open', () => {
    expect(play(scene(['$#', 'M#'], { flood: 1 }), END).salvage).toBe(1);
  });
});

describe('a turn', () => {
  it('gives everyone one move and one action', () => {
    let b = scene(['....', 'M...', '...s']);
    const { id } = find(b, 'mara');
    b = play(b, { do: 'move', id, to: { x: 2, y: 1 } });
    expect(run(b, { do: 'move', id, to: { x: 1, y: 1 } }).events).toHaveLength(0);
    b = attack(b, 'mara', 'harpoon', { x: 3, y: 1 });
    expect(run(b, { do: 'attack', id, attack: 'hook', at: { x: 2, y: 0 } }).events).toHaveLength(0);
  });

  it('leaves one step after a blow on the hardest setting, and all of them on the others', () => {
    const far = (grim: boolean, acted: boolean): number => {
      const b = { ...scene(['M......']), grim };
      const mara = find(b, 'mara');
      mara.acted = acted;
      return Math.max(...reachable(b, mara).map(({ path }) => path.length));
    };
    expect(far(true, true)).toBe(1);
    expect(far(true, false)).toBe(far(false, true));
    expect(far(false, true)).toBeGreaterThan(1);
  });

  it('never changes the battle it was given', () => {
    const b = scene(['d...M']);
    const copy = structuredClone(b);
    run(b, { do: 'attack', id: find(b, 'mara').id, attack: 'harpoon', at: { x: 0, y: 0 } });
    run(b, END);
    expect(b).toEqual(copy);
  });

  it('lets people walk past friends but not past creatures', () => {
    const b = scene(['MR.', '###']);
    expect(reachable(b, find(b, 'mara')).some(({ x }) => x === 2)).toBe(true);
    const blocked = scene(['Ms.', '###']);
    expect(reachable(blocked, find(blocked, 'mara')).some(({ x }) => x === 2)).toBe(false);
  });

  it('offers healing only for people who are hurt', () => {
    const b = scene(['MJ']);
    expect(targets(b, find(b, 'juno'), 'patch')).toHaveLength(0);
    find(b, 'mara').hp = 2;
    expect(find(attack(b, 'juno', 'patch', { x: 0, y: 0 }), 'mara').hp).toBe(5);
  });
});

describe('the end', () => {
  it('comes when the goal is met or nobody is left', () => {
    expect(attack(scene(['~sM'], { goal: { kind: 'clear' } }), 'mara', 'hook', { x: 1, y: 0 }).result).toBe('won');
    const exit = scene(['M.E'], { goal: { kind: 'exit' } });
    expect(play(exit, { do: 'move', id: find(exit, 'mara').id, to: { x: 2, y: 0 } }).result).toBe('won');
    const b = declare(scene(['sM']), 'shuck', 'pinch', { dir: 1 });
    find(b, 'mara').hp = 1;
    expect(play(b, END).result).toBe('lost');
  });

  it('waits for the waves that are still to come', () => {
    const b = scene(['~sM'], { goal: { kind: 'clear' }, waves: { 3: ['shuck'] } });
    expect(attack(b, 'mara', 'hook', { x: 1, y: 0 }).result).toBe('playing');
  });
});

describe('chests that are still shut after the last blow', () => {
  const after = (map: string[], goal: Goal) => {
    const b = scene(map, { goal });
    find(b, 'shuck').hp = 1;
    return run(b, { do: 'attack', id: find(b, 'mara').id, attack: 'hook', at: { x: find(b, 'shuck').x, y: find(b, 'shuck').y } });
  };

  it('are opened by the crew, if somebody can walk there', () => {
    const { battle, events } = after(['Ms.$', '..#.', '..#$'], { kind: 'clear' });
    expect(battle).toMatchObject({ result: 'won', crates: 2, salvage: 2 });
    expect(events.at(-1)).toEqual({ t: 'end', result: 'won' });
    expect(after(['Ms#$', '..#.'], { kind: 'clear' }).battle).toMatchObject({ result: 'won', crates: 0 });
  });

  it('stay shut where the way out or the time is what counts', () => {
    const b = scene(['ME.$'], { goal: { kind: 'exit' } });
    expect(run(b, { do: 'move', id: find(b, 'mara').id, to: { x: 1, y: 0 } }).battle).toMatchObject({ result: 'won', crates: 0 });
  });
});

describe('when nobody is left to stop the crew', () => {
  const last = (map: string[], goal: Goal, rest: Partial<Battle> = {}) => {
    const b = { ...scene(map, { goal }), ...rest };
    find(b, 'shuck').hp = 1;
    return run(b, { do: 'attack', id: find(b, 'mara').id, attack: 'hook', at: { x: find(b, 'shuck').x, y: find(b, 'shuck').y } });
  };

  it('they walk out, light the lamps and open the chests without a turn for every step', () => {
    const out = last(['Ms....E', '.......'], { kind: 'exit' });
    expect(out.battle.result).toBe('won');
    expect(out.events.at(-1)).toEqual({ t: 'end', result: 'won', quiet: true });
    const lit = last(['Ms....l', '.......'], { kind: 'lamps' }).battle;
    expect(lit).toMatchObject({ result: 'won', props: [{ kind: 'lamp', lit: true }] });
    expect(last(['Ms....$', '.......'], { kind: 'gather' }).battle).toMatchObject({ result: 'won', crates: 1 });
  });

  it('but not when something is still to come, the sea is rising, or there is no way', () => {
    expect(last(['Ms....E', '.......'], { kind: 'exit' }, { waves: { 3: ['shuck'] } }).battle.result).toBe('playing');
    expect(last(['Ms....E', '.......'], { kind: 'exit' }, { marks: [{ x: 4, y: 1, foe: 'shuck' }] }).battle.result).toBe('playing');
    // The way to the gate goes round, and the sea takes the bottom of it first.
    expect(last(['E...', '###.', 'Ms#.', '..#.', '....'], { kind: 'exit' }, { flood: 1 }).battle.result).toBe('playing');
    expect(last(['Ms.#..E', '...#...'], { kind: 'exit' }).battle.result).toBe('playing');
    // Time is what counts here.
    expect(last(['Ms.....', '.......'], { kind: 'survive', turns: 5 }).battle.result).toBe('playing');
  });

  it('also when the sea is rising, if they are faster', () => {
    expect(last(['...E...', '.......', 'Ms.....', '.......', '.......'], { kind: 'exit' }, { flood: 3 }).battle.result).toBe('won');
    // Two turns to the gate at the top, always one row before the sea.
    expect(last(['...E...', '.......', '.......', '.......', 'Ms.....'], { kind: 'exit' }, { flood: 1 }).battle.result).toBe('won');
    // The only way leads down first. It takes three turns.
    const round = (flood: number) => last(['E...', '###.', 'Ms#.', '..#.', '....'], { kind: 'exit' }, { flood }).battle.result;
    expect(round(1)).toBe('playing');
    expect(round(2)).toBe('won');
    expect(round(9)).toBe('won');
  });

  it('also when somebody was thrown onto spikes, which can be left', () => {
    const thrown = (goal: Goal) => {
      const b = scene(['Ms....$', '......E'], { goal });
      b.terrain[0] = 'spikes';
      find(b, 'shuck').hp = 1;
      return run(b, { do: 'attack', id: find(b, 'mara').id, attack: 'hook', at: { x: 1, y: 0 } }).battle;
    };
    expect(thrown({ kind: 'exit' }).result).toBe('won');
    expect(thrown({ kind: 'clear' })).toMatchObject({ result: 'won', crates: 1 });
  });

  it('chests are opened in the morning too, if nobody is left', () => {
    const morning = (map: string[]) => run({ ...scene(map, { goal: { kind: 'survive', turns: 1 } }) }, { do: 'end' }).battle;
    expect(morning(['M....$', '......'])).toMatchObject({ result: 'won', crates: 1 });
    expect(morning(['M....$', '.....s'])).toMatchObject({ result: 'won', crates: 0 });
  });
});

describe('a work lamp', () => {
  const spots = (map: string[]) => {
    const b = scene(map);
    return targets(b, find(b, 'rook'), 'worklamp').map(({ x, y }) => `${x},${y}`).sort();
  };

  it('goes up on any free side', () => {
    expect(spots(['.....', '..R..', '.....'])).toEqual(['1,1', '2,0', '2,2', '3,1']);
  });

  it('does not close the only way to a crate, to the way out or to another lamp', () => {
    expect(spots(['~$~', '~.~', '.R.', '...'])).toEqual(['0,2', '1,3', '2,2']);
    expect(spots(['~E~', '~.~', '.R.', '...'])).toEqual(['0,2', '1,3', '2,2']);
    expect(spots(['^l^', '~.~', '.R.', '...'])).toEqual(['0,2', '1,3', '2,2']);
  });
});

describe('something to guard', () => {
  const guarded = (map: string[]) => scene(map, { ward: 'bell' });
  const left = (b: Battle): number => wardOf(b)!.hp;

  it('loses health to creatures and explosions, not to the crew', () => {
    const b = guarded(['.sW.M', '.....']);
    const whole = left(b);
    declare(b, 'shuck', 'pinch', { dir: 1 });
    expect(left(play(b, END))).toBe(whole - 2);
    expect(left(attack(guarded(['..W.R']), 'rook', 'rivet', { x: 2, y: 0 }))).toBe(whole);
    expect(left(attack(guarded(['Wo..R']), 'rook', 'rivet', { x: 1, y: 0 }))).toBe(whole - 2);
  });

  it('is a good anvil: whoever is pushed into it is hurt, and it is not', () => {
    const b = attack(guarded(['WdM']), 'mara', 'hook', { x: 1, y: 0 });
    expect(find(b, 'drudge').hp).toBeLessThan(find(guarded(['WdM']), 'drudge').hp - 2);
    expect(left(b)).toBe(left(guarded(['WdM'])));
  });

  it('decides the mission when it breaks', () => {
    const b = guarded(['.sW.M', '.....']);
    wardOf(b)!.hp = 1;
    declare(b, 'shuck', 'pinch', { dir: 1 });
    const after = play(b, END);
    expect(left(after)).toBe(0);
    expect(after.result).toBe('lost');
  });

  it('draws creatures that would otherwise go for people', () => {
    const aimed = Array.from({ length: 6 }, (_, i) => {
      const b = guarded(['.......', 'W.....M', '.......']);
      b.units.push(createFoe({ ...b, nextId: 30 + i }, 'shuck', { x: 3, y: 1 }));
      const foe = unitById(play(b, END), 30 + i)!;
      return foe.x;
    });
    expect(aimed.filter((x) => x < 3)).toHaveLength(4);
    expect(aimed.filter((x) => x > 3)).toHaveLength(2);
  });

  it('draws them on, also with somebody to attack on the way', () => {
    // Mara can be reached from three sides. The one nearer to the bell counts, although it is a longer walk.
    const ends = Array.from({ length: 8 }, (_, seed) => {
      const b = { ...guarded(['W.......', '.....M.s', '........']), random: seed * 7919 };
      b.units = b.units.map((unit) => (unit.kind === 'shuck' ? { ...unit, id: 31 } : unit));
      return unitById(play(b, END), 31)!.x;
    });
    expect(Math.max(...ends)).toBeLessThanOrEqual(5);
  });
});

describe('a Gaff', () => {
  /** What is hit when it goes after Mara. */
  const hit = (map: string[]): Battle => {
    const b = scene(map);
    declare(b, 'gaff', 'quill', { who: find(b, 'mara').id });
    return play(b, END);
  };
  const lost = (b: Battle): number => find(b, 'mara').maxHp - find(b, 'mara').hp;

  it('hits the person it picked in any direction, up to five cells away', () => {
    expect(lost(hit(['g....', '.....', '..M..', '#####']))).toBe(2);
    expect(lost(hit(['g......', '......M', '#######']))).toBe(0);
  });

  it('follows them when they walk', () => {
    const b = scene(['g......', '.......', 'M......', '#######']);
    const { id } = find(b, 'mara');
    declare(b, 'gaff', 'quill', { who: id });
    expect(lost(play(play(b, { do: 'move', id, to: { x: 2, y: 2 } }), END))).toBe(2);
    const cells = reachable(b, find(b, 'mara')).filter(({ path }) => path.length > 0);
    const still = hunted(b, find(b, 'mara'), cells);
    expect(still).toContainEqual(expect.objectContaining({ x: 2, y: 2 }));
    expect(cells.every((cell) => still.includes(cell) === (cell.x + cell.y <= 5))).toBe(true);
  });

  it('is stopped by whatever stands in between, and hurts it if it can be hurt', () => {
    expect(lost(hit(['g.#.M', '.....']))).toBe(0);
    expect(lost(hit(['g.L.M', '.....']))).toBe(0);
    const b = hit(['g.d.M', '.....']);
    expect(lost(b)).toBe(0);
    expect(find(b, 'drudge').hp).toBeLessThan(find(b, 'drudge').maxHp);
  });

  it('gives up when the person is gone', () => {
    const b = scene(['g...M', '.....']);
    declare(b, 'gaff', 'quill', { who: 999 });
    expect(lost(play(b, END))).toBe(0);
  });
});

describe('what is bought in the camp changes where people stand, not only how hard they hit', () => {
  const owns = (b: Battle, kind: 'rook' | 'hessel', id: string): Battle => {
    const [attack, mod] = UPGRADES.find((one) => one.id === id)!.mod!;
    find(b, kind).mods = { [attack]: mod };
    return b;
  };

  it('hot rivets leave a fire, which lights the creature and burns it if it stays', () => {
    const b = owns(scene(['R..h.']), 'rook', 'rook-rivet');
    const before = find(b, 'hullback').hp;
    const hit = attack(b, 'rook', 'rivet', { x: 3, y: 0 });
    // In the dark its crust would have halved the blow.
    expect(before - find(hit, 'hullback').hp).toBe(2);
    expect(hit.fire[3]).toBeGreaterThan(0);
    expect(find(play(hit, END), 'hullback').hp).toBe(before - 3);
  });

  it('the silvered mirror pushes everything in its beam', () => {
    const b = owns(scene(['H.s.~']), 'hessel', 'hessel-mirror');
    find(b, 'shuck').hp = find(b, 'shuck').maxHp = 9;
    expect(find(attack(b, 'hessel', 'mirror', { x: 1, y: 0 }), 'shuck').x).toBe(3);
  });
});

it('The Undertow puts out every lamp at half health, once, and then strikes three times', () => {
  const b = scene(['L.U..', '.....', 'R.M.L', '...J.']);
  const lamps = (now: Battle): boolean[] => now.props.map(({ lit }) => lit === true);
  const boss = find(b, 'undertow');
  boss.hp = boss.maxHp / 2 + 1;
  expect(lamps(b)).toEqual([true, true]);
  const now = attack(b, 'mara', 'hook', { x: 2, y: 1 });
  expect(find(now, 'undertow').hp).toBeLessThanOrEqual(boss.maxHp / 2);
  expect(lamps(now)).toEqual([false, false]);
  expect(find(play(now, END), 'undertow').intents).toHaveLength(3);
  // Lamps that are lit again stay lit.
  now.props.forEach((prop) => (prop.lit = true));
  find(now, 'mara').acted = false;
  const later = attack(now, 'mara', 'hook', { x: 2, y: 1 });
  expect(lamps(later)).toEqual([true, true]);
});

it('The Toll strikes both rings from half health down, also when one of them is empty', () => {
  const b = scene(['.T...', '.....', '..M..', '.....', '.....']);
  const now = (hp: number): string[] => {
    const start = structuredClone(b);
    find(start, 'toll').hp = hp;
    return find(play(start, END), 'toll').intents.map(({ attack: id }) => id).sort();
  };
  expect(now(32)).toHaveLength(1);
  expect(now(16)).toEqual(['crush', 'peal']);
});

it('a lamp that Rook puts up is one more light, not one more to look after', () => {
  const b = scene(['l....', '.R...', '.M..l', 's....'], { goal: { kind: 'lamps' } });
  const rook = find(b, 'rook');
  let after = run(b, { do: 'attack', id: rook.id, attack: 'worklamp', at: { x: 2, y: 1 } }).battle;
  expect(goalLamps(after)).toHaveLength(2);
  expect(after.props.filter(({ kind }) => kind === 'lamp')).toHaveLength(3);
  // It goes out, the two of the mission burn: that is enough.
  after = { ...after, props: after.props.map((prop) => ({ ...prop, lit: !prop.own && prop.x === 4 })) };
  after = { ...after, units: after.units.map((unit) => (unit.kind === 'mara' ? { ...unit, x: 1, y: 0 } : unit)) };
  const won = run(after, { do: 'kindle', id: find(after, 'mara').id, lamp: goalLamps(after)[0]!.id }).battle;
  expect(won.result).toBe('won');
});
