/**
 * What the helps from other missions are worth: every mission that has some, without them, with each one and with all.
 * Run: npx vite-node scripts/helps.ts [games] [mission,mission] [level] [care,care] [dares]
 */
import { Random } from '../src/core/random';
import { crewFor, type Difficulty } from '../src/game/campaign';
import { DARES, sent, taken, type Dare } from '../src/game/dares';
import { helped, HELPS, type Help } from '../src/game/helps';
import { missionById, type Mission } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import { playBattle } from '../tests/bot';
import { typical } from '../tests/typical';

const [games = '10', only = '', level = 'steady', cares = '1,0.65,0.35', dares = ''] = process.argv.slice(2);

const measure = (mission: Mission, helps: readonly Help[], care: number, dare?: Dare, blind = false): string => {
  const crew = sent(crewFor(typical(mission, level as Difficulty), mission), dare);
  const all = Array.from({ length: Number(games) }, (_, seed) =>
    playBattle({ ...createBattle(helped(mission, helps), crew, seed + 1, level as Difficulty), ...(dare ? { dare: taken(dare) } : {}) }, { care, blind, random: new Random(seed) }));
  const mean = (pick: (one: (typeof all)[number]) => number): string => (all.reduce((sum, one) => sum + pick(one), 0) / all.length).toFixed(1);
  if (dare) return `${blind ? 'not told' : 'means it'} ${care}: ${all.filter(({ end }) => end.dare!.state === 'won').length}`;
  return `${care}: won ${all.filter(({ won }) => won).length} turns ${mean(({ turns }) => turns)} fell ${mean(({ fallen }) => fallen)} hp-${mean(({ lost }) => lost)}`;
};

for (const id of new Set(HELPS.map(({ to }) => to))) {
  if (only && !only.split(',').includes(id)) continue;
  const mission = missionById(id)!;
  const own = HELPS.filter(({ to }) => to === id);
  const sets: [string, Help[]][] = [['-', []], ...own.map((one): [string, Help[]] => [one.from, [one]]), ...(own.length > 1 ? [['all', own] as [string, Help[]]] : [])];
  for (const [name, helps] of sets) {
    const about = `${level} ${id.padEnd(9)} ${name.padEnd(10)}`;
    if (!dares) console.log(`${about} | ${cares.split(',').map((care) => measure(mission, helps, Number(care))).join(' | ')}`);
    else for (const dare of DARES[id] ?? []) console.log(`${about} ${dare.id.padEnd(16)} | ${[false, true].flatMap((blind) => cares.split(',').map((care) => measure(mission, helps, Number(care), dare, blind))).join(' | ')}`);
  }
}
