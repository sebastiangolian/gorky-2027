import type { Language } from './core/lang';
import { isCount, isName, isRecord } from './core/read';
import type { Campaign } from './game/campaign';
import type { DailyRecord } from './game/daily';
import { CREW, CREW_KINDS, FOES, WARDS, type FoeKind, type WardKind } from './game/kinds';
import { DARE_KINDS, dareById, isWhole, taken, type Dared, type DareKind } from './game/dares';
import { readDeeds } from './game/deeds';
import { readFalls } from './game/falls';
import { readFire } from './game/fireside';
import { isEnding } from './game/hindsight';
import { HELPS } from './game/helps';
import { FEATS, readTally, type FeatId } from './game/feats';
import { missionById } from './game/missions';
import { RIDDLES } from './game/riddles';
import { THINGS } from './game/home';
import type { Battle } from './game/state';
import { readBoard, readCommand } from './game/whole';
import { PALETTES } from './render/themes';

export interface Settings {
  sound: boolean;
  music: boolean;
  quality: 'low' | 'medium' | 'high';
}

export interface Saved {
  campaign: Campaign | null;
  settings: Settings;
}

type Kept = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const memory = new Map<string, string>();
const MEMORY: Kept = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => void memory.set(key, value), removeItem: (key) => void memory.delete(key) };
/** A browser that blocks cookies does not even let one look. Then the game lasts for as long as the page. */
const kept = (): Kept => {
  try {
    localStorage.getItem(KEY);
    return localStorage;
  } catch {
    return MEMORY;
  }
};

/** What did not get into the storage the last time it was written. It is only in the memory of the page. */
const unsaved = new Set<string>();
export const allSaved = (): boolean => unsaved.size === 0;
/** Storage can be full or closed. The game goes on without it for as long as the page is open. */
const write = (key: string, storage: object, work: () => void): void => {
  try {
    work();
    if (storage === MEMORY) unsaved.add(key);
    else unsaved.delete(key);
  } catch {
    unsaved.add(key);
  }
};

const KEY = 'saltlight';
export const DEFAULTS: Settings = { sound: true, music: true, quality: 'high' };

/** More than anybody ever has, and still a number that fits on a page. */
const MOST = 99_999;
const count = (value: unknown): value is number => isCount(value, MOST);

const DARE_ID = /^[a-z]{1,20}-[a-z]{1,20}$/;
/** The dares of the game change now and then. What somebody has won stays written down, also when nobody can be dared to do it any more: it may come back. */
const readDares = (value: readonly unknown[]): string[] => [...new Set(value.filter((id): id is string => typeof id === 'string' && DARE_ID.test(id)))].slice(0, 200);

/**
 * A dare that is under way asks what it asked when it was taken, also when the game has changed or dropped it since then:
 * nobody fails in the middle of a battle, and whoever stayed in the camp for it is still there. It pays what was promised
 * then: 1, 2 or 3, and anything else is read from the game. One that makes no sense is forgotten, and the battle goes on without it.
 */
