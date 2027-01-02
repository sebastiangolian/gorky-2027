import { html } from './core/html';
import { same, walk, type Cell } from './core/grid';
import { listed, t } from './core/lang';
import { costsOf, foretell, type Costs } from './foretell';
import { dusk, floodIn, floodRow, heelIn, nightfall, run } from './game/battle';
import { attackOf, distances, goalLamps, terrain, unitById, wardOf } from './game/board';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind, type WardKind } from './game/kinds';
import type { Battle, Command, Event, Prop, Unit } from './game/state';
import { counts, isMet } from './game/dares';
import { isOpen } from './game/bold';
import { beyond, home, rolls } from './game/sense';
import { fells } from './game/thinker';

/**
 * What somebody says who shows a good move. All of it is worked out from the board as it will be after the order, so nobody promises
 * what does not happen. What an attack does is said by its own preview.
 */

type Move = Extract<Command, { do: 'move' }>;

export const nameOf = (unit: Unit): string => CREW[unit.kind as CrewKind].name;
export const lost = (one: { id: number; hp?: number }, after: Battle): number => (one.hp ?? 0) - ((unitById(after, one.id) ?? after.props.find(({ id }) => id === one.id))?.hp ?? 0);

export const after = (b: Battle, does: readonly Command[]): Battle => does.reduce((now, command) => run(now, command).battle, b);

/**
 * What all of this costs ours by the end of the turn. `mine` is what whoever does it loses in the place where they end up: said of every
 * walk, and otherwise if that is more than without these orders. `others` is a sentence about the rest and what is guarded, `due` about all of them. Who falls is said elsewhere.
 * `told`: whose loss stands in the words of an attack already.
 */
const bill = (b: Battle, does: readonly Command[], told: Costs['each'] = new Map()): { mine: number; others: string; due: string } => {
  const { id } = does[0] as Move;
  const last = after(b, does);
  if (last.result !== 'playing') return { mine: 0, others: '', due: '' };
  const { each } = costsOf(b, ...does);
  const isNew = (one: number): boolean => (each.get(one)?.loss ?? 0) > (told.get(one)?.loss ?? 0);
  const [there, end] = [unitById(last, id), dusk(last)];
  const walked = does.some((command) => command.do === 'move');
  const onWay = does[0]!.do === 'move' ? Math.max(0, lost(unitById(b, id)!, run(b, does[0]!).battle)) : 0;
  const mine = there && unitById(end, id) && (walked || isNew(id)) ? lost(there, end) + onWay : 0;
  const sore = [...each].filter(([one, { loss, now, dies }]) => one !== id && loss > now && !dies && isNew(one)).map(([one, { loss, now, more }]) => {
    const unit = unitById(b, one);
    return { name: unit ? nameOf(unit) : WARDS[wardOf(b)!.kind].name, n: loss - now, more };
  });
  const [first] = sore;
  const all = (...some: readonly string[]): string => t('It costs us: {what}.', { what: [...some, ...sore.map(({ name, n }) => `${name} −${n}`)].join(', ') });
  const others = !first ? '' : sore.length > 1 ? all() : first.more ? t('{name} gets hurt for {n} more then.', { name: first.name, n: first.n }) : t('{name} gets hurt for {n} then.', { name: first.name, n: first.n });
  return { mine, others, due: !mine ? others : first ? all(t('me −{n}', { n: mine })) : t('I get hurt for {n} there.', { n: mine }) };
};

/** So much more has to happen to a great creature, unless barrels roll into it, or what it is struck with is the better news. */
const MUCH = 2;
/** What happens to the great creature when the turn ends, or when the deck tilts next, if that is more than without these orders. All of it is said, not only what is new. */
const gain = (b: Battle, last: Battle): { what: string; name: string; rolls: boolean } | null => {
  if (last.result !== 'playing') return null;
  const n = rolls(last);
  if (n > rolls(b)) return { what: heelIn(last).turns > 0 ? t('more may roll into The Wake, −{n}', { n }) : t('more rolls into The Wake, −{n}', { n }), name: '', rolls: true };
  const [night, idle] = [dusk(last), dusk(b)];
  const [great] = last.units.flatMap((one) => {
    const before = FOES[one.kind as FoeKind]?.boss ? unitById(b, one.id) : undefined;
    const loss = lost(one, night);
    return before && loss - Math.max(0, lost(before, idle)) >= MUCH ? [{ name: FOES[one.kind as FoeKind].name, n: loss, more: loss - lost(before, idle) }] : [];
  }).sort((one, two) => two.more - one.more);
  return great ? { what: t('{name} loses {n} when the turn ends', { name: great.name, n: great.n }), name: great.name, rolls: false } : null;
};
const soon = ({ what }: { what: string }): string => t('Then {what}.', { what });

