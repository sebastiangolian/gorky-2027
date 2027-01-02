import { html } from './core/html';
import { same, walk, type Cell } from './core/grid';
import { listed, t } from './core/lang';
import { foretell } from './foretell';
import { dusk, floodIn, floodRow, heelIn, nightfall, run } from './game/battle';
import { attackOf, distances, goalLamps, terrain, unitById, wardOf } from './game/board';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind, type WardKind } from './game/kinds';
import type { Battle, Command, Event, Prop, Unit } from './game/state';
import { counts, isMet } from './game/dares';
import { isOpen } from './game/bold';
import { home, rolls } from './game/sense';
import { fells } from './game/thinker';

/**
 * What somebody says who shows a good move. All of it is worked out from the board as it will be after the order, so nobody promises
 * what does not happen. What an attack does is said by its own preview.
 */

type Move = Extract<Command, { do: 'move' }>;

const nameOf = (unit: Unit): string => CREW[unit.kind as CrewKind].name;
const lost = (one: { id: number; hp?: number }, after: Battle): number => (one.hp ?? 0) - ((unitById(after, one.id) ?? after.props.find(({ id }) => id === one.id))?.hp ?? 0);

/** What it costs to do all of this and then end the turn, if that is more than ending it now. */
const costs = (b: Battle, does: readonly Command[]): number => {
  const { id } = does[0] as Move;
  const last = does.reduce((now, command) => run(now, command).battle, b);
  const there = unitById(last, id);
  if (!there || last.result === 'won') return 0;
  const after = lost(there, dusk(last));
  return after > lost(unitById(b, id)!, dusk(b)) ? after : 0;
};
const cost = (b: Battle, does: readonly Command[]): string => {
  const n = costs(b, does);
  return n > 0 ? ` ${t('I get hurt for {n} there.', { n })}` : '';
};

/** Who of the crew is not there after all of this and the end of the turn: whoever does it, and whoever would not fall without it. */
const falling = (b: Battle, does: readonly Command[]): { me: boolean; others: Unit[]; end: Battle } => {
  const { id } = does[0] as Move;
  const last = does.reduce((now, command) => run(now, command).battle, b);
  const end = last.result === 'playing' ? dusk(last) : last;
  const left = dusk(b);
  const gone = b.units.filter((one) => one.side === 'crew' && !unitById(end, one.id));
  return { me: gone.some((one) => one.id === id), others: gone.filter((one) => one.id !== id && unitById(left, one.id)), end };
};

/** What is guarded stands only thanks to these orders. */
const holds = (b: Battle, end: Battle): string => {
  const ward = wardOf(b);
  if (!ward || wardOf(dusk(b))?.hp !== 0 || !wardOf(end)?.hp) return '';
  return { bell: t('Then I fall, but the bell holds.'), engine: t('Then I fall, but the engine holds.'), stove: t('Then I fall, but the stove holds.') }[ward.kind as WardKind];
};

/** Said before anything else of a move that is the end of somebody. */
export const fate = (b: Battle, does: readonly Command[]): string => {
  if (!does[0] || does[0].do === 'end') return '';
  const { me, others, end } = falling(b, does);
  return [me ? holds(b, end) || t('Then I fall.') : '', others.length > 0 ? t('{names} will fall.', { names: listed(others.map(nameOf)) }) : ''].filter(Boolean).join(' ');
};

/** Who strikes whom when the turn ends, and for how much. What burns, drowns or stands on a ring is struck by nobody. */
const blows = (events: readonly Event[]): { by: number; whom: number; n: number }[] => {
  const found: { by: number; whom: number; n: number }[] = [];
  let by: number | null = null;
  for (const event of events) {
    if (event.t === 'attack') by = event.id;
    else if (event.t === 'heel' || event.t === 'marks' || event.t === 'intents' || event.t === 'phase') by = null;
    else if (event.t === 'hurt' && by !== null && !['fire', 'ring', 'sea', 'roll'].includes(event.cause ?? '')) found.push({ by, whom: event.id, n: event.amount });
  }
  return found;
};

