/**
 * How hard the dares are. A bot that means it, and one that has not been told: what that one wins anyway is too easy.
 * Run: npx vite-node scripts/dares.ts [games] [mission,mission]
 */
import { Random } from '../src/core/random';
import { DARES } from '../src/game/dares';
import { missionById } from '../src/game/missions';
import { playBattle } from '../tests/bot';
import { dared } from '../tests/typical';

const [games = '6', only = ''] = process.argv.slice(2);

for (const [id, dares] of Object.entries(DARES)) {
  if (only && !only.split(',').includes(id)) continue;
  for (const dare of dares) {
    const line = [`${dare.id} ${dare.who ?? (dare.n || '')} +${dare.pays}`.padEnd(26)];
    for (const [blind, care] of [[false, 1], [false, 0.65], [true, 1], [true, 0.65]] as const) {
      const all = Array.from({ length: Number(games) }, (_, seed) => playBattle(dared(missionById(id)!, dare), { care, blind, random: new Random(seed) }));
      line.push(`${blind ? 'not told' : 'means it'} ${care}: ${all.filter(({ end }) => end.dare!.state === 'won').length}/${all.length}`);
    }
    console.log(line.join('  |  '));
  }
}
