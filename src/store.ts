import type { Language } from './core/lang';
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
import { RIDDLES } from './game/riddles';
import { THINGS } from './game/home';
import type { Battle } from './game/state';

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

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

const DARE_ID = /^[a-z]{1,20}-[a-z]{1,20}$/;
/** The dares of the game change now and then. What somebody has won stays written down, also when nobody can be dared to do it any more: it may come back. */
const readDares = (value: readonly unknown[]): string[] => [...new Set(value.filter((id): id is string => typeof id === 'string' && DARE_ID.test(id)))].slice(0, 200);

/**
 * A dare that is under way asks what it asked when it was taken, also when the game has changed or dropped it since then:
 * nobody fails in the middle of a battle, and whoever stayed in the camp for it is still there. What it pays stands in the
 * game, as long as it is there. One that makes no sense is forgotten, and the battle goes on without it.
 */
const readDared = (value: unknown): Dared | undefined => {
  if (!isRecord(value) || typeof value.id !== 'string' || !DARE_ID.test(value.id)) return undefined;
  const { id, state } = value;
  const now = dareById(id);
  const kind = now?.kind ?? (Object.hasOwn(DARE_KINDS, value.kind as string) ? (value.kind as DareKind) : undefined);
  if (!kind) return undefined;
  const who = CREW_KINDS.find((one) => one === value.who) ?? now?.who;
  const guards = now?.guards ?? (Object.hasOwn(WARDS, value.guards as string) ? (value.guards as WardKind) : undefined);
  const dare = { id, kind, n: count(value.n) ? Math.floor(value.n) : now?.n ?? NaN, ...(who ? { who } : {}), ...(guards ? { guards } : {}), pays: now?.pays ?? (value.pays === 2 ? 2 : 1) };
  if (Number.isNaN(dare.n) || !isWhole(dare)) return undefined;
  const did = Array.isArray(value.did) ? CREW_KINDS.filter((one) => (value.did as unknown[]).includes(one)) : [];
  return { ...taken(dare), count: kind === 'each' ? did.length : count(value.count) ? Math.floor(value.count) : 0, state: state === 'failed' || state === 'won' ? state : 'open', ...(Array.isArray(value.did) ? { did } : {}) };
};
/** What the rules do not need can be missing or damaged. A battle must not stop over it. */
/** What the light bulb has shown in this turn. */
const isShown = (value: unknown): boolean => isRecord(value) && count(value.turn) && (value.idea === undefined || (isRecord(value.idea) && count(value.idea.id) && Array.isArray(value.idea.does) && value.idea.does.length > 0 && value.idea.does.every((one) => isRecord(one) && typeof one.do === 'string')));

const mended = ({ dare, deeds, falls, tally, helps, shown, ...battle }: Battle): Battle => {
  const goodHelps = Array.isArray(helps) ? HELPS.map(({ id }) => id).filter((id) => helps.includes(id)) : [];
  const [goodDare, goodDeeds, goodFalls, goodTally] = [readDared(dare), readDeeds(deeds), readFalls(falls), readTally(tally)];
  return { ...battle, ...(goodDare ? { dare: goodDare } : {}), ...(goodDeeds ? { deeds: goodDeeds } : {}), ...(goodFalls.length > 0 ? { falls: goodFalls } : {}), ...(goodTally ? { tally: goodTally } : {}), ...(goodHelps.length > 0 ? { helps: goodHelps } : {}), ...(isShown(shown) ? { shown } : {}) };
};

