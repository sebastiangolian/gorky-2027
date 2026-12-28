/**
 * How good the move is that the button shows: somebody who does nothing but what it says, beside the most careful player of the tests.
 * The first game is on the board everybody gets, the others have their creatures come up elsewhere.
 * Run: npx vite-node scripts/shown.ts [games] [mission,mission] [calm|steady] [first seed]
 */
import { Random } from '../src/core/random';
import { meaning } from '../src/game/advice';
import { crewFor, type Difficulty } from '../src/game/campaign';
import { ALL_MISSIONS } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import { obey, playBattle, type Outcome } from '../tests/bot';
import { typical } from '../tests/typical';

const [games = '6', only = '', level = 'steady', from = '0'] = process.argv.slice(2);

for (const mission of ALL_MISSIONS) {
  if (only && !only.split(',').includes(mission.id)) continue;
  const line = [mission.id.padEnd(10)];
  for (const [name, play] of [['careful', (b, seed) => playBattle(b, { care: 1, random: new Random(seed) })], ['shown', (b) => playBattle(b, obey(meaning(mission.id)))]] as [string, (b: ReturnType<typeof createBattle>, seed: number) => Outcome][]) {
    const all = Array.from({ length: Number(games) }, (_, i) => i + Number(from)).map((seed) => play(createBattle(mission, crewFor(typical(mission, level as Difficulty), mission), seed === 0 ? ALL_MISSIONS.indexOf(mission) * 97 + 11 : seed, level as Difficulty), seed));
    const mean = (pick: (one: Outcome) => number): string => (all.reduce((sum, one) => sum + pick(one), 0) / all.length).toFixed(1);
    line.push(`${name}: won ${all.filter(({ won }) => won).length}/${all.length} turns ${mean(({ turns }) => turns)} fell ${mean(({ fallen }) => fallen)} hp-${mean(({ lost }) => lost)}`);
  }
  console.log(line.join('  |  '));
}
