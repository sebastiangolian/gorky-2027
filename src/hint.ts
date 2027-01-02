import { walk, type Cell } from './core/grid';
import { t } from './core/lang';
import { shownBy } from './foretell';
import { dusk, floodIn, floodRow, nightfall, run } from './game/battle';
import { distances, goalLamps, terrain, unitById, wardOf } from './game/board';
import { isOpen } from './game/bold';
import { FOES, WARDS, type FoeKind } from './game/kinds';
import { home } from './game/sense';
import type { Battle, Command, Event, Prop, Unit } from './game/state';
import { after, blows, enough, falling, forDare, lost, nameOf, nears } from './idea';

/**
 * What the light bulb says: what matters most on this board now, and who can do something about it. It is worked out from a good order of
 * that person, so it is true, but it does not say which attack, which cell, or what comes of it in numbers: the player finds the move.
 */

/** What lights up on the board: as many cells from its corner on as it is wide. */
export interface Spot extends Cell { size: number }

export type HintKind =
  | 'end' | 'wins' | 'home' | 'ward' | 'falls' | 'dare' | 'goalLamp' | 'chest' | 'lamp' | 'pump' | 'health' | 'hurt' | 'toChest' | 'toLamp'
  | 'water' | 'own' | 'barrel' | 'fire' | 'sharp' | 'stuck' | 'several' | 'crash' | 'light' | 'fells' | 'reach' | 'keg' | 'help'
  | 'ring' | 'sea' | 'exit' | 'self' | 'closer' | 'place';

export interface Hint {
  kind: HintKind;
  text: string;
  /** Who can do it, unless that is the question. */
  who: number | null;
  /** That person and what it is about. */
  lit: readonly Spot[];
}

type Thing = Unit | Prop;
const spot = (one: Thing | Cell): Spot => ({ x: one.x, y: one.y, size: 'size' in one ? one.size : 1 });
const foeName = ({ kind }: Unit): string => FOES[kind as FoeKind].name;
const isCrew = ({ side }: Unit): boolean => side === 'crew';
const isFoe = ({ side }: Unit): boolean => side === 'foe';

/** The creatures that strike this person or this thing when the turn ends. */
const strikers = (b: Battle, events: readonly Event[], id: number): Unit[] => {
  const ids = new Set(blows(events).flatMap(({ by, whom }) => (whom === id ? [by] : [])));
  let by = -1;
  for (const event of events) {
    if (event.t === 'attack') by = event.id;
    else if (event.t === 'prop' && event.prop.id === id) ids.add(by);
  }
  return b.units.filter((unit) => isFoe(unit) && ids.has(unit.id));
};

