import type { Cell, Dir } from '../core/grid';
import type { Attack, AttackId } from './attacks';
import type { Dared } from './dares';
import type { Deeds } from './deeds';
import type { Fall } from './falls';
import type { Tally } from './feats';
import type { GiftId } from './gifts';
import type { CrewKind, FoeKind, Kind, WardKind } from './kinds';

export type Terrain = 'floor' | 'wall' | 'rubble' | 'water' | 'brine' | 'spikes' | 'crystal' | 'exit'
  /** It swims beside the planks. People can stand on it. Whatever else comes onto it takes it down. */
  | 'raft';

/** Where an attack goes, seen from the attacker, so a pushed creature takes its attack along. */
export type Aim = { dir: Dir } | { dx: number; dy: number } | { who: number };

export interface Intent {
  attack: AttackId;
  aim: Aim;
}

export interface Unit {
  id: number;
  side: 'crew' | 'foe';
  kind: Kind;
  x: number;
  y: number;
  size: 1 | 2;
  hp: number;
  maxHp: number;
  move: number;
  attacks: AttackId[];
  /** Upgrades: what differs from the usual attack. */
  mods: Partial<Record<AttackId, Partial<Attack>>>;
  charges: Partial<Record<AttackId, number>>;
  moved: boolean;
  acted: boolean;
  facing: Dir;
  intents: Intent[];
  /** Turns since a creature last called for help. */
  count: number;
  /** The turn in which it can neither walk nor attack, because something has got into its works. */
  stuck?: number;
  /** Does not slide when the deck tilts. */
  grip?: boolean;
  /** A great creature that strikes once more from half health down. */
  fierce?: boolean;
  /** The creatures that have got hold of this person, who cannot walk until all of them have let go. */
  held?: number[];
}

/** One time, whoever walks there and is hurt gets some health back. They do not stand in anybody's way. */
export type AidKind = 'medicine' | 'basket' | 'teapot';

export interface Prop {
  id: number;
  kind: 'lamp' | 'barrel' | 'crate' | 'pump' | AidKind | WardKind;
  x: number;
  y: number;
  lit: boolean;
  /** Put up by the crew. Where all lamps have to burn, it is one more light, not one more to look after. */
  own?: boolean;
  /** Only things to guard have health. At 0 they stay where they are, broken. */
  hp?: number;
  maxHp?: number;
  /** Only a pump: the turn in which somebody has worked it. It can be done once. */
  worked?: number;
}

export type Goal =
  | { kind: 'clear' }
  /** Nothing may be left standing when this turn is over, and nobody may fall. */
  | { kind: 'riddle' }
  | { kind: 'exit' }
  | { kind: 'survive'; turns: number }
  | { kind: 'lamps' }
  /** Open every crate. */
  | { kind: 'gather' }
  | { kind: 'hunt'; foe: FoeKind }
  /** Never won. The question is how long. */
  | { kind: 'watch' };

export interface Mark extends Cell {
  foe: FoeKind;
}

export interface Heel {
  every: number;
  to: 1 | 3;
  /** The sea gets rougher: after this many turns, and as many again, it comes a turn sooner. */
  rises?: number;
}

export interface Battle {
  w: number;
  h: number;
  terrain: Terrain[];
  units: Unit[];
  props: Prop[];
  glows: (Cell & { turns: number })[];
  fire: number[];
  /** Places where a creature comes up at the end of this turn. */
  marks: Mark[];
  waves: Record<number, FoeKind[]>;
  /** So much more health has whatever comes up in these turns. */
  crust?: Record<number, number>;
  /** With fewer creatures than this on the board, those that call go on calling. Without it the number of their kind holds. */
  calling?: number;
  gates: Cell[];
  goal: Goal;
  /** The first turn after which the lowest row goes under water, one row each turn. */
  flood: number | null;
  /** On a ship: after every so many turns the deck tilts, first to this side (1 right, 3 left), then to the other. */
  heel?: Heel;
  turn: number;
  result: 'playing' | 'won' | 'lost';
  salvage: number;
  crates: number;
  fallen: CrewKind[];
  random: number;
  nextId: number;
  /** Extra health and damage of creatures on the hardest setting. */
  grim: boolean;
  /** During a night watch: what can be chosen right now, what has been, and how many creatures are gone. */
  gifts?: GiftId[];
  taken?: GiftId[];
  beaten?: number;
  /** What the crew has dared to do in this mission, and how it stands. */
  dare?: Dared;
  /** What the crew could have dared to do here but has not, and how it stands. Only where the mission has been won before: whoever does it by chance has done it. The rules do not look at it. */
  chance?: readonly Dared[];
  /** What is on this board because the crew was somewhere else before, by id. */
  helps?: readonly string[];
  /** The mission was begun before without being won, so somebody says what works here. Gone when that has been closed. */
  again?: true;
  /**
   * What the light bulb has found for this board, so that it says the same again, also after the page has been opened again. `move`: on Calm the
   * whole order has been shown in this turn, for this very board, where it can be seen again, or for another one, and then not any more.
   */
  shown?: { turn: number; idea?: { id: number; does: readonly Command[] }; move?: 'here' | 'gone' };
  /** What people did for each other so far. The rules do not look at it. */
  deeds?: Deeds;
  /** How everybody in `fallen` fell. Battles from older versions do not know it. */
  falls?: Fall[];
  /** What tricks that take more than one command have to remember. The rules do not look at it either. */
  tally?: Tally;
}

