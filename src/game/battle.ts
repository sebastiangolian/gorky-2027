import { DIRS, opposite, same, spread, step, towards, walk, type Cell, type Dir } from '../core/grid';
import { Random } from '../core/random';
import { ATTACKS, type AttackId } from './attacks';
import { AID, at, attackOf, blockAt, cellOf, cellsOf, covered, CRYSTAL_REACH, distances, flies, goalLamps, heavy, type Hit, inside, isAid, isLit, lampsBy, lightOf, lights, pumpBy, reachable, sharp, shining, struck, swims, targets, terrain, unitAt, unitById, walkable, wardOf } from './board';
import { judge } from './dares';
import { fallsIn } from './falls';
import { encore, plan } from './foes';
import { isQuiet, offer, receive, type GiftId } from './gifts';
import { CREW, FOES, type CrewKind, type FoeKind } from './kinds';
import { TIDE, waveFor } from './watch';
import type { Aim, Battle, Cause, Command, Event, Heel, Prop, Unit } from './state';

const SPIKE_DAMAGE = 2;
const BLAST_DAMAGE = 2;
const ROLL_DAMAGE = 2;
/** What the rising sea takes from people. Over a wall or a thing it is one more. */
export const SEA_DAMAGE = 2;
/** What a barrel does to the drill that runs into it, or to what hangs on the side of a ship, on top of the explosion. */
const JAM_DAMAGE = 6;
const FOE_LIMIT = 9;

/** What a barrel has come to rest against on a tilting deck: somebody, a thing, or the ground itself. */
export type Stop = { unit: Unit } | { prop: Prop } | { ground: 'wall' | 'rubble' };

const copyUnit = (unit: Unit): Unit => ({ ...unit, charges: { ...unit.charges }, intents: [...unit.intents] });

/** A copy that can be played on. Whatever the rules never change in place is shared with the original. */
const copy = (b: Battle): Battle => ({
  ...b, terrain: [...b.terrain], fire: [...b.fire], units: b.units.map(copyUnit), props: b.props.map((prop) => ({ ...prop })), glows: [...b.glows], marks: [...b.marks], fallen: [...b.fallen],
});

/** Runs commands on a copy of the battle and writes down what happened, for the screen to show. */
class Turn {
  readonly events: Event[] = [];
  /** Barrels that stopped before they got anywhere, and at what. It is no event: nobody has to see it, but whoever asks can be told. */
  readonly stops = new Map<number, Stop>();
  private light: number[];
  private crystals: readonly number[];
  /** Was there anybody to beat when this began? */
  private readonly met: boolean;

  constructor(readonly b: Battle) {
    this.met = b.marks.length > 0 || b.units.some(({ side }) => side === 'foe');
    ({ light: this.light, crystals: this.crystals } = lights(b));
  }

  /** Events keep what they say even when the battle goes on changing. */
  private say(event: Event): void {
    if (event.t === 'fire') this.events.push({ ...event, fire: [...event.fire] });
    else if (event.t === 'marks') this.events.push({ ...event, marks: [...event.marks] });
    else if (event.t === 'prop') this.events.push({ ...event, prop: { ...event.prop } });
    else if (event.t === 'emerge') this.events.push({ ...event, unit: copyUnit(event.unit) });
    else this.events.push(event);
  }

  /** Light changes with every step, so it is worked out again after each change. */
  private relight(): void {
    const light = lightOf(this.b);
    if (light.some((value, i) => value !== this.light[i])) this.say({ t: 'light', light });
    this.light = light;
    this.flash();
  }

  /** Creatures cannot bear it when crystals next to them begin to shine. */
  private flash(): void {
    if (!this.b.terrain.includes('crystal')) return;
    const now = shining(this.b);
    const fresh = now.filter((i) => !this.crystals.includes(i)).map((i) => cellOf(this.b, i));
    this.crystals = now;
    if (fresh.length === 0) return;
    this.say({ t: 'flash', cells: fresh });
    const near = this.b.units.filter((unit) => unit.side === 'foe' && cellsOf(unit).some((own) => fresh.some((cell) => spread(own, cell) <= CRYSTAL_REACH)));
    for (const unit of near) this.hurt(unit, 1, true, 'crystal');
  }

  move(unit: Unit, path: Cell[]): void {
    if (path.length === 0) return;
    const end = path.at(-1)!;
    const before = path.at(-2) ?? { x: unit.x, y: unit.y };
    unit.facing = DIRS.find((dir) => same(step(before, dir), end)) ?? unit.facing;
    unit.x = end.x;
    unit.y = end.y;
    this.say({ t: 'move', id: unit.id, path });
    if (unit.side === 'crew') this.open(unit);
    this.relight();
  }

  private open(unit: Unit): void {
    this.mend(unit);
    const crate = this.b.props.find((prop) => prop.kind === 'crate' && same(prop, unit));
    if (!crate) return;
    this.b.props.splice(this.b.props.indexOf(crate), 1);
    this.b.salvage += 1;
    this.b.crates += 1;
    const filled = unit.attacks.filter((id) => (unit.charges[id] ?? 0) < (attackOf(unit, id).charges ?? 0));
    for (const id of filled) unit.charges[id] = (unit.charges[id] ?? 0) + 1;
    this.say({ t: 'pickup', id: unit.id, prop: crate.id, filled });
    if (this.b.goal.kind === 'watch' && unit.hp < unit.maxHp) {
      // Nobody rests during the watch, so crates hold bandages too.
      const amount = Math.min(2, unit.maxHp - unit.hp);
      unit.hp += amount;
      this.say({ t: 'heal', id: unit.id, amount, hp: unit.hp });
    }
  }

  /** Bandages and the like are for whoever is hurt. Whoever is well leaves them where they are. */
  private mend(unit: Unit): void {
    const aid = unit.hp < unit.maxHp ? this.b.props.find((prop) => isAid(prop) && same(prop, unit)) : undefined;
    if (!aid) return;
    this.b.props.splice(this.b.props.indexOf(aid), 1);
    this.say({ t: 'gone', id: aid.id });
    const amount = Math.min(AID, unit.maxHp - unit.hp);
    unit.hp += amount;
    this.say({ t: 'heal', id: unit.id, amount, hp: unit.hp });
  }

  /** Damage to one unit. Creatures in the dark have a hard crust, which halves it. */
  private hurt(unit: Unit, damage: number, blunt = false, cause?: Cause): void {
    if (damage <= 0 || unit.hp <= 0) return;
    // One is as little as there is: that is not halved, and nobody should be told that it was.
    const dark = damage > 1 && !blunt && unit.side === 'foe' && !isLit(this.b, unit, this.light);
    const amount = Math.min(unit.hp, dark ? Math.ceil(damage / 2) : damage);
    unit.hp -= amount;
    this.say({ t: 'hurt', id: unit.id, amount, hp: unit.hp, dark, ...(cause ? { cause } : {}) });
    const half = (hp: number): boolean => hp * 2 <= unit.maxHp;
    if (unit.side === 'foe' && FOES[unit.kind as FoeKind].douses && half(unit.hp) && !half(unit.hp + amount)) for (const prop of this.b.props.filter(({ kind }) => kind === 'lamp')) this.strikeProp(prop, true, 0);
    if (unit.hp <= 0) this.die(unit, false);
  }

