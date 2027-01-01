import { listed, small, spoken, t } from '../core/lang';
import type { Attack, AttackId } from './attacks';
import { DARES, isDone, shortOf, taskOf, type Dare } from './dares';
import type { Fireside } from './fireside';
import { HELPS, HINDERS, type Help } from './helps';
import type { Ending } from './hindsight';
import { CREW, CREW_KINDS, FOES, type CrewKind, type FoeKind } from './kinds';
import { EBB_ASIDE, EBB_MISSIONS, missionById, STORY, WAY_MISSIONS, type Mission } from './missions';
import { recruit, type Fighter } from './setup';
import type { Battle } from './state';

export type Difficulty = 'calm' | 'steady' | 'grim';

export interface Upgrade {
  id: string;
  who: CrewKind;
  name: string;
  text: string;
  cost: number;
  hp?: number;
  move?: number;
  learns?: AttackId;
  mod?: readonly [AttackId, Partial<Attack>];
  /** Stays in place when the deck of a ship tilts. */
  grip?: true;
  /** A mission that has to be won before anybody would want it. */
  after?: string;
  /** Another upgrade that has to come first. */
  needs?: string;
}

const life = (who: CrewKind): Upgrade => ({ id: `${who}-life`, who, name: 'Thick coat', text: '+2 health', cost: 3, hp: 2 });
const grip = (who: CrewKind): Upgrade => ({ id: `${who}-grip`, who, name: 'Sea legs', text: 'Stays in place when the deck tilts', cost: 3, grip: true, after: 'nine' });

/** What an upgrade changes about an attack is kept in battles, so that stays in English until it is shown. */
export const UPGRADES: readonly Upgrade[] = ([
  { id: 'mara-anchor', who: 'mara', name: 'Anchor swing', text: 'New attack: hits and pushes everything around her', cost: 3, learns: 'anchor' },
  { id: 'mara-hook', who: 'mara', name: 'Long hook', text: 'Boat hook pushes 2', cost: 3, mod: ['hook', { push: 2 }] },
  { id: 'mara-harpoon', who: 'mara', name: 'Barbed head', text: 'Harpoon: 3 damage', cost: 4, mod: ['harpoon', { damage: 3 }] },
  { id: 'mara-anchor2', who: 'mara', name: 'Second anchor', text: 'Anchor swing: 3 uses', cost: 5, needs: 'mara-anchor', mod: ['anchor', { charges: 3 }] },
  life('mara'),
  { id: 'rook-worklamp', who: 'rook', name: 'Work lamp', text: 'New skill: puts up a lamp next to him', cost: 3, learns: 'worklamp' },
  { id: 'rook-arc', who: 'rook', name: 'Second battery', text: 'Arc welder: 4 damage', cost: 4, mod: ['arc', { damage: 4 }] },
  { id: 'rook-rivet', who: 'rook', name: 'Hot rivets', text: 'Rivet gun sets fire to the cell it hits', cost: 5, mod: ['rivet', { fire: 1, text: 'Hits the first target in a line, and leaves a fire there: light to see by, and 1 more damage to whatever stays in it.' }] },
  { id: 'rook-worklamp2', who: 'rook', name: 'Heavy stand', text: 'Work lamp: 4 uses', cost: 4, needs: 'rook-worklamp', mod: ['worklamp', { charges: 4 }] },
  { id: 'rook-boots', who: 'rook', name: 'Lighter tanks', text: 'Moves 4 cells', cost: 4, move: 1 },
  life('rook'),
  { id: 'juno-patch', who: 'juno', name: 'First aid', text: 'New skill, Patch up: gives back 3 health', cost: 2, learns: 'patch' },
  { id: 'juno-patch2', who: 'juno', name: 'Field kit', text: 'Patch up: gives back 5 health', cost: 5, needs: 'juno-patch', mod: ['patch', { heal: 5, text: 'Gives back 5 health to a friend next to you, or to yourself.' }] },
  { id: 'juno-flare', who: 'juno', name: 'Flare belt', text: 'Flare: 5 uses', cost: 3, mod: ['flare', { charges: 5 }] },
  { id: 'juno-knife', who: 'juno', name: 'Whetstone', text: 'Dive knife: 3 damage', cost: 4, mod: ['knife', { damage: 3 }] },
  { id: 'juno-fins', who: 'juno', name: 'Light boots', text: 'Moves 5 cells', cost: 3, move: 1 },
  life('juno'),
  { id: 'hessel-foghorn', who: 'hessel', name: 'Foghorn', text: 'New skill: pushes everything around him 2 cells', cost: 3, learns: 'foghorn' },
  { id: 'hessel-oil', who: 'hessel', name: 'Good oil', text: 'Lamp oil: 2 damage', cost: 4, mod: ['oil', { damage: 2 }] },
  { id: 'hessel-oil2', who: 'hessel', name: 'More oil', text: 'Lamp oil: 4 uses', cost: 5, needs: 'hessel-oil', mod: ['oil', { charges: 4 }] },
  { id: 'hessel-mirror', who: 'hessel', name: 'Silvered glass', text: 'Mirror pushes 1', cost: 4, mod: ['mirror', { push: 1, text: 'A beam through everything in a line. Lights its path and pushes 1.' }] },
  life('hessel'),
  { id: 'edda-keg', who: 'edda', name: 'Powder keg', text: 'New skill: rolls a barrel next to her', cost: 3, learns: 'keg' },
  { id: 'edda-weight', who: 'edda', name: 'Seven pounder', text: 'Shop weight pushes 1', cost: 4, mod: ['weight', { push: 1 }] },
  { id: 'edda-arm', who: 'edda', name: 'Good arm', text: 'Shop weight flies 4 cells', cost: 4, mod: ['weight', { range: 4 }] },
  { id: 'edda-rope', who: 'edda', name: 'Spare coil', text: 'Life line: 5 uses', cost: 3, mod: ['rope', { charges: 5 }] },
  { id: 'edda-keg2', who: 'edda', name: 'Back room', text: 'Powder keg: 3 uses', cost: 4, needs: 'edda-keg', mod: ['keg', { charges: 3 }] },
  life('edda'),
  ...CREW_KINDS.map(grip),
] as Upgrade[]).map((upgrade) => spoken(upgrade, 'name', 'text'));

