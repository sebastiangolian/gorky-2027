import { describe, expect, it } from 'vitest';
import type { AttackId } from '../src/game/attacks';
import { attackOf, unitById } from '../src/game/board';
import { run } from '../src/game/battle';
import type { Kind } from '../src/game/kinds';
import type { Battle, Unit } from '../src/game/state';
import { bestPlace, bestStrike, noRoom, sparedText, throughBrine, why, whyNot, wouldKill } from '../src/reach';
import { find, scene } from './helpers';
import { table } from './table';
import { dareById, taken } from '../src/game/dares';

/** Somebody with these attacks, with a lamp in the corner for the board and full light on the creature. */
const board = (map: string[], change: (b: Battle) => void = () => {}): Battle => {
  const b = scene(map);
  const { x, y } = find(b, 'shuck');
  b.glows.push({ x, y, turns: 9 });
  change(b);
  return b;
};
const best = (b: Battle, who: Kind): AttackId | undefined => bestStrike(b, find(b, who), find(b, 'shuck'))?.attack;
const change = (who: Kind, some: Partial<Unit>) => (b: Battle): void => void Object.assign(find(b, who), some);

describe('the attack that a tap on a creature means', () => {
  it('is the one that kills', () => {
    // The gun takes 2 of 3, the welder all of it.
    expect(best(board(['Rs']), 'rook')).toBe('arc');
    // Both do, so the use of the welder is kept.
    expect(best(board(['Rs'], change('shuck', { hp: 2 })), 'rook')).toBe('rivet');
    // The flare burns for 1, the knife cuts for 2.
    expect(best(board(['Js'], change('shuck', { hp: 2 })), 'juno')).toBe('knife');
  });

  it('is the free one that costs it most, if none kills, and one with few uses only where no free one does anything', () => {
    // The welder would take 3 and the gun takes 2, but it was the last charge.
    expect(best(board(['Rs'], (b) => { change('shuck', { hp: 5, maxHp: 5 })(b); find(b, 'rook').charges.arc = 1; }), 'rook')).toBe('rivet');
    expect(best(board(['Js'], change('shuck', { hp: 5, maxHp: 5 })), 'juno')).toBe('knife');
    expect(best(board(['J..s'], change('shuck', { hp: 5, maxHp: 5 })), 'juno')).toBe('flare');
    expect(best(board(['R..s'], change('shuck', { hp: 5, maxHp: 5 })), 'rook')).toBe('rivet');
  });

  it('spends no use where a free one does the same', () => {
    expect(best(board(['Rs'], change('shuck', { hp: 2 })), 'rook')).toBe('rivet');
    // Boat hook, harpoon and anchor all take 2.
    for (const hp of [2, 5]) expect(best(board(['Ms.'], change('shuck', { hp, maxHp: 5 })), 'mara')).toBe('hook');
  });

  it('spends none that is not there, and is none at all where nothing reaches', () => {
    expect(best(board(['Rs'], (b) => { find(b, 'rook').charges.arc = 0; }), 'rook')).toBe('rivet');
    expect(best(board(['R......s']), 'rook')).toBeUndefined();
  });

  it('hurts a friend only if nothing else gets there', () => {
    // Brine carries the welder to Mara.
    const wet = (b: Battle): void => void (b.terrain = b.terrain.map((kind, i) => (i > 0 && i < 3 ? 'brine' : kind)));
    expect(best(board(['RsM'], wet), 'rook')).toBe('rivet');
    expect(best(board(['RsM'], (b) => { wet(b); find(b, 'rook').attacks = ['arc']; }), 'rook')).toBe('arc');
  });

  it('says why a stronger one that costs nothing was passed over: a Burr blows up among friends', () => {
    // The knife would kill it, and that would hurt Juno and Mara.
    const b = scene(['.M.', '.bJ', '...']);
    const [juno, burr] = [find(b, 'juno'), find(b, 'burr')];
    b.glows.push({ x: 1, y: 1, turns: 9 });
    Object.assign(burr, { hp: 3, maxHp: 3 });
    juno.mods = { knife: { damage: 3 }, flare: { damage: 2 } };
    expect(bestStrike(b, juno, burr)?.attack).toBe('flare');
    expect(sparedText(b, juno, burr)).toBe('Dive knife would also hurt your own side.');
    // Nobody is hurt by a knife that does not kill it, so it is the knife and there is nothing to say.
    burr.hp = 5;
    expect(bestStrike(b, juno, burr)?.attack).toBe('knife');
    expect(sparedText(b, juno, burr)).toBe('');
  });
});

