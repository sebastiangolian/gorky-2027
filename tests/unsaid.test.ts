import { describe, expect, it } from 'vitest';
import { run, stillToCome } from '../src/game/battle';
import { at } from '../src/game/board';
import { FOE_KINDS, FOES } from '../src/game/kinds';
import type { Battle, Command } from '../src/game/state';
import { aboutThem, furyNews, LESSONS, renew } from '../src/lessons';
import { Play } from '../src/play';
import { noWay } from '../src/reach';
import { declare, find, scene } from './helpers';
import { table, type Inside } from './table';

/** What a player asked for, and nobody had told them. */
const known = (play: Inside, ...but: string[]): Inside => {
  play.options.learned.push(...LESSONS.map(({ id }) => id).filter((id) => !but.includes(id)));
  play.options.met.push(...FOE_KINDS);
  return play;
};
const hint = (play: Inside): string => `${play.shown.hint?.title ?? ''} ${play.shown.hint?.text ?? ''}`.trim();
/** A table where orders are carried out. */
const played = (b: Battle, who: 'mara' | 'rook' | 'juno', ...but: string[]): Inside => {
  const play = known(table(b, who), ...but);
  Object.assign(play.options, { said: new Set(), onChange: () => {}, onPlayed: () => [], onDecided: () => {}, onEnd: () => {} });
  Object.assign(play, { send: Play.prototype.send, quiet: Infinity, resize: () => {} });
  Object.assign(play.view, { play: async () => {}, show: () => {}, wait: async () => {}, speed: 1, still: true });
  Object.assign(play.hud, { tell: () => {}, announce: () => {}, hush: () => {}, toast: () => {}, praised: null });
  return play;
};
const walk = (b: Battle, who: 'mara' | 'rook' | 'juno', x: number, y: number): Command => ({ do: 'move', id: find(b, who).id, to: { x, y } });

describe('ground that somebody does not walk to', () => {
  const says = (b: Battle, x: number, y: number): string => { const no = noWay(b, find(b, 'mara'), { x, y }); return no ? `${no.title} ${no.text}`.trim() : ''; };

  it('names what makes a near cell far', () => {
    expect(says(scene(['.......', '.##o##.', '...M...']), 3, 0)).toBe('No way through. A barrel is in the way.');
    expect(says(scene(['.......', '.#####.', '...M...']), 3, 0)).toBe('No way through. There is a wall in the way.');
    expect(says(scene(['.......', '.~~~~~.', '...M...']), 3, 0)).toBe('No way through. There is water in the way.');
    expect(says(scene(['.......', '.##~##.', '...M...']), 3, 0)).toBe('No way through. There is water in the way.');
    expect(says(scene(['.......', '.#####.', '...~...', '...M...']), 3, 0)).toBe('No way through. The way around is too long.');
  });

  it('says how far they get, and nothing where they can go or nobody could stand', () => {
    const b = scene(['.......', 'M......', '....#..']);
    expect(find(b, 'mara').move).toBe(3);
    expect(says(b, 3, 1)).toBe('');
    expect(says(b, 4, 1)).toBe('Too far. Mara can only walk 3 cells.');
    expect(says(b, 4, 2)).toBe('');
    b.grim = true;
    find(b, 'mara').acted = true;
    expect(says(b, 3, 1)).toBe('Too far. Mara can only walk 1 cell.');
    find(b, 'mara').moved = true;
    expect(says(b, 3, 1)).toBe('Mara has already walked this turn.');
  });

  it('names whoever or whatever shuts it off', () => {
    expect(says(scene(['#####', 'Ms..#', '#####']), 3, 1)).toBe('No way through. Shuck is in the way.');
    // There is another way, but it is a longer one.
    expect(says(scene(['.......', '#####s.', 'M.....#', '######.']), 6, 0)).toBe('No way through. Shuck is in the way.');
    expect(says(scene(['.###', 'Ms..', '....']), 3, 1)).toBe('No way through. Shuck is in the way.');
    expect(says(scene(['#####', 'Msd.#', '#####']), 3, 1)).toBe('No way through. Creatures are in the way.');
    expect(says(scene(['#####', 'ML..#', '#####']), 3, 1)).toBe('No way through. A lamp is in the way.');
    expect(says(scene(['#####', 'M~..#', '#####']), 3, 1)).toBe('No way through. Nobody gets there on foot.');
    const b = scene(['Me..', '....']);
    Object.assign(find(b, 'mara'), { held: [find(b, 'eel').id], moved: true });
    expect(says(b, 2, 1)).toBe('Mara. Eel holds on: no walking. Kill it or push it away.');
  });

  it('is said after a tap, and put away with another one', () => {
    const play = known(table(scene(['.......', 'M......', '.......']), 'mara'));
    play.point({ x: 6, y: 1 }, null);
    expect(hint(play)).toBe('Too far. Mara can only walk 3 cells.');
    play.point({ x: 6, y: 1 }, null);
    expect(hint(play)).not.toContain('Too far');
    expect(play.log).toEqual([]);
  });
});

