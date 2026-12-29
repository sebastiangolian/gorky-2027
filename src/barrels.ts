import { same, type Cell } from './core/grid';
import { small, t } from './core/lang';
import { heelIn, nightfall, puller, type Stop } from './game/battle';
import { cellsOf, unitById } from './game/board';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind, type WardKind } from './game/kinds';
import type { Battle, Event, Prop, Unit } from './game/state';

/**
 * What becomes of a barrel on a ship. It is played out to the tilt by the rules themselves, as everybody stands now and with the blows
 * that are announced, so what is said about it is what happens.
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
  | { what: 'stopped'; by: Stop };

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

/** Nothing if there is nothing to say about it but that it blows up when it is hit. */
export const lotOf = (b: Battle, id: number): Lot | null => {
  if (!b.heel || b.result !== 'playing') return null;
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
  // This one begins with a name.
  if (lot.what === 'struck') {
    const { name, pulls } = FOES[lot.by.kind as FoeKind];
    return pulls ? t('The Wake sets it off first. End your turns outside its rows') : t('{name} sets it off first. Stop that blow', { name });
  }
  const said = lot.what === 'hits' ? (lot.waits ? t('Next turn it costs The Wake {n}, unless you draw a blow to these rows', { n: lot.loss }) : t('When this turn ends, it rolls into The Wake: −{n}', { n: lot.loss }))
    : lot.what === 'burns' ? t('Fire burns on its way: it blows up before it gets to The Wake')
    : lot.what === 'blast' ? t('Another explosion sets it off before it gets to The Wake')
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
