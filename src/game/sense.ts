import { same, walk, type Cell } from '../core/grid';
import { allowed, dusk, heelIn, nightfall, puller, run } from './battle';
import { cellOf, distances, goalLamps, reachable, terrain, unitAt, unitById, wardOf } from './board';
import { isOpen } from './bold';
import type { Battle, Command, Prop, Unit } from './state';
import { wantedAs, type Choice, type Idea } from './thinker';

/**
 * What else counts when a move is shown to somebody, and not only played: it is one move a turn, whoever sees it learns from it, and
 * so it must not look foolish. The players of the tests know nothing of this.
 */

/**
 * A chest on the way out, and each step to it. Leaving the way out. Standing in fire. A lamp of our own, where others have to burn. A cell
 * of new fire where people have to pass. Found with games of somebody who does nothing but what is shown: fewer foolish moves, and no
 * mission lost more often.
 */
const [CHEST, STEP, EXIT, BURNS, LAMP, BLAZE] = [14, 0.75, 24, 8, 1, 1];
const DOOMED = 0.9;
/** One health that a barrel costs whoever hangs on the side of the ship: as much as a blow of our own. */
const ROLLED = 10;

const isClosed = ({ kind }: Prop): boolean => kind === 'crate';
const crewOf = (b: Battle): Unit[] => b.units.filter(({ side }) => side === 'crew');

/** What the barrels do to whoever hangs on the side of the ship when the deck tilts next, as long as nothing else happens to them. */
export const rolls = (b: Battle, night = dusk(b)): number => {
  const weight = puller(b);
  const { turns } = heelIn(b);
  if (!weight || turns > 1 || !b.props.some(({ kind }) => kind === 'barrel')) return 0;
  const [from, to] = turns === 0 ? [b, night] : [night, dusk(night)];
  return (unitById(from, weight.id)?.hp ?? 0) - (unitById(to, weight.id)?.hp ?? 0);
};

/**
 * To bring somebody nearer to what the mission is about, and each step of it, when nobody gets there in this turn: more than a blow that
 * fells one creature, or whoever asks once a turn only hears of fights.
 */
const [NEARER, NEAR] = [40, 3];
const within = (b: Battle, one: Unit): Cell[] => (one.moved ? [{ x: one.x, y: one.y }] : reachable(b, one));

/**
 * The chests or the dark lamps that the mission is about, when nobody can open or light any of them in this turn: how far it is to the
 * nearest of them. Nothing if somebody can, or if whoever is nearest has walked already. On Grim only the last one counts: with more to do
 * there, to run ahead alone costs more health than it saves turns.
 */
export const beyond = (b: Battle): { kind: 'chest' | 'lamp'; least: (then: Battle) => number } | null => {
  const { goal, w } = b;
  const things = goal.kind === 'gather' ? b.props.filter(isClosed) : goal.kind === 'lamps' ? goalLamps(b).filter(({ lit }) => !lit) : [];
  const people = crewOf(b);
  if (things.length === 0 || (b.grim && things.length > 1) || !people[0]) return null;
  const now = goal.kind === 'gather' ? people.some((one) => !one.moved && within(b, one).some((cell) => things.some((thing) => same(thing, cell)))) : people.some((one) => !one.acted && within(b, one).some((cell) => things.some((thing) => walk(thing, cell) === 1)));
  if (now) return null;
  const far = things.map((thing) => distances(b, people[0]!, [thing]));
  const from = ({ x, y }: Cell): number => Math.min(...far.map((steps) => steps[y * w + x]!));
  const least = (then: Battle): number => Math.min(...crewOf(then).map(from));
  const most = least(b);
  return most === Infinity || people.some((one) => one.moved && from(one) === most) ? null : { kind: goal.kind === 'gather' ? 'chest' : 'lamp', least };
};

