/**
 * How hard the dares are. Somebody who tries for it with the light bulb, who knows only what the board shows; a bot that means it and knows where
 * the creatures will walk; and one that has not been told: what that one wins anyway is too easy.
 * Where a mission has two, it also says how often whoever won this one would have won the other with the same battle: then they are not two dares.
 * Run: npx vite-node scripts/dares.ts [games] [mission,mission]
 */
import { Random } from '../src/core/random';
import { run } from '../src/game/battle';
import { DARES, judge, taken, type Dare } from '../src/game/dares';
import { missionById } from '../src/game/missions';
import type { Battle, Command } from '../src/game/state';
import { obey, playBattle } from '../tests/bot';
import { dared } from '../tests/typical';

const [games = '6', only = ''] = process.argv.slice(2);

/** Would this dare have been won by the same orders? */
const alike = (start: Battle, log: readonly Command[], other: Dare): boolean => {
  let [battle, dare] = [start, taken(other)];
  for (const command of log) {
    const { battle: after, events } = run(battle, command);
    dare = judge(dare, battle, command, events, after);
    battle = after;
  }
  return dare.state === 'won';
};

for (const [id, dares] of Object.entries(DARES)) {
  if (only && !only.split(',').includes(id)) continue;
  for (const dare of dares) {
    const line = [`${dare.id} ${dare.who ?? (dare.n || '')} +${dare.pays}`.padEnd(26)];
    // Somebody who stays at home cannot be judged by what the others do.
    const other = dares.find((one) => one !== dare && one.kind !== 'few');
    let [won, both] = [0, 0];
    // It always gives the same advice on the same board, so the creatures come up elsewhere in every game but the first.
    const bulb = Array.from({ length: Number(games) }, (_, seed) => playBattle(dared(missionById(id)!, dare, seed), obey()).end.dare!.state === 'won');
    line.push(`bulb: ${bulb.filter(Boolean).length}/${bulb.length}`);
    for (const [blind, care] of [[false, 1], [false, 0.65], [true, 1], [true, 0.65]] as const) {
      const all = Array.from({ length: Number(games) }, (_, seed) => {
        const start = dared(missionById(id)!, dare);
        const log: Command[] = [];
        const wins = playBattle(start, { care, blind, log, random: new Random(seed) }).end.dare!.state === 'won';
        if (wins && !blind) won += 1;
        if (wins && !blind && other && alike(start, log, other)) both += 1;
        return wins;
      });
      line.push(`${blind ? 'not told' : 'means it'} ${care}: ${all.filter(Boolean).length}/${all.length}`);
    }
    if (other) line.push(`${other.id} as well: ${both}/${won}`);
    console.log(line.join('  |  '));
  }
}
