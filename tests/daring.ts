import { expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { DARES } from '../src/game/dares';
import { missionById } from '../src/game/missions';
import { playBattle } from './bot';
import { dared } from './typical';

/** Nobody is dared to do what cannot be done: every one is won here, on the board of the game and on the middle level. Split over several files, because files run at the same time. */
export const daring = (part: number, parts: number): void => {
  const all = Object.entries(DARES).flatMap(([mission, dares]) => dares.map((dare) => [dare.id, missionById(mission)!, dare] as const));
  it.each(all.filter((_, i) => i % parts === part))('%s can be won', (_, mission, dare) => {
    const start = dared(mission, dare);
    // First as somebody who misses a third of the good moves, then as somebody who sees everything.
    const won = Array.from({ length: 16 }, (_, i) => i).some((i) => playBattle(start, { care: i % 2 === 0 ? 0.65 : 1, random: new Random(i >> 1) }).end.dare!.state === 'won');
    expect(won).toBe(true);
  });
};
