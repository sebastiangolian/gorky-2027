import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { fallsIn } from '../src/game/falls';
import type { Battle, Event, Unit } from '../src/game/state';
import { DIRS, step } from '../src/core/grid';
import { table } from './table';
import { about, blasts, carried, chestNews, fates, forgotten, growthNews, idle, inVain, LESSONS, lessonText, parting, reasons, redCells, sumUp, toll } from '../src/lessons';
import { cellOf, reachable, targets, terrain } from '../src/game/board';
import { helped, HELPS } from '../src/game/helps';
import { CREW, FOES } from '../src/game/kinds';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import { PL } from '../src/lang/pl';
import { declare, find, scene } from './helpers';

describe('explanations', () => {
  const fits = (id: string, map: string[]): boolean => LESSONS.find((lesson) => lesson.id === id)!.when(scene(map), { threatened: false, canRewind: false });

  it('says who goes overboard and who stays only from the second tilt on, and that everybody has to arrive', () => {
    const on = (id: string, map: string[], turn: number): boolean => LESSONS.find((lesson) => lesson.id === id)!.when({ ...scene(map, { heel: { every: 2, to: 1 } }), turn }, { threatened: false, canRewind: false });
    expect([2, 3, 4].map((turn) => on('brace', ['M...'], turn))).toEqual([false, false, true]);
    // The second time the deck tilts to the other side.
    expect(on('overboard', ['~M..'], 4)).toBe(true);
    expect(on('overboard', ['..M~'], 4)).toBe(false);
    // A blow before the tilt, or the sea that rises after it, is not the deck.
    const heel = { every: 2, to: 1 } as const;
    const thrown = { ...declare(scene(['~Ms'], { heel }), 'shuck', 'pinch', { dir: 3 }), turn: 4 };
    Object.assign(find(thrown, 'mara'), { grip: true });
    find(thrown, 'shuck').mods = { pinch: { push: 1 } };
    const rising = { ...scene(['....', '....', '....', '.M..'], { heel, flood: 1 }), turn: 4 };
    for (const b of [thrown, rising]) {
      expect(run(b, { do: 'end' }).events.some((event) => event.t === 'splash' && event.id === find(b, 'mara').id)).toBe(true);
      expect(LESSONS.find(({ id }) => id === 'overboard')!.when(b, { threatened: false, canRewind: false })).toBe(false);
    }
    const gate = (map: string[]): boolean => LESSONS.find((lesson) => lesson.id === 'together')!.when(scene(map, { goal: { kind: 'exit' } }), { threatened: false, canRewind: false });
    expect(gate(['E.MR'])).toBe(false);
    const there = scene(['E.MR'], { goal: { kind: 'exit' } });
    there.units.find(({ kind }) => kind === 'mara')!.x = 0;
    expect(LESSONS.find((lesson) => lesson.id === 'together')!.when(there, { threatened: false, canRewind: false })).toBe(true);
  });

  it('call the boxes under a net by the name one reads when they are tapped', () => {
    const ship = scene(['M%'], { heel: { every: 2, to: 1 } });
    expect(about(ship, { x: 1, y: 0 })!.title).toBe('Cargo.');
    expect(about(scene(['M%']), { x: 1, y: 0 })!.title).toBe('Rubble.');
    const { text } = LESSONS.find(({ id }) => id === 'brace')!;
    expect(PL[text]).toContain('ładunek');
    // That is what a chest is called, and nobody can hold on to one.
    expect(PL[text]).not.toContain('skrzyni');
  });

  it('of water and spikes wait for a creature that can be pushed in', () => {
    expect(fits('sea', ['M..s~'])).toBe(true);
    expect(fits('spikes', ['M..s^'])).toBe(true);
    // Too heavy, or flying.
    for (const letter of ['h', 'k', 'C']) {
      expect(fits('sea', [`M..${letter}~`])).toBe(false);
      expect(fits('spikes', [`M..${letter}^`])).toBe(false);
    }
  });
});

