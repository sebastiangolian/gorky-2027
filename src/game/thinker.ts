import { spread, walk, type Cell } from '../core/grid';
import { Random } from '../core/random';
import { bold, isHopeless, isOpen } from './bold';
import { allowed, dusk, floodIn, floodRow, run } from './battle';
import { attackOf, cellOf, cellsOf, distances, isLit, lampsBy, lightOf, pumpBy, reachable, targets, terrain, unitById, wardOf } from './board';
import { counts, isMet } from './dares';
import { CREW, FOES, type CrewKind, type FoeKind } from './kinds';
import { costly, home, isOver, notebook, sense } from './sense';
import type { Battle, Command, Event, Goal, Terrain, Unit } from './state';

/**
 * Finds a good order: it looks at what every walk and every attack of somebody would lead to, as a person with the previews does, and
 * takes what looks best. The button that shows one good move asks it, and so do the players of the tests.
 */
export interface Mind {
  /** How much of all that it notices: 1 sees everything, 0.4 misses more than half of its options and most of the danger. */
  care: number;
  random: Random;
  /** Also strikes first and walks out of danger afterwards, which people soon learn. */
  leaves?: boolean;
  /** Has not been told about the dare. What it wins all the same is not much of a dare. */
  blind?: boolean;
  /** Runs for the goal and hardly looks at creatures that are not part of it, as people do the first time: beating them is worth this share of what it is. */
  rush?: number;
  /** Looks at whether the mission itself would be won or lost at the end of this turn, and not only at who is hurt: what is guarded may break with everybody well. */
  sure?: boolean;
  /** Nobody of these is given up: an order after which fewer of them fall is better, whatever else it brings, unless the mission is lost with it. */
  keeps?: readonly number[];
  /** Does not even think about an order that itself fells one of us, or breaks what is guarded, not even where that would happen anyway: it looks like a betrayal. */
  loyal?: boolean;
  /** Does not even think about a blow that hits nobody and nothing, not even with light. It would look foolish, whatever it is good for. */
  plain?: boolean;
  /** What it counts against an order that somebody will lose one health when the turn ends. */
  fear?: number;
  /** Is told of every order that was thought about. */
  notes?: (choice: Choice) => void;
  /** Something else that counts, such as an advice that it follows. `night` is how the turn would end. */
  heeds?: (b: Battle, night: Battle) => number;
  /** How the turn would end. Nobody knows more than the board shows, only the tests look further. */
  ends?: (b: Battle) => Battle;
}

/** What else counts to whoever shows a move: how good `then` is, seen from the board `from` that was asked about. */
export type Heeds = (then: Battle, from: Battle) => number;

/** What somebody does, and what comes of it. */
export interface Choice {
  id: number;
  score: number;
  after: Battle;
  does: readonly Command[];
}

/** What a dare is worth to somebody who means it: more than the mission, so nobody wins without it. */
const daring = (b: Battle): number => {
  const { dare, units, goal } = b;
  if (!dare) return 0;
  if (dare.state === 'failed') return -1500;
  if (dare.kind === 'hurt') return -dare.count * 12;
  const foes = units.filter((unit) => unit.side === 'foe');
  if (dare.kind === 'drown') {
    if (dare.count >= dare.n) return dare.n * 60;
    // Whoever stands at the edge is as good as in.
    const sea = b.terrain.flatMap((kind, i): Cell[] => (kind === 'water' ? [cellOf(b, i)] : []));
    const loose = foes.filter(({ kind }) => !FOES[kind as FoeKind].heavy && !FOES[kind as FoeKind].flies && !FOES[kind as FoeKind].swims);
    return dare.count * 60 + loose.reduce((sum, one) => sum + 12 - Math.min(6, ...sea.map((cell) => walk(cell, one))) * 1.5, 0);
  }
  if (counts(dare)) {
    if (isMet(dare)) return dare.n * 60;
    if (dare.kind !== 'many') return dare.count * 60;
    // One blow for many needs them weak and close together, best of all around something that blows up.
    const bangs = [...b.props.filter(({ kind }) => kind === 'barrel'), ...foes.filter(({ kind }) => FOES[kind as FoeKind].bursts)];
    const crowd = (centre: Cell, share: number): number => foes.filter((one) => spread(one, centre) <= 2).reduce((sum, { hp }) => sum + Math.max(0, 5 - hp) * share, 0);
    return Math.max(0, ...foes.map((one) => crowd(one, 2)), ...bangs.map((one) => crowd(one, 4))) + bangs.length * 3;
  }
  if (dare.kind !== 'last') return 0;
  // Whoever it is about stays near the last one.
  const wanted = foes.filter(({ kind }) => goal.kind !== 'hunt' || kind === goal.foe);
  const who = units.find((unit) => unit.kind === dare.who);
  return !who ? -1500 : wanted.length > 2 ? 0 : -Math.min(...wanted.map((one) => walk(who, one)), 9) * 3;
};

