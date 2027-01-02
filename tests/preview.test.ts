import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { allowed, heelIn, puller, run } from '../src/game/battle';
import { pumpBy, unitById, wardOf } from '../src/game/board';
import type { AttackId } from '../src/game/attacks';
import type { Kind } from '../src/game/kinds';
import type { Battle, Command, Event } from '../src/game/state';
import { ALL_MISSIONS, missionById, STORY } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import { Play } from '../src/play';
import type { Pushed } from '../src/render/board';
import { helped, HELPS } from '../src/game/helps';
import { ADVICE } from '../src/game/advice';
import { faded } from '../src/game/met';
import { about, LESSONS, waves } from '../src/lessons';
import { foretell } from '../src/foretell';
import { laneCells } from '../src/barrels';
import { Hud, type HudState } from '../src/ui/hud';
import { playTurn } from './bot';
import { declare, find, scene } from './helpers';
import { table, type Inside } from './table';

/** Long enough for somebody to have read what is asked. */
const read = (play: Inside): void => void (play.posed.at -= 1000);
const arrows = ({ marks }: Inside): string[] => (marks.pushed ?? []).map(({ from, to, slides }: Pushed) => `${from.x},${from.y} ${slides ?? 'pushed'} ${to.x},${to.y}`).sort();
/** The deck tilts to the right at the end of this turn. */
const deck = (map: string[], turn = 2): Battle => ({ ...scene(map, { heel: { every: 2, to: 1 } }), turn });

it('what waits from another mission is framed and named before any creature is introduced, but not before what cannot wait', () => {
  const play = table(scene(['M....', '.....', '....s'], { goal: { kind: 'clear' } }), 'mara') as Inside & { news: unknown };
  play.options.learned.push(...LESSONS.map(({ id }) => id));
  play.news = HELPS.filter(({ id }) => id === 'gallery-lamp').map((help) => ({ ...help, cells: [{ x: 2, y: 1 }] }));
  play.explain();
  play.refresh();
  expect(play.looked).toBeNull();
  expect(play.shown.hint?.text).toContain('The Crystal Gallery: two crystals.');
  expect([...(play.marks.here ?? [])]).toEqual([7]);
  play.news = [];
  play.explain(false);
  expect(play.looked).not.toBeNull();
  play.settle();
  play.options.learned.splice(play.options.learned.indexOf('red'), 1);
  declare(play.battle, 'shuck', 'pinch', { dir: 0 });
  Object.assign(find(play.battle, 'shuck'), { x: 0, y: 1 });
  play.news = HELPS.slice(0, 1);
  play.explain();
  expect(play.lesson).toContain('Red cells are hit');
});

it.each(['causeway', 'cisterns', 'raking'])('with what was brought to %s the board foretells exactly what the turn does, over many battles', (id) => {
  const mission = missionById(id)!;
  const [sunk, pumped] = [new Set<number>(), new Set<number>()];
  // Nobody comes to the pump by chance, so somebody walks there first.
  for (let seed = 0; seed < (id === 'cisterns' ? 20 : 8); seed++) {
    const random = new Random(seed);
    let b = createBattle(helped(mission, HELPS.filter(({ to }) => to === id)), mission.crew.map(recruit), seed + 1, seed % 2 === 0 ? 'grim' : 'steady');
    if (id === 'cisterns') b = run(b, { do: 'move', id: b.units.find(({ kind }) => kind === 'hessel')!.id, to: { x: 4, y: 9 } }).battle;
    while (b.result === 'playing' && b.turn < 14) {
      const crew = b.units.filter(({ side }) => side === 'crew');
      // Whoever stands beside the pump works it now and then. What the board shows while they think about it is the turn after that.
      for (const one of crew) {
        const pump = pumpBy(b, one);
        const command = pump && ({ do: 'pump', id: one.id, pump: pump.id } as const);
        if (!command || !allowed(b, command) || random.chance(0.4)) continue;
        const thinking = table(b, one.kind);
        thinking.point({ x: pump.x, y: pump.y }, null);
        expect(thinking.pending).toEqual(command);
        expect([...(thinking.marks.flood ?? [])]).toEqual([]);
        const told = [...(thinking as unknown as { forecast: Map<number, unknown> }).forecast.keys()].sort();
        b = run(b, command).battle;
        pumped.add(seed);
        expect([...(table(b, one.kind) as unknown as { forecast: Map<number, unknown> }).forecast.keys()].sort()).toEqual(told);
      }
      const play = table(b, crew[0]!.kind) as Inside & { forecast: Map<number, { loss: number; dies: boolean; heal: number }>; ahead: Event[] };
      const { battle: after, events } = run(b, { do: 'end' });
      expect(play.ahead).toEqual(events);
      for (const unit of b.units) {
        const coming = play.forecast.get(unit.id);
        const dies = events.some((event) => event.t === 'die' && event.id === unit.id);
        // One that blows itself up, or whose charge ends on the raft, is seen as well.
        if (!unit.intents.some(({ attack }) => attack === 'burst')) expect(coming?.dies ?? false, `${unit.kind} in turn ${b.turn}`).toBe(dies);
        if (!dies && coming) expect(coming.heal - coming.loss).toBe(after.units.find((one) => one.id === unit.id)!.hp - unit.hp);
      }
      // Waves lie on just those cells that go under, except for the one turn of warning before the sea begins.
      const wet = after.terrain.flatMap((kind, i) => (kind === 'water' && b.terrain[i] !== 'water' ? [i] : []));
      const down = wet.filter((i) => b.terrain[i] === 'raft');
      if (down.length > 0) sunk.add(seed);
      if (mission.flood !== undefined) expect([...(play.marks.flood ?? [])].filter((i) => b.terrain[i] !== 'water')).toEqual(wet);
      else expect(wet).toEqual(down);
      b = playTurn(after, { care: 0.4, random });
    }
  }
  if (id === 'causeway') expect(sunk.size).toBeGreaterThan(0);
  if (id === 'cisterns') expect(pumped.size).toBeGreaterThan(0);
}, 60_000);

describe('a barrel that is put down', () => {
  /** The Wake hangs on the left side, and the deck tilts towards it after every second turn. */
  const says = (row: string, turn: number, change: (b: Battle) => void = () => {}): string => {
    const b = deck(['.......', `K~.${row}`, '~~.....', '....D..'], turn);
    change(b);
    Object.assign(find(b, 'edda'), { x: 4, y: 2 });
    const play = table(b, 'edda');
    play.choose('keg');
    play.point({ x: 4, y: 1 }, null);
    const { text } = play.describe(play.pending!);
    // Whatever it promises for this turn is what comes.
    const after = run(b, play.pending!).battle;
    if (heelIn(after).turns === 0) expect(find(after, 'wake').hp - find(run(after, { do: 'end' }).battle, 'wake').hp).toBe(text.includes('−8') ? 8 : 0);
    return text;
  };

  it('promises to hit the Wake only if nothing is in its way', () => {
    expect(says('....', 2)).toContain('rolls into The Wake: −8');
    expect(says('M...', 2)).toContain('in its way to The Wake');
    expect(says('s...', 2)).toContain('in its way to The Wake');
    expect(says('%...', 2)).toContain('in its way to The Wake');
    // Another barrel goes the same way, and both arrive.
    const b = deck(['.......', 'K~.o...', '~~.....', '....D..']);
    Object.assign(find(b, 'edda'), { x: 4, y: 2 });
    const play = table(b, 'edda');
    play.choose('keg');
    play.point({ x: 4, y: 1 }, null);
    expect(play.describe(play.pending!).text).toContain('rolls into The Wake: −8');
    const after = run(b, play.pending!).battle;
    expect(find(after, 'wake').hp - find(run(after, { do: 'end' }).battle, 'wake').hp).toBe(16);
  });

  it('goes by where people stand when the deck tilts, also when a blow throws them there the turn before', () => {
    // Mara is thrown in front of the barrel.
    const thrown = (b: Battle): void => {
      Object.assign(find(b, 'mara'), { x: 3, y: 2 });
      Object.assign(find(b, 'shuck'), { x: 3, y: 3, intents: [{ attack: 'pinch', aim: { dir: 0 } }], mods: { pinch: { push: 1 } } });
    };
    expect(says('M.s.', 2, thrown)).toContain('in its way to The Wake');
    expect(says('M.s.', 1, thrown)).toContain('in its way to The Wake: Mara');
    expect(says('....', 1)).toContain('next turn it costs The Wake 8, unless you draw a blow');
    expect(says('M...', 1)).toContain('in its way to The Wake');
  });
});

