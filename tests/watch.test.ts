import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { CREW_KINDS as EVERYBODY } from '../src/game/kinds';
import { createBattle, recruit } from '../src/game/setup';
import { find, scene } from './helpers';
import { allowed, dusk, floodIn, floodRow, seaDamage, heelIn, run } from '../src/game/battle';
import { GIFT_IDS, offer, type GiftId } from '../src/game/gifts';
import { createWatch, ROUGH, TIDE, waveFor } from '../src/game/watch';
import { attackOf, blockAt, distances, reachable, terrain } from '../src/game/board';
import { playBattle } from './bot';

/** Four go out at a time. */
const CREW_KINDS = EVERYBODY.slice(0, 4);

const watch = (map: string[]) => scene(map, { goal: { kind: 'watch' }, flood: 1 });

describe('the night watch', () => {
  it('always finds a place where people can get everywhere', () => {
    for (let seed = 0; seed < 150; seed++) {
      const battle = createBattle(createWatch(seed, CREW_KINDS), CREW_KINDS.map(recruit), seed);
      expect(battle.units.filter(({ side }) => side === 'crew')).toHaveLength(4);
      const [first] = battle.units;
      const far = distances(battle, first!, [first!]);
      battle.terrain.forEach((kind, i) => {
        const cell = { x: i % battle.w, y: Math.floor(i / battle.w) };
        if (terrain(battle, cell) === 'floor' && !blockAt(battle, cell)) expect(far[i], `seed ${seed}, ${kind} at ${cell.x},${cell.y}`).toBeLessThan(Infinity);
      });
      expect(battle.props.some(({ kind, lit }) => kind === 'lamp' && lit)).toBe(true);
    }
  });

  it('on the Petrel has a deck everybody can cross, and gaps in the rail on both sides', () => {
    for (let seed = 0; seed < 150; seed++) {
      const place = createWatch(seed, CREW_KINDS, true);
      expect(place).toMatchObject({ theme: 'deck', heel: ROUGH });
      expect(place.flood).toBeUndefined();
      const battle = createBattle(place, CREW_KINDS.map(recruit), seed);
      expect(battle.units.filter(({ side }) => side === 'crew')).toHaveLength(4);
      for (const x of [0, battle.w - 1]) expect(battle.terrain.filter((kind, i) => kind === 'water' && i % battle.w === x).length, `${seed}`).toBeGreaterThan(0);
      expect(battle.props.filter(({ kind }) => kind === 'barrel').length).toBeGreaterThanOrEqual(2);
    }
  });

  it('on the Petrel has gaps in the rail where the crew stands, but beside nobody', () => {
    for (let seed = 0; seed < 150; seed++) {
      const { units, terrain: ground, w, h } = createBattle(createWatch(seed, CREW_KINDS, true), CREW_KINDS.map(recruit), seed);
      const gaps = ground.flatMap((kind, i) => (kind === 'water' && i >= (h - 2) * w ? [{ x: i % w, y: Math.floor(i / w) }] : []));
      expect(new Set(gaps.map(({ x }) => x)), `${seed}`).toEqual(new Set([0, w - 1]));
      for (const one of units.filter(({ side }) => side === 'crew')) for (const gap of gaps) expect(Math.abs(gap.x - one.x) + Math.abs(gap.y - one.y), `${seed}`).toBeGreaterThan(1);
    }
  });

  it('on the Petrel tilts more and more often, always to the other side, and brings eels that nobody meets on land', () => {
    const tilts = Array.from({ length: 24 }, (_, i) => i + 1).flatMap((turn) => { const { turns, dir } = heelIn({ heel: ROUGH, turn }); return turns === 0 ? [[turn, dir]] : []; });
    const gaps = tilts.slice(1).map(([turn], i) => turn! - tilts[i]![0]!);
    expect(gaps).toEqual([...gaps].sort((one, two) => two - one));
    expect([gaps[0], gaps.at(-1)]).toEqual([3, 1]);
    for (const [i, [, dir]] of tilts.entries()) if (i > 0) expect(dir, `tilt ${i}`).not.toBe(tilts[i - 1]![1]);
    const seen = (sea: boolean) => new Set(Array.from({ length: 200 }, (_, seed) => waveFor(9, new Random(seed), sea)).flat());
    expect([seen(true).has('eel'), seen(true).has('ballast'), seen(false).has('eel'), seen(false).has('ballast')]).toEqual([true, true, false, false]);
  });

  it('gets harder and has quiet turns', () => {
    const size = (turn: number) => Array.from({ length: 50 }, (_, seed) => waveFor(turn, new Random(seed)).length).reduce((sum, count) => sum + count, 0) / 50;
    expect(size(5)).toBe(0);
    expect(size(1)).toBeLessThan(size(7));
    expect(size(12)).toBeGreaterThan(1.5);
  });

  it('begins at once, with nothing hidden behind the crew', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const b = createBattle(createWatch(seed, CREW_KINDS), CREW_KINDS.map(recruit), seed);
      expect(b.units.filter(({ side }) => side === 'foe'), `${seed}`).toHaveLength(2);
      for (const one of b.units.filter(({ side }) => side === 'crew')) expect(b.props.some(({ x, y }) => x === one.x && y === one.y - 1), `${seed}`).toBe(false);
    }
  });

  it('ends, and careful people last longer', () => {
    const last = (care: number) => [1, 2, 3].map((seed) => playBattle(createBattle(createWatch(seed, CREW_KINDS), CREW_KINDS.map(recruit), seed), { care, random: new Random(seed) }, 30).turns);
    const mean = (turns: number[]) => turns.reduce((sum, one) => sum + one, 0) / turns.length;
    // Even a little care is enough. Very careful play lasts longer still, but takes the bot much longer to work out.
    const careful = last(0.3);
    const careless = last(0.05);
    expect(mean(careful)).toBeGreaterThan(mean(careless));
    expect(mean(careless)).toBeGreaterThanOrEqual(4);
  });

  it('brings what lives further down once the night gets on', () => {
    const seen = (turn: number) => new Set(Array.from({ length: 200 }, (_, seed) => waveFor(turn, new Random(seed))).flat());
    for (const foe of ['murk', 'brood', 'tender'] as const) {
      expect(seen(1).has(foe)).toBe(false);
      expect(seen(9).has(foe)).toBe(true);
    }
    for (let seed = 0; seed < 200; seed++) expect(waveFor(12, new Random(seed)).filter((foe) => foe === 'tender').length).toBeLessThan(2);
  });

  it('gives the board to the sea, a row every few turns, and stops at the last one', () => {
    let b = createBattle(createWatch(3, CREW_KINDS), CREW_KINDS.map(recruit), 3);
    const rows: (number | null)[] = [];
    for (let turn = 1; turn < 45; turn++) {
      // Nobody can fall here: only the sea is looked at.
      b = { ...b, units: b.units.filter(({ side }) => side === 'crew').map((unit) => ({ ...unit, hp: 90, maxHp: 90 })), marks: [] };
      const [row, due] = [floodRow(b), floodIn(b) === 0];
      b = run(b, { do: 'end' }).battle;
      if (floodRow(b) !== row) {
        expect(due).toBe(true);
        rows.push(b.turn - 1);
      }
    }
    expect(rows).toEqual(Array.from({ length: b.h - 1 }, (_, i) => TIDE.from + i * TIDE.every));
    expect(floodRow(b)).toBeNull();
    expect(b.units).toHaveLength(4);
    expect(b.result).toBe('playing');
  });

  it('has the sea put nobody down between rocks and creatures, as long as there is a cell with a way out', () => {
    let [thrown, narrow] = [0, 0];
    for (let seed = 1; seed <= 60; seed++) {
      const start = createBattle(createWatch(seed, CREW_KINDS), CREW_KINDS.map(recruit), seed);
      const random = new Random(seed);
      const mara = start.units.find(({ kind }) => kind === 'mara')!;
      for (let row = start.h - 2; row > 1; row--) {
        const ground = start.terrain.map((kind, i) => (i >= (row + 1) * start.w ? 'water' as const : kind));
        const free = ground.flatMap((kind, i) => (kind === 'floor' && !blockAt(start, { x: i % start.w, y: Math.floor(i / start.w) }) ? [{ x: i % start.w, y: Math.floor(i / start.w) }] : []));
        // As late as that a place is full: every third cell has somebody on it.
        const foes = free.filter(() => random.chance(0.35)).map((cell, i) => ({ ...start.units.find(({ kind }) => kind === 'shuck')!, ...cell, id: 500 + i, intents: [] }));
        for (const stands of free.filter((cell) => cell.y === row && !foes.some(({ x, y }) => x === cell.x && y === cell.y))) {
          const b = { ...start, turn: TIDE.from, terrain: ground, marks: [], units: [{ ...mara, ...stands, hp: 9, maxHp: 9 }, ...foes] };
          const after = dusk(b);
          const one = after.units.find(({ kind }) => kind === 'mara');
          if (!one) continue;
          const room = (cell: { x: number; y: number }): number => reachable(after, { ...one, ...cell }, 3).length - 1;
          const dry = after.terrain.flatMap((kind, i) => { const cell = { x: i % after.w, y: Math.floor(i / after.w) }; return ['floor', 'brine', 'exit'].includes(kind) && !blockAt(after, cell) && !after.units.some(({ x, y, kind: who }) => who !== 'mara' && x === cell.x && y === cell.y) ? [{ room: room(cell), cost: seaDamage(after, stands, cell) }] : []; });
          const least = Math.min(...dry.map(({ cost }) => cost));
          const most = Math.max(...dry.filter(({ cost }) => cost === least).map(({ room: n }) => n));
          const cost = seaDamage(after, stands, one);
          thrown += 1;
          if (most < 3) narrow += 1;
          // A dearer cell only where no cheap one has a way out at all.
          if (most > 0) expect(cost, `seed ${seed}, from ${stands.x},${stands.y}`).toBe(least);
          if (cost === least) expect(room(one), `seed ${seed}, from ${stands.x},${stands.y}`).toBeGreaterThanOrEqual(Math.min(3, most));
        }
      }
    }
    expect(thrown).toBeGreaterThan(500);
    expect(narrow).toBeLessThan(thrown / 10);
  });

  it('never pays health for room, except to get somebody out of a hole who can stand it', () => {
    const put = (map: string[], hp: number) => {
      const b = watch(map);
      find(b, 'mara').hp = hp;
      const { x, y } = find(run(b, { do: 'end' }).battle, 'mara');
      return [x, y, hp - find(run(b, { do: 'end' }).battle, 'mara').hp];
    };
    // Little room on this side of the wall, much on the other.
    expect(put(['.......', '#######', '..#####', '..M....'], 9)).toEqual([1, 2, 2]);
    // No way out at all on this side.
    expect(put(['.......', '#######', '#.#####', '..M....'], 9)).toEqual([2, 0, 3]);
    expect(put(['.......', '#######', '#.#####', '..M....'], 3)).toEqual([1, 2, 2]);
  });

  it('hurries when only one person is left, but not before the tide', () => {
    const start = createBattle(createWatch(3, CREW_KINDS), CREW_KINDS.map(recruit), 3);
    const at = (turn: number, people: number) => floodIn({ ...start, turn, units: start.units.filter(({ side }) => side === 'crew').slice(0, people) });
    expect([at(5, 1), at(TIDE.from, 1), at(TIDE.from + 1, 1), at(TIDE.from + 2, 1)]).toEqual([TIDE.from - 5, 0, 0, 0]);
    expect([at(TIDE.from + 1, 2), at(TIDE.from + 2, 2)]).toEqual([2, 1]);
  });
});