/** How far it is to the way out from every cell. It is asked for every order that is thought about, and hardly ever changes between two of them. */
let ways: { ground: readonly Terrain[]; things: string; far: number[] } = { ground: [], things: '', far: [] };
const wayOut = (b: Battle, one: Unit): number[] => {
  const things = b.props.map(({ kind, x, y }) => (kind === 'crate' ? '' : `${x},${y}`)).join(' ');
  if (things !== ways.things || ways.ground.length !== b.terrain.length || b.terrain.some((kind, i) => kind !== ways.ground[i])) ways = { ground: b.terrain, things, far: distances(b, one, b.terrain.flatMap((kind, i): Cell[] => (kind === 'exit' ? [cellOf(b, i)] : []))) };
  return ways.far;
};

/** One health that what is guarded will lose, to whoever looks at the end of the mission. */
const WARD = 22;

/** Far more than anything else counts: a mission that is lost, and somebody who is given up. */
const [LOSS, FALL] = [1e7, 1e5];

/** What it counts against an order how it leaves those who are to be kept, once the turn is over. */
const given = (end: Battle, { keeps }: Mind): number => (!keeps ? 0 : end.result === 'lost' ? LOSS : FALL * keeps.filter((id) => !unitById(end, id)).length);

/** So much more or less than elsewhere does a creature count where this is the goal. */
export const wantedAs = (goal: Goal, kind: Unit['kind']): number => (goal.kind === 'hunt' ? (goal.foe === kind ? 2.5 : 0.6) : goal.kind === 'exit' ? 0.35 : 1);

const value = (b: Battle, mind: Mind, caution: number): number => {
  if (b.result === 'won') return (b.dare?.state === 'failed' && !mind.blind ? -1000 : 10_000) - given(b, mind);
  // Lost at once is worse than lost when the turn ends: then somebody else may still stop it.
  if (b.result === 'lost') return -10_000 - (mind.keeps ? 2 * LOSS : 0);
  const people = b.units.filter((unit) => unit.side === 'crew');
  const { rush = 1 } = mind;
  const hurry = (kind: Unit['kind']): number => (b.goal.kind === 'clear' || (b.goal.kind === 'hunt' && b.goal.foe === kind) ? 1 : rush);
  let score = b.salvage * 5 - b.fallen.length * 60 + (mind.blind ? 0 : daring(b));
  // Those that are still needed for the dare are not beaten first.
  const spares = !mind.blind && b.dare !== undefined && counts(b.dare) && !isMet(b.dare);
  for (const unit of b.units) {
    if (unit.side === 'crew') score += unit.hp * 3;
    else {
      const info = FOES[unit.kind as FoeKind];
      const wanted = wantedAs(b.goal, unit.kind);
      // What is still inside counts too, or nobody would ever finish off a brood.
      const inside = info.splits ? info.splits.count * (FOES[info.splits.kind].hp * 4 + 7) : 0;
      score -= (unit.hp * 4 + 7 + inside + (info.boss ? 10 : 0)) * wanted * (spares ? 0.4 : 1) * hurry(unit.kind);
      if (b.goal.kind !== 'exit') score -= Math.min(...people.map((one) => walk(one, unit))) * 0.35 * wanted;
    }
  }
  score += b.props.filter((prop) => prop.kind === 'lamp' && prop.lit).length * (b.goal.kind === 'lamps' ? 30 : 4);
  score += (wardOf(b)?.hp ?? 0) * 5;
  if (b.goal.kind === 'lamps') {
    const dark = b.props.filter((prop) => prop.kind === 'lamp' && !prop.lit);
    for (const lamp of dark) score -= Math.min(...people.map((one) => walk(one, lamp)));
  }
  if (b.goal.kind === 'gather') {
    const crates = b.props.filter((prop) => prop.kind === 'crate');
    score -= crates.length * 30;
    for (const crate of crates) score -= Math.min(...people.map((one) => walk(one, crate))) * 1.5;
  }
  if (b.goal.kind === 'exit') for (const one of people) score -= Math.min(wayOut(b, one)[one.y * b.w + one.x]!, 30) * 4;
  // Walk out of red cells and off the row the sea takes next.
  const after = (mind.ends ?? dusk)(b);
  if (mind.sure && after.result !== 'playing') score += after.result === 'lost' ? -3000 : after.dare?.state === 'failed' ? 0 : 3000;
  if (!mind.blind) score += (daring(after) - daring(b)) * caution;
  for (const one of people) {
    const later = unitById(after, one.id);
    score -= (one.hp - (later?.hp ?? -8)) * (mind.fear ?? 6) * caution;
    if (floodIn(b) <= 1 && floodRow(b) === one.y && terrain(b, one) !== 'exit') score -= 4;
  }
  score -= ((wardOf(b)?.hp ?? 0) - (wardOf(after)?.hp ?? 0)) * (mind.sure ? WARD : 6) * caution;
  score -= after.units.filter((unit) => unit.side === 'foe').reduce((sum, unit) => sum + unit.hp * hurry(unit.kind), 0) * 0.5 * caution;
  score += (mind.heeds?.(b, after) ?? 0) - given(after, mind);
  return score + mind.random.range(0, 0.01);
};