describe('the sign on a barrel that is set off before it can roll', () => {
  const signs = (play: Inside): number => { play.update(0); return play.signs.doomed.size; };

  it('goes while the blow that saves the barrel is being aimed, and the arrow says the same', () => {
    const b = declare(deck(['.......', '.do....', '.M.....', '.......']), 'drudge', 'slam', { dir: 1 });
    find(b, 'drudge').hp = 1;
    const play = table(b, 'mara');
    expect(signs(play)).toBe(1);
    play.choose('hook');
    play.point({ x: 1, y: 1 }, null);
    expect(arrows(play)).toContain('2,1 rolls 6,1');
    expect(signs(play)).toBe(0);
  });

  it('comes while a creature is being pushed towards a barrel, also some turns before the deck tilts', () => {
    for (const turn of [1, 2]) {
      const b = declare(deck(['Ms.....', '..o....', '.......'], turn), 'shuck', 'pinch', { dir: 2 });
      find(b, 'shuck').hp = 9;
      const play = table(b, 'mara');
      expect(signs(play)).toBe(0);
      play.choose('hook');
      play.point({ x: 1, y: 0 }, null);
      expect(signs(play)).toBe(1);
      expect(arrows(play).some((arrow) => arrow.startsWith('2,1'))).toBe(false);
    }
  });
});

describe('arrows on a tilting deck', () => {
  /** A Hullback runs into a Shuck, and then the deck takes the Shuck on. */
  const shoved = (): Battle => {
    const b = declare(deck(['.......', '...h...', '...s...', '.......', '.......', 'M......']), 'hullback', 'ram', { dir: 2 });
    find(b, 'shuck').hp = 9;
    return b;
  };

  it('show the push of a creature that slides on from there', () => {
    expect(arrows(table(shoved(), 'mara'))).toEqual(['0,5 slides 1,5', '3,2 pushed 3,4', '3,4 slides 4,4']);
  });

  it('show it also while something else is being aimed', () => {
    const play = table(shoved(), 'mara');
    play.choose('hook');
    play.point({ x: 1, y: 5 }, null);
    expect(arrows(play)).toEqual(['0,5 slides 1,5', '3,2 pushed 3,4', '3,4 slides 4,4']);
  });

  it('do not begin where a creature only comes out later', () => {
    const b = deck(['.......', '.M.....', '.......']);
    b.units.push({ ...find(scene(['s']), 'shuck'), id: 900, kind: 'brood', x: 2, y: 1, hp: 1, maxHp: 5 });
    const play = table(b, 'mara');
    play.choose('hook');
    play.point({ x: 2, y: 1 }, null);
    expect(run(b, play.pending!).events.some(({ t }) => t === 'emerge')).toBe(true);
    expect(arrows(play).filter((arrow) => !arrow.startsWith('1,1'))).toEqual([]);
  });
});

it('the sign for a fall into the sea stays while the game asks whether to end the turn', () => {
  const play = table(deck(['..M~...', '.......']), 'mara');
  const wet = (): number => { play.update(0); return play.signs.wet.size; };
  expect(wet()).toBe(1);
  expect(play.shown.hint!.text).toContain('Will land in the water and climb out.');
  play.key('Enter');
  expect(play.pending).toEqual({ do: 'end' });
  expect(wet()).toBe(1);
  // While something is being aimed, the signs are about that.
  play.key('Escape');
  // Whoever could still walk to that cell would walk.
  find(play.battle, 'mara').moved = true;
  play.choose('hook');
  play.point({ x: 1, y: 0 }, null);
  expect(wet()).toBe(0);
});

describe('the keyboard', () => {
  const crowd = (riddle = false): Inside => {
    const play = table(scene(['.......', '.sMR...', '.......']), 'mara', riddle);
    play.choose('anchor');
    return play;
  };

  it('does not hurt friends with Space, with or without a cursor, except in a riddle', () => {
    for (const cursor of [null, { x: 1, y: 1 }]) {
      const play = crowd();
      play.cursor = cursor;
      // With the cursor it is a tap on the board, and the first one of those only looks.
      if (cursor) play.key(' ');
      play.key(' ');
      expect(play.log).toEqual(['refused: harm']);
      const riddle = crowd(true);
      riddle.cursor = cursor;
      if (cursor) riddle.key(' ');
      riddle.key(' ');
      expect(riddle.log).toEqual(['attack']);
    }
  });

  it('wastes no use and no action with a second tap at nobody, except in a riddle', () => {
    const miss = (riddle: boolean): Inside => {
      const play = table(scene(['.......', '.R.....', '...s...']), 'rook', riddle);
      find(play.battle, 'rook').moved = true;
      play.choose('arc');
      play.point({ x: 2, y: 1 }, null);
      play.point({ x: 2, y: 1 }, null);
      return play;
    };
    expect(miss(false).log).toEqual(['refused: vain']);
    expect(miss(true).log).toEqual(['attack']);
    // The button does it all the same.
    const play = miss(false);
    play.key('Enter');
    expect(play.log).toEqual(['refused: vain', 'attack']);
  });

  it('confirms with Enter whatever it is, and with Space what hurts nobody', () => {
    const play = crowd();
    play.key('Enter');
    expect(play.log).toEqual(['attack']);
    const alone = table(scene(['.......', '.sM....', '.......']), 'mara');
    alone.choose('anchor');
    alone.key(' ');
    expect(alone.log).toEqual(['attack']);
  });

  it('answers a question with Enter only: Space takes it back, as a tap on the board does', () => {
    for (const cursor of [null, { x: 5, y: 2 }]) {
      const play = table(scene(['.......', '.sM....', '.......']), 'mara');
      play.key('Enter');
      expect(play.pending).toEqual({ do: 'end' });
      play.cursor = cursor;
      play.key(' ');
      expect([play.pending, play.log]).toEqual([null, []]);
      play.asking = true;
      play.key(' ');
      expect(play.asking).toBe(false);
    }
  });
});

