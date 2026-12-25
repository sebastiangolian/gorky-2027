import type { Theme } from '../render/themes';
import { walk } from '../core/grid';
import { Random } from '../core/random';
import { blockAt, cellOf, distances, terrain } from './board';
import { recruit, createBattle, type MissionMap } from './setup';
import { isQuiet } from './gifts';
import type { CrewKind, FoeKind } from './kinds';

/** The night watch: a different place every time, and creatures that never stop coming. */

const COST: readonly (readonly [FoeKind, number, number])[] = [
  // Creature, what it costs, and the first turn it may come.
  ['shuck', 1, 1], ['wheeze', 1.5, 2], ['burr', 1.5, 3], ['wickeater', 1.5, 3], ['drudge', 2.5, 4], ['brood', 3, 6], ['gaff', 2.5, 5], ['angler', 2.5, 6], ['tender', 2, 7], ['murk', 2.5, 7], ['hullback', 4, 8],
];

/** The watch begins as if some turns had gone by. */
const EARLY = 3;

/** After this turn the sea starts to take the board, a row every few turns, so that no watch goes on for ever. */
export const TIDE = { from: 11, every: 3 };

/** Who comes up at the end of a turn. A quiet turn now and then lets people breathe. */
export const waveFor = (turn: number, random: Random): FoeKind[] => {
  if (isQuiet(turn)) return [];
  // The first hours are not for warming up.
  const night = turn + EARLY;
  let budget = 3 + night * 0.9;
  const wave: FoeKind[] = [];
  while (wave.length < 5) {
    // One creature that mends is enough, and late at night there is no room left for the smallest ones.
    const able = COST.filter(([foe, cost, first]) => cost <= budget && first <= night && !(foe === 'tender' && wave.includes(foe)));
    if (able.length === 0) break;
    const big = able.filter(([, cost]) => cost * (5 - wave.length) >= budget * 0.6);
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

export interface Watch extends MissionMap {
  theme: Theme;
}

/** A place where everybody can get everywhere. */
export const createWatch = (seed: number, crew: readonly CrewKind[]): Watch => {
  for (let round = 0; ; round++) {
    const random = Random.for(seed, round);
    const watch: Watch = { map: draw(random, crew), goal: { kind: 'watch' }, flood: TIDE.from, theme: random.pick(THEMES) };
    const battle = createBattle(watch, crew.map(recruit), seed);
    const start = battle.units.find((unit) => unit.side === 'crew')!;
    const far = distances(battle, start, [start]);
    const open = battle.terrain.map((_, i) => cellOf(battle, i)).filter((cell) => ['floor', 'brine'].includes(terrain(battle, cell)) && !blockAt(battle, cell));
    const fair = open.every((cell) => far[cell.y * battle.w + cell.x]! < Infinity) && battle.gates.length >= 5 && battle.gates.every((gate) => walk(gate, start) >= 3);
    if (fair || round > 200) return watch;
  }
};
