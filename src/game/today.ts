import type { Theme } from '../render/themes';
import type { Campaign } from './campaign';
import { keepDaily, type DailyRecord } from './daily';
import { DAYS } from './days';
import { CREW_KINDS, type CrewKind } from './kinds';
import type { AttackId } from './attacks';
import type { Riddle } from './riddles';

/** The riddle of the day: the same one for everybody. It gets harder from Monday to Sunday, as in a newspaper. */

/** Everybody who can be in one has joined, and every creature has been met. */
const OPENS = 'cottage';
const THEMES: readonly Theme[] = ['pier', 'town', 'works', 'chapel', 'mine', 'tower', 'stage', 'rig'];

export const hasToday = (campaign: Campaign | null): boolean => campaign?.stars[OPENS] !== undefined;

/** Days since a Monday long ago. */
const daysTo = (day: string): number => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse('2024-01-01T00:00:00Z')) / 86_400_000);

export interface Today {
  riddle: Pick<Riddle, 'id' | 'theme' | 'map'>;
  /** Who can begin, and with what. */
  first: readonly [CrewKind, AttackId];
  way: string;
}

export const riddleOf = (day: string): Today => {
  const days = daysTo(day);
  const weekday = ((days % 7) + 7) % 7;
  const list = DAYS[weekday]!;
  const week = Math.floor(days / 7);
  const [map, way] = list[((week % list.length) + list.length) % list.length]!.split('|') as [string, string];
  // The first step that is not a walk.
  const [who, attack] = way.split('; ').find((step) => !step.includes(' to '))!.split(' ') as [CrewKind, AttackId];
  return { riddle: { id: day, theme: THEMES[((days % THEMES.length) + THEMES.length) % THEMES.length]!, map: map.split('/') }, first: [CREW_KINDS.find((kind) => kind === who)!, attack], way };
};

/** Two days ahead is a journey around the world. More than that was a clock that went wrong, and must not close the riddle for months. */
export const trusted = (last: DailyRecord | null, day: string): DailyRecord | null => (last && daysTo(last.day) - daysTo(day) > 2 ? null : last);
export const isSolved = (last: DailyRecord | null, day: string): boolean => (trusted(last, day)?.day ?? '') >= day;

/** Only the first time counts. */
export const keepToday = (last: DailyRecord | null, day: string, tries: number): DailyRecord => (isSolved(last, day) ? last! : keepDaily(trusted(last, day), day, tries));

/** Two devices of one player: days that follow each other make one row, whichever of the two they were solved on. */
export const joinToday = (one: DailyRecord | null, two: DailyRecord | null): DailyRecord | null => {
  if (!one || !two) return one ?? two;
  const [first, last] = one.day > two.day ? [two, one] : [one, two];
  if (first.day === last.day) return { ...one, streak: Math.max(one.streak, two.streak) };
  // The row on the later device began this long before its last day.
  const reach = daysTo(last.day) - daysTo(first.day);
  return reach <= last.streak ? { ...last, streak: Math.max(last.streak, first.streak + reach) } : last;
};