describe('a blow that runs through brine', () => {
  /** Everything drawn as a comma is brine. */
  const pool = (map: string[], brine: string[]): Battle => {
    const b = scene(map);
    b.terrain = b.terrain.map((kind, i) => (brine[Math.floor(i / b.w)]![i % b.w] === ',' ? 'brine' : kind));
    return b;
  };
  const aim = (b: Battle, attack: AttackId = 'arc') => bestPlace(b, find(b, 'rook'), attack, find(b, 'shuck'))?.at;

  it('is aimed at the pool when somebody means a creature that stands in it', () => {
    const b = pool(['R...s'], ['.,,,,']);
    expect(aim(b)).toEqual({ x: 1, y: 0 });
    const blow = { do: 'attack', id: find(b, 'rook').id, attack: 'arc', at: { x: 1, y: 0 } } as const;
    expect(find(run(b, blow).battle, 'shuck').hp).toBeLessThan(3);
    expect([...throughBrine(b, find(b, 'rook'), 'arc').keys()]).toEqual([find(b, 'shuck').id]);
    // Without another attack that gets there it is also what a tap means, and nobody says that it is out of reach.
    find(b, 'rook').attacks = ['arc'];
    expect(bestStrike(b, find(b, 'rook'), find(b, 'shuck'))).toEqual(blow);
    expect(whyNot(b, find(b, 'rook'), find(b, 'shuck'))).toBe('');
  });

  it('does not get to another pool, to dry ground or without a charge, and no other attack runs through brine', () => {
    for (const brine of ['.,.,,', '.,,,.', '..,,,']) expect(aim(pool(['R...s'], [brine])), brine).toBeUndefined();
    const empty = pool(['R...s'], ['.,,,,']);
    find(empty, 'rook').charges.arc = 0;
    expect(aim(empty)).toBeUndefined();
    expect(throughBrine(empty, find(empty, 'rook'), 'arc').size).toBe(0);
    expect(aim(pool(['.....', 'R....', '....s'], ['.....', ',,,,,', '....,']), 'rivet')).toBeUndefined();
  });

  it('is not aimed at a barrel to get at a creature that stands beside that', () => {
    const b = pool(['Ro.....', '.s.....'], ['.,.....', '.......']);
    expect(aim(b)).toBeUndefined();
    expect(throughBrine(b, find(b, 'rook'), 'arc').size).toBe(0);
  });

  it('is aimed at the creature itself where that costs it as much', () => {
    const b = pool(['.....', 'Rs...', '.....'], [',,...', ',,...', ',,...']);
    expect(aim(b)).toEqual({ x: 1, y: 1 });
    expect(throughBrine(b, find(b, 'rook'), 'arc').size).toBe(0);
  });

  it('is what kills where the free one does not, and is passed over where it hurts a friend', () => {
    const b = pool(['R...s'], ['.,,,,']);
    b.glows.push({ x: 4, y: 0, turns: 9 });
    expect(bestStrike(b, find(b, 'rook'), find(b, 'shuck'))?.attack).toBe('arc');
    const shared = pool(['R...s', '...M.'], ['.,,,,', '...,.']);
    shared.glows.push({ x: 4, y: 0, turns: 9 });
    expect(bestStrike(shared, find(shared, 'rook'), find(shared, 'shuck'))?.attack).toBe('rivet');
    expect(aim(shared)).toEqual({ x: 1, y: 0 });
  });
});