/** What a creature has to thank this walk for: who would strike it, what becomes of it, or that it does not get well again. */
const harmed = (b: Battle, there: Battle): string => {
  const [now, then] = [nightfall(b), nightfall(there)];
  const gone = (events: readonly Event[], id: number): boolean => events.some((event) => event.t === 'die' && event.id === id && event.drowned);
  const back = (events: readonly Event[], id: number): number => events.reduce((sum, event) => sum + (event.t === 'heal' && event.id === id ? event.amount : 0), 0);
  const [worst] = there.units.filter(({ side }) => side === 'foe').map((foe) => ({ foe, n: lost(foe, then.battle) - lost(foe, now.battle) })).sort((one, two) => two.n - one.n);
  if (!worst || worst.n <= 0) return '';
  const { id, kind } = worst.foe;
  const { name } = FOES[kind as FoeKind];
  if (gone(then.events, id) && !gone(now.events, id)) return t('If I stand here, {name} will drown.', { name });
  const by = (events: readonly Event[]): number => blows(events).reduce((sum, { whom, n }) => sum + (whom === id ? n : 0), 0);
  const striker = unitById(there, blows(then.events).find(({ whom }) => whom === id)?.by ?? -1);
  if (striker?.side === 'foe' && by(then.events) > by(now.events)) return striker.id === id ? t('If I stand here, {name} hurts itself.', { name }) : t('If I stand here, {name} hits one of its own.', { name: FOES[striker.kind as FoeKind].name });
  if (FOES[kind as FoeKind].heals && back(now.events, id) > back(then.events, id)) return t('In my light {name} does not get well again.', { name });
  const all = (events: readonly Event[]): number => events.reduce((sum, event) => sum + (event.t === 'hurt' && event.id === id ? event.amount : 0), 0);
  return all(then.events) > all(now.events) ? t('If I stand here, {name} gets hurt when the turn ends.', { name }) : '';
};

/** A lamp or a barrel that stands there only since. */
const putBy = (b: Battle, last: Battle): Prop | undefined => last.props.find(({ id }) => !b.props.some((prop) => prop.id === id));

/** A thing that takes a blow for somebody. */
const shields = (kind: CrewKind | WardKind): string => ({
  mara: t('It shields Mara.'), rook: t('It shields Rook.'), juno: t('It shields Juno.'), hessel: t('It shields Hessel.'), edda: t('It shields Edda.'), tam: t('It shields Tam.'),
  bell: t('It shields the bell.'), engine: t('It shields the engine.'), stove: t('It shields the stove.'),
})[kind];

/** What this does for what the crew has dared to do, or nothing: how far it is then, or that it is not over yet. */
const forDare = (b: Battle, does: readonly Command[]): string => {
  const { dare } = b;
  if (!isOpen(dare)) return '';
  const last = does.reduce((now, command) => run(now, command).battle, b);
  if (last.result !== 'playing') return '';
  const [now, then] = [dusk(b).dare!, dusk(last).dare!];
  if (now.state === 'failed') return then.state === 'failed' ? '' : t('Otherwise the dare is lost.');
  if (!counts(dare) || then.state === 'failed') return '';
  if (isMet(then) && !isMet(now)) return t('And that is the dare.');
  if (dare.kind !== 'many') return then.count > now.count ? t('That makes {n} of {all} for the dare.', { n: then.count, all: dare.n }) : '';
  const next = isMet(now) ? null : fells(last);
  return next ? t('Then {name}: {n} at once.', next) : '';
};

/**
 * What the board says only to whoever compares it with how it was: whom all of this keeps from harm, or whom of its own a creature
 * will hit now. The most important of it, in one short sentence, or nothing.
 */