describe('one text at a time', () => {
  /** The first turn of a watch at sea, with a creature nobody knows. */
  const night = (): Inside => {
    const play = table({ ...scene(['.......', '.M.....', '....s..'], { heel: { every: 3, to: 1, rises: 6 }, goal: { kind: 'watch' } }), turn: 1 }, 'mara');
    play.options.learned = LESSONS.map(({ id }) => id).filter((id) => id !== 'ship');
    return play;
  };
  const text = (play: Inside): string => { play.refresh(); return `${play.shown.hint!.title} ${play.shown.hint!.text}`; };

  it('says first what cannot wait, and introduces the creature after the first order', () => {
    const play = night();
    play.explain();
    expect(text(play)).toContain('The little ship at the top');
    expect(play.options.met).toEqual([]);
    play.settle();
    play.explain(false);
    expect(text(play)).toContain('New: Shuck');
    expect(play.options.met).toEqual(['shuck']);
  });

  it('introduces one creature in a turn and no more, also when nothing else is urgent', () => {
    const play = night();
    play.options.learned.push('ship');
    play.battle.units.push({ ...find(scene(['w']), 'wheeze'), id: 900, x: 6, y: 0 });
    play.explain();
    expect(text(play)).toContain('New: Shuck');
    play.settle();
    play.explain(false);
    expect(play.looked).toBeNull();
    play.explain();
    expect(text(play)).toContain('New: Wheeze');
  });

  /** The same table, but orders are carried out. What is tapped during the walk is done by `during`. */
  const played = (): Inside => {
    const play = night();
    Object.assign(play, {
      send: (Play.prototype as unknown as Inside).send, turns: [play.battle], quiet: 99, later: null,
      options: { ...play.options, said: new Set(), onChange: () => {}, onPlayed: () => [] },
      view: { mark: () => {}, show: () => {}, wait: async () => {}, play: async () => { await null; play.during?.(); play.during = undefined; } },
    });
    Object.assign(play.hud, { hush: () => {}, announce: () => {}, tell: () => {} });
    play.explain();
    return play;
  };
  const walk = (play: Inside): Promise<void> => play.send({ do: 'move', id: find(play.battle, 'mara').id, to: { x: 1, y: 0 } });

  it('does not lose the creature to a tap during the walk', async () => {
    const play = played();
    play.during = () => play.select(find(play.battle, 'mara').id);
    await walk(play);
    expect(text(play)).toContain('New: Shuck');
    expect(play.options.met).toEqual(['shuck']);
  });

  it('keeps the creature for later while an attack is in hand', async () => {
    const play = played();
    play.during = () => play.choose('hook');
    await walk(play);
    expect(text(play)).toContain('Boat hook');
    expect(play.options.met).toEqual([]);
    play.settle();
    play.explain(false);
    expect(text(play)).toContain('New: Shuck');
  });

  it('does not lose the creature when the step is taken back', async () => {
    const play = played();
    await walk(play);
    expect(text(play)).toContain('New: Shuck');
    play.undo();
    expect(find(play.battle, 'mara').y).toBe(1);
    expect(text(play)).toContain('New: Shuck');
    expect(play.options.met).toEqual(['shuck']);
    // Read and put away it does not come again.
    play.select(find(play.battle, 'mara').id);
    await walk(play);
    expect(play.looked).toBeNull();
  });

  it('keeps both for later while there is a gift to choose', () => {
    const play = night();
    play.battle.gifts = ['soup'];
    play.explain();
    expect([play.options.met, play.lesson]).toEqual([[], null]);
    play.battle.gifts = [];
    play.explain();
    expect(text(play)).toContain('The little ship at the top');
  });
});

describe('a creature that was tapped and cannot be hit', () => {
  const card = (map: string[], who: Kind, change: (b: Battle) => void = () => {}): string => {
    const b = scene(map);
    change(b);
    const play = table(b, who);
    const { x, y } = find(b, 'shuck');
    play.point({ x, y }, null);
    expect(play.looked).toBe(find(b, 'shuck').id);
    return play.shown.hint!.text;
  };

  it('says why, for the attack that comes closest', () => {
    // Two cells beside the line of the harpoon, and far from the hook.
    expect(card(['.......', '.M.....', '.......', '.....s.'], 'mara')).toContain('Out of reach. Harpoon flies in a straight line only.');
    expect(card(['MR...s.'], 'mara')).toContain('Out of reach. Rook is in the way.');
    // Nothing left to throw.
    expect(card(['M...s..'], 'mara', (b) => { find(b, 'mara').charges.harpoon = 0; })).toContain('Out of reach. Boat hook only hits the next cell.');
  });

  const why = 'Out of reach. Harpoon flies in a straight line only.';

  it('says why first and alone, and that once more with another tap: only the button for more tells the rest', () => {
    const b = scene(['.......', '.M.....', '.......', '.....s.']);
    const play = table(b, 'mara');
    const tap = (): string => { play.point(find(play.battle, 'shuck'), null); return `${play.shown.hint!.title} ${play.shown.hint!.text}`; };
    // Nobody has read about this kind, so it is told at once.
    expect(tap()).toBe(`Shuck. ${why} Quick and small. Pinches whatever is next to it.`);
    play.settle();
    // The next time it is told what the frames around it are.
    expect(tap()).toBe(`Shuck. ${why} Pale frames: where it can walk.`);
    play.settle();
    // From now on the reason stands alone.
    expect(tap()).toBe(`Shuck. ${why}`);
    expect(play.log).toEqual([]);
    expect(play.shown.more).toBe('known');
    expect(tap()).toBe(`Shuck. ${why}`);
    // The panel shakes its head, so that nobody thinks the finger was not felt.
    expect(play.log).toEqual(['refused: reach']);
    play.tell();
    expect(`${play.shown.hint!.title} ${play.shown.hint!.text}`).toMatch(/^Shuck, 3 of 3 health\. .*Half damage in the dark\. Quick and small\. Pinches whatever is next to it\. /);
    expect(play.shown.hint!.text).not.toContain('Out of reach');
    expect(play.shown.more).toBeNull();
  });

  it('says of a great creature what it does this turn before what it always does', () => {
    const b = scene(['.......', '.M.....', '.......', '.......', '....K..', '.......']);
    b.glows.push({ x: 4, y: 4, turns: 9 });
    const boss = b.units.find(({ side }) => side === 'foe')!;
    boss.intents = [{ attack: 'surge', aim: { dir: 0 } }];
    const play = table(b, 'mara');
    play.options.met.push('wake');
    play.point(boss, null);
    play.tell();
    const { text } = play.shown.hint!;
    expect(text).toMatch(/^.*This turn: Surge \d\. When the deck tilts/);
    expect(text).toContain('From half health down');
  });

  it('leaves out what is on the board as well when there is no room for it, and the board stays where it is', () => {
    const b = scene(['.......', '.M.....', '.......', '.....s.']);
    b.glows.push({ x: 5, y: 3, turns: 9 });
    const play = table(b, 'mara');
    play.options.met.push('shuck');
    // As if this many letters fitted.
    let room = 500;
    Object.defineProperty(play.hud, 'crammed', { get: () => (play.shown?.hint?.text.length ?? 0) > room });
    play.resize = () => { play.log.push('gives way'); };
    // Something larger than before, as when a longer text comes.
    play.hud.free = () => ({ top: 0, bottom: -50 });
    const read = (letters: number): string => {
      play.settle();
      room = letters;
      play.point(find(b, 'shuck'), null);
      play.tell();
      return play.shown.hint!.text;
    };
    expect(read(500)).toBe('Quick and small. Pinches whatever is next to it. Pale frames: where it can walk.');
    expect(read(60)).toBe('Quick and small. Pinches whatever is next to it.');
    expect(read(10)).toBe('Quick and small. Pinches whatever is next to it.');
    expect(play.log).toEqual([]);
    // Only a new turn may bring another picture.
    play.battle.turn += 1;
    play.refresh();
    expect(play.log).toEqual(['gives way']);
  });

  it('says it to somebody who has acted, and to somebody who has nothing left', () => {
    expect(card(['M......', '.....s.'], 'mara', (b) => { find(b, 'mara').acted = true; })).toMatch(/^Mara has already acted this turn\. /);
    expect(card(['Ms.....'], 'mara', (b) => { find(b, 'mara').acted = true; })).toMatch(/^Mara has already acted this turn\. /);
    expect(card(['M...s..'], 'mara', (b) => { Object.assign(find(b, 'mara'), { attacks: ['harpoon'], charges: { harpoon: 0 } }); })).toMatch(/^Mara has nothing left to strike with\. /);
  });

  it('is there with an attack in hand as well, which stays', () => {
    const b = scene(['.......', '.M.....', '.......', '.....s.']);
    const play = table(b, 'mara');
    play.choose('hook');
    play.point(find(b, 'shuck'), null);
    expect(play.shown.hint).toMatchObject({ title: 'Shuck.' });
    expect(play.shown.hint!.text).toMatch(/^Out of reach\. Boat hook only hits the next cell\. /);
    expect(play.attack).toBe('hook');
    // The next tap aims with it, where one cannot walk to.
    find(b, 'mara').moved = true;
    play.point({ x: 2, y: 1 }, null);
    expect([play.pending, play.looked]).toMatchObject([{ do: 'attack', attack: 'hook' }, null]);
  });

  it('says in words what the board shows only for whoever is looked at', () => {
    const b = scene(['.......', 'M......', '......s']);
    declare(b, 'shuck', 'pinch', { dir: 0 });
    find(b, 'shuck').hp = 2;
    const play = table(b, 'mara');
    const twice = (): void => { play.point(find(b, 'shuck'), null); play.tell(); };
    twice();
    expect(play.shown.hint!.title).toBe('Shuck, 2 of 3 health.');
    expect(play.shown.hint!.text).toContain('Its blow hits nobody now.');
    expect(play.shown.hint!.text).toContain('Half damage in the dark.');
    b.fire[2 * 7 + 6] = 2;
    play.settle();
    twice();
    expect(play.shown.hint!.text).toContain('Loses 1 by itself when the turn ends.');
    expect(play.shown.hint!.text).not.toContain('Half damage');
  });
});