const readDared = (value: unknown): Dared | undefined => {
  if (!isRecord(value) || typeof value.id !== 'string' || !DARE_ID.test(value.id)) return undefined;
  const { id, state } = value;
  const now = dareById(id);
  const kind = now?.kind ?? (Object.hasOwn(DARE_KINDS, value.kind as string) ? (value.kind as DareKind) : undefined);
  if (!kind) return undefined;
  const who = CREW_KINDS.find((one) => one === value.who) ?? now?.who;
  const guards = now?.guards ?? (Object.hasOwn(WARDS, value.guards as string) ? (value.guards as WardKind) : undefined);
  const dare = { id, kind, n: count(value.n) ? value.n : now?.n ?? NaN, ...(who ? { who } : {}), ...(guards ? { guards } : {}), pays: [1, 2, 3].find((one) => one === value.pays) ?? now?.pays ?? 1 };
  if (Number.isNaN(dare.n) || !isWhole(dare)) return undefined;
  const did = Array.isArray(value.did) ? CREW_KINDS.filter((one) => (value.did as unknown[]).includes(one)) : [];
  return { ...taken(dare), count: kind === 'each' ? did.length : count(value.count) ? value.count : 0, state: state === 'failed' || state === 'won' ? state : 'open', ...(Array.isArray(value.did) ? { did } : {}) };
};
/** What the light bulb has found in this turn, and whether the order has been shown. */
const readShown = (value: unknown): Battle['shown'] | null => {
  if (!isRecord(value) || !count(value.turn)) return null;
  const { turn, idea } = value;
  const move = (['here', 'gone'] as const).find((one) => one === value.move);
  const shown = { turn, ...(move ? { move } : {}) };
  if (idea === undefined) return shown;
  if (!isRecord(idea) || !isCount(idea.id, 1_000_000) || !Array.isArray(idea.does) || idea.does.length === 0) return null;
  const does = idea.does.flatMap((one) => readCommand(one) ?? []);
  return does.length === idea.does.length ? { ...shown, idea: { id: idea.id, does } } : null;
};

/** The board has to make sense. What the rules do not need can be missing or damaged: a battle must not stop over it. */
const readBattle = (value: unknown): Battle | null => {
  const board = readBoard(value);
  if (!board) return null;
  const { dare, chance, deeds, falls, tally, helps, shown, again } = value as Partial<Record<keyof Battle, unknown>>;
  const goodHelps = Array.isArray(helps) ? HELPS.map(({ id }) => id).filter((id) => helps.includes(id)) : [];
  const goodChance = Array.isArray(chance) ? chance.slice(0, 4).flatMap((one) => readDared(one) ?? []) : [];
  const [goodDare, goodDeeds, goodFalls, goodTally, goodShown] = [readDared(dare), readDeeds(deeds), readFalls(falls), readTally(tally), readShown(shown)];
  return { ...board, ...(goodDare ? { dare: goodDare } : {}), ...(goodChance.length > 0 ? { chance: goodChance } : {}), ...(goodDeeds ? { deeds: goodDeeds } : {}), ...(goodFalls.length > 0 ? { falls: goodFalls } : {}), ...(goodTally ? { tally: goodTally } : {}), ...(goodHelps.length > 0 ? { helps: goodHelps } : {}), ...(goodShown ? { shown: goodShown } : {}), ...(again === true ? { again } : {}) };
};

/** Numbers that were saved are whole. One that is not, or is far too large, becomes the nearest that can be. */
const tidy = (value: number): number => Math.min(MOST, Math.floor(value));
const amount = (value: unknown): value is number => typeof value === 'number' && value >= 0;
const names = (value: unknown, most = 500): string[] => (Array.isArray(value) ? value.filter(isName).slice(0, most) : []);