describe('a raft that has always been there', () => {
  const told = (b: Battle): boolean => LESSONS.find(({ id }) => id === 'raft')!.when(b, { threatened: false, canRewind: false });

  it('says for itself what it is, before anybody uses it and when it is tapped', () => {
    const boy = missionById('boy')!;
    const b = createBattle(boy, boy.crew.map(recruit), 1);
    const raft = cellOf(b, b.terrain.indexOf('raft'));
    expect(told(b)).toBe(true);
    expect(about(b, raft)).toEqual({ title: 'Raft.', text: 'It carries people. No creature walks onto it, and one that is pushed or dragged onto it goes down with it, unless it flies.' });
    // Without one there is nothing to say, and where somebody has brought it they have said so.
    expect(told(scene(['M...s']))).toBe(false);
    const causeway = missionById('causeway')!;
    expect(told(createBattle(helped(causeway, HELPS.filter(({ kind }) => kind === 'raft')), causeway.crew.map(recruit), 1))).toBe(false);
  });

  it('does what is said of it', () => {
    const to = { x: 2, y: 0 };
    const b = scene(['Ms=..', '.....']);
    expect(reachable(b, { ...find(b, 'shuck'), move: 9 }).some((cell) => cell.x === to.x && cell.y === to.y)).toBe(false);
    expect(reachable({ ...b, units: [find(b, 'mara')] }, { ...find(b, 'mara'), move: 9 }).some((cell) => cell.x === to.x && cell.y === to.y)).toBe(true);
    const { battle } = run(b, { do: 'attack', id: find(b, 'mara').id, attack: 'hook', at: { x: 1, y: 0 } });
    expect([battle.units.some(({ kind }) => kind === 'shuck'), terrain(battle, to)]).toEqual([false, 'water']);
  });
});

describe('explanations of what only some can do', () => {
  const told = (id: string, b: Battle): boolean => LESSONS.find((lesson) => lesson.id === id)!.when(b, { threatened: false, canRewind: false });

  it('wait for somebody who still can: the welder has to have a charge', () => {
    const b = scene(['R....', '.....', '....s']);
    b.terrain[14] = 'brine';
    expect(told('brine', b)).toBe(true);
    find(b, 'rook').charges.arc = 0;
    expect(told('brine', b)).toBe(false);
    find(b, 'rook').charges.arc = 1;
    find(b, 'rook').acted = true;
    expect(told('brine', b)).toBe(false);
  });

  it.each([['sea', '~'], ['spikes', '^']])('and nobody hears of a push onto %s who cannot push', (id, ground) => {
    expect(told(id, scene([`M..s${ground}`]))).toBe(true);
    const b = scene([`R..s${ground}`]);
    expect(told(id, b)).toBe(false);
    // Edda drags with her line, as long as there is some of it, and only towards herself.
    const line = scene([`D.${ground}s`]);
    expect(told(id, line)).toBe(true);
    Object.assign(line.units.find(({ kind }) => kind === 'edda')!.charges, { rope: 0 });
    expect(told(id, { ...line })).toBe(false);
    expect(told(id, scene([`D..s${ground}`]))).toBe(false);
  });
});

