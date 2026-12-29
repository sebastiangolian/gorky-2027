import { many, t } from './core/lang';
import { isRecord } from './core/read';
import { squeeze, unsqueeze } from './core/squeeze';
import { nextMission, type Campaign } from './game/campaign';
import type { DailyRecord } from './game/daily';
import type { FeatId } from './game/feats';
import { packed } from './game/fireside';
import { STORY } from './game/missions';
import { readCampaign, readDaily, readDefeat, readFeats, readInterrupted, readRiddles, readTries, type BattleKind, type Defeat, type Interrupted, type Tries } from './store';

/**
 * The game lives in the browser of one device. As a line of text it can be sent to another one, or kept
 * somewhere safe. Nothing goes through a server.
 */

/**
 * A code of today is squeezed, and begins with a check sum: a letter that is wrong, or a line in the wrong place, would otherwise
 * make another game out of it. One from before, `SALT1-`, is the plain text, and never had a battle in it.
 */
const MARK = 'SALT2-';
const NOW = 2;
const KINDS: readonly BattleKind[] = ['mission', 'watch', 'sea', 'daily'];

/** Battles that wait: a mission in the middle, or one that is lost but not for good, and watches that were left. */
export type Waiting = Partial<Record<BattleKind, Interrupted | Defeat | null>>;

export interface Luggage {
  campaign: Campaign;
  daily: DailyRecord | null;
  feats: FeatId[];
  /** Tricks that nobody has been praised for yet. */
  unpraised?: FeatId[];
  riddles: string[];
  /** The last riddle of the day. */
  today: DailyRecord | null;
  /** How often the riddle of a day has not worked out. */
  tries?: Tries | null;
  battles?: Waiting;
}

/** What a text turned out to be. `cut`: there is no whole code in it. `newer`: this game cannot read such a code yet. */
export type Found = { luggage: Luggage; /** What this version does not know, and leaves out. */ lacks: 'battle' | 'something' | null } | 'cut' | 'newer';

/** The usual one, CRC-32. */
const sumOf = (bytes: Uint8Array): number => {
  let sum = -1;
  for (const byte of bytes) {
    sum ^= byte;
    for (let i = 0; i < 8; i++) sum = (sum >>> 1) ^ (sum & 1 ? 0xedb88320 : 0);
  }
  return ~sum >>> 0;
};
const spell = (bytes: Uint8Array): string => {
  let letters = '';
  for (const byte of bytes) letters += String.fromCharCode(byte);
  return btoa(letters).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};
const bytesOf = (code: string): Uint8Array => Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));

/** Anything as a code. */
export const seal = (value: unknown): string => {
  const bytes = squeeze(JSON.stringify(value));
  const sum = sumOf(bytes);
  return MARK + spell(Uint8Array.of(sum >>> 24, (sum >>> 16) & 255, (sum >>> 8) & 255, sum & 255, ...bytes));
};
/** Throws when it is not whole. */
const opened = (code: string, made: number): unknown => {
  const all = bytesOf(code);
  if (made !== NOW) return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(all));
  const bytes = all.subarray(4);
  if (all.length < 5 || new DataView(all.buffer).getUint32(0) !== sumOf(bytes)) throw new Error('not whole');
  return JSON.parse(unsqueeze(bytes));
};

/**
 * A code is sent as a message, and messengers cut long ones. So a battle goes without the turns that can be taken back and
 * the steps that can be undone. A lost mission keeps the last turn: without it there would be nothing to go on with.
 */
const light = ({ turns, undos: _, ...battle }: Interrupted | Defeat): object => (battle.battle.result === 'lost' ? { ...battle, turns: turns?.slice(-1) } : battle);

export const pack = ({ battles = {}, tries, unpraised = [], ...luggage }: Luggage): string => {
  const { campaign } = luggage;
  const sent = Object.entries(battles).flatMap(([kind, battle]) => (battle ? [[kind, light(battle)] as const] : []));
  return seal({ ...luggage, campaign: campaign.fire ? { ...campaign, fire: packed(campaign.fire) } : campaign, ...(tries ? { tries } : {}), ...(unpraised.length > 0 ? { unpraised } : {}), ...(sent.length > 0 ? { battles: Object.fromEntries(sent) } : {}) });
};