/** Saved games can be old, cut short or edited by hand. Anything that does not fit is left out. */
export const readCampaign = (value: unknown): Campaign | null => {
  if (!isRecord(value) || !isRecord(value.crew) || !isRecord(value.stars) || !amount(value.salvage)) return null;
  if (!['calm', 'steady', 'grim'].includes(value.difficulty as string)) return null;
  const crew: Campaign['crew'] = {};
  for (const kind of CREW_KINDS) {
    const one = value.crew[kind];
    if (!isRecord(one)) continue;
    crew[kind] = {
      hp: amount(one.hp) && one.hp >= 1 ? tidy(one.hp) : CREW[kind].hp,
      upgrades: names(one.upgrades),
    };
  }
  if (!crew.mara || !crew.rook) return null;
  // The level could not be changed before the missions won on Grim were written down: there every star was won on it.
  const stars = Object.fromEntries(Object.entries(value.stars).filter((entry): entry is [string, number] => isName(entry[0]) && isCount(entry[1], 3)));
  const learned = names(value.learned);
  const lost = isName(value.lost) ? value.lost : undefined;
  // Older versions remembered only the last defeat, and only until the next one or another level.
  if (lost !== undefined && stars[lost] === undefined && !learned.includes(`begun-${lost}`)) learned.push(`begun-${lost}`);
  const fire = readFire(value.fire);
  const { of, how } = isRecord(value.ended) ? value.ended : {};
  const ways = Array.isArray(value.ways) ? HELPS.map(({ id }) => id).filter((id) => (value.ways as unknown[]).includes(id)) : [];
  return { difficulty: value.difficulty as Campaign['difficulty'], salvage: tidy(value.salvage), stars, crew, grim: Array.isArray(value.grim) ? names(value.grim).filter((id) => stars[id] !== undefined) : value.difficulty === 'grim' ? Object.keys(stars) : [], watch: amount(value.watch) ? tidy(value.watch) : 0, met: Array.isArray(value.met) ? value.met.filter((kind): kind is FoeKind => typeof kind === 'string' && Object.hasOwn(FOES, kind)) : [], learned, home: THINGS.map(({ id }) => id).filter((id) => Array.isArray(value.home) && value.home.includes(id)), ...(lost !== undefined ? { lost } : {}), ...(isName(of) && isEnding(how) ? { ended: { of, how } } : {}), ...(amount(value.clean) ? { clean: tidy(value.clean) } : {}), ...(Array.isArray(value.dares) ? { dares: readDares(value.dares) } : {}), ...(amount(value.sea) ? { sea: tidy(value.sea) } : {}), ...(isRecord(value.quickest) ? { quickest: Object.fromEntries(Object.entries(value.quickest).filter((entry): entry is [string, number] => isName(entry[0]) && count(entry[1]) && entry[1] > 0 && stars[entry[0]] !== undefined)) } : {}), ...(fire ? { fire } : {}), ...(ways.length > 0 ? { ways } : {}), ...(Array.isArray(value.seen) ? { seen: names(value.seen, 100) } : {}), ...(count(value.visited) ? { visited: value.visited } : {}) };
};

export const load = (storage: Pick<Storage, 'getItem'> = kept()): Saved => {
  let value: unknown;
  try {
    value = JSON.parse(storage.getItem(KEY) ?? 'null');
  } catch {
    // Damaged or blocked storage starts a new game.
  }
  const saved = isRecord(value) ? value : {};
  const settings = isRecord(saved.settings) ? saved.settings : {};
  return {
    campaign: readCampaign(saved.campaign),
    settings: {
      sound: typeof settings.sound === 'boolean' ? settings.sound : DEFAULTS.sound,
      music: typeof settings.music === 'boolean' ? settings.music : DEFAULTS.music,
      quality: ['low', 'medium', 'high'].includes(settings.quality as string) ? (settings.quality as Settings['quality']) : DEFAULTS.quality,
    },
  };
};

export const save = (saved: Saved, storage: Pick<Storage, 'setItem'> = kept()): void => {
  write(KEY, storage, () => storage.setItem(KEY, JSON.stringify(saved)));
};

/** Kept apart from the settings: index.html reads it before the game is there. Returns false when it will not be there. */
export const saveLanguage = (language: Language): boolean => {
  try {
    localStorage.setItem('saltlight-language', language);
    return true;
  } catch {
    return false;
  }
};

/** A battle that was going on when the page went away. */
export interface Interrupted {
  /** Goes up when the rules change so much that older battles make no sense. */
  version: number;
  /** The mission, null for a night watch, or the date of a watch of the day. */
  mission: string | null;
  theme: string;
  battle: Battle;
  rewinds: number;
  /** The starts of the last turns, to go back to. Older versions did not keep them. */
  turns?: readonly Battle[] | undefined;
  /** What the last steps of this turn can be taken back to. */
  undos?: readonly Battle[] | undefined;
  /** Only a night watch: the longest there was when it began. It can be lost more than once, and does not beat itself. */
  beat?: number | undefined;
}

