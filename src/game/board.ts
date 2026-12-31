import { between, DIRS, same, spread, step, walk, type Cell, type Dir } from '../core/grid';
import { ATTACKS, type Attack, type AttackId } from './attacks';
import { FOES, type FoeKind, type WardKind } from './kinds';
import type { Aim, AidKind, Battle, Event, Prop, Terrain, Unit } from './state';

/** Questions about the board. Nothing here changes it. */

export type Ward = Prop & { kind: WardKind; hp: number; maxHp: number };

/** Ground that hurts whoever is pushed onto it, and that nobody walks onto. */
export const sharp = (kind: Terrain): boolean => kind === 'spikes' || kind === 'crystal';

export const LAMP_REACH = 5;
/** A shining crystal lights the cells around it, corners included. */
export const CRYSTAL_REACH = 2;
const LANTERN_REACH = 2;

export const inside = (b: Battle, { x, y }: Cell): boolean => x >= 0 && y >= 0 && x < b.w && y < b.h;
export const at = (b: Battle, { x, y }: Cell): number => y * b.w + x;
export const cellOf = (b: Battle, index: number): Cell => ({ x: index % b.w, y: Math.floor(index / b.w) });
export const terrain = (b: Battle, cell: Cell): Terrain => (inside(b, cell) ? b.terrain[at(b, cell)]! : 'wall');

export const cellsOf = (unit: Pick<Unit, 'x' | 'y' | 'size'>): Cell[] => {
  if (unit.size === 1) return [{ x: unit.x, y: unit.y }];
  return [0, 1].flatMap((dy) => [0, 1].map((dx) => ({ x: unit.x + dx, y: unit.y + dy })));
};

export const unitAt = (b: Battle, { x, y }: Cell): Unit | undefined => {
  for (const unit of b.units) if (x >= unit.x && y >= unit.y && x < unit.x + unit.size && y < unit.y + unit.size) return unit;
  return undefined;
};
export const unitById = (b: Battle, id: number): Unit | undefined => b.units.find((unit) => unit.id === id);
export const AIDS: Record<AidKind, true> = { medicine: true, basket: true, teapot: true };
export const AID = 3;
export const isAid = ({ kind }: Pick<Prop, 'kind'>): boolean => Object.hasOwn(AIDS, kind);
/** Something that stands in the way. Crates do not: people walk up and open them. */
export const blockAt = (b: Battle, cell: Cell): Prop | undefined => b.props.find((prop) => prop.kind !== 'crate' && !isAid(prop) && same(prop, cell));

/** The thing to guard, if there is one. */
export const wardOf = (b: Pick<Battle, 'props'>): Ward | undefined => b.props.find((prop): prop is Ward => prop.hp !== undefined);

export const flies = (unit: Unit): boolean => unit.side === 'foe' && Boolean(FOES[unit.kind as FoeKind].flies);
export const swims = (unit: Unit): boolean => unit.side === 'foe' && Boolean(FOES[unit.kind as FoeKind].swims);
export const heavy = (unit: Unit): boolean => unit.side === 'foe' && Boolean(FOES[unit.kind as FoeKind].heavy);

export const attackOf = (unit: Unit, id: AttackId): Attack => ({ ...ATTACKS[id], ...unit.mods[id] });

const solid = (kind: Terrain): boolean => kind === 'wall' || kind === 'rubble';

/** Can this unit walk here, as far as the ground is concerned? */
export const walkable = (b: Battle, unit: Unit, cell: Cell): boolean => {
  const kind = terrain(b, cell);
  if (solid(kind) || blockAt(b, cell)) return false;
  // No creature is fool enough to step onto a raft. It has to be thrown there, or to run too far.
  return flies(unit) || (kind === 'water' ? swims(unit) : kind === 'raft' ? unit.side === 'crew' : !sharp(kind));
};

const fits = (b: Battle, unit: Unit, cell: Cell): boolean =>
  cellsOf({ ...cell, size: unit.size }).every((own) => {
    const other = unitAt(b, own);
    return walkable(b, unit, own) && (!other || other.id === unit.id);
  });

export interface Reach extends Cell {
  path: Cell[];
}

/** How far a unit walks now. On the hardest setting whoever has struck has one step left, or striking and walking out of danger would answer everything. */
export const stride = (b: Battle, unit: Unit): number => (b.grim && unit.side === 'crew' && unit.acted ? 1 : unit.move);

