import { table } from '../core/lang';

/** What an attack covers. Crew and creatures use the same shapes. */
export type Shape =
  /** The cell in front. */
  | 'touch'
  /** The three cells in front. */
  | 'sweep'
  /** The first thing in a straight line. */
  | 'line'
  /** Everything in a straight line, up to a wall. */
  | 'beam'
  /** Any cell in range, over obstacles. */
  | 'lob'
  /** Everything next to the attacker, corners included. */
  | 'around'
  /** Everything at one exact distance. */
  | 'ring'
  /** Goes after one person wherever they are, in any direction, until something is in the way. */
  | 'hunt'
  /** Runs in a straight line until something is in the way, and hits it. */
  | 'charge';

export interface Attack {
  name: string;
  text: string;
  shape: Shape;
  range: number;
  damage: number;
  /** Uses in one mission. Without it the attack is free. */
  charges?: number;
  push?: number;
  /** Drags the target next to the attacker. */
  pull?: boolean;
  /** Also covers the eight cells around the target. */
  splash?: boolean;
  /** Lights the covered cells for this many turns. */
  light?: number;
  fire?: number;
  /** Runs through brine to everything that stands in the same pool. */
  shock?: boolean;
  /** Goes through rubble and leaves none of it. */
  breaks?: boolean;
  /** Leaves brine behind. */
  brine?: boolean;
  /** Puts lamps out. */
  snuff?: boolean;
  heal?: number;
  /** Puts up a lamp on an empty cell. */
  lamp?: boolean;
  /** Rolls a barrel onto an empty cell. */
  keg?: boolean;
  /** Breaks the crust, so the dark does not halve it. */
  blunt?: boolean;
  /** Does not let go: whoever is hit cannot walk while the attacker is next to them. */
  hold?: boolean;
  /** The attacker does not survive it. */
  last?: boolean;
}

