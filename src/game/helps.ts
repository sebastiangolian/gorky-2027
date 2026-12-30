import { same, type Cell } from '../core/grid';
import { spoken } from '../core/lang';
import { AIDS, terrain } from './board';
import type { Campaign } from './campaign';
import type { Dare } from './dares';
import type { CrewKind } from './kinds';
import type { Mission } from './missions';
import type { MissionMap } from './setup';
import type { Battle } from './state';

/**
 * What the crew did in one place helps in another. It only ever helps: whoever has not been there finds the board as it always was.
 * Every help is something that stands on the board and can be pointed at.
 */

/** What it is, and the letter that puts it on the map. What has none does something to who or what stands there already. */
const LETTERS = {
  lamp: 'L', bags: '%', crystals: 'c', medicine: 'x', basket: 'y', teapot: 'z',
  /** Planks on barrels, in a hole where rubble lay. */
  raft: '=',
  /** Ground where there was water: a rope along the side of a ship, where the rail is missing. */
  line: '.',
  /** Whoever works it holds back a rising sea for one turn. */
  pump: 'p',
  /** Somebody has loosened a bolt of the creature that stands there. */
  bolt: null,
} as const;
export type HelpKind = keyof typeof LETTERS;

export interface Help {
  id: string;
  /** Won there, it is found here. */
  from: string;
  to: string;
  kind: HelpKind;
  cells: readonly Cell[];
  /** For the cards on the chart: a few words that also stand alone. */
  name: string;
  /** What it does, for whoever taps it. */
  text: string;
  /** Somebody points it out when the battle begins. */
  who: CrewKind;
  says: string;
  /** Where it can be had, for whoever has been beaten without it. */
  way?: string;
}

/** `way` is what somebody says about it who has been beaten there without it. What everybody has by then needs none. */
const help = (from: string, to: string, kind: HelpKind, cells: readonly (readonly [number, number])[], who: CrewKind, name: string, text: string, says: string, way?: string): Help =>
  spoken({ id: `${from}-${to}`, from, to, kind, cells: cells.map(([x, y]) => ({ x, y })), who, name, text, says, ...(way ? { way } : {}) }, 'name', 'text', 'says', 'way');

const REST = 'Whoever walks there hurt gets 3 health back. Whoever is well leaves it for the others.';

/**
 * Most of them come from the places nobody has to go to. The name and what it does stand on the card before, so they must not tell what happens there.
 * No help may win a dare by itself: nothing burns for the one without a lamp, and no barrel lies where many have to fall at once. See `scripts/helps.ts`.
 */
export const HELPS: readonly Help[] = [
  help('store', 'toll', 'medicine', [[3, 6]], 'rook', 'Bandages', REST, 'Bandages from the store. I left a note for whoever counts them.', 'There must be bandages in the lamp store. That is what stores are for.'),
  // One heap closes one side. With two the engine was as good as saved.
  help('office', 'raking', 'bags', [[4, 4]], 'mara', 'Sandbags', 'Nobody gets past them. Whatever comes for the engine from there has to go around.', 'Sandbags from the harbour office. He had filled them for the tide.', 'There are sandbags in the harbour office. Nobody needs them there any more.'),
  // It lies where the planks have a hole, and where a Hullback ends up that has run past somebody.
  help('office', 'causeway', 'raft', [[5, 6]], 'mara', 'A raft', 'It carries people. A creature that runs or is thrown onto it goes down with it, unless it flies.', 'The raft of the harbour master. When they charge, we step aside.', 'The harbour master had a raft. It must still be at his office.'),
  help('gallery', 'lamp', 'crystals', [[2, 3], [4, 3]], 'juno', 'Two crystals', 'A lamp nearby makes them shine. Creatures next to them lose 1 each time they begin to.', 'Two crystals from the gallery. They always liked a bit of light.', 'In the crystal gallery one candle was enough for the whole ceiling. We could do with that here.'),
  // Below the hole that everybody has to get through: whoever works it gives the others a turn, and is the last one up.
  help('rope', 'cisterns', 'pump', [[5, 9]], 'hessel', 'A pump', 'Stand next to it and tap it: this turn the sea takes no row. It takes the action, and it works once.', 'The eleven from the stairs have mended the pump down here. Whoever works it comes up last.', 'There is still the small bell. Whoever hears it may know how to work a pump.'),
  // A few steps from where people strike, and out of the rows and columns of The Undertow. Only a Breaker gets there.
  help('rope', 'lamp', 'basket', [[5, 4]], 'hessel', 'A basket', REST, 'A basket, a little out of the way. Sit down for a moment, whoever needs it.', 'Somebody has to ring the small bell. Then people come, and people bring something to eat.'),
  help('boy', 'channel', 'lamp', [[0, 4]], 'edda', 'A lamp that burns', 'It is lit already. Keep it that way.', 'Tam lit one on the way home. With one match. He counted.', 'There is a boy sitting out on that rock. He knows these lamps better than we do.'),
  help('constance', 'legs', 'medicine', [[1, 7]], 'edda', 'A medicine chest', REST, 'Her medicine chest. Paid for, never delivered. Until today.', 'There is a medicine chest on the Constance. Paid for, never delivered.'),
  help('constance', 'patience', 'line', [[0, 3], [6, 3], [0, 9], [6, 9]], 'rook', 'A mooring line', 'It closes four of the six gaps in the rail.', 'The line of the Constance, across the gaps. Old, but it holds.', 'There is a good mooring line on the Constance. It would close most of the gaps in this rail.'),
  help('shift', 'nine', 'bolt', [[2, 1], [3, 1], [2, 2], [3, 2]], 'rook', 'A loose bolt', 'Number Nine begins with 6 health less.', 'The night shift has loosened a bolt of hers. They always wanted to.', 'The night shift is still at its table. Those men know every bolt of hers.'),
  help('shift', 'castoff', 'lamp', [[1, 3]], 'juno', 'A lamp for the deck', 'It is lit already. Whoever has it beside them does not slide when the deck tilts.', 'The lamp of the night shift. They say they have seen enough of it.', 'The night shift still has a lamp. One like that is missing on this deck.'),
  help('lightship', 'wake', 'teapot', [[5, 8]], 'hessel', 'A pot of tea', REST, 'The three from the Patience have made tea. In a storm. I like them.'),
];

