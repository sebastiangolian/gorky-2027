import { ATTACKS } from './attacks';
import { daresOf, isBegun, type Campaign, type Difficulty } from './campaign';
import { FOES, type FoeKind } from './kinds';
import { ALL_MISSIONS, STORY, type Mission } from './missions';
import { FOE_LETTERS, onLevel } from './setup';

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
    // Drawn on a map, or left by the attack of a creature that has been met.
    brine: drawn(/,/) || campaign?.met.some((kind) => FOES[kind as FoeKind]?.attacks.some((id) => ATTACKS[id].brine)) === true,
    ring: begun.length > 0,
    chest: drawn(/\$/),
    star: begun.length > 0,
    dare: campaign !== null && ALL_MISSIONS.some((mission) => daresOf(campaign, mission).length > 0),
    watch: campaign?.stars.toll !== undefined,
  };
  return new Set((Object.keys(rules) as LaterRule[]).filter((id) => rules[id]));
};

/** So many missions back somebody still knows what they have met there. */
const BACK = 3;
/** What comes up after this turn many never see: by then they have won. */
const EARLY = 4;

const LEVELS: readonly Difficulty[] = ['calm', 'steady', 'grim'];

/** The creatures that a mission shows to whoever plays it on this level. */
const shownIn = (mission: Mission, level: Difficulty): Set<FoeKind> => {
  const { map, waves = {} } = onLevel(mission, level);
  const early = Object.entries(waves).flatMap(([turn, kinds]) => (Number(turn) <= EARLY ? kinds : []));
  const kinds = [...map.flatMap((row) => [...row].flatMap((letter) => FOE_LETTERS[letter] ?? [])), ...early];
  return new Set(kinds.flatMap((kind) => [kind, FOES[kind].splits?.kind ?? [], FOES[kind].calls?.kind ?? []].flat()));
};

/** Those it shows on every level. On which one a mission was won is not written down, and a reminder too many does less harm than one too few. */
const shownOnAll = (mission: Mission): FoeKind[] => {
  const [first, ...others] = LEVELS.map((level) => shownIn(mission, level));
  return [...first!].filter((kind) => others.every((shown) => shown.has(kind)));
};

/**
 * Creatures one has met, but not in the last missions of the story that were won. Their name alone says little by now. It is read from
 * what is written down anyway.
 */
export const faded = ({ stars, met }: Pick<Campaign, 'stars' | 'met'>): ReadonlySet<FoeKind> => {
  const last = STORY.filter(({ id }) => stars[id] !== undefined).slice(-BACK);
  const fresh = new Set(last.flatMap(shownOnAll));
  return new Set(last.length < BACK ? [] : (met as FoeKind[]).filter((kind) => kind in FOES && !fresh.has(kind)));
};
