import type { Cell } from '../core/grid';
import { spoken } from '../core/lang';
import type { CrewKind, FoeKind } from './kinds';
import type { Mission } from './missions';
import type { Battle } from './state';

/**
 * What somebody of the crew says to whoever begins the same mission again without having won it: one short sentence that is about
 * this place. What it speaks of first is marked on the board.
 *
 * It has to help. `scripts/advice.ts` plays every mission in a hurry, with and without it. What sounds right need not be: to light
 * the far lamps of the Boiler House first loses more often. A mission in which nothing was found that helps has none.
 */
export interface Advice {
  who: CrewKind;
  text: string;
  /** The creatures it is about. */
  foe?: FoeKind;
  /** Or a place, and whatever comes near it. */
  cells?: readonly Cell[];
}

const advice = (who: CrewKind, text: string, about: Pick<Advice, 'foe' | 'cells'>): Advice => spoken({ who, text, ...about }, 'text');

export const ADVICE: Readonly<Record<string, Advice>> = {
  road: advice('mara', 'First the Drudge, it hits the hardest.', { foe: 'drudge' }),
  boilers: advice('juno', 'First the Wick-eaters, then the other creatures, and the lamps last.', { foe: 'wickeater' }),
  raking: advice('mara', 'First whatever stands at the engine. The rest can wait.', { cells: [{ x: 3, y: 5 }] }),
  ebb: advice('edda', 'First the Shucks, they will catch up with us anyway.', { foe: 'shuck' }),
  channel: advice('hessel', 'First the Murks, then the other creatures, and the lamps last.', { foe: 'murk' }),
  tide: advice('juno', 'First the Brood, it sits right by the passage.', { foe: 'brood' }),
  cargo: advice('rook', 'First the Ballast, before it rolls again.', { foe: 'ballast' }),
  lightship: advice('rook', 'First the Wick-eaters, then the other creatures, and the lamps last.', { foe: 'wickeater' }),
  patience: advice('hessel', 'First the Drudge, it stands right before the way out.', { foe: 'drudge' }),
};

/** What there is to say on this board. A dare may want the opposite, and on Grim nobody helps. */
export const adviceOn = ({ id }: Pick<Mission, 'id'>, { again, grim, dare }: Pick<Battle, 'again' | 'grim' | 'dare'>): Advice | null => (again && !grim && !dare ? ADVICE[id] ?? null : null);

/** Where that is right now. */
export const pointedAt = ({ foe, cells = [] }: Advice, { units }: Pick<Battle, 'units'>): Cell[] => [...units.filter(({ kind }) => kind === foe), ...cells];