describe('what lies on the ground', () => {
  const ground = (): Battle => {
    const b = scene(['.......', 'M.....s', '.......', '..,.^..', '.......', '.......']);
    b.fire[4 * 7 + 5] = 2;
    b.marks.push({ x: 1, y: 5, foe: 'shuck' });
    return b;
  };
  it.each([['Brine.', 2, 3], ['Salt spikes.', 4, 3], ['Fire.', 5, 4], ['Purple ring.', 1, 5]] as const)('%s says what it is when it is tapped, whatever else is open', (title, x, y) => {
    const b = ground();
    // So that none of it can be walked to.
    find(b, 'mara').moved = true;
    const open: ((play: Inside) => void)[] = [
      () => {},
      // The card of a creature.
      (play) => play.point(find(b, 'shuck'), null),
      // An attack that does not get there.
      (play) => play.choose('hook'),
    ];
    for (const first of open) {
      const play = table(b, 'mara');
      first(play);
      play.point({ x, y }, null);
      expect(play.shown.hint!.title).toBe(title);
      expect(play.looked).toBeNull();
    }
    // A finger beside somebody still means what it is on.
    const play = table(b, 'mara');
    play.point({ x, y }, find(b, 'shuck'));
    expect(play.shown.hint!.title).toBe(title);
  });

  it('is told as well to whoever stands in it and is tapped once more', () => {
    const b = ground();
    Object.assign(find(b, 'mara'), { x: 2, y: 3, moved: true });
    const play = table(b, 'mara');
    play.point({ x: 2, y: 3 }, null);
    expect(play.shown.hint!.title).toBe('Brine.');
    play.point({ x: 2, y: 3 }, null);
    expect(play.shown.hint!.title).toBe('Mara.');
  });
});

describe('one of the crew who is about to fall', () => {
  const danger = (hp: number): Battle => {
    const b = scene(['.......', '..M....', '..s....', '....R..']);
    declare(b, 'shuck', 'pinch', { dir: 0 });
    find(b, 'mara').hp = hp;
    find(b, 'shuck').hp = 2;
    b.glows.push({ x: 2, y: 2, turns: 9 });
    return b;
  };
  const falls = (play: Inside): number[] => [...play.shown.falls];

  it('is told apart from one who is only hurt, on the board and on the faces', () => {
    const b = danger(2);
    const play = table(b, 'rook');
    expect(falls(play)).toEqual([find(b, 'mara').id]);
    play.update(0);
    expect([...play.signs.falls]).toEqual([find(b, 'mara').id]);
    expect(falls(table(danger(3), 'rook'))).toEqual([]);
    // In words too, also where one number needs no sum.
    play.select(find(b, 'mara').id);
    expect(play.shown.hint!.text).toMatch(/^Will fall: Pinch 2\. /);
  });

  it('stays marked while an attack is in hand that does not help, and not with one that does', () => {
    const b = danger(2);
    const play = table(b, 'mara');
    play.point(find(b, 'shuck'), null);
    expect(play.pending).toMatchObject({ do: 'attack', attack: 'hook' });
    expect(falls(play)).toEqual([]);
    play.cancel();
    expect(falls(play)).toEqual([find(b, 'mara').id]);
    // One more health and one blow is not enough, and there is nowhere to push it.
    find(b, 'shuck').hp = 3;
    const rook = table(b, 'rook');
    Object.assign(find(b, 'rook'), { x: 3, y: 2 });
    Object.assign(rook, { pending: { do: 'attack', id: find(b, 'rook').id, attack: 'rivet', at: { x: 2, y: 2 } }, attack: 'rivet' });
    rook.refresh();
    expect(falls(rook)).toEqual([find(b, 'mara').id]);
  });

  it('is marked as well when an order of the player is what would do it', () => {
    const b = scene(['.......', '..M....', '..R....', '......s']);
    find(b, 'mara').hp = 1;
    const play = table(b, 'rook');
    Object.assign(play, { attack: 'rivet', pending: { do: 'attack', id: find(b, 'rook').id, attack: 'rivet', at: { x: 2, y: 1 } } });
    play.refresh();
    expect(falls(play)).toEqual([find(b, 'mara').id]);
  });
});

describe('the sign of somebody who falls, while another order than an attack is being aimed', () => {
  const danger = (): Battle => {
    const b = declare(scene(['l......', 'M......', 's......', '......R']), 'shuck', 'pinch', { dir: 0 });
    find(b, 'mara').hp = 2;
    return b;
  };

  it('stays at a lamp that does not save them', () => {
    const b = danger();
    const mara = find(b, 'mara');
    const play = table(b, 'mara');
    expect([...play.shown.falls]).toEqual([mara.id]);
    play.point({ x: 0, y: 0 }, null);
    expect(play.pending).toMatchObject({ do: 'kindle' });
    // The premise: the lamp does not save her.
    expect(unitById(run(run(b, play.pending!).battle, { do: 'end' }).battle, mara.id)).toBeUndefined();
    expect([...play.shown.falls]).toEqual([mara.id]);
  });

  it('stays on what is guarded as well', () => {
    const b = declare(scene(['l......', 'M......', '.......', '..W....', '..s....'], { ward: 'bell' }), 'shuck', 'pinch', { dir: 0 });
    wardOf(b)!.hp = 2;
    const play = table(b, 'mara');
    expect([...play.shown.falls]).toEqual([wardOf(b)!.id]);
    play.point({ x: 0, y: 0 }, null);
    expect(run(run(b, play.pending!).battle, { do: 'end' }).battle.result).toBe('lost');
    expect([...play.shown.falls]).toEqual([wardOf(b)!.id]);
  });

  it('goes while a shown walk waits that saves them, and the numbers stay', () => {
    const b = danger();
    const mara = find(b, 'mara');
    const play = table(b, 'mara') as Inside & { shown: HudState; forecast: ReadonlyMap<number, { dies: boolean }> };
    const walk: Command = { do: 'move', id: mara.id, to: { x: 1, y: 1 } };
    Object.assign(play, { does: [walk], pending: walk });
    play.refresh();
    expect([...play.shown.falls]).toEqual([]);
    expect(play.shown.feelings[mara.id]).not.toBe('surprised');
    expect(play.forecast.get(mara.id)?.dies).toBe(true);
    play.cancel();
    expect([...play.shown.falls]).toEqual([mara.id]);
  });
});

