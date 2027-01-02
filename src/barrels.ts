import { same, type Cell } from './core/grid';
import { small, t } from './core/lang';
import { heelIn, nightfall, puller, type Stop } from './game/battle';
import { attackOf, cellsOf, unitById } from './game/board';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind, type WardKind } from './game/kinds';
import type { Battle, Event, Prop, Unit } from './game/state';

/**
 * What becomes of a barrel on a ship, or where a great drill runs. It is played out to the tilt, or to the end of the turn, by the rules
 * themselves, as everybody stands now and with the blows that are announced, so what is said about it is what happens.
 */
export type Lot =
  /** It gets to what tilts the ship and costs it that much. `waits`: not at the end of this turn but of the next one, and until then a new blow may come. */
  | { what: 'hits'; loss: number; waits: boolean }
  /** Somebody's blow sets it off before the deck tilts. */
  | { what: 'struck'; by: Unit }
  /** It rolls into a fire on the way. */
  | { what: 'burns' }
  /** Something else that blows up on the tilting deck takes it along. */
  | { what: 'blast' }
  /** It goes off before the deck tilts, and by nobody's blow: a Burr that dies of a fire takes it along. */
  | { what: 'early' }
  | { what: 'stopped'; by: Stop }
  /** The drill runs into it this turn, which costs so much. `spare`: it is jammed without this one as well. */
  | { what: 'jams'; loss: number; spare: boolean }
  /** It would jam the drill, but the brine of the drill itself comes first. */
  | { what: 'drowned' }
  /** It goes off beside the drill, but does not jam it. */
  | { what: 'near'; loss: number }
  /** The drill does not get to it this turn, or does not run at all. */
  | { what: 'aside' };

/** Where a barrel goes off among these events. One that the sea takes, or that rolls over the side, is gone as well, but does not blow up. */
const goesOff = (events: readonly Event[], id: number): number => events.findIndex((event, i) => event.t === 'gone' && event.id === id && events[i + 1]?.t === 'boom');

/** Whose blow is under way when this event happens. It is over when they are done, and what a fire, a ring, the sea or the deck does is nobody's. */
const striker = (events: readonly Event[]): number | null =>
  events.reduce<number | null>((by, event) => {
    if (event.t === 'attack') return event.id;
    return event.t === 'intents' || event.t === 'heel' || (event.t === 'hurt' && event.cause !== undefined && ['fire', 'ring', 'sea', 'roll'].includes(event.cause)) ? null : by;
  }, null);

/** Barrels on a ship that somebody sets off before they can roll, if these events end the turn. */
export const doomed = (b: Battle, events: readonly Event[]): Set<number> => {
  if (!b.heel) return new Set();
  const tilt = events.findIndex(({ t: what }) => what === 'heel');
  const early = tilt < 0 ? events : events.slice(0, tilt);
  return new Set(b.props.flatMap(({ id, kind }) => (kind === 'barrel' && goesOff(early, id) >= 0 ? [id] : [])));
};

/** Whoever runs through everything but a barrel. */
const driller = ({ units }: Battle): Unit | undefined => units.find((unit) => unit.side === 'foe' && unit.attacks.some((id) => attackOf(unit, id).breaks));

/** The same for a drill. What counts is this turn: nobody knows yet where it runs in the next one. */
const drilled = (b: Battle, id: number, drill: Unit): Lot => {
  const breaks = (unit: Unit, attack: Unit['attacks'][number]): boolean => attackOf(unit, attack).breaks === true;
  const left = (then: Battle): number => unitById(then, drill.id)?.hp ?? 0;
  /** One end of the turn, with this barrel and without it. */
  const played = (now: Battle) => {
    const { battle, events } = nightfall(now);
    const other = nightfall({ ...now, props: now.props.filter((prop) => prop.id !== id) });
    const jams = (all: readonly Event[]): boolean => all.some((event) => event.t === 'stuck' && event.id === drill.id);
    const off = goesOff(events, id);
    const runs = events.findIndex((event) => event.t === 'attack' && event.id === drill.id && breaks(drill, event.attack));
    const start = events[runs];
    const met = start?.t === 'attack' && off > runs && start.hits.some((cell) => now.props.some((prop) => prop.id === id && same(prop, cell)));
    const ends = left(battle) === 0;
    return {
      events, off, early: off >= 0 && (runs < 0 || off < runs), loss: left(other.battle) - left(battle), ends: ends && left(other.battle) > 0, spare: jams(other.events),
      jammed: met && (jams(events) || ends), near: off >= 0 && events.slice(off).some((event) => event.t === 'hurt' && event.id === drill.id && event.cause === 'explosion'),
    };
  };
  const now = played(b);
  if (now.jammed && !now.spare) return { what: 'jams', loss: now.loss > 0 ? now.loss : drill.hp, spare: false };
  if (now.spare && now.near && now.loss > 0) return { what: 'jams', loss: now.loss, spare: true };
  const otherwise: Lot = now.near && now.loss > 0 ? { what: 'near', loss: now.loss } : { what: 'aside' };
  if (!now.early || now.ends) return otherwise;
  // Somebody comes before the drill. Would it get there without them, and without whoever would do it in their place? Every time around one more blow is left out.
  let first: Unit | undefined;
  let [then, all] = [now, b];
  while (then.early) {
    const by = unitById(all, striker(then.events.slice(0, then.off)) ?? -1);
    if (!by?.intents.some(({ attack }) => !breaks(by, attack))) return otherwise;
    first ??= by;
    all = { ...all, units: all.units.map((unit) => (unit.id === by.id ? { ...unit, intents: unit.intents.filter(({ attack }) => breaks(unit, attack)) } : unit)) };
    then = played(all);
  }
  return !then.jammed || !first ? otherwise : first.id === drill.id ? { what: 'drowned' } : { what: 'struck', by: first };
};