export interface Member {
  hp: number;
  upgrades: string[];
}

export interface Campaign {
  difficulty: Difficulty;
  /** Missions that were won on Grim. Their stars look different. */
  grim: string[];
  salvage: number;
  /** Stars for every finished mission: 1 for the goal, 1 if nobody fell, 1 for all crates or for being quick. */
  stars: Record<string, number>;
  crew: Partial<Record<CrewKind, Member>>;
  /** Longest night watch. */
  watch: number;
  /** The same on the deck of the Petrel. */
  sea?: number;
  /** Creatures the player has already been told about. */
  met: FoeKind[];
  /** Explanations that have been shown. */
  learned: string[];
  /** What has been put into the boat house. */
  home: string[];
  /** The fewest turns every mission has been won in. Those of older versions are not known. */
  quickest?: Record<string, number>;
  /** Dares that have been won, by their ids. */
  dares?: string[];
  /** The mission that was lost last, until one is won. */
  lost?: string;
  /** What the last defeat was like, and where, until that mission is won. */
  ended?: { of: string; how: Ending };
  /** Helps from other missions that somebody has pointed to after a defeat, by id. */
  ways?: string[];
  /** New missions won in a row at the first try and with every star. */
  clean?: number;
  /** What the crew talks about in the camp. */
  fire?: Fireside;
  /** What could be had when the camp was last visited. */
  seen?: string[];
  /** The day of the last visit, as `recap.ts` counts days. */
  visited?: number;
}

