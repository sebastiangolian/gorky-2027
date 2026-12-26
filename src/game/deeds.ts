import type { AttackId } from './attacks';
import { run } from './battle';
import { unitById } from './board';
import { CREW, FOES, type CrewKind, type FoeKind } from './kinds';
import type { Battle, Command, Event, Unit } from './state';

/** What people did for each other in a battle, and to each other. It is what they talk about by the fire. */
export type DeedKind =
  /** Would have fallen this turn, and did not, because somebody dealt with the creature. */
  | 'saved'
  /** The same for a hard blow that nobody would have died of. */
  | 'cover'
  /** Dragged out of harm on the life line. */
  | 'line'
  /** Pushed out of harm by an attack of a friend. */
  | 'shove'
  /** Bandaged by somebody else. */
  | 'patch'
  /** Hurt by a friend. */
  | 'mishap'
  /** Thrown into the sea by a creature and hauled out by whoever stood nearest. */
  | 'swim'
  /** Went down. */
  | 'fell'
  /** Dealt the last blow to a great creature. */
  | 'great'
  /** Kept a lamp from being put out. */
  | 'lamp'
  /** Opened chests, and never touched a creature. */
  | 'chests'
  /** A creature finished off one of its own. */
  | 'own'
  /** Nobody lost any health at all. */
  | 'whole';

export interface Deed {
  what: DeedKind;
  /** Who did it. */
  by?: CrewKind;
  /** Whom it happened to. */
  to?: CrewKind;
  /** What it was done with. */
  with?: AttackId;
}

/** Kept in the battle, so that a turn that is taken back never happened. */
export interface Deeds {
  done: Deed[];
  /** Who has opened a chest, and who has hurt a creature. */
  opened: CrewKind[];
  struck: CrewKind[];
  hurt: boolean;
}

/** A blow this hard is remembered by whoever did not get it. */
const HARD = 2;

/** Nobody knows what happened before a battle that was begun in an older version. */
const none = (b: Battle): Deeds => ({ done: [], opened: [], struck: [], hurt: b.turn > 1 });

const kindOf = (unit: Unit): CrewKind => unit.kind as CrewKind;
/** Guests are not in the camp afterwards. */
const isCrew = (unit: Unit | undefined): unit is Unit => unit?.side === 'crew' && !CREW[kindOf(unit)].guest;
const lampsOut = (before: Battle, after: Battle): number[] => before.props.filter(({ id, kind, lit }) => kind === 'lamp' && lit && after.props.some((prop) => prop.id === id && !prop.lit)).map(({ id }) => id);

/** The deeds of a battle after one more command. */
export const witness = (before: Battle, command: Command, events: readonly Event[], after: Battle): Deeds => {
  const old = before.deeds ?? none(before);
  const known = new Map([...before.units, ...events.flatMap((event) => (event.t === 'emerge' ? [event.unit] : []))].map((unit) => [unit.id, unit]));
  const actor = 'id' in command ? known.get(command.id) : undefined;
  const by = isCrew(actor) ? kindOf(actor) : undefined;
  const fresh: Deed[] = [];
  const crew = before.units.filter(isCrew);
  const hurt = new Set(events.flatMap((event) => (event.t === 'hurt' ? [event.id] : [])));
  const others = crew.filter((unit) => unit !== actor);

  for (const event of events) if (event.t === 'die' && isCrew(known.get(event.id))) fresh.push({ what: 'fell', to: kindOf(known.get(event.id)!) });

  if (command.do === 'attack' && by) {
    const own = { by, with: command.attack };
    for (const { id, kind } of others) if (hurt.has(id)) fresh.push({ what: 'mishap', ...own, to: kind as CrewKind });
    for (const event of events) if (event.t === 'heal' && command.attack === 'patch' && others.some(({ id }) => id === event.id)) fresh.push({ what: 'patch', ...own, to: kindOf(known.get(event.id)!) });
    // What would have happened if the turn had ended before it, and what would happen now.
    const feared = run(before, { do: 'end' }).battle;
    const now = after.result === 'playing' ? run(after, { do: 'end' }).battle : after;
    for (const unit of others) {
      const loss = (b: Battle, end: Battle): number => (unitById(b, unit.id)?.hp ?? 0) - (unitById(end, unit.id)?.hp ?? 0);
      if (hurt.has(unit.id) || loss(before, feared) < HARD || loss(after, now) > 0) continue;
      const moved = events.some((event) => event.t === 'push' && event.id === unit.id);
      const what = moved ? (command.attack === 'rope' ? 'line' : 'shove') : unitById(feared, unit.id) ? 'cover' : 'saved';
      fresh.push({ what, ...own, to: kindOf(unit) });
    }
    if (lampsOut(before, feared).some((id) => !lampsOut(after, now).includes(id) && after.props.some((prop) => prop.id === id && prop.lit))) fresh.push({ what: 'lamp', ...own });
    if (after.result === 'won' && events.some((event) => event.t === 'die' && known.get(event.id)?.side === 'foe' && FOES[known.get(event.id)!.kind as FoeKind].boss)) fresh.push({ what: 'great', ...own });
  }

  if (command.do === 'end') {
    let cause: Event | undefined;
    for (const event of events) {
      if (['attack', 'intents', 'marks', 'fire', 'terrain', 'heel'].includes(event.t)) cause = event;
      const unit = 'id' in event ? known.get(event.id) : undefined;
      if (event.t === 'die' && unit?.side === 'foe' && cause?.t === 'attack' && cause.id !== event.id) fresh.push({ what: 'own' });
      if (event.t === 'splash' && isCrew(unit) && unitById(after, event.id)) {
        // The crew are roped together. Whoever stands nearest has the other end.
        const [near] = after.units.filter((one) => isCrew(one) && one.id !== unit.id).sort((one, two) => Math.hypot(one.x - event.at.x, one.y - event.at.y) - Math.hypot(two.x - event.at.x, two.y - event.at.y));
        if (near) fresh.push({ what: 'swim', by: kindOf(near), to: kindOf(unit) });
      }
    }
  }

  const add = (list: readonly CrewKind[], more: boolean): CrewKind[] => (by && more && !list.includes(by) ? [...list, by] : [...list]);
  const deeds: Deeds = {
    done: [...old.done],
    opened: add(old.opened, command.do === 'move' && events.some(({ t }) => t === 'pickup')),
    struck: add(old.struck, command.do === 'attack' && events.some((event) => event.t === 'hurt' && known.get(event.id)?.side === 'foe')),
    hurt: old.hurt || events.some((event) => event.t === 'hurt' && known.get(event.id)?.side === 'crew'),
  };
  if (after.result === 'won') {
    for (const kind of deeds.opened) if (!deeds.struck.includes(kind) && crew.some((unit) => unit.kind === kind)) fresh.push({ what: 'chests', by: kind });
    if (!deeds.hurt) fresh.push({ what: 'whole' });
  }
  // Once is enough to be talked about.
  for (const deed of fresh) if (!deeds.done.some((one) => one.what === deed.what && one.by === deed.by && one.to === deed.to && one.with === deed.with)) deeds.done.push(deed);
  return deeds;
};
