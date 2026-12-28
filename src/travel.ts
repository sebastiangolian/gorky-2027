import { many, t } from './core/lang';
import { squeeze, unsqueeze } from './core/squeeze';
import { nextMission, type Campaign } from './game/campaign';
import type { DailyRecord } from './game/daily';
import type { FeatId } from './game/feats';
import { packed } from './game/fireside';
import { missionById, STORY } from './game/missions';
import { PALETTES } from './render/themes';
import { loadBattle, loadDefeat, readCampaign, readDaily, readFeats, readRiddles, type BattleKind, type Defeat, type Interrupted } from './store';

/**
 * The game lives in the browser of one device. As a line of text it can be sent to another one, or kept
 * somewhere safe. Nothing goes through a server.
 */

/** A code of today is squeezed. One from before, `SALT1-`, is the same text as it stands, and never had a battle in it. */
const MARK = 'SALT2-';
const KINDS: readonly BattleKind[] = ['mission', 'watch', 'sea', 'daily'];

/** Battles that wait: a mission in the middle, or one that is lost but not for good, and watches that were left. */
export type Waiting = Partial<Record<BattleKind, Interrupted | Defeat | null>>;

export interface Luggage {
  campaign: Campaign;
  daily: DailyRecord | null;
  feats: FeatId[];
  riddles: string[];
  /** The last riddle of the day. */
  today: DailyRecord | null;
  battles?: Waiting;
  /** Set when a code is read: a battle was sent along, and has not arrived whole. */
  broken?: true;
}

const spell = (bytes: Uint8Array): string => {
  let letters = '';
  for (const byte of bytes) letters += String.fromCharCode(byte);
  return btoa(letters).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};
const bytesOf = (code: string): Uint8Array => Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));

/**
 * A code is sent as a message, and messengers cut long ones. So a battle goes without the turns that can be taken back and
 * the steps that can be undone. A lost mission keeps the last turn: without it there would be nothing to go on with.
 */
const light = ({ turns, undos: _, ...battle }: Interrupted | Defeat): object => (battle.battle.result === 'lost' ? { ...battle, turns: turns?.slice(-1) } : battle);

export const pack = ({ battles = {}, ...luggage }: Omit<Luggage, 'broken'>): string => {
  const { campaign } = luggage;
  const sent = Object.entries(battles).flatMap(([kind, battle]) => (battle ? [[kind, light(battle)] as const] : []));
  return MARK + spell(squeeze(JSON.stringify({ ...luggage, campaign: campaign.fire ? { ...campaign, fire: packed(campaign.fire) } : campaign, ...(sent.length > 0 ? { battles: Object.fromEntries(sent) } : {}) })));
};

/** One battle of a code, looked at as closely as one that was saved here. Null when this game cannot go on with it. */
const readBattle = (kind: BattleKind, value: unknown): Interrupted | Defeat | null => {
  if (!value) return null;
  const storage = { getItem: () => JSON.stringify(value) };
  const battle = loadBattle(kind, storage) ?? (kind === 'mission' ? loadDefeat(storage) : null);
  if (!battle) return null;
  const known = kind === 'mission' ? typeof battle.mission === 'string' && missionById(battle.mission) !== undefined : Object.hasOwn(PALETTES, battle.theme);
  return known ? battle : null;
};

/** Messengers break long lines and people copy a word too much, so the code is looked for in the text. Null when it is not whole. */
export const unpack = (text: string): Luggage | null => {
  const [, made, code] = text.replace(/\s+/g, '').match(/SALT([12])-([\w-]+)/) ?? [];
  if (!code) return null;
  try {
    const written = made === '2' ? unsqueeze(bytesOf(code)) : new TextDecoder('utf-8', { fatal: true }).decode(bytesOf(code));
    const value = JSON.parse(written) as Partial<Record<keyof Luggage, unknown>>;
    const campaign = readCampaign(value.campaign);
    if (!campaign) return null;
    const sent = (value.battles ?? {}) as Partial<Record<string, unknown>>;
    const battles: Waiting = {};
    for (const kind of KINDS) {
      const battle = readBattle(kind, sent[kind]);
      if (battle) battles[kind] = battle;
    }
    const whole = Object.keys(sent).every((kind) => Object.hasOwn(battles, kind));
    return { campaign, daily: readDaily(value.daily), feats: readFeats(value.feats), riddles: readRiddles(value.riddles), today: readDaily(value.today), ...(Object.keys(battles).length > 0 ? { battles } : {}), ...(whole ? {} : { broken: true as const }) };
  } catch {
    return null;
  }
};

/** What has come with a code, said in a line. A watch of the day waits only on its own day. */
export const arrival = ({ campaign, battles = {}, broken }: Luggage, day: string): string => {
  const next = nextMission(campaign);
  const stars = Object.values(campaign.stars).reduce((sum, one) => sum + one, 0);
  const watch = battles.watch ?? battles.sea ?? (battles.daily?.mission === day ? battles.daily : undefined);
  return [
    next ? t('Game moved here: mission {n}, {stars}.', { n: STORY.indexOf(next) + 1, stars: many(stars, '{n} star', '{n} stars') }) : t('Game moved here: the story is done, {stars}.', { stars: many(stars, '{n} star', '{n} stars') }),
    watch ? t('A night watch is waiting.') : '',
    broken ? t('A battle that was under way did not come through whole.') : '',
  ].filter(Boolean).join(' ');
};

/** Asks the browser not to throw the game away when the device runs out of room. */
export const settle = (): void => {
  navigator.storage?.persist?.().catch(() => false);
};
