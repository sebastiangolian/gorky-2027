import { Random } from '../src/core/random';
import { buy, crewFor, newCampaign, UPGRADES, type Campaign, type Difficulty } from '../src/game/campaign';
import { sent, taken, type Dare } from '../src/game/dares';
import { CREW } from '../src/game/kinds';
import { ALL_MISSIONS, STORY, type Mission } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import type { Battle } from '../src/game/state';

/** A crew as it usually looks when it gets to a mission: about four salvage spent for each one before. */
export const typical = (mission: Mission, level: Difficulty): Campaign => {
  // Side missions are usually played as soon as they open.
  const index = mission.opens ? STORY.findIndex(({ id }) => id === mission.opens) + 1 : STORY.indexOf(mission);
  let campaign = newCampaign(level);
  for (const kind of mission.crew) campaign.crew[kind] ??= { hp: CREW[kind].hp, upgrades: [] };
  campaign.salvage = index * 4;
  const random = new Random(index);
  for (let i = 0; i < 40; i++) campaign = buy(campaign, random.pick(UPGRADES).id);
  for (const one of Object.values(campaign.crew)) one.hp = 99;
  return campaign;
};

/** A mission with a dare, as the game begins it on the middle level: creatures come up where they do for everybody, unless there is another seed. */
export const dared = (mission: Mission, dare: Dare, seed = 0): Battle =>
  ({ ...createBattle(mission, sent(crewFor(typical(mission, 'steady'), mission), dare), seed || ALL_MISSIONS.indexOf(mission) * 97 + 11), dare: taken(dare) });