  /** `spent` is for a creature that has just blown itself up: it does not do so twice. */
  private die(unit: Unit, drowned: boolean, spent = false): void {
    unit.hp = 0;
    if (!this.b.units.includes(unit)) return;
    this.b.units.splice(this.b.units.indexOf(unit), 1);
    this.say({ t: 'die', id: unit.id, drowned });
    if (unit.side === 'foe' && this.b.goal.kind === 'watch') this.b.beaten = (this.b.beaten ?? 0) + 1;
    if (unit.side === 'crew') this.b.fallen.push(unit.kind as CrewKind);
    else if (FOES[unit.kind as FoeKind].bursts && !drowned && !spent) this.blast(unit, 0);
    else if (FOES[unit.kind as FoeKind].splits && !drowned) this.split(unit);
    this.relight();
  }

  /** The small ones crawl out where it stood and next to it. They attack from the next turn on. */
  private split(unit: Unit): void {
    const { b } = this;
    const { kind, count } = FOES[unit.kind as FoeKind].splits!;
    const free = [{ x: unit.x, y: unit.y }, ...DIRS.map((dir) => step(unit, dir))].filter((cell) => ['floor', 'brine', 'exit'].includes(terrain(b, cell)) && !unitAt(b, cell) && !blockAt(b, cell));
    for (const cell of free.slice(0, count)) {
      const small = createFoe(b, kind, cell);
      b.units.push(small);
      this.say({ t: 'emerge', unit: small });
    }
  }

  private ignite(cell: Cell, turns: number): boolean {
    if (!inside(this.b, cell) || !['floor', 'exit', 'spikes', 'crystal'].includes(terrain(this.b, cell))) return false;
    this.b.fire[at(this.b, cell)] = Math.max(this.b.fire[at(this.b, cell)]!, turns);
    return true;
  }

  private blast(centre: Cell, fire: number): void {
    this.say({ t: 'boom', at: { x: centre.x, y: centre.y }, ...(fire > 0 ? {} : { thorns: true }) });
    if (fire > 0) {
      for (const cell of [centre, ...DIRS.map((dir) => step(centre, dir))]) this.ignite(cell, fire);
      this.say({ t: 'fire', fire: this.b.fire });
      this.relight();
    }
    const near = (cell: Cell): boolean => spread(cell, centre) <= 2;
    for (const unit of [...this.b.units]) if (cellsOf(unit).some(near)) this.hurt(unit, BLAST_DAMAGE, false, 'explosion');
    for (const prop of this.b.props.filter(near)) this.strikeProp(prop, true, BLAST_DAMAGE);
  }

  private strikeProp(prop: Prop, snuffs: boolean, damage: number): void {
    if (!this.b.props.includes(prop)) return;
    if (prop.hp !== undefined) {
      if (prop.hp === 0 || damage <= 0) return;
      prop.hp = Math.max(0, prop.hp - damage);
      this.say({ t: 'prop', prop });
    } else if (prop.kind === 'barrel') {
      this.b.props.splice(this.b.props.indexOf(prop), 1);
      this.say({ t: 'gone', id: prop.id });
      this.blast(prop, 2);
    } else if (prop.kind === 'lamp' && prop.lit && snuffs) {
      prop.lit = false;
      this.say({ t: 'prop', prop });
      this.relight();
    }
  }

  private push(unit: Unit, dir: Dir, times: number, drag = false): void {
    if (heavy(unit)) return;
    for (let i = 0; i < times && unit.hp > 0; i++) {
      const to = step(unit, dir);
      const kind = terrain(this.b, to);
      const other = unitAt(this.b, to);
      const prop = blockAt(this.b, to);
      if (kind === 'wall' || kind === 'rubble' || other || prop) {
        // Dragged things stop next to whoever drags them. That is not a collision.
        if (drag && other) return;
        this.say({ t: 'bump', id: unit.id, dir, ...(other ? { into: other.id } : {}) });
        this.hurt(unit, 1, true, 'crash');
        if (other) this.hurt(other, 1, true, 'crash');
        // Something to guard takes no harm from it: it makes a good anvil.
        if (prop) this.strikeProp(prop, unit.side === 'foe', 0);
        return;
      }
      const from = { x: unit.x, y: unit.y };
      unit.x = to.x;
      unit.y = to.y;
      this.say({ t: 'push', id: unit.id, to, drag });
      if (kind === 'water' && !flies(unit) && !swims(unit)) {
        this.say({ t: 'splash', id: unit.id, at: to });
        if (unit.side === 'foe') {
          this.die(unit, true);
          return;
        }
        // The crew are roped together: whoever falls in is hauled out, cold and hurt.
        unit.x = from.x;
        unit.y = from.y;
        this.say({ t: 'push', id: unit.id, to: from, drag: true });
        this.hurt(unit, 2, false, 'water');
        return;
      }
      if (this.founder(unit)) return;
      this.relight();
      if (sharp(kind) && !flies(unit)) this.hurt(unit, SPIKE_DAMAGE, true, kind === 'crystal' ? 'crystal' : 'spikes');
      if (unit.side === 'crew' && unit.hp > 0) this.open(unit);
    }
  }

  /** A raft goes down with any creature that comes onto it, however heavy. It carries people, and what flies does not touch it. */
  private founder(unit: Unit): boolean {
    const { b } = this;
    const cells = cellsOf(unit).filter((cell) => terrain(b, cell) === 'raft');
    if (unit.side === 'crew' || flies(unit) || cells.length === 0) return false;
    for (const cell of cells) b.terrain[at(b, cell)] = 'water';
    this.say({ t: 'terrain', cells, terrain: 'water', raft: true });
    if (swims(unit)) return false;
    this.say({ t: 'splash', id: unit.id, at: { x: unit.x, y: unit.y } });
    this.die(unit, true);
    return true;
  }

  /** Cells joined by brine, starting from any of the given ones. */
  private pool(cells: Cell[]): Cell[] {
    const pool = cells.filter((cell) => terrain(this.b, cell) === 'brine');
    for (const cell of pool) {
      for (const dir of DIRS) {
        const next = step(cell, dir);
        if (terrain(this.b, next) === 'brine' && !pool.some((seen) => same(seen, next))) pool.push(next);
      }
    }
    return pool;
  }

