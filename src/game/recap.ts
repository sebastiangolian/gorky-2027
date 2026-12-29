import { told } from '../core/lang';
import type { Campaign } from './campaign';
import { dayOf } from './daily';

/** Whoever has been away for this many days has forgotten where the story stood. */
export const AWAY = 14;

/** The day as a whole number, by the calendar of the player, so that a saved game can hold it. */
export const dayNumber = (date = new Date()): number => Date.parse(dayOf(date)) / 864e5;

/** Has it been long since the last visit? A game from before the days were written down does not know. */
export const awayLong = ({ visited }: Pick<Campaign, 'visited'>, today = dayNumber()): boolean => visited !== undefined && today - visited >= AWAY;

/** Where the story stands, as the log of the Petrel has it. Each counts from the mission that has been won, and tells nothing of what comes later. */
const LOG: readonly (readonly [after: string | null, lines: readonly string[]])[] = ([
  [null, ['The light on Varn Skerry went out, and nobody answered the radio.', 'We took the Petrel to look. The town is white with salt, and some of the salt walks.']],
  ['infirmary', ['Juno, who dives for the salt works, is with us now. The company drilled under the sea bed and let the old brine out.', 'The road to the lighthouse goes through the boiler house. We are on it.']],
  ['boilers', ['Juno, who dives for the salt works, is with us now. The company drilled under the sea bed and let the old brine out.', 'We are through the boiler house. The lighthouse is still ahead.']],
  ['cottage', ["Keeper Hessel put the light out himself: the company's cheap oil was feeding something under the rock.", 'He hid three barrels of clean oil. They have to go up to the great lamp.']],
  ['lamp', ['The great lamp burns again, and the town has woken with a headache and questions.', 'That should have been the end of it. Then the sea went out.']],
  ['ebb', ["The company's ninth pump is still running, out where the sea was.", 'Edda, who kept the store, has it written down. We are walking out to turn it off.']],
  ['nine', ['Number Nine is off, and the sea came home. So are we going.', 'Its drill is lashed to the bow, to be sold for scrap. It hums.']],
  ['castoff', ['Things come up out of the sea and make for the bow. For the drill.', 'Edda says it is four tons of good steel. It stays aboard, for now.']],
  ['lightship', ['We lit the lightship Patience and woke the three men on her.', 'She is taking water. The drill still hums.']],
  ['patience', ['The Patience went down with her lamp burning. Her three men are with us.', 'So is the drill. We are not home yet.']],
  ['wake', ['We cut the drill loose, and what followed us went after it.', 'The Petrel is home. Nobody had kept us any supper.']],
] as const).map(([after, lines]) => [after, lines.map(told)]);

export const recapOf = ({ stars }: Pick<Campaign, 'stars'>): readonly string[] => LOG.filter(([after]) => after === null || stars[after] !== undefined).at(-1)![1];
export const RECAPS: readonly (readonly string[])[] = LOG.map(([, lines]) => lines);
