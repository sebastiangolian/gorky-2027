import type { Campaign } from './campaign';
import { keepDaily, type DailyRecord } from './daily';
import { joinToday } from './today';

/** What a night watch leaves behind: how long it has been held, and the longest anybody has held it. */

/** The turns that have been held: the one that is under way has not been. */
export const held = ({ turn }: { turn: number }): number => turn - 1;

/** What a watch of the day of this date has to beat. */
export const toBeat = (last: DailyRecord | null, day: string): number => (last?.day === day ? last.best : 0);

/**
 * The first watch beats nothing. One that is lost a second time, after a turn was taken back, does not beat itself: `beat` is the
 * longest there was when it began.
 */
const beats = (turns: number, beat: number, now: number): boolean => beat > 0 && turns > beat && turns >= now;

/** The watch of the day of one date is over. Says as well whether it beats an earlier one of that date. */
export const reckonDaily = (last: DailyRecord | null, day: string, turns: number, beat = toBeat(last, day)): { record: DailyRecord | null; best: boolean } => {
  // A night in which not one turn was held is no night in a row.
  return turns > 0 ? { record: keepDaily(last, day, turns), best: beats(turns, beat, toBeat(last, day)) } : { record: last, best: false };
};

/** Two devices of one player: nights that follow each other make one row, and the longest watch of both counts. */
export const joinDaily = (one: DailyRecord | null, two: DailyRecord | null): DailyRecord | null => {
  const both = joinToday(one, two);
  return one && two && both ? { ...both, best: Math.max(toBeat(one, both.day), toBeat(two, both.day)), record: Math.max(one.record, two.record) } : both;
};

/** A watch with one's own crew is over, on land or on the Petrel. */
export const reckonWatch = (campaign: Campaign, kind: 'watch' | 'sea', turns: number, beat = campaign[kind] ?? 0): { campaign: Campaign; best: boolean } => {
  const before = campaign[kind] ?? 0;
  return { campaign: turns > before ? { ...campaign, [kind]: turns } : campaign, best: beats(turns, beat, before) };
};