/** Kept side by side: starting one must not throw away the others. */
export type BattleKind = 'mission' | 'watch' | 'sea' | 'daily';
const BATTLE_KEYS: Record<BattleKind, string> = { mission: 'saltlight-battle', watch: 'saltlight-watch', sea: 'saltlight-sea', daily: 'saltlight-tonight' };
const DAILY_KEY = 'saltlight-daily';
export const BATTLE_VERSION = 1;

/** Older versions kept a night watch in the place of a mission. */
export const moveOldWatch = (storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = kept()): void => {
  try {
    const text = storage.getItem(BATTLE_KEYS.mission);
    const value: unknown = JSON.parse(text ?? 'null');
    if (!text || !isRecord(value) || value.mission !== null) return;
    if (storage.getItem(BATTLE_KEYS.watch) === null) storage.setItem(BATTLE_KEYS.watch, text);
    storage.removeItem(BATTLE_KEYS.mission);
  } catch {
    // Damaged or blocked storage has nothing to move.
  }
};

/** It goes on, and somebody is there to go on with it. */
const goesOn = (battle: Battle | null): battle is Battle => battle?.result === 'playing' && battle.units.some((unit) => unit.side === 'crew');
/** Turns to go back to. One that is damaged makes the others useless. */
const readTurns = (value: unknown): Battle[] | undefined => {
  const turns = Array.isArray(value) && value.length <= 200 ? value.map(readBattle) : [null];
  return turns.every(goesOn) ? turns : undefined;
};
const DAY = /^\d{4}-\d\d-\d\d$/;
/** What a mission and a night watch have in common. A place or a mission that this version does not know makes no battle. */
const readKept = (kind: BattleKind, value: unknown): Omit<Interrupted, 'turns' | 'undos'> | null => {
  if (!isRecord(value) || value.version !== BATTLE_VERSION || !isCount(value.rewinds, 99)) return null;
  const { mission, theme, rewinds, beat } = value;
  const where = kind === 'mission' ? typeof mission === 'string' && missionById(mission) !== undefined : kind === 'daily' ? typeof mission === 'string' && DAY.test(mission) : mission === null;
  if (!where || typeof theme !== 'string' || !Object.hasOwn(PALETTES, theme)) return null;
  const battle = readBattle(value.battle);
  return battle && { version: BATTLE_VERSION, mission: mission as string | null, theme, battle, rewinds, ...(count(beat) ? { beat } : {}) };
};

/** One that goes on. */
export const readInterrupted = (kind: BattleKind, value: unknown): Interrupted | null => {
  const kept = readKept(kind, value);
  if (!kept || !goesOn(kept.battle)) return null;
  const { turns, undos } = value as Partial<Record<keyof Interrupted, unknown>>;
  return { ...kept, turns: readTurns(turns), undos: readTurns(undos) };
};

const saved = (kind: BattleKind, storage: Pick<Storage, 'getItem'>): unknown => {
  try {
    return JSON.parse(storage.getItem(BATTLE_KEYS[kind]) ?? 'null');
  } catch {
    return null;
  }
};
export const loadBattle = (kind: BattleKind, storage: Pick<Storage, 'getItem'> = kept()): Interrupted | null => readInterrupted(kind, saved(kind, storage));

/** A mission that has been lost, but not for good: a turn can still be taken back. It lies where a mission that goes on would, so whatever begins next takes its place, and an older version sees nothing there. */
export interface Defeat extends Interrupted {
  mission: string;
  turns: readonly Battle[];
  /** From before it was written down as lost. */
  before: Campaign;
}

export const readDefeat = (value: unknown): Defeat | null => {
  const kept = readKept('mission', value);
  if (!kept || kept.rewinds === 0 || kept.battle.result !== 'lost') return null;
  const { turns, before } = value as Partial<Record<keyof Defeat, unknown>>;
  const [starts, campaign] = [readTurns(turns), readCampaign(before)];
  return starts && starts.length > 0 && campaign ? { ...kept, mission: kept.mission!, turns: starts, before: campaign } : null;
};
export const loadDefeat = (storage: Pick<Storage, 'getItem'> = kept()): Defeat | null => readDefeat(saved('mission', storage));

