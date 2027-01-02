import { same, spread, walk, type Cell } from './core/grid';
import { html, safe } from './core/html';
import { counted, listed, many, plural, t } from './core/lang';
import { lotAt } from './barrels';
import { nightfall, run } from './game/battle';
import type { AttackId } from './game/attacks';
import { at, attackOf, cellsOf, flies, isLit, lightOf, sharp, terrain, unitAt, unitById, wardOf } from './game/board';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind } from './game/kinds';
import type { Battle, Cause, Command, Event, Unit } from './game/state';
import { fresh, inVain, plugged, toll } from './lessons';

/** What an attack will do, in words. It is worked out from the attack itself on a copy, so what is said is what happens. */

/** Lamps that go out among these events. */
export const darkened = (events: readonly Event[]): Cell[] => events.flatMap((event) => (event.t === 'prop' && event.prop.kind === 'lamp' && !event.prop.lit ? [event.prop] : []));

/** What everybody loses or gets back, and the thing that is guarded, and which creatures come into the light. */
const tolls = (b: Battle, after: Battle, events: readonly Event[]): { hits: Map<number, { loss: number; heal: number; dies: boolean }>; lit: Set<number> } => {
  const hits = new Map<number, { loss: number; heal: number; dies: boolean }>();
  for (const unit of b.units) {
    const later = unitById(after, unit.id);
    const { loss, heal } = toll(unit, later, events);
    if (loss > 0 || heal > 0) hits.set(unit.id, { loss, heal, dies: !later });
  }
  const [ward, left] = [wardOf(b), wardOf(after)?.hp ?? 0];
  if (ward && left < ward.hp) hits.set(ward.id, { loss: ward.hp - left, heal: 0, dies: left === 0 });
  return { hits, lit: shownBy(b, after) };
};

/** Creatures that this brings into the light, where they take full damage. */
export const shownBy = (b: Battle, after: Battle): Set<number> => {
  const [now, then] = [lightOf(b), lightOf(after)];
  return new Set(b.units.flatMap((unit) => {
    const later = unit.side === 'foe' ? unitById(after, unit.id) : undefined;
    return later && !isLit(b, unit, now) && isLit(after, later, then) ? [unit.id] : [];
  }));
};

/** Creatures that this attack costs less because they stand in the dark. In the light of it, or with something heavy, it costs them all of it. */
export const halvedBy = (events: readonly Event[]): Set<number> => new Set(events.flatMap((event) => (event.t === 'hurt' && event.dark ? [event.id] : [])));
/**
 * The same while the attack is only in hand: which creatures at these cells would get half, however it is aimed at them. It is taken from
 * the blow itself, because one that sets fire to where it lands may light its own target.
 */
export const halvedInHand = (b: Battle, unit: Unit, id: AttackId, cells: readonly Cell[]): Set<number> => {
  const { damage, blunt, light } = attackOf(unit, id);
  const found = new Map<number, boolean>();
  // What can never be halved needs no trying.
  if (damage <= 1 || blunt || light) return new Set();
  const lit = lightOf(b);
  for (const { x, y } of cells) {
    const foe = unitAt(b, { x, y });
    if (foe?.side !== 'foe' || found.get(foe.id) === false || isLit(b, foe, lit)) continue;
    found.set(foe.id, halvedBy(run(b, { do: 'attack', id: unit.id, attack: id, at: { x, y } }).events).has(foe.id));
  }
  return new Set([...found].flatMap(([foe, half]) => (half ? [foe] : [])));
};

/**
 * What is the end of a creature when the turn ends as everybody stands then, without anybody doing anything more: fire, the sea, or a blow
 * of its own side. Or it goes away by itself.
 */