/** Nothing is hit, and no creature stands in light or fire that did not before. */
const inVain = (b: Battle, after: Battle, events: readonly Event[]): boolean => {
  if (!events.every(({ t }) => t === 'attack' || t === 'light' || t === 'fire')) return false;
  if (events.every(({ t }) => t === 'attack')) return true;
  const [was, is] = [lightOf(b), lightOf(after)];
  return after.units.every((unit) => unit.side === 'crew' || ((!isLit(after, unit, is) || isLit(b, unit, was)) && cellsOf(unit).every(({ x, y }) => after.fire[y * b.w + x]! <= b.fire[y * b.w + x]!)));
};

/** Everything somebody can do now, a walk first or not. `there` is the board before the last of these orders. */
function* options(b: Battle, unit: Unit): Generator<{ does: Command[]; there: Battle }> {
  const stands: Command[] = unit.moved ? [] : reachable(b, unit).filter(({ path }) => path.length > 0).map(({ x, y }) => ({ do: 'move', id: unit.id, to: { x, y } }));
  for (const stand of [null, ...stands]) {
    const first = stand ? [stand] : [];
    yield { does: first, there: b };
    const there = stand ? run(b, stand).battle : b;
    const one = unitById(there, unit.id);
    if (!one || one.acted || there.result !== 'playing') continue;
    for (const lamp of lampsBy(there, one)) yield { does: [...first, { do: 'kindle', id: unit.id, lamp: lamp.id }], there };
    const pump = pumpBy(there, one);
    if (pump && allowed(there, { do: 'pump', id: unit.id, pump: pump.id })) yield { does: [...first, { do: 'pump', id: unit.id, pump: pump.id }], there };
    for (const attack of one.attacks) {
      const info = attackOf(one, attack);
      if (info.charges !== undefined && !one.charges[attack]) continue;
      const seen = new Set<string>();
      for (const target of targets(there, one, attack)) {
        const key = JSON.stringify(target.aim);
        if (seen.has(key)) continue;
        seen.add(key);
        // Throwing a flare far from everybody is not worth thinking about.
        if (info.shape === 'lob' && !there.units.some((other) => other.side === 'foe' && walk(other, target) <= 1)) continue;
        if (info.lamp && !there.units.some((other) => other.side === 'foe' && walk(other, target) <= 3)) continue;
        yield { does: [...first, { do: 'attack', id: unit.id, attack, at: { x: target.x, y: target.y } }], there };
      }
    }
  }
}

