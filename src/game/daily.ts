import { Random } from '../core/random';
import { fighter, newCampaign, UPGRADES, type Upgrade } from './campaign';
import type { CrewKind } from './kinds';
import type { Fighter } from './setup';
import { createWatch, type Watch } from './watch';

/** The watch of the day: one place, one crew and one set of tools for everybody who plays on that date. */

export const DAILY_CREW: readonly CrewKind[] = ['mara', 'rook', 'juno'];

/** The date where the player is, as 2027-01-31. */
export const dayOf = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export interface Daily {
  day: string;
  seed: number;
  place: Watch;
  crew: Fighter[];
  /** One upgrade for each person, for this night only. */
  gifts: Upgrade[];
}

export const createDaily = (day: string): Daily => {
  const seed = Number(day.replaceAll('-', ''));
  const random = Random.for(seed, 3);
  const gifts = DAILY_CREW.map((who) => random.pick(UPGRADES.filter((upgrade) => upgrade.who === who && !upgrade.needs && !upgrade.after)));
  const fresh = newCampaign('steady');
  for (const { id, who } of gifts) fresh.crew[who] = { hp: 99, upgrades: [id] };
  return { day, seed, place: createWatch(seed, DAILY_CREW), crew: DAILY_CREW.map((who) => fighter(fresh, who)), gifts };
};

export interface DailyRecord {
  /** The last day that was played. */
  day: string;
  /** Most turns on that day. */
  best: number;
  /** Days in a row. */
  streak: number;
  /** Most turns on any day. */
  record: number;
}

const before = (day: string): string => {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() - 1);
  return dayOf(date);
};

export const keepDaily = (last: DailyRecord | null, day: string, turns: number): DailyRecord => {
  // A clock that went back, as on a flight to the west, takes no night away.
  if (last && last.day > day) return { ...last, record: Math.max(last.record, turns) };
  if (last?.day === day) return { ...last, best: Math.max(last.best, turns), record: Math.max(last.record, turns) };
  return { day, best: turns, streak: last?.day === before(day) ? last.streak + 1 : 1, record: Math.max(last?.record ?? 0, turns) };
};

/** Days in a row, as it looks today: a missed day ends it. */
export const streakOn = (last: DailyRecord | null, day: string): number => (last && (last.day >= day || last.day === before(day)) ? last.streak : 0);