describe('the signs on the board', () => {
  const board = (): Battle => scene(['.......', '.M.....', '.......', '.....s.']);

  it('pale frames are explained once, with the first creature out of reach, and by a tap on one of them', () => {
    const play = known(table(board(), 'mara'), 'corners');
    const shuck = find(play.battle, 'shuck');
    play.point(shuck, null);
    expect([...(play.marks.reach ?? [])].length).toBeGreaterThan(0);
    expect(hint(play)).toContain('Out of reach.');
    expect(hint(play)).toContain('Pale frames: where it can walk.');
    play.point({ x: 6, y: 1 }, null);
    expect(hint(play)).toBe('Pale frame. Shuck can walk here.');
    play.settle();
    play.point(shuck, null);
    expect(hint(play)).toContain('Out of reach.');
    expect(hint(play)).not.toContain('Pale frames');
  });

  it('a red cross that somebody walks onto says what it is, and what it costs', async () => {
    const b = scene(['.......', '.M...g.', '.......']);
    declare(b, 'gaff', 'quill', { who: find(b, 'mara').id });
    const play = played(b, 'mara');
    await play.send(walk(b, 'mara', 2, 1));
    expect(hint(play)).toBe('Red cross. Mara cannot hide here: the Gaff still hits.');
  });

  it('red that is not about whoever is picked steps back, but not where they could go', () => {
    const b = scene(['.......', 'M..R...', '.......', '......s', '.....J.']);
    declare(b, 'shuck', 'pinch', { dir: 2 });
    b.units.push({ ...find(b, 'shuck'), id: b.nextId++, x: 4, y: 1, intents: [{ attack: 'pinch', aim: { dir: 3 } }] });
    find(b, 'mara').move = 1;
    const play = known(table(b, 'mara'));
    const faint = (): number[] => [...(play.marks.faint ?? [])].sort((one, two) => one - two);
    // Nobody has been picked: everything is as red as ever.
    expect(faint()).toEqual([]);
    play.select(find(b, 'mara').id);
    expect(faint()).toEqual([at(b, { x: 3, y: 1 }), at(b, { x: 6, y: 4 })]);
    // Of what is faint nothing is gone.
    for (const cell of faint()) expect([...play.marks.danger!]).toContain(cell);
    play.select(find(b, 'rook').id);
    expect(faint()).not.toContain(at(b, { x: 3, y: 1 }));
    // Juno can walk into it.
    play.select(find(b, 'juno').id);
    expect(faint()).not.toContain(at(b, { x: 6, y: 4 }));
  });

  it('all of a blow and of an explosion that hits somebody is about them', () => {
    const b = scene(['.......', '.Md....', '.......']);
    declare(b, 'drudge', 'slam', { dir: 3 });
    expect([...aboutThem(b, run(b, { do: 'end' }).events, find(b, 'mara'))].sort()).toEqual([at(b, { x: 1, y: 0 }), at(b, { x: 1, y: 1 }), at(b, { x: 1, y: 2 })].sort());
    const keg = scene(['.......', '.Mo.s..', '.......']);
    declare(keg, 'shuck', 'pinch', { dir: 3 });
    find(keg, 'shuck').x = 3;
    expect(aboutThem(keg, run(keg, { do: 'end' }).events, find(keg, 'mara')).size).toBe(9);
  });
});

describe('what a step changes', () => {
  /** The drill runs to the right, and at the end of its way lies a barrel. */
  const drill = (map: string[]): Battle => { const b = scene(map); find(b, 'auger').intents = [{ attack: 'bore', aim: { dir: 1 } }]; return b; };

  it('says that somebody has come between the drill and the barrel: it has not turned, it stops at them', async () => {
    const b = drill(['A.....o', '.......', '...M...']);
    const play = played(b, 'mara');
    await play.send(walk(b, 'mara', 3, 1));
    expect(hint(play)).toBe('Mara is in its way now. The drill stops here and does not get to the barrel.');
    expect(find(play.battle, 'auger').intents).toEqual([{ attack: 'bore', aim: { dir: 1 } }]);
    const past = played(drill(['A.....o', '.......', '...M...']), 'mara');
    await past.send(walk(past.battle, 'mara', 4, 2));
    expect(hint(past)).not.toContain('drill');
  });

  it('says where the lamps count that one of them goes out now, and warns of that in every such battle', async () => {
    const lamps = (): Battle => {
      const b = scene(['.......', 'g..L...', '..M....', '......l'], { goal: { kind: 'lamps' } });
      declare(b, 'gaff', 'quill', { who: find(b, 'mara').id });
      return b;
    };
    const b = lamps();
    const lamp = b.props.find(({ x, y }) => x === 3 && y === 1);
    expect(lamp).toMatchObject({ kind: 'lamp', lit: true });
    const play = played(b, 'mara');
    await play.send(walk(b, 'mara', 4, 1));
    expect(hint(play)).toBe('Now a lamp goes out: Gaff hits it.');
    // By then everybody has read long ago that lamps can go out.
    const there = known(table(play.battle, 'mara'));
    there.explain();
    there.refresh();
    expect(hint(there)).not.toContain('A lamp stands on a red cell.');
    renew(there.battle, there.options.learned);
    there.explain();
    there.refresh();
    expect(hint(there)).toContain('A lamp stands on a red cell.');
  });
});

