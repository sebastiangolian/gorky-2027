import { isBegun, type Campaign } from './campaign';
import { ALL_MISSIONS } from './missions';

/** Rules that are about something in particular. The others hold from the first turn on. */
export type LaterRule = 'cross' | 'guard' | 'light' | 'brine' | 'ring' | 'chest' | 'star' | 'dare' | 'watch';

/** Which of them this game has come to. Read from what is written down anyway, so an old save knows it too. */
export const metRules = (campaign: Campaign | null): ReadonlySet<LaterRule> => {
  const begun = campaign ? ALL_MISSIONS.filter((mission) => isBegun(campaign, mission)) : [];
  const drawn = (letter: RegExp): boolean => begun.some(({ map }) => map.some((row) => letter.test(row)));
  const rules: Record<LaterRule, boolean> = {
    cross: campaign?.met.includes('gaff') === true,
    guard: begun.some(({ ward }) => ward !== undefined),
    light: drawn(/[Ll]/),
    brine: drawn(/,/),
    ring: begun.length > 0,
    chest: drawn(/\$/),
    star: begun.length > 0,
    dare: Object.keys(campaign?.stars ?? {}).length >= 4,
    watch: campaign?.stars.toll !== undefined,
  };
  return new Set((Object.keys(rules) as LaterRule[]).filter((id) => rules[id]));
};