describe('what a screen reader hears', () => {
  const part = () => ({ textContent: '', innerHTML: '', className: '', hidden: false, disabled: false, classList: { toggle: () => {}, contains: () => false }, setAttribute: () => {}, getAttribute: () => null });

  it('of an order that fells a friend at once is not that they fall when the turn ends', () => {
    const b = scene(['.......', '..M....', '..R....', '......s']);
    find(b, 'mara').hp = 1;
    const play = table(b, 'rook') as Inside & { shown: HudState };
    Object.assign(play, { attack: 'rivet', pending: { do: 'attack', id: find(b, 'rook').id, attack: 'rivet', at: { x: 2, y: 1 } } });
    play.refresh();
    expect(unitById(run(b, play.pending!).battle, find(b, 'mara').id)).toBeUndefined();
    const parts = Object.fromEntries(['root', 'alarm', 'refused', 'turn', 'tilt', 'dare', 'who', 'hint', 'attacks', 'crew', 'end', 'undo', 'rewind'].map((name) => [name, part()]));
    const hud = Object.assign(Object.create(Hud.prototype) as object, { ...parts, old: '', lit: null, swing: null }) as unknown as Hud;
    hud.draw(play.shown);
    expect(parts.alarm!.textContent).toBe('Mara will fall at once.');
    expect(parts.crew!.innerHTML).toContain('will fall at once');
    expect(parts.crew!.innerHTML).not.toContain('will fall when the turn ends');
  });
});

describe('an attack that is not the best one', () => {
  /** Rook beside a creature, with a gun for 2 and a welder for 3, and a lamp to put up. */
  const aim = (tap: AttackId | null, change: (b: Battle) => void = () => {}): Inside => {
    const b = scene(['.......', '..Rs...', '.......']);
    b.props.push({ id: 900, kind: 'lamp', x: 4, y: 0, lit: true });
    change(b);
    const play = table(b, 'rook');
    if (tap) play.choose(tap);
    play.point(find(b, 'shuck'), null);
    return play;
  };
  const said = ({ shown: { hint } }: Inside): string => `${hint!.title} ${hint!.text}`;

  it('stays if it was chosen, and the line says what would kill', () => {
    const play = aim('rivet');
    expect(play.pending).toMatchObject({ attack: 'rivet' });
    expect(said(play)).toBe('Rivet gun: Shuck −2. Arc welder would kill it.');
    expect(said(aim('rivet', (b) => { find(b, 'rook').charges.arc = 0; }))).toBe('Rivet gun: Shuck −2.');
    // Nothing to add where it dies anyway.
    expect(said(aim('rivet', (b) => { find(b, 'shuck').hp = 2; }))).toBe('Rivet gun: Shuck falls.');
  });

  it('gives way to the one that kills if it does not get there, and the line says so', () => {
    const play = aim('worklamp');
    expect(play.pending).toMatchObject({ attack: 'arc' });
    expect(said(play)).toBe('Work lamp needs an empty cell. Arc welder instead: Shuck falls.');
    expect(said(aim('arc', (b) => { find(b, 'shuck').x = 5; }))).toBe('Arc welder does not reach here. Rivet gun instead: Shuck −2.');
  });

  it('is not talked about while somebody shows a move', () => {
    const play = aim('rivet');
    play.does = [play.pending!];
    play.refresh();
    expect(said(play)).not.toContain('would kill');
  });
});

it('on a crowded deck the arrows of the others step back as soon as somebody is picked', () => {
  const b = deck(['.M.....', '...R...', '.......']);
  const faint = (play: Inside): string[] => (play.marks.pushed ?? []).filter((one) => one.faint).map(({ from }) => `${from.x},${from.y}`);
  const play = table(b, 'mara');
  expect(faint(play)).toEqual([]);
  play.select(find(b, 'mara').id);
  expect(faint(play)).toEqual(['3,1']);
  play.select(find(b, 'rook').id);
  expect(faint(play)).toEqual(['1,0']);
});

it('a double tap does not say yes to a warning about the dare, but to an attack without one', () => {
  const aimed = (dared: boolean): Inside => {
    const b = scene(['.....', '..s..', '..R..']);
    find(b, 'shuck').hp = 1;
    b.goal = { kind: 'clear' };
    b.waves = {};
    if (dared) b.dare = { id: 'toll-last', kind: 'last', n: 0, who: 'mara', pays: 1, count: 0, state: 'open' };
    const play = table(b, 'rook');
    play.options.met.push('shuck');
    play.choose('rivet');
    play.point({ x: 2, y: 1 }, null);
    play.point({ x: 2, y: 1 }, null);
    return play;
  };
  expect(aimed(false).log).toEqual(['attack']);
  const play = aimed(true);
  expect(play.log).toEqual([]);
  read(play);
  play.point({ x: 2, y: 1 }, null);
  expect(play.log).toEqual(['attack']);
});

describe('the end of a turn', () => {
  /** Rook has had his turn, Mara has not, and there is something for her to hit. */
  const ending = (turn = 1, riddle = false) => {
    const b = { ...scene(['.s...', '.....', 'M...R']), turn };
    Object.assign(find(b, 'rook'), { moved: true, acted: true });
    const play = table(b, 'rook', riddle) as Inside & { end: () => void; confirm: () => Promise<void> };
    return play;
  };

  it('asks when one person was forgotten, and has them in hand', () => {
    const play = ending();
    play.end();
    expect(play.log).toEqual([]);
    expect(play.selected).toBe(find(play.battle, 'mara').id);
    expect(play.shown.hint!.title).toBe('Mara has not done anything yet.');
    // Two quick taps are one. Nobody has read the question yet.
    play.end();
    play.key('Enter');
    expect(play.log).toEqual([]);
    read(play);
    play.end();
    expect(play.log).toEqual(['end']);
  });

  it('does not ask again after a no in the same turn, in the turns after it, or after a yes in the whole battle', () => {
    const play = ending();
    const next = (turn: number) => {
      play.settle();
      play.battle = { ...ending(turn).battle };
      play.log.length = 0;
      play.end();
      return play.log.length === 0;
    };
    expect(next(4)).toBe(true);
    expect([next(4), next(5), next(6)]).toEqual([false, false, false]);
    expect(next(7)).toBe(true);
    read(play);
    play.end();
    expect(play.log).toEqual(['end']);
    expect(next(12)).toBe(false);
  });

  /** Orders are carried out, and nothing is shown. */
  const carried = (b: Battle, tricks: string[] = []) => {
    const toasts: string[] = [];
    let left = tricks;
    const play = table(b, 'mara') as Inside & { toasts: string[]; fetched: number; begin: () => void };
    delete (play as Partial<Inside>).send;
    Object.assign(play.options, { said: new Set(), sound: () => {}, onChange: () => {}, onDecided: () => {}, onEnd: () => {}, onPlayed: () => { const now = left; left = []; return now; } });
    Object.assign(play, { toasts, fetched: 0, later: null, quiet: 99, warned: -Infinity });
    Object.assign((play as unknown as { view: object }).view, { still: true, speed: 1, show: () => {}, wait: async () => {}, play: async () => {}, cheer: async () => {} });
    Object.assign(play.hud, { draw: () => {}, label: () => {}, hush: () => {}, announce: () => {}, tell: () => {}, iris: () => {}, toast: (feats: string[]) => { toasts.push(...feats); }, praised: null });
    return play;
  };

  it('praises what came off in the turn of the creatures, and not a whole turn later', async () => {
    const play = carried(scene(['M......', '.......', '......s']), ['rings']);
    await play.send({ do: 'end' });
    expect(play.battle.turn).toBe(2);
    expect(play.toasts).toEqual(['rings']);
  });

  it('praises at the start of the next battle what had not been praised when the last one was left', () => {
    const play = carried(scene(['M......', '.......', '......s']));
    const praised: string[] = [];
    Object.assign(play.options, { unpraised: ['rings'], onPraised: (tricks: string[]) => praised.push(...tricks) });
    Object.assign(play, { busy: true, stage: { sideways: false, toScreen: () => ({ x: 0, y: 0 }) } });
    play.begin();
    expect(play.toasts).toEqual(['rings']);
    expect(praised).toEqual(['rings']);
  });

  it('does not count a chest that somebody was dragged onto in the last turn as fetched by the crew', async () => {
    const b = declare(scene(['a$.M...'], { goal: { kind: 'survive', turns: 1 } }), 'angler', 'lure', { dir: 1 });
    // The premise: the Angler is still there, so nobody fetches anything, and the chest was opened on the way.
    const { battle, events } = run(b, { do: 'end' });
    expect(battle.result).toBe('won');
    expect(events.filter(({ t }) => t === 'pickup')).toHaveLength(1);
    expect(battle.units.some(({ kind }) => kind === 'angler')).toBe(true);
    const play = carried(b);
    await play.send({ do: 'end' });
    expect(play.fetched).toBe(0);
  });

  it('counts the ones that the crew did fetch', async () => {
    const play = carried(scene(['M$....$'], { goal: { kind: 'clear' } }));
    await play.send({ do: 'end' });
    expect(play.battle.result).toBe('won');
    expect(play.fetched).toBe(2);
  });

  it('never asks that in a riddle', () => {
    const play = ending(1, true);
    play.end();
    expect(play.log).toEqual(['end']);
  });
});

