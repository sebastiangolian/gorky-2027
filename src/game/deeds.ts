import { ATTACKS, type AttackId } from './attacks';
import { run } from './battle';
import { unitById, wardOf } from './board';
import { byTheirOwn } from './dares';
import { harmIn, isHarm, type Harm } from './falls';
import { seaWon } from './hindsight';
import { CREW, CREW_KINDS, FOES, type CrewKind, type FoeKind } from './kinds';
import type { Battle, Command, Event, Unit } from './state';
import { isCount } from '../core/read';

/** What people did for each other in a battle, and to each other. It is what they talk about by the fire. The first four and the lamp count only when they still hold at the end of the turn: nobody says thank you for help that was in vain. */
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
  /** Went into the sea, thrown or washed off, and was hauled out by whoever stood nearest. */
  | 'swim'
  /** Went down. */
  | 'fell'
  /** Dealt the last blow to a great creature. */
  | 'great'
  /** Kept a lamp from being put out. */
  | 'lamp'
  /** Opened chests, and never touched a creature: no blow, no push, no rope. */
  | 'chests'
  /** A creature finished off one of its own. */
  | 'own'
  /** Nobody lost any health at all. */
  | 'whole'
  // From here on: how a mission was lost.
  /** Everybody went down. */
  | 'all'
  /** The same, and this one went down before all the others, who were at least two. */
  | 'first'
  /** What they guarded is broken. */
  | 'broken'
  /** A lamp had gone out shortly before the end. */
  | 'out'
  /** The rising sea took more health than anything else. */
  | 'sea';

export interface Deed {
  what: DeedKind;
  /** Who did it. */
  by?: CrewKind;
  /** Whom it happened to. */
  to?: CrewKind;
  /** What it was done with. */
  with?: AttackId;
}

/** Help in a turn that is not over yet. */
interface Hope extends Deed {
  /** The lamps that would have gone out. One of them has to burn in the end. */
  lamps?: number[];
}

/** Kept in the battle, so that a turn that is taken back never happened. */
export interface Deeds {
  done: Deed[];
  hopes?: Hope[];
  /** Who has opened a chest, and who has laid hands on a creature. */
  opened: CrewKind[];
  struck: CrewKind[];
  hurt: boolean;
  /** What has cost the crew health since the battle began. Unknown in one that was begun in an older version. */
  harm?: Harm;
  /** The last turn in which a lamp went out. */
  out?: number;
}

/** A blow this hard is remembered by whoever did not get it. */
const HARD = 2;
/** For so many turns people say that it all went wrong after that. */
const SHORTLY = 2;

/** Nobody knows what happened before a battle that was begun in an older version. */
const none = (b: Battle): Deeds => ({ done: [], opened: [], struck: [], hurt: b.turn > 1, ...(b.turn > 1 ? {} : { harm: {} }) });

const kindOf = (unit: Unit): CrewKind => unit.kind as CrewKind;
/** Guests are not in the camp afterwards. */
const isCrew = (unit: Unit | undefined): unit is Unit => unit?.side === 'crew' && !CREW[kindOf(unit)].guest;
const lampsOut = (before: Battle, after: Battle): number[] => before.props.filter(({ id, kind, lit }) => kind === 'lamp' && lit && after.props.some((prop) => prop.id === id && !prop.lit)).map(({ id }) => id);

const added = (one: Harm, two: Harm): Harm => {
  const sum = { ...one };
  for (const [what, amount] of Object.entries(two) as [keyof Harm, number][]) sum[what] = (sum[what] ?? 0) + amount;
  return sum;
};