  attack(unit: Unit, id: AttackId, aim: Aim): void {
    const { b } = this;
    const attack = attackOf(unit, id);
    const cells = covered(b, unit, attack, aim);
    const hits: Hit[] = struck(attack, cells);
    if ('dir' in aim && attack.shape !== 'around' && attack.shape !== 'ring') unit.facing = aim.dir;
    else if ('dx' in aim && (aim.dx || aim.dy)) unit.facing = Math.abs(aim.dx) > Math.abs(aim.dy) ? (aim.dx > 0 ? 1 : 3) : aim.dy > 0 ? 2 : 0;
    else if ('who' in aim && hits[0]) unit.facing = hits[0].dir;
    this.say({ t: 'attack', id: unit.id, attack: id, cells: cells.map(({ x, y }) => ({ x, y })), hits: hits.map(({ x, y }) => ({ x, y })), aim });

    if (attack.shape === 'charge' && 'dir' in aim) {
      const { dir } = aim;
      const broken = cells.filter((cell) => terrain(b, cell) === 'rubble').map(({ x, y }) => ({ x, y }));
      if (broken.length > 0) {
        for (const cell of broken) b.terrain[at(b, cell)] = 'floor';
        this.say({ t: 'terrain', cells: broken, terrain: 'floor' });
      }
      // Whole rows of free cells, one for every step.
      const stopped = cells.filter((cell) => unitAt(b, cell) || blockAt(b, cell)).map((cell) => (dir % 2 === 0 ? cell.y : cell.x));
      const rows = new Set(cells.map((cell) => (dir % 2 === 0 ? cell.y : cell.x)).filter((row) => !stopped.includes(row)));
      const from = { x: unit.x, y: unit.y };
      this.move(unit, Array.from({ length: rows.size }, (_, i) => step(from, dir, i + 1)));
      if (this.founder(unit)) return;
    }
    if (attack.light) {
      const middle = hits[0];
      const lit = attack.shape === 'lob' && middle ? [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: middle.x + dx, y: middle.y + dy }))) : hits;
      for (const { x, y } of lit) if (terrain(b, { x, y }) !== 'wall') b.glows.push({ x, y, turns: attack.light });
      this.relight();
    }
    if (attack.brine) {
      const wet = hits.filter((cell) => terrain(b, cell) === 'floor' && !blockAt(b, cell)).map(({ x, y }) => ({ x, y }));
      if (wet.length > 0) {
        for (const cell of wet) {
          b.terrain[at(b, cell)] = 'brine';
          b.fire[at(b, cell)] = 0;
        }
        this.say({ t: 'terrain', cells: wet, terrain: 'brine' });
        this.relight();
      }
    }
    if (attack.fire) {
      for (const cell of hits) this.ignite(cell, attack.fire);
      this.say({ t: 'fire', fire: b.fire });
      this.relight();
    }
    if ((attack.lamp || attack.keg) && hits[0]) {
      const thing: Prop = { id: b.nextId++, kind: attack.lamp ? 'lamp' : 'barrel', x: hits[0].x, y: hits[0].y, lit: Boolean(attack.lamp), ...(attack.lamp ? { own: true } : {}) };
      b.props.push(thing);
      this.say({ t: 'prop', prop: thing });
      this.relight();
      return;
    }
    if (attack.heal) {
      const friend = unitAt(b, hits[0] ?? unit) ?? unit;
      const amount = Math.min(attack.heal, friend.maxHp - friend.hp);
      friend.hp += amount;
      this.say({ t: 'heal', id: friend.id, amount, hp: friend.hp });
      return;
    }

    const struckUnits = new Map<Unit, Hit>();
    for (const hit of hits) {
      const other = unitAt(b, hit);
      if (other && other !== unit && !struckUnits.has(other)) struckUnits.set(other, hit);
    }
    const shocked = attack.shock ? this.pool(hits).map((cell) => unitAt(b, cell)).filter((other): other is Unit => Boolean(other) && other !== unit && !struckUnits.has(other!)) : [];
    // The farthest go first, so that a pushed row does not trip over itself.
    const order = [...struckUnits].sort(([, one], [, two]) => spread(two, unit) - spread(one, unit));
    for (const [other, hit] of order) {
      this.hurt(other, attack.damage, attack.blunt);
      if (other.hp <= 0) continue;
      if (attack.hold && other.side === 'crew') {
        if (!other.held) this.say({ t: 'held', id: other.id, by: unit.id });
        other.held = [...new Set([...(other.held ?? []), unit.id])];
      }
      if (attack.pull) this.push(other, opposite(hit.dir), Math.max(0, Math.abs(other.x - unit.x) + Math.abs(other.y - unit.y) - 1), true);
      else if (attack.push) this.push(other, hit.dir, attack.push);
    }
    for (const other of new Set(shocked)) this.hurt(other, attack.damage);
    const jams = attack.breaks === true && hits.some((hit) => blockAt(b, hit)?.kind === 'barrel');
    for (const hit of hits) {
      const prop = blockAt(b, hit);
      // The crew know better than to break their own lamps.
      if (prop && attack.damage > 0) this.strikeProp(prop, unit.side === 'foe', unit.side === 'foe' ? attack.damage : 0);
    }
    if (jams && unit.hp > 0) {
      this.hurt(unit, JAM_DAMAGE, true, 'explosion');
      if (unit.hp > 0) {
        unit.stuck = b.turn + 1;
        this.say({ t: 'stuck', id: unit.id });
      }
    }
    if (attack.last) this.die(unit, false, true);
  }

  kindle(unit: Unit, lamp: Prop): void {
    lamp.lit = true;
    unit.facing = DIRS.find((dir) => same(step(unit, dir), lamp)) ?? unit.facing;
    this.say({ t: 'prop', prop: lamp });
    this.relight();
  }

  /** The sea takes no row at the end of this turn. After that it goes on as before. */
  pump(unit: Unit, pump: Prop): void {
    this.b.flood = this.b.turn + 1;
    pump.worked = this.b.turn;
    unit.facing = DIRS.find((dir) => same(step(unit, dir), pump)) ?? unit.facing;
    this.say({ t: 'prop', prop: pump });
  }

  /** Nobody holds on to somebody they cannot reach any more, or from the bottom of the sea. Whoever is free can walk. */
  loosen(): void {
    for (const unit of this.b.units) {
      if (!unit.held) continue;
      const left = unit.held.filter((id) => {
        const holder = unitById(this.b, id);
        return holder && Math.abs(holder.x - unit.x) + Math.abs(holder.y - unit.y) === 1;
      });
      if (left.length > 0) {
        unit.held = left;
        continue;
      }
      delete unit.held;
      unit.moved = false;
      this.say({ t: 'held', id: unit.id, by: null });
    }
  }

  /** Nobody else is going to come up. */
  private get last(): boolean {
    return this.b.marks.length === 0 && Object.keys(this.b.waves).every((turn) => Number(turn) <= this.b.turn);
  }

  /** Is the mission over? */
  check(turnOver = false): void {
    const { b } = this;
    if (b.result !== 'playing') return;
    const crew = b.units.filter((unit) => unit.side === 'crew');
    const foes = b.units.filter((unit) => unit.side === 'foe');
    const { goal } = b;
    let won = false;
    if (goal.kind === 'clear') won = foes.length === 0 && this.last;
    if (goal.kind === 'riddle') won = foes.length === 0;
    if (goal.kind === 'exit') won = crew.every((unit) => terrain(b, unit) === 'exit');
    if (goal.kind === 'lamps') won = goalLamps(b).every(({ lit }) => lit);
    if (goal.kind === 'gather') won = !b.props.some((prop) => prop.kind === 'crate');
    if (goal.kind === 'hunt') won = !foes.some((unit) => unit.kind === goal.foe);
    if (goal.kind === 'survive') won = turnOver && b.turn >= goal.turns;
    const quiet = !won && this.met && crew.length > 0 && foes.length === 0 && this.last && this.finish(crew);
    won ||= quiet;
    if (crew.length === 0 || wardOf(b)?.hp === 0 || b.fallen.some((kind) => goal.kind === 'riddle' || CREW[kind].guest) || (goal.kind === 'riddle' && turnOver && !won)) b.result = 'lost';
    else if (won) {
      b.result = 'won';
      if (quiet || goal.kind === 'clear' || goal.kind === 'hunt' || goal.kind === 'lamps' || (goal.kind === 'survive' && foes.length === 0)) this.collect(crew);
    }
    if (b.result !== 'playing') this.say({ t: 'end', result: b.result, ...(quiet && b.result === 'won' ? { quiet } : {}) });
  }

  /** How far somebody would have to walk with nobody in the way. Nobody walks onto spikes, but whoever was thrown there can walk off. */
  private walk(unit: Unit, targets: Cell[], b = this.b): number {
    const far = distances({ ...b, units: [] }, unit, targets);
    return Math.min(far[at(b, unit)]!, ...DIRS.map((dir) => step(unit, dir)).filter((cell) => inside(b, cell)).map((cell) => far[at(b, cell)]! + 1));
  }

  /** Can they get there at all, with the sea behind them? It is taken to come every turn from now on. */
  private gets(unit: Unit, targets: Cell[]): boolean {
    const { b } = this;
    const goal = new Set(targets.map((cell) => at(b, cell)));
    let land: Battle = { ...b, units: [] };
    let here = [at(b, unit)];
    for (let turn = 0; turn < 30 && here.length > 0; turn++) {
      const seen = new Set(here);
      let edge = here;
      for (let i = 0; i < unit.move; i++) {
        edge = edge.flatMap((cell) => DIRS.map((dir) => step(cellOf(b, cell), dir)).filter((to) => inside(b, to) && walkable(land, unit, to) && !seen.has(at(b, to))).map((to) => { seen.add(at(b, to)); return at(b, to); }));
      }
      if ([...seen].some((cell) => goal.has(cell))) return true;
      const row = turn >= floodIn(b) ? floodRow(land) : null;
      if (row === null && seen.size === here.length) return false;
      if (row !== null) land = { ...land, terrain: land.terrain.map((kind, i) => (cellOf(b, i).y >= row && kind !== 'wall' ? 'water' as const : kind)) };
      here = [...seen].filter((cell) => row === null || cellOf(b, cell).y < row);
    }
    return false;
  }

  /** With nobody left to stop them, the last walk to a gate, a lamp or a chest is not worth a turn. Says whether they can do it, and lights the lamps. */
  private finish(crew: readonly Unit[]): boolean {
    const { b } = this;
    const near = (unit: Unit, cell: Cell): boolean => [cell, ...DIRS.map((dir) => step(cell, dir))].some((one) => inside(b, one) && this.gets(unit, [one]));
    if (b.goal.kind === 'exit') {
      const exits = b.terrain.flatMap((kind, i) => (kind === 'exit' ? [cellOf(b, i)] : []));
      return crew.every((unit) => this.gets(unit, exits));
    }
    if (b.goal.kind === 'gather') return b.props.filter(({ kind }) => kind === 'crate').every((prop) => crew.some((unit) => this.gets(unit, [prop])));
    if (b.goal.kind !== 'lamps') return false;
    const dark = goalLamps(b).filter(({ lit }) => !lit);
    if (!dark.every((lamp) => crew.some((unit) => near(unit, lamp)))) return false;
    for (const lamp of dark) {
      lamp.lit = true;
      this.say({ t: 'prop', prop: lamp });
    }
    this.relight();
    return true;
  }

  /** Nothing is left that could stop anybody, so the last blow does not cost the chests that are still shut. They have to be within walking distance. */
  private collect(crew: readonly Unit[]): void {
    const { b } = this;
    for (const prop of b.props.filter(({ kind }) => kind === 'crate')) {
      const [near] = crew.map((unit) => ({ unit, far: this.walk(unit, [prop]) })).filter(({ unit }) => this.gets(unit, [prop])).sort((one, two) => one.far - two.far);
      if (!near) continue;
      b.props.splice(b.props.indexOf(prop), 1);
      b.salvage += 1;
      b.crates += 1;
      this.say({ t: 'pickup', id: near.unit.id, prop: prop.id, fetched: true });
    }
  }

  /** The creatures' half of the turn: declared attacks land, the board changes, new attacks are declared. */
  /** `half`: only what has been announced, and not what the creatures plan after it. */
  end(half = false): void {
    const { b } = this;
    // Whoever falls in this half of the turn does not bring the sea any sooner than it was announced.
    const due = floodIn(b) === 0;
    // A flare that goes out in a moment has been there all turn: whoever stood in its light does not heal in the dark after it.
    const seen = new Set(b.units.filter((unit) => isLit(b, unit, this.light)).map(({ id }) => id));
    this.say({ t: 'phase', side: 'foe', turn: b.turn });
    for (const { id } of b.units.filter((unit) => unit.side === 'foe')) {
      const intents = unitById(b, id)?.intents ?? [];
      for (const intent of intents) {
        const foe = unitById(b, id);
        if (foe) this.attack(foe, intent.attack, intent.aim);
      }
      const foe = unitById(b, id);
      if (foe) {
        foe.intents = [];
        this.say({ t: 'intents', id, intents: [] });
      }
    }
    this.lean();
    if (heelIn(b).turns === 0) this.cross();
    this.burn();
    this.rise(due);
    this.check();
    if (b.result !== 'playing') return;
    this.emerge();
    this.depart();
    this.heal(seen);
    this.check(true);
    if (b.result !== 'playing') return;

    b.turn += 1;
    if (half) return;
    this.loosen();
    for (const foe of b.units.filter((unit) => unit.side === 'foe')) {
      const { path, intents } = foe.stuck === b.turn ? { path: [], intents: [] } : plan(b, foe, b.units.some(({ held }) => held?.includes(foe.id)) ? 0 : foe.move);
      this.move(foe, path);
      foe.intents = intents;
      const way = intents.map(({ aim }) => aim).find((aim) => 'dir' in aim);
      if (way && 'dir' in way) foe.facing = way.dir;
      const prey = intents.map(({ aim }) => aim).find((aim) => 'who' in aim);
      const seen = prey && 'who' in prey ? unitById(b, prey.who) : undefined;
      if (seen) foe.facing = towards(foe, seen);
      this.say({ t: 'intents', id: foe.id, intents });
    }
    if (b.goal.kind === 'watch') b.gifts = isQuiet(b.turn - 1) ? offer(b) : [];
    this.call();
    for (const foe of b.units.filter(({ fierce, stuck, intents }) => fierce && stuck !== b.turn && intents.length > 0)) {
      const more = encore(b, foe, (cell) => this.holds(cell), (then) => unhurt(then, dusk(then)));
      if (!more) continue;
      // Before the others: one that runs strikes last.
      foe.intents = [more, ...foe.intents];
      this.say({ t: 'intents', id: foe.id, intents: foe.intents });
    }
    for (const unit of b.units) {
      unit.moved = unit.held !== undefined;
      unit.acted = false;
    }
    this.say({ t: 'phase', side: 'crew', turn: b.turn });
  }

  /** Whoever ends the turn here is neither burned nor carried away by the sea or the tilting deck. */
  private holds(cell: Cell): boolean {
    const { b } = this;
    const { turns, dir } = heelIn(b);
    return b.fire[at(b, cell)]! === 0 && !(floodIn(b) === 0 && floodRow(b) === cell.y) && !(turns === 0 && terrain(b, step(cell, dir)) === 'water');
  }

  private burn(): void {
    const { b } = this;
    for (const unit of [...b.units]) if (!flies(unit) && cellsOf(unit).some((cell) => b.fire[at(b, cell)]! > 0)) this.hurt(unit, 1, true, 'fire');
    if (b.fire.some((turns) => turns > 0)) {
      b.fire = b.fire.map((turns) => Math.max(0, turns - 1));
      this.say({ t: 'fire', fire: b.fire });
    }
    b.glows = b.glows.map((glow) => ({ ...glow, turns: glow.turns - 1 })).filter(({ turns }) => turns > 0);
    this.relight();
  }

  /** The deck tilts: people and creatures slide one cell, and what is round rolls on. Whoever has something that stays put in the cell they would slide into stays where they are. */
  private lean(): void {
    const { b } = this;
    const { turns, dir } = heelIn(b);
    if (turns !== 0) return;
    this.say({ t: 'heel', dir });
    // The lowest first, so that a row slides together.
    const down = (thing: Cell): number => (dir === 1 ? -thing.x : thing.x);
    const loose = [...b.units.filter((unit) => !unit.grip && !flies(unit) && (!heavy(unit) || FOES[unit.kind as FoeKind].rolls) && !(swims(unit) && terrain(b, unit) === 'water')), ...b.props.filter(({ kind }) => kind === 'barrel')].sort((one, two) => down(one) - down(two));
    /** Barrels that lie against what hangs on the side of the ship. They go off together, when everything has come to rest. */
    const primed: Prop[] = [];
    for (const thing of loose) {
      if ('side' in thing && thing.side === 'foe' && FOES[thing.kind as FoeKind].rolls) {
        if (thing.hp > 0) this.roll(thing, dir);
        continue;
      }
      if (!('side' in thing)) {
        // It may have gone off by now.
        if (b.props.includes(thing)) this.trundle(thing, dir, primed);
        continue;
      }
      const to = step(thing, dir);
      if (['wall', 'rubble'].includes(terrain(b, to)) || unitAt(b, to) || blockAt(b, to)) continue;
      if (thing.hp > 0) this.push(thing, dir, 1);
    }
    // Said after everything has rolled: things that move at the same time are shown together.
    for (const { id } of primed) this.say({ t: 'lodge', id });
    for (const barrel of primed) {
      const weight = puller(b);
      if (!weight) return;
      this.strikeProp(barrel, true, 0);
      // One that lies behind another counts as much, although its own blast does not get that far.
      const near = cellsOf(weight).some((cell) => spread(cell, barrel) <= 2);
      this.hurt(weight, JAM_DAMAGE + (near ? 0 : BLAST_DAMAGE), true, 'explosion');
    }
  }

  /** A barrel rolls until it lies against something. Fire sets it off, and so does whatever hangs on the side of the ship. */
  private trundle(barrel: Prop, dir: Dir, primed: Prop[]): void {
    const { b } = this;
    for (;;) {
      const to = step(barrel, dir);
      const other = unitAt(b, to);
      if ((other?.side === 'foe' && FOES[other.kind as FoeKind].pulls) || primed.some((prop) => same(prop, to))) {
        primed.push(barrel);
        return;
      }
      // A chest stops it too, or nobody could open that.
      const ground = terrain(b, to);
      const prop = b.props.find((one) => same(one, to));
      if (other || prop || ground === 'wall' || ground === 'rubble') {
        this.stops.set(barrel.id, other ? { unit: copyUnit(other) } : prop ? { prop: { ...prop } } : { ground: ground as 'wall' | 'rubble' });
        return;
      }
      barrel.x = to.x;
      barrel.y = to.y;
      this.say({ t: 'roll', id: barrel.id, to: { x: to.x, y: to.y } });
      if (terrain(b, to) === 'water') {
        b.props.splice(b.props.indexOf(barrel), 1);
        this.say({ t: 'gone', id: barrel.id });
        return;
      }
      if (b.fire[at(b, to)]! > 0) {
        this.strikeProp(barrel, true, 0);
        return;
      }
    }
  }

  /** What tilts the ship lets go, dives, and comes up on the other side: where most people are in front of it. */
  private cross(): void {
    const { b } = this;
    const unit = puller(b);
    if (!unit) return;
    const left = unit.x * 2 + 2 > b.w;
    const places = b.terrain.map((_, i) => cellOf(b, i))
      .filter((cell) => (cell.x * 2 + 2 <= b.w) === left && cellsOf({ ...cell, size: 2 }).every((own) => terrain(b, own) === 'water' && !unitAt(b, own)))
      .map((cell) => ({ cell, prey: b.units.filter(({ side, y }) => side === 'crew' && (y === cell.y || y === cell.y + 1)).length, far: Math.abs(cell.y - unit.y) }))
      .sort((one, two) => two.prey - one.prey || two.far - one.far);
    const [best] = places;
    if (!best) return;
    unit.x = best.cell.x;
    unit.y = best.cell.y;
    unit.facing = left ? 1 : 3;
    this.say({ t: 'dive', id: unit.id, to: best.cell });
    this.relight();
  }

  /** It goes on until something stops it, and whoever that is pays for it. */
  private roll(unit: Unit, dir: Dir): void {
    const { b } = this;
    for (;;) {
      const to = step(unit, dir);
      const other = unitAt(b, to);
      const prop = blockAt(b, to);
      if (other) this.hurt(other, ROLL_DAMAGE, true, 'roll');
      else if (prop) this.strikeProp(prop, true, ROLL_DAMAGE);
      if (other || prop || ['wall', 'rubble'].includes(terrain(b, to))) return;
      unit.x = to.x;
      unit.y = to.y;
      this.say({ t: 'push', id: unit.id, to, drag: false });
      if (terrain(b, to) === 'water') {
        this.say({ t: 'splash', id: unit.id, at: to });
        this.die(unit, true);
        return;
      }
      this.relight();
    }
  }

  /** The sea takes the lowest dry row. */
  private rise(due: boolean): void {
    const { b } = this;
    const y = floodRow(b);
    if (y === null || !due) return;
    const cells = Array.from({ length: b.w }, (_, x) => ({ x, y })).filter((cell) => terrain(b, cell) !== 'wall' && terrain(b, cell) !== 'water');
    for (const cell of cells) {
      b.terrain[at(b, cell)] = 'water';
      b.fire[at(b, cell)] = 0;
    }
    this.say({ t: 'terrain', cells, terrain: 'water' });
    for (const prop of b.props.filter((other) => cells.some((cell) => same(cell, other)))) {
      b.props.splice(b.props.indexOf(prop), 1);
      this.say({ t: 'gone', id: prop.id });
    }
    for (const unit of [...b.units]) {
      if (flies(unit) || swims(unit) || !cells.some((cell) => cellsOf(unit).some((own) => same(own, cell)))) continue;
      this.say({ t: 'splash', id: unit.id, at: { x: unit.x, y: unit.y } });
      if (unit.side === 'foe') {
        this.die(unit, true);
        continue;
      }
      const dry = b.terrain.map((_, i) => cellOf(b, i))
        .filter((cell) => ['floor', 'brine', 'exit'].includes(terrain(b, cell)) && !unitAt(b, cell) && !blockAt(b, cell))
        .sort((one, two) => spread(one, unit) - spread(two, unit));
      const lands = b.goal.kind === 'watch' ? this.ashore(unit, dry) : dry[0];
      if (lands) {
        // A wall in the way is no shelter from it, and no cheap stairs either.
        const damage = seaDamage(b, unit, lands);
        unit.x = lands.x;
        unit.y = lands.y;
        this.say({ t: 'push', id: unit.id, to: lands, drag: true });
        this.open(unit);
        this.hurt(unit, damage, false, 'sea');
      } else this.die(unit, true);
    }
    this.relight();
  }

  /**
   * Of these cells, the nearest first, the one where the sea puts somebody down in a watch. It never takes one that costs more health
   * for the room around it: among the cheapest it is the first from which they get to a few others, past the creatures as they stand.
   * Late at night there is hardly a cell without a crate or a rock beside it, and one between them is a trap that nobody has walked
   * into. If there is none like that, it is the one with the most room. Only where every cheap one has no way out at all, a dearer one
   * with a way out is taken, and never if the difference would fell them.
   */
  private ashore(unit: Unit, cells: readonly Cell[]): Cell | undefined {
    const costs = cells.map((cell) => seaDamage(this.b, unit, cell));
    const least = Math.min(...costs);
    const cheap = this.roomy(unit, cells.filter((_, i) => costs[i] === least));
    if (!cheap || cheap.room > 0 || unit.hp <= SEA_DAMAGE + 1) return cheap?.cell;
    const dear = this.roomy(unit, cells.filter((_, i) => costs[i]! > least));
    return dear && dear.room > 0 ? dear.cell : cheap.cell;
  }

  /** The first of these cells with room enough around it, or else the one with the most. */
  private roomy(unit: Unit, cells: readonly Cell[]): { cell: Cell; room: number } | undefined {
    let best: { cell: Cell; room: number } | undefined;
    for (const cell of cells) {
      const room = reachable(this.b, { ...unit, x: cell.x, y: cell.y }, ROOM).length - 1;
      if (room >= ROOM) return { cell, room };
      if (!best || room > best.room) best = { cell, room };
    }
    return best;
  }

  private emerge(): void {
    const { b } = this;
    for (const mark of b.marks) {
      const other = unitAt(b, mark);
      if (other) {
        // Standing on the crack keeps it shut, at a price.
        this.hurt(other, 1, true, 'ring');
        continue;
      }
      if (blockAt(b, mark) || !['floor', 'brine', 'exit', ...(FOES[mark.foe].swims ? ['water'] : [])].includes(terrain(b, mark))) continue;
      const unit = createFoe(b, mark.foe, mark, b.crust?.[b.turn]);
      b.units.push(unit);
      this.say({ t: 'emerge', unit });
    }
    b.marks = [];
    this.say({ t: 'marks', marks: [] });
  }

  /**
   * Creatures that never strike have nothing to do when those they looked after are gone, and nobody wants to chase them. They go
   * into the water by themselves, or into the ground where there is none. Nobody has drowned or beaten them, so no dare counts them.
   */
  private depart(): void {
    const { b } = this;
    const foes = b.units.filter(({ side }) => side === 'foe');
    if (b.goal.kind === 'riddle' || b.goal.kind === 'watch' || foes.length === 0 || !this.last || !foes.every(({ kind }) => isMeek(kind as FoeKind))) return;
    for (const foe of foes) {
      const wet = (cell: Cell): Cell | undefined => DIRS.map((dir) => step(cell, dir)).find((to) => terrain(b, to) === 'water');
      const way = reachable(b, foe, b.terrain.length).filter((cell) => wet(cell)).sort((one, two) => one.path.length - two.path.length)[0];
      b.units.splice(b.units.indexOf(foe), 1);
      this.say({ t: 'leave', id: foe.id, path: way?.path ?? [], into: way ? wet(way)! : null });
    }
    this.relight();
  }

  private heal(seen: ReadonlySet<number>): void {
    for (const unit of this.b.units) {
      if (unit.side !== 'foe') continue;
      const heals = FOES[unit.kind as FoeKind].heals ?? 0;
      if (heals > 0 && unit.hp < unit.maxHp && !seen.has(unit.id) && !isLit(this.b, unit, this.light)) {
        const amount = Math.min(heals, unit.maxHp - unit.hp);
        unit.hp += amount;
        this.say({ t: 'heal', id: unit.id, amount, hp: unit.hp });
      }
    }
    for (const unit of this.b.units) {
      const mends = unit.side === 'foe' ? FOES[unit.kind as FoeKind].mends : undefined;
      if (!mends) continue;
      for (const other of this.b.units) {
        const amount = Math.min(mends.amount, other.maxHp - other.hp);
        if (other === unit || other.side !== 'foe' || amount <= 0 || !cellsOf(other).some((cell) => spread(cell, unit) <= mends.reach)) continue;
        other.hp += amount;
        this.say({ t: 'heal', id: other.id, amount, hp: other.hp });
      }
    }
  }

  give(gift: GiftId): void {
    const { b } = this;
    for (const unit of b.units.filter(({ side }) => side === 'crew')) {
      const amount = receive(unit, gift);
      if (amount > 0) this.say({ t: 'heal', id: unit.id, amount, hp: unit.hp });
    }
    b.taken = [...(b.taken ?? []), gift];
    b.gifts = [];
  }

  /** Shows where creatures will come up at the end of the turn that starts now. */
  private call(): void {
    const { b } = this;
    const random = new Random(b.random);
    b.random = random.int(0, 2 ** 30);
    const free = (cell: Cell, foe?: FoeKind): boolean =>
      (['floor', 'brine'].includes(terrain(b, cell)) || (foe !== undefined && FOES[foe].swims === true && terrain(b, cell) === 'water')) && !unitAt(b, cell) && !b.props.some((prop) => same(prop, cell)) && !b.marks.some((mark) => same(mark, cell));
    const wave = b.goal.kind === 'watch' ? waveFor(b.turn, random, b.heel !== undefined) : b.waves[b.turn] ?? [];
    // On the hardest setting nobody comes alone, except to a crew of two, who would drown in them.
    const crew = b.units.filter((unit) => unit.side === 'crew').length + b.fallen.length;
    const coming: FoeKind[] = b.grim && crew > 2 && wave.length > 0 ? [...wave, 'shuck'] : wave;
    const foes = (): number => b.units.filter((unit) => unit.side === 'foe').length + b.marks.length;
    for (const foe of coming) {
      const all = b.gates.filter((cell) => free(cell, foe));
      const wet = all.filter((cell) => terrain(b, cell) === 'water');
      const gates = wet.length > 0 ? wet : all;
      const anywhere = b.terrain.map((_, i) => cellOf(b, i)).filter((cell) => free(cell, foe));
      const cell = gates.length > 0 ? random.pick(gates) : anywhere.length > 0 ? random.pick(anywhere) : undefined;
      if (cell && foes() < FOE_LIMIT) b.marks.push({ x: cell.x, y: cell.y, foe });
    }
    if (b.goal.kind === 'watch' && b.turn % 4 === 0 && b.terrain.some((_, i) => free(cellOf(b, i))) && b.props.filter((prop) => prop.kind === 'crate').length < 2) {
      const cell = random.pick(b.terrain.map((_, i) => cellOf(b, i)).filter((cell) => free(cell)));
      const crate: Prop = { id: b.nextId++, kind: 'crate', x: cell.x, y: cell.y, lit: false };
      b.props.push(crate);
      this.say({ t: 'prop', prop: crate });
    }
    for (const unit of b.units) {
      const calls = unit.side === 'foe' ? FOES[unit.kind as FoeKind].calls : undefined;
      if (!calls) continue;
      unit.count += 1;
      if (unit.count % calls.every !== 0 || foes() >= (b.calling ?? calls.most)) continue;
      const near = b.terrain.map((_, i) => cellOf(b, i)).filter((cell) => free(cell) && spread(cell, unit) <= 8);
      if (near.length > 0) b.marks.push({ ...random.pick(near), foe: calls.kind });
    }
    if (b.marks.length > 0) this.say({ t: 'marks', marks: b.marks });
  }

  /** Before the first turn the creatures stay where they are and only attack what is in reach. */
  start(): void {
    for (const foe of this.b.units.filter((unit) => unit.side === 'foe')) {
      foe.intents = plan(this.b, foe, 0).intents;
    }
    this.call();
  }
}