export type Doom = 'fire' | 'sea' | 'other' | 'gone';
export const dooms = (b: Battle): Map<number, Doom> => {
  const found = new Map<number, Doom>();
  if (b.result !== 'playing') return found;
  const last = new Map<number, Doom>();
  // One that blows itself up is no surprise, and the blow says it.
  const bursts = new Set(b.units.filter((unit) => unit.intents.some(({ attack }) => attackOf(unit, attack).last)).map(({ id }) => id));
  for (const event of nightfall(b).events) {
    if (event.t === 'hurt') last.set(event.id, event.cause === 'fire' ? 'fire' : 'other');
    if (event.t === 'leave') found.set(event.id, 'gone');
    if (event.t === 'die' && !bursts.has(event.id) && unitById(b, event.id)?.side === 'foe') found.set(event.id, event.drowned ? 'sea' : last.get(event.id) ?? 'other');
  }
  return found;
};

/** A lamp that goes out spoils something here: a dare about lamps counts every one, a mission about them not the work lamps of the crew. */
const counts = (b: Battle, { own }: { own?: boolean }): boolean => (b.dare?.state === 'open' && b.dare.kind === 'lamps') || (b.goal.kind === 'lamps' && !own);
const countedOut = (b: Battle, events: readonly Event[]): number => events.filter((event) => event.t === 'prop' && event.prop.kind === 'lamp' && !event.prop.lit && counts(b, event.prop)).length;
/** Lamps that count, burn now and still burn after the blow, and at the end of the turn only without it. */
const lostAtDusk = (b: Battle, after: Battle, without: Battle, then: Battle): number => {
  const burns = (end: Battle, id: number): boolean => end.props.some((prop) => prop.id === id && prop.lit === true);
  return b.props.filter((prop) => prop.kind === 'lamp' && prop.lit && counts(b, prop) && burns(after, prop.id) && burns(without, prop.id) && !burns(then, prop.id)).length;
};

/** What an order costs one of ours, and what is guarded, by the time the turn ends. */
export interface Cost {
  /** All that they lose by it: at once, and more at the end of the turn than they would lose there without it. */
  loss: number;
  /** As much of that is lost at once. */
  now: number;
  /** What the end of the turn takes from what the blow leaves them, beyond what it takes without it. */
  later: number;
  /** They do not get up from it, and would without it. */
  dies: boolean;
  /** They would lose something at the end of the turn without it as well. */
  more: boolean;
  /** What costs them more at the end of the turn, in words. Nothing for what is guarded. */
  why: string;
}
/**
 * `spares`: it costs somebody something, but all of them together lose less than without it, and nobody falls by it.
 * `undone`: they are no worse off for it, but what it gives them back is gone again when the turn ends. Only the words say that.
 * `dusk`: lamps that count and go out when the turn ends because of it. `snuffs`: it puts out a lamp that counts, at once or then.
 */
export interface Costs { each: ReadonlyMap<number, Cost>; spares: boolean; undone: ReadonlyMap<number, Cost>; dusk: number; snuffs: boolean }

/** Worked out once for every order, because the board is drawn more often than the finger aims at something else. */
const known = new WeakMap<Command, { b: Battle; costs: Costs }>();
/**
 * Whom of ours an attack costs health. The turn is played to its end with it and without it, as everybody stands then, so it does not
 * matter how it comes about: fire, a ring, the sea, the deck, a barrel, or a blow that now hits somebody else.
 */
