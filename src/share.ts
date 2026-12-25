const PLAY = 'https://sebastiangolian.github.io/gorky-2027/';

/** One sentence about the watch of a day, or about one in a random place. */
export const boast = (day: string | null, turns: number, streak = 0): string => {
  const held = `${turns} ${turns === 1 ? 'turn' : 'turns'}`;
  if (day === null) return `Saltlight: I held a night watch for ${held} before the sea had the place. Can you hold longer?`;
  const date = new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  return `Saltlight, the watch of ${date}: I held for ${held}${streak > 1 ? `, ${streak} nights in a row` : ''}. Can you hold longer?`;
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
