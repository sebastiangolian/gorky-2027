import type { AttackId } from './attacks';
import { attackOf } from './board';
import { createFoe, open } from './battle';
import type { Difficulty } from './campaign';
import { loosened } from './helps';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind, type WardKind } from './kinds';
import type { AidKind, Battle, Goal, Heel, Terrain, Unit } from './state';

/** A map is drawn with one letter per cell. */
const GROUND: Record<string, Terrain> = { '#': 'wall', '%': 'rubble', '~': 'water', ',': 'brine', '^': 'spikes', c: 'crystal', E: 'exit', '=': 'raft', '+': 'water', K: 'water' };
export const FOE_LETTERS: Record<string, FoeKind> = {
  s: 'shuck', w: 'wheeze', d: 'drudge', k: 'wickeater', a: 'angler', g: 'gaff', b: 'burr', h: 'hullback', f: 'bloom', T: 'toll', C: 'choir', U: 'undertow', m: 'murk', r: 'brood', t: 'tender', A: 'auger', e: 'eel', q: 'ballast', K: 'wake',
};
/** Whoever is hurt gets some health back from these. */
const AID_LETTERS: Record<string, AidKind> = { x: 'medicine', y: 'basket', z: 'teapot' };
const CREW_LETTERS: Record<string, CrewKind> = { M: 'mara', R: 'rook', J: 'juno', H: 'hessel', D: 'edda', B: 'tam' };

/** What is different on the middle setting, for whoever has come far enough to read the board. Turns, chests and lamps stay what they are, and so do ways, except that a wall can make one narrower. */
export interface Twist {
  /** Creatures that stand there as well, or in the place of another one, by the letters of the map. One can have more health than others of its kind. A wall stands on what is ground elsewhere. */
  cells?: readonly (readonly [x: number, y: number, letter: string, more?: number])[];
  /** What comes up in these turns instead. Nothing at all is an empty list. */
  waves?: Record<number, FoeKind[]>;
  /** Whatever comes up in these turns has so much more health. */
  crust?: Record<number, number>;
  /** The great creature strikes once more from half health down. */
  fierce?: true;
}

export interface MissionMap {
  map: readonly string[];
  goal: Goal;
  waves?: Record<number, FoeKind[]>;
  /** Who comes as well on the hardest setting. */
  grimmer?: Record<number, FoeKind[]>;
  /** Only from the ninth mission on: before that people are still learning. */
  steady?: Twist;
  flood?: number;
  heel?: Heel;
  /** What stands on the letter W and has to be kept whole. */
  ward?: WardKind;
  /** What waits here because the crew was somewhere else before, by id. It is on the map already, see `helped`. */
  helps?: readonly string[];
  /** With fewer creatures than this on the board, those that call go on calling. Otherwise it is the number of their kind. */
  calling?: number;
}

/** A person as they go into a mission, with everything gathered on the way. */
export interface Fighter {
  kind: CrewKind;
  hp: number;
  maxHp: number;
  move: number;
  attacks: AttackId[];
  mods: Unit['mods'];
  /** Does not slide on a tilting deck. */
  grip?: boolean;
}

export const recruit = (kind: CrewKind): Fighter => {
  const { hp, move, attacks } = CREW[kind];
  return { kind, hp, maxHp: hp, move, attacks: [attacks[0], attacks[1]], mods: {} };
};

const together = (one: Record<number, FoeKind[]> = {}, two: Record<number, FoeKind[]> = {}): Record<number, FoeKind[]> =>
  Object.fromEntries([...new Set([...Object.keys(one), ...Object.keys(two)])].map((turn) => [turn, [...(one[Number(turn)] ?? []), ...(two[Number(turn)] ?? [])]]));

/** The mission as it is on this setting: who stands on the map, and who comes up when. */
export const onLevel = <M extends MissionMap>(mission: M, level: Difficulty): M => {
  if (level === 'grim') return { ...mission, waves: together(mission.waves, mission.grimmer) };
  const { cells = [], waves = {} } = (level === 'steady' && mission.steady) || {};
  return {
    ...mission, map: mission.map.map((row, y) => [...row].map((letter, x) => cells.find((cell) => cell[0] === x && cell[1] === y)?.[2] ?? letter).join('')),
    // A turn in which nobody comes is left out, or a mission that is over when nobody is left would wait for it.
    waves: Object.fromEntries(Object.entries({ ...mission.waves, ...waves }).filter(([, wave]) => wave.length > 0)),
  };
};

/**
 * How much more health than usual a kind has on this setting, where it has the same on every board that it comes up on. Where some
 * have more and some do not, the usual number holds.
 */