export const costsOf = (b: Battle, command: Extract<Command, { do: 'attack' }>): Costs => {
  const before = known.get(command);
  if (before?.b === b) return before.costs;
  const { battle: after, events } = run(b, command);
  const hits = tolls(b, after, events).hits;
  const without = nightfall(b);
  const then = after.result === 'playing' ? nightfall(after) : { battle: after, events: [] };
  const ward = wardOf(b);
  const each = new Map<number, Cost>();
  const undone = new Map<number, Cost>();
  let [spent, saved, falls] = [0, 0, false];
  for (const { id, hp } of [...b.units.filter(({ side }) => side === 'crew'), ...(ward ? [{ id: ward.id, hp: ward.hp ?? 0 }] : [])]) {
    const left = (end: Battle): number => (id === ward?.id ? wardOf(end)?.hp : unitById(end, id)?.hp) ?? 0;
    const lost = (end: Battle): number => Math.max(0, hp - left(end));
    const [one, two, hit] = [lost(without.battle), lost(then.battle), hits.get(id)];
    spent += two;
    saved += one;
    const now = hit?.loss ?? 0;
    const loss = Math.max(now, two - one);
    const later = left(after) - left(then.battle) - one;
    const healed = (hit?.heal ?? 0) > 0;
    if (loss === 0 && !(healed && later > 0)) continue;
    // Whoever would fall when the turn ends can still walk away. From a blow that fells them now they cannot.
    const dies = hit?.dies === true || (two >= hp && one < hp);
    falls ||= dies;
    (loss === 0 ? undone : each).set(id, { loss, now, later, dies, more: one > 0, why: two > one || later > 0 ? fresh(b, without.events, after, then.events, id) : '' });
  }
  const dusk = lostAtDusk(b, after, without.battle, then.battle);
  const costs = { each, spares: each.size > 0 && !falls && spent < saved, undone, dusk, snuffs: dusk > 0 || countedOut(b, events) > 0 };
  known.set(command, { b, costs });
  return costs;
};

/**
 * Who of the crew this leaves in fire, or on a ring, where they were in neither, and what that costs them when the turn ends. Whoever shows
 * a good move says only this much: what else it costs is a sentence of their own.
 */
const scorched = (b: Battle, after: Battle): Map<number, { loss: number; dies: boolean }> => {
  const found = new Map<number, { loss: number; dies: boolean }>();
  if (after.result !== 'playing') return found;
  const bad = (board: Battle, unit: Unit): boolean => cellsOf(unit).some((cell) => board.fire[at(board, cell)]! > 0 || board.marks.some((mark) => same(mark, cell)));
  const newly = after.units.filter((unit) => {
    const before = unit.side === 'crew' ? unitById(b, unit.id) : undefined;
    return before !== undefined && bad(after, unit) && !bad(b, before);
  });
  if (newly.length === 0) return found;
  const { events } = nightfall(after);
  for (const { id, hp } of newly) {
    const loss = events.reduce((sum, event) => sum + (event.t === 'hurt' && event.id === id && (event.cause === 'fire' || event.cause === 'ring') ? event.amount : 0), 0);
    if (loss > 0) found.set(id, { loss, dies: loss >= hp });
  }
  return found;
};

/** What costs health after the blows: nobody has struck it. */
const LATER: ReadonlySet<Cause> = new Set(['fire', 'ring', 'sea', 'roll']);
/** The creatures whose own blow still costs the crew, or what they guard, when the turn ends. */
const strikers = (b: Battle): Set<number> => {
  const found = new Set<number>();
  if (b.result !== 'playing') return found;
  const ward = wardOf(b)?.id;
  let who: number | null = null;
  for (const event of nightfall(b).events) {
    if (event.t === 'attack') who = event.id;
    else if (event.t === 'heel' || event.t === 'marks' || event.t === 'intents' || event.t === 'phase') who = null;
    else if (who === null) continue;
    else if (event.t === 'hurt' && !(event.cause && LATER.has(event.cause)) && unitById(b, event.id)?.side === 'crew') found.add(who);
    else if ((event.t === 'prop' && event.prop.id === ward) || (event.t === 'gone' && event.id === ward)) found.add(who);
  }
  return found;
};

/** The two that run into each other, if there are only two: what both of them lose is said together with the reason. */
const crash = (events: readonly Event[]): readonly [number, number] | null => {
  const [first, ...more] = events.flatMap((event) => (event.t === 'bump' && event.into !== undefined ? [[event.id, event.into] as const] : []));
  return first && more.length === 0 ? first : null;
};

/** So many kinds of creatures that fall are said by name. Of more only how many: the board shows which. */
const NAMED = 2;

