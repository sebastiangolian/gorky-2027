import { Random } from '../src/core/random';
import { buy, newCampaign, UPGRADES, type Campaign, type Difficulty } from '../src/game/campaign';
import { CREW } from '../src/game/kinds';
import { STORY, WAY_MISSIONS, type Mission } from '../src/game/missions';

/** A crew as it usually looks when it gets to a mission: about four salvage spent for each one before. */
export const typical = (mission: Mission, level: Difficulty): Campaign => {
  // Side missions are usually played as soon as they open.
  const index = mission.opens ? STORY.findIndex(({ id }) => id === mission.opens) + 1 : [...STORY, ...WAY_MISSIONS].indexOf(mission);
  let campaign = newCampaign(level);
  for (const kind of mission.crew) campaign.crew[kind] ??= { hp: CREW[kind].hp, upgrades: [] };
  campaign.salvage = index * 4;
  const random = new Random(index);
  for (let i = 0; i < 40; i++) campaign = buy(campaign, random.pick(UPGRADES).id);
  for (const one of Object.values(campaign.crew)) one.hp = 99;
  return campaign;
};
