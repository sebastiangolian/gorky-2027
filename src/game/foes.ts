import { DIRS, spread, walk, type Cell } from '../core/grid';
import { Random } from '../core/random';
import { at, attackOf, blockAt, cellOf, cellsOf, covered, distances, lightOf, reachable, struck, terrain, unitAt, wardOf } from './board';
import { FOES, type FoeKind } from './kinds';
import type { Aim, Battle, Intent, Unit } from './state';

/** How a creature decides where to go and what to attack. */

const aims = (b: Battle, foe: Unit, id: Intent['attack']): Aim[] => {
  const attack = attackOf(foe, id);
  if (attack.shape === 'around' || attack.shape === 'ring') return [{ dir: foe.facing }];
  if (attack.shape === 'hunt') return b.units.filter((unit) => unit.side === 'crew' && walk(unit, foe) <= attack.range).map(({ id: who }) => ({ who }));
  if (attack.shape !== 'lob') return DIRS.map((dir) => ({ dir }));
  const ward = wardOf(b);
  return [...b.units.filter((unit) => unit.side === 'crew'), ...(ward ? [ward] : [])].filter((one) => spread(one, foe) <= attack.range ** 2).map((one) => ({ dx: one.x - foe.x, dy: one.y - foe.y }));
};

/** Two creatures of three come for the thing that is guarded. The others go for people, unless it is right in front of them. */
const besieges = (foe: Unit): boolean => foe.id % 3 !== 0;

/** How good an attack looks, counting what other creatures have already declared. */
const worth = (b: Battle, foe: Unit, intent: Intent, expected: Map<number, number>): number => {
  const attack = attackOf(foe, intent.attack);
  const info = FOES[foe.kind as FoeKind];
  let score = 0;
  const seen = new Set<Unit>();
  // The drill never looks what is in front of it.
  const board = attack.breaks ? { ...b, props: b.props.filter(({ kind }) => kind !== 'barrel') } : b;
  for (const hit of struck(attack, covered(board, foe, attack, intent.aim))) {
    const unit = unitAt(b, hit);
    if (unit && unit !== foe && !seen.has(unit)) {
      seen.add(unit);
      if (unit.side === 'foe') score -= attack.damage * 6;
      else {
        score += Math.min(attack.damage, unit.hp) * 10;
        // Not everyone at once at the same person.
        const already = expected.get(unit.id) ?? 0;
        if (already >= unit.hp) score -= 14;
        else if (already + attack.damage >= unit.hp) score += 5;
      }
    }
    const prop = blockAt(b, hit);
    if (prop?.hp) score += Math.min(attack.damage, prop.hp) * (besieges(foe) ? 14 : 6);
    if (prop?.kind === 'lamp' && prop.lit && attack.snuff) score += info.hatesLight ? 24 : 4;
  }
  return score;
};