/** What a blow does that can be found by looking at the board. The first of these that is true is said. */
const way = (b: Battle, blow: Extract<Command, { do: 'attack' }>, last: Battle): { kind: HintKind; text: string; about: readonly (Thing | Cell)[] } | null => {
  const who = nameOf(unitById(b, blow.id)!);
  const there = b.units.filter(isFoe);
  const { events } = run(b, blow);
  const [now, then] = [nightfall(b), last.result === 'playing' ? nightfall(last) : { battle: last, events: [] as readonly Event[] }];
  const foe = (of: (event: Event) => boolean, among: readonly Event[] = events): Unit | undefined => there.find(({ id }) => among.some((event) => 'id' in event && event.id === id && of(event)));
  const cause = (...causes: readonly string[]) => (event: Event): boolean => event.t === 'hurt' && causes.includes(event.cause ?? '');
  const is = (...kinds: readonly Event['t'][]) => (event: Event): boolean => kinds.includes(event.t);
  const wet = foe(is('splash')) ?? foe((event) => event.t === 'die' && event.drowned);
  if (wet) return { kind: 'water', text: t('{name} may end up in the water. Let {who} try.', { name: foeName(wet), who }), about: [wet] };
  const own = (among: readonly Event[], id: number): number => blows(among).reduce((sum, { by, whom, n }) => sum + (whom === id && by !== id && there.some((one) => one.id === by) ? n : 0), 0);
  const struck = there.find(({ id }) => unitById(last, id) && own(then.events, id) > own(now.events, id));
  if (struck) return { kind: 'own', text: t('{name} may get hit by its own. {who} can see to that.', { name: foeName(struck), who }), about: [struck] };
  const barrel = b.props.find((prop) => prop.kind === 'barrel' && !last.props.some(({ id }) => id === prop.id));
  if (barrel && foe(cause('explosion'))) return { kind: 'barrel', text: t('That barrel stands in a good place. Let {who} try.', { who }), about: [barrel] };
  const burns = (among: readonly Event[], id: number): boolean => among.some((event) => 'id' in event && event.id === id && cause('fire')(event));
  const hot = foe(cause('fire')) ?? there.find(({ id }) => burns(then.events, id) && !burns(now.events, id));
  if (hot) return { kind: 'fire', text: t('{name} may end up in the fire. Let {who} try.', { name: foeName(hot), who }), about: [hot] };
  const spiked = foe(cause('spikes'));
  if (spiked) return { kind: 'sharp', text: t('{name} may end up on the spikes. Let {who} try.', { name: foeName(spiked), who }), about: [spiked] };
  const stuck = foe(is('stuck'));
  if (stuck) return { kind: 'stuck', text: t('{name} may lose a turn. Let {who} try.', { name: foeName(stuck), who }), about: [stuck] };
  const freed = b.units.find((one) => isCrew(one) && one.id !== blow.id && one.held?.length && unitById(last, one.id) && !unitById(last, one.id)!.held?.length);
  if (freed) return { kind: 'help', text: t('{name} is held fast. {who} can help.', { name: nameOf(freed), who }), about: [freed] };
  const healed = b.units.find((one) => isCrew(one) && (unitById(last, one.id)?.hp ?? 0) > one.hp);
  if (healed) return { kind: 'help', text: healed.id === blow.id ? t('{who} can get some health back now.', { who }) : t('{name} could do with some care. {who} can help.', { name: nameOf(healed), who }), about: healed.id === blow.id ? [] : [healed] };
  // Only one of them lights up: which others there are is for the player to find.
  const hit = there.filter(({ id, hp }) => (unitById(last, id)?.hp ?? 0) < hp);
  if (hit.length > 1) return { kind: 'several', text: t('More than one creature can be hit at once. Let {who} try.', { who }), about: hit.slice(0, 1) };
  const bumped = foe(cause('crash'));
  if (bumped) return { kind: 'crash', text: t('{name} may be knocked into something. Let {who} try.', { name: foeName(bumped), who }), about: [bumped] };
  const gone = there.find(({ id }) => !unitById(last, id)) ?? there.find(({ id }) => unitById(now.battle, id) && !unitById(then.battle, id));
  if (gone) return { kind: 'fells', text: t('{name} may fall this very turn. Let {who} try.', { name: foeName(gone), who }), about: [gone] };
  const [shown] = [...shownBy(b, last)].map((id) => unitById(b, id)!);
  if (shown) return { kind: 'light', text: t('{name} stands in the dark, where blows count half. {who} can bring light.', { name: foeName(shown), who }), about: [shown] };
  if (hit[0]) return { kind: 'reach', text: t('{name} is within reach. Let {who} strike.', { name: foeName(hit[0]), who }), about: [hit[0]] };
  const put = last.props.find(({ id, kind }) => kind === 'barrel' && !b.props.some((prop) => prop.id === id));
  const [near] = put ? [...there].sort((one, two) => walk(one, put) - walk(two, put)) : [];
  if (near) return { kind: 'keg', text: t('{name} could walk into a trap. Let {who} set one.', { name: foeName(near), who }), about: [near] };
  return null;
};