export const thicker = (missions: readonly MissionMap[], kind: FoeKind, level: Difficulty): number => {
  const found = new Set<number>();
  for (const mission of missions) {
    const { map, waves = {} } = onLevel(mission, level);
    const { cells = [], crust = {} } = (level === 'steady' && mission.steady) || {};
    map.forEach((row, y) => [...row].forEach((letter, x) => {
      const there = FOE_LETTERS[letter];
      if (there === kind) found.add(cells.find((cell) => cell[0] === x && cell[1] === y)?.[3] ?? 0);
      if (there && FOES[there].splits?.kind === kind) found.add(0);
    }));
    for (const [turn, wave] of Object.entries(waves)) {
      if (wave.includes(kind)) found.add(crust[Number(turn)] ?? 0);
      if (wave.some((one) => FOES[one].splits?.kind === kind)) found.add(0);
    }
  }
  const [more = 0] = found;
  return found.size === 1 ? more : 0;
};

/**
 * How much more than usual what is guarded can take. On Calm it is sturdier, as people are. On the hardest setting every blow is
 * heavier, and there are more of them.
 */
const WARD_HP: Record<Difficulty, number> = { calm: 3, steady: 0, grim: 3 };

export const createBattle = (usual: MissionMap, crew: Fighter[], seed: number, level: Difficulty = 'steady'): Battle => {
  const mission = onLevel(usual, level);
  const grim = level === 'grim';
  const { cells = [], crust, fierce } = (level === 'steady' && mission.steady) || {};
  const h = mission.map.length;
  const w = mission.map[0]!.length;
  const battle: Battle = {
    w, h, terrain: [], units: [], props: [], glows: [], fire: Array<number>(w * h).fill(0), marks: [], waves: mission.waves ?? {}, gates: [],
    goal: mission.goal, flood: mission.flood ?? null, turn: 1, result: 'playing', salvage: 0, crates: 0, fallen: [], random: seed, nextId: 1, grim, ...(mission.heel ? { heel: mission.heel } : {}), ...(mission.helps ? { helps: mission.helps } : {}), ...(crust ? { crust } : {}), ...(mission.calling ? { calling: mission.calling } : {}),
  };
  mission.map.forEach((row, y) => {
    if (row.length !== w) throw new Error(`Row ${y} is ${row.length} cells wide instead of ${w}`);
    [...row].forEach((letter, x) => {
      battle.terrain.push(GROUND[letter] ?? 'floor');
      // A plus is a gate in the water, for those that swim.
      if (letter === '*' || letter === '+') battle.gates.push({ x, y });
      if (letter === 'L' || letter === 'l') battle.props.push({ id: battle.nextId++, kind: 'lamp', x, y, lit: letter === 'L' });
      if (letter === 'o') battle.props.push({ id: battle.nextId++, kind: 'barrel', x, y, lit: false });
      if (letter === '$') battle.props.push({ id: battle.nextId++, kind: 'crate', x, y, lit: false });
      if (letter === 'p') battle.props.push({ id: battle.nextId++, kind: 'pump', x, y, lit: false });
      const aid = AID_LETTERS[letter];
      if (aid) battle.props.push({ id: battle.nextId++, kind: aid, x, y, lit: false });
      if (letter === 'W' && mission.ward) {
        const hp = WARDS[mission.ward].hp + WARD_HP[level];
        battle.props.push({ id: battle.nextId++, kind: mission.ward, x, y, lit: false, hp, maxHp: hp });
      }
      const kind = CREW_LETTERS[letter];
      const fighter = crew.find((one) => one.kind === kind);
      if (fighter) {
        const unit: Unit = {
          id: battle.nextId++, side: 'crew', kind: fighter.kind, x, y, size: 1, hp: fighter.hp, maxHp: fighter.maxHp, move: fighter.move, attacks: [...fighter.attacks],
          mods: structuredClone(fighter.mods), charges: {}, moved: false, acted: false, facing: 0, intents: [], count: 0, ...(fighter.grip ? { grip: true } : {}),
        };
        for (const id of unit.attacks) {
          const { charges } = attackOf(unit, id);
          if (charges !== undefined) unit.charges[id] = charges;
        }
        battle.units.push(unit);
      }
    });
  });
  // After the crew, so that people always come first in the list.
  mission.map.forEach((row, y) => [...row].forEach((letter, x) => {
    const foe = FOE_LETTERS[letter];
    if (!foe) return;
    const unit = createFoe(battle, foe, { x, y });
    unit.maxHp += cells.find((cell) => cell[0] === x && cell[1] === y)?.[3] ?? 0;
    unit.hp = unit.maxHp - loosened(mission.helps, unit);
    if (fierce && FOES[foe].boss) unit.fierce = true;
    battle.units.push(unit);
  }));
  return open(battle);
};