/** The best that one of these people can do now. It stops to breathe after every order it has thought about, so that whoever asks can spread it over several pictures. */
export function* think(b: Battle, ids: readonly number[], mind: Mind): Generator<undefined, Choice | null> {
  let best: Choice | null = null;
  for (const id of ids) {
    const unit = unitById(b, id);
    if (!unit) continue;
    const blows: Choice[] = [];
    for (const { does, there } of options(b, unit)) {
      if (does.length > 0 && mind.random.next() > mind.care) continue;
      const { battle: after, events } = does.length > 0 ? run(there, does.at(-1)!) : { battle: b, events: [] };
      if ((mind.loyal && costly(b, after)) || (mind.plain && does.at(-1)?.do === 'attack' && inVain(there, after, events))) {
        yield;
        continue;
      }
      const score = value(after, mind, mind.care);
      if (!best || score > best.score) best = { score, id, after, does };
      if (does.length > 0) mind.notes?.({ score, id, after, does });
      if (mind.leaves && does.length === 1 && does[0]!.do !== 'move' && after.result === 'playing') blows.push({ score, id, after, does });
      yield;
    }
    // Walking away is thought about only after the most promising blows.
    for (const blow of blows.sort((one, other) => other.score - one.score).slice(0, 5)) {
      const there = unitById(blow.after, id);
      if (!there || there.moved) continue;
      for (const cell of reachable(blow.after, there)) {
        if (cell.path.length === 0 || mind.random.next() > mind.care) continue;
        const move = { do: 'move', id, to: { x: cell.x, y: cell.y } } as const;
        const after = run(blow.after, move).battle;
        if (mind.loyal && costly(b, after)) continue;
        const score = value(after, mind, mind.care);
        if (score > best!.score) best = { score, id, after, does: [...blow.does, move] };
        mind.notes?.({ score, id, after, does: [...blow.does, move] });
        yield;
      }
    }
  }
  return best;
}

/** All of it at once. */
export const atOnce = <T>(thought: Generator<unknown, T>): T => {
  for (;;) {
    const { done, value: found } = thought.next();
    if (done) return found as T;
  }
};

/** What somebody could do now, one step after the other. */
export interface Idea {
  id: number;
  does: readonly Command[];
}

/** What it counts that somebody would hurt a friend, or what is guarded, for every health. It can be clever, but nobody who is lost wants to be shown that, unless it is worth a lot. */
const FRIENDLY = 30;
/** By so much an order has to be better than doing nothing, or it is not worth showing. */
const WORTH = 0.05;
/** One health that somebody will lose. It is more than to the players of the tests: what is shown should not hurt. */
const FEAR = 7;

/** So many boards that one person can leave to the next are looked at, and so many blows of the next one are tried. */
const [BOARDS, BLOWS] = [12, 1500];

/** The blow of somebody other than `first` that does what the dare asks for: it fells many, or it is the last one, by the person it is about. */
function* follow(b: Battle, first: number): Generator<undefined, { id: number; after: Battle } | null> {
  const { kind, n, who } = b.dare!;
  const foes = b.units.filter(({ side }) => side === 'foe');
  for (const other of b.units) {
    if (other.side !== 'crew' || other.id === first || other.acted || (kind === 'last' && other.kind !== who)) continue;
    for (const { does, there } of options(b, other)) {
      const blow = does.at(-1);
      if (blow?.do !== 'attack') continue;
      const { shape, shock } = attackOf(other, blow.attack);
      if (kind === 'many' && shape !== 'beam' && !shock && foes.filter((foe) => walk(foe, blow.at) <= 3).length < n) continue;
      yield;
      const { battle: after } = run(there, blow);
      const { dare } = after;
      if (!dare || !(kind === 'last' ? dare.did?.[0] === who : isMet(dare)) || after.fallen.length > b.fallen.length) continue;
      if (after.result === 'won' ? dare.state === 'won' : !isOver(dusk(after))) return { id: other.id, after };
    }
  }
  return null;
}

