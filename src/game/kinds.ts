import type { AttackId } from './attacks';

export type CrewKind = 'mara' | 'rook' | 'juno' | 'hessel';
export type FoeKind = 'shuck' | 'wheeze' | 'drudge' | 'wickeater' | 'angler' | 'burr' | 'hullback' | 'bloom' | 'toll' | 'choir' | 'undertow';
export type Kind = CrewKind | FoeKind;

export interface CrewInfo {
  name: string;
  role: string;
  hp: number;
  move: number;
  attacks: readonly [AttackId, AttackId, AttackId];
}

export const CREW: Record<CrewKind, CrewInfo> = {
  mara: { name: 'Mara', role: 'Captain', hp: 7, move: 3, attacks: ['hook', 'harpoon', 'anchor'] },
  rook: { name: 'Rook', role: 'Engineer', hp: 8, move: 3, attacks: ['rivet', 'arc', 'worklamp'] },
  juno: { name: 'Juno', role: 'Diver', hp: 6, move: 4, attacks: ['knife', 'flare', 'patch'] },
  hessel: { name: 'Hessel', role: 'Keeper', hp: 6, move: 3, attacks: ['mirror', 'oil', 'foghorn'] },
};
export const CREW_KINDS = Object.keys(CREW) as CrewKind[];

export interface FoeInfo {
  name: string;
  text: string;
  hp: number;
  move: number;
  attacks: readonly AttackId[];
  /** Attacks declared in one turn. */
  strikes?: number;
  size?: 2;
  /** Cannot be pushed or dragged. */
  heavy?: boolean;
  flies?: boolean;
  /** Goes for lamps before people. */
  hatesLight?: boolean;
  /** Blows up when it dies. */
  bursts?: boolean;
  /** Calls something up from below every so many turns. */
  calls?: { every: number; kind: FoeKind; most: number };
  /** Health that comes back each turn spent in the dark. */
  heals?: number;
  boss?: boolean;
}

export const FOES: Record<FoeKind, FoeInfo> = {
  shuck: { name: 'Shuck', text: 'Quick and small. Pinches whatever is next to it.', hp: 3, move: 3, attacks: ['pinch'] },
  wheeze: { name: 'Wheeze', text: 'Keeps its distance and spits brine in a straight line.', hp: 2, move: 2, attacks: ['spit'] },
  drudge: { name: 'Drudge', text: 'Slow. Its slam covers three cells, so step out of the way.', hp: 5, move: 2, attacks: ['slam'] },
  wickeater: { name: 'Wick-eater', text: 'Flies over water and puts out lamps.', hp: 2, move: 4, attacks: ['snuff'], flies: true, hatesLight: true },
  angler: { name: 'Angler', text: 'Drags people towards it, and into whatever is on the way.', hp: 4, move: 2, attacks: ['lure'] },
  burr: { name: 'Burr', text: 'Blows up when it dies. Kill it from afar, among its own.', hp: 2, move: 3, attacks: ['burst'], bursts: true },
  hullback: { name: 'Hullback', text: 'Rams in a straight line. Too heavy to push.', hp: 7, move: 2, attacks: ['ram', 'pinch'], heavy: true },
  bloom: { name: 'Bloom', text: 'Does not move. Calls a Shuck every second turn.', hp: 5, move: 0, attacks: [], heavy: true, calls: { every: 2, kind: 'shuck', most: 5 } },
  toll: {
    name: 'The Toll', text: 'Peal hits two cells away. Crush hits whoever is next to it and throws them back, into others too.', hp: 26, move: 2,
    attacks: ['peal', 'crush'], size: 2, heavy: true, boss: true, calls: { every: 3, kind: 'shuck', most: 4 },
  },
  choir: { name: 'The Choir', text: 'Three voices. Each one heals 2 in the dark.', hp: 9, move: 0, attacks: ['hymn'], heavy: true, heals: 2, boss: true },
  undertow: {
    name: 'The Undertow', text: 'It put the light out. Two attacks each turn.', hp: 40, move: 0,
    attacks: ['wave', 'surge', 'crush'], strikes: 2, size: 2, heavy: true, boss: true, calls: { every: 2, kind: 'shuck', most: 5 },
  },
};
export const FOE_KINDS = Object.keys(FOES) as FoeKind[];