const attacks = {
  // Mara
  hook: { name: 'Boat hook', text: 'Hits the next cell and pushes 1.', shape: 'touch', range: 1, damage: 2, push: 1 },
  harpoon: { name: 'Harpoon', text: 'Hits in a line and drags the target to you.', shape: 'line', range: 5, damage: 2, pull: true, charges: 3 },
  anchor: { name: 'Anchor swing', text: 'Hits everything around you and pushes 1.', shape: 'around', range: 1, damage: 2, push: 1, charges: 1 },
  // Rook
  rivet: { name: 'Rivet gun', text: 'Hits the first target in a line. Lamps and barrels stop it, rubble does not.', shape: 'line', range: 4, damage: 2 },
  arc: { name: 'Arc welder', text: 'A heavy hit. Runs through brine to everyone in the pool.', shape: 'touch', range: 1, damage: 3, shock: true, charges: 3 },
  worklamp: { name: 'Work lamp', text: 'Puts up a lamp on an empty cell next to you.', shape: 'touch', range: 1, damage: 0, lamp: true, charges: 2 },
  // Juno
  knife: { name: 'Dive knife', text: 'A quick cut at the next cell.', shape: 'touch', range: 1, damage: 2 },
  flare: { name: 'Flare', text: 'Lights nine cells for 2 turns and burns the middle one.', shape: 'lob', range: 4, damage: 1, light: 2, charges: 3 },
  patch: { name: 'Patch up', text: 'Gives back 3 health to a friend next to you, or to yourself.', shape: 'touch', range: 1, damage: 0, heal: 3, charges: 2 },
  // Hessel
  mirror: { name: 'Mirror', text: 'A beam through everything in a line. Lights its path.', shape: 'beam', range: 5, damage: 2, light: 1 },
  oil: { name: 'Lamp oil', text: 'Sets nine cells on fire for 2 turns.', shape: 'lob', range: 3, damage: 1, splash: true, fire: 2, charges: 2 },
  foghorn: { name: 'Foghorn', text: 'Pushes everything around you 2 cells away.', shape: 'around', range: 1, damage: 0, push: 2, charges: 2 },
  // Edda
  weight: { name: 'Shop weight', text: 'Flies over everything and cracks the crust: full damage in the dark.', shape: 'lob', range: 3, damage: 2, blunt: true },
  rope: { name: 'Life line', text: 'Drags the first one in a line next to her, friend or creature. Only what is on the way can hurt.', shape: 'line', range: 5, damage: 0, pull: true, charges: 3 },
  keg: { name: 'Powder keg', text: 'Rolls a barrel onto an empty cell next to her. Anything that hits it sets it off.', shape: 'touch', range: 1, damage: 0, keg: true, charges: 1 },
  // Tam
  sling: { name: 'Sling', text: 'A stone at the first target in a line.', shape: 'line', range: 4, damage: 1 },
  shout: { name: 'Shout', text: 'Pushes everything around him 1 cell away.', shape: 'around', range: 1, damage: 0, push: 1, charges: 2 },

  // Creatures
  pinch: { name: 'Pinch', text: 'Hits the next cell.', shape: 'touch', range: 1, damage: 2 },
  spit: { name: 'Brine spit', text: 'Hits the first target in a line and leaves brine.', shape: 'line', range: 5, damage: 1, brine: true },
  slam: { name: 'Slam', text: 'Hits the three cells in front.', shape: 'sweep', range: 1, damage: 3 },
  snuff: { name: 'Snuff', text: 'Puts out a lamp, or stings.', shape: 'touch', range: 1, damage: 1, snuff: true },
  blot: { name: 'Blot', text: 'Hits the next cell. Puts out a lamp.', shape: 'touch', range: 1, damage: 2, snuff: true },
  lure: { name: 'Lure', text: 'Drags the first target in a line.', shape: 'line', range: 4, damage: 1, pull: true },
  quill: { name: 'Quill', text: 'Goes after one person, in any direction, until something is in the way.', shape: 'hunt', range: 5, damage: 2 },
  burst: { name: 'Burst', text: 'Blows itself up over every cell around it.', shape: 'around', range: 1, damage: 2, last: true },
  coil: { name: 'Coil', text: 'Hits the next cell and holds on.', shape: 'touch', range: 1, damage: 1, hold: true },
  thud: { name: 'Thud', text: 'Hits the next cell.', shape: 'touch', range: 1, damage: 2 },
  ram: { name: 'Ram', text: 'Runs in a straight line and pushes what it hits.', shape: 'charge', range: 6, damage: 3, push: 2 },
  // The Toll
  peal: { name: 'Peal', text: 'A ring of sound two cells away.', shape: 'ring', range: 2, damage: 2 },
  crush: { name: 'Crush', text: 'Hits every cell around it and pushes 1.', shape: 'around', range: 1, damage: 2, push: 1 },
  // The Choir
  hymn: { name: 'Hymn', text: 'A beam through everything in a line.', shape: 'beam', range: 9, damage: 2, snuff: true },
  // The Undertow
  wave: { name: 'Breaker', text: 'Falls on nine cells and leaves brine.', shape: 'lob', range: 12, damage: 2, splash: true, brine: true },
  // Number Nine
  bore: { name: 'Bore', text: 'Runs in a straight line and pushes what it hits.', shape: 'charge', range: 9, damage: 3, push: 1, breaks: true },
  spoil: { name: 'Spoil', text: 'Throws brine over nine cells.', shape: 'lob', range: 6, damage: 2, splash: true, brine: true },
  surge: { name: 'Surge', text: 'A wide beam that pushes 1.', shape: 'beam', range: 10, damage: 2, push: 1 },
} as const satisfies Record<string, Attack>;

export type AttackId = keyof typeof attacks;
export const ATTACKS: Record<AttackId, Attack> = table<AttackId, Attack>(attacks, 'name', 'text');
