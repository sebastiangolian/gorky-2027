/**
 * The signs on the board, each with a shape of its own, so that nobody has to go by the colour. "How to play" and the cards of
 * the creatures draw them with the same words, so they look there as they do on the board.
 *
 * Always there: `plan`, a red shield with a point, how hard a creature hits, and `plan spent`, hollow and struck through, if that hits
 * nobody. `hp`, a heart with what is left. `threat`, white, what somebody is about to lose, or a skull. Everything else comes when it
 * matters: for whoever is chosen, looked at or being aimed at.
 */
export type MarkKind = 'plan' | 'plan spent' | 'hp' | 'hp ours' | 'hp ward' | 'threat' | 'fall' | 'friend' | 'loss' | 'kill' | 'own' | 'heal' | 'dark' | 'stuck' | 'held' | 'wet';

export const mark = (kind: MarkKind, text: string | number): string => `<b class="${kind}">${text}</b>`;
/** Signs that stay together. The first word says what they are about. */
export const signs = (about: string, ...marks: readonly string[]): string => (marks.join('') ? `<span class="signs ${about}">${marks.join('')}</span>` : '');

