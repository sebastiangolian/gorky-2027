import { cellsOf, unitById } from './board';
import type { Cell } from '../core/grid';
import { counts, isMet, type Dared } from './dares';
import { FOES, type FoeKind } from './kinds';
import type { Battle, Command, Event, Unit } from './state';

/** The blow that decided a battle, as it can be shown once more. */
export interface Moment {
  /** The board just before it. */
  start: Battle;
  events: readonly Event[];
  /** Who falls last, or the great creature among those who fall. After that there is nothing to wait for. */
  last: Unit;
  drowned: boolean;
  /** Everything that has to be in the picture: whoever strikes, what blows up and where it came from, and everybody who falls. The last one is where it ends. */
  cells: readonly Cell[];
}

/** What the board looks like after some of the events of a turn. The rules only give the battle at its end. */
export const follow = (before: Battle, events: readonly Event[]): Battle => {
  const b: Battle = { ...before, terrain: [...before.terrain] };
  const change = (id: number, to: Partial<Unit>): void => void (b.units = b.units.map((unit) => (unit.id === id ? { ...unit, ...to } : unit)));
  for (const event of events) {
    if (event.t === 'move') change(event.id, { x: event.path.at(-1)!.x, y: event.path.at(-1)!.y });
    else if (event.t === 'push' || event.t === 'dive') change(event.id, { x: event.to.x, y: event.to.y });
    else if (event.t === 'hurt' || event.t === 'heal') change(event.id, { hp: event.hp });
    else if (event.t === 'intents') change(event.id, { intents: event.intents });
    else if (event.t === 'die' || event.t === 'leave') b.units = b.units.filter(({ id }) => id !== event.id);
    else if (event.t === 'emerge') b.units = [...b.units, event.unit];
    else if (event.t === 'prop') b.props = [...b.props.filter(({ id }) => id !== event.prop.id), event.prop];
    else if (event.t === 'roll') b.props = b.props.map((prop) => (prop.id === event.id ? { ...prop, x: event.to.x, y: event.to.y } : prop));
    else if (event.t === 'gone' || event.t === 'pickup') b.props = b.props.filter(({ id }) => id !== (event.t === 'gone' ? event.id : event.prop));
    else if (event.t === 'terrain') {
      const cells = new Set(event.cells.map(({ x, y }) => y * b.w + x));
      for (const i of cells) b.terrain[i] = event.terrain;
      // Whatever is wet does not burn. That is not said by itself.
      b.fire = b.fire.map((turns, i) => (cells.has(i) ? 0 : turns));
    }
    else if (event.t === 'fire') b.fire = event.fire;
    else if (event.t === 'marks') b.marks = event.marks;
  }
  return b;
};

/** Something begins here that has nothing to do with what was before: a blow, a tilt, the sea, or the fires at the end of a turn. */
const begins = (events: readonly Event[], i: number): boolean => {
  const event = events[i]!;
  if (event.t === 'hurt' && event.cause === 'fire') return !events.slice(0, i).some((one) => one.t === 'hurt' && one.cause === 'fire');
  return event.t === 'attack' || event.t === 'heel' || (event.t === 'terrain' && event.terrain === 'water');
};

/**
 * What is worth seeing once more at the end of a battle that was won: somebody has to fall for it, and nobody of ours.
 * Whoever has won here before has seen enough of plain blows. A chain of explosions, a whole crowd or a dare that was won is worth it every time.
 */
export const momentOf = (before: Battle, command: Command, events: readonly Event[], first: boolean, dare?: Dared): Moment | null => {
  const end = events.at(-1);
  if (end?.t !== 'end' || end.result !== 'won' || end.quiet) return null;
  const won = dare?.state === 'won';
  // Whoever holds out until dawn wins by that, whoever falls in the last minute. Only a dare can still hang on it.
  if (before.goal.kind === 'survive' && !(won && counts(dare) && !isMet(before.dare!))) return null;
  const known = new Map([...before.units, ...events.flatMap((event) => (event.t === 'emerge' ? [event.unit] : []))].map((unit) => [unit.id, unit]));
  const falls = (event: Event): boolean => event.t === 'die' && known.get(event.id)?.side === 'foe';
  const lastFall = events.reduce((found, event, i) => (falls(event) ? i : found), -1);
  if (lastFall < 0) return null;
  // An order is one thing from its beginning. Of the creatures' turn only the part counts in which the last one fell.
  let from = 0;
  if (command.do === 'end') for (from = lastFall; from > 0 && !begins(events, from);) from -= 1;
  let to = lastFall + 1;
  while (events[to]!.t !== 'end' && events[to]!.t !== 'pickup' && events[to]!.t !== 'leave' && !begins(events, to)) to += 1;
  const shown = events.slice(from, to);
  const dead = shown.filter((event): event is Extract<Event, { t: 'die' }> => event.t === 'die');
  if (dead.some(({ id }) => known.get(id)?.side === 'crew')) return null;
  const blasts = shown.filter(({ t }) => t === 'boom').length;
  if (!first && !won && blasts < 2 && dead.length < 3) return null;
  const great = dead.find(({ id }) => FOES[known.get(id)!.kind as FoeKind].boss) ?? dead.at(-1)!;
  const start = follow(before, events.slice(0, from));
  const cells: Cell[] = [];
  shown.forEach((event, i) => {
    if (event.t === 'boom') cells.push(event.at);
    // A barrel may have rolled a long way before it goes off.
    if (event.t === 'gone') cells.push(...start.props.filter(({ id }) => id === event.id));
    if (event.t === 'attack' || event.t === 'die') cells.push(...cellsOf(unitById(follow(start, shown.slice(0, i)), event.id)!));
  });
  return { start, events: shown, last: known.get(great.id)!, drowned: great.drowned, cells: cells.map(({ x, y }) => ({ x, y })) };
};