const why = (b: Battle, does: readonly Command[]): string => {
  const { id } = does[0] as Move;
  const last = does.reduce((now, command) => run(now, command).battle, b);
  if (last.result !== 'playing') return '';
  const [now, then] = [nightfall(b), nightfall(last)];
  const people = b.units.filter(({ side }) => side === 'crew');
  const saved = people.find((one) => !unitById(now.battle, one.id) && unitById(then.battle, one.id));
  if (saved) return saved.id === id ? t('Otherwise I fall.') : t('Otherwise {name} falls.', { name: nameOf(saved) });
  const dared = forDare(b, does);
  if (dared) return dared;
  const ward = wardOf(b);
  const others = [...(ward ? [{ id: ward.id, kind: ward.kind as CrewKind | WardKind, name: WARDS[ward.kind].name }] : []), ...people.filter((one) => one.id !== id && unitById(last, one.id)).map((one) => ({ id: one.id, kind: one.kind as CrewKind | WardKind, name: nameOf(one) }))];
  // What gets well again in between does not count: this is about blows.
  const harm = (from: Battle, night: Battle, events: readonly Event[], one: number): number => events.reduce((sum, event) => sum + (event.t === 'hurt' && event.id === one ? event.amount : 0), one === ward?.id ? (wardOf(from)?.hp ?? 0) - (wardOf(night)?.hp ?? 0) : 0);
  // What the blow itself costs a friend counts as well.
  const [spared] = others.map((one) => {
    const left = Math.max(0, lost(b.props.find((prop) => prop.id === one.id) ?? unitById(b, one.id)!, last)) + harm(last, then.battle, then.events, one.id);
    return { ...one, left, n: harm(b, now.battle, now.events, one.id) - left };
  }).sort((one, two) => two.n - one.n);
  if (spared && spared.n > 0) {
    if (spared.left > 0) return t('{name} loses {n} less health then.', { name: spared.name, n: spared.n });
    // The thing is only given the credit if the walk before it does not do all of this by itself.
    const walked = does.slice(0, -1).reduce((then, command) => run(then, command).battle, b);
    const night = nightfall(walked);
    return putBy(b, last) && harm(walked, night.battle, night.events, spared.id) > 0 ? shields(spared.kind) : t('{name} loses nothing then.', { name: spared.name });
  }
  const me = unitById(b, id)!;
  const there = unitById(last, id)!;
  if (b.marks.some((mark) => same(mark, there)) && !b.marks.some((mark) => same(mark, me)) && then.events.some((event) => event.t === 'hurt' && event.id === id && event.cause === 'ring')) return t('Nothing comes up here then.');
  const own = (events: readonly Event[], foe: number): number => blows(events).reduce((sum, { by, whom, n }) => sum + (whom === foe && by !== foe && unitById(b, by)?.side === 'foe' ? n : 0), 0);
  const struck = b.units.find((one) => one.side === 'foe' && unitById(last, one.id) && own(then.events, one.id) > own(now.events, one.id));
  if (struck) return t('{name} gets hit by its own.', { name: FOES[struck.kind as FoeKind].name });
  const [before, after] = [harm(b, now.battle, now.events, id), harm(last, then.battle, then.events, id)];
  if (after < before) return after > 0 ? t('I lose {n} less health here.', { n: before - after }) : t('Then nothing can hurt me.');
  return '';
};

/** What a walk alone is good for. The first of these that is true is said. */
const reason = (b: Battle, move: Move): string => {
  const { id, to } = move;
  const costs = cost(b, [move]);
  const { battle: there, events } = run(b, { do: 'move', id, to });
  const one = unitById(b, id)!;
  const [here, then] = [dusk(b), dusk(there)];
  if (events.some((event) => event.t === 'pickup')) return `${t("I'll open that chest.")}${costs}`;
  const healed = events.reduce((sum, event) => sum + (event.t === 'heal' && event.id === id ? event.amount : 0), 0);
  if (healed > 0) return `${t('Over there I get {n} health back.', { n: healed })}${costs}`;
  if (there.result === 'won') return t("I'll stand here.");
  const first = home(b)?.does[0];
  if (first?.do === 'move' && first.id === id && same(first.to, to)) return t('I go first. All of us can be there this turn.');
  if (b.goal.kind === 'exit' && terrain(b, to) === 'exit' && terrain(b, one) !== 'exit') return `${t('Off to where we all have to be.')}${costs}`;
  const [before, after] = [lost(one, here), lost(unitById(there, id)!, then)];
  const stays = unitById(then, id);
  if (b.marks.some((mark) => same(mark, to)) && stays && same(stays, to)) return `${t('I stand on the ring, so nothing comes up here.')}${costs}`;
  if (after < before) return after === 0 ? t("I'll stand here. Nothing can hurt me this turn.") : t('I lose {n} less health here.', { n: before - after });
  if (floodIn(b) <= 1 && floodRow(b) === one.y && to.y !== one.y) return `${t('Off this row, the sea takes it next.')}${costs}`;
  // Whoever stands in the way of a blow, or draws it away.
  const ward = wardOf(b);
  const others = [...b.units.filter((other) => other.side === 'crew' && other.id !== id).map((other) => ({ id: other.id, hp: other.hp, name: nameOf(other) })), ...(ward ? [{ id: ward.id, hp: ward.hp, name: WARDS[ward.kind].name }] : [])];
  const [spared] = others.map((other) => ({ ...other, n: lost(other, here) - lost(other, then) })).sort((first, second) => second.n - first.n);
  if (spared && spared.n > 0) return `${t('{name} loses {n} less health if I stand here.', { name: spared.name, n: spared.n })}${costs}`;
  const foes = b.units.filter(({ side }) => side === 'foe');
  const harms = harmed(b, there);
  if (harms) return `${harms}${costs}`;
  const nearer = (cells: readonly Cell[]): boolean => cells.length > 0 && Math.min(...cells.map((cell) => walk(cell, to))) < Math.min(...cells.map((cell) => walk(cell, one)));
  const { goal, props } = b;
  if (goal.kind === 'exit') {
    const far = distances(b, one, b.terrain.flatMap((kind, i): Cell[] => (kind === 'exit' ? [{ x: i % b.w, y: Math.floor(i / b.w) }] : [])));
    if (far[to.y * b.w + to.x]! < far[one.y * b.w + one.x]!) return `${t('A little closer to the way out.')}${costs}`;
  }
  if (goal.kind === 'lamps' && nearer(goalLamps(b).filter(({ lit }) => !lit))) return `${t('A little closer to a dark lamp.')}${costs}`;
  if (goal.kind !== 'lamps' && goal.kind !== 'hunt' && goal.kind !== 'clear' && nearer(props.filter(({ kind }) => kind === 'crate'))) return `${t('A little closer to a chest.')}${costs}`;
  if (nearer(foes)) return `${t('A little closer to the creatures.')}${costs}`;
  // Not nearer for whoever walks, but nearer than any of us is now to one of them. That is most of what else counts to the thinker.
  const people = b.units.filter(({ side }) => side === 'crew');
  const reached = (cells: readonly Cell[]): boolean => cells.some((cell) => walk(cell, to) < Math.min(...people.map((other) => walk(cell, other))));
  if (goal.kind === 'lamps' && reached(goalLamps(b).filter(({ lit }) => !lit))) return `${t('That brings us closer to one of the dark lamps.')}${costs}`;
  if (goal.kind === 'gather' && reached(props.filter(({ kind }) => kind === 'crate'))) return `${t('That brings us closer to one of the chests.')}${costs}`;
  if (reached(foes)) return `${t('That brings us closer to one of the creatures.')}${costs}`;
  return `${t('This is a better place.')}${costs}`;
};

