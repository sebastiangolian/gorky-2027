import type { Theme } from '../render/themes';
import { walk } from '../core/grid';
import { Random } from '../core/random';
import { blockAt, cellOf, distances, terrain } from './board';
import { recruit, createBattle, type MissionMap } from './setup';
import { isQuiet } from './gifts';
import type { CrewKind, FoeKind } from './kinds';
import type { Heel } from './state';

/** The night watch: a different place every time, and creatures that never stop coming. */

const COST: readonly (readonly [FoeKind, number, number])[] = [
  // Creature, what it costs, and the first turn it may come.
  ['shuck', 1, 1], ['wheeze', 1.5, 2], ['burr', 1.5, 3], ['wickeater', 1.5, 3], ['drudge', 2.5, 4], ['brood', 3, 6], ['gaff', 2.5, 5], ['angler', 2.5, 6], ['tender', 2, 7], ['murk', 2.5, 7], ['hullback', 4, 8],
];

/** On a ship there is more in the water. */
const AT_SEA: typeof COST = [...COST, ['eel', 1.5, 1], ['ballast', 3, 6]];

/** The watch begins as if some turns had gone by. */
const EARLY = 3;

/** After this turn the sea starts to take the board, a row every few turns, so that no watch goes on for ever. */
export const TIDE = { from: 11, every: 3 };

/** Who comes up at the end of a turn. A quiet turn now and then lets people breathe. */
export const waveFor = (turn: number, random: Random, sea = false): FoeKind[] => {
  if (isQuiet(turn)) return [];
  // The first hours are not for warming up.
  const night = turn + EARLY;
  // The open rail does some of the work on a ship.
  let budget = sea ? 4 + night * 1.1 : 3 + night * 0.9;
  const wave: FoeKind[] = [];
  const most = sea ? 6 : 5;
  while (wave.length < most) {
    // One creature that mends is enough, and late at night there is no room left for the smallest ones.
    const able = (sea ? AT_SEA : COST).filter(([foe, cost, first]) => cost <= budget && first <= night && !(foe === 'tender' && wave.includes(foe)));
    if (able.length === 0) break;
    const big = able.filter(([, cost]) => cost * (most - wave.length) >= budget * 0.6);
    const [foe, cost] = random.pick(big.length > 0 ? big : able);
    wave.push(foe);
    budget -= cost;
  }
  return wave;
};

const THEMES: readonly Theme[] = ['pier', 'town', 'works', 'chapel', 'mine', 'tower', 'ebb', 'rig'];
const START: Record<CrewKind, string> = { mara: 'M', rook: 'R', juno: 'J', hessel: 'H', edda: 'D', tam: 'B' };
const W = 7;
const H = 9;

const draw = (random: Random, crew: readonly CrewKind[]): string[] => {
  const cells = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  const put = (letter: string, count: number, from = 1, to = H - 3): void => {
    for (let tries = 0; count > 0 && tries < 60; tries++) {
      const x = random.int(0, W - 1);
      const y = random.int(from, to);
      if (cells[y]![x] !== '.') continue;
      cells[y]![x] = letter;
      count -= 1;
    }
  };
  // The sea bites into the sides.
  for (const x of [0, W - 1]) {
    const from = random.int(1, 5);
    const long = random.int(0, 3);
    for (let y = from; y < Math.min(H - 2, from + long); y++) cells[y]![x] = '~';
  }
  put('#', random.int(1, 3), 2, 5);
  // Nothing right behind the backs of the crew, where it could not be seen.
  put('%', random.int(2, 4), 1, 5);
  put('^', random.int(1, 3), 1, 5);
  put('L', 1, 3, 5);
  put('l', random.int(1, 2), 1, 5);
  put('o', random.int(1, 3), 1, 5);
  put('$', 1, 1, 5);
  put('*', 6, 0, 5);
  // Two are there already: a watch is short, and nobody should have to wait for it to begin.
  put('s', 2, 0, 2);
  crew.forEach((kind, i) => (cells[H - 2]![Math.floor((W - crew.length) / 2) + i] = START[kind]));
  return cells.map((row) => row.join(''));
};

/** The deck of the Petrel: gaps in the rail on both sides, hatches at the stern, and more that is round. */
const drawDeck = (random: Random, crew: readonly CrewKind[]): string[] => {
  const cells = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  const put = (letter: string, count: number, from: number, to: number, xs: readonly [number, number] = [0, W - 1]): void => {
    for (let tries = 0; count > 0 && tries < 60; tries++) {
      const x = random.int(...xs);
      const y = random.int(from, to);
      if (cells[y]![x] !== '.') continue;
      cells[y]![x] = letter;
      count -= 1;
    }
  };
  for (const x of [1, 2, 4, 5]) if (random.chance(0.75)) cells[0]![x] = '#';
  cells[0]![3] = '*';
  // Here the rail is missing. Eels come up there as well.
  for (const x of [0, W - 1]) for (const [from, to] of [[1, 3], [4, 6]] as const) cells[random.int(from, to)]![x] = '+';
  // Crates in the middle are what people hold on to.
  put('%', random.int(3, 4), 2, 6, [1, W - 2]);
  put('L', 1, 3, 5, [2, W - 3]);
  put('l', 1, 1, 6, [1, W - 2]);
  put('o', random.int(3, 4), 1, 6);
  put('$', 1, 1, 5);
  put('*', 4, 1, 5);
  put('s', 2, 1, 2);
  crew.forEach((kind, i) => (cells[H - 1]![Math.floor((W - crew.length) / 2) + i] = START[kind]));
  // Where the crew stands the rail has gaps too, one on each side and none beside anybody. Nothing comes up there.
  cells[H - 2]![0] = '~';
  cells[random.int(H - 2, H - 1)]![W - 1] = '~';
  return cells.map((row) => row.join(''));
};

/** Nothing takes the Petrel under, but the sea gets rougher, so that this watch does not go on for ever either. */
export const ROUGH: Heel = { every: 3, to: 1, rises: 6 };

export interface Watch extends MissionMap {
  theme: Theme;
}

/** A place where everybody can get everywhere. */
export const createWatch = (seed: number, crew: readonly CrewKind[], sea = false): Watch => {
  for (let round = 0; ; round++) {
    const random = Random.for(seed, round);
    const watch: Watch = sea ? { map: drawDeck(random, crew), goal: { kind: 'watch' }, heel: ROUGH, theme: 'deck' } : { map: draw(random, crew), goal: { kind: 'watch' }, flood: TIDE.from, theme: random.pick(THEMES) };
    const battle = createBattle(watch, crew.map(recruit), seed);
    const start = battle.units.find((unit) => unit.side === 'crew')!;
    const far = distances(battle, start, [start]);
    const open = battle.terrain.map((_, i) => cellOf(battle, i)).filter((cell) => ['floor', 'brine'].includes(terrain(battle, cell)) && !blockAt(battle, cell));
    const fair = open.every((cell) => far[cell.y * battle.w + cell.x]! < Infinity) && battle.gates.length >= 5 && battle.gates.every((gate) => walk(gate, start) >= 3);
    if (fair || round > 200) return watch;
  }
};
