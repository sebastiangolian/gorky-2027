import type { Campaign } from './game/campaign';
import type { DailyRecord } from './game/daily';
import type { FeatId } from './game/feats';
import { packed } from './game/fireside';
import { readCampaign, readDaily, readFeats, readRiddles } from './store';

/**
 * The game lives in the browser of one device. As a line of text it can be sent to another one, or kept
 * somewhere safe. Nothing goes through a server.
 */

const MARK = 'SALT1-';

export interface Luggage {
  campaign: Campaign;
  daily: DailyRecord | null;
  feats: FeatId[];
  riddles: string[];
  /** The last riddle of the day. */
  today: DailyRecord | null;
}

export const pack = (luggage: Luggage): string => {
  const { campaign } = luggage;
  const bytes = new TextEncoder().encode(JSON.stringify({ ...luggage, campaign: campaign.fire ? { ...campaign, fire: packed(campaign.fire) } : campaign }));
  return MARK + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};

/** Messengers break long lines and people copy a word too much, so the code is looked for in the text. Null when it is not whole. */
export const unpack = (text: string): Luggage | null => {
  const code = text.replace(/\s+/g, '').match(/SALT1-([\w-]+)/)?.[1];
  if (!code) return null;
  try {
    const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Partial<Record<keyof Luggage, unknown>>;
    const campaign = readCampaign(value.campaign);
    return campaign && { campaign, daily: readDaily(value.daily), feats: readFeats(value.feats), riddles: readRiddles(value.riddles), today: readDaily(value.today) };
  } catch {
    return null;
  }
};

/** Asks the browser not to throw the game away when the device runs out of room. */
export const settle = (): void => {
  navigator.storage?.persist?.().catch(() => false);
};

/** Safari forgets pages that were not opened for a week, unless they are on the home screen. */
export const forgetful = (): boolean => /iPhone|iPad/.test(navigator.userAgent) && !window.matchMedia('(display-mode: standalone)').matches;
