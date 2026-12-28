import type { Campaign } from './campaign';
import { keepDaily, type DailyRecord } from './daily';

/** What a night watch leaves behind: how long it has been held, and the longest anybody has held it. */

/** The turns that have been held: the one that is under way has not been. */
export const held = ({ turn }: { turn: number }): number => turn - 1;

/** The watch of the day of one date is over. Says as well whether nobody has held it longer on that date. */
export const reckonDaily = (last: DailyRecord | null, day: string, turns: number): { record: DailyRecord | null; best: boolean } => {
  const best = last?.day !== day || turns > last.best;
  // A night in which not one turn was held is no night in a row.
  return turns > 0 ? { record: keepDaily(last, day, turns), best } : { record: last, best: false };
};

/** A watch with one's own crew is over, on land or on the Petrel. */
export const reckonWatch = (campaign: Campaign, kind: 'watch' | 'sea', turns: number): { campaign: Campaign; best: boolean } => {
  const best = turns > (campaign[kind] ?? 0);
  return { campaign: best ? { ...campaign, [kind]: turns } : campaign, best };
};