/** Why there is nothing better than to end the turn. */
const enough = (b: Battle): string => {
  const after = dusk(b);
  if (after.result === 'won') return t('End the turn, and the mission is won.');
  const people = b.units.filter(({ side }) => side === 'crew');
  const falling = people.filter(({ id }) => !unitById(after, id));
  const ward = wardOf(b);
  const name = ward && wardOf(after)?.hp === 0 ? WARDS[ward.kind].name : null;
  if (falling.length > 0) return `${t('I see no way out. This turn will be the end of: {names}.', { names: listed(falling.map(nameOf)) })}${name ? ` ${t('{name} will break, and the mission is lost.', { name })}` : ''}`;
  if (name) return t('I see no way to stop it: {name} will break, and the mission is lost.', { name });
  return people.every((one) => lost(one, after) <= 0) && !(lost(wardOf(b) ?? { id: -1 }, after) > 0) ? t('Nobody gets hurt where we stand now. End the turn.') : t('I see nothing better to do now. End the turn.');
};

/** The next step of what is shown, in the words of whoever does it. An attack that is next has a preview, so of it only what follows is said. */
export const saying = (b: Battle, does: readonly Command[]): string => {
  const [first, second] = does;
  if (!first || first.do === 'end') return enough(b);
  const end = fate(b, does);
  // "The bell loses less" after "the bell holds" would be the same thing twice.
  if (end && !second && first.do === 'move' && holds(b, falling(b, does).end) === end) return end;
  return [end, followed(b, first, second)].filter(Boolean).join(' ');
};

/** Three lines on a phone, with the name of whoever says it. */
const ROOM = 66;
const plain = (text: string): number => text.replace(/<[^>]*>/g, '').length;

/** The walk after a blow, and what it is for. */
const onward = (b: Battle, { id, to }: Move): string => {
  const one = unitById(b, id)!;
  const there = run(b, { do: 'move', id, to }).battle;
  if (there.crates > b.crates) return t('Then I open that chest.');
  if (b.goal.kind === 'exit' && terrain(b, to) === 'exit' && terrain(b, one) !== 'exit') return t('Then I go to where we all have to be.');
  if (there.result === 'playing' && lost(unitById(there, id)!, dusk(there)) < lost(one, dusk(b))) return t('Then I get out of the way.');
  return t('Then I walk on.');
};