const CALM_HP = 3;
/** Somebody new, in full health. */
const member = (kind: CrewKind, difficulty: Difficulty): Member => ({ hp: CREW[kind].hp + (difficulty === 'calm' ? CALM_HP : 0), upgrades: [] });

export const newCampaign = (difficulty: Difficulty): Campaign => ({ difficulty, salvage: 0, stars: {}, crew: { mara: member('mara', difficulty), rook: member('rook', difficulty) }, grim: [], watch: 0, met: [], learned: [], home: [] });

export const upgradesOf = (campaign: Campaign, kind: CrewKind): Upgrade[] => UPGRADES.filter(({ id }) => campaign.crew[kind]?.upgrades.includes(id));

export const maxHp = (campaign: Campaign, kind: CrewKind): number =>
  CREW[kind].hp + (campaign.difficulty === 'calm' ? CALM_HP : 0) + upgradesOf(campaign, kind).reduce((sum, { hp = 0 }) => sum + hp, 0);

/** On Calm everybody is always well. What is written down is what they have on any other level. */
export const healthOf = (campaign: Campaign, kind: CrewKind): number => {
  const most = maxHp(campaign, kind);
  return campaign.difficulty === 'calm' ? most : Math.min(most, campaign.crew[kind]?.hp ?? most);
};

export const fighter = (campaign: Campaign, kind: CrewKind): Fighter => {
  const base = recruit(kind);
  const one: Fighter = { ...base, maxHp: maxHp(campaign, kind), hp: healthOf(campaign, kind) };
  for (const { move = 0, learns, mod, grip: holds } of upgradesOf(campaign, kind)) {
    if (holds) one.grip = true;
    one.move += move;
    if (learns) one.attacks.push(learns);
    if (mod) one.mods[mod[0]] = { ...one.mods[mod[0]], ...mod[1] };
  }
  return one;
};

export const crewFor = (campaign: Campaign, { crew, lends }: Mission): Fighter[] => crew.map((kind) => {
  const one = fighter(campaign, kind);
  if (lends?.who !== kind) return one;
  if (!one.attacks.includes(lends.skill)) one.attacks.push(lends.skill);
  one.mods[lends.skill] = { ...one.mods[lends.skill], charges: lends.uses };
  return one;
});

export const isOpen = (campaign: Campaign, mission: Mission): boolean => {
  if (mission.opens) return campaign.stars[mission.opens] !== undefined;
  const i = STORY.indexOf(mission);
  return i <= 0 || campaign.stars[STORY[i - 1]!.id] !== undefined;
};
/** The chart it is on can be seen. Missions of a chapter that has not begun are not named. */
export const isCharted = (campaign: Campaign, mission: Mission): boolean =>
  WAY_MISSIONS.includes(mission) ? campaign.stars.nine !== undefined : !(EBB_MISSIONS.includes(mission) || EBB_ASIDE.includes(mission)) || lampBurns(campaign);
/** Whoever has stood on this board before, also without winning, has heard the talk in front of it. */
export const isBegun = ({ stars, lost, learned }: Campaign, { id }: Pick<Mission, 'id'>): boolean => stars[id] !== undefined || lost === id || learned.includes(`begun-${id}`);
export const nextMission = (campaign: Campaign): Mission | undefined => STORY.find((mission) => campaign.stars[mission.id] === undefined);
/** The next mission of the story that somebody takes part in, after the one that is about to begin. What is on no chart yet is not given away. */
export const nextFor = (campaign: Campaign, kind: CrewKind, ahead?: Mission): Mission | undefined =>
  STORY.find((mission) => mission !== ahead && campaign.stars[mission.id] === undefined && mission.crew.includes(kind) && isCharted(campaign, mission));
/** Between the first chapter and the night in which it comes home there is only sand around the island. */
export const seaIsOut = ({ stars }: Campaign): boolean => stars.lamp !== undefined && stars.tide === undefined;
/** On the way home the camp is aboard the Petrel. */
export const atSea = ({ stars }: Pick<Campaign, 'stars'>): boolean => stars.nine !== undefined && stars.wake === undefined;
/** The first chapter is over. From here on it is light on the island. */
export const lampBurns = (campaign: Campaign | null): boolean => campaign?.stars.lamp !== undefined;

