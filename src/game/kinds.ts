import { table } from '../core/lang';
import type { AttackId } from './attacks';

export type CrewKind = 'mara' | 'rook' | 'juno' | 'hessel' | 'edda' | 'tam';
export type FoeKind = 'shuck' | 'wheeze' | 'drudge' | 'wickeater' | 'angler' | 'burr' | 'hullback' | 'bloom' | 'toll' | 'choir' | 'undertow' | 'murk' | 'brood' | 'tender' | 'auger' | 'gaff' | 'eel' | 'ballast' | 'wake';
export type Kind = CrewKind | FoeKind;

export interface CrewInfo {
  name: string;
  role: string;
  hp: number;
  move: number;
  attacks: readonly [AttackId, AttackId, AttackId];
  /** Comes along for one mission and has to come through it. Not one of the crew. */
  guest?: boolean;
}

export const CREW: Record<CrewKind, CrewInfo> = table({
  mara: { name: 'Mara', role: 'Captain', hp: 7, move: 3, attacks: ['hook', 'harpoon', 'anchor'] },
  rook: { name: 'Rook', role: 'Engineer', hp: 8, move: 3, attacks: ['rivet', 'arc', 'worklamp'] },
  juno: { name: 'Juno', role: 'Diver', hp: 6, move: 4, attacks: ['knife', 'flare', 'patch'] },
  hessel: { name: 'Hessel', role: 'Keeper', hp: 6, move: 3, attacks: ['mirror', 'oil', 'foghorn'] },
  edda: { name: 'Edda', role: 'Storekeeper', hp: 6, move: 3, attacks: ['weight', 'rope', 'keg'] },
  tam: { name: 'Tam', role: 'Harbour boy', hp: 5, move: 4, attacks: ['sling', 'shout', 'patch'], guest: true },
}, 'role');
export const PEOPLE = Object.keys(CREW) as CrewKind[];
export const CREW_KINDS = PEOPLE.filter((kind) => !CREW[kind].guest);

export interface FoeInfo {
  name: string;
  text: string;
  /** What it does from half of its health down. It is said when that is near, or when somebody asks for more. */
  later?: string;
  hp: number;
  move: number;
  attacks: readonly AttackId[];
  /** Attacks declared in one turn. */
  strikes?: number;
  /** One more attack each turn from half of its health down. */
  fury?: boolean;
  /** What it does once more from half health down, where it is fierce. */
  encore?: AttackId;
  /** Puts out every lamp when it has lost half of its health. */
  douses?: boolean;
  size?: 2;
  /** Cannot be pushed or dragged. */
  heavy?: boolean;
  flies?: boolean;
  /** Walks through water and does not drown. */
  swims?: boolean;
  /** When the deck tilts it does not stop after one cell. */
  rolls?: boolean;
  /** Hangs on to a ship, so that the deck tilts towards it. After that it dives and comes up on the other side. */
  pulls?: boolean;
  /** Goes for lamps before people. */
  hatesLight?: boolean;
  /** Blows up when it dies. */
  bursts?: boolean;
  /** Calls something up from below every so many turns. */
  calls?: { every: number; kind: FoeKind; most: number };
  /** Health that comes back each turn spent in the dark. */
  heals?: number;
  /** No lamp and no lantern shines this far around it, squared. Flares, beams and fire do. */
  murk?: number;
  /** Falls apart into smaller ones when it dies, unless it drowns. */
  splits?: { kind: FoeKind; count: number };
  /** Gives health back to other creatures this near, squared. */
  mends?: { reach: number; amount: number };
  boss?: boolean;
}