/**
 * How many are still going to come up. Once no further wave is due, those are the rings of this turn, played to its end as everybody
 * stands now. As long as one is due, it is `atMost`: a full board drops creatures, and a ring can be shut by whoever is pushed onto
 * it. Nothing where a creature calls more of them, because nobody knows for how long it will.
 */
export const stillToCome = (b: Battle): { n: number; atMost: boolean } | null => {
  if (b.units.some(({ side, kind }) => side === 'foe' && FOES[kind as FoeKind].calls)) return null;
  const wave = (kinds: readonly FoeKind[]): number => kinds.length + (b.grim && kinds.length > 0 && b.units.filter(({ side }) => side === 'crew').length + b.fallen.length > 2 ? 1 : 0);
  const later = Object.entries(b.waves).reduce((sum, [turn, kinds]) => sum + (Number(turn) > b.turn ? wave(kinds ?? []) : 0), 0);
  // What the sea takes before it is up does not come, and whoever stands on a ring keeps it shut.
  const sunk = floodIn(b) === 0 ? floodRow(b) : null;
  const rings = b.marks.filter((mark) => (mark.y !== sunk || FOES[mark.foe].swims) && !unitAt(b, mark) && !blockAt(b, mark)).length;
  if (later === 0 && b.marks.length === 0) return { n: 0, atMost: false };
  // The creatures' turn may move somebody onto a ring, or off one. The small ones of one that falls do not come up at a ring.
  const { battle, events } = run(b, { do: 'end' });
  const up = events.filter((event) => event.t === 'emerge' && b.marks.some((mark) => mark.foe === event.unit.kind && same(mark, event.unit))).length;
  if (later === 0 && battle.result !== 'lost') return { n: up, atMost: false };
  return { n: Math.max(rings, up) + later, atMost: true };
};

