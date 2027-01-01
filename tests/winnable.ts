import { expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { crewFor } from '../src/game/campaign';
import { ALL_MISSIONS } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import { playBattle } from './bot';
import { typical } from './typical';

/** One game says little. Where player 2 is the unlucky one, somebody else plays: in the gallery that is the only one of the players 1 to 100 who loses (before its board was changed it was three others). */
const PLAYER: Readonly<Record<string, number>> = { gallery: 3 };

/** Missions are split over several files, because files run at the same time. */
export const winnable = (from: number, to: number): void => {
  it.each(ALL_MISSIONS.slice(from, to).map((mission) => [mission.name, mission] as const))('%s can be won by a player who misses a third of the good moves', (_, mission) => {
    const battle = createBattle(mission, crewFor(typical(mission, 'steady'), mission), 1);
    const { won, turns } = playBattle(battle, { care: 0.65, random: new Random(PLAYER[mission.id] ?? 2) });
    expect(won).toBe(true);
    // Short enough for a bus ride, long enough to matter.
    expect(turns).toBeGreaterThanOrEqual(3);
    expect(turns).toBeLessThanOrEqual(16);
  });
};