it('news of the watch waits while somebody would fall', () => {
  const b = declare({ ...scene(['.s...', '.M...', '.....']), goal: { kind: 'watch' } }, 'shuck', 'pinch', { dir: 2 });
  const play = table(b, 'mara') as Inside & { tip: string | null };
  play.tip = 'Stronger ones come up.';
  play.refresh();
  expect(play.shown.hint!.text).toBe('Stronger ones come up.');
  find(play.battle, 'mara').hp = 1;
  play.refresh();
  expect(play.shown.hint!.text).not.toBe('Stronger ones come up.');
});

describe('what stands on the panel', () => {
  type Panel = Inside & { tip: string | null; counsel: unknown; reading: { text: string; since: number } };
  const tip = 'All four lamps have to burn at the same time.';
  const panel = (): Panel => {
    const play = table(scene(['MR...', '..o..', '.....']), 'mara') as Panel;
    play.options.learned.push(...LESSONS.map(({ id }) => id).filter((id) => id !== 'barrel'));
    return play;
  };
  const text = (play: Panel): string => { play.refresh(); return `${play.shown.hint!.title} ${play.shown.hint!.text}`; };
  const later = (play: Panel): void => void (play.reading.since -= 20_000);

  it('gives way to whoever is picked, and does not come back once it has been read', () => {
    const play = panel();
    play.explain();
    expect(text(play)).toContain('Red barrels blow up');
    later(play);
    play.select(find(play.battle, 'rook').id);
    expect(text(play)).toContain('Rook.');
    play.explain(false);
    expect(text(play)).toContain('Rook.');
  });

  it('comes back if nobody can have read it', () => {
    const play = panel();
    play.explain();
    text(play);
    play.select(find(play.battle, 'rook').id);
    expect(text(play)).toContain('Rook.');
    play.explain(false);
    expect(text(play)).toContain('Red barrels blow up');
  });

  it('is the same for the tip of a mission', () => {
    for (const read of [true, false]) {
      const play = panel();
      play.options.learned.push('barrel');
      play.tip = tip;
      expect(text(play)).toContain(tip);
      if (read) later(play);
      play.select(find(play.battle, 'rook').id);
      expect(text(play)).toContain('Rook.');
      expect(play.tip).toBe(read ? null : tip);
    }
  });

  it('stays if it cannot wait', () => {
    const play = panel();
    play.battle.units.push({ ...find(scene(['s']), 'shuck'), id: 900, x: 0, y: 1, intents: [{ attack: 'pinch', aim: { dir: 0 } }] });
    play.options.learned.splice(play.options.learned.indexOf('red'), 1);
    play.explain();
    expect(text(play)).toContain('Red cells are hit');
    later(play);
    play.select(find(play.battle, 'rook').id);
    expect(text(play)).toContain('Red cells are hit');
  });

  it('says what works here before anything else, with a frame around what it is about, until it is closed', () => {
    const play = panel() as Panel & { cancel: () => void; options: { onChange: () => void } };
    play.battle.units.push({ ...find(scene(['k']), 'wickeater'), id: 900, x: 4, y: 2 });
    play.options.onChange = () => {};
    play.battle.again = true;
    play.counsel = ADVICE.boilers;
    play.explain();
    expect(text(play)).toBe('Juno: First the Wick-eaters, then the other creatures, and the lamps last.');
    expect([...(play.marks.here ?? [])]).toEqual([14]);
    play.cancel();
    expect(text(play)).toContain('Mara.');
    expect(play.marks.here).toBeUndefined();
    expect(play.battle.again).toBeUndefined();
  });
});

it('a line thrown to a friend shows where they land, and into which water they fall on the way', () => {
  const arrow = (map: string[]) => {
    const b = scene(map);
    const play = table(b, 'edda');
    play.choose('rope');
    play.point(find(b, 'mara'), null);
    return { arrows: [...(play.marks.pushed ?? [])].map(({ from, to, crash }) => `${from.x}-${to.x}${crash ? ' crash' : ''}`), text: play.shown.hint!.text };
  };
  expect(arrow(['.....', 'D...M', '.....'])).toEqual({ arrows: ['4-1'], text: '<i class="harm">Mara is dragged all the way</i>.' });
  // She comes as far as the water, falls in, and climbs out where she was before.
  expect(arrow(['.....', 'D.~.M', '.....'])).toEqual({ arrows: ['4-3', '3-2 crash'], text: '<i class="harm">Mara falls into the water and climbs out: −2</i>.' });
  expect(arrow(['.....', 'D.~M.', '.....']).arrows).toEqual(['3-2 crash']);
});

describe('a card that is put away', () => {
  it('takes the button for the cell behind the creature with it', () => {
    const b = scene(['.......', '.M.....', '.......', '.....s.', '.......']);
    const play = table(b, 'mara') as Inside & { behind: unknown };
    play.options.met.push('shuck');
    play.point(find(b, 'shuck'), null);
    expect(play.looked).toBe(find(b, 'shuck').id);
    // What tap() does after that when the cell is hidden.
    play.behind = { x: 3, y: 2 };
    play.refresh();
    expect(play.shown.behind).toBe('it');
    play.cancel();
    expect(play.looked).toBeNull();
    expect(play.shown.hint!.text).not.toContain('Out of reach');
    expect(play.shown.behind).toBeNull();
  });

  it('leaves the attack that was chosen in hand, when all about the creature was asked for', () => {
    const b = scene(['.......', '.M.s...', '.......']);
    const play = table(b, 'mara');
    play.options.met.push('shuck');
    play.choose('harpoon');
    play.point(find(b, 'shuck'), null);
    expect(play.pending).toMatchObject({ do: 'attack', attack: 'harpoon' });
    play.tell();
    expect(play.pending).toBeNull();
    expect(play.looked).toBe(find(b, 'shuck').id);
    play.cancel();
    expect(play.looked).toBeNull();
    expect(play.attack).toBe('harpoon');
    play.point(find(b, 'shuck'), null);
    expect(play.pending).toMatchObject({ do: 'attack', attack: 'harpoon' });
  });
});