describe('the hints about water and spikes', () => {
  const lesson = (id: string) => LESSONS.find((one) => one.id === id)!;
  const words = (id: string, b: Battle): string | null => (lesson(id).when(b, { threatened: false, canRewind: false }) ? lessonText(lesson(id), b) : null);

  it('say nothing of a creature that nobody gets to in this turn', () => {
    const board = ['.......', '.....s~', '.......', '.......', '.......', '.......', '.......', 'M......'];
    expect(words('sea', scene(board))).toBeNull();
    expect(words('sea', scene([...board.slice(0, 3), '....M..', ...board.slice(4)]))).toMatch(/ Mara can do it\.$/);
  });

  it('nor of one that would only go the other way', () => {
    // She cannot get around it.
    expect(words('sea', scene(['###', '~sM', '###']))).not.toBeNull();
    expect(words('sea', scene(['####', '#sM~', '####']))).toBeNull();
    const held = scene(['~~~~', 'M.s~', '####']);
    expect(words('sea', held)).not.toBeNull();
    find(held, 'mara').moved = true;
    find(held, 'mara').attacks = ['hook'];
    expect(words('sea', { ...held })).toBeNull();
  });

  it('point past the first creature at the one that can be pushed in, and name only who can do it', () => {
    const b = scene(['~s.....', '.......', '.......', '.......', '.......', 'D.#....', '#######', '....Ms~']);
    const [far, near] = b.units.filter(({ side }) => side === 'foe');
    expect([far!.y, near!.y]).toEqual([0, 7]);
    expect(lesson('sea').who!(b)!.id).toBe(near!.id);
    expect(lesson('sea').by!(b).map(({ kind }) => kind)).toEqual(['mara']);
  });

  it('are true to the rules on every board of the story: whoever is named can do it, and nobody who can is left out', () => {
    /** Every walk and every blow, without thinking. */
    const all = (b: Battle, unit: Unit, foe: Unit, id: string): boolean => [null, ...reachable(b, unit).filter(({ path }) => path.length > 0)].some((to) => {
      const there = to ? run(b, { do: 'move', id: unit.id, to: { x: to.x, y: to.y } }).battle : b;
      const now = there.units.find((one) => one.id === unit.id)!;
      return now.attacks.some((attack) => targets(there, now, attack).some(({ x, y }) => {
        const { events } = run(there, { do: 'attack', id: now.id, attack, at: { x, y } });
        return events.some((event) => (id === 'sea' ? event.t === 'die' && event.drowned : event.t === 'push' && terrain(there, event.to) === 'spikes') && 'id' in event && event.id === foe.id);
      }));
    });
    let [pointed, silent] = [0, 0];
    for (const mission of ALL_MISSIONS) {
      let b = createBattle(mission, mission.crew.map((kind) => ({ ...recruit(kind), attacks: [...CREW[kind].attacks] })), 5);
      for (let turn = 0; turn < 3 && b.result === 'playing'; turn++, b = run(b, { do: 'end' }).battle) for (const id of ['sea', 'spikes']) {
        const ground = id === 'sea' ? 'water' : 'spikes';
        if (!b.terrain.includes(ground)) continue;
        const beside = b.units.filter((unit) => unit.side === 'foe' && unit.size === 1 && (id === 'spikes' || DIRS.some((dir) => terrain(b, step(unit, dir)) === ground)));
        const found = beside.map((foe) => ({ foe: foe.id, by: b.units.filter((unit) => unit.side === 'crew' && all(b, unit, foe, id)).map(({ kind }) => kind) })).find(({ by }) => by.length > 0);
        expect({ foe: lesson(id).who!(b)?.id, by: lesson(id).by!(b).map(({ kind }) => kind) }, `${mission.id}, turn ${b.turn}, ${id}`).toEqual(found ?? { foe: undefined, by: [] });
        if (found) pointed += 1;
        else silent += 1;
      }
    }
    expect(pointed).toBeGreaterThan(5);
    expect(silent).toBeGreaterThan(5);
  }, 120_000);
});

describe('red cells', () => {
  it('cover everything an explosion will reach, also where nobody stands', () => {
    // The Shuck hits the barrel, and the barrel hits everything around it.
    const b = declare(scene(['.....', '.so..', '.....', 'M....']), 'shuck', 'pinch', { dir: 1 });
    const { events } = run(b, { do: 'end' });
    const around = [1, 2, 3, 6, 7, 8, 11, 12, 13];
    expect(blasts(b, events).sort((one, two) => one - two)).toEqual(around);
    expect(around.every((cell) => redCells(b, events).danger.has(cell))).toBe(true);
    expect(redCells(b, events).danger.has(15)).toBe(false);
  });
});

