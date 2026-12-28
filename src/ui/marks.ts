import { ICONS } from './icons';

/**
 * The signs on the board, each with a shape of its own, so that nobody has to go by the colour. "How to play" and the cards of
 * the creatures draw them with the same words, so they look there as they do on the board.
 *
 * Always there: `plan`, a red shield with a point, how hard a creature hits, and `plan spent`, hollow and struck through, if that hits
 * nobody. `hp`, a heart with what is left. `threat`, white, what somebody is about to lose. Everything else comes when it matters: for
 * whoever is chosen, looked at or being aimed at.
 *
 * `new` is a question mark: nobody has read about this kind of creature yet.
 *
 * That one of the crew is about to fall is no sign among the others: it is a large pin with their face, see `falling`. `fall` is the
 * same, small, among words.
 */
export type MarkKind = 'plan' | 'plan spent' | 'hp' | 'hp ours' | 'hp ward' | 'threat' | 'fall' | 'friend' | 'loss' | 'kill' | 'own' | 'heal' | 'dark' | 'stuck' | 'held' | 'wet' | 'new';

export const mark = (kind: MarkKind, text: string | number): string => `<b class="${kind}">${text}</b>`;
/** Signs that stay together. The first word says what they are about. */
export const signs = (about: string, ...marks: readonly string[]): string => (marks.join('') ? `<span class="signs ${about}">${marks.join('')}</span>` : '');

const INK = '#17121a';
/** Round, with a tip to the right that is turned to whoever it is about. */
const drop = (fill: string, rim: string): string => `<svg class="drop" viewBox="-30 -30 60 60" aria-hidden="true"><g stroke-linejoin="round"><path d="M17 -16L38 0 17 16A23.500 23.500 0 1 1 17 -16z" fill="${INK}" stroke="${INK}" stroke-width="8"/><path d="M17 -16L38 0 17 16A23.500 23.500 0 1 1 17 -16z" fill="${fill}" stroke="${rim}" stroke-width="3.500"/></g></svg>`;
/** One of the crew is about to fall, or what they guard is about to break: this one is seen before everything else. It says who. */
export const falling = (face: string | null): string => `<span class="pin falls${face ? '' : ' thing'}">${drop('#e0230c', '#fff')}${face ? `<img src="${face}" alt="">` : ''}<i>${ICONS.skull}</i></span>`;
/** The creature that an explanation speaks of. */
export const pointer = (): string => `<span class="pin points"><svg class="drop" viewBox="-30 -30 60 60" aria-hidden="true"><path d="M-24 -9H2V-23L28 0 2 23V9H-24z" fill="#ffc24a" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/></svg></span>`;
/** From signs to whoever they are about, where that is not plain. */
export const LEAD = `<svg viewBox="0 0 24 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 1.500L23 6 0 10.500z" fill="#f3ead2" stroke="${INK}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
