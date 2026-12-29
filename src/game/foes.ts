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

/** With everything that blows up there. */
const spreading = (b: Battle, cells: Iterable<number>): Set<number> => {
  const found = new Set(cells);
  let bangs = [...b.props.filter(({ kind }) => kind === 'barrel'), ...b.units.filter(({ kind, side }) => side === 'foe' && FOES[kind as FoeKind].bursts)];
  for (let next = bangs.filter((one) => found.has(at(b, one))); next.length > 0; next = bangs.filter((one) => found.has(at(b, one)))) {
    bangs = bangs.filter((one) => !next.includes(one));
    b.terrain.forEach((_, i) => next.some((one) => spread(cellOf(b, i), one) <= 2) && found.add(i));
  }
  return found;
};

/** Every cell that is struck when the turn ends, wherever people go until then. What goes after one person has no cells of its own. */
const danger = (b: Battle): Set<number> => {
  const found: Cell[] = [];
  const alone: Battle = { ...b, units: b.units.filter(({ side }) => side === 'foe') };
  for (const foe of alone.units) for (const { attack: id, aim } of foe.intents) {
    const attack = attackOf(foe, id);
    if (attack.shape === 'hunt') continue;
    // Whoever is in the way of a shot is hit, wherever that is. Nobody has to be there now.
    const way = covered(alone, foe, attack, aim);
    found.push(...(attack.shape === 'line' || attack.shape === 'charge' ? way : struck(attack, way)));
  }
  return spreading(b, found.map((cell) => at(b, cell)));
};

/** A cell for everybody out of those they can get to, and not the same one for two. */
const seats = (ways: readonly (readonly number[])[], taken: readonly number[] = []): readonly number[] | null => {
  if (taken.length === ways.length) return taken;
  for (const cell of ways[taken.length]!) {
    const found = taken.includes(cell) ? null : seats(ways, [...taken, cell]);
    if (found) return found;
  }
  return null;
};

/** So many places are tried for it, the best first. */
const TRIES = 6;

/**
 * One more blow of a great creature in its second half. It falls where it leaves the least room to stand, but everybody who can still
 * walk keeps a cell to go to, all of them at the same time, where they lose nothing: without that the blow does not come. `holds`: neither
 * fire nor sea takes this cell. `well`: with everybody standing there, the turn ends without harm. It comes in every second turn: in every one
 * it costs whoever does not look at the board far more missions, and whoever does look no more health.
 */
export const encore = (b: Battle, foe: Unit, holds: (cell: Cell) => boolean, well: (then: Battle) => boolean): Intent | null => {
  const { encore: attack } = FOES[foe.kind as FoeKind];
  if (!attack || foe.hp * 2 > foe.maxHp || b.turn % 2 > 0) return null;
  const crew = b.units.filter(({ side }) => side === 'crew');
  const before = danger(b);
  // What goes after one person is in the way of some cells and not of others.
  const chased = (unit: Unit, to: Cell): boolean => {
    const there: Battle = { ...b, units: b.units.map((one) => (one === unit ? { ...unit, x: to.x, y: to.y } : one)) };
    return b.units.some((one) => one.intents.some(({ attack: id, aim }) => 'who' in aim && aim.who === unit.id && struck(attackOf(one, id), covered(there, one, attackOf(one, id), aim)).some((cell) => cell.x === to.x && cell.y === to.y)));
  };
  const ways = crew.filter(({ held }) => !held)
    .map((unit) => ({ unit, cells: reachable(b, unit, unit.move).filter((cell) => !before.has(at(b, cell)) && holds(cell) && !b.marks.some((mark) => mark.x === cell.x && mark.y === cell.y) && !chased(unit, cell)).map((cell) => at(b, cell)) }))
    .sort((one, two) => one.cells.length - two.cells.length);
  const all: { score: number; intent: Intent; left: number[][] }[] = [];
  for (let i = 0; i < b.terrain.length; i++) {
    const cell = cellOf(b, i);
    if (terrain(b, cell) === 'wall' || spread(cell, foe) > attackOf(foe, attack).range ** 2) continue;
    const intent: Intent = { attack, aim: { dx: cell.x - foe.x, dy: cell.y - foe.y } };
    const cells = spreading(b, covered(b, foe, attackOf(foe, attack), intent.aim).map((hit) => at(b, hit)));
    // Barrels are what the crew has against it. This blow does not take them away.
    if (b.props.some((prop) => prop.kind === 'barrel' && cells.has(at(b, prop)))) continue;
    const score = ways.reduce((sum, way) => sum + way.cells.filter((one) => cells.has(one)).length, 0) + crew.filter((one) => cells.has(at(b, one)) && !before.has(at(b, one))).length * 3
      // It cannot bear lamps.
      + b.props.filter((prop) => prop.kind === 'lamp' && prop.lit && cells.has(at(b, prop)) && !before.has(at(b, prop))).length * 4;
    if (score > 0) all.push({ score, intent, left: ways.map((way) => way.cells.filter((one) => !cells.has(one))) });
  }
  /** The board with these people where they would be safe from all of it. */
  const saved = (taken: readonly number[], intent: Intent, who = ways): Battle => ({ ...b, units: [
    ...b.units.filter(({ side }) => side === 'foe').map((one) => (one === foe ? { ...foe, intents: [intent, ...foe.intents] } : one)),
    ...who.map((way) => ({ ...way.unit, ...cellOf(b, taken[ways.indexOf(way)]!) })),
  ] });
  let tried = 0;
  for (const { intent, left } of all.sort((one, two) => two.score - one.score)) {
    const taken = seats(left);
    if (!taken) continue;
    // Nobody is safe only because a friend stops something.
    if (well(saved(taken, intent)) && ways.every((way) => well(saved(taken, intent, [way])))) return intent;
    tried += 1;
    if (tried === TRIES) break;
  }
  return null;
};