/** What to say instead of this order. `does` is a good one, as the thinker finds it. */
export const hintOf = (b: Battle, does: readonly Command[]): Hint => {
  const [first] = does;
  const quiet = (kind: HintKind, text: string): Hint => ({ kind, text, who: null, lit: [] });
  if (!first || !('id' in first)) {
    const night = dusk(b);
    const safe = night.result === 'playing' && [...b.units.filter(isCrew), ...[wardOf(b) ?? []].flat()].every((one) => lost(one, night) <= 0);
    return quiet('end', safe ? t('Nobody is in danger here. You can end the turn.') : enough(b));
  }
  const me = unitById(b, first.id)!;
  const who = nameOf(me);
  const last = after(b, does);
  const [now, then] = [nightfall(b), last.result === 'playing' ? nightfall(last) : { battle: last, events: [] as readonly Event[] }];
  const [idle, night] = [now.battle, then.battle];
  const said = (kind: HintKind, text: string, ...about: readonly (Thing | Cell)[]): Hint => ({ kind, text, who: me.id, lit: [me, ...about.filter((one) => one !== me)].map(spot) });
  const foes = b.units.filter(isFoe);
  const strike = does.at(-1)!;
  const hit = foes.filter(({ id, hp }) => (unitById(last, id)?.hp ?? 0) < hp);

  if (last.result === 'won') {
    const use = strike.do === 'kindle' ? b.props.filter(({ id }) => id === strike.lamp) : strike.do === 'attack' ? hit.slice(0, 1) : b.props.filter(({ id, kind }) => kind === 'crate' && !last.props.some((prop) => prop.id === id));
    const text = strike.do === 'attack' ? t('One blow wins this mission. Who strikes it?') : strike.do === 'kindle' ? t('One lamp wins this mission. Who lights it?') : use.length > 0 ? t('One chest wins this mission. Who opens it?') : t('One step wins this mission. Who takes it?');
    // Who it is would be the answer.
    return { ...quiet('wins', isOpen(b.dare) && last.dare?.state !== 'won' ? `${text} ${t('But without the dare.')}` : text), lit: use.map(spot) };
  }
  const start = home(b)?.does[0];
  if (start?.do === 'move' && start.id === me.id && first.do === 'move' && start.to.x === first.to.x && start.to.y === first.to.y) return said('home', t('All of you can be out this turn. Let {who} go first.', { who }));

  // Who or what does not get through this turn, and whether this order is enough, or only a beginning.
  const price = falling(b, does);
  const dear = price.me || price.others.length > 0;
  const ward = wardOf(b);
  const begins = (id: number): boolean => strikers(b, now.events, id).some((one) => lost(one, last) > 0) || (strikers(b, now.events, id).length > strikers(last, then.events, id).length);
  const rescue = (kind: HintKind, name: string, one: Thing, saved: boolean, breaks: boolean): Hint => {
    const needs = breaks ? t('{name} will break if nothing is done.', { name }) : t('{name} will fall if nothing is done.', { name });
    const helps = !saved ? t('{who} can begin.', { who }) : dear ? t('{who} can prevent it, but somebody will fall.', { who }) : t('{who} can prevent it.', { who });
    return said(kind, `${needs} ${helps}`, one);
  };
  if (ward && wardOf(idle)?.hp === 0) {
    const saved = (wardOf(night)?.hp ?? 0) > 0;
    if (saved || begins(ward.id)) return rescue('ward', WARDS[ward.kind].name, ward, saved, true);
  }
  const people = b.units.filter(isCrew);
  const lostOnes = people.filter(({ id }) => !unitById(idle, id));
  const saved = lostOnes.find(({ id }) => unitById(night, id));
  if (saved === me) return said('falls', dear ? t('{who} will fall if nothing is done, but can still get out of it. Somebody else will fall then.', { who }) : t('{who} will fall if nothing is done, but can still get out of it.', { who }), ...strikers(b, now.events, me.id).slice(0, 1));
  if (saved) return rescue('falls', nameOf(saved), saved, true, false);
  const begun = lostOnes.find(({ id }) => id !== me.id && begins(id));
  if (begun) return rescue('falls', nameOf(begun), begun, false, false);

  const dared = forDare(b, does);
  if (dared) return said('dare', dared === t('Otherwise the dare is lost.') ? t('The dare is lost if nothing is done. {who} can prevent it.', { who }) : dared === t('And that is the dare.') ? t('{who} can win the dare now.', { who }) : t('{who} can get you further with the dare.', { who }), ...hit.slice(0, 1));

  // What the mission is about.
  const counted = goalLamps(b);
  const snuffed = b.props.find((prop) => prop.kind === 'lamp' && prop.lit && (b.goal.kind !== 'lamps' || counted.includes(prop)) && !idle.props.some(({ id, lit }) => id === prop.id && lit) && night.props.some(({ id, lit }) => id === prop.id && lit));
  const eater = snuffed && strikers(b, now.events, snuffed.id)[0];
  const dark = eater && said('goalLamp', t('{name} is about to put out a lamp. {who} can prevent it.', { name: foeName(eater), who }), eater);
  if (dark && b.goal.kind === 'lamps') return dark;
  const opened = last.crates > b.crates ? b.props.find(({ id, kind }) => kind === 'crate' && !last.props.some((prop) => prop.id === id)) : undefined;
  const fetched = opened && said('chest', t('That chest can be had this turn. {who} can get to it.', { who }), opened);
  if (fetched && b.goal.kind === 'gather') return fetched;
  const lamp = strike.do === 'kindle' ? b.props.find(({ id }) => id === strike.lamp) : undefined;
  if (lamp && b.goal.kind === 'lamps' && counted.includes(lamp)) return said('lamp', t('That lamp is still dark. {who} can light it this turn.', { who }), lamp);

  // Whom it keeps from harm.
  const harmed = [...(ward ? [ward] : []), ...people].map((other) => ({ other, n: lost(other, idle) - lost(other, night) })).filter(({ other, n }) => n > 0 && other !== me && lost(other, idle) > 0).sort((a, z) => z.n - a.n);
  if (harmed[0]) {
    const { other } = harmed[0];
    return said('hurt', t('{name} will get hurt if nothing is done. {who} can help.', { name: 'side' in other ? nameOf(other) : WARDS[ward!.kind].name, who }), other);
  }
  if (dark) return dark;
  if (fetched) return fetched;
  if (lamp) return said('lamp', t('That lamp would help. {who} can light it this turn.', { who }), lamp);
  if (strike.do === 'pump') return said('pump', t('The pump holds the sea back for a turn. {who} can get to it.', { who }), b.props.find(({ id }) => id === strike.pump)!);

  const near = nears(b, last);
  if (near) {
    const things = near === 'chest' ? b.props.filter(({ kind }) => kind === 'crate') : counted.filter(({ lit }) => !lit);
    const end = unitById(last, me.id)!;
    const steps = things.map((thing) => ({ thing, far: distances(b, me, [thing]) })).sort((a, z) => a.far[end.y * b.w + end.x]! - z.far[end.y * b.w + end.x]!)[0]!;
    const from = (unit: Unit): number => steps.far[unit.y * b.w + unit.x]!;
    const nearest = people.every((other) => other === me || from(other) > from(me));
    const alone = things.length === 1;
    const what = near === 'chest' ? (alone ? t('One chest is left.') : t('It is time to set out for the next chest.')) : alone ? t('One lamp is still dark.') : t('It is time to set out for the next dark lamp.');
    return said(near === 'chest' ? 'toChest' : 'toLamp', `${what} ${nearest ? t('{who} is the nearest.', { who }) : t('Let {who} go there.', { who })}`, steps.thing);
  }

  if (strike.do === 'attack') {
    const walked = does.length > 1 ? run(b, first).battle : b;
    const found = way(walked, strike, last);
    if (found) return said(found.kind, found.text, ...found.about.map((thing) => ('id' in thing && (unitById(b, thing.id) ?? b.props.find(({ id }) => id === thing.id))) || thing));
  }

  // What is left is a walk, for its own sake.
  const end = unitById(last, me.id);
  const aid = end && end.hp > me.hp ? b.props.find(({ id, kind }) => kind !== 'barrel' && !last.props.some((prop) => prop.id === id)) : undefined;
  if (aid) return said('health', t('{who} can get some health back now.', { who }), aid);
  const emerges = (events: readonly Event[]): number => events.filter(({ t: what }) => what === 'emerge').length;
  const ring = b.marks.find((mark) => [...last.units.filter(isCrew), ...last.props].some((thing) => thing.x === mark.x && thing.y === mark.y) && ![...b.units, ...b.props].some((thing) => thing.x === mark.x && thing.y === mark.y));
  if (ring && emerges(then.events) < emerges(now.events)) return said('ring', t('Something is about to come up at the ring. {who} can prevent it.', { who }), ring);
  if (end && floodIn(b) <= 1 && floodRow(b) === me.y && end.y !== me.y) return said('sea', t('The sea takes this row next. Let {who} get away from it.', { who }));
  const relief = lost(me, idle) - lost(me, night);
  if (relief > 0) return said('self', lost(me, night) <= 0 ? t('{who} will get hurt here, but can still get out of it.', { who }) : t('{who} will get hurt here, but it need not be so bad.', { who }), ...strikers(b, now.events, me.id).slice(0, 1));
  const gate = b.goal.kind === 'exit' ? b.terrain.flatMap((kind, i): Cell[] => (kind === 'exit' ? [{ x: i % b.w, y: Math.floor(i / b.w) }] : [])) : [];
  if (end && gate.length > 0) {
    const far = distances(b, me, gate);
    if (terrain(b, me) !== 'exit' && far[end.y * b.w + end.x]! < far[me.y * b.w + me.x]!) return said('exit', t('The way out is what counts now. Let {who} go on.', { who }), ...gate);
  }
  const least = (from: Cell): number => Math.min(...foes.map((foe) => walk(foe, from)));
  if (end && least(me) > 2 && least(end) < least(me)) return said('closer', t('The creatures are still some way off. Let {who} go closer.', { who }), [...foes].sort((a, z) => walk(a, end) - walk(z, end))[0]!);
  return said('place', t('{who} can find a better place.', { who }));
};