describe('attacks that hit nobody', () => {
  const spent = (map: string[], kind: 'shuck' | 'wheeze', attack: 'pinch' | 'spit', dir: 0 | 1 | 2 | 3): number => {
    const b = declare(scene(map), kind, attack, { dir });
    return idle(b, run(b, { do: 'end' }).events).size;
  };

  it('are known before the turn ends', () => {
    expect(spent(['s...M'], 'shuck', 'pinch', 1)).toBe(1);
    // It falls itself, and that is all.
    const burr = declare(scene(['b.....M']), 'burr', 'burst', { dir: 1 });
    expect(idle(burr, run(burr, { do: 'end' }).events).size).toBe(1);
    // Somebody else in a fire is not its work.
    const fire = declare(scene(['b.....M']), 'burr', 'burst', { dir: 1 });
    fire.fire[6] = 2;
    expect(idle(fire, run(fire, { do: 'end' }).events).size).toBe(1);
    // A charge past everybody.
    const ram = declare(scene(['h......', '......M']), 'hullback', 'ram', { dir: 1 });
    expect(idle(ram, run(ram, { do: 'end' }).events).size).toBe(1);
    const near = declare(scene(['bM.....']), 'burr', 'burst', { dir: 1 });
    expect(idle(near, run(near, { do: 'end' }).events).size).toBe(0);
    expect(spent(['sM...'], 'shuck', 'pinch', 1)).toBe(0);
    expect(spent(['w...M'], 'wheeze', 'spit', 1)).toBe(0);
    expect(spent(['w....', '....M'], 'wheeze', 'spit', 1)).toBe(1);
  });

  it('are not those that hit a lamp, a barrel or one of their own', () => {
    expect(spent(['sL..M'], 'shuck', 'pinch', 1)).toBe(0);
    expect(spent(['so..M'], 'shuck', 'pinch', 1)).toBe(0);
    expect(spent(['wd..M'], 'wheeze', 'spit', 1)).toBe(0);
  });
});

describe('what somebody is about to lose', () => {
  const why = (b: ReturnType<typeof scene>): string => reasons(b, run(b, { do: 'end' }).events, find(b, 'mara').id);

  it('names the attack and the knock that follows', () => {
    const b = declare(scene(['h..M#']), 'hullback', 'ram', { dir: 1 });
    expect(why(b)).toBe('Ram 3, knocked into something 1');
  });

  it('does not take the blow on the second one for the knock of the first', () => {
    // Number Nine runs into both of them, and each has a wall behind.
    const b = declare(scene(['A..J#', '...M#']), 'auger', 'bore', { dir: 1 });
    expect(why(b)).toBe('Bore 3, knocked into something 1');
    expect(reasons(b, run(b, { do: 'end' }).events, find(b, 'juno').id)).toBe('Bore 3, knocked into something 1');
  });

  it('names the water, the spikes, the fire and the ring', () => {
    expect(why(declare(scene(['h..M~']), 'hullback', 'ram', { dir: 1 }))).toBe('Ram 3, water 2');
    expect(why(declare(scene(['h..M^', '.....']), 'hullback', 'ram', { dir: 1 }))).toContain('spikes 2');
    const b = scene(['M....']);
    b.fire[0] = 1;
    b.marks = [{ x: 0, y: 0, foe: 'shuck' }];
    expect(why(b)).toBe('fire 1, ring 1');
  });

  it('goes by where they are thrown, not by where they stood', () => {
    const ram = (map: string[]) => declare(scene(map), 'hullback', 'ram', { dir: 3 });
    const into = ram(['......', '...M.h', '......']);
    into.fire[6 + 1] = 2;
    expect(why(into)).toBe('Ram 3, fire 1');
    const off = ram(['......', '...M.h', '......']);
    off.fire[6 + 3] = 2;
    off.marks = [{ x: 1, y: 1, foe: 'shuck' }];
    expect(why(off)).toBe('Ram 3, ring 1');
  });

  it('does not blame an explosion far away', () => {
    const b = scene(['.......', '.M....b', '.......']);
    b.marks = [{ x: 1, y: 1, foe: 'shuck' }];
    find(b, 'burr').hp = 1;
    b.fire[7 + 6] = 1;
    expect(run(b, { do: 'end' }).events.some(({ t }) => t === 'boom')).toBe(true);
    expect(why(b)).toBe('ring 1');
  });
});