/** The missions that teach the game have enough to tell. Until they are won nobody is dared to do anything there. */
const TAUGHT = 4;
/** What the crew can be dared to do in a mission. Somebody can only stay at home when their part of the story has been told. */
export const daresOf = (campaign: Campaign, { id }: Pick<Mission, 'id'>): readonly Dare[] => {
  const won = campaign.stars[id] !== undefined;
  const early = STORY.slice(0, TAUGHT).some((mission) => mission.id === id);
  return (DARES[id] ?? []).filter(({ kind }) => won || (!early && kind !== 'few'));
};
export const hasDared = ({ dares = [] }: Campaign, dare: Dare): boolean => isDone(dares, dare);

export type Part = 'mission' | 'chests' | 'stars' | 'great creature' | 'Grim' | 'dare';

export interface Reward {
  stars: number;
  nobodyFell: boolean;
  /** All crates open, or in time where the crates are the goal. */
  extra: boolean;
  salvage: number;
  /** What the salvage is made of. */
  parts: readonly (readonly [Part, number])[];
  joined: CrewKind | null;
  /** Somebody was hurt, and got some health back. */
  rested: boolean;
  /** What waits somewhere else from now on. */
  helps: readonly Help[];
  /** What was a dare there and has been done without anybody having dared the crew. */
  chance: readonly string[];
  /** In how many turns, and the fewest before that, if they are known. Nothing where the turns are always the same. */
  turns: { now: number; best?: number } | null;
  /** What the crew had dared to do, if anything. */
  dare: { task: string; won: boolean; /** What was still missing at the end. */ short?: string; /** What else the crew can be dared to do there. */ open: readonly string[]; /** Who stayed in the camp for it. */ home?: CrewKind } | null;
}

export const chestsIn = ({ map }: Pick<Mission, 'map'>): number => map.join('').split('$').length - 1;

/** Works out what a won mission brings, and writes it down. */
export const finish = (campaign: Campaign, mission: Mission, battle: Battle): { campaign: Campaign; reward: Reward } => {
  const after = structuredClone(campaign);
  const first = campaign.stars[mission.id] === undefined;
  const nobodyFell = battle.fallen.length === 0;
  const extra = mission.par ? battle.turn <= mission.par : battle.crates >= chestsIn(mission);
  const stars = 1 + Number(nobodyFell) + Number(extra);
  const before = campaign.stars[mission.id] ?? 0;
  // Playing a mission again pays only for new stars, and once for winning it on Grim.
  const { goal } = mission;
  const { dare } = battle;
  const dared = dare?.state === 'won';
  const chance = (battle.chance ?? []).filter((one) => one.state === 'won' && !hasDared(campaign, one) && one.id !== dare?.id);
  const parts = ([
    ['mission', first ? 2 : 0],
    ['chests', first ? battle.salvage : 0],
    ['stars', Math.max(0, stars - Math.max(1, before))],
    ['great creature', first && goal.kind === 'hunt' && FOES[goal.foe].boss ? 2 : 0],
    ['Grim', battle.grim && !campaign.grim.includes(mission.id) ? 2 : 0],
    ['dare', (dared && !hasDared(campaign, dare) ? dare.pays : 0) + chance.reduce((sum, { pays }) => sum + pays, 0)],
  ] as const).filter(([, amount]) => amount > 0);
  const salvage = parts.reduce((sum, [, amount]) => sum + amount, 0);
  after.stars[mission.id] = Math.max(before, stars);
  if (first) after.clean = stars === 3 && campaign.lost !== mission.id ? (campaign.clean ?? 0) + 1 : 0;
  delete after.lost;
  if (after.ended?.of === mission.id) delete after.ended;
  if (battle.grim && !after.grim.includes(mission.id)) after.grim.push(mission.id);
  const fresh = [...(dared && !hasDared(campaign, dare) ? [dare.id] : []), ...chance.map(({ id }) => id)];
  if (fresh.length > 0) after.dares = [...(campaign.dares ?? []), ...fresh];
  const best = campaign.quickest?.[mission.id];
  after.quickest = { ...campaign.quickest, [mission.id]: Math.min(battle.turn, best ?? Infinity) };
  after.salvage += salvage;
  const joined = mission.joins && !after.crew[mission.joins] ? mission.joins : null;
  if (joined) after.crew[joined] = member(joined, after.difficulty);
  let rested = false;
  for (const kind of CREW_KINDS) {
    const one = after.crew[kind];
    if (!one) continue;
    const most = maxHp(after, kind);
    // Everyone rests a little, also whoever stayed in the camp. Whoever fell comes back with half their health.
    const hp = battle.fallen.includes(kind) ? 0 : battle.units.find((unit) => unit.kind === kind)?.hp ?? one.hp;
    one.hp = after.difficulty === 'calm' ? most : hp ? Math.min(most, Math.max(Math.ceil(most / 2), hp + 2)) : Math.ceil(most / 2);
    if (one.hp > hp) rested = true;
  }
  return { campaign: after, reward: { stars, nobodyFell, extra, salvage, parts, joined, rested, helps: first ? HELPS.filter(({ from }) => from === mission.id) : [], chance: chance.map(taskOf), turns: goal.kind === 'survive' ? null : { now: battle.turn, ...(best === undefined ? {} : { best }) }, dare: dare ? { task: taskOf(dare), won: dared, ...(dared ? {} : { short: shortOf(dare, battle) }), open: daresOf(after, mission).filter((one) => one.id !== dare.id && !hasDared(after, one)).map(taskOf), ...(dare.kind === 'few' && dare.who ? { home: dare.who } : {}) } : null } };
};

