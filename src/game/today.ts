import type { Theme } from '../render/themes';
import type { Campaign } from './campaign';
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