describe('how somebody fell', () => {
  /** Said as on the page after a defeat. */
  const fell = (b: Battle, events: readonly Event[]) => {
    const falls = fallsIn(b, events);
    return fates({ fallen: falls.map(({ kind }) => kind), falls }).map((fate, i) => ({ ...fate, sea: falls[i]!.sea }));
  };

  it('names the attack, the turn, and the sea only when it was the sea', () => {
    const b = declare(scene(['s....', 'M....', '.....', '.....'], { flood: 5 }), 'shuck', 'pinch', { dir: 2 });
    find(b, 'mara').hp = 1;
    expect(fell(b, run(b, { do: 'end' }).events)).toEqual([{ kind: 'mara', turn: 1, how: 'Shuck, 1 damage', sea: false }]);
    // More than one blow: the sum first, and then whose they were.
    const two = declare(declare(scene(['.s...', '.Md..', '.....']), 'shuck', 'pinch', { dir: 2 }), 'drudge', 'slam', { dir: 3 });
    find(two, 'mara').hp = 4;
    expect(fell(two, run(two, { do: 'end' }).events)).toMatchObject([{ kind: 'mara', how: '4 damage (Shuck 2, Drudge 2)' }]);
    const low = scene(['s....', '.....', '.....', 'M....'], { flood: 1 });
    find(low, 'mara').hp = 1;
    expect(fell(low, run(low, { do: 'end' }).events)).toMatchObject([{ kind: 'mara', sea: true }]);
    // Washed onto a chest: opening it does not hide what took them.
    const chest = scene(['s....', '.....', '..$..', '..M..'], { flood: 1 });
    find(chest, 'mara').hp = 1;
    expect(fell(chest, run(chest, { do: 'end' }).events)).toMatchObject([{ kind: 'mara', how: 'sea, 1 damage', sea: true }]);
    // Thrown into the water by a creature, long before the sea rises.
    const thrown = declare(scene(['.......', '~.M..h.', '.......'], { flood: 9 }), 'hullback', 'ram', { dir: 3 });
    find(thrown, 'mara').hp = 4;
    expect(fell(thrown, run(thrown, { do: 'end' }).events)).toMatchObject([{ kind: 'mara', sea: false }]);
  });

  it('is kept in the battle, turn after turn, also through a break, and a turn that is taken back never happened', () => {
    const b = declare(scene(['s....', 'M...J', '....s']), 'shuck', 'pinch', { dir: 2 });
    for (const kind of ['mara', 'juno'] as const) find(b, kind).hp = 1;
    const first = JSON.parse(JSON.stringify(run(b, { do: 'end' }).battle)) as Battle;
    expect(b.falls).toBeUndefined();
    expect(fates(first)).toEqual([{ kind: 'mara', turn: 1, how: 'Shuck, 1 damage' }]);
    for (const foe of first.units.filter(({ side }) => side === 'foe')) foe.intents = [];
    first.marks = [{ x: find(first, 'juno').x, y: find(first, 'juno').y, foe: 'shuck' }];
    const second = run(first, { do: 'end' }).battle;
    expect(fates(second)).toEqual([{ kind: 'mara', turn: 1, how: 'Shuck, 1 damage' }, { kind: 'juno', turn: 2, how: 'ring, 1 damage' }]);
    // A battle from an older version knows only who fell before.
    expect(fates({ fallen: ['rook', 'juno'], falls: second.falls!.slice(1) })).toEqual([{ kind: 'rook', how: '' }, { kind: 'juno', turn: 2, how: 'ring, 1 damage' }]);
  });
});

