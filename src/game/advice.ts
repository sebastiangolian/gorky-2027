import { walk, type Cell } from '../core/grid';
import { spoken } from '../core/lang';
import { goalLamps } from './board';
import type { CrewKind, FoeKind } from './kinds';
import { missionById, type Mission } from './missions';
import type { Battle, Unit } from './state';
import type { Heeds } from './thinker';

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
  /** Or whatever stands between the last of the crew and a way out, which is always at the top. */
  ahead?: true;
}

const advice = (who: CrewKind, text: string, about: Pick<Advice, 'foe' | 'cells' | 'ahead'>): Advice => spoken({ who, text, ...about }, 'text');

export const ADVICE: Readonly<Record<string, Advice>> = {
  road: advice('mara', 'Only strike those ahead of us. Leave the ones behind.', { ahead: true }),
  boilers: advice('juno', 'First the Wick-eaters, then the other creatures, and the lamps last.', { foe: 'wickeater' }),
  raking: advice('mara', 'First whatever stands at the engine. The rest can wait.', { cells: [{ x: 3, y: 5 }] }),
  ebb: advice('edda', 'Only strike those ahead of us. The others may count our footprints.', { ahead: true }),
  channel: advice('hessel', 'First the Murks, then the other creatures, and the lamps last.', { foe: 'murk' }),
  cargo: advice('rook', 'First the Ballast, before it rolls again.', { foe: 'ballast' }),
  lightship: advice('rook', 'First the Wick-eaters, then the other creatures, and the lamps last.', { foe: 'wickeater' }),
};

/** What there is to say on this board. A dare may want the opposite, and on Grim nobody helps. */
export const adviceOn = ({ id }: Pick<Mission, 'id'>, { again, grim, dare }: Pick<Battle, 'again' | 'grim' | 'dare'>): Advice | null => (again && !grim && !dare ? ADVICE[id] ?? null : null);

/** The creatures further up than the last of the crew. */
const aheadOf = (units: readonly Unit[]): Unit[] => {
  const last = Math.max(...units.filter(({ side }) => side === 'crew').map(({ y }) => y));
  return units.filter(({ side, y }) => side === 'foe' && y < last);
};

/** Where that is right now. */
export const pointedAt = ({ foe, cells = [], ahead }: Advice, { units }: Pick<Battle, 'units'>): Cell[] => [...units.filter(({ kind }) => kind === foe), ...(ahead ? aheadOf(units) : []), ...cells];

/** So near to a place is at it. */
const NEAR = 3;
/** What stands on the way counts for less than what has to be beaten first, or nobody would walk on before it is gone. */
const AHEAD = 1 / 3;

/** What it means to do as one is told, for the thinker: the creatures the advice speaks of, or those at the place it speaks of, are beaten first. Where the lamps come last, the others are beaten next. */
export const heeding = (mission: string): ((b: Pick<Battle, 'units' | 'props'>) => number) | undefined => {
  const told = ADVICE[mission];
  if (!told) return undefined;
  const { foe, cells = [], ahead } = told;
  const lamps = Number(missionById(mission)!.goal.kind === 'lamps');
  const share = ({ kind, x, y }: Unit): number => Number(kind === foe || cells.some((cell) => walk(cell, { x, y }) <= NEAR)) + lamps;
  return ({ units }) => {
    const there = ahead ? aheadOf(units) : [];
    return -1.2 * units.reduce((sum, unit) => sum + (unit.side === 'foe' ? (unit.hp * 4 + 7) * (share(unit) + (there.includes(unit) ? AHEAD : 0)) : 0), 0);
  };
};

/** The same to the letter, for the crew itself: whoever has said that the lamps come last lights none before those it is about are gone, unless that wins. What burns already stays alight. */
export const meaning = (mission: string): Heeds | undefined => {
  const heeds = heeding(mission);
  const { foe } = ADVICE[mission] ?? {};
  if (!heeds || missionById(mission)!.goal.kind !== 'lamps') return heeds;
  return (then, from) => {
    const burned = new Set(goalLamps(from).filter(({ lit }) => lit).map(({ id }) => id));
    const more = goalLamps(then).filter(({ id, lit }) => lit && !burned.has(id)).length;
    return heeds(then) - (then.units.some(({ kind }) => kind === foe) ? 40 * more : 0);
  };
};