/** Saved games can be old, cut short or edited by hand. Anything that does not fit is left out. */
export const readCampaign = (value: unknown): Campaign | null => {
  if (!isRecord(value) || !isRecord(value.crew) || !isRecord(value.stars) || !count(value.salvage)) return null;
  if (!['calm', 'steady', 'grim'].includes(value.difficulty as string)) return null;
  const crew: Campaign['crew'] = {};
  for (const kind of CREW_KINDS) {
    const one = value.crew[kind];
    if (!isRecord(one)) continue;
    crew[kind] = {
      hp: count(one.hp) && one.hp > 0 ? one.hp : CREW[kind].hp,
      upgrades: Array.isArray(one.upgrades) ? one.upgrades.filter((id): id is string => typeof id === 'string') : [],
    };
  }
  if (!crew.mara || !crew.rook) return null;
  // The level could not be changed before the missions won on Grim were written down: there every star was won on it.
  const stars = Object.fromEntries(Object.entries(value.stars).filter((entry): entry is [string, number] => count(entry[1]) && entry[1] <= 3));
  const learned = Array.isArray(value.learned) ? value.learned.filter((id): id is string => typeof id === 'string') : [];
  // Older versions remembered only the last defeat, and only until the next one or another level.
  if (typeof value.lost === 'string' && stars[value.lost] === undefined && !learned.includes(`begun-${value.lost}`)) learned.push(`begun-${value.lost}`);
  const fire = readFire(value.fire);
  const { of, how } = isRecord(value.ended) ? value.ended : {};
  const ways = Array.isArray(value.ways) ? HELPS.map(({ id }) => id).filter((id) => (value.ways as unknown[]).includes(id)) : [];
  return { difficulty: value.difficulty as Campaign['difficulty'], salvage: value.salvage, stars, crew, grim: Array.isArray(value.grim) ? value.grim.filter((id): id is string => typeof id === 'string' && stars[id] !== undefined) : value.difficulty === 'grim' ? Object.keys(stars) : [], watch: count(value.watch) ? value.watch : 0, met: Array.isArray(value.met) ? value.met.filter((kind): kind is FoeKind => typeof kind === 'string' && Object.hasOwn(FOES, kind)) : [], learned, home: THINGS.map(({ id }) => id).filter((id) => Array.isArray(value.home) && value.home.includes(id)), ...(typeof value.lost === 'string' ? { lost: value.lost } : {}), ...(typeof of === 'string' && isEnding(how) ? { ended: { of, how } } : {}), ...(count(value.clean) ? { clean: value.clean } : {}), ...(Array.isArray(value.dares) ? { dares: readDares(value.dares) } : {}), ...(count(value.sea) ? { sea: value.sea } : {}), ...(fire ? { fire } : {}), ...(ways.length > 0 ? { ways } : {}), ...(Array.isArray(value.seen) ? { seen: value.seen.filter((id): id is string => typeof id === 'string').slice(0, 100) } : {}) };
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

const isSound = (battle: Battle): boolean => battle.terrain.length === battle.w * battle.h && battle.fire.length === battle.terrain.length;
/** It goes on, and somebody is there to go on with it. */
const goesOn = (battle: Battle): boolean => battle.result === 'playing' && isSound(battle) && battle.units.some((unit) => unit.side === 'crew');

export const loadBattle = (kind: BattleKind, storage: Pick<Storage, 'getItem'> = kept()): Interrupted | null => {
  try {
    const value: unknown = JSON.parse(storage.getItem(BATTLE_KEYS[kind]) ?? 'null');
    if (!isRecord(value) || value.version !== BATTLE_VERSION || !isRecord(value.battle) || !count(value.rewinds)) return null;
    const { battle, turns, undos } = value as unknown as Interrupted;
    if (!goesOn(battle)) return null;
    return { ...(value as unknown as Interrupted), battle: mended(battle), turns: Array.isArray(turns) && turns.every(goesOn) ? turns.map(mended) : undefined, undos: Array.isArray(undos) && undos.every(goesOn) ? undos.map(mended) : undefined };
  } catch {
    return null;
  }
};

/** A mission that has been lost, but not for good: a turn can still be taken back. It lies where a mission that goes on would, so whatever begins next takes its place, and an older version sees nothing there. */
export interface Defeat extends Interrupted {
  mission: string;
  turns: readonly Battle[];
  /** From before it was written down as lost. */
  before: Campaign;
}

export const loadDefeat = (storage: Pick<Storage, 'getItem'> = kept()): Defeat | null => {
  try {
    const value: unknown = JSON.parse(storage.getItem(BATTLE_KEYS.mission) ?? 'null');
    if (!isRecord(value) || value.version !== BATTLE_VERSION || typeof value.mission !== 'string' || !isRecord(value.battle) || !count(value.rewinds) || value.rewinds === 0) return null;
    const { battle, turns } = value as unknown as Defeat;
    const before = readCampaign(value.before);
    if (!before || battle.result !== 'lost' || !isSound(battle) || !Array.isArray(turns) || turns.length === 0 || !turns.every(goesOn)) return null;
    return { ...(value as unknown as Defeat), battle: mended(battle), turns: turns.map(mended), before };
  } catch {
    return null;
  }
};

export const saveBattle = (kind: BattleKind, battle: Omit<Interrupted, 'version'> | Omit<Defeat, 'version'> | null, storage: Pick<Storage, 'setItem' | 'removeItem'> = kept()): void => {
  write(BATTLE_KEYS[kind], storage, () => {
    if (battle) storage.setItem(BATTLE_KEYS[kind], JSON.stringify({ version: BATTLE_VERSION, ...battle }));
    else storage.removeItem(BATTLE_KEYS[kind]);
  });
};

export const readDaily = (value: unknown): DailyRecord | null => {
  if (!isRecord(value) || typeof value.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value.day)) return null;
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
/** How often the riddle of that day did not work out. It counts from the first turn, so it has to be known after a reload. */
export const loadTries = (day: string, storage: Pick<Storage, 'getItem'> = kept()): number => {
  try {
    const value: unknown = JSON.parse(storage.getItem(TRIES_KEY) ?? 'null');
    return isRecord(value) && value.day === day && count(value.failed) ? value.failed : 0;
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
