import type { Player } from './bot';

/** Somebody who plays a mission for the first time: runs for the goal, notices less than half, and gives up after so many turns. */
export const HASTY = { care: 0.45, rush: 0, most: 16 } as const satisfies Partial<Player> & { most: number };