describe('a creature that goes into the water by itself after the blow that is aimed', () => {
  it('has the sign of the sea also when the blow hits it, and the words say that it leaves', () => {
    // Mara swings the anchor: the Shuck falls, the Tender lives and has nobody left to look after.
    const b = scene(['.......', '..sMt..', '.......', '~~~~~~~'], { goal: { kind: 'clear' } });
    find(b, 'shuck').hp = 1;
    const play = table(b, 'mara');
    const command = { do: 'attack' as const, id: find(b, 'mara').id, attack: 'anchor' as const, at: { x: 2, y: 1 } };
    const tender = find(b, 'tender');
    const { battle: after } = run(b, command);
    expect(unitById(after, tender.id)).toBeDefined();
    expect(run(after, { do: 'end' }).events.some((event) => event.t === 'leave' && event.id === tender.id)).toBe(true);
    Object.assign(play, { attack: 'anchor', pending: command });
    play.refresh();
    expect(play.forecast.get(tender.id)).toMatchObject({ leaves: true });
    expect(play.forecast.get(tender.id)!.soon ?? false).toBe(false);
    expect(foretell(b, command).text).toContain('and will leave');
  });
});

describe('the rising sea', () => {
  it('explains its waves in the turn in which they are first drawn, wherever it rises', () => {
    for (const mission of ALL_MISSIONS.filter(({ flood }) => flood !== undefined)) {
      let b = createBattle(mission, mission.crew.map(recruit), 1);
      while (waves(b) === null) b = { ...b, turn: b.turn + 1 };
      expect(mission.tips?.[b.turn], mission.id).toMatch(/waves|goes under/);
    }
  });

  it('says what a row with waves is to whoever taps it, and when it goes under', () => {
    const b = (turn: number): Battle => ({ ...scene(['M....', '.....', '.....'], { flood: 3 }), turn });
    expect(about(b(1), { x: 4, y: 2 })).toBeNull();
    expect(about(b(2), { x: 4, y: 2 })).toMatchObject({ title: 'Waves.', text: expect.stringContaining('when the next turn ends') });
    expect(about(b(3), { x: 4, y: 2 })).toMatchObject({ title: 'Waves.', text: expect.stringContaining('when this turn ends') });
    expect(about(b(3), { x: 4, y: 1 })).toBeNull();
    const play = table(b(2), 'mara');
    find(play.battle, 'mara').moved = true;
    play.point({ x: 4, y: 2 }, null);
    expect(play.shown.hint?.title).toBe('Waves.');
  });

  it('has arrows of its own, which begin where the blow before it has thrown somebody', () => {
    const b = { ...scene(['.....', '.....', '.....', 'M....'], { flood: 1 }), turn: 1 };
    const [plain] = table(b, 'mara').marks.pushed!;
    expect(plain).toMatchObject({ from: { x: 0, y: 3 }, swept: true });
    b.units.push({ ...find(scene(['s']), 'shuck'), id: 900, x: 0, y: 3, mods: { pinch: { push: 1, damage: 1 } }, intents: [{ attack: 'pinch', aim: { dir: 1 } }] });
    Object.assign(find(b, 'mara'), { x: 1, y: 3 });
    const two = table(b, 'mara').marks.pushed!;
    expect(two).toHaveLength(2);
    expect(two[0]).toMatchObject({ from: { x: 1, y: 3 }, to: { x: 2, y: 3 } });
    expect(two[0]!.swept).toBeUndefined();
    expect(two[1]).toMatchObject({ from: { x: 2, y: 3 }, swept: true });
  });
});

describe('a creature of two by two cells', () => {
  /** Rook stands under its left foot. */
  const by = (map: string[]): Inside => { const play = table(scene(map), 'rook'); play.choose('arc'); return play; };

  it('is aimed at wherever it is tapped, as soon as the chosen attack gets to any part of it', () => {
    for (const [x, y] of [[1, 0], [2, 0], [1, 1], [2, 1]] as const) {
      const play = by(['.A..', '....', '.R..', '....']);
      play.point({ x, y }, find(play.battle, 'auger'));
      expect(play.pending, `${x},${y}`).toMatchObject({ do: 'attack', attack: 'arc', at: { x: 1, y: 1 } });
      expect(play.shown.hint!.title).toBe('Arc welder:');
      // The second tap, on any part of it, is the yes.
      read(play);
      play.point({ x: 2, y: 0 }, find(play.battle, 'auger'));
      expect(play.log).toEqual(['attack']);
    }
  });

  it('is not when it does not, and then something else is taken as before', () => {
    const play = by(['.A..', '....', '....', '.R..']);
    play.point({ x: 2, y: 0 }, find(play.battle, 'auger'));
    expect(play.pending).toMatchObject({ attack: 'rivet' });
    expect(play.shown.hint!.title).toContain('does not reach here');
  });

  it('is hit where that hurts no friend, if there is such a place, and a cell in reach that was tapped is the one', () => {
    const play = table(scene(['..M...', '..A...', '......', '......', '..H...', '......']), 'hessel');
    play.choose('oil');
    // He gets to three of its cells. The first of them would burn Mara, and the one that is tapped is too far away.
    play.point({ x: 3, y: 1 }, find(play.battle, 'auger'));
    const command = play.pending as Extract<Command, { do: 'attack' }>;
    expect(command).toMatchObject({ attack: 'oil', at: { y: 2 } });
    const after = run(play.battle, command).battle;
    expect(find(after, 'mara').hp).toBe(find(play.battle, 'mara').hp);
    expect(find(after, 'auger').hp).toBeLessThan(find(play.battle, 'auger').hp);
    play.cancel();
    play.choose('oil');
    play.choose('oil');
    play.point({ x: 2, y: 1 }, find(play.battle, 'auger'));
    expect(play.pending).toMatchObject({ at: { x: 2, y: 1 } });
  });
});

