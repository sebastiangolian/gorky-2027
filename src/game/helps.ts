import { same, type Cell } from '../core/grid';
import { spoken } from '../core/lang';
import { terrain } from './board';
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
  /** Ground where there was water: planks on barrels, or a rope along the side of a ship, where the rail is missing. */
  raft: '.', line: '.',
  /** It holds back a rising sea for one turn more. */
  pump: '%',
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
}

const help = (from: string, to: string, kind: HelpKind, cells: readonly (readonly [number, number])[], who: CrewKind, name: string, text: string, says: string): Help =>
  spoken({ id: `${from}-${to}`, from, to, kind, cells: cells.map(([x, y]) => ({ x, y })), who, name, text, says }, 'name', 'text', 'says');

const REST = 'Whoever walks there hurt gets 3 health back. Whoever is well leaves it for the others.';

/**
 * Most of them come from the places nobody has to go to. The name must not tell what happens there, because it stands on the card before.
 * No help may win a dare by itself: nothing burns for the one without a lamp, and no barrel lies where many have to fall at once. See `scripts/helps.ts`.
 */
export const HELPS: readonly Help[] = [
  help('store', 'toll', 'medicine', [[3, 6]], 'rook', 'Bandages', REST, 'Bandages from the store. I left a note for whoever counts them.'),
  help('office', 'raking', 'bags', [[2, 4], [4, 4]], 'mara', 'Sandbags', 'Nobody gets past them. Whatever wants the engine has to come from another side.', 'Sandbags from the harbour office. He had filled them for the tide.'),
  help('office', 'causeway', 'raft', [[0, 4], [0, 5]], 'mara', 'A raft', 'Two dry cells beside the planks. A good place when something charges.', 'The raft of the harbour master. When they charge, step aside.'),
  help('gallery', 'lamp', 'crystals', [[2, 3], [4, 3]], 'juno', 'Two crystals', 'A lamp nearby makes them shine. Creatures next to them lose 1 each time they begin to.', 'Two crystals from the gallery. They always liked a bit of light.'),
  help('rope', 'cisterns', 'pump', [[0, 10]], 'hessel', 'A pump', 'It holds the water back for one turn. The lowest row goes under at the end of turn 2.', 'The eleven from the stairs have been pumping. We have a turn more.'),
  help('rope', 'lamp', 'basket', [[3, 6]], 'hessel', 'A basket', REST, 'Somebody carried a basket up all those steps. For us.'),
  help('boy', 'channel', 'lamp', [[0, 4]], 'edda', 'A lamp that burns', 'It is lit already. Keep it that way.', 'Tam lit one on the way home. With one match. He counted.'),
  help('constance', 'legs', 'medicine', [[1, 7]], 'edda', 'A medicine chest', REST, 'Her medicine chest. Paid for, never delivered. Until today.'),
  help('constance', 'patience', 'line', [[0, 3], [6, 3], [0, 9], [6, 9]], 'rook', 'A mooring line', 'It closes four of the six gaps in the rail.', 'The line of the Constance, across the gaps. Old, but it holds.'),
  help('shift', 'nine', 'bolt', [[2, 1], [3, 1], [2, 2], [3, 2]], 'rook', 'A loose bolt', 'Number Nine begins with 6 health less.', 'The night shift has loosened a bolt of hers. They always wanted to.'),
  help('shift', 'castoff', 'lamp', [[1, 3]], 'juno', 'A lamp for the deck', 'It is lit already. Whoever has it beside them does not slide when the deck tilts.', 'The lamp of the night shift. They say they have seen enough of it.'),
  help('lightship', 'wake', 'teapot', [[5, 8]], 'hessel', 'A pot of tea', REST, 'The three from the Patience have made tea. In a storm. I like them.'),
];

/**
 * Dares that a help would make harder, measured with `scripts/helps.ts`. It stays away from whoever takes one: with the pump the sea takes
 * a row fewer before the crew is out, and fewer creatures with it. None of the others makes a difference that lasts over some hundred games.
 */
export const HINDERS: Readonly<Record<string, readonly string[]>> = { 'cisterns-drown': ['rope-cisterns'] };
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
  const later = mission.flood !== undefined && helps.some(({ kind }) => kind === 'pump') ? { flood: mission.flood + 1 } : {};
  return { ...mission, map, ...later, helps: helps.map(({ id }) => id) };
};

/** What there is to say in a mission, by turn. Where the water waits for a turn, so does what is said about it. */
export const tipsAfter = (tips: Partial<Record<number, string>>, helps: readonly string[] = []): Partial<Record<number, string>> =>
  HELPS.some(({ id, kind }) => kind === 'pump' && helps.includes(id)) ? Object.fromEntries(Object.entries(tips).map(([turn, tip]) => [Number(turn) + 1, tip])) : tips;

/** What a loose bolt costs. */
export const BOLT = 6;
/** The health a creature has lost before anybody strikes. */
export const loosened = (helps: readonly string[] = [], cell: Cell): number => (helpsOn({ helps }).some(({ kind, cells }) => kind === 'bolt' && cells.some((one) => same(one, cell))) ? BOLT : 0);

/** All that is on this board from elsewhere. */
export const helpsOn = ({ helps = [] }: Pick<Battle, 'helps'>): Help[] => HELPS.filter(({ id }) => helps.includes(id));

/** Is it still there? A lamp can go out, somebody can break what blocks the way, and the sea can take all of it. */
const stands = (b: Battle, { kind }: Help, cell: Cell): boolean => {
  const ground = terrain(b, cell);
  if (kind === 'bags' || kind === 'pump') return ground === 'rubble';
  if (kind === 'raft' || kind === 'line') return ground === 'floor' || ground === 'brine';
  if (kind === 'crystals') return ground === 'crystal';
  return b.props.some((prop) => prop.kind === kind && same(prop, cell) && (kind !== 'lamp' || prop.lit));
};

/** What was brought here from another mission, if it is on this cell. */
export const helpAt = (b: Battle, cell: Cell): Help | undefined => helpsOn(b).find((one) => one.cells.some((own) => same(own, cell)) && stands(b, one, cell));