/** So much more, or less, is a board worth to somebody who is asked about `b`. `goes`: towards what the mission is about, also when it is far. */
export const sense = (b: Battle, goes = true): ((then: Battle, night: Battle) => number) => {
  const people = crewOf(b);
  // How far it is to every chest, worked out once. Elsewhere somebody fetches them when everything is over.
  const chests = b.goal.kind === 'exit' && people[0] ? b.props.filter(isClosed).map((prop) => ({ id: prop.id, far: distances(b, people[0]!, [prop]) })) : [];
  const out = new Set(b.goal.kind === 'exit' ? people.filter((one) => terrain(b, one) === 'exit').map(({ id }) => id) : []);
  const own = b.props.filter((prop) => prop.own && prop.lit).length;
  // Those that nobody has to beat any more, and what it is worth to beat them all the same.
  const now = dusk(b);
  const doomed = b.units.filter((unit) => unit.side === 'foe' && !unitById(now, unit.id)).map(({ id, hp, kind }) => ({ id, hp, worth: wantedAs(b.goal, kind) * DOOMED }));
  const rolled = rolls(b, now);
  const early = heelIn(b).turns > 0;
  const ahead = goes ? beyond(b) : null;
  const start = ahead?.least(b) ?? 0;
  return (then, night) => {
    const crew = crewOf(then);
    // No health is paid for a maybe: with a turn still to go, a new barrel counts only if it hurts none of us.
    const paid = early && crewOf(now).some((one) => (unitById(night, one.id)?.hp ?? 0) < one.hp);
    let sum = (paid ? Math.min(rolls(then, night), rolled) : rolls(then, night)) * ROLLED;
    for (const { id, far } of chests) if (then.props.some((prop) => prop.id === id)) sum -= CHEST + STEP * Math.min(12, ...crew.map((one) => far[one.y * b.w + one.x]!));
    for (const one of crew) {
      if (out.has(one.id) && terrain(then, one) !== 'exit') sum -= EXIT;
      if (b.goal.kind !== 'survive' && then.fire[one.y * b.w + one.x]! > 0) sum -= BURNS;
    }
    for (const { id, hp, worth } of doomed) {
      const left = unitById(then, id)?.hp ?? 0;
      if (left < hp) sum -= ((hp - left) * 4 + (left === 0 ? 7 : 0)) * worth;
    }
    // Nobody is sent into harm for it.
    const nearer = ahead ? start - ahead.least(then) : 0;
    if (nearer > 0 && people.every((one) => (unitById(night, one.id)?.hp ?? 0) >= Math.min(one.hp, unitById(now, one.id)?.hp ?? 0))) sum += NEARER + NEAR * nearer;
    // Fire on the way out burns whoever runs.
    if (b.goal.kind === 'exit') then.fire.forEach((turns, i) => { if (turns > 1 && b.fire[i]! < turns && !unitAt(then, cellOf(b, i))) sum -= BLAZE; });
    // A lamp of our own lights the ground, but it is none of those that have to burn.
    return b.goal.kind === 'lamps' ? sum - (30 - LAMP) * (then.props.filter((prop) => prop.own && prop.lit).length - own) : sum;
  };
};

/** What was done until `then` has felled one of us, or broken what is guarded. */
export const costly = (b: Battle, then: Battle): boolean => then.fallen.length > b.fallen.length || ((wardOf(b)?.hp ?? 0) > 0 && (wardOf(then)?.hp ?? 0) <= 0);

/** Everybody can stand on a way out at the end of this very turn: the first walk of all, so that nobody is in the way of another. */
export const home = (b: Battle): Idea | null => {
  if (b.goal.kind !== 'exit') return null;
  const people = crewOf(b);
  const alone: Battle = { ...b, units: b.units.filter(({ side }) => side === 'foe') };
  // Friends are walked past, so nobody but whoever stays can be in the way.
  const ways: Cell[][] = [];
  for (const one of people) {
    const stays = terrain(b, one) === 'exit' ? [{ x: one.x, y: one.y }] : [];
    const goes = one.moved ? [] : reachable(alone, one).filter((cell) => cell.path.length > 0 && terrain(b, cell) === 'exit').map(({ x, y }) => ({ x, y }));
    if (stays.length + goes.length === 0) return null;
    ways.push([...stays, ...goes]);
  }
  const found: { cells: readonly Cell[]; walks: number }[] = [];
  const place = (cells: readonly Cell[], walks: number): void => {
    if (found[0] && walks >= found[0].walks) return;
    const one = people[cells.length];
    if (!one) found[0] = { cells, walks };
    else for (const cell of ways[cells.length]!) if (!cells.some((other) => same(other, cell))) place([...cells, cell], walks + Number(!same(one, cell)));
  };
  place([], 0);
  if (!found[0]) return null;
  const { cells } = found[0];
  let then = b;
  let first: Command | null = null;
  for (let left = people.flatMap((one, i) => (same(one, cells[i]!) ? [] : [{ id: one.id, to: cells[i]! }])); left.length > 0;) {
    const next = left.find(({ to }) => !unitAt(then, to));
    if (!next || !allowed(then, { do: 'move', ...next })) return null;
    then = run(then, { do: 'move', ...next }).battle;
    first ??= { do: 'move', ...next };
    left = left.filter((one) => one !== next);
  }
  return then.result === 'won' && then.dare?.state !== 'failed' && !costly(b, then) && first?.do === 'move' ? { id: first.id, does: [first] } : null;
};

/** What more than one of them has to do together: how much of it is left, and what exactly. */
interface Task {
  left: (then: Battle, night?: Battle) => { much: number; what: string };
  /** So much may be left. */
  spare: number;
  done: (then: Battle) => boolean;
}