/** Where a unit can walk. People step past friends but cannot stop on them. */
export const reachable = (b: Battle, unit: Unit, steps = stride(b, unit)): Reach[] => {
  const seen = new Map<number, Reach>([[at(b, unit), { x: unit.x, y: unit.y, path: [] }]]);
  let edge = [...seen.values()];
  for (let i = 0; i < steps; i++) {
    const next: Reach[] = [];
    for (const from of edge) {
      for (const dir of DIRS) {
        const to = step(from, dir);
        if (!inside(b, to) || seen.has(at(b, to))) continue;
        const other = unitAt(b, to);
        const passes = unit.size === 1 && other?.side === unit.side && walkable(b, unit, to);
        if (!passes && !fits(b, unit, to)) continue;
        const reach = { ...to, path: [...from.path, to] };
        seen.set(at(b, to), reach);
        next.push(reach);
      }
    }
    edge = next;
  }
  return [...seen.values()].filter((cell) => fits(b, unit, cell));
};

/** Steps from every cell to the nearest target, for creatures that are too far away to attack. */
export const distances = (b: Battle, unit: Unit, targets: Cell[]): number[] => {
  const far = Array<number>(b.terrain.length).fill(Infinity);
  // A big creature is there as soon as any part of it is.
  let edge = targets.flatMap((cell) => cellsOf({ x: cell.x + 1 - unit.size, y: cell.y + 1 - unit.size, size: unit.size })).filter((cell) => inside(b, cell));
  for (const cell of edge) far[at(b, cell)] = 0;
  while (edge.length > 0) {
    const next: Cell[] = [];
    for (const from of edge) {
      for (const dir of DIRS) {
        const to = step(from, dir);
        if (!inside(b, to) || !cellsOf({ ...to, size: unit.size }).every((own) => walkable(b, unit, own)) || far[at(b, to)]! <= far[at(b, from)]! + 1) continue;
        far[at(b, to)] = far[at(b, from)]! + 1;
        next.push(to);
      }
    }
    edge = next;
  }
  return far;
};

const sees = (b: Battle, from: Cell, to: Cell): boolean =>
  (Math.abs(from.x - to.x) <= 1 && Math.abs(from.y - to.y) <= 1) || between(from, to).every((cell) => terrain(b, cell) !== 'wall');

/** 1 for every lit cell. */
export const lightOf = (b: Battle): number[] => lights(b).light;

/** The crystals that shine: lamps, flares and fire wake them, and they pass the light on to each other. A lantern is too weak for that. */
export const shining = (b: Battle): number[] => lights(b).crystals;

/** Both at once, for whoever needs both. */
export const lights = (b: Battle): { light: number[]; crystals: number[] } => {
  const light = Array<number>(b.terrain.length).fill(0);
  const crystals: number[] = [];
  const shine = (from: Cell, reach: number): void => {
    const far = Math.floor(Math.sqrt(reach));
    for (let y = Math.max(0, from.y - far); y <= Math.min(b.h - 1, from.y + far); y++) {
      for (let x = Math.max(0, from.x - far); x <= Math.min(b.w - 1, from.x + far); x++) {
        const i = y * b.w + x;
        if (light[i] !== 0) continue;
        const [dx, dy] = [x - from.x, y - from.y];
        if (dx * dx + dy * dy <= reach && sees(b, from, { x, y })) light[i] = 1;
      }
    }
  };
  for (const prop of b.props) if (prop.kind === 'lamp' && prop.lit) shine(prop, LAMP_REACH);
  /** Those among the lit cells begin to shine, and then the ones they reach. */
  const wake = (): void => {
    for (let found = true; found;) {
      found = false;
      b.terrain.forEach((kind, i) => {
        if (kind !== 'crystal' || light[i] === 0 || crystals.includes(i)) return;
        crystals.push(i);
        shine(cellOf(b, i), CRYSTAL_REACH);
        found = true;
      });
    }
  };
  const hidden = (i: number): boolean => b.units.some((unit) => unit.side === 'foe' && spread(unit, cellOf(b, i)) <= (FOES[unit.kind as FoeKind].murk ?? -1));
  if (b.terrain.includes('crystal')) {
    for (const glow of b.glows) shine(glow, 0);
    b.fire.forEach((turns, i) => turns > 0 && shine(cellOf(b, i), 1));
    wake();
  }
  for (const unit of b.units) if (unit.side === 'crew') shine(unit, LANTERN_REACH);
  // It swallows what comes from afar. What burns right there it cannot swallow.
  for (const unit of b.units) {
    const murk = unit.side === 'foe' ? FOES[unit.kind as FoeKind].murk : undefined;
    if (murk) for (let i = 0; i < light.length; i++) if (spread(unit, cellOf(b, i)) <= murk) light[i] = 0;
  }
  for (const glow of b.glows) shine(glow, 0);
  b.fire.forEach((turns, i) => {
    if (turns > 0) shine(cellOf(b, i), 1);
  });
  return { light, crystals: crystals.filter((i) => !hidden(i)) };
};