/** Never strikes, and calls nobody who does. */
export const isMeek = (kind: FoeKind): boolean => FOES[kind].attacks.length === 0 && !FOES[kind].calls;

/** What hangs on to the side of the ship, if anything does. */
export const puller = ({ units = [] }: Partial<Pick<Battle, 'units'>>): Unit | undefined => units.find(({ side, kind }) => side === 'foe' && FOES[kind as FoeKind].pulls);

/** After every how many turns the deck tilts at this time of the night. */
const everyAt = ({ every, rises }: Heel, turn: number): number => Math.max(1, every - (rises ? Math.floor((turn - 1) / rises) : 0));

/** The first turn in which it tilts more often than before: from now on after every so many turns. In all others null. */
export const rougher = ({ heel, turn }: Pick<Battle, 'heel' | 'turn'>): number | null => (heel && turn > 1 && everyAt(heel, turn) < everyAt(heel, turn - 1) ? everyAt(heel, turn) : null);

/** Turns left until the deck tilts, 0 at the end of this one, and to which side. Never, except on a ship. */
export const heelIn = (b: Pick<Battle, 'heel' | 'turn'> & Partial<Pick<Battle, 'units' | 'w'>>): { turns: number; dir: 1 | 3 } => {
  const { heel, turn } = b;
  if (!heel) return { turns: Infinity, dir: 1 };
  const tilts = (at: number): boolean => at % everyAt(heel, at) === 0;
  let turns = 0;
  while (!tilts(turn + turns)) turns += 1;
  const weight = puller(b);
  if (weight) return { turns, dir: weight.x * 2 + 2 > b.w! ? 1 : 3 };
  // To one side, and then to the other.
  const first = Array.from({ length: turn + turns }, (_, i) => i + 1).filter(tilts).length % 2 === 1;
  return { turns, dir: first ? heel.to : heel.to === 1 ? 3 : 1 };
};

