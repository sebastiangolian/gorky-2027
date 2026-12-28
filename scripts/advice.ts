/**
 * What the advice of the crew is worth to somebody in a hurry: every mission that has one, without it and with it.
 * Run: npx vite-node scripts/advice.ts [games] [mission,mission] [first seed]
 * The first seeds are those the lines were chosen with, so look at others as well.
 */
import { Random } from '../src/core/random';
import { ADVICE, heeding } from '../src/game/advice';
import { crewFor } from '../src/game/campaign';
import { missionById } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import { playBattle } from '../tests/bot';
import { HASTY } from '../tests/heeds';
import { typical } from '../tests/typical';

const [games = '12', only = '', from = '100'] = process.argv.slice(2);

for (const id of Object.keys(ADVICE)) {
  if (only && !only.split(',').includes(id)) continue;
  const mission = missionById(id)!;
  for (const told of [false, true]) {
    const all = Array.from({ length: Number(games) }, (_, i) => i + Number(from)).map((seed) =>
      playBattle(createBattle(mission, crewFor(typical(mission, 'steady'), mission), seed + 1), { ...HASTY, random: new Random(seed), ...(told ? { heeds: heeding(id)! } : {}) }, HASTY.most));
    const mean = (pick: (one: (typeof all)[number]) => number): string => (all.reduce((sum, one) => sum + pick(one), 0) / all.length).toFixed(1);
    console.log(`${id.padEnd(10)} ${told ? 'heeds it' : 'in haste'} | won ${all.filter(({ won }) => won).length}/${all.length} turns ${mean(({ turns }) => turns)} fell ${mean(({ fallen }) => fallen)} hp-${mean(({ lost }) => lost)}`);
  }
}