/** What else than an attack costs health. */
export type Cause = 'fire' | 'ring' | 'explosion' | 'water' | 'sea' | 'spikes' | 'crystal' | 'crash' | 'roll';

export type Event =
  | { t: 'move'; id: number; path: Cell[] }
  | { t: 'attack'; id: number; attack: AttackId; cells: Cell[]; /** Those of the cells where it lands. */ hits: Cell[]; aim: Aim }
  | { t: 'hurt'; id: number; amount: number; hp: number; dark: boolean; /** Missing when it is the attack before it. */ cause?: Cause }
  | { t: 'heal'; id: number; amount: number; hp: number }
  /** Something has got into its works. */
  | { t: 'stuck'; id: number }
  /** A creature has got hold of somebody, or, with nobody, they are free again. */
  | { t: 'held'; id: number; by: number | null }
  | { t: 'push'; id: number; to: Cell; drag: boolean }
  | { t: 'bump'; id: number; dir: Dir; /** Whom it was knocked into. */ into?: number }
  | { t: 'splash'; id: number; at: Cell }
  /** The deck tilts. Everything loose slides. */
  | { t: 'heel'; dir: 1 | 3 }
  /** Under the ship and up again on the other side. */
  | { t: 'dive'; id: number; to: Cell }
  /** A barrel has rolled. */
  | { t: 'roll'; id: number; to: Cell }
  /** A barrel has come to rest against what hangs on the side of the ship, and goes off there. */
  | { t: 'lodge'; id: number }
  | { t: 'die'; id: number; drowned: boolean }
  /** A creature that has nothing left to do here goes, along this way and into the water, or into the ground. */
  | { t: 'leave'; id: number; path: Cell[]; into: Cell | null }
  | { t: 'boom'; at: Cell; /** A creature, not a barrel. */ thorns?: boolean }
  | { t: 'prop'; prop: Prop }
  | { t: 'gone'; id: number }
  | { t: 'pickup'; id: number; prop: number; /** The crew went to get it when nobody was left to stop them. */ fetched?: true; /** The skills that got a spent use back. */ filled?: readonly AttackId[] }
  | { t: 'terrain'; cells: Cell[]; terrain: Terrain; /** It is not the sea that rises: a raft has gone down. */ raft?: true }
  | { t: 'fire'; fire: number[] }
  | { t: 'light'; light: number[] }
  /** Crystals that have just begun to shine. */
  | { t: 'flash'; cells: Cell[] }
  | { t: 'marks'; marks: Mark[] }
  | { t: 'emerge'; unit: Unit }
  | { t: 'intents'; id: number; intents: Intent[] }
  | { t: 'phase'; side: 'crew' | 'foe'; turn: number }
  | { t: 'end'; result: 'won' | 'lost'; /** Nobody was left, so the crew did the rest without being stopped. */ quiet?: boolean };

export type Command =
  | { do: 'move'; id: number; to: Cell }
  | { do: 'attack'; id: number; attack: AttackId; at: Cell }
  | { do: 'kindle'; id: number; lamp: number }
  | { do: 'pump'; id: number; pump: number }
  | { do: 'gift'; gift: GiftId }
  | { do: 'end' };