describe('the end of the turn, before it comes', () => {
  /** A creature that goes by itself, and maybe one that strikes. */
  const stage = (map: string[]): Battle => ({ ...scene(map, { goal: { kind: 'clear' } }), waves: {} });
  const says = (b: Battle): string | null => { const { battle, events } = run(b, { do: 'end' }); return parting(b, events, battle); };

  it('nobody is left that attacks only when nobody attacks in this turn either', () => {
    const calm = stage(['.....', '~t..M']);
    expect(says(calm)).toContain('the mission is won');
    // The sea takes the last one that strikes, but not before it has struck.
    const last = declare({ ...stage(['.....', '~t...', 'sM...']), flood: 1 }, 'shuck', 'pinch', { dir: 1 });
    expect(run(last, { do: 'end' }).events.map(({ t }) => t)).toEqual(expect.arrayContaining(['attack', 'leave']));
    expect(says(last)).toBeNull();
  });

  it('whoever is thrown onto bandages is told what it costs, and what comes back', () => {
    const b = declare(scene(['T....', '.....', '.M...', '.....']), 'toll', 'crush', { dir: 2 });
    b.props.push({ id: 900, kind: 'medicine', x: 1, y: 3, lit: false });
    const cost = (hp: number, damage = 2): { loss: number; heal: number } => {
      const now = { ...b, units: b.units.map((unit) => (unit.kind === 'mara' ? { ...unit, hp } : { ...unit, mods: { crush: { damage } } })) };
      const { battle, events } = run(now, { do: 'end' });
      return toll(find(now, 'mara'), battle.units.find(({ kind }) => kind === 'mara'), events);
    };
    // Without the sum it would look as if she were healed, or as if nothing happened.
    expect([cost(6), cost(6, 3), cost(2)]).toEqual([{ loss: 2, heal: 3 }, { loss: 3, heal: 3 }, { loss: 2, heal: 0 }]);
    expect(sumUp({ loss: 2, heal: 3, dies: false }, 'Crush 2')).toBe('Then gets 3 back.');
    expect(sumUp({ loss: 4, heal: 3, dies: false }, 'Crush 2, Peal 2')).toBe('Would lose 4: Crush 2, Peal 2. Then gets 3 back.');
    expect(sumUp({ loss: 3, heal: 0, dies: true }, 'Pinch 2, sea 1')).toBe('Will fall: Pinch 2, sea 1.');
    expect(sumUp({ loss: 2, heal: 0, dies: false }, 'Pinch 2')).toBe('');
  });
});

it('the sea carries off also whoever was hauled out of the water a moment before', () => {
  const b = declare(scene(['.......', '...h...', '.......', '...M...', '~~~~~~~'], { flood: 1 }), 'hullback', 'ram', { dir: 2 });
  const mara = find(b, 'mara');
  mara.hp = mara.maxHp = 12;
  const { swept, moves } = carried(run(b, { do: 'end' }).events);
  expect(swept.has(mara.id)).toBe(true);
  expect(moves.filter(({ id, t }) => id === mara.id && t === 'push').length).toBeGreaterThan(0);
  // Without the tide she is back where she stood.
  const dry = declare(scene(['.......', '...h...', '.......', '...M...', '~~~~~~~']), 'hullback', 'ram', { dir: 2 });
  find(dry, 'mara').hp = 12;
  expect(carried(run(dry, { do: 'end' }).events)).toEqual({ swept: new Set(), moves: [] });
  // One dry cell before the water: that is where she ends.
  const far = declare(scene(['.......', '...h...', '.......', '...M...', '.......', '~~~~~~~']), 'hullback', 'ram', { dir: 2 });
  find(far, 'mara').hp = 12;
  const { battle, events } = run(far, { do: 'end' });
  expect(find(battle, 'mara')).toMatchObject({ x: 3, y: 4 });
  expect(carried(events).moves).toMatchObject([{ t: 'push', to: { x: 3, y: 4 } }]);
});

it('a lamp whose light is swallowed still burns, and says so', () => {
  const b = scene(['L.m..L', 'M.....']);
  expect(about(b, { x: 0, y: 0 })!.text).toContain('take full damage');
  const near = scene(['Lm...L', 'M.....']);
  expect(about(near, { x: 0, y: 0 })!.text).toContain('Murk swallows its light');
  expect(about(near, { x: 5, y: 0 })!.text).toContain('take full damage');
});

