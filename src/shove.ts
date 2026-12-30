import { DIRS, same, step, type Cell, type Dir } from './core/grid';
import type { Attack, AttackId } from './game/attacks';
import { run } from './game/battle';
import { attackOf, covered, flies, heavy, reachable, struck, swims, targets, terrain, unitById, type Target } from './game/board';
import type { Battle, Event, Unit } from './game/state';

/** Ground that a creature minds. */
type Grave = 'water' | 'spikes';
/** A creature that can be pushed or dragged onto it in this turn, and everybody who can do that with one walk and one blow. */
export interface Shove {
  foe: Unit;
  by: readonly Unit[];
}

/** The attacks with which somebody can still move a creature in this turn. */
const shoves = (unit: Unit): AttackId[] => unit.acted ? [] : unit.attacks.filter((id) => {
  const { push = 0, pull } = attackOf(unit, id);
  return unit.charges[id] !== 0 && (push > 0 || pull === true);
});

/** Has this creature drowned, or come onto the spikes? */
export const lands = (b: Battle, events: readonly Event[], id: number, kind: Grave): boolean =>
  events.some((event) => (kind === 'water' ? event.t === 'die' && event.drowned && event.id === id : event.t === 'push' && event.id === id && terrain(b, event.to) === kind));

/** The way it is pushed or dragged from here leads over such ground. Only then is it worth asking the rules. */
const leads = (b: Battle, from: Cell, foe: Unit, { push = 0, pull }: Attack, dir: Dir, kind: Grave): boolean => {
  const far = pull ? Math.abs(foe.x - from.x) + Math.abs(foe.y - from.y) - 1 : push;
  return Array.from({ length: far }, (_, i) => step(foe, pull ? (((dir + 2) % 4) as Dir) : dir, i + 1)).some((cell) => terrain(b, cell) === kind);
};

/** The cells to aim at from there so that this creature is hit and goes that way. */
const aims = (b: Battle, unit: Unit, id: AttackId, foe: Unit, kind: Grave): Target[] => {
  const attack = attackOf(unit, id);
  const far = Math.max(Math.abs(foe.x - unit.x), Math.abs(foe.y - unit.y));
  if (far > attack.range) return [];
  if (['touch', 'line', 'beam'].includes(attack.shape) && foe.x !== unit.x && foe.y !== unit.y) return [];
  return targets(b, unit, id).filter(({ x, y, aim }) => same({ x, y }, foe) && struck(attack, covered(b, unit, attack, aim)).some((hit) => same(hit, foe) && leads(b, unit, foe, attack, hit.dir, kind)));
};

/** One walk and one blow, tried with the rules themselves. */
const can = (b: Battle, unit: Unit, foe: Unit, kind: Grave): boolean => {
  const attacks = shoves(unit);
  if (attacks.length === 0) return false;
  return [{ x: unit.x, y: unit.y, path: [] }, ...(unit.moved ? [] : reachable(b, unit).filter(({ path }) => path.length > 0))].some(({ x, y, path }) => {
    // As if they stood there already. What the walk itself changes comes out below.
    const there = { ...unit, x, y };
    const board = { ...b, units: b.units.map((one) => (one === unit ? there : one)) };
    const tries = attacks.flatMap((attack) => aims(board, there, attack, foe, kind).map((cell) => ({ attack, cell })));
    if (tries.length === 0) return false;
    const walked = path.length > 0 ? run(b, { do: 'move', id: unit.id, to: { x, y } }).battle : b;
    return tries.some(({ attack, cell }) => unitById(walked, foe.id) !== undefined && lands(walked, run(walked, { do: 'attack', id: unit.id, attack, at: { x: cell.x, y: cell.y } }).events, foe.id, kind));
  });
};

const search = (b: Battle, kind: Grave): Shove | null => {
  const crew = b.units.filter((unit) => unit.side === 'crew' && shoves(unit).length > 0);
  if (crew.length === 0 || !b.terrain.includes(kind)) return null;
  for (const foe of b.units) {
    if (foe.side !== 'foe' || foe.size > 1 || heavy(foe) || flies(foe) || (kind === 'water' && (swims(foe) || !DIRS.some((dir) => terrain(b, step(foe, dir)) === kind)))) continue;
    const by = crew.filter((unit) => can(b, unit, foe, kind));
    if (by.length > 0) return { foe, by };
  }
  return null;
};

/** The panel asks again with every tap, and a battle never changes: every order makes a new one. */
const known = new WeakMap<Battle, Map<Grave, Shove | null>>();
/** The first creature that somebody can really put on such ground now, or nothing. Of water it is said that the creature stands beside it. */
export const shoveInto = (b: Battle, kind: Grave): Shove | null => {
  const found = known.get(b) ?? new Map<Grave, Shove | null>();
  known.set(b, found);
  if (!found.has(kind)) found.set(kind, search(b, kind));
  return found.get(kind)!;
};