/** What becomes of a barrel that is put down here. */
const kegText = (after: Battle, cell: Cell): string => lotAt(after, cell, true) || t('a barrel here. When it is hit: 2 damage all around, and fire');
/** On a ring it does one thing more. */
const putText = (after: Battle, cell: Cell, keg: boolean): string =>
  !plugged(after, cell) ? (keg ? kegText(after, cell) : t('a new lamp here')) : keg ? `${t('this keeps the ring shut')}. ${kegText(after, cell).replace(/^./, (first) => first.toUpperCase())}` : t('a new lamp here, and it keeps the ring shut');

const nameOf = (unit: Unit): string => (unit.side === 'crew' ? CREW[unit.kind as CrewKind] : FOES[unit.kind as FoeKind]).name;
const DOOMS: Record<Doom, string> = { fire: t('and will burn'), sea: t('and will drown'), other: t('and will fall when the turn ends'), gone: t('and will leave') };
/** The same of one that hurts somebody before that: without this the end of it sounds like the end of its blow. */
const FIRST: Record<Doom, string> = { fire: t('strikes first, then burns'), sea: t('strikes first, then drowns'), other: t('strikes first, then falls'), gone: DOOMS.gone };
/** Of several at once. How many of them strike before that is said behind it. */
const ALL: Record<Doom, string> = { fire: t('and will burn|several'), sea: t('and will drown|several'), other: t('and will fall when the turn ends|several'), gone: t('and will leave|several') };

/** One thing that happens. */
interface Part {
  text: string;
  /** How it is said when it is true of several creatures at once. */
  several?: (n: number) => string;
  /** Whom it is about. */
  id?: number;
  mine?: boolean;
  /** The end of a creature. */
  ends?: boolean;
  /** The same for those that differ only in whether they still strike before their end. */
  alike?: string;
  /** It strikes before that. */
  first?: boolean;
  /** The same without that they ran into somebody, for when that is said of both. */
  bare?: string;
}
const red = (text: string): string => `<i class="harm">${text}</i>`;