describe('a quiet hour', () => {
  const night = (turn: number) => {
    const b = createBattle(createWatch(5, CREW_KINDS), CREW_KINDS.map(recruit), 5);
    return run({ ...b, turn, marks: [], units: b.units.filter(({ side }) => side === 'crew') }, { do: 'end' }).battle;
  };

  it('comes after every fifth turn, with three things to choose from', () => {
    expect(night(3).gifts).toEqual([]);
    const b = night(5);
    expect(b.gifts).toHaveLength(3);
    expect(night(5).gifts).toEqual(b.gifts);
    const taken = run(b, { do: 'gift', gift: b.gifts![0]! }).battle;
    expect(taken).toMatchObject({ gifts: [], taken: [b.gifts![0]] });
    // Only one, and only what was offered.
    expect(run(taken, { do: 'gift', gift: b.gifts![1]! }).events).toEqual([]);
    expect(allowed(b, { do: 'gift', gift: GIFT_IDS.find((id) => !b.gifts!.includes(id))! })).toBe(false);
  });

  it('does what it says', () => {
    const b = { ...night(5), gifts: [...GIFT_IDS] };
    const [mara] = b.units;
    mara!.hp = 1;
    mara!.charges.harpoon = 0;
    const after = (gift: GiftId) => run(b, { do: 'gift', gift }).battle.units[0]!;
    expect(after('soup').hp).toBe(5);
    expect(after('locker').charges.harpoon).toBe(3);
    expect(attackOf(after('edge'), 'hook').damage).toBe(3);
    expect(after('coats')).toMatchObject({ hp: 3, maxHp: mara!.maxHp + 2 });
    expect(after('boots').move).toBe(mara!.move + 1);
  });

  it('does not offer twice what lasts the whole night', () => {
    const b = night(5);
    for (let random = 0; random < 40; random++) expect(offer({ ...b, random, taken: ['edge', 'boots'] }).filter((id) => id === 'edge' || id === 'boots')).toEqual([]);
    expect(offer({ ...b, taken: ['edge', 'boots', 'coats'] })).toEqual(['soup', 'locker']);
  });

  it('always has soup for whoever has less than half of their health, and three things all the same', () => {
    const b = night(5);
    const [one] = b.units.filter(({ side }) => side === 'crew');
    const offers = (hp: number): GiftId[][] => {
      one!.hp = hp;
      return Array.from({ length: 40 }, (_, random) => offer({ ...b, random }));
    };
    const [half, less] = [offers(Math.ceil(one!.maxHp / 2)), offers(Math.ceil(one!.maxHp / 2) - 1)];
    expect(half.some((ids) => !ids.includes('soup'))).toBe(true);
    expect(less.every((ids) => ids.includes('soup') && ids.length === 3)).toBe(true);
    // Nothing else changes: whoever was offered soup anyway sees the same as before.
    less.forEach((ids, i) => { if (half[i]!.includes('soup')) expect(ids).toEqual(half[i]); });
  });
});