export const isLit = (b: Battle, unit: Unit, light = lightOf(b)): boolean => cellsOf(unit).some((cell) => light[at(b, cell)] === 1);

/** The sea takes a row. Everything that is wet after that is its work. */
export const floods = (event: Event): boolean => event.t === 'terrain' && event.terrain === 'water' && !event.raft;

export interface Hit extends Cell {
  /** The way things on this cell are pushed. */
  dir: Dir;
}

const front = (unit: Unit, dir: Dir): Cell[] => cellsOf(unit).filter((cell) => !cellsOf(unit).some((own) => same(own, step(cell, dir))));

const chebyshev = (unit: Unit, cell: Cell): number => Math.min(...cellsOf(unit).map((own) => Math.max(Math.abs(own.x - cell.x), Math.abs(own.y - cell.y))));

const away = (unit: Unit, cell: Cell): Dir => {
  const half = (unit.size - 1) / 2;
  const dx = cell.x - unit.x - half;
  const dy = cell.y - unit.y - half;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3;
  return dy > 0 ? 2 : 0;
};

/** What stops a shot. */
const stops = (b: Battle, cell: Cell): boolean => Boolean(unitAt(b, cell) ?? blockAt(b, cell));

/** Cells covered by an attack made from where the unit stands now. */
export const covered = (b: Battle, unit: Unit, attack: Attack, aim: Aim): Hit[] => {
  const hits: Hit[] = [];
  const add = (cell: Cell, dir: Dir): void => {
    if (terrain(b, cell) !== 'wall' && !hits.some((hit) => same(hit, cell))) hits.push({ ...cell, dir });
  };
  const everywhere = (distance: number): void => {
    for (let i = 0; i < b.terrain.length; i++) {
      const cell = cellOf(b, i);
      if (chebyshev(unit, cell) === distance) add(cell, away(unit, cell));
    }
  };
  if (attack.shape === 'around') everywhere(1);
  if (attack.shape === 'ring') everywhere(attack.range);
  if ('dx' in aim) {
    if (attack.shape !== 'lob') return hits;
    const target = { x: unit.x + aim.dx, y: unit.y + aim.dy };
    add(target, away(unit, target));
    if (attack.splash) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) add({ x: target.x + dx, y: target.y + dy }, away({ ...unit, ...target, size: 1 }, { x: target.x + dx, y: target.y + dy }));
    }
    return hits;
  }
  if ('who' in aim) {
    const prey = unitById(b, aim.who);
    if (attack.shape !== 'hunt' || !prey || walk(unit, prey) > attack.range) return hits;
    const dir = away(unit, prey);
    for (const cell of [...between(unit, prey), prey]) {
      if (terrain(b, cell) === 'wall') break;
      add({ x: cell.x, y: cell.y }, dir);
      if (stops(b, cell)) break;
    }
    return hits;
  }
  const { dir } = aim;
  const row = front(unit, dir).map((cell) => step(cell, dir));
  if (attack.shape === 'touch' || attack.shape === 'sweep') row.forEach((cell) => add(cell, dir));
  if (attack.shape === 'sweep') {
    const side = ((dir + 1) % 4) as Dir;
    const other = ((dir + 3) % 4) as Dir;
    for (const cell of [...row]) {
      add(step(cell, side), dir);
      add(step(cell, other), dir);
    }
  }
  if (attack.shape === 'charge') {
    // A big one stops as soon as any part of it is stopped.
    const free = (cell: Cell): boolean => ['floor', 'brine', 'exit', 'raft'].includes(terrain(b, cell)) || (attack.breaks === true && terrain(b, cell) === 'rubble');
    for (let i = 0; i < attack.range; i++) {
      const cells = row.map((start) => step(start, dir, i));
      if (!cells.every(free)) break;
      cells.forEach((cell) => add(cell, dir));
      // On a raft it ends in any case.
      if (cells.some((cell) => stops(b, cell) || terrain(b, cell) === 'raft')) break;
    }
  }
  if (attack.shape === 'line' || attack.shape === 'beam') {
    for (const start of row) {
      for (let i = 0; i < attack.range; i++) {
        const cell = step(start, dir, i);
        if (terrain(b, cell) === 'wall') break;
        add(cell, dir);
        if (attack.shape !== 'beam' && stops(b, cell)) break;
      }
    }
  }
  return hits;
};