/** Friends and what is guarded come first, then the creatures. `parts` is all of it, `text` as much as fits. `showing`: somebody shows it as a good move. */
export const foretell = (b: Battle, command: Extract<Command, { do: 'attack' }>, showing = false): { name: string; parts: string[]; text: string; dark: string } => {
  const unit = unitById(b, command.id)!;
  const attack = attackOf(unit, command.attack);
  const { battle: after, events } = run(b, command);
  const { hits, lit } = tolls(b, after, events);
  const doom = dooms(after);
  const still = strikers(after);
  const pair = crash(events);
  const parts: Part[] = [];
  /** The one creature this blow brings into the light, if it is only one: that goes with what else happens to it. */
  let shown = lit.size === 1 ? [...lit][0]! : null;
  const mine = (id: number): boolean => unitById(b, id)?.side !== 'foe';
  /** Next to whoever pulls, or stopped on the way there. */
  const beside = (id: number): boolean => {
    const later = unitById(after, id);
    return later !== undefined && cellsOf(later).some((cell) => walk(unit, cell) === 1);
  };
  for (const [id, { loss, dies, heal }] of [...hits].sort(([one], [two]) => Number(mine(two)) - Number(mine(one)))) {
    const other = unitById(b, id);
    if (!other) {
      const { name } = WARDS[wardOf(b)!.kind];
      parts.push({ text: red(dies ? t('{name} breaks', { name }) : `${name} −${loss}`), id, mine: true });
      continue;
    }
    const who = nameOf(other);
    const of = events.filter((event) => 'id' in event && event.id === id);
    const pushed = of.filter((event): event is Extract<Event, { t: 'push' }> => event.t === 'push');
    const hard = of.some((event) => event.t === 'bump' && event.into === undefined);
    const met = events.some((event) => event.t === 'bump' && event.into !== undefined && (event.id === id || event.into === id));
    const thorns = pushed.filter(({ to }) => sharp(terrain(b, to)) && !flies(other)).at(-1);
    const spikes = thorns && (terrain(b, thorns.to) === 'crystal' ? t('on the crystals') : t('on the spikes'));
    if (dies) {
      const drowned = of.some((event) => event.t === 'die' && event.drowned);
      const where = spikes ? ` ${spikes}` : hard || met ? ` ${t('in the crash')}` : '';
      const said = other.side === 'foe' && FOES[other.kind as FoeKind].pulls ? { text: t('{name} swims off', { name: who }), several: (n: number) => t('{name} swims off ×{n}', { name: plural(who), n }) }
        : drowned ? { text: t('{name} drowns', { name: who }), several: (n: number) => t('{name} drowns ×{n}', { name: plural(who), n }) }
        : { text: `${t('{name} falls', { name: who })}${where}`, several: (n: number) => t('{name} falls{how} ×{n}', { name: plural(who), how: where, n }) };
      const bare = drowned ? said.text : t('{name} falls', { name: who });
      parts.push(mine(id) ? { text: red(said.text), bare: red(bare), id, mine: true } : { ...said, bare, id, ends: true });
      continue;
    }
    const wet = of.some((event) => event.t === 'splash');
    const how = spikes ?? (met ? t('in the crash') : hard || wet || pushed.length === 0 ? '' : !pushed[0]!.drag ? t('and pushed') : beside(id) ? t('and dragged all the way') : t('and dragged'));
    const end = doom.get(id);
    // What it still does before that is a sentence of its own.
    const first = end !== undefined && end !== 'gone' && still.has(id);
    const next = end ? (first ? FIRST : DOOMS)[end] : id === shown && loss > 0 ? t('and in the light') : '';
    if (next && id === shown) shown = null;
    // Where it is pushed to is shown by an arrow. What comes of it is not.
    const reason = next && !spikes && !met ? '' : how;
    /** `together` is what becomes of several at once. */
    const change = (reason: string, together?: string): string => [`${loss > 0 ? `−${loss}` : `+${heal}`}`, loss > 0 ? reason : '', loss > 0 && heal > 0 ? `+${heal}` : '', together ?? (first ? '' : next)].filter(Boolean).join(' ') + (first && together === undefined ? `, ${next}` : '');
    const what = change(reason);
    // Against something that does not mind.
    const part: Part = wet && !spikes && !met && loss > 0
      ? { text: `${t('{name} falls into the water and climbs out', { name: who })}: ${what}` }
      : hard && !met && !spikes && loss > 0 ? { text: `${t('{name} hits something hard', { name: who })}: ${what}`, several: (n) => `${t('{name} hits something hard ×{n}', { name: plural(who), n })}: ${what}` }
      : { text: `${who} ${what}`, several: (n) => t('{name} {what} ×{n}', { name: plural(who), what: change(reason, end && ALL[end]), n }), bare: `${who} ${change('')}`, ...(end ? { alike: `${who} ${change(reason, ALL[end])}`, first } : {}) };
    parts.push(mine(id) ? { text: loss > 0 ? red(part.text) : part.text, bare: red(part.bare ?? part.text), id, mine: true } : { ...part, id });
  }
  // Nobody is hurt, but somebody ends up elsewhere. A push over two cells is still one push.
  const elsewhere = new Set<number>();
  let friends = parts.filter((part) => part.mine).length;
  for (const event of events) {
    if (event.t !== 'push' || hits.has(event.id) || elsewhere.has(event.id)) continue;
    elsewhere.add(event.id);
    const other = unitById(b, event.id);
    if (!other) continue;
    const who = nameOf(other);
    const end = doom.get(event.id);
    const first = end !== undefined && end !== 'gone' && still.has(event.id);
    const next = !end ? '' : first ? `, ${FIRST[end]}` : ` ${DOOMS[end]}`;
    if (end && shown === event.id) shown = null;
    const cells = many(events.filter((one) => one.t === 'push' && one.id === event.id).length, '1 cell', '{n} cells');
    const text = `${!event.drag ? t('{name} is pushed {cells}', { name: who, cells }) : beside(event.id) ? t('{name} is dragged all the way', { name: who }) : t('{name} is dragged', { name: who })}${next}`;
    // Friends before creatures here as well.
    if (other.side === 'crew') parts.splice(friends++, 0, { text: red(text), id: other.id, mine: true });
    else parts.push({ text, id: other.id, ...(event.drag ? {} : { several: (n: number) => `${t('{name} is pushed {cells} ×{n}', { name: plural(who), n, cells })}${end ? ` ${ALL[end]}` : ''}`, ...(end ? { alike: `${who} ${cells} ${end}`, first } : {}) }) });
  }
  // What it costs only when the turn ends, and why.
  const late = new Set<Part>();
  const { each, undone, dusk } = costsOf(b, command);
  for (const [id, { now, later: n, dies, more: also, why }] of showing ? [] : [...each, ...undone]) {
    if ((n <= 0 && !dies) || hits.get(id)?.dies) continue;
    const because = why && ` (${why})`;
    // The board shows all that they lose then, so where this is only a part of it the words say that.
    const costly = also ? t('loses {n} more when the turn ends', { n }) : t('−{n} when the turn ends', { n });
    const told = parts.find((part) => part.id === id);
    if (told) {
      const more = `${dies ? ` ${DOOMS.other}` : `, ${now > 0 && !also ? t('then −{n}', { n }) : costly}`}${because}`;
      // What is only gone again is no harm, and stays as plain as the button.
      const added = (text: string): string => (text.endsWith('</i>') ? text.replace(/<\/i>$/, `${more}</i>`) : undone.has(id) ? `${text}${more}` : red(`${text}${more}`));
      told.text = added(told.text);
      if (told.bare) told.bare = added(told.bare);
      continue;
    }
    const unit = unitById(b, id);
    const name = unit ? nameOf(unit) : WARDS[wardOf(b)!.kind].name;
    const part: Part = { text: red(`${name} ${dies ? (unit ? t('will fall when the turn ends') : t('will break when the turn ends')) : costly}${because}`), id, mine: true };
    late.add(part);
    parts.splice(friends++, 0, part);
  }
  for (const [id, { loss, dies }] of showing ? scorched(b, after) : []) {
    if (hits.has(id)) continue;
    const name = nameOf(unitById(b, id)!);
    const told = parts.find((part) => part.id === id);
    if (told) told.text = told.text.replace(/<\/i>$/, ` −${loss}</i>`);
    else parts.splice(friends++, 0, { text: red(dies ? t('{name} falls', { name }) : `${name} −${loss}`), id, mine: true });
  }
  const small = events.flatMap((event) => (event.t === 'emerge' ? [FOES[event.unit.kind as FoeKind].name] : []));
  if (small.length > 0) parts.push({ text: small.length > 1 ? t('{n} {name}s come out', { n: small.length, name: plural(small[0]!) }) : t('a {name} comes out', { name: small[0]! }) });
  if (shown !== null) parts.push({ text: t('{name} in the light', { name: FOES[unitById(b, shown)!.kind as FoeKind].name }) });
  else if (lit.size > 1) parts.push({ text: many(lit.size, '{n} creature in the light', '{n} creatures in the light') });
  const out = darkened(events).length;
  const goes = { text: many(out, 'a lamp goes out', '{n} lamps go out') };
  // Where the lamps are the goal, or the dare, that comes before everything else.
  const grave = countedOut(b, events) > 0;
  if (out > 0 && grave) parts.unshift(goes);
  else if (out > 0) parts.push(goes);
  const dim = { text: many(dusk, 'a lamp goes out when the turn ends', '{n} lamps go out when the turn ends') };
  if (dusk > 0) {
    parts.unshift(dim);
    late.add(dim);
  }
  // Of a barrel or a lamp that is put down one wants to know both.
  if (parts.length === 0 || (after.props.length > b.props.length && parts.every((part) => late.has(part)))) parts.push({ text: after.props.length <= b.props.length ? inVain(b, command) ? t('nobody is hit, and the action is gone') : events.some(({ t: what }) => what === 'boom') ? t('only the barrel blows up') : t('nobody is hit') : putText(after, command.at, attack.keg === true) });
  // It lights the ground, so one would think that it lights a lamp. Nobody thinks of one while it hits creatures, unless it is aimed at the lamp.
  const vain = hits.size === 0 && lit.size === 0;
  if (attack.shape === 'lob' && attack.light && b.props.some((prop) => prop.kind === 'lamp' && !prop.lit && spread(prop, command.at) <= (vain ? 2 : 0))) parts.push({ text: t('the lamp has to be lit by hand') });

  /** "Shuck falls ×3" instead of the same words three times. */
  const grouped = (all: readonly Part[]): (Part & { times: number })[] => [...new Set(all.map(({ alike, text }) => alike ?? text))].map((key) => {
    const same = all.filter(({ alike, text }) => (alike ?? text) === key);
    const [{ several, text }, times, early] = [same[0]!, same.length, same.filter(({ first }) => first).length];
    if (times === 1) return { ...same[0]!, times };
    const sooner = early === 0 ? '' : `, ${early === times ? t('but they strike first') : many(early, '{n} strikes first', '{n} strike first')}`;
    return { ...same[0]!, times, text: several ? `${counted(several(times), times)}${sooner}` : `${text} ×${times}` };
  });
  /** As much as fits. The board shows the rest, and does not need to be asked for. */
  const joined = (all: readonly Part[]): string => {
    let list = grouped(all);
    const ends = list.filter((part) => part.ends);
    const fallen = ends.reduce((sum, { times }) => sum + times, 0);
    const felled = many(fallen, '', '{n} creatures fall');
    if (ends.length > NAMED) list = list.flatMap((part) => (!part.ends ? [part] : part === ends[0] ? [{ text: felled, times: 1 }] : []));
    const most = Math.max(3, list.filter((part) => part.mine).length + list.filter(({ text }) => (grave && text === goes.text) || (dusk > 0 && text === dim.text)).length);
    const seen = list.slice(0, most);
    // What it costs friends must not hide that creatures fall: that is what it is done for.
    if (fallen > 0 && !seen.some((part) => ends.includes(part) || part.text === felled)) seen.push(ends.length > 1 ? { text: felled, times: 1 } : ends[0]!);
    return seen.map(({ text }) => text).join(', ');
  };
  const both = pair?.map((id) => parts.find((part) => part.id === id)) ?? [];
  const [one, two] = both.sort((first, second) => Number(second?.mine ?? false) - Number(first?.mine ?? false));
  const others = parts.filter((part) => part !== one && part !== two);
  // "Shuck −3, Mara −1, because they crash". What else happens to friends comes before that.
  const text = !one?.bare || !two?.bare ? joined(parts) : [
    joined(others.filter((part) => part.mine)), t('{one}, {two}, because they crash', { one: html(one.bare), two: html(two.bare) }), joined(others.filter((part) => !part.mine)),
  ].filter(Boolean).join('. ');
  // Whoever falls anyway does not care about the dark.
  const dark = [...halvedBy(events)].filter((id) => !hits.get(id)?.dies).map((id) => FOES[unitById(b, id)!.kind as FoeKind].name);
  // Two of a kind are named once, as several.
  const inDark = [...new Set(dark)].map((name) => (dark.filter((one) => one === name).length > 1 ? plural(name) : name));
  // What goes on burning afterwards changes where people may stand.
  const alight = attack.fire ? after.fire.filter((turns, i) => turns > 0 && b.fire[i] === 0).length : 0;
  return {
    name: safe(attack.name),
    parts: grouped(parts).map((part) => part.text),
    text: alight > 0 ? `${text}. ${many(alight, '{n} cell burns', '{n} cells burn')}` : text,
    dark: dark.length === 0 ? '' : [...hits.keys()].every((id) => halvedBy(events).has(id)) ? t('Half damage in the dark.') : t(dark.length > 1 ? 'Half damage in the dark for {name}.|several' : 'Half damage in the dark for {name}.', { name: listed(inDark) }),
  };
};
