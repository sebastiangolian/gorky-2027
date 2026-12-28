import { walk } from '../src/core/grid';
import { ADVICE } from '../src/game/advice';
import { missionById } from '../src/game/missions';
import type { Battle, Unit } from '../src/game/state';
import type { Player } from './bot';

/** Somebody who plays a mission for the first time: runs for the goal, notices less than half, and gives up after so many turns. */
export const HASTY = { care: 0.45, rush: 0, most: 16 } as const satisfies Partial<Player> & { most: number };

/** So near to a place is at it. */
const NEAR = 3;

/** What it means to do as one is told: the creatures the advice speaks of, or those at the place it speaks of, are beaten first. Where the lamps come last, the others are beaten next. */
export const heeding = (mission: string): ((b: Battle) => number) => {
  const { foe, cells = [] } = ADVICE[mission]!;
  const share = ({ kind, x, y }: Unit): number => Number(kind === foe || cells.some((cell) => walk(cell, { x, y }) <= NEAR)) + Number(missionById(mission)!.goal.kind === 'lamps');
  return ({ units }) => -1.2 * units.reduce((sum, unit) => sum + (unit.side === 'foe' ? (unit.hp * 4 + 7) * share(unit) : 0), 0);
};