export const saveBattle = (kind: BattleKind, battle: Omit<Interrupted, 'version'> | Omit<Defeat, 'version'> | null, storage: Pick<Storage, 'setItem' | 'removeItem'> = kept()): void => {
  write(BATTLE_KEYS[kind], storage, () => {
    if (battle) storage.setItem(BATTLE_KEYS[kind], JSON.stringify({ version: BATTLE_VERSION, ...battle }));
    else storage.removeItem(BATTLE_KEYS[kind]);
  });
};

export const readDaily = (value: unknown): DailyRecord | null => {
  if (!isRecord(value) || typeof value.day !== 'string' || !DAY.test(value.day)) return null;
  const { day, best, streak, record } = value;
  return count(best) && count(streak) && count(record) ? { day, best, streak, record } : null;
};

/** Days in a row belong to the player, not to one campaign, so they have a place of their own. */
export const loadDaily = (storage: Pick<Storage, 'getItem'> = kept(), key = DAILY_KEY): DailyRecord | null => {
  try {
    return readDaily(JSON.parse(storage.getItem(key) ?? 'null'));
  } catch {
    return null;
  }
};

export const saveDaily = (record: DailyRecord, storage: Pick<Storage, 'setItem'> = kept(), key = DAILY_KEY): void => {
  write(key, storage, () => storage.setItem(key, JSON.stringify(record)));
};

const FEATS_KEY = 'saltlight-feats';
export const readFeats = (value: unknown): FeatId[] => (Array.isArray(value) ? [...new Set(value.filter((id): id is FeatId => typeof id === 'string' && Object.hasOwn(FEATS, id)))] : []);

/** Like the nights in a row, tricks belong to the player and stay when a new game begins. */
export const loadFeats = (storage: Pick<Storage, 'getItem'> = kept()): FeatId[] => {
  try {
    return readFeats(JSON.parse(storage.getItem(FEATS_KEY) ?? 'null'));
  } catch {
    return [];
  }
};

const TODAY_KEY = 'saltlight-today';
/** The last riddle of the day that was solved. Best is the number of tries it took. */
export const loadToday = (storage: Pick<Storage, 'getItem'> = kept()): DailyRecord | null => loadDaily(storage, TODAY_KEY);
export const saveToday = (record: DailyRecord, storage: Pick<Storage, 'setItem'> = kept()): void => saveDaily(record, storage, TODAY_KEY);

const TRIES_KEY = 'saltlight-tries';
export interface Tries {
  day: string;
  failed: number;
}
export const readTries = (value: unknown): Tries | null => (isRecord(value) && typeof value.day === 'string' && DAY.test(value.day) && count(value.failed) ? { day: value.day, failed: value.failed } : null);
/** How often the riddle of that day did not work out. It counts from the first turn, so it has to be known after a reload. */
export const loadTries = (day: string, storage: Pick<Storage, 'getItem'> = kept()): number => {
  try {
    const tries = readTries(JSON.parse(storage.getItem(TRIES_KEY) ?? 'null'));
    return tries?.day === day ? tries.failed : 0;
  } catch {
    return 0;
  }
};
export const saveTries = (day: string, failed: number, storage: Pick<Storage, 'setItem'> = kept()): void => {
  write(TRIES_KEY, storage, () => storage.setItem(TRIES_KEY, JSON.stringify({ day, failed })));
};

const RIDDLES_KEY = 'saltlight-riddles';
export const readRiddles = (value: unknown): string[] => (Array.isArray(value) ? RIDDLES.map(({ id }) => id).filter((id) => value.includes(id)) : []);

/** Solved riddles belong to the player too. */
export const loadRiddles = (storage: Pick<Storage, 'getItem'> = kept()): string[] => {
  try {
    return readRiddles(JSON.parse(storage.getItem(RIDDLES_KEY) ?? 'null'));
  } catch {
    return [];
  }
};