/** The cells where the attack really lands: a shot flies over empty cells and hits only the last one, a big creature that runs hits the last row. */
export const struck = (attack: Attack, hits: Hit[]): Hit[] => {
  if (attack.shape !== 'line' && attack.shape !== 'charge' && attack.shape !== 'hunt') return hits;
  const last = hits.at(-1);
  if (attack.shape !== 'charge' || !last) return hits.slice(-1);
  return hits.filter((hit) => (last.dir % 2 === 0 ? hit.y === last.y : hit.x === last.x));
};

export interface Target extends Cell {
  aim: Aim;
}

/** Would something standing here for good cut off a part of the place? A lamp must not lock away a crate, another lamp or the way out. */
export const closes = (b: Battle, unit: Unit, cell: Cell): 'lamp' | 'way' | null => {
  const open = (to: Cell): boolean => walkable(b, unit, to);
  const seen = new Set<number>([at(b, cell)]);
  const around = DIRS.map((dir) => step(cell, dir));
  if (around.some((side) => blockAt(b, side)?.kind === 'lamp' && !DIRS.some((dir) => open(step(side, dir)) && !same(step(side, dir), cell)))) return 'lamp';
  const sides = around.filter(open);
  if (sides.length < 2) return null;
  const edge = [sides[0]!];
  seen.add(at(b, sides[0]!));
  for (const from of edge) {
    for (const dir of DIRS) {
      const to = step(from, dir);
      if (!open(to) || seen.has(at(b, to))) continue;
      seen.add(at(b, to));
      edge.push(to);
    }
  }
  return sides.some((side) => !seen.has(at(b, side))) ? 'way' : null;
};

/** Every cell a player may point at with this attack. */
export const targets = (b: Battle, unit: Unit, id: AttackId): Target[] => {
  const attack = attackOf(unit, id);
  if (attack.shape === 'lob') {
    const cells: Target[] = [];
    for (let i = 0; i < b.terrain.length; i++) {
      const cell = cellOf(b, i);
      const far = Math.abs(cell.x - unit.x) + Math.abs(cell.y - unit.y);
      if (far > 0 && far <= attack.range && terrain(b, cell) !== 'wall') cells.push({ ...cell, aim: { dx: cell.x - unit.x, dy: cell.y - unit.y } });
    }
    return cells;
  }
  if (attack.shape === 'around' || attack.shape === 'ring') {
    return covered(b, unit, attack, { dir: 0 }).map(({ x, y }) => ({ x, y, aim: { dir: 0 } }));
  }
  const cells = DIRS.flatMap((dir) => covered(b, unit, attack, { dir }).map(({ x, y }): Target => ({ x, y, aim: { dir } })));
  if (attack.heal) return [...cells, { x: unit.x, y: unit.y, aim: { dx: 0, dy: 0 } }].filter((cell) => {
    const friend = unitAt(b, cell);
    return friend?.side === 'crew' && friend.hp < friend.maxHp;
  });
  if (attack.lamp || attack.keg) return cells.filter((cell) => ['floor', 'brine'].includes(terrain(b, cell)) && !unitAt(b, cell) && !b.props.some((prop) => same(prop, cell)) && !closes(b, unit, cell));
  return cells;
};

/** The lamps of a mission in which all of them have to burn. */
export const goalLamps = (b: Pick<Battle, 'props'>): Prop[] => b.props.filter(({ kind, own }) => kind === 'lamp' && !own);
const beside = (one: Cell, two: Cell): boolean => Math.abs(one.x - two.x) + Math.abs(one.y - two.y) === 1;
/** Lamps next to a person that could be lit. */
export const lampsBy = (b: Battle, unit: Unit): Prop[] => b.props.filter((prop) => prop.kind === 'lamp' && !prop.lit && beside(prop, unit));
/** A pump next to a person that nobody has worked yet. */
export const pumpBy = (b: Battle, unit: Unit): Prop | undefined => b.props.find((prop) => prop.kind === 'pump' && prop.worked === undefined && beside(prop, unit));