/** Can this be bought at all, whatever it costs? */
export const isOffered = (campaign: Campaign, { id, who, needs, after }: Upgrade): boolean => {
  const own = campaign.crew[who]?.upgrades;
  return own !== undefined && !own.includes(id) && (!needs || own.includes(needs)) && (!after || campaign.stars[after] !== undefined);
};

export const buy = (campaign: Campaign, id: string): Campaign => {
  const upgrade = UPGRADES.find((one) => one.id === id);
  if (!upgrade || !isOffered(campaign, upgrade) || campaign.salvage < upgrade.cost) return campaign;
  const after = structuredClone(campaign);
  after.salvage -= upgrade.cost;
  const one = after.crew[upgrade.who]!;
  one.upgrades.push(id);
  one.hp += upgrade.hp ?? 0;
  return after;
};

/** Takes something back into the store for its full price, and with it whatever was built on it. */
export const giveBack = (campaign: Campaign, id: string): Campaign => {
  const upgrade = UPGRADES.find((one) => one.id === id);
  if (!upgrade || !campaign.crew[upgrade.who]?.upgrades.includes(id)) return campaign;
  let after = UPGRADES.filter(({ needs }) => needs === id).reduce((now, one) => giveBack(now, one.id), structuredClone(campaign));
  after = structuredClone(after);
  after.salvage += upgrade.cost;
  const one = after.crew[upgrade.who]!;
  one.upgrades = one.upgrades.filter((own) => own !== id);
  one.hp = Math.max(1, Math.min(one.hp - (upgrade.hp ?? 0), maxHp(after, upgrade.who)));
  return after;
};

/** Another level for the missions from now on. What has been won and bought stays. */
export const changeLevel = (campaign: Campaign, difficulty: Difficulty): Campaign => {
  const after = { ...structuredClone(campaign), difficulty, clean: 0 };
  delete after.lost;
  for (const kind of CREW_KINDS) {
    const one = after.crew[kind];
    if (one) one.hp = Math.min(one.hp, maxHp(after, kind));
  }
  return after;
};