export const plan = (b: Battle, foe: Unit, steps = foe.move): { path: Cell[]; intents: Intent[] } => {
  const info = FOES[foe.kind as FoeKind];
  const random = new Random(b.random + foe.id * 7919 + b.turn * 104729);
  const light = lightOf(b);
  const expected = new Map<number, number>();
  for (const other of b.units) {
    if (other === foe || other.side !== 'foe') continue;
    for (const intent of other.intents) {
      const attack = attackOf(other, intent.attack);
      for (const hit of struck(attack, covered(b, other, attack, intent.aim))) {
        const unit = unitAt(b, hit);
        if (unit?.side === 'crew') expected.set(unit.id, (expected.get(unit.id) ?? 0) + attack.damage);
      }
    }
  }

  const home = { x: foe.x, y: foe.y };
  const ward = wardOf(b);
  const way = ward && besieges(foe) && !info.mends && !info.hatesLight ? distances(b, foe, [ward]) : null;
  // A step nearer to what is guarded is worth more than most people on the way.
  const nearer = (cell: Cell): number => (way && way[at(b, home)]! < Infinity ? (way[at(b, home)]! - way[at(b, cell)]!) * 9 : 0);
  let best: { score: number; path: Cell[]; intents: Intent[] } = { score: 0, path: [], intents: [] };
  for (const cell of reachable(b, foe, steps)) {
    foe.x = cell.x;
    foe.y = cell.y;
    const ranked = foe.attacks
      .flatMap((attack) => aims(b, foe, attack).map((aim) => ({ attack, aim })))
      .map((intent) => ({ intent, score: worth(b, foe, intent, expected) }))
      .filter(({ score }) => score > 0)
      .sort((one, two) => two.score - one.score);
    const chosen = ranked.filter(({ intent }, i) => ranked.findIndex((other) => other.intent.attack === intent.attack) === i).slice(0, (info.strikes ?? 1) + (info.fury && foe.hp * 2 <= foe.maxHp ? 1 : 0))
      // Whatever moves it comes last, or the other attack would land somewhere else than it showed.
      .sort((one, two) => Number(attackOf(foe, one.intent.attack).shape === 'charge') - Number(attackOf(foe, two.intent.attack).shape === 'charge'));
    if (chosen.length === 0) continue;
    // They like the dark, keep out of fire and do not walk farther than they need to.
    const dark = cellsOf(foe).every((own) => light[at(b, own)] === 0) ? 3 : 0;
    const burning = b.fire[at(b, cell)]! > 0 && !info.flies ? -8 : 0;
    // From the water it can bite and not be followed.
    const afloat = info.swims && terrain(b, cell) === 'water' ? 2 : 0;
    const score = chosen.reduce((sum, one) => sum + one.score, 0) + nearer(cell) + dark + burning + afloat - cell.path.length * 0.4 + random.range(0, 2.5);
    if (score > best.score) best = { score, path: cell.path, intents: chosen.map(({ intent }) => intent) };
  }
  foe.x = home.x;
  foe.y = home.y;
  if (best.intents.length > 0) {
    // In its second half a great creature strikes all around, whether or not anybody stands there: the empty ring is part of the threat.
    if (info.fury && foe.hp * 2 <= foe.maxHp) {
      const more = foe.attacks.filter((id) => ['ring', 'around'].includes(attackOf(foe, id).shape) && !best.intents.some(({ attack }) => attack === id));
      best.intents = [...best.intents, ...more.flatMap((attack) => aims(b, foe, attack).slice(0, 1).map((aim) => ({ attack, aim })))];
    }
    return best;
  }

  // Nothing to attack yet: come closer.
  const others = info.mends ? b.units.filter((unit) => unit.side === 'foe' && unit !== foe && !FOES[unit.kind as FoeKind].mends) : [];
  // Whoever is hurt first, or else anybody it can stay behind.
  const patients = others.some((unit) => unit.hp < unit.maxHp) ? others.filter((unit) => unit.hp < unit.maxHp) : others;
  const goals = patients.length > 0 ? patients : info.hatesLight && b.props.some((prop) => prop.kind === 'lamp' && prop.lit) ? b.props.filter((prop) => prop.kind === 'lamp' && prop.lit) : ward && besieges(foe) ? [ward] : b.units.filter((unit) => unit.side === 'crew');
  const far = distances(b, foe, goals.map(({ x, y }) => ({ x, y })));
  // Nobody can be reached on foot: stand as near as possible.
  if (far[at(b, foe)] === Infinity) for (let i = 0; i < far.length; i++) far[i] = Math.min(...goals.map((goal) => spread(goal, cellOf(b, i))));
  // Whoever mends stays out of reach of people, as far as the patients let it.
  const shy = (cell: Cell): number => (info.mends ? b.units.filter((unit) => unit.side === 'crew' && spread(unit, cell) <= 4).length * 1.5 : 0);
  // Close enough to mend is close enough.
  const left = (cell: Cell): number => (info.mends && patients.some((unit) => cellsOf(unit).some((own) => spread(own, cell) <= info.mends!.reach)) ? 0 : far[at(b, cell)]!);
  let near = { score: left(foe) + shy(foe), path: [] as Cell[] };
  for (const cell of reachable(b, foe, steps)) {
    const burning = b.fire[at(b, cell)]! > 0 && !info.flies ? 3 : 0;
    const wet = terrain(b, cell) === 'brine' ? 0.2 : 0;
    const score = left(cell) + burning + wet + shy(cell) + random.range(0, 0.3);
    if (score < near.score) near = { score, path: cell.path };
  }
  return { path: near.path, intents: [] };
};
