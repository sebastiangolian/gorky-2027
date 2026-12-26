import { told } from '../core/lang';
import type { Campaign } from './campaign';
import type { CrewKind } from './kinds';

/** What makes a boat house a home. None of it helps in a battle: it is for salvage that has nothing better to do. */
export interface Thing {
  id: 'rug' | 'lanterns' | 'photo' | 'chair' | 'gramophone' | 'cat';
  name: string;
  cost: number;
  /** Who comes in for it, and what they say. */
  who: CrewKind;
  says: string;
}

export const THINGS: readonly Thing[] = ([
  { id: 'rug', name: 'A rug', cost: 4, who: 'edda', says: 'It hides the worst of the floor. Do not lift it.' },
  { id: 'lanterns', name: 'Paper lanterns', cost: 5, who: 'juno', says: 'Six lamps, and nobody has to fight for them!' },
  { id: 'photo', name: 'A photograph', cost: 5, who: 'mara', says: 'Everybody in it came home. That is why it hangs here.' },
  { id: 'chair', name: 'An armchair', cost: 6, who: 'hessel', says: 'Forty years on a stool. And nobody told me.' },
  { id: 'gramophone', name: 'A gramophone', cost: 7, who: 'rook', says: 'It knows one song. By Friday so will you.' },
  { id: 'cat', name: 'Biscuits', cost: 9, who: 'edda', says: 'I wrote down biscuits. Nobody said anything about a cat.' },
] as const).map((thing) => ({ ...thing, name: told(thing.name), says: told(thing.says) }));

/** There is time for a home when the lamp burns. */
export const hasHome = (campaign: Campaign): boolean => campaign.stars.lamp !== undefined;

export const furnish = (campaign: Campaign, id: string): Campaign => {
  const thing = THINGS.find((one) => one.id === id);
  if (!thing || !hasHome(campaign) || campaign.home.includes(id) || campaign.salvage < thing.cost) return campaign;
  return { ...structuredClone(campaign), salvage: campaign.salvage - thing.cost, home: [...campaign.home, id] };
};