/** Nothing if there is nothing to say about it but that it blows up when it is hit. */
export const lotOf = (b: Battle, id: number): Lot | null => {
  if (b.result !== 'playing') return null;
  if (!b.heel) {
    const drill = driller(b);
    return drill ? drilled(b, id, drill) : null;
  }
  const { turns } = heelIn(b);
  let now = b;
  for (let turn = 0; turn <= turns; turn++) {
    const { battle, events, stops } = nightfall(now);
    if (doomed(now, events).has(id)) {
      const blow = striker(events.slice(0, goesOff(events, id)));
      const by = blow === null ? undefined : unitById(now, blow);
      return by ? { what: 'struck', by } : { what: 'early' };
    }
    if (turn < turns) {
      if (battle.result !== 'playing' || !battle.props.some((prop) => prop.id === id)) return null;
      now = battle;
      continue;
    }
    const [weight, barrel] = [puller(now), now.props.find((prop) => prop.id === id)];
    if (!weight || !barrel || !cellsOf(weight).some(({ y }) => y === barrel.y)) return null;
    const left = (then: Battle): number => unitById(then, weight.id)?.hp ?? 0;
    if (events.some((event) => event.t === 'lodge' && event.id === id)) {
      const without = left(nightfall({ ...now, props: now.props.filter((prop) => prop !== barrel) }).battle);
      // With others that are enough by themselves it is one of those that finish it.
      return { what: 'hits', loss: without - left(battle) || weight.hp, waits: turns > 0 };
    }
    const off = goesOff(events, id);
    if (off >= 0) {
      const last = events[off - 1];
      return { what: last?.t === 'roll' && last.id === id ? 'burns' : 'blast' };
    }
    // Behind another barrel it is what holds that one.
    let by = stops.get(id);
    for (let next = by; next && 'prop' in next && next.prop.kind === 'barrel'; next = stops.get(next.prop.id)) by = stops.get(next.prop.id) ?? by;
    return by ? { what: 'stopped', by } : null;
  }
  return null;
};

/** The deck that barrels roll along to get to what tilts the ship: the rows it lies in, which run up a board that lies on its side. */
export const laneCells = (b: Battle): number[] => {
  const weight = b.heel && puller(b);
  if (!weight) return [];
  const rows = new Set(cellsOf(weight).map(({ y }) => y));
  return b.terrain.flatMap((ground, i) => (rows.has(Math.floor(i / b.w)) && !['water', 'wall', 'rubble'].includes(ground) ? [i] : []));
};

/** Do these words speak of that lane? Then the board shows where it is. */
export const namesLane = (text: string): boolean => new RegExp(`(^|[^\\p{L}])(${t('lane|lanes')})(?!\\p{L})`, 'iu').test(text);

const THINGS: Record<Exclude<Prop['kind'], WardKind>, string> = {
  lamp: t('A lamp|in the way'), barrel: t('Another barrel|in the way'), crate: t('A chest|in the way'), pump: t('A pump|in the way'),
  medicine: t('A medicine chest|in the way'), basket: t('A basket|in the way'), teapot: t('A pot of tea|in the way'),
};
const named = (stop: Stop): string => {
  if ('unit' in stop) return (stop.unit.side === 'crew' ? CREW[stop.unit.kind as CrewKind] : FOES[stop.unit.kind as FoeKind]).name;
  if ('ground' in stop) return stop.ground === 'rubble' ? t('Cargo|in the way') : t('A wall|in the way');
  return stop.prop.kind in WARDS ? WARDS[stop.prop.kind as WardKind].name : THINGS[stop.prop.kind as keyof typeof THINGS];
};

/** The same in words, without the full stop: what comes of it, and what can be done about that. `after` a name and a colon it goes on in the same sentence. It has to fit beside two buttons on a small phone. */
export const lotText = (lot: Lot, after = false): string => {
  // These two begin with a name.
  if (lot.what === 'drowned') return t('Number Nine sets it off first, with its brine');
  if (lot.what === 'struck') {
    const { name, pulls } = FOES[lot.by.kind as FoeKind];
    return pulls ? t('The Wake sets it off first. End your turns outside its lane') : t('{name} sets it off first. Stop that blow', { name });
  }
  const said = lot.what === 'hits' ? (lot.waits ? t('Next turn it costs The Wake {n}, unless you draw a blow into its lane', { n: lot.loss }) : t('When this turn ends, it rolls into The Wake: −{n}', { n: lot.loss }))
    : lot.what === 'burns' ? t('Fire burns on its way: it blows up before it gets to The Wake')
    : lot.what === 'blast' ? t('Another explosion sets it off before it gets to The Wake')
    : lot.what === 'jams' ? (lot.spare ? t('The drill jams without it as well. This one adds −{n}', { n: lot.loss }) : t('When this turn ends, the drill jams on it: −{n}', { n: lot.loss }))
    : lot.what === 'near' ? t('It goes off beside Number Nine: −{n}', { n: lot.loss })
    : lot.what === 'aside' ? t('The drill does not get to it this turn')
    : lot.what === 'early' ? t('An explosion sets it off before the deck tilts')
    : t('In its way to The Wake: {name}', { name: named(lot.by) });
  return after ? small(said) : said;
};

/** What there is to say about the barrel in this cell. */
export const lotAt = (b: Battle, cell: Cell, after = false): string => {
  const barrel = b.props.find((prop) => prop.kind === 'barrel' && same(prop, cell));
  const lot = barrel && lotOf(b, barrel.id);
  return lot ? lotText(lot, after) : '';
};
