import { step, type Cell } from '../src/core/grid';
import type { AttackId } from '../src/game/attacks';
import { run } from '../src/game/battle';
import { unitAt } from '../src/game/board';
import type { FoeKind, Kind } from '../src/game/kinds';
import { createBattle, FOE_LETTERS, recruit, type Fighter, type MissionMap } from '../src/game/setup';
import { CREW, PEOPLE } from '../src/game/kinds';
import type { Aim, Battle, Command, Event, Unit } from '../src/game/state';
import { unpack, type Luggage } from '../src/travel';

/** The game in a code, or null when it was refused. */
export const game = (text: string): Luggage | null => {
  const found = unpack(text);
  return typeof found === 'string' ? null : found.luggage;
};

/** Everyone with every attack. */
export const veterans = (): Fighter[] => PEOPLE.map((kind) => ({ ...recruit(kind), attacks: [...CREW[kind].attacks] }));

/** A battle where creatures have not declared anything, so a test decides what they do. */
export const scene = (map: string[], rest: Partial<MissionMap> = {}): Battle => {
  // Creatures move before the first turn. Putting them in afterwards keeps them where they are drawn.
  const battle = createBattle({ map: map.map((row) => [...row].map((letter) => (FOE_LETTERS[letter] ? '.' : letter)).join('')), goal: { kind: 'survive', turns: 99 }, ...rest }, veterans(), 1);
  const foes = createBattle({ map, goal: { kind: 'survive', turns: 99 } }, [], 1).units;
  const cells = map.flatMap((row, y) => [...row].flatMap((letter, x) => (FOE_LETTERS[letter] ? [{ x, y }] : [])));
  foes.forEach((foe, i) => battle.units.push({ ...foe, id: battle.nextId++, ...cells[i]!, intents: [], count: 0 }));
  battle.marks = [];
  return battle;
};

export const find = (b: Battle, kind: Kind): Unit => {
  const unit = b.units.find((one) => one.kind === kind);
  if (!unit) throw new Error(`No ${kind} here`);
  return unit;
};
export const has = (b: Battle, kind: Kind): boolean => b.units.some((unit) => unit.kind === kind);

export const play = (b: Battle, command: Command): Battle & { events: Event[] } => {
  const { battle, events } = run(b, command);
  if (events.length === 0) throw new Error(`Not allowed: ${JSON.stringify(command)}`);
  return Object.assign(battle, { events });
};
export const attack = (b: Battle, kind: Kind, id: AttackId, at: Cell) => play(b, { do: 'attack', id: find(b, kind).id, attack: id, at });
export const declare = (b: Battle, kind: FoeKind, id: AttackId, aim: Aim): Battle => {
  find(b, kind).intents = [{ attack: id, aim }];
  return b;
};
export const beside = (b: Battle, kind: Kind, dir: 0 | 1 | 2 | 3) => unitAt(b, step(find(b, kind), dir));