/** Turns left until the sea takes the next row: 0 means at the end of this one. */
export const floodIn = (b: Battle): number => {
  if (b.flood === null) return Infinity;
  if (b.turn <= b.flood || b.goal.kind !== 'watch') return Math.max(0, b.flood - b.turn);
  // One person can run about for a long time, but it is not much of a watch any more.
  if (b.units.filter(({ side }) => side === 'crew').length === 1) return 0;
  return (TIDE.every - ((b.turn - b.flood) % TIDE.every)) % TIDE.every;
};

/** The row that goes under water at the end of this turn or later, or null when the sea is calm. */
export const floodRow = (b: Battle): number | null => {
  if (b.flood === null) return null;
  for (let y = b.h - 1; y > 0; y--) {
    for (let x = 0; x < b.w; x++) if (!['wall', 'water'].includes(terrain(b, { x, y }))) return y;
  }
  return null;
};

/** Would the sea have to lift somebody over something solid to get them there? Around a corner is no detour, and people make room. */
const past = (b: Battle, from: Cell, to: Cell): boolean => {
  let edge = [{ x: from.x, y: from.y }];
  for (let i = walk(from, to); i > 0; i--) edge = edge.flatMap((cell) => DIRS.map((dir) => step(cell, dir)).filter((next) => walk(next, to) < i && inside(b, next) && !blockAt(b, next) && !['wall', 'rubble'].includes(terrain(b, next))));
  return edge.length === 0;
};