describe('an attack in vain', () => {
  const at = (map: string[], kind: 'mara' | 'juno', attack: 'hook' | 'flare', x: number, y: number): boolean => {
    const b = scene(map);
    return inVain(b, { do: 'attack', id: find(b, kind).id, attack, at: { x, y } });
  };

  it('is one at an empty cell, or at a lamp of our own', () => {
    expect(at(['M..'], 'mara', 'hook', 1, 0)).toBe(true);
    expect(at(['ML.'], 'mara', 'hook', 1, 0)).toBe(true);
    expect(at(['Ms.'], 'mara', 'hook', 1, 0)).toBe(false);
    expect(at(['Mo.'], 'mara', 'hook', 1, 0)).toBe(false);
  });

  it('is never one that brings light', () => {
    expect(at(['J...'], 'juno', 'flare', 3, 0)).toBe(false);
  });
});

it('tells nobody to stand on a ring in the water', () => {
  const b = { ...scene(['M...~']), marks: [{ x: 4, y: 0, foe: 'eel' as const }] };
  expect(about(b, { x: 4, y: 0 })?.text).toContain('Nobody can stand on the water');
  expect(about({ ...b, marks: [{ x: 3, y: 0, foe: 'shuck' }] }, { x: 3, y: 0 })?.text).toContain('Stand on it');
  const ring = LESSONS.find(({ id }) => id === 'ring')!;
  expect(ring.when(b, { threatened: false, canRewind: false })).toBe(false);
});

it('says of a ring in the row the sea takes this turn that nobody comes up there, unless it swims', () => {
  const b = scene(['M....', '.....', '.....', '.....'], { flood: 1 });
  const rises = (foe: 'shuck' | 'eel', y: number): [string, boolean] => {
    const ringed = { ...b, marks: [{ x: 4, y, foe }] };
    return [about(ringed, { x: 4, y })!.text, run(ringed, { do: 'end' }).battle.units.some(({ kind }) => kind === foe)];
  };
  expect(rises('shuck', 3)).toEqual(['The sea takes this row before this can come up: Shuck. Nobody has to keep it down.', false]);
  expect(rises('shuck', 2)).toEqual([expect.stringContaining('this comes up here'), true]);
  expect(rises('eel', 3)).toEqual([expect.stringContaining('this comes up here'), true]);
});

describe('news of the watch', () => {
  const at = (turn: number, goal: 'watch' | 'clear' = 'watch') => growthNews({ ...scene(['M....']), goal: { kind: goal }, turn });

  it('says once for every step that stronger creatures come up, and how much stronger they are', () => {
    const turns = Array.from({ length: 24 }, (_, i) => i + 1).filter((turn) => at(turn) !== null);
    // Nothing comes up in turn 20, so it is said in the one after.
    expect(turns).toEqual([4, 8, 12, 16, 21, 24]);
    expect(at(4)).toContain('+1 health.');
    expect(at(8)).toContain('+2 health, +1 damage.');
    expect(at(4, 'clear')).toBeNull();
  });

  it('says it of the creatures that are there a turn later', () => {
    for (const turn of [3, 4, 8]) {
      const b = { ...scene(['M....', '.....']), goal: { kind: 'watch' as const }, turn, marks: [{ x: 4, y: 1, foe: 'shuck' as const }] };
      const shuck = find(run(b, { do: 'end' }).battle, 'shuck');
      expect(shuck.maxHp - FOES.shuck.hp).toBe(Math.floor(turn / 4));
    }
  });
});

