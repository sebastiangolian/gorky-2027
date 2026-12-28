/** How players of different care do in every mission. Run: npx vite-node scripts/measure.ts [games] [mission] */
import { Random } from '../src/core/random';
import { crewFor, type Difficulty } from '../src/game/campaign';
import { ALL_MISSIONS } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import { playBattle } from '../tests/bot';
import { typical } from '../tests/typical';

const [games = '6', only = '', difficulty = 'steady'] = process.argv.slice(2);

for (const mission of ALL_MISSIONS) {
  if (only && !only.split(',').includes(mission.id)) continue;
  const line = [mission.id.padEnd(10)];
  for (const care of [1, 0.6, 0.3]) {
    const all = Array.from({ length: Number(games) }, (_, seed) =>
      playBattle(createBattle(mission, crewFor(typical(mission, difficulty as Difficulty), mission), seed + 1, difficulty as Difficulty), { care, random: new Random(seed) }));
    const mean = (pick: (one: (typeof all)[number]) => number): string => (all.reduce((sum, one) => sum + pick(one), 0) / all.length).toFixed(1);
    line.push(`care ${care}: won ${all.filter(({ won }) => won).length}/${all.length} turns ${mean((one) => one.turns)} fell ${mean((one) => one.fallen)} hp-${mean((one) => one.lost)}`);
  }
  console.log(line.join('  |  '));
}
