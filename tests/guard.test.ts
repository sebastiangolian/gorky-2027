import { expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { crewFor } from '../src/game/campaign';
import { missionById } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import { playBattle } from './bot';
import { GUARDING } from './heeds';
import { typical } from './typical';

/** The Raking Floors come early in the story: 23 of these 30 games were won before a heap of salt above the right barrel closed one way to the engine, and 28 with it. */
it('whoever is in a hurry, but looks at the engine, keeps it whole in most games', () => {
  const mission = missionById('raking')!;
  const crew = crewFor(typical(mission, 'steady'), mission);
  const won = Array.from({ length: 30 }, (_, i) => playBattle(createBattle(mission, crew, i + 1), { ...GUARDING, random: new Random(i + 1) })).filter((one) => one.won).length;
  expect(won).toBeGreaterThanOrEqual(26);
}, 60_000);