const followed = (b: Battle, first: Command, second: Command | undefined): string => {
  const does = second ? [first, second] : [first];
  const { battle: there } = run(b, first);
  const last = second ? run(there, second).battle : there;
  // After what is done comes one sentence more: that it wins, or what it is for and what it costs.
  const wins = last.result !== 'won' ? '' : last.dare?.state === 'won' ? t('Mission and dare won.') : isOpen(b.dare) ? t('That wins the mission, but not the dare.') : t('That wins the mission.');
  const n = costs(b, does);
  const bill = n > 0 ? t('I get hurt for {n} there.', { n }) : '';
  const joined = (...parts: readonly string[]): string => parts.filter(Boolean).join(' ');
  if (first.do !== 'move') {
    if (first.do !== 'attack') return second?.do === 'move' ? joined(onward(there, second), wins || bill) : wins;
    const { name, text, dark } = foretell(b, first, true);
    if (second?.do === 'move') {
      const more = joined(onward(there, second), wins || bill);
      return plain(`1/2 · ${name}: ${text}. ${dark} ${more}`) <= ROOM ? more : wins || bill;
    }
    if (wins) return wins;
    const reasons = why(b, does);
    return plain(`2/2 · ${name}: ${text}. ${dark} ${reasons}`) <= ROOM ? reasons : '';
  }
  if (second?.do === 'kindle') {
    const lamps = goalLamps(last);
    const counts = b.goal.kind === 'lamps' && lamps.some(({ id }) => id === second.lamp) ? t('Lamps burning: {n} of {all}.', { n: lamps.filter(({ lit }) => lit).length, all: lamps.length }) : '';
    return joined(t('I walk over and light the lamp.'), wins || bill || counts);
  }
  if (second?.do === 'pump') return joined(t('I walk over and work the pump.'), wins || bill);
  if (second?.do !== 'attack') {
    const [dared, text] = [forDare(b, does), joined(reason(b, first), wins)];
    // Two sentences are enough, and what it is for stays.
    if (dared && bill) return joined(dared, bill);
    return dared && plain(`1/2 · ${nameOf(unitById(b, first.id)!)}: ${text} ${dared}`) > ROOM ? joined(t("I'll stand here."), dared) : joined(text, dared);
  }
  const put = putBy(there, last);
  if (put) {
    const rolled = rolls(last) - rolls(b);
    // With a turn still to go, anything may set it off on the way.
    const maybe = put.kind === 'barrel' && rolled > 0 && heelIn(last).turns > 0;
    const reasons = (put.kind === 'barrel' && rolled > 0 ? (maybe ? t('If nothing sets it off, it rolls into The Wake: −{n}.', { n: rolled }) : t('It will roll into The Wake: −{n}.', { n: rolled })) : why(b, does)) || (b.marks.some((mark) => same(mark, put)) ? t('It keeps the ring shut.') : '');
    const usual = put.kind === 'lamp' ? t('Blows count in full in its light.') : t('It blows up when it is hit.');
    // The long reason leaves room for only a few words before it.
    return joined(put.kind === 'lamp' ? t('I walk over and put up a lamp.') : maybe ? t('A barrel here.') : t('I walk over and put down a barrel.'), !reasons ? bill || usual : bill ? t('{why}, but that costs me {n} health.', { why: reasons.replace(/\.$/, ''), n }) : reasons);
  }
  const { name } = attackOf(unitById(there, second.id)!, second.attack);
  const { parts } = foretell(there, second, true);
  const reasons = why(b, does);
  // "Juno is pushed" in red looks like a blow on a friend. It is a way out for her.
  const freed = b.units.find((one) => one.side === 'crew' && one.id !== second.id && reasons === t('{name} loses nothing then.', { name: nameOf(one) }) && !same(unitById(last, one.id)!, one) && unitById(last, one.id)!.hp >= one.hp);
  if (freed) return joined(t('I stand here, then {attack}: {what}.', { attack: name, what: t('{name} ends up in a safe place', { name: nameOf(freed) }) }), wins || bill);
  const main = (most: number): string => t('I stand here, then {attack}: {what}.', { attack: name, what: html(parts.slice(0, most).join(', ')) });
  const more = wins || (!bill ? reasons : reasons ? t('{why}, but that costs me {n} health.', { why: reasons.replace(/\.$/, ''), n }) : '') || bill;
  const room = ROOM - `1/2 · ${nameOf(unitById(b, second.id)!)}: `.length;
  // The board shows the blow, so of that only the first thing stays, and what it is for stays before the second.
  const must = wins || bill;
  return [joined(main(2), more), joined(main(1), more), joined(main(2), must)].find((text) => plain(text) <= room) ?? joined(main(1), must);
};