/** What it costs somebody to be taken there by the sea. A wall in the way is no shelter from it, and no cheap stairs either. */
export const seaDamage = (b: Battle, from: Cell, to: Cell): number => (past(b, from, to) ? SEA_DAMAGE + 1 : SEA_DAMAGE);

/** To so many other cells one has to get from where the sea puts somebody down. */
const ROOM = 3;

/** How much more health creatures have on Grim, and how much harder they hit. */
export const GRIM = { hp: 1, boss: 4, damage: 1 } as const;

/** The longer the watch, the thicker the crust and the harder the blow of whatever comes up: so much more than at first. */
export const growth = ({ goal, turn }: Pick<Battle, 'goal' | 'turn'>): { hp: number; damage: number } => {
  const step = goal.kind === 'watch' ? Math.max(0, Math.floor(turn / 4)) : 0;
  return { hp: step, damage: Math.max(0, step - 1) };
};

export const createFoe = (b: Battle, kind: FoeKind, { x, y }: Cell, thicker = 0): Unit => {
  const info = FOES[kind];
  const more = growth(b);
  const hp = info.hp + (b.grim ? (info.boss ? GRIM.boss : GRIM.hp) : 0) + more.hp + thicker;
  const mods: Unit['mods'] = {};
  const harder = more.damage + (b.grim ? GRIM.damage : 0);
  if (harder > 0) for (const id of info.attacks) mods[id] = { damage: ATTACKS[id].damage + harder };
  return {
    id: b.nextId++, side: 'foe', kind, x, y, size: info.size ?? 1, hp, maxHp: hp, move: info.move, attacks: [...info.attacks],
    mods, charges: {}, moved: false, acted: false, facing: 2, intents: [], count: 0,
  };
};