describe('somebody who was forgotten', () => {
  /** Rook has had his turn. */
  const waiting = (map: string[]) => {
    const b = scene(map);
    Object.assign(find(b, 'rook'), { moved: true, acted: true });
    return b;
  };

  it('has done nothing while the others were busy, and could hit something', () => {
    expect(forgotten(waiting(['.s...', '.....', 'M...R']))?.kind).toBe('mara');
    // Everybody has done something, or nobody has.
    const b = waiting(['.s...', '.....', 'M...R']);
    find(b, 'mara').moved = true;
    expect(forgotten(b)).toBeNull();
    expect(forgotten(scene(['.s...', '.....', 'M...R']))).toBeNull();
    // Two who wait are a plan, not a slip.
    expect(forgotten(waiting(['.s...', '.....', 'MJ..R']))).toBeNull();
  });

  it('is not somebody with nothing to do, in good hands or in a good place', () => {
    // Nothing within reach.
    expect(forgotten(waiting(['......s', '.......', '.......', '.......', '.......', '.......', '.......', 'MR.....']))).toBeNull();
    // Held, which counts as having walked.
    const held = waiting(['.s...', '.....', 'M...R']);
    Object.assign(find(held, 'mara'), { held: [find(held, 'shuck').id], moved: true });
    expect(forgotten(held)).toBeNull();
    // On a ring that stays shut only for as long as somebody stands there.
    const ring = waiting(['.s...', '.....', 'M...R']);
    ring.marks = [{ x: 0, y: 2, foe: 'shuck' }];
    expect(forgotten(ring)).toBeNull();
    // At the way out.
    const out = waiting(['.....', '..s..', 'M...R']);
    expect(forgotten(out)?.kind).toBe('mara');
    out.terrain[10] = 'exit';
    expect(forgotten(out)).toBeNull();
  });

  it('is not somebody who would pay for it', () => {
    const map = ['#s###', '#.#..', '#M#.R'];
    expect(forgotten(waiting(map))?.kind).toBe('mara');
    const b = waiting(map);
    // She is safe where she is, and in the red cell as soon as she is near enough.
    find(b, 'shuck').hp = find(b, 'shuck').maxHp = 9;
    declare(b, 'shuck', 'pinch', { dir: 2 });
    find(b, 'mara').attacks = ['anchor'];
    find(b, 'mara').mods = { anchor: { push: 0 } };
    expect(forgotten(b)).toBeNull();
  });

  it('is also somebody who could open a chest', () => {
    expect(forgotten(waiting(['.$...', '.....', 'M...R']))?.kind).toBe('mara');
  });
});

it('a chest says what it gave, and to whom', () => {
  const open = (change: (b: Battle) => void) => {
    const b = scene(['M$..', '...s']);
    change(b);
    const { events } = run(b, { do: 'move', id: find(b, 'mara').id, to: { x: 1, y: 0 } });
    return chestNews(b, events);
  };
  expect(open(() => {})).toBe('Mara opens a chest: +1 salvage.');
  expect(open((b) => { Object.assign(find(b, 'mara').charges, { harpoon: 1, anchor: 0 }); })).toBe('Mara opens a chest: +1 salvage, Harpoon +1, Anchor swing +1.');
  // In the watch there is nothing to buy, but bandages.
  const night = (b: Battle): void => void (b.goal = { kind: 'watch' });
  expect(open((b) => { night(b); find(b, 'mara').hp = 3; })).toBe('Mara opens a chest: +2 health.');
  expect(open(night)).toBe('Mara opens a chest, but is missing nothing.');
});

it('a chest promises no salvage in a mission that has been won before', () => {
  const b = scene(['M$..', '...s']);
  const { events } = run(b, { do: 'move', id: find(b, 'mara').id, to: { x: 1, y: 0 } });
  // Nobody knows whether it was ever opened: only where it certainly was, that is said.
  expect(chestNews(b, events, false)).toBe('Mara opens a chest, but is missing nothing.');
  expect(chestNews(b, events, false, true)).toBe('Mara opens a chest. The salvage was taken long ago, and there is nothing to fill up.');
  expect(about(b, { x: 1, y: 0 }, false)!.text).not.toContain('salvage');
  expect(about(b, { x: 1, y: 0 })!.text).toContain('1 salvage');
  const crate = LESSONS.find(({ id }) => id === 'crate')!;
  const scenery = { threatened: false, canRewind: false };
  expect(crate.when(b, scenery)).toBe(true);
  expect(crate.when(b, { ...scenery, unpaid: true })).toBe(false);
  // The panel asks for it the same way.
  const play = table(b, 'mara');
  Object.assign(play.options, { unpaid: true });
  play.point({ x: 1, y: 0 }, null);
  expect(play.shown.hint?.text ?? '').not.toContain('salvage');
});
