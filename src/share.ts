import { LOCALE, many, t } from './core/lang';

const PLAY = 'https://sebastiangolian.github.io/gorky-2027/';

/** One sentence about the watch of a day, or about one in a random place. */
export const boast = (day: string | null, turns: number, streak = 0): string => {
  const held = many(turns, 'for {n} turn', 'for {n} turns');
  if (day === null) return t('Saltlight: I held a night watch {held} before the sea had the place. Can you hold longer?', { held });
  const date = new Date(`${day}T12:00:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
  if (streak > 1) return t('Saltlight, the watch of {date}: I held {held}, {nights}. Can you hold longer?', { date, held, nights: many(streak, '{n} night in a row', '{n} nights in a row') });
  return t('Saltlight, the watch of {date}: I held {held}. Can you hold longer?', { date, held });
};

/** Opens the share sheet of the phone, or copies the text where there is none. Says what happened. */
export const share = async (day: string | null, turns: number, streak = 0): Promise<'shared' | 'copied' | 'failed'> => {
  const text = boast(day, turns, streak);
  try {
    if (navigator.share) {
      await navigator.share({ text, url: PLAY });
      return 'shared';
    }
    await navigator.clipboard.writeText(`${text} ${PLAY}`);
    return 'copied';
  } catch {
    // Closed without choosing, or not allowed.
    return 'failed';
  }
};