const lengthOf = (value: unknown): number => (Array.isArray(value) ? value.length : isRecord(value) ? Object.keys(value).length : 0);

/** Null when there is no game in it. */
const read = (value: unknown, made: number): Exclude<Found, string> | null => {
  if (!isRecord(value)) return null;
  const campaign = readCampaign(value.campaign);
  if (!campaign) return null;
  const [feats, unpraised, riddles, tries] = [readFeats(value.feats), readFeats(value.unpraised), readRiddles(value.riddles), readTries(value.tries)];
  const luggage: Luggage = { campaign, daily: readDaily(value.daily), feats, riddles, today: readDaily(value.today), ...(tries ? { tries } : {}), ...(unpraised.length > 0 ? { unpraised } : {}) };
  // Those of before are from a time when there was less to know.
  if (made !== NOW) return { luggage, lacks: null };
  const sent = isRecord(value.battles) ? value.battles : {};
  const battles: Waiting = {};
  for (const kind of KINDS) {
    const battle = readInterrupted(kind, sent[kind]) ?? (kind === 'mission' ? readDefeat(sent[kind]) : null);
    if (battle) battles[kind] = battle;
  }
  if (Object.keys(battles).length > 0) luggage.battles = battles;
  const was = value.campaign as Partial<Record<keyof Campaign, unknown>>;
  const less = lengthOf(value.feats) > feats.length || lengthOf(value.riddles) > riddles.length || (['stars', 'crew', 'met', 'home', 'ways'] as const).some((part) => lengthOf(was[part]) > lengthOf(campaign[part]));
  return { luggage, lacks: Object.keys(sent).length > Object.keys(battles).length ? 'battle' : less ? 'something' : null };
};

/** So many words behind a code are taken for words, and left out one after the other. */
const WORDS = 200;
/** So many codes in one text are tried. */
const CODES = 20;

/**
 * Messengers break long lines and people copy a word too much, so the code is looked for in the text. The next word may look like
 * a part of it: then only the check at the end tells.
 */
export const unpack = (text: string): Found => {
  // Signs that nobody sees, and what stands before each line of a text that is quoted.
  const words = text.replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '').replace(/^[ \t]*>[> \t]*/gm, '').split(/\s+/);
  const ends = new Set<number>();
  let long = 0;
  for (const word of words) ends.add((long += word.length));
  let newer = false;
  for (const { 0: mark, 1: version, 2: code, index } of [...words.join('').matchAll(/SALT(\d{1,3})-(?=([\w-]+))/g)].slice(0, CODES)) {
    const made = Number(version);
    if (made > NOW) newer = true;
    if (made > NOW || made < 1) continue;
    const from = index + mark.length;
    const to = from + code!.length;
    for (const end of [to, ...[...ends].filter((one) => one > from && one < to).reverse().slice(0, WORDS)]) {
      try {
        const found = read(opened(code!.slice(0, end - from), made), made);
        if (found) return found;
      } catch {
        // Not whole, or a word too much.
      }
    }
  }
  return newer ? 'newer' : 'cut';
};

/** What has come with a code, said in a line. A watch of the day waits only on its own day. */
export const arrival = ({ campaign, battles = {} }: Luggage, day: string, lacks: 'battle' | 'something' | null = null): string => {
  const next = nextMission(campaign);
  const stars = Object.values(campaign.stars).reduce((sum, one) => sum + one, 0);
  const watch = battles.watch ?? battles.sea ?? (battles.daily?.mission === day ? battles.daily : undefined);
  return [
    next ? t('Game moved here: mission {n}, {stars}.', { n: STORY.indexOf(next) + 1, stars: many(stars, '{n} star', '{n} stars') }) : t('Game moved here: the story is done, {stars}.', { stars: many(stars, '{n} star', '{n} stars') }),
    watch ? t('A night watch is waiting.') : '',
    lacks === 'battle' ? t('A battle that was under way did not come through whole.') : '',
  ].filter(Boolean).join(' ');
};

/** Asks the browser not to throw the game away when the device runs out of room. */
export const settle = (): void => {
  navigator.storage?.persist?.().catch(() => false);
};