/**
 * Dares that a help would make harder, measured with `scripts/helps.ts`. It stays away from whoever takes one: a Hullback that goes down
 * with the raft fells nobody of its own any more. The pump is nobody's enemy, because nobody has to work it.
 */
export const HINDERS: Readonly<Record<string, readonly string[]>> = { 'causeway-own': ['office-causeway'] };
/** What has been won for this mission but stays away for this dare. */
export const away = (campaign: Pick<Campaign, 'stars'>, mission: Pick<Mission, 'id'>, dare?: Pick<Dare, 'id'>): Help[] => (dare ? helpsIn(campaign, mission).filter(({ id }) => HINDERS[dare.id]?.includes(id)) : []);

/** What waits for the crew in a mission, for whoever has taken this dare. */
export const helpsIn = ({ stars }: Pick<Campaign, 'stars'>, { id }: Pick<Mission, 'id'>, dare?: Pick<Dare, 'id'>): Help[] =>
  HELPS.filter((one) => one.to === id && stars[one.from] !== undefined && !(dare && HINDERS[dare.id]?.includes(one.id)));

/** The mission with all of that on its board. */
export const helped = <M extends MissionMap>(mission: M, helps: readonly Help[]): M => {
  if (helps.length === 0) return mission;
  const map = mission.map.map((row, y) => [...row].map((letter, x) => {
    const one = helps.find(({ cells }) => cells.some((cell) => same(cell, { x, y })));
    return (one && LETTERS[one.kind]) ?? letter;
  }).join(''));
  return { ...mission, map, helps: helps.map(({ id }) => id) };
};

/** Before the pump had to be worked, the first row of that mission went under in this turn instead of the first. */
const WAITED = 2;
/**
 * What there is to say in a mission, by turn. In a battle from that time the water waits for a turn, and so does what is said about it.
 * The sea may have taken a pump of today by now, so the starts of the turns are asked as well. A code brings none: there the water says whether it waits.
 */
export const tipsAfter = (tips: Partial<Record<number, string>>, b: Pick<Battle, 'helps' | 'props' | 'flood'>, turns: readonly Pick<Battle, 'props'>[] = []): Partial<Record<number, string>> =>
  b.flood === WAITED && helpsOn(b).some(({ kind }) => kind === 'pump') && ![b, ...turns].some(({ props }) => props.some(({ kind }) => kind === 'pump')) ? Object.fromEntries(Object.entries(tips).map(([turn, tip]) => [Number(turn) + 1, tip])) : tips;

/** What a loose bolt costs. */
export const BOLT = 6;
/** The health a creature has lost before anybody strikes. */
export const loosened = (helps: readonly string[] = [], cell: Cell): number => (helpsOn({ helps }).some(({ kind, cells }) => kind === 'bolt' && cells.some((one) => same(one, cell))) ? BOLT : 0);

/** All that is on this board from elsewhere. */
export const helpsOn = ({ helps = [] }: Pick<Battle, 'helps'>): Help[] => HELPS.filter(({ id }) => helps.includes(id));

/** Is it still there? A lamp can go out, somebody can break what blocks the way, and the sea can take all of it. */
const stands = (b: Battle, { kind }: Help, cell: Cell): boolean => {
  const ground = terrain(b, cell);
  if (kind === 'bags') return ground === 'rubble';
  if (kind === 'raft') return ground === 'raft';
  if (kind === 'line') return ground === 'floor' || ground === 'brine';
  if (kind === 'crystals') return ground === 'crystal';
  return b.props.some((prop) => prop.kind === kind && same(prop, cell) && (kind !== 'lamp' || prop.lit));
};

/** Where it is. What people walk onto, and a pump, lies where it lay when the battle began, also in one from before it was put somewhere else. */
const spots = ({ props }: Battle, { kind, cells }: Help): readonly Cell[] => (kind === 'pump' || Object.hasOwn(AIDS, kind) ? props.filter((prop) => prop.kind === kind) : cells);

/** What of all that can be told about. A battle saved before a raft or a pump was there has none on its board. A loose bolt is nowhere to be seen. */
export const helpsThere = (b: Battle): Help[] => helpsOn(b).filter((one) => one.kind === 'bolt' || spots(b, one).some((cell) => stands(b, one, cell)));

/** What was brought here from another mission, if it is on this cell. */
export const helpAt = (b: Battle, cell: Cell): Help | undefined => helpsOn(b).find((one) => spots(b, one).some((own) => same(own, cell)) && stands(b, one, cell));