/** They bring one of us nearer to what the mission is about, and nobody gets there in this turn. */
export const nears = (b: Battle, last: Battle): 'chest' | 'lamp' | null => {
  // What is put down may stand in the way.
  const ahead = last.result === 'playing' && !putBy(b, last) ? beyond(b) : null;
  return ahead && ahead.least(last) < ahead.least(b) ? ahead.kind : null;
};

/** Who of the crew is not there after all of this and the end of the turn: whoever does it, and whoever would not fall without it. */
export const falling = (b: Battle, does: readonly Command[]): { me: boolean; others: Unit[]; end: Battle } => {
  const { id } = does[0] as Move;
  const last = after(b, does);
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
export const blows = (events: readonly Event[]): { by: number; whom: number; n: number }[] => {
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
export const forDare = (b: Battle, does: readonly Command[]): string => {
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

/** So much less than before whoever does this loses when the turn ends, if anything is left of it. */
const relief = (n: number): string => t('I lose {n} less health here.', { n });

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
  const great = gain(b, last);
  if (great) return soon(great);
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
  const [before, later] = [harm(b, now.battle, now.events, id), harm(last, then.battle, then.events, id)];
  if (later < before) return later > 0 ? relief(before - later) : t('Then nothing can hurt me.');
  return '';
};

/** What a walk alone is good for. The first of these that is true is said. */
const reason = (b: Battle, move: Move): string => {
  const { id, to } = move;
  const { others: theirs, due } = bill(b, [move]);
  const costs = due && ` ${due}`;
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
  const great = gain(b, there);
  if (great?.rolls) return `${soon(great)}${costs}`;
  const near = nears(b, there);
  if (near) return `${near === 'lamp' ? t('A little closer to a dark lamp.') : t('A little closer to a chest.')}${costs}`;
  const [before, later] = [lost(one, here), lost(unitById(there, id)!, then)];
  const stays = unitById(then, id);
  if (b.marks.some((mark) => same(mark, to)) && stays && same(stays, to)) return `${t('I stand on the ring, so nothing comes up here.')}${costs}`;
  if (later < before) return later === 0 && !theirs ? t("I'll stand here. Nothing can hurt me this turn.") : `${relief(before - later)}${theirs && ` ${theirs}`}`;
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
export const enough = (b: Battle): string => {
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
/** So much more is still better than not to say what a blow is good for. */
const SPARE = 16;
const plain = (text: string): number => text.replace(/<[^>]*>/g, '').length;

/** The walk after a blow, and what it is for. */
const onward = (b: Battle, { id, to }: Move): string => {
  const one = unitById(b, id)!;
  const there = run(b, { do: 'move', id, to }).battle;
  if (there.crates > b.crates) return t('Then I open that chest.');
  if (b.goal.kind === 'exit' && terrain(b, to) === 'exit' && terrain(b, one) !== 'exit') return t('Then I go to where we all have to be.');
  if (there.result === 'playing' && lost(unitById(there, id)!, dusk(there)) < lost(one, dusk(b))) return t('Then I get out of the way.');
  const near = nears(b, there);
  if (near) return near === 'lamp' ? t('Then I walk closer to a dark lamp.') : t('Then I walk closer to a chest.');
  return t('Then I walk on.');
};

type Blow = Extract<Command, { do: 'attack' }>;
const isOurs = (part: string): boolean => part.startsWith('<i class="harm">');

/**
 * What an attack does that is next, in whole sentences. Of a long one only what it costs ours stays, and the first of the rest if there is
 * room, because the board shows it all. Where it is done for the great creature, that stands there instead.
 */
export const striking = (b: Battle, does: readonly Command[]): string => {
  const { name, text, dark, parts } = foretell(b, does[0] as Blow);
  const great = gain(b, after(b, does));
  const whole = [`${text}.`, dark].filter(Boolean).join(' ');
  if (plain(`1/2 · ${name}: ${whole}${great ? ` ${soon(great)}` : ''}`) <= ROOM) return whole;
  const ours = parts.filter(isOurs);
  if (great && (great.rolls || !text.includes(great.name))) return `${[...ours, great.what].join(', ')}.`;
  if (ours.length === 0 || plain(`1/2 · ${name}: ${whole}`) <= ROOM) return whole;
  const some = `${parts.slice(0, ours.length + 1).join(', ')}.`;
  return plain(`1/2 · ${name}: ${some}`) <= ROOM + SPARE ? some : `${ours.join(', ')}.`;
};

const followed = (b: Battle, first: Command, second: Command | undefined): string => {
  const does = second ? [first, second] : [first];
  const { battle: there } = run(b, first);
  const last = second ? run(there, second).battle : there;
  // After what is done comes one sentence more: that it wins, or what it is for and what it costs.
  const wins = last.result !== 'won' ? '' : last.dare?.state === 'won' ? t('Mission and dare won.') : isOpen(b.dare) ? t('That wins the mission, but not the dare.') : t('That wins the mission.');
  const { mine, others, due } = bill(b, does, first.do === 'attack' ? costsOf(b, first).each : undefined);
  const joined = (...parts: readonly string[]): string => parts.filter(Boolean).join(' ');
  if (first.do !== 'move') {
    if (first.do !== 'attack') return second?.do === 'move' ? joined(onward(there, second), wins || due) : wins || due;
    const { name } = foretell(b, first);
    const text = striking(b, does);
    const great = gain(b, last);
    const fits = (more: string): boolean => plain(`1/2 · ${name}: ${text} ${more}`) <= ROOM;
    const told = great !== null && text.includes(great.what);
    if (second?.do === 'move') {
      const more = joined(great && !told ? soon(great) : onward(there, second), wins || due);
      return fits(more) ? more : wins || due;
    }
    if (wins) return wins;
    const reasons = why(b, does);
    return fits(reasons) && !(told && reasons === soon(great)) ? reasons : '';
  }
  /** What it is for, and what that costs. */
  const paid = (reasons: string): string => {
    const less = mine > 0 && reasons.startsWith(relief(lost(unitById(b, first.id)!, dusk(b)) - mine));
    return !reasons || (mine > 0 && others && !less) ? due : mine > 0 && !less ? t('{why}, but I lose {n} health.', { why: reasons.replace(/\.$/, ''), n: mine }) : joined(reasons, others);
  };
  if (second?.do === 'kindle') {
    const lamps = goalLamps(last);
    const counts = b.goal.kind === 'lamps' && lamps.some(({ id }) => id === second.lamp) ? t('Lamps burning: {n} of {all}.', { n: lamps.filter(({ lit }) => lit).length, all: lamps.length }) : '';
    return joined(t('I walk over and light the lamp.'), wins || due || counts);
  }
  if (second?.do === 'pump') return joined(t('I walk over and work the pump.'), wins || due);
  if (second?.do !== 'attack') {
    const [dared, text] = [forDare(b, does), joined(reason(b, first), wins)];
    // Two sentences are enough, and what it is for stays.
    if (dared && due) return joined(dared, due);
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
    return joined(put.kind === 'lamp' ? t('I walk over and put up a lamp.') : maybe ? t('A barrel here.') : t('I walk over and put down a barrel.'), paid(reasons) || usual);
  }
  const { name } = attackOf(unitById(there, second.id)!, second.attack);
  const { parts } = foretell(there, second, true);
  const reasons = why(b, does);
  // "Juno is pushed" in red looks like a blow on a friend. It is a way out for her.
  const freed = b.units.find((one) => one.side === 'crew' && one.id !== second.id && reasons === t('{name} loses nothing then.', { name: nameOf(one) }) && !same(unitById(last, one.id)!, one) && unitById(last, one.id)!.hp >= one.hp);
  if (freed) return joined(t('I stand here, then {attack}: {what}.', { attack: name, what: t('{name} ends up in a safe place', { name: nameOf(freed) }) }), wins || due);
  const near = nears(b, last);
  const main = (most: number): string => {
    const blow = { attack: name, what: html(parts.slice(0, most).join(', ')) };
    return near === 'chest' ? t('Closer to a chest, then {attack}: {what}.', blow) : near ? t('Closer to a dark lamp, then {attack}: {what}.', blow) : t('I stand here, then {attack}: {what}.', blow);
  };
  const more = wins || paid(reasons);
  const room = ROOM - `1/2 · ${nameOf(unitById(b, second.id)!)}: `.length;
  // The board shows the blow, so of that only the first thing stays, and whoever of ours it strikes. What it is for stays before the second.
  const least = Math.max(1, parts.filter(isOurs).length);
  const must = wins || due;
  const great = gain(b, last);
  // What becomes of the great creature says more than what becomes of a small one.
  const instead = !wins && great && reasons === soon(great) && (great.rolls || !parts[0]!.includes(great.name)) ? joined(t('I stand here, then {attack}: {what}.', { attack: name, what: isOurs(parts[0]!) ? html([...parts.slice(0, least), great.what].join(', ')) : great.what }), due) : '';
  // Nobody of ours is struck, and there is no room for both: then where it leads says more.
  const brief = near && !isOurs(parts[0]!) ? joined(near === 'chest' ? t('Closer to a chest, then {attack}.', { attack: name }) : t('Closer to a dark lamp, then {attack}.', { attack: name }), must) : '';
  return [joined(main(least + 1), more), joined(main(least), more), instead, joined(main(least + 1), must), joined(main(least), must)].find((text) => text && plain(text) <= room) ?? (instead || brief || joined(main(least), must));
};