/**
 * The same from the pause page. The battle under way goes on as it was set up, and it keeps a hold of the lists of what it has met
 * and taught: those stay the very same ones.
 */
export const changeLevelAmidBattle = (campaign: Campaign, difficulty: Difficulty): Campaign => {
  if (difficulty === campaign.difficulty) return campaign;
  const { met, learned } = campaign;
  return { ...changeLevel(campaign, difficulty), met, learned };
};

export const lose = (campaign: Campaign, mission: Mission, how?: Ending): Campaign => ({ ...campaign, lost: mission.id, clean: 0, ...(how ? { ended: { of: mission.id, how } } : {}) });

/**
 * What would help whoever has been beaten here, if it can be had right now and nobody has pointed to it before. One at a time, and never
 * the same twice: it is an offer and not a reproach.
 */
export const wayTo = (campaign: Campaign, { id }: Pick<Mission, 'id'>, dare?: Pick<Dare, 'id'>): Help | undefined =>
  HELPS.find((one) => one.to === id && !(dare && HINDERS[dare.id]?.includes(one.id)) && one.way !== undefined && campaign.stars[one.from] === undefined && isOpen(campaign, missionById(one.from)!) && !campaign.ways?.includes(one.id));

/** Forgets the last defeat: the campaign from before it knows what had been lost and won in a row, what there was to talk about, and what had been pointed to. */
export const unlose = (campaign: Campaign, { lost, clean, fire, ended, ways }: Pick<Campaign, 'lost' | 'clean' | 'fire' | 'ended' | 'ways'>): Campaign => {
  const after = { ...campaign, clean: clean ?? 0 };
  delete after.lost;
  delete after.fire;
  delete after.ended;
  delete after.ways;
  return { ...after, ...(ways ? { ways } : {}), ...(lost === undefined ? {} : { lost }), ...(ended ? { ended } : {}), ...(fire ? { fire } : {}) };
};

/** The level to offer to somebody who has just lost the same mission for the second time in a row. */
export const easier = ({ lost, difficulty }: Campaign, mission: Mission): Difficulty | null =>
  lost !== mission.id || difficulty === 'calm' ? null : difficulty === 'grim' ? 'steady' : 'calm';

const CLEAN = 3;
/** The end of a battle, as far as the health of the crew goes. */
type Ended = Pick<Battle, 'units' | 'fallen'>;

/** A crew that ends with less than half of its health together has not had it easy, whatever its stars say. */
const hale = (campaign: Campaign, { units, fallen }: Ended): boolean => {
  const crew = units.filter((unit) => unit.side === 'crew');
  const most = crew.reduce((sum, unit) => sum + unit.maxHp, 0) + fallen.reduce((sum, kind) => sum + maxHp(campaign, kind), 0);
  return crew.reduce((sum, unit) => sum + unit.hp, 0) * 2 >= most;
};

/** The level to offer to somebody who wins everything. Whoever has said no is not asked again. */
export const harder = (campaign: Campaign, after?: Ended): Difficulty | null => {
  const { clean = 0, difficulty, learned } = campaign;
  const next = difficulty === 'calm' ? 'steady' : 'grim';
  return (after !== undefined && !hale(campaign, after)) || clean < CLEAN || difficulty === 'grim' || learned.includes(`level-${next}`) ? null : next;
};

/** From this place in the story on, the ninth mission, the middle setting is harder. */
const HARDER_FROM = 8;
/** What is written among the lessons once a darker night has been spoken of. */
export const DARKER = 'darker-night';
/**
 * Should somebody on Steady hear, after this win, that the night can be made darker? Yes if it was the latest mission of the story, the
 * last three of those, all from the ninth on, have three stars, and the last three first wins were clean: no defeat in between.
 */