export const saveRiddles = (solved: readonly string[], storage: Pick<Storage, 'setItem'> = kept()): void => {
  write(RIDDLES_KEY, storage, () => storage.setItem(RIDDLES_KEY, JSON.stringify(solved)));
};

const SAID_KEY = 'saltlight-said';

/** What people have said in battles, so that nobody tells the same joke every evening. */
export const loadSaid = (storage: Pick<Storage, 'getItem'> = kept()): Set<string> => {
  try {
    const value: unknown = JSON.parse(storage.getItem(SAID_KEY) ?? 'null');
    return new Set(Array.isArray(value) ? value.filter((line): line is string => typeof line === 'string').slice(0, 200) : []);
  } catch {
    return new Set();
  }
};

export const saveSaid = (said: ReadonlySet<string>, storage: Pick<Storage, 'setItem'> = kept()): void => {
  write(SAID_KEY, storage, () => storage.setItem(SAID_KEY, JSON.stringify([...said])));
};

const UNPRAISED_KEY = 'saltlight-unpraised';

/** Tricks that are in the notebook, but that nobody has been praised for yet. */
export const loadUnpraised = (storage: Pick<Storage, 'getItem'> = kept()): FeatId[] => {
  try {
    return readFeats(JSON.parse(storage.getItem(UNPRAISED_KEY) ?? 'null'));
  } catch {
    return [];
  }
};

export const saveUnpraised = (feats: readonly FeatId[], storage: Pick<Storage, 'setItem'> = kept()): void => {
  write(UNPRAISED_KEY, storage, () => storage.setItem(UNPRAISED_KEY, JSON.stringify(feats)));
};

export const saveFeats = (feats: readonly FeatId[], storage: Pick<Storage, 'setItem'> = kept()): void => {
  write(FEATS_KEY, storage, () => storage.setItem(FEATS_KEY, JSON.stringify(feats)));
};

/** Everything that is written down when a game arrives from somewhere else. */
export interface Everything extends Saved {
  battles: Partial<Record<BattleKind, Interrupted | Defeat | null>>;
  daily: DailyRecord | null;
  today: DailyRecord | null;
  tries: Tries | null;
  feats: readonly FeatId[];
  unpraised: readonly FeatId[];
  riddles: readonly string[];
}

/** Puts one game in the place of another, all of it or nothing: when there is no room for it, what was there comes back. Says whether it is there. */
export const replaceAll = ({ campaign, settings, battles, daily, today, tries, feats, unpraised, riddles }: Everything, storage: Kept = kept()): boolean => {
  const all: [string, unknown][] = [
    ...Object.entries(BATTLE_KEYS).map(([kind, key]): [string, unknown] => [key, battles[kind as BattleKind] ?? null]),
    [DAILY_KEY, daily], [TODAY_KEY, today], [TRIES_KEY, tries], [FEATS_KEY, feats], [UNPRAISED_KEY, unpraised], [RIDDLES_KEY, riddles], [KEY, { campaign, settings }],
  ];
  const put = (key: string, text: string | null): void => (text === null ? storage.removeItem(key) : storage.setItem(key, text));
  const before = all.map(([key]) => [key, storage.getItem(key)] as const);
  try {
    // First what is only taken away: it makes room.
    for (const [key, value] of all) if (value === null) put(key, null);
    for (const [key, value] of all) if (value !== null) put(key, JSON.stringify(value));
  } catch {
    // It all fitted before. The campaign comes first all the same: it is worth more than the rest.
    for (const [key] of before) storage.removeItem(key);
    for (const [key, text] of [...before].reverse()) {
      try {
        if (text !== null) put(key, text);
      } catch {
        unsaved.add(key);
      }
    }
    return false;
  }
  for (const [key] of all) {
    if (storage === MEMORY) unsaved.add(key);
    else unsaved.delete(key);
  }
  return true;
};