describe('what would kill', () => {
  const instead = (b: Battle, who: Kind, attack: AttackId): AttackId | null => wouldKill(b, { do: 'attack', id: find(b, who).id, attack, at: { x: find(b, 'shuck').x, y: find(b, 'shuck').y } });

  it('is said of another attack that is left and hurts no friend', () => {
    expect(instead(board(['Rs']), 'rook', 'rivet')).toBe('arc');
    expect(instead(board(['Rs']), 'rook', 'arc')).toBeNull();
    expect(instead(board(['Rs'], (b) => { find(b, 'rook').charges.arc = 0; }), 'rook', 'rivet')).toBeNull();
    expect(instead(board(['R.s']), 'rook', 'rivet')).toBeNull();
    expect(instead(board(['Rs'], change('shuck', { hp: 2 })), 'rook', 'rivet')).toBeNull();
    expect(instead(board(['RsM'], (b) => { b.terrain = b.terrain.map((kind, i) => (i > 0 && i < 3 ? 'brine' : kind)); }), 'rook', 'rivet')).toBeNull();
  });

  it('is right', () => {
    const b = board(['Rs']);
    const other = instead(b, 'rook', 'rivet')!;
    const { battle } = run(b, { do: 'attack', id: find(b, 'rook').id, attack: other, at: { x: 1, y: 0 } });
    expect(unitById(battle, find(b, 'shuck').id)).toBeUndefined();
  });

  it('is not said where several are hit at once and nobody knows which one is meant', () => {
    const b = board(['.....', '.sM..', '..s..', '.....'], change('mara', { charges: { anchor: 1 } }));
    for (const one of b.units) if (one.side === 'foe') one.hp = 3;
    Object.assign(find(b, 'mara').mods, { hook: { damage: 3 } });
    expect(instead(b, 'mara', 'anchor')).toBeNull();
    b.units.pop();
    expect(instead(b, 'mara', 'anchor')).toBe('hook');
  });
});

describe('what would put out a lamp or lose the dare', () => {
  /** A Burr that the rivet gun kills: it blows up, and the lamp beside it goes out. The flare only burns it. */
  const lampside = (): Battle => {
    const b = scene(['...L', 'R..b', '....']);
    b.glows.push({ x: 3, y: 1, turns: 9 });
    return b;
  };

  it('is not advised where the kill puts out a lamp', () => {
    const b = lampside();
    const [rook, burr] = [find(b, 'rook'), find(b, 'burr')];
    rook.attacks = ['flare', 'rivet'];
    rook.charges = { flare: 3 };
    const at = { x: burr.x, y: burr.y };
    expect(run(b, { do: 'attack', id: rook.id, attack: 'rivet', at }).battle.props.find(({ kind }) => kind === 'lamp')!.lit).toBe(false);
    expect(wouldKill(b, { do: 'attack', id: rook.id, attack: 'flare', at })).toBeNull();
    // A tap still means the one that kills: a lamp can be lit again, and the creature may be about to fell somebody.
    expect(bestStrike(b, rook, burr)?.attack).toBe('rivet');
    // Where the lamps are what one has come for, it means the one that leaves them burning.
    b.goal = { kind: 'lamps' };
    expect(bestStrike(b, rook, burr)?.attack).toBe('flare');
    b.goal = { kind: 'clear' };
    // Without the lamp it is the one that kills, and that is said.
    b.props = [];
    expect(bestStrike(b, rook, burr)?.attack).toBe('rivet');
    expect(wouldKill(b, { do: 'attack', id: rook.id, attack: 'flare', at })).toBe('rivet');
  });

  it('is not advised where the kill loses the dare', () => {
    // The last creature: whoever kills it wins, and it is Mara who has to.
    const b = board(['Rs'], (b) => { b.goal = { kind: 'clear' }; });
    const at = { x: 1, y: 0 };
    const rivet = { do: 'attack', id: find(b, 'rook').id, attack: 'rivet', at } as const;
    expect(wouldKill(b, rivet)).toBe('arc');
    b.dare = taken(dareById('cottage-last')!);
    expect(wouldKill(b, rivet)).toBeNull();
    expect(bestStrike(b, find(b, 'rook'), find(b, 'shuck'))?.attack).toBe('rivet');
  });
});

