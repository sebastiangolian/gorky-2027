/** How players of different care do in every mission. Run: npx vite-node scripts/measure.ts [games] [mission] */
import { Random } from '../src/core/random';
import { buy, crewFor, newCampaign, UPGRADES, type Campaign, type Difficulty } from '../src/game/campaign';
import { CREW, type CrewKind } from '../src/game/kinds';
import { MISSIONS } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import { playBattle } from '../tests/bot';

const [games = '6', only = '', difficulty = 'steady'] = process.argv.slice(2);

/** A crew as it usually looks when it gets to a mission: about five salvage spent for each one before. */
export const typical = (index: number, level: Difficulty): Campaign => {
  let campaign = newCampaign(level);
  for (const kind of MISSIONS[index]!.crew) campaign.crew[kind as CrewKind] ??= { hp: CREW[kind as CrewKind].hp, upgrades: [] };
  campaign.salvage = index * 4;
  const random = new Random(index);
  for (let i = 0; i < 40; i++) campaign = buy(campaign, random.pick(UPGRADES).id);
  for (const one of Object.values(campaign.crew)) one.hp = 99;
  return campaign;
};

for (const [i, mission] of MISSIONS.entries()) {
  if (only && !only.split(',').includes(mission.id)) continue;
  const line = [mission.id.padEnd(10)];
  for (const care of [1, 0.6, 0.3]) {
    const all = Array.from({ length: Number(games) }, (_, seed) =>
      playBattle(createBattle(mission, crewFor(typical(i, difficulty as Difficulty), mission), seed + 1, difficulty === 'grim'), { care, random: new Random(seed) }));
    const mean = (pick: (one: (typeof all)[number]) => number): string => (all.reduce((sum, one) => sum + pick(one), 0) / all.length).toFixed(1);
    line.push(`care ${care}: won ${all.filter(({ won }) => won).length}/${all.length} turns ${mean((one) => one.turns)} fell ${mean((one) => one.fallen)} hp-${mean((one) => one.lost)}`);
  }
  console.log(line.join('  |  '));
}