describe('what is told less often, or later', () => {
  it('what a lamp is good for is part of the question three times', async () => {
    const play = played(scene(['.......', '.lM....', '.......', '......s']), 'mara');
    const asked = (): string => play.describe({ do: 'kindle', id: 0, lamp: 0 }).text;
    const kindle: Command = { do: 'kindle', id: find(play.battle, 'mara').id, lamp: play.battle.props[0]!.id };
    const start = play.battle;
    for (let i = 0; i < 3; i++) {
      expect(asked()).toContain('Creatures in its light take full damage.');
      play.battle = start;
      await play.send(kindle);
    }
    expect(asked()).toBe('');
  });

  it('a great creature says what it does in its second half when that is near, once', () => {
    const b = scene(['U......', '.......', '.......', '...M...']);
    const foe = find(b, 'undertow');
    const with_ = (hp: number): Battle => ({ ...b, units: b.units.map((one) => (one === foe ? { ...one, hp } : one)) });
    expect(FOES.undertow.text).not.toContain('half');
    expect(furyNews(with_(27), with_(34))).toBeNull();
    expect(furyNews(with_(25), with_(27))).toBe('The Undertow: at half health it puts out every lamp, and from then on it strikes more often.');
    expect(furyNews(with_(20), with_(25))).toBeNull();
    const play = known(table(with_(34), 'mara'));
    play.point(find(play.battle, 'undertow'), null);
    expect(hint(play)).not.toContain('half health');
    play.tell();
    expect(hint(play)).toContain('At half health');
  });
});

describe('how many still come', () => {
  const b = (): Battle => ({ ...scene(['.......', '.M.....', '......s'], { goal: { kind: 'clear' } }), turn: 2, waves: { 1: ['shuck'], 3: ['shuck', 'burr'], 4: ['drudge'] } });

  it('counts the rings of this turn and what comes later', () => {
    const now = b();
    expect(stillToCome(now)?.n).toBe(3);
    now.marks = [{ x: 0, y: 0, foe: 'shuck' }, { x: 3, y: 0, foe: 'wheeze' }];
    expect(stillToCome(now)?.n).toBe(5);
    // Whoever stands on a ring keeps it shut.
    Object.assign(find(now, 'mara'), { x: 3, y: 0 });
    expect(stillToCome(now)?.n).toBe(4);
  });

  it('says at most while a wave is still due: a full board drops what does not fit', () => {
    const full: Battle = { ...scene(['.M.....', 'sssssss', 's......'], { goal: { kind: 'clear' } }), turn: 2, waves: { 3: ['shuck', 'shuck', 'shuck'] } };
    const said = stillToCome(full)!;
    expect(said).toEqual({ n: 3, atMost: true });
    const next = run(full, { do: 'end' }).battle;
    expect(next.marks.length).toBeLessThan(said.n);
    expect(stillToCome({ ...full, waves: {} })).toEqual({ n: 0, atMost: false });
    expect(stillToCome({ ...full, waves: {}, marks: [{ x: 3, y: 2, foe: 'shuck' }] })).toEqual({ n: 1, atMost: false });
  });

  it('leaves out what the sea takes first, but not what swims', () => {
    const now: Battle = { ...b(), waves: {}, flood: 1, marks: [{ x: 0, y: 2, foe: 'shuck' }, { x: 1, y: 2, foe: 'eel' }, { x: 0, y: 0, foe: 'shuck' }] };
    expect(stillToCome(now)?.n).toBe(2);
    const { events } = run(now, { do: 'end' });
    expect(events.filter(({ t }) => t === 'emerge')).toHaveLength(2);
  });

  it('knows of the one more that comes on Grim, and says no number where a Bloom calls', () => {
    expect(stillToCome({ ...b(), grim: true, fallen: ['rook', 'juno'] })?.n).toBe(5);
    const calling = scene(['.......', '.M.....', '......f'], { goal: { kind: 'clear' } });
    expect(stillToCome({ ...calling, waves: { 9: ['shuck'] } })).toBeNull();
  });
});