describe('why a creature cannot be hit', () => {
  const said = (map: string[], who: Kind, attack: AttackId, some: (b: Battle) => void = () => {}): string => {
    const b = board(map, some);
    return why(b, find(b, who), attack, find(b, 'shuck'));
  };
  const prop = (kind: 'lamp' | 'barrel' | 'pump' | 'bell' | 'engine' | 'stove') => (b: Battle): void => void b.props.push({ id: 900, kind, x: 2, y: 0, lit: false });

  it.each([
    [['M.s'], 'mara', 'hook', 'Boat hook only hits the next cell.'],
    [['M.s'], 'mara', 'anchor', 'Anchor swing only hits the next cell.'],
    [['J.....s'], 'juno', 'flare', 'Flare flies 4 cells.'],
    [['M....', '...s.'], 'mara', 'harpoon', 'Harpoon flies in a straight line only.'],
    [['R.....s'], 'rook', 'rivet', 'Rivet gun reaches 4 cells.'],
    [['M.R.s'], 'mara', 'harpoon', 'Rook is in the way.'],
    [['M.#.s'], 'mara', 'harpoon', 'There is a wall in the way.'],
    [['Rs.'], 'rook', 'worklamp', 'Work lamp needs an empty cell.'],
    [['R.s'], 'rook', 'worklamp', 'Work lamp only hits the next cell.'],
    [['Ds.'], 'edda', 'keg', 'Powder keg needs an empty cell.'],
    [['Js.'], 'juno', 'patch', 'Patch up is only for friends.'],
  ] as const)('%j, %s with %s: %s', (map, who, attack, text) => {
    expect(said([...map], who, attack)).toBe(text);
  });

  it.each([['lamp', 'A lamp is in the way.'], ['barrel', 'A barrel is in the way.'], ['pump', 'The pump is in the way.'], ['bell', 'The bell is in the way.'], ['engine', 'The engine is in the way.'], ['stove', 'The stove is in the way.']] as const)('something between them: %s', (kind, text) => {
    expect(said(['M...s'], 'mara', 'harpoon', prop(kind))).toBe(text);
  });

  it('has an answer for everybody, wherever they stand, exactly when nothing gets there', () => {
    let [hit, missed] = [0, 0];
    for (const [who, letter] of [['mara', 'M'], ['rook', 'R'], ['juno', 'J'], ['hessel', 'H'], ['edda', 'D'], ['tam', 'B']] as const) for (let x = 0; x < 7; x++) for (let y = 0; y < 4; y++) for (const acted of [false, true]) {
      if (x === 3 && y === 1) continue;
      const b = board(['.......', '...s...', '.......', '.......'], (b) => { b.units.push({ ...find(scene([letter]), who), id: 800, x, y, acted }); });
      const [unit, foe] = [find(b, who), find(b, 'shuck')];
      const reaches = !acted && unit.attacks.some((id) => attackOf(unit, id).damage > 0) && bestStrike(b, unit, foe) !== null;
      const text = whyNot(b, unit, foe);
      expect(text === '', `${who} at ${x},${y}: ${text}`).toBe(reaches);
      if (reaches) hit += 1;
      else missed += 1;
    }
    expect(Math.min(hit, missed)).toBeGreaterThan(20);
  });
});

describe('a barrel or a lamp that cannot stand there', () => {
  const said = (map: string[], x: number, y: number, change: (b: Battle) => void = () => {}): string | undefined => {
    const b = scene(map);
    change(b);
    return noRoom(b, find(b, 'edda'), 'keg', { x, y })?.text;
  };

  it('says why, and nothing where it can', () => {
    const room = ['.......', '.D.....', '.......'];
    expect(said(room, 2, 1)).toBeUndefined();
    expect(said(room, 5, 1)).toBe('Only onto a cell right beside whoever puts it down.');
    expect(said(['.E.....', '.D.....', '.......'], 1, 0)).toBe('The way out has to stay free.');
    // Between two walls there is only one way, and a lamp between them has only one free side.
    expect(said(['...#...', '.D.....', '...#...'], 2, 1)).toBe('Not here: it would shut the only way through.');
    expect(said(['.......', '.D.....', '...#...'], 2, 1)).toBeUndefined();
    expect(said(['###l###', '..D....', '.......'], 3, 1)).toBe('Not here: nobody could get to the lamp any more.');
    // What stands there already has a text of its own.
    expect(said(['###l###', '...D...'], 3, 0)).toBeUndefined();
  });

  it('is the reason in the panel, whoever has walked already, and the barrel stays in hand', () => {
    const b = scene(['.E.....', '.D.....', '.......', '.....s.']);
    const edda = find(b, 'edda');
    Object.assign(edda, { moved: true, attacks: ['keg'], charges: { keg: 2 } });
    const play = table(b, 'edda');
    for (const [x, y, text] of [[1, 0, 'The way out has to stay free.'], [4, 1, 'Only onto a cell right beside whoever puts it down.']] as const) {
      play.choose('keg');
      play.point({ x, y }, null);
      expect(play.shown.hint!.text).toBe(text);
      expect(play.attack).toBe('keg');
      play.settle();
    }
    expect(play.log.filter((what) => what === 'move' || what === 'attack')).toEqual([]);
  });
});