/** What there is to say about a lost battle. */
const defeat = (before: Battle, after: Battle, deeds: Deeds): Deed[] => {
  const { out } = deeds;
  if (wardOf(after)?.hp === 0) return [{ what: 'broken' }];
  if (after.units.some(({ side }) => side === 'crew')) return [];
  const lost: Deed[] = [{ what: 'all' }];
  const falls = after.falls ?? [];
  // Nobody can say who was the first when two went down in the same turn, or in a battle from an older version.
  const [first, second] = falls;
  if (falls.length === after.fallen.length && falls.length > 2 && first!.turn < second!.turn) lost.push({ what: 'first', to: first!.kind });
  if (out !== undefined && before.turn - out <= SHORTLY) lost.push({ what: 'out' });
  if (seaWon({ falls, deeds })) lost.push({ what: 'sea' });
  return lost;
};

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
  const burns = (id: number): boolean => after.props.some((prop) => prop.id === id && prop.lit);
  // Whoever is hurt all the same has nobody to thank for this turn.
  let hopes = (old.hopes ?? []).filter(({ to, lamps }) => (lamps ? lamps.some(burns) : after.units.some(({ id, kind }) => kind === to && !hurt.has(id))));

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
      hopes.push({ what, ...own, to: kindOf(unit) });
    }
    const lamps = lampsOut(before, feared).filter((id) => !lampsOut(after, now).includes(id) && burns(id));
    if (lamps.length > 0) hopes.push({ what: 'lamp', ...own, lamps });
    if (after.result === 'won' && events.some((event) => event.t === 'die' && known.get(event.id)?.side === 'foe' && FOES[known.get(event.id)!.kind as FoeKind].boss)) fresh.push({ what: 'great', ...own });
  }

  if (command.do === 'end') {
    if (byTheirOwn(before, events) > 0) fresh.push({ what: 'own' });
    for (const event of events) {
      const unit = 'id' in event ? known.get(event.id) : undefined;
      if (event.t === 'splash' && isCrew(unit) && unitById(after, event.id)) {
        // The crew are roped together. Whoever stands nearest has the other end.
        const [near] = after.units.filter((one) => isCrew(one) && one.id !== unit.id).sort((one, two) => Math.hypot(one.x - event.at.x, one.y - event.at.y) - Math.hypot(two.x - event.at.x, two.y - event.at.y));
        if (near) fresh.push({ what: 'swim', by: kindOf(near), to: kindOf(unit) });
      }
    }
  }

  if (command.do === 'end' || after.result !== 'playing') {
    fresh.push(...hopes.map(({ lamps: _, ...deed }) => deed));
    hopes = [];
  }

  const add = (list: readonly CrewKind[], more: boolean): CrewKind[] => (by && more && !list.includes(by) ? [...list, by] : [...list]);
  const deeds: Deeds = {
    done: [...old.done],
    opened: add(old.opened, command.do === 'move' && events.some(({ t }) => t === 'pickup')),
    struck: add(old.struck, command.do === 'attack' && events.some((event) => (event.t === 'hurt' || event.t === 'die' || event.t === 'push') && known.get(event.id)?.side === 'foe')),
    hurt: old.hurt || events.some((event) => event.t === 'hurt' && known.get(event.id)?.side === 'crew'),
  };
  const out = lampsOut(before, after).length > 0 ? before.turn : old.out;
  if (out !== undefined) deeds.out = out;
  if (old.harm) deeds.harm = added(old.harm, harmIn(before, events));
  if (hopes.length > 0) deeds.hopes = hopes;
  if (after.result === 'won') {
    for (const kind of deeds.opened) if (!deeds.struck.includes(kind) && crew.some((unit) => unit.kind === kind)) fresh.push({ what: 'chests', by: kind });
    if (!deeds.hurt) fresh.push({ what: 'whole' });
  }
  if (after.result === 'lost') fresh.push(...defeat(before, after, deeds));
  // Once is enough to be talked about.
  for (const deed of fresh) if (!deeds.done.some((one) => one.what === deed.what && one.by === deed.by && one.to === deed.to && one.with === deed.with)) deeds.done.push(deed);
  return deeds;
};

const KINDS: Record<DeedKind, true> = { saved: true, cover: true, line: true, shove: true, patch: true, mishap: true, swim: true, fell: true, great: true, lamp: true, chests: true, own: true, whole: true, all: true, first: true, broken: true, out: true, sea: true };

/** Out of a saved battle, which can be damaged. Then nobody knows what happened before, and the battle goes on. */
export const readDeeds = (value: unknown): Deeds | undefined => {
  if (typeof value !== 'object' || value === null) return undefined;
  const { done, hopes, opened, struck, hurt, out, harm } = value as Partial<Record<keyof Deeds, unknown>>;
  if (![done, opened, struck].every(Array.isArray) || typeof hurt !== 'boolean') return undefined;
  const people = (list: unknown): CrewKind[] => CREW_KINDS.filter((kind) => (list as unknown[]).includes(kind));
  const isPerson = (who: unknown): who is CrewKind => CREW_KINDS.includes(who as CrewKind);
  const deeds = (list: unknown): Hope[] => (list as unknown[]).flatMap((one): Hope[] => {
    const { what, by, to, with: attack, lamps } = (one ?? {}) as Partial<Record<keyof Hope, unknown>>;
    if (typeof what !== 'string' || !Object.hasOwn(KINDS, what) || ![by, to].every((who) => who === undefined || isPerson(who))) return [];
    if (attack !== undefined && !(typeof attack === 'string' && Object.hasOwn(ATTACKS, attack))) return [];
    if (lamps !== undefined && !(Array.isArray(lamps) && lamps.every((id) => isCount(id, 1_000_000)))) return [];
    return [{ what: what as DeedKind, ...(isPerson(by) ? { by } : {}), ...(isPerson(to) ? { to } : {}), ...(attack === undefined ? {} : { with: attack as AttackId }), ...(lamps === undefined ? {} : { lamps: lamps as number[] }) }];
  });
  return {
    done: deeds(done), opened: people(opened), struck: people(struck), hurt,
    ...(Array.isArray(hopes) ? { hopes: deeds(hopes) } : {}), ...(isCount(out) ? { out } : {}),
    ...(isHarm(harm) ? { harm } : {}),
  };
};