export const FOES: Record<FoeKind, FoeInfo> = table({
  shuck: { name: 'Shuck', text: 'Quick and small. Pinches whatever is next to it.', hp: 3, move: 3, attacks: ['pinch'] },
  wheeze: { name: 'Wheeze', text: 'Keeps its distance and spits brine in a straight line.', hp: 2, move: 2, attacks: ['spit'] },
  drudge: { name: 'Drudge', text: 'Slow. Its slam covers three cells, so step out of the way.', hp: 5, move: 2, attacks: ['slam'] },
  wickeater: { name: 'Wick-eater', text: 'Flies over water and puts out lamps.', hp: 2, move: 4, attacks: ['snuff'], flies: true, hatesLight: true },
  angler: { name: 'Angler', text: 'Drags people towards it, and into whatever is on the way.', hp: 4, move: 2, attacks: ['lure'] },
  gaff: { name: 'Gaff', text: 'Picks one person and hits them wherever they go, up to 5 cells away. Get behind a wall, a lamp, a barrel or another creature.', hp: 3, move: 2, attacks: ['quill'] },
  burr: { name: 'Burr', text: 'Blows up when it dies. Kill it from afar, among its own.', hp: 2, move: 3, attacks: ['burst'], bursts: true },
  hullback: { name: 'Hullback', text: 'Rams in a straight line. Too heavy to push.', hp: 7, move: 2, attacks: ['ram', 'pinch'], heavy: true },
  bloom: { name: 'Bloom', text: 'Does not move. Calls a Shuck every third turn.', hp: 5, move: 0, attacks: [], heavy: true, calls: { every: 3, kind: 'shuck', most: 4 } },
  murk: { name: 'Murk', text: 'Carries the dark along. Near it lamps and lanterns are no use, only flares, beams and fire.', hp: 4, move: 2, attacks: ['blot'], murk: 2 },
  brood: { name: 'Brood', text: 'Falls apart into two Shucks when it dies. Not if it drowns.', hp: 5, move: 2, attacks: ['pinch'], splits: { kind: 'shuck', count: 2 } },
  tender: { name: 'Tender', text: 'Does not attack. Every turn it gives 2 health back to each creature around it. When no other kind is left, it goes into the water.', hp: 4, move: 3, attacks: [], mends: { reach: 2, amount: 2 } },
  eel: { name: 'Eel', text: 'Swims, so it cannot drown. Whoever it bites cannot walk until it is dead or pushed away.', hp: 3, move: 3, attacks: ['coil'], swims: true },
  ballast: { name: 'Ballast', text: 'Too heavy to push. When the deck tilts, it rolls until something stops it, and hits that for 2.', hp: 6, move: 1, attacks: ['thud'], heavy: true, rolls: true },
  toll: {
    name: 'The Toll', text: 'Peal hits two cells away. Crush hits whoever is next to it and throws them back. From half health down it does both.', hp: 32, move: 2,
    attacks: ['peal', 'crush'], size: 2, heavy: true, boss: true, fury: true, calls: { every: 3, kind: 'shuck', most: 4 },
  },
  choir: { name: 'The Choir', text: 'Three voices. Each one heals 2 in the dark.', hp: 9, move: 0, attacks: ['hymn'], heavy: true, heals: 2, boss: true },
  undertow: {
    name: 'The Undertow', text: 'The light went out because of it. Up to two attacks each turn.', later: 'At half health it puts out every lamp, and from then on it strikes more often.', hp: 34, move: 0,
    attacks: ['wave', 'surge', 'crush'], strikes: 2, size: 2, heavy: true, boss: true, fury: true, encore: 'wave', douses: true, calls: { every: 2, kind: 'shuck', most: 5 },
  },
  auger: {
    name: 'Number Nine', text: 'Bores in a straight line up to the first thing in its way, or floods nine cells with brine, lamps too. If that thing is a barrel, it jams for a turn.', later: 'From half health down it strikes more often.', hp: 44, move: 2,
    attacks: ['bore', 'spoil'], size: 2, heavy: true, boss: true, fury: true, encore: 'spoil', calls: { every: 4, kind: 'tender', most: 4 },
  },
  wake: {
    name: 'The Wake', text: 'When the deck tilts, barrels in its lane roll into it: −8. Whoever stands in that lane draws its blow, and that sets them off. Then it comes up on the other side.', later: 'From half health down it strikes more often.', hp: 44, move: 0,
    attacks: ['surge', 'crush'], size: 2, heavy: true, swims: true, boss: true, fury: true, encore: 'wave', pulls: true, calls: { every: 3, kind: 'eel', most: 4 },
  },
}, 'name', 'text', 'later');
/** Things to guard. They cannot step aside, and when one breaks the mission is lost. */
export type WardKind = 'bell' | 'engine' | 'stove';
export const WARDS: Record<WardKind, { name: string; hp: number; lost: string }> = table({
  bell: { name: 'The bell', hp: 6, lost: 'The bell is broken.' },
  engine: { name: 'The engine', hp: 6, lost: 'The engine is broken.' },
  stove: { name: 'The stove', hp: 6, lost: 'The stove is cold.' },
}, 'name', 'lost');

export const FOE_KINDS = Object.keys(FOES) as FoeKind[];