/** Whoever can fell as many with one blow as the dare asks for, once this has been done. */
export const fells = (b: Battle): { name: string; n: number } | null => {
  const next = atOnce(follow(b, -1));
  return next && { name: CREW[unitById(b, next.id)!.kind as CrewKind].name, n: next.after.dare!.count };
};

/** One of them sets up what another one does for the dare with a single blow. */
function* setUp(all: readonly Choice[]): Generator<undefined, Choice | null> {
  const seen = new Map<string, Choice>();
  for (const choice of all) {
    const { units, props, result } = choice.after;
    if (result !== 'playing') continue;
    const key = JSON.stringify([choice.id, units.flatMap(({ side, id, x, y, hp }) => (side === 'foe' ? [[id, x, y, hp]] : [])), props.map(({ x, y, lit }) => [x, y, lit])]);
    if ((seen.get(key)?.score ?? -Infinity) < choice.score) seen.set(key, choice);
  }
  let tries = BLOWS;
  for (const choice of [...seen.values()].sort((one, two) => two.score - one.score).slice(0, BOARDS)) {
    const tried = follow(choice.after, choice.id);
    for (let step = tried.next(); ; step = tried.next()) {
      if (step.done) {
        if (step.value) return choice;
        break;
      }
      if (tries-- <= 0) return null;
      yield;
    }
  }
  return null;
}

/** One good order of somebody who can still do something, or nothing if whatever is left would not help. */
export function* goodMove(before: Battle, heeds?: Heeds): Generator<undefined, Idea | null> {
  const { dare, ...rest } = before;
  // Whoever has lost the dare still wants to win the mission.
  const b: Battle = dare && (dare.state === 'failed' || isHopeless(before)) ? rest : before;
  const harm = (then: Battle): number => b.units.reduce((sum, { side, id, hp }) => sum + (side === 'crew' ? Math.max(0, hp - (unitById(then, id)?.hp ?? 0)) : 0), Math.max(0, (wardOf(b)?.hp ?? 0) - (wardOf(then)?.hp ?? 0)));
  const all = home(b);
  if (all) return all;
  // Whoever has been told what comes before the lamps does not go to them first, and a dare has to be done before the last chest is open.
  const [makes, dares] = [sense(b, !isOpen(b.dare) && !(heeds && b.goal.kind === 'lamps')), bold(b)];
  const book = notebook(b);
  // Where one blow has to do it, somebody else can prepare it.
  const does = (then: Battle | undefined): boolean => then?.dare !== undefined && (then.dare.kind === 'many' ? isMet(then.dare) : (then.result === 'won' ? then : dusk(then)).dare?.state !== 'failed');
  const blow = isOpen(b.dare) && (b.dare.kind === 'many' || b.dare.kind === 'last') && !does(b);
  const noted: Choice[] = [];
  // Working out how a turn ends takes most of the time, so nobody does it twice.
  let end: Battle | undefined;
  const mind: Mind = {
    care: 1, random: new Random(b.turn), leaves: true, sure: true, loyal: true, plain: true, fear: FEAR, keeps: b.units.filter(({ side }) => side === 'crew').map(({ id }) => id), notes: (choice) => { if (blow) noted.push(choice); book.write(choice, end); },
    heeds: (then, night) => {
      end = night;
      return (heeds?.(then, b) ?? 0) + makes(then, night) + dares(then, night) - FRIENDLY * harm(then) - (then.dare?.state === 'failed' ? 100 : 0);
    },
  };
  const best = yield* think(b, b.units.filter(({ side, moved, acted }) => side === 'crew' && !(moved && acted)).map(({ id }) => id), mind);
  const last = best?.after.result === 'won' ? book.won() ?? best : null;
  if (last) return { id: last.id, does: last.does };
  if (blow && !does(best?.after)) {
    const first = yield* setUp(noted);
    if (first) return { id: first.id, does: first.does };
  }
  // Whoever can keep the mission from being lost needs nobody else for it.
  const together = best && !isOver(dusk(best.after)) && isOver(dusk(b)) ? null : yield* book.finish();
  if (together) return together;
  const shown = best && book.choose();
  return shown && shown.score > value(b, mind, mind.care) + WORTH ? { id: shown.id, does: shown.does } : null;
}
