const PLAY = 'https://sebastiangolian.github.io/gorky-2027/';

export const boast = (day: string, turns: number, streak: number): string => {
  const date = new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  return `Saltlight, the watch of ${date}: I held for ${turns} ${turns === 1 ? 'turn' : 'turns'}${streak > 1 ? `, ${streak} nights in a row` : ''}. Can you hold longer?`;
};

/** Opens the share sheet of the phone, or copies the text where there is none. Says what happened. */
export const share = async (day: string, turns: number, streak: number): Promise<'shared' | 'copied' | 'failed'> => {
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