/** The mission is lost, or the dare is. */
export const isOver = ({ result, dare }: Battle): boolean => result === 'lost' || dare?.state === 'failed';

/** What is guarded breaks when this turn ends, or little is missing to win. */
const taskOn = (b: Battle): Task | null => {
  const { goal } = b;
  const names = (things: readonly { id: number; hp?: number }[]): string => things.map(({ id, hp }) => `${id}:${hp}`).join();
  const ward = wardOf(b);
  if (ward && dusk(b).result === 'lost') {
    // Every blow counts, also those that come when it is broken already, and then what those who strike it can still take.
    const sturdy = ward.hp + 99;
    const night = (then: Battle): { loss: number; by: number[] } => {
      const { battle, events } = nightfall({ ...then, props: then.props.map((prop) => (prop.id === ward.id ? { ...prop, hp: sturdy } : prop)) });
      const by = events.flatMap((event, i) => {
        const striker = event.t === 'prop' && event.prop.id === ward.id ? events.slice(0, i).reverse().find(({ t }) => t === 'attack') : undefined;
        return striker?.t === 'attack' ? [striker.id] : [];
      });
      return { loss: sturdy - (wardOf(battle)?.hp ?? 0), by };
    };
    const culprits = new Set(night(b).by);
    return {
      left: (then) => ({ much: night(then).loss * 100 + then.units.reduce((sum, { id, hp }) => sum + (culprits.has(id) ? hp : 0), 0), what: names(then.units) }),
      spare: Infinity, done: (then) => then.result === 'won' || (then.result === 'playing' && dusk(then).result !== 'lost'),
    };
  }
  // The same for a dare that would be over when this turn ends, because of who gets hurt.
  if (isOpen(b.dare) && b.dare.kind === 'hurt' && dusk(b).dare?.state === 'failed') {
    const health = (now: Battle): number => crewOf(now).reduce((sum, { hp }) => sum + hp, 0);
    const people = new Set(crewOf(b).map(({ id }) => id));
    const { events } = nightfall(b);
    const culprits = new Set(events.flatMap((event, i) => {
      const striker = event.t === 'hurt' && people.has(event.id) ? events.slice(0, i).reverse().find(({ t }) => t === 'attack') : undefined;
      return striker?.t === 'attack' ? [striker.id] : [];
    }));
    return {
      left: (then, night = dusk(then)) => ({ much: (health(then) - health(night)) * 100 + then.units.reduce((sum, { id, hp }) => sum + (culprits.has(id) ? hp : 0), 0), what: names(then.units) }),
      spare: Infinity, done: (then) => then.dare?.state === 'won' || (then.result === 'playing' && !isOver(dusk(then))),
    };
  }
  const wins = (left: (then: Battle) => { much: number; what: string }): Task => ({ left, spare: 0, done: (then) => then.result === 'won' && then.dare?.state !== 'failed' });
  const beat = (wanted: (then: Battle) => Unit[]): Task => wins((then) => { const foes = wanted(then); return { much: foes.reduce((sum, { hp }) => sum + hp, 0), what: names(foes) }; });
  const count = (things: (then: Battle) => Prop[]): Task => wins((then) => { const some = things(then); return { much: some.length, what: names(some) }; });
  if (goal.kind === 'hunt') return beat(({ units }) => units.filter(({ kind }) => kind === goal.foe));
  if (goal.kind === 'clear' && b.marks.length === 0 && Object.keys(b.waves).every((turn) => Number(turn) <= b.turn)) return beat(({ units }) => units.filter(({ side }) => side === 'foe'));
  if (goal.kind === 'lamps') return count((then) => goalLamps(then).filter(({ lit }) => !lit));
  return goal.kind === 'gather' ? count(({ props }) => props.filter(isClosed)) : null;
};

/** So many orders are looked at once more, so many of one person are kept that bring the end nearer, and so many are tried one after the other. */
const [TOP, KEPT, TRIES] = [12, 5, 60];