/** Is this command allowed? */
export const allowed = (b: Battle, command: Command): boolean => {
  if (b.result !== 'playing') return false;
  if (command.do === 'end') return true;
  if (command.do === 'gift') return b.gifts?.includes(command.gift) ?? false;
  const unit = unitById(b, command.id);
  if (unit?.side !== 'crew') return false;
  if (command.do === 'move') return !unit.moved && reachable(b, unit).some((cell) => cell.path.length > 0 && same(cell, command.to));
  if (unit.acted) return false;
  if (command.do === 'kindle') return lampsBy(b, unit).some(({ id }) => id === command.lamp);
  // It is of use only when the sea would take a row now.
  if (command.do === 'pump') return pumpBy(b, unit)?.id === command.pump && floodIn(b) === 0 && floodRow(b) !== null;
  if (!unit.attacks.includes(command.attack) || (attackOf(unit, command.attack).charges !== undefined && !unit.charges[command.attack])) return false;
  return targets(b, unit, command.attack).some((cell) => same(cell, command.at));
};

const carryOut = (before: Battle, command: Command): { battle: Battle; events: Event[] } => {
  const battle = copy(before);
  const turn = new Turn(battle);
  if (command.do === 'end') {
    turn.end();
    return { battle, events: turn.events };
  }
  if (command.do === 'gift') {
    turn.give(command.gift);
    return { battle, events: turn.events };
  }
  const unit = unitById(battle, command.id)!;
  if (command.do === 'move') {
    unit.moved = true;
    turn.move(unit, reachable(battle, unit).find((cell) => same(cell, command.to))!.path);
  }
  if (command.do === 'attack') {
    unit.acted = true;
    if (unit.charges[command.attack] !== undefined) unit.charges[command.attack]! -= 1;
    turn.attack(unit, command.attack, targets(battle, unit, command.attack).find((cell) => same(cell, command.at))!.aim);
  }
  if (command.do === 'kindle') {
    unit.acted = true;
    turn.kindle(unit, battle.props.find(({ id }) => id === command.lamp)!);
  }
  if (command.do === 'pump') {
    unit.acted = true;
    turn.pump(unit, battle.props.find(({ id }) => id === command.pump)!);
  }
  turn.loosen();
  turn.check();
  return { battle, events: turn.events };
};

/** Runs one command. The battle that comes in stays as it was. */
export const run = (before: Battle, command: Command): { battle: Battle; events: Event[] } => {
  if (!allowed(before, command)) return { battle: before, events: [] };
  const done = carryOut(before, command);
  if (before.dare) done.battle.dare = judge(before.dare, before, command, done.events, done.battle);
  if (done.battle.fallen.length > before.fallen.length) done.battle.falls = [...(before.falls ?? []), ...fallsIn(before, done.events)];
  return done;
};

/**
 * How the turn would end if it ended now: everything the board shows before that, and nothing of what the creatures will do next, which
 * nobody can know yet. That is also the quicker half.
 */
export const dusk = (before: Battle): Battle => nightfall(before).battle;

/** Everybody of the crew is as well as before. */
const unhurt = ({ units }: Battle, after: Battle): boolean => units.every(({ side, id, hp }) => side === 'foe' || (unitById(after, id)?.hp ?? 0) >= hp);

/** The same with everything that happens until then, and with what has stopped the barrels that rolled. */
export const nightfall = (before: Battle): { battle: Battle; events: readonly Event[]; stops: ReadonlyMap<number, Stop> } => {
  const battle = copy(before);
  const turn = new Turn(battle);
  turn.end(true);
  if (before.dare) battle.dare = judge(before.dare, before, { do: 'end' }, turn.events, battle);
  return { battle, events: turn.events, stops: turn.stops };
};

/** Lets the creatures declare their first attacks. */
export const open = (before: Battle): Battle => {
  const battle = copy(before);
  new Turn(battle).start();
  return battle;
};