export const smooth = (campaign: Campaign, { id }: Pick<Mission, 'id'>, after?: Ended): boolean => {
  if (after && !hale(campaign, after)) return false;
  const { clean = 0, difficulty, learned, stars } = campaign;
  const last = STORY.filter((mission) => stars[mission.id] !== undefined).slice(-CLEAN);
  return difficulty === 'steady' && clean >= CLEAN && !learned.includes(DARKER) && last.length === CLEAN && last.at(-1)!.id === id
    && last.every((mission) => STORY.indexOf(mission) >= HARDER_FROM && stars[mission.id] === 3);
};

export const TREAT_COST = 1;
export const treat = (campaign: Campaign, kind: CrewKind): Campaign => {
  const one = campaign.crew[kind];
  if (!one || campaign.salvage < TREAT_COST || healthOf(campaign, kind) >= maxHp(campaign, kind)) return campaign;
  const after = structuredClone(campaign);
  after.salvage -= TREAT_COST;
  after.crew[kind]!.hp = maxHp(campaign, kind);
  return after;
};

/** What can be had in the camp right now. */
const offers = (campaign: Campaign): string[] => [
  ...UPGRADES.filter((upgrade) => isOffered(campaign, upgrade) && upgrade.cost <= campaign.salvage).map(({ id }) => id),
  ...(campaign.salvage >= TREAT_COST ? CREW_KINDS.filter((kind) => campaign.crew[kind] && healthOf(campaign, kind) < maxHp(campaign, kind)).map((kind) => `treat-${kind}`) : []),
];

/** Is there anything to get that was not there at the last visit? */
export const canSpend = (campaign: Campaign): boolean => offers(campaign).some((id) => !campaign.seen?.includes(id));

/** Whoever is in the camp has seen what there is. */
export const see = (campaign: Campaign): Campaign => ({ ...campaign, seen: offers(campaign) });

/** Who stays behind and who comes along in the next mission of the story, compared with the one before. */
export const crewChange = (campaign: Campaign): { next: Mission; stays: CrewKind[]; comes: CrewKind[] } | null => {
  const next = nextMission(campaign);
  const before = next && STORY[STORY.indexOf(next) - 1];
  if (!next || !before || !isCharted(campaign, next)) return null;
  const stays = before.crew.filter((kind) => !next.crew.includes(kind));
  const comes = next.crew.filter((kind) => !before.crew.includes(kind));
  return stays.length + comes.length > 0 ? { next, stays, comes } : null;
};

/** The same in words. */
export const changeLine = ({ next, stays, comes }: { next: Pick<Mission, 'id'>; stays: readonly CrewKind[]; comes: readonly CrewKind[] }): string => {
  const names = (crew: readonly CrewKind[]): string => listed(crew.map((kind) => CREW[kind].name));
  return [
    // Out at sea there is nobody to leave at home: somebody has to steer.
    stays.length === 0 ? '' : stays.length === 1 && WAY_MISSIONS.some(({ id }) => id === next.id) ? t('{names} stays at the wheel.', { names: names(stays) }) : stays.length === 1 ? t('{names} stays in the camp.', { names: names(stays) }) : t('{names} stay in the camp.', { names: names(stays) }),
    comes.length === 0 ? '' : comes.length === 1 ? t('{names} comes with you.', { names: names(comes) }) : t('{names} come with you.', { names: names(comes) }),
  ].filter(Boolean).join(' ');
};

/** Helps that can still be had. A single one is said with the place where it waits, unless that is on no chart yet: with more of them the places are on the back of the card, where there is room. */
export const wanting = (campaign: Campaign, helps: readonly Help[]): string =>
  listed(helps.map(({ name, from }) => {
    const source = missionById(from)!;
    return helps.length === 1 && isCharted(campaign, source) ? `${small(name)} (${source.name})` : small(name);
  }));

/** Where a tap on that line leads, if there is only one place it can mean, and it can be gone to. */
export const leadsTo = (campaign: Campaign, helps: readonly Help[]): string | null => {
  const source = helps.length === 1 ? missionById(helps[0]!.from)! : null;
  return source && isCharted(campaign, source) && isOpen(campaign, source) ? source.id : null;
};