/** Keeps the best of what was thought about, for a second look at it, and the last blow that costs the least. What takes longer stops to breathe as well. */
export const notebook = (b: Battle): { write: (choice: Choice, night?: Battle) => void; won: () => Choice | null; finish: () => Generator<undefined, Idea | null>; choose: () => Choice | null } => {
  const top: Choice[] = [];
  const people = crewOf(b);
  const health = (then: Battle): number => people.reduce((sum, { id }) => sum + (unitById(then, id)?.hp ?? -8), 0);
  let last: Choice | null = null;
  const task = taskOn(b);
  const start = task?.left(b);
  const steps = new Map<number, Map<string, { much: number; choice: Choice }>>();
  const write = (choice: Choice, night?: Battle): void => {
    if (choice.after.result === 'won' && choice.after.dare?.state !== 'failed' && (!last || health(choice.after) > health(last.after))) last = choice;
    if (top.length < TOP || choice.score > top.at(-1)!.score) {
      const at = top.findIndex(({ score }) => score < choice.score);
      top.splice(at < 0 ? top.length : at, 0, choice);
      if (top.length > TOP) top.pop();
    }
    if (!task || !start || choice.after.result !== 'playing') return;
    const left = task.left(choice.after, night);
    if (left.much >= start.much) return;
    // To be done a turn earlier is not worth a blow at a friend. To keep what is guarded is.
    if (task.spare === 0 && people.some(({ id, hp }) => id !== choice.id && (unitById(choice.after, id)?.hp ?? 0) < hp)) return;
    const mine = steps.get(choice.id) ?? new Map<string, { much: number; choice: Choice }>();
    steps.set(choice.id, mine);
    const same = mine.get(left.what);
    if (!same || same.choice.score < choice.score) mine.set(left.what, { much: left.much, choice });
  };
  /** Two or more of them can do it in this turn, although nobody can alone. */
  function* finish(): Generator<undefined, Idea | null> {
    if (!task || !start || steps.size < 2) return null;
    const best = [...steps].map(([id, mine]) => ({ id, all: [...mine.values()].sort((one, two) => one.much - two.much || two.choice.score - one.choice.score).slice(0, KEPT) })).sort((one, two) => one.all[0]!.much - two.all[0]!.much);
    if (best.reduce((sum, { all }) => sum + start.much - all[0]!.much, 0) < start.much - task.spare) return null;
    let tries = TRIES;
    const { left, done: reached } = task;
    function* ends(now: Battle, done: readonly number[]): Generator<undefined, boolean> {
      for (const { id, all } of best) {
        if (done.includes(id)) continue;
        for (const { choice } of all) {
          if (tries-- <= 0) return false;
          yield;
          let then = now;
          for (const command of choice.does) if (allowed(then, command)) then = run(then, command).battle;
          if (costly(b, then)) continue;
          if (reached(then) || (then.result === 'playing' && left(then).much < left(now).much && (yield* ends(then, [...done, id])))) return true;
        }
      }
      return false;
    }
    for (const { id, all } of best) for (const { choice } of all) if (yield* ends(choice.after, [id])) return { id, does: choice.does };
    return null;
  }
  /** The best of them with all that is too much to ask of every order. */
  const choose = (): Choice | null => {
    const [best] = top.map((choice) => ({ ...choice, score: choice.score + ways(b, choice) })).sort((one, two) => two.score - one.score);
    if (!best) return null;
    const harm = (then: Battle): number => { const night = dusk(then); return crewOf(b).reduce((sum, one) => sum + one.hp - (unitById(night, one.id)?.hp ?? -8), 0); };
    const comes = (then: Battle): string => { const night = dusk(then); return JSON.stringify([night.units.filter(({ side }) => side === 'foe').map(({ id, hp }) => [id, hp]), night.crates, goalLamps(night).map(({ lit }) => lit), wardOf(night)?.hp]); };
    // The same again, only that it costs less.
    let cost = harm(best.after);
    if (cost <= 0 || best.after.result !== 'playing') return best;
    const what = comes(best.after);
    let found = best;
    for (const choice of top) {
      if (choice.after.result !== 'playing' || comes(choice.after) !== what) continue;
      const less = harm(choice.after);
      if (less < cost && ways(b, choice) >= ways(b, best)) [found, cost] = [{ ...choice, score: best.score }, less];
    }
    return found;
  };
  return { write, won: () => last, finish, choose };
};

/** Where the way out is the goal: can everybody else be there now, or is somebody left behind whoever stands in the gap? */
const ways = (b: Battle, { id, after }: Choice): number => {
  if (b.goal.kind !== 'exit' || after.result !== 'playing') return 0;
  if (home(after)) return 1000;
  const exits = b.terrain.flatMap((kind, i): Cell[] => (kind === 'exit' ? [cellOf(b, i)] : []));
  const left = (now: Battle, one: Unit): number => {
    const far = distances(now, one, exits);
    return Math.min(...reachable(now, one).map((cell) => Math.min(30, far[cell.y * b.w + cell.x]!)));
  };
  // Only what is worse than before: whoever walks on alone does the others no harm.
  return -WAY * crewOf(after).reduce((sum, one) => {
    const before = one.id === id || one.moved ? undefined : unitById(b, one.id);
    return before && !before.moved ? sum + Math.max(0, left(after, one) - left(b, before)) : sum;
  }, 0);
};
const WAY = 2;
