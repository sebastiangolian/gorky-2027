import { wardOf } from '../src/game/board';
import type { Battle } from '../src/game/state';
import type { Player } from './bot';

/** Somebody who plays a mission for the first time: runs for the goal, notices less than half, and gives up after so many turns. */
export const HASTY = { care: 0.45, rush: 0, most: 16 } as const satisfies Partial<Player> & { most: number };

/**
 * Somebody in a hurry who does look at what is guarded. HASTY gives no more for it than for one of its own people, and nothing at all for the creatures
 * around it, so that one says little about a mission in which something has to be kept whole. Here it counts the same whoever breaks it: a creature when
 * the turn ends, or something of ours that blows up beside it.
 */
export const GUARDING = {
  care: 0.45, rush: 0.5, sure: true, heeds: (b: Battle) => (wardOf(b)?.hp ?? 0) * 5,
} as const satisfies Partial<Player>;