describe('a creature that has not been seen for some missions', () => {
  const won = (n: number, met: string[], difficulty: 'calm' | 'steady' = 'calm') => ({ stars: Object.fromEntries(STORY.slice(0, n).map(({ id }) => [id, 3])), met, difficulty });

  it('is known from what is won: the Gaff at the lightship, and none at the beginning', () => {
    const at = (id: string): string[] => [...faded(won(STORY.findIndex((mission) => mission.id === id), ['shuck', 'gaff', 'eel', 'brood', 'nobody']) as never)];
    expect(at('lightship')).toEqual(['gaff', 'brood']);
    // On the middle setting both have been there again since. But on which setting that was is not written down, so the reminder comes all the same.
    expect([...faded(won(STORY.findIndex(({ id }) => id === 'lightship'), ['shuck', 'gaff', 'eel', 'brood'], 'steady') as never)]).toEqual(['gaff', 'brood']);
    expect(at('road')).toEqual([]);
    // It has only just been there.
    expect(at('nine')).not.toContain('gaff');
    // One that nobody has met is new, and introduced as such.
    expect([...faded(won(20, ['shuck']) as never)]).toEqual([]);
  });

  const big = (): Inside => {
    const b = scene(['.......', '..T....', '.......', '.....d.', '...D...']);
    b.units = b.units.filter(({ kind }) => ['edda', 'toll', 'drudge'].includes(kind));
    const play = table(b, 'edda');
    play.options.met.push('toll', 'drudge');
    Object.assign(play, { sent: [] as Command[] });
    play.send = async (command) => void (play as unknown as { sent: Command[] }).sent.push(command);
    return play;
  };
  /** A tap, and then a while before the next one. */
  const tap = (play: Inside, x: number, y: number, kind: 'toll' | 'drudge'): void => {
    play.posed.at = -1e9;
    play.point({ x, y }, find(play.battle, kind));
  };
  const sent = (play: Inside): Command[] => (play as unknown as { sent: Command[] }).sent;

  it('takes two taps on the same spot of a big one for the blow that the first one showed', () => {
    const play = big();
    tap(play, 3, 2, 'toll');
    const shown = play.pending!;
    // The blow that reaches best is aimed at another part of it than the one under the finger.
    expect(shown).toMatchObject({ do: 'attack', at: { x: 3, y: 1 } });
    tap(play, 3, 2, 'toll');
    expect(sent(play)).toEqual([shown]);
  });

  it('only aims at a second tap elsewhere: on another part of the big one, or on another creature', () => {
    const play = big();
    tap(play, 3, 2, 'toll');
    tap(play, 2, 2, 'toll');
    expect(sent(play)).toEqual([]);
    tap(play, 5, 3, 'drudge');
    expect(sent(play)).toEqual([]);
    expect(play.pending).toMatchObject({ do: 'attack', at: { x: 5, y: 3 } });
  });

  const meets = (): Inside => {
    const play = table(scene(['Mg...', '.....', '....g']), 'mara');
    Object.assign(play.options, { met: ['gaff'], faded: new Set(['gaff']) });
    return play;
  };
  const does = 'icks one person and hits them wherever they go';

  it('says what it does at the first tap, together with the blow, without a button in gold, and only once', () => {
    const play = meets();
    const [near, far] = play.battle.units.filter(({ kind }) => kind === 'gaff');
    play.point({ x: 1, y: 0 }, near!);
    expect(play.pending).toMatchObject({ do: 'attack' });
    expect(play.shown.hint!.text).toMatch(/^Gaff −2.*Gaff: picks one person/);
    expect(play.shown.more).toBe('known');
    play.point({ x: 4, y: 2 }, far!);
    expect(play.shown.hint!.text).not.toContain(does);
    play.point({ x: 1, y: 0 }, near!);
    expect(play.shown.hint!.text).not.toContain(does);
  });

  it('says it on the card of one that is out of reach as well', () => {
    const play = meets();
    play.point({ x: 4, y: 2 }, play.battle.units.at(-1)!);
    expect(play.shown.hint).toMatchObject({ title: 'Gaff.', text: expect.stringMatching(new RegExp(`^Out of reach.*${does}`)) });
    expect(play.shown.more).toBe('known');
  });
});

describe('the last battle', () => {
  const begun = (hurt = false) => {
    const mission = helped(missionById('wake')!, HELPS.filter(({ to }) => to === 'wake'));
    const battle = createBattle(mission, mission.crew.map(recruit), 1);
    if (hurt) find(battle, 'juno').hp -= 1;
    const play = table(battle, 'mara') as Inside & { news: { id: string }[]; put: unknown[]; tip: string | null; begin: (met: boolean) => void; bring: () => void; greet: () => Promise<void> };
    Object.assign(play, { busy: true, applaud: () => {}, offer: () => {}, praise: [], hud: { ...play.hud, iris: () => {} }, stage: { ...play.stage, toScreen: () => ({ x: 0, y: 0 }) }, selected: null, greet: async () => {} });
    Object.assign(play.options, { tips: mission.tips, met: ['wake', 'shuck'], learned: LESSONS.map(({ id }) => id), onChange: () => {} });
    play.begin(true);
    play.refresh();
    return play;
  };

  it('speaks first of the Wake, its rows and the barrels, and of the tea in the second turn', () => {
    const play = begun();
    expect(play.shown.hint!.text).toMatch(/barrels in the lane of the Wake roll into it.*Do not end a turn in it/);
    play.bring();
    expect(play.news).toEqual([]);
    play.battle.turn = 2;
    play.bring();
    expect(play.news.map(({ id }) => id)).toEqual(['lightship-wake']);
  });

  it('has its lane on the board while it is spoken of or looked at, and not otherwise', () => {
    const play = begun() as ReturnType<typeof begun> & { painted: { lane?: number[] }; looked: number | null };
    expect(play.painted.lane).toEqual(laneCells(play.battle));
    play.tip = null;
    play.refresh();
    expect(play.painted.lane).toBeUndefined();
    play.looked = puller(play.battle)!.id;
    play.refresh();
    expect(play.painted.lane).toEqual(laneCells(play.battle));
  });

  it('speaks of the tea after the first order when somebody is hurt', () => {
    const play = begun(true);
    expect(play.shown.hint!.text).toContain('the lane of the Wake');
    play.bring();
    expect(play.news).toHaveLength(1);
  });
});

describe('the last lamp', () => {
  /** Mara lights the only lamp. How long a wait of the view takes is counted here. */
  const lights = async (still: boolean, during: (play: Inside) => void = () => {}): Promise<number> => {
    const b = { ...scene(['Ml...', '.....', '....s']), goal: { kind: 'lamps' } as const };
    const play = table(b, 'mara');
    // A tap on a battle that was lost and taken back has nothing to do with this one.
    Object.assign(play, { hurried: true });
    let waited = 0;
    let ended = false;
    Object.assign(play, {
      send: Play.prototype.send, words: () => null, applaud: () => {}, praise: [], battle: b, turns: [b], view: { ...play.view, still, speed: 1, show: () => {}, play: async () => {}, cheer: async () => during(play), wait: (seconds: number) => { waited += seconds; return seconds > 1 ? new Promise((done) => setTimeout(done, 40)) : Promise.resolve(); } },
      hud: { ...play.hud, hush: () => {}, announce: () => {}, tell: () => {} },
    });
    Object.assign(play.options, { onChange: () => {}, onPlayed: () => [], onDecided: () => {}, onEnd: () => { ended = true; } });
    await play.send({ do: 'kindle', id: find(b, 'mara').id, lamp: b.props[0]!.id });
    expect(play.battle.result).toBe('won');
    expect(ended).toBe(true);
    return waited;
  };

  it('is seen burning for a second and a half more before the page covers it, unless somebody taps or wants no movement', async () => {
    const plain = await lights(true);
    expect(await lights(false)).toBeCloseTo(plain + 1.5);
    expect(await lights(false, (play) => play.tap(10, 10))).toBeCloseTo(plain);
    expect(await lights(false, (play) => play.key('Enter'))).toBeCloseTo(plain);
  });
});

describe('lamp oil', () => {
  it('says how much goes on burning', () => {
    const b = scene(['.....', '..s..', '.....', '..H..']);
    find(b, 'hessel').attacks = ['oil'];
    find(b, 'hessel').charges.oil = 2;
    const text = (at: { x: number; y: number }) => foretell(b, { do: 'attack', id: find(b, 'hessel').id, attack: 'oil', at }).text;
    expect(text({ x: 2, y: 1 })).toMatch(/Shuck −1.*\. 9 cells burn$/);
    b.terrain[b.w * 1 + 1] = 'wall';
    expect(text({ x: 2, y: 1 })).toMatch(/\. 8 cells burn$/);
  });
});
