import { refilled } from '../lessons';
import { t } from '../core/lang';
import { Group, Vector3, type Object3D } from 'three';
import { step, type Cell } from '../core/grid';
import type { AttackId } from '../game/attacks';
import { heelIn } from '../game/battle';
import { attackOf, cellOf, cellsOf, goalLamps, isLit, lightOf, shining, swims, terrain, wardOf } from '../game/board';
import { FOES, PEOPLE, type CrewKind, type FoeKind } from '../game/kinds';
import type { Battle, Event, Unit } from '../game/state';
import { BoardView, indexes, LAMP_HEIGHT, Overlay, propView, release, type Marks, type PropView } from './board';
import { Arrows, Frames, Halos } from './arrows';
import { Effects } from './effects';
import { crewFigure } from './figures/crew';
import { Flames } from './fire';
import { spun, type Action, type Face, type Figure } from './figures/figure';
import { foeFigure } from './figures/foes';
import { lookOf } from './landmarks';
import { LightField } from './lightField';
import { shared } from './materials';
import { NightShift } from './shift';
import { itemSprite, Strip, type Item } from './shots';
import { PITCH, type Stage } from './stage';
import { isBlue, type Theme } from './themes';
import { WeatherView, type Weather } from './weather';

export interface UnitView {
  unit: Unit;
  figure: Figure;
  /** Where the figure stands on the screen, in cells. It lags behind the rules while things move. */
  at: Vector3;
  /** Where it is drawn: there, or a little to the side if a creature stands right in front of it. */
  readonly stand: Vector3;
  /** How far it has stepped aside: to the right as one sees it, and back, in cells. */
  aside: number;
  back: number;
  turn: number;
  turnGoal: number;
  walk: number;
  stride: number;
  action: Action;
  using: AttackId | undefined;
  since: number;
  length: number;
  hit: number;
  crust: number;
  /** Seconds since it last did anything. */
  calm: number;
  /** 0 to 1: turned to the player. */
  look: number;
  /** 0 to 1: how far it has fallen. */
  fall: number;
  /** 0 to 1: how far it has gone under. */
  sunk: number;
  /** It is over with this one, and its face says so until it is gone. */
  beaten: boolean;
  /** Where it was knocked against something. */
  knock: Vector3 | null;
  /** How deep it is in the water while it swims. */
  afloat: number;
  lit: boolean;
  /** 0 to 1: how clearly it is seen through those in front of it. */
  through: number;
  readonly outline: Outline;
  readonly head: Outline;
}

/** What somebody takes up in the picture, in cells: the middle, half the width, the feet and the top. Whoever is nearer stands in front. */
export interface Outline {
  x: number;
  wide: number;
  foot: number;
  top: number;
  near: number;
}

/** How much of somebody is hidden behind the others, 0 to 1. */
export const veiled = (one: Outline, all: { values: () => Iterable<{ readonly outline: Outline }> }): number => {
  const [across, up] = [5, 6];
  let hidden = 0;
  for (let i = 0; i < across * up; i++) {
    const x = one.x + (((i % across) + 0.5) / across - 0.5) * 2 * one.wide;
    const y = one.foot + ((Math.floor(i / across) + 0.5) / up) * (one.top - one.foot);
    for (const { outline } of all.values()) {
      if (outline.near <= one.near || Math.abs(x - outline.x) > outline.wide || y > outline.top || y < outline.foot) continue;
      hidden += 1;
      break;
    }
  }
  return hidden / (across * up);
};

/** What the view tells the rest of the game while events play: sounds, numbers, vibration. */
export interface Signals {
  sound: (name: string) => void;
  float: (at: Vector3, text: string, kind: 'hurt' | 'weak' | 'heal' | 'good' | 'out') => void;
}

const FACING = [Math.PI, Math.PI / 2, 0, -Math.PI / 2] as const;
const CREW_LIGHT: Record<CrewKind, number> = { mara: 0, rook: 1, juno: 2, hessel: 3, edda: 4, tam: 5 };

/** Creatures with dark skin all over. */
const DUSKY: ReadonlySet<string> = new Set<FoeKind>(['murk', 'wickeater', 'burr', 'brood', 'angler']);

/** How each attack looks. */
const MOTION: Partial<Record<AttackId, Action>> = {
  anchor: 'spin', harpoon: 'shoot', rivet: 'shoot', arc: 'shoot', spit: 'shoot', quill: 'shoot', lure: 'shoot', hymn: 'shoot', surge: 'shoot', wave: 'raise', spoil: 'raise', mirror: 'raise', foghorn: 'raise', shout: 'raise', sling: 'throw', peal: 'raise',
  flare: 'throw', oil: 'throw', weight: 'throw', rope: 'shoot', patch: 'raise', worklamp: 'raise', keg: 'raise', burst: 'burst',
};

/**
 * What happens to several of them at the same moment, from this event on: one list of event numbers for each.
 * A blow, a blast or a fire hits all of them at once, but what it does to one of them comes in order.
 */
export const together = (events: readonly Event[], from: number): number[][] => {
  const chains = new Map<number, number[]>();
  let whose: number | null = null;
  for (let i = from; i < events.length; i++) {
    const event = events[i]!;
    if (event.t !== 'hurt' && event.t !== 'push' && event.t !== 'bump' && event.t !== 'splash' && event.t !== 'die' && event.t !== 'roll') break;
    // Somebody thrown against somebody else hurts both, and that has to wait for the crash.
    const first = event.t === 'push' || event.t === 'splash' || event.t === 'roll' || (event.t === 'hurt' && (event.cause === undefined || event.cause === 'explosion' || event.cause === 'fire' || event.cause === 'crystal'));
    if (whose === null || first) whose = event.id;
    chains.set(whose, [...(chains.get(whose) ?? []), i]);
  }
  return [...chains.values()];
};

/** A creature that hides more than so much of the cell behind it lets the frame of that cell through. */
const HIDES = 0.4;

/** How flat a blow presses somebody, after so many seconds: at once, then back and a little beyond. */
const squash = (since: number): number => {
  const after = Math.max(0, since - 0.04);
  return Math.min(1, since / 0.04) * Math.exp(-after * 5.5) * Math.cos(after * 13);
};

/** By so many pixels a finger may be wrong and still mean what is drawn beside it. */
const SLACK = 4;
const AROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);
/** The least part of a cell that a finger can be sent to, in pixels each way. */
const FINGER = 24;
/** On a small screen a cell is hardly more than that. A square with so much of the side that there would be without creatures will do. */
const ENOUGH = 0.6;

/** How high the water stands. The ground is at 0. */
const SEA = -0.4;

export class BattleView {
  readonly units = new Map<number, UnitView>();
  readonly effects = new Effects();
  private readonly root = new Group();
  private readonly props = new Map<number, PropView>();
  private readonly board: BoardView;
  /** The ground is about as dark as some creatures. */
  private readonly gloomy: boolean;
  private readonly overlay: Overlay;
  private readonly field: LightField;
  private readonly weather: WeatherView;
  private readonly arrows = new Arrows();
  private readonly frames = new Frames();
  private readonly halos = new Halos();
  private readonly shift: NightShift | null;
  private fires: Cell[] = [];
  private readonly flames = new Flames();
  /** Where the blow or the blast came from that hurts everybody who is hurt next. */
  private source: Vector3 | null = null;
  private readonly timers: { left: number; done: () => void }[] = [];
  private gone = false;
  private cutting = false;
  /** Whatever is being shown ends at once. */
  private get stopped(): boolean {
    return this.gone || this.cutting;
  }
  /** 1 is normal. The player can make the creatures' turn faster, and what is shown once more is slower. */
  speed = 1;
  private calm = false;
  /** Calm pictures for people who asked their device for less motion. */
  get still(): boolean {
    return this.calm;
  }
  set still(still: boolean) {
    if (still === this.calm) return;
    this.calm = still;
    this.lean();
  }

  constructor(private readonly stage: Stage, public battle: Battle, theme: Theme, private readonly signals: Signals, weather: Weather = 'calm') {
    this.weather = new WeatherView(weather, battle.w, battle.h, () => signals.sound('thunder'));
    this.board = new BoardView(battle, theme);
    this.shift = wardOf(battle)?.kind === 'stove' ? new NightShift(battle) : null;
    if (this.shift) this.root.add(this.shift.root);
    const { floor, hour, gloomy = false } = lookOf(theme, battle);
    this.gloomy = gloomy;
    stage.hour = hour ?? null;
    this.overlay = new Overlay(battle.w, battle.h, isBlue(floor));
    this.field = new LightField(battle);
    this.root.add(this.board.root, this.overlay.mesh, this.effects.root, this.weather.root, this.arrows.root, this.frames.root, this.halos.root, this.flames.root);
    stage.scene.add(this.root);
    this.show(battle);
  }

  dispose(): void {
    this.gone = true;
    for (const { done } of this.timers.splice(0)) done();
    this.stage.scene.remove(this.root);
    for (const view of this.units.values()) this.removeUnit(view);
    for (const id of [...this.props.keys()]) this.removeProp(id);
    this.board.dispose();
    this.shift?.dispose();
    this.flames.dispose();
    release(this.overlay.mesh);
    this.effects.dispose();
    this.weather.dispose();
    this.arrows.set([]);
    this.frames.dispose();
    this.halos.dispose();
    this.stage.lightning = 0;
    this.stage.leans = 0;
    this.field.dispose();
    for (const lantern of shared.uLantern.value) lantern.w = 0;
  }

  /** Puts everything where the battle says, at once. */
  show(battle: Battle): void {
    const before = this.battle;
    this.battle = battle;
    if (before.terrain.some((kind, i) => kind !== battle.terrain[i])) this.board.rebuild(battle);
    for (const [id, view] of this.units) {
      if (battle.units.some((unit) => unit.id === id)) continue;
      this.removeUnit(view);
      this.units.delete(id);
    }
    for (const unit of battle.units) {
      const view = this.units.get(unit.id) ?? this.addUnit(unit);
      view.unit = unit;
      view.at.copy(this.place(unit));
      view.turnGoal = FACING[unit.facing];
      view.fall = 0;
      view.sunk = 0;
      this.stood(view);
    }
    for (const id of [...this.props.keys()]) if (!battle.props.some((prop) => prop.id === id)) this.removeProp(id);
    for (const prop of battle.props) {
      let view = this.props.get(prop.id);
      if (!view) {
        view = propView(prop);
        this.props.set(prop.id, view);
        this.root.add(view.root);
      }
      view.root.position.set(prop.x, 0, prop.y);
      view.set(prop);
    }
    this.lean();
    for (const at of this.shift?.set(battle) ?? []) {
      this.effects.spray({ at, color: 0xf2f6f3, count: 12, size: 0.09 });
      this.signals.sound('thaw');
    }
    this.relight(battle);
  }

  /** Cuts off whatever is being shown, and goes on from this board, as calm as if nothing had been. */
  async cut(battle: Battle): Promise<void> {
    this.cutting = true;
    for (const { done } of this.timers.splice(0)) done();
    // Whatever was waiting sees that it is over, and clears its things away.
    await new Promise((done) => setTimeout(done));
    this.cutting = false;
    if (this.gone) return;
    this.show(battle);
    for (const view of this.units.values()) {
      Object.assign(view, { hit: 0, walk: 0, knock: null, beaten: false, action: 'idle', using: undefined });
      this.animate(view, 1);
    }
    // Long enough for the last smoke to be gone.
    this.effects.update(9);
  }

  /** Before the deck tilts one feels to which side. */
  private lean(): void {
    const { turns, dir } = heelIn(this.battle);
    this.stage.leans = this.still || turns > 9 ? 0 : (dir === 1 ? 1 : -1) * (turns === 0 ? 0.035 : 0.008);
  }

  private relight(battle: Pick<Battle, 'props' | 'glows' | 'fire' | 'w'>): void {
    this.battle = { ...this.battle, props: battle.props, glows: battle.glows, fire: battle.fire };
    this.shadow();
    this.fires = battle.fire.flatMap((turns, i) => (turns > 0 ? [{ x: i % battle.w, y: Math.floor(i / battle.w) }] : []));
    this.flames.set(this.fires);
    this.board.shine(shining(this.battle));
    const light = lightOf(this.battle);
    for (const view of this.units.values()) view.lit = view.unit.side === 'crew' || isLit(this.battle, view.unit, light);
  }

  /** The light on the ground, without what is swallowed around some creatures where they are now. */
  private shadow(): void {
    const murks = [...this.units.values()].flatMap(({ unit, at }) => {
      const reach = unit.side === 'foe' ? FOES[unit.kind as FoeKind].murk : undefined;
      return reach ? [{ x: Math.round(at.x), y: Math.round(at.z), reach, color: [0, 0, 0] as const }] : [];
    });
    this.field.set(this.battle, murks);
    // A lamp that burns where its light is swallowed must not look as if it were out.
    for (const prop of this.battle.props) this.props.get(prop.id)?.set(prop, prop.kind === 'lamp' && prop.lit && this.swallowed(prop));
  }

  private swallowed(lamp: Cell): boolean {
    return [...this.units.values()].some(({ unit, at }) => unit.side === 'foe' && (FOES[unit.kind as FoeKind].murk ?? -1) >= Math.hypot(Math.round(at.x) - lamp.x, Math.round(at.z) - lamp.y) ** 2);
  }

  private carriesDark(view: UnitView): boolean {
    return view.unit.side === 'foe' && FOES[view.unit.kind as FoeKind].murk !== undefined;
  }

  private place(unit: Unit): Vector3 {
    const half = (unit.size - 1) / 2;
    return new Vector3(unit.x + half, 0, unit.y + half);
  }

  private addUnit(unit: Unit): UnitView {
    const figure = unit.side === 'crew' ? crewFigure(unit.kind as CrewKind) : foeFigure(unit.kind as FoeKind);
    const view: UnitView = {
      unit, figure, at: this.place(unit), stand: this.place(unit), aside: 0, back: 0, turn: FACING[unit.facing], turnGoal: FACING[unit.facing], walk: 0, stride: Math.random(), action: 'idle', using: undefined, since: 0, length: 1, hit: 0,
      crust: 0, calm: 1, look: 0, fall: 0, sunk: 0, beaten: false, knock: null, afloat: 0, lit: true, through: 0, outline: { x: 0, wide: figure.wide, foot: 0, top: 0, near: 0 }, head: { x: 0, wide: 0, foot: 0, top: 0, near: 0 },
    };
    this.units.set(unit.id, view);
    this.root.add(figure.root);
    return view;
  }

  mark(marks: Marks): void {
    this.arrows.set(marks.pushed ?? []);
    this.frames.set(this.battle, [...(marks.here ?? []), ...(marks.prey ?? [])], this.veiledBy(marks.walk ?? []));
    this.halos.set(marks.glow);
    // A flame in the middle of the cell would hide the red cross, and most of what is hatched in red.
    this.flames.duck([...new Set([...(marks.hunted ?? []), ...(marks.danger ?? [])])].map((i) => cellOf(this.battle, i)));
    const { goal, terrain, props } = this.battle;
    // Where one has to get to: a gate, the chests, or the lamps that are still dark.
    const wanted = goal.kind === 'gather' ? props.filter(({ kind }) => kind === 'crate') : goal.kind === 'lamps' ? goalLamps(this.battle).filter(({ lit }) => !lit) : [];
    this.overlay.set({
      rise: indexes(this.battle, this.battle.marks),
      wet: indexes(this.battle, this.battle.marks).filter((i) => terrain[i] === 'water'),
      exit: goal.kind === 'exit' ? terrain.flatMap((kind, i) => (kind === 'exit' ? [i] : [])) : indexes(this.battle, wanted),
      ...marks,
    });
  }

  /** Of these cells the ones that a creature on the next cell hides a good part of. */
  private veiledBy(cells: Iterable<number>): number[] {
    const { front } = this.stage;
    const [dx, dy] = [Math.round(Math.sin(front)), Math.round(Math.cos(front))];
    // So far a figure reaches over the ground behind it: as much of it as is above its feet, seen from above.
    const hides = ({ unit, figure }: UnitView): boolean => unit.side === 'foe' && (figure.top * Math.cos(PITCH)) / Math.sin(this.stage.pitch) > 0.5 + HIDES;
    const tall = [...this.units.values()].filter(hides).flatMap(({ unit }) => cellsOf(unit));
    return [...cells].filter((i) => {
      const { x, y } = cellOf(this.battle, i);
      return tall.some((cell) => cell.x === x + dx && cell.y === y + dy);
    });
  }

  wait(seconds: number): Promise<void> {
    if (this.stopped) return Promise.resolve();
    return new Promise((done) => this.timers.push({ left: seconds, done }));
  }

  /** The camera and the creature itself say who this mission is about. */
  async entrance(unit: Unit): Promise<void> {
    const view = this.units.get(unit.id);
    if (!view) return;
    this.stage.look({ x: view.at.x, y: view.at.z });
    await this.wait(0.45);
    this.act(view, 'raise', 1.1);
    this.effects.ring(view.at.clone().setY(0.2), 0xffb060, 3.2, 0.9);
    this.effects.shake = 0.22;
    await this.wait(1.15);
    this.stage.look(null);
  }

  /** Everybody still standing is glad. */
  async cheer(): Promise<void> {
    // Whatever is left goes back down.
    for (const [id, view] of [...this.units]) {
      if (view.unit.side !== 'foe') continue;
      this.units.delete(id);
      void this.leave(view);
    }
    for (const view of this.units.values()) {
      if (view.unit.side !== 'crew') continue;
      this.act(view, 'raise', 0.9);
      this.effects.stars(this.chest(view).setY(0.95), 6);
      await this.wait(0.12);
    }
    await this.wait(0.8);
  }

  /** Down through the ground, like water through a sieve. */
  private async leave(view: UnitView): Promise<void> {
    this.effects.puff(view.at.clone(), 5, 0.5);
    // It does not want to strike any more.
    view.unit = { ...view.unit, intents: [] };
    let k = 0;
    while (k < 1 && !this.stopped) {
      await this.wait(0);
      k = Math.min(1, k + this.lastStep / 0.95);
      view.sunk = k * k * (3 - 2 * k);
      this.animate(view, this.lastStep);
      view.figure.skin.own.uSunk.value = 1;
    }
    this.removeUnit(view);
  }

  /** Into the water of its own accord, without a cry and without a hurry. Where there is none, down through the ground. */
  private async slip(view: UnitView, into: Cell | null): Promise<void> {
    if (!into) return this.leave(view);
    const from = view.at.clone();
    view.turnGoal = Math.atan2(into.x - from.x, into.y - from.z);
    const to = new Vector3(into.x, 0, into.y);
    let wet = false;
    for (let k = 0; k < 1 && !this.stopped;) {
      await this.wait(0);
      k = Math.min(1, k + this.lastStep / 1.1);
      const over = Math.min(1, k / 0.35);
      view.at.lerpVectors(from, to, over);
      view.at.y = Math.sin(over * Math.PI) * 0.1 + (over < 1 ? 0 : SEA * Math.min(1, (k - 0.35) * 6));
      if (over >= 1 && !wet) {
        wet = true;
        this.effects.splash(new Vector3(into.x, SEA, into.y), 0.7);
        this.signals.sound('sink');
      }
      view.sunk = Math.max(0, (k - 0.35) / 0.65) ** 1.5;
      this.animate(view, this.lastStep);
      view.figure.skin.own.uSunk.value = wet ? 1 : 0;
    }
    this.removeUnit(view);
  }

  /** Whoever falls in goes under, comes up once for air, and is hauled out. A creature does not come up again, see fall. */
  private async dip(id: number): Promise<void> {
    const view = this.units.get(id);
    if (view?.unit.side !== 'crew') return this.wait(0.12);
    const from = view.at.y;
    for (let k = 0; k < 1 && !this.stopped;) {
      await this.wait(0);
      k = Math.min(1, k + this.lastStep / 0.5);
      view.at.y = from + (SEA - from) * Math.min(1, k * 5);
      view.sunk = 0.3 + 0.5 * Math.sin(Math.min(1, k * 1.5) * Math.PI);
    }
    this.effects.splash(view.at.clone(), 0.6);
    view.sunk = 0;
  }

  private act(view: UnitView, action: Action, length: number): void {
    view.using = undefined;
    view.action = action;
    view.since = 0;
    view.length = length;
  }

  private async glide(view: UnitView, to: Vector3, seconds: number, hop = 0): Promise<void> {
    const from = view.at.clone();
    let k = 0;
    while (k < 1 && !this.stopped) {
      await this.wait(0);
      k = Math.min(1, k + this.lastStep / seconds);
      view.at.lerpVectors(from, to, k * k * (3 - 2 * k));
      view.at.y = Math.sin(k * Math.PI) * hop + from.y * (1 - k) + to.y * k;
    }
  }

  private lastStep = 0.016;

  /**
   * Shows a list of events one after another. Only creatures that walk do so together, each a moment
   * after the one before: nobody wants to wait for a crowd in single file.
   */
  /** Shows what happened. Past is told after each event which one it was. */
  async play(events: readonly Event[], past?: (i: number) => void): Promise<void> {
    await this.perform(events, past);
    // Whoever may act again sees the whole board.
    this.stage.look(null);
  }

  private async perform(events: readonly Event[], past?: (i: number) => void): Promise<void> {
    const walks = new Map<number, Promise<void>>();
    for (let i = 0; i < events.length && !this.stopped; i++) {
      const event = events[i]!;
      if (event.t === 'move' && this.units.get(event.id)?.unit.side === 'foe' && this.units.get(event.id)?.action !== 'strike') {
        walks.set(event.id, this.one(event));
        await this.wait(0.14);
      } else if (event.t === 'leave') {
        walks.set(event.id, this.one(event));
        past?.(i);
        await this.wait(0.3);
      } else if (event.t === 'intents' && walks.has(event.id)) {
        // It turns to its target when it gets there.
        walks.set(event.id, walks.get(event.id)!.then(() => this.one(event)));
      } else {
        if (event.t !== 'light' && event.t !== 'intents') {
          await Promise.all(walks.values());
          walks.clear();
        }
        const chains = together(events, i);
        if (chains.length > 1) {
          await Promise.all(chains.map(async (chain, n) => {
            // A moment between them, so that a crowd does not look like one body.
            await this.wait(n * 0.05);
            for (const [at, one] of chain.entries()) {
              if (this.stopped) return;
              await this.one(events[one]!, events[chain[at + 1]!]);
              past?.(one);
            }
          }));
          i = Math.max(...chains.flat());
          continue;
        }
        await this.one(event, events[i + 1]);
        past?.(i);
      }
    }
    await Promise.all(walks.values());
  }

  private async one(event: Event, next?: Event): Promise<void> {
    const { signals, effects } = this;
    switch (event.t) {
      case 'move': {
        const view = this.units.get(event.id);
        if (!view) return;
        const half = (view.unit.size - 1) / 2;
        signals.sound(view.unit.side === 'crew' ? 'step' : 'scuttle');
        view.walk = 1;
        const quick = view.action === 'strike' ? 0.07 : view.unit.side === 'crew' ? 0.17 : 0.13;
        for (const cell of event.path) {
          const to = new Vector3(cell.x + half, 0, cell.y + half);
          view.turnGoal = Math.atan2(to.x - view.at.x, to.z - view.at.z);
          const from = view.at.clone();
          let k = 0;
          while (k < 1 && !this.stopped) {
            await this.wait(0);
            k = Math.min(1, k + this.lastStep / quick);
            view.at.lerpVectors(from, to, k);
            view.stride += this.lastStep * 1.4;
          }
          if (this.carriesDark(view)) this.shadow();
        }
        view.walk = 0;
        break;
      }
      case 'attack':
        await this.attack(event);
        break;
      case 'hurt': {
        const view = this.units.get(event.id);
        if (!view) return;
        view.unit = { ...view.unit, hp: event.hp };
        view.hit = 1;
        this.act(view, 'hurt', 0.5);
        const edge = this.edge(view, event.cause === 'crash' ? view.knock : event.cause === undefined || event.cause === 'explosion' ? this.source : null);
        // What flies about starts there too, and the number above the head: everybody should see the face.
        if (view.unit.side === 'foe') effects.salt(edge, event.dark ? 6 : 14);
        else effects.spray({ at: edge, color: 0xb5362a, count: 9, size: 0.08 });
        if (event.dark) effects.pow(edge, 0xa9dcff, 0.45);
        else effects.pow(edge, view.unit.side === 'crew' ? 0xff7a52 : 0xffe07a, (0.5 + Math.min(4, event.amount) * 0.08) * (view.unit.size === 2 ? 1.5 : 1));
        effects.shake = Math.max(effects.shake, view.unit.side === 'crew' ? 0.14 : 0.06);
        signals.sound(event.dark ? 'clink' : view.unit.side === 'crew' ? 'ouch' : 'crack');
        signals.float(view.at.clone().setY(this.stage.aloft(view.figure.height)), `−${event.amount}`, event.dark ? 'weak' : 'hurt');
        await this.wait(next?.t === 'push' || next?.t === 'die' ? 0.12 : 0.24);
        break;
      }
      case 'heal': {
        const view = this.units.get(event.id);
        if (!view) return;
        view.unit = { ...view.unit, hp: event.hp };
        effects.spark({ at: this.chest(view), color: view.unit.side === 'crew' ? 0x9dffb0 : 0x9ad8ff, count: 16, speed: 0.6, up: 1.8, size: 0.2, gravity: 0, life: 0.9, spread: 0.3 });
        signals.sound('heal');
        signals.float(this.chest(view), `+${event.amount}`, 'heal');
        await this.wait(0.3);
        break;
      }
      case 'stuck': {
        const view = this.units.get(event.id);
        if (!view) return;
        view.unit = { ...view.unit, stuck: this.battle.turn + 1 };
        effects.spark({ at: this.chest(view), color: 0xffd27a, count: 26, speed: 2.2, up: 2, size: 0.16 });
        signals.sound('bump');
        signals.float(this.chest(view), t('Stuck!'), 'good');
        await this.wait(0.5);
        break;
      }
      case 'held': {
        const view = this.units.get(event.id);
        if (!view) return;
        view.unit = { ...view.unit, held: event.by === null ? undefined : [event.by] };
        signals.float(this.chest(view), event.by === null ? t('Free!') : t('Held!'), event.by === null ? 'good' : 'hurt');
        if (event.by === null) return;
        signals.sound('bump');
        await this.wait(0.25);
        break;
      }
      case 'push': {
        const view = this.units.get(event.id);
        if (!view) return;
        const half = (view.unit.size - 1) / 2;
        if (view.unit.side === 'foe' && FOES[view.unit.kind as FoeKind].rolls) {
          signals.sound('rolling');
          const from = view.at.clone();
          const to = new Vector3(event.to.x, 0, event.to.y);
          view.turnGoal = Math.atan2(to.x - from.x, to.z - from.z);
          for (let k = 0; k < 1 && !this.stopped;) {
            await this.wait(0);
            k = Math.min(1, k + this.lastStep / 0.14);
            view.at.lerpVectors(from, to, k);
            view.stride += this.lastStep / 0.14 * 0.45;
          }
          break;
        }
        const wet = view.at.y < 0;
        await this.glide(view, new Vector3(event.to.x + half, 0, event.to.y + half), wet ? 0.2 : 0.13, wet ? 0.3 : event.drag ? 0.05 : 0.12);
        if (this.carriesDark(view)) this.shadow();
        if (wet) effects.drip(view.at);
        else if (terrain(this.battle, event.to) !== 'water') effects.puff(view.at.clone().setY(0), event.drag ? 3 : 4, 0.34);
        break;
      }
      case 'bump': {
        const view = this.units.get(event.id);
        if (!view) return;
        const home = view.at.clone();
        const by = step({ x: 0, y: 0 }, event.dir);
        signals.sound('bump');
        await this.glide(view, home.clone().add(new Vector3(by.x * 0.32, 0, by.y * 0.32)), 0.07);
        view.knock = home.clone().add(new Vector3(by.x * 0.5, 0, by.y * 0.5));
        const other = event.into === undefined ? undefined : this.units.get(event.into);
        if (other) other.knock = view.knock;
        effects.pow(view.at.clone().add(new Vector3(by.x * 0.3, 0.5, by.y * 0.3)), 0xffffff, 0.6);
        effects.shake = Math.max(effects.shake, 0.1);
        await this.glide(view, home, 0.1);
        break;
      }
      case 'splash':
        effects.splash(new Vector3(event.at.x, SEA, event.at.y));
        signals.sound('splash');
        await this.dip(event.id);
        break;
      case 'die': {
        const view = this.units.get(event.id);
        if (!view) return;
        this.units.delete(event.id);
        if (this.carriesDark(view)) this.shadow();
        if (view.unit.side === 'foe' && FOES[view.unit.kind as FoeKind].pulls) {
          await this.swimOff(view);
          break;
        }
        signals.sound(event.drowned ? 'sink' : view.unit.side === 'crew' ? 'down' : view.unit.kind === 'choir' ? 'use-hymn' : 'shatter');
        if (view.unit.side === 'foe' && FOES[view.unit.kind as FoeKind].bursts && !event.drowned) {
          // Nothing of it is left to fall over: the blast comes at once, or has been.
          this.removeUnit(view);
          break;
        }
        void this.fall(view, event.drowned, () => signals.sound('shatter'));
        await this.wait(view.unit.kind === 'choir' ? 1.7 : FOES[view.unit.kind as FoeKind]?.boss ? 1.5 : view.unit.side === 'crew' ? 0.6 : 0.2);
        break;
      }
      case 'leave': {
        const view = this.units.get(event.id);
        if (!view) return;
        await this.one({ t: 'move', id: event.id, path: event.path });
        this.units.delete(event.id);
        await this.slip(view, event.into);
        break;
      }
      case 'boom':
        this.source = new Vector3(event.at.x, 0, event.at.y);
        if (event.thorns) effects.burst(this.source);
        else effects.boom(this.source);
        signals.sound('boom');
        await this.wait(0.22);
        break;
      case 'prop': {
        let view = this.props.get(event.prop.id);
        if (!view) {
          view = propView(event.prop);
          this.props.set(event.prop.id, view);
          this.root.add(view.root);
        }
        const had = this.battle.props.find(({ id }) => id === event.prop.id)?.hp;
        view.set(event.prop);
        signals.sound(event.prop.hp === 0 ? 'shatter' : event.prop.kind === 'pump' ? 'flood' : event.prop.kind !== 'lamp' ? 'bump' : event.prop.lit ? 'lamp' : 'snuffed');
        const at = new Vector3(event.prop.x, 0.8, event.prop.y);
        if (event.prop.lit) effects.spark({ at, color: 0xffc866, count: 14, size: 0.16, speed: 0.8, up: 1.2 });
        else if (event.prop.hp !== undefined && had !== undefined) {
          view.shake();
          effects.spray({ at, color: 0xd9b27a, count: event.prop.hp === 0 ? 26 : 10, size: 0.14, speed: 1.6, up: 1.6 });
          signals.float(at, `−${had - event.prop.hp}`, 'hurt');
        } else if (event.prop.kind === 'pump') effects.splash(new Vector3(event.prop.x + 0.2, 0.1, event.prop.y + 0.1), 0.8);
        else if (event.prop.kind === 'lamp') {
          // Seen from the corner of an eye as well: this is what loses missions.
          effects.puff(at, 5, 0.36, 0x7c8a90);
          effects.ring(at.clone().setY(0.05), 0xff8f78, 0.9, 0.9);
          signals.float(at, t('Out!'), 'out');
        }
        this.battle = { ...this.battle, props: [...this.battle.props.filter(({ id }) => id !== event.prop.id), event.prop] };
        this.relight(this.battle);
        await this.wait(0.22);
        break;
      }
      case 'heel':
        signals.sound('heel');
        if (!this.still) this.stage.leans = event.dir === 1 ? 0.11 : -0.11;
        effects.shake = Math.max(effects.shake, 0.12);
        await this.wait(0.45);
        // By then the next turn may have begun, with a list of its own.
        void this.wait(0.7).then(() => { if (Math.abs(this.stage.leans) > 0.1) this.stage.leans = 0; });
        break;
      case 'dive': {
        const view = this.units.get(event.id);
        if (!view) return;
        const half = (view.unit.size - 1) / 2;
        const swim = async (from: number, to: number): Promise<void> => {
          for (let k = 0; k < 1 && !this.stopped;) {
            await this.wait(0);
            k = Math.min(1, k + this.lastStep / 0.42);
            view.sunk = from + (to - from) * k * k * (3 - 2 * k);
          }
        };
        signals.sound('sink');
        effects.splash(new Vector3(event.to.x < this.battle.w / 2 ? this.battle.w - 1.5 : 0.5, SEA, view.at.z), 1.5);
        await swim(0, 1);
        view.unit = { ...view.unit, x: event.to.x, y: event.to.y };
        view.at.set(event.to.x + half, 0, event.to.y + half);
        view.turn = view.turnGoal = event.to.x < this.battle.w / 2 ? Math.PI / 2 : -Math.PI / 2;
        effects.splash(view.at.clone().setY(SEA), 1.5);
        signals.sound('splash');
        await swim(1, 0);
        break;
      }
      case 'roll': {
        const view = this.props.get(event.id);
        if (!view) return;
        const from = view.root.position.clone();
        const to = new Vector3(event.to.x, 0, event.to.y);
        signals.sound('rolling');
        let k = 0;
        while (k < 1 && !this.stopped) {
          await this.wait(0);
          k = Math.min(1, k + this.lastStep / 0.16);
          view.root.position.lerpVectors(from, to, k);
        }
        if (terrain(this.battle, event.to) === 'water') {
          effects.splash(to.setY(SEA));
          signals.sound('splash');
        }
        this.battle = { ...this.battle, props: this.battle.props.map((prop) => (prop.id === event.id ? { ...prop, x: event.to.x, y: event.to.y } : prop)) };
        break;
      }
      case 'gone': {
        this.removeProp(event.id);
        this.battle = { ...this.battle, props: this.battle.props.filter(({ id }) => id !== event.id) };
        break;
      }
      case 'pickup': {
        const prop = this.battle.props.find(({ id }) => id === event.prop);
        this.removeProp(event.prop);
        if (prop) {
          const at = new Vector3(prop.x, 0.5, prop.y);
          effects.spark({ at, color: 0xffd98a, count: 18, size: 0.16, up: 2 });
          // Over the head of whoever opened it: the face is glad as well.
          const finder = this.units.get(event.id);
          const said = this.battle.goal.kind !== 'watch' ? t('+{n} salvage', { n: 1 }) : finder ? refilled(finder.unit, event.filled ?? []) : '';
          if (said) signals.float(finder ? finder.at.clone().setY(this.stage.aloft(finder.figure.top)) : at, said, 'good');
        }
        signals.sound('pickup');
        await this.wait(0.2);
        break;
      }
      case 'terrain': {
        const ground = [...this.battle.terrain];
        for (const cell of event.cells) {
          ground[cell.y * this.battle.w + cell.x] = event.terrain;
          if (event.terrain === 'water') effects.splash(new Vector3(cell.x, SEA, cell.y), 1, Math.random() * 0.15);
        }
        this.battle = { ...this.battle, terrain: ground };
        this.board.rebuild(this.battle);
        if (event.terrain === 'water' && !event.raft) {
          signals.sound('flood');
          effects.shake = 0.2;
          await this.wait(0.5);
        }
        break;
      }
      case 'fire':
        this.battle = { ...this.battle, fire: event.fire };
        this.relight(this.battle);
        break;
      case 'marks':
        this.battle = { ...this.battle, marks: event.marks };
        if (event.marks.length > 0) signals.sound('rumble');
        break;
      case 'emerge': {
        const view = this.addUnit(event.unit);
        view.at.y = -1.3;
        const at = new Vector3(event.unit.x, 0, event.unit.y);
        effects.spray({ at, color: 0xdfe8e6, count: 24, up: 3.4, speed: 1.4, size: 0.13 });
        effects.puff(at, 6, 0.46);
        effects.ring(at.clone().setY(0.05), 0xb58cff, 0.9);
        signals.sound('emerge');
        await this.glide(view, this.place(event.unit), 0.32);
        if (this.carriesDark(view)) this.shadow();
        break;
      }
      case 'intents': {
        const view = this.units.get(event.id);
        if (view) view.unit = { ...view.unit, intents: event.intents };
        // Of two attacks the one that goes in a direction says where it looks.
        const aim = event.intents.map((intent) => intent.aim).find((one) => 'dir' in one);
        if (view && aim && 'dir' in aim) view.turnGoal = FACING[aim.dir];
        const prey = event.intents.map((intent) => intent.aim).find((one) => 'who' in one);
        const seen = prey && 'who' in prey ? this.units.get(prey.who) : undefined;
        if (view && seen) view.turnGoal = Math.atan2(seen.at.x - view.at.x, seen.at.z - view.at.z);
        break;
      }
      case 'flash':
        for (const { x, y } of event.cells) effects.spark({ at: new Vector3(x, 0.7, y), color: 0xbfeaff, count: 14, size: 0.14, up: 1.6 });
        signals.sound('chime');
        await this.wait(0.35);
        break;
      case 'light':
        for (const view of this.units.values()) {
          if (view.unit.side === 'foe') view.lit = cellsOf({ x: Math.round(view.at.x - (view.unit.size - 1) / 2), y: Math.round(view.at.z - (view.unit.size - 1) / 2), size: view.unit.size }).some((cell) => event.light[cell.y * this.battle.w + cell.x] === 1);
        }
        break;
      case 'lodge':
      case 'phase':
      case 'end':
        break;
    }
  }

  private chest(view: UnitView): Vector3 {
    return view.stand.clone().setY(this.stage.aloft(view.figure.height * 0.6));
  }

  /** The side of somebody that a blow comes from, as one sees it. Without a source it comes from the ground. A star there leaves the face alone. */
  private edge({ stand: at, figure, unit }: UnitView, from: Vector3 | null): Vector3 {
    const { front } = this.stage;
    const [dx, dz] = from ? [from.x - at.x, from.z - at.z] : [0, 0];
    const turn = Math.hypot(dx, dz) < 0.3 ? 0 : Math.atan2(dx, dz) - front;
    return new Vector3(Math.sin(turn) * 0.48 * unit.size, this.stage.aloft(figure.height * (0.5 - 0.6 * Math.cos(turn))), figure.near).applyAxisAngle(new Vector3(0, 1, 0), front).add(at);
  }

  /** Where shots leave: the end of whatever points at the target. */
  private muzzle(view: UnitView): Vector3 {
    const { figure, stand: at, turnGoal } = view;
    const { front } = this.stage;
    const [across, up] = [Math.sin(turnGoal - front), -Math.cos(turnGoal - front)];
    const hand = view.unit.side === 'crew' ? figure.hand() * 0.16 : 0;
    return new Vector3(across * 0.36 + hand, this.stage.aloft(figure.height * (0.6 + 0.34 * up)), figure.near).applyAxisAngle(new Vector3(0, 1, 0), front).add(at);
  }

  private async attack(event: Extract<Event, { t: 'attack' }>): Promise<void> {
    const view = this.units.get(event.id);
    if (!view) return;
    const { effects, signals } = this;
    const attack = attackOf(view.unit, event.attack);
    this.source = view.at.clone();
    const last = event.cells.at(-1);
    if ('dir' in event.aim && attack.shape !== 'around' && attack.shape !== 'ring') view.turnGoal = FACING[event.aim.dir];
    else if ('dx' in event.aim && (event.aim.dx || event.aim.dy)) view.turnGoal = Math.atan2(event.aim.dx, event.aim.dy);
    else if ('who' in event.aim && last) view.turnGoal = Math.atan2(last.x - view.at.x, last.y - view.at.z);
    const action = MOTION[event.attack] ?? 'strike';
    const length = view.unit.size === 2 ? 0.75 : action === 'spin' ? 0.62 : 0.5;
    this.stage.look(last ?? { x: view.at.x, y: view.at.z });
    this.act(view, action, length);
    view.using = event.attack;
    signals.sound(`use-${event.attack}`);
    await this.wait(length * 0.36);
    const start = this.muzzle(view);
    const end = last ? new Vector3(last.x, 0.5, last.y) : start;
    if (event.attack === 'rivet') {
      effects.light(start, 0xffc27a, 1.4, 9);
      effects.pow(start, 0xffd45e, 0.5);
      effects.strip('streak', start, end, 0xffd45e, 0.09, 0.2);
      effects.spark({ at: end, color: 0xffd08a, count: 10, size: 0.12, speed: 2 });
    } else if (event.attack === 'harpoon' || event.attack === 'lure' || event.attack === 'rope') {
      await this.fly(event.attack === 'rope' ? 'hook' : event.attack, start, end, { size: event.attack === 'harpoon' ? 0.85 : 0.6, seconds: 0.13, rope: event.attack === 'lure' ? 0x64b49f : 0xe8d9b0 });
    } else if (event.attack === 'weight') {
      await this.fly('weight', start, end, { size: 0.75, high: 1.1, seconds: 0.3, spin: 5 });
      effects.spray({ at: end, color: 0xe8f1ef, count: 12, size: 0.1, up: 1.6 });
    } else if (event.attack === 'sling') {
      await this.fly('stone', start, end, { size: 0.42, high: 0.5, seconds: 0.22, spin: 9 });
      effects.spray({ at: end, color: 0xb8b2a0, count: 8, size: 0.08 });
    } else if (event.attack === 'quill') {
      await this.fly('quill', start, end, { size: 0.8, high: 0.25, seconds: 0.18 });
      effects.spray({ at: end, color: 0xe8f1ef, count: 9, size: 0.09 });
    } else if (event.attack === 'spit') {
      await this.fly('brine', start, end, { size: 0.7, high: 0.1, seconds: 0.24 });
      effects.spray({ at: end, color: 0x9db552, count: 14, size: 0.1 });
    } else if (event.attack === 'flare' || event.attack === 'oil' || event.attack === 'wave' || event.attack === 'spoil') {
      const wet = event.attack === 'wave' || event.attack === 'spoil';
      const target = 'dx' in event.aim ? new Vector3(view.at.x + event.aim.dx - (view.unit.size - 1) / 2, 0.2, view.at.z + event.aim.dy - (view.unit.size - 1) / 2) : end;
      const item = ({ flare: 'flare', oil: 'oil', wave: 'water', spoil: 'brine' } as const)[event.attack];
      await this.fly(item, start, target, { size: wet ? 1.7 : 0.8, high: 1.4, seconds: 0.36, ...(event.attack === 'oil' ? { spin: 7 } : {}) });
      effects.light(target.clone().setY(0.6), wet ? 0x7fd0e0 : 0xff7050, 2.2, 3);
      if (wet) event.cells.forEach((cell) => effects.splash(new Vector3(cell.x, terrain(this.battle, cell) === 'water' ? SEA : 0.03, cell.y)));
      else {
        effects.pow(target.clone().setY(0.3), 0xffb43c, 1.1);
        effects.spark({ at: target, color: 0xffa060, count: 16, size: 0.16, speed: 2.2, up: 2.4 });
      }
    } else if (event.attack === 'arc') {
      effects.light(end, 0x9fd8ff, 3, 5);
      effects.spark({ at: end, color: 0xbfe8ff, count: 18, size: 0.12, speed: 2.8, up: 2.6 });
      for (const cell of event.cells) effects.strip('bolt', start, new Vector3(cell.x, 0.3, cell.y), 0x9fdcff, 0.24, 0.32);
      const pool = this.battle.terrain.flatMap((kind, i) => (kind === 'brine' && event.cells.some((cell) => this.battle.terrain[cell.y * this.battle.w + cell.x] === 'brine') ? [i] : []));
      for (const i of pool.slice(0, 16)) effects.spark({ at: new Vector3(i % this.battle.w, 0.1, Math.floor(i / this.battle.w)), color: 0x9fe0ff, count: 5, size: 0.14, speed: 0.9, up: 1.6 });
    } else if (attack.shape === 'beam') {
      const color = event.attack === 'mirror' ? 0xffd766 : event.attack === 'hymn' ? 0xb79bff : 0x5fcbe0;
      effects.strip('beam', start, end.clone().setY(start.y * 0.8), color, view.unit.size === 2 ? 0.75 : 0.2, 0.5);
      effects.light(end, color, 1.6, 4);
    } else if (attack.last) {
      effects.burst(view.at);
      view.figure.root.visible = false;
    } else if (attack.shape === 'around' || attack.shape === 'ring') {
      const reach = attack.shape === 'ring' ? 3 : view.unit.size === 2 ? 2.2 : 1.6;
      effects.ring(view.at.clone().setY(0.25), event.attack === 'foghorn' || event.attack === 'peal' ? 0xffe0a0 : 0xe8f1ef, reach, 0.5);
      effects.shake = Math.max(effects.shake, view.unit.size === 2 ? 0.25 : 0.1);
    } else if (last) {
      effects.spray({ at: end, color: 0xe8f1ef, count: 5, size: 0.07 });
      if (view.unit.size === 2 || event.attack === 'slam') effects.shake = Math.max(effects.shake, 0.16);
    }
    void this.wait(0.45).then(() => this.stage.look(null));
  }

  /** Something thrown or shot. It points where it flies, or tumbles. A rope follows it and stays for a moment. */
  private async fly(item: Item, from: Vector3, to: Vector3, { size, seconds, high = 0, spin = 0, rope }: { size: number; seconds: number; high?: number; spin?: number; rope?: number }): Promise<void> {
    const sprite = itemSprite(item, size);
    const line = rope === undefined ? null : new Strip('rope', rope, 0.055);
    this.root.add(sprite);
    if (line) this.root.add(line.mesh);
    let k = 0;
    const place = (now: number): Vector3 => {
      const at = from.clone().lerp(to, now);
      at.y += Math.sin(now * Math.PI) * high;
      return at;
    };
    const draw = (): void => {
      const [a, b] = [this.stage.toScreen(place(Math.max(0, k - 0.05))), this.stage.toScreen(place(Math.min(1, k + 0.05)))];
      sprite.position.copy(place(k));
      sprite.material.rotation = spin ? -k * spin : Math.atan2(a.y - b.y, b.x - a.x);
      line?.place(from, sprite.position);
    };
    draw();
    while (k < 1 && !this.stopped) {
      await this.wait(0);
      k = Math.min(1, k + this.lastStep / seconds);
      draw();
    }
    this.root.remove(sprite);
    sprite.material.dispose();
    if (!line) return;
    this.root.remove(line.mesh);
    line.dispose();
    this.effects.strip('rope', from, to, rope!, 0.055, 0.3);
  }

  /** It is not killed. It has had enough: it rears up once more, goes under with a great splash, and is gone. */
  private async swimOff(view: UnitView): Promise<void> {
    const { effects, signals } = this;
    const seconds = 2.4;
    signals.sound('use-surge');
    effects.shake = 0.5;
    const around = (side: number): Vector3 => new Vector3(view.at.x + Math.cos(side * 2.1) * 0.5, SEA, view.at.z + Math.sin(side * 2.1) * 0.5);
    view.hit = 1;
    view.beaten = true;
    for (let [k, waves, bubbles, dived] = [0, 0, 0, false]; k < 1 && !this.stopped;) {
      await this.wait(0);
      k = Math.min(1, k + this.lastStep / seconds);
      this.animate(view, this.lastStep);
      // Up a little, and then all the way down.
      view.figure.root.position.y = 0.22 * Math.sin(Math.min(1, k / 0.35) * Math.PI);
      view.sunk = k < 0.35 ? 0 : Math.min(1, ((k - 0.35) / 0.4) ** 2);
      if (!dived && k >= 0.35) {
        dived = true;
        effects.splash(new Vector3(view.at.x, SEA, view.at.z + 0.3), 2.1);
        signals.sound('sink');
        effects.shake = 0.7;
      }
      if (k > 0.3 && k < 0.8 && (k - 0.3) * 14 > waves) {
        effects.splash(around(waves), 0.8);
        if (waves % 3 === 0) signals.sound('splash');
        waves += 1;
      }
      if (k >= 0.72 && (k - 0.72) * 40 > bubbles) {
        bubbles += 1;
        effects.bubble(new Vector3(view.at.x + Math.sin(bubbles * 2.4) * 0.5, -0.3, view.at.z + 0.2 + Math.cos(bubbles * 1.7) * 0.4));
      }
    }
    this.removeUnit(view);
  }

  private async fall(view: UnitView, drowned: boolean, shatter: () => void): Promise<void> {
    const { root, skin, height } = view.figure;
    const big = view.unit.size === 2;
    const crew = view.unit.side === 'crew';
    const voice = view.unit.kind === 'choir' && !drowned;
    view.beaten = true;
    const seconds = voice ? 1.9 : drowned ? 1 : big ? 1.5 : crew ? 1.1 : 0.7;
    const burst = (): void => {
      const at = this.chest(view);
      this.effects.salt(at, big ? 60 : voice ? 30 : 12);
      this.effects.shards(at, big ? 16 : voice ? 12 : 6, big ? 0.55 : voice ? 0.4 : 0.28, big ? 2 : voice ? 1.3 : 0.8);
      this.effects.puff(view.at.clone(), big ? 12 : voice ? 8 : 5, big ? 1 : 0.5);
      view.hit = 1;
    };
    if (voice) {
      // One last note, with its arms wide open.
      view.action = 'shoot';
      view.since = 0;
      view.length = seconds;
    } else if (!drowned && !crew) burst();
    if (big) this.effects.shake = 0.5;
    let [k, bang, dust] = [0, 0, false];
    while (k < 1 && !this.stopped) {
      await this.wait(0);
      k = Math.min(1, k + this.lastStep / seconds);
      this.animate(view, this.lastStep);
      if (drowned) {
        // It drops in, comes up once more, and is gone.
        root.position.y = -0.36 * Math.min(1, k * 6);
        view.sunk = Math.min(1, 0.35 + 0.65 * k * k + 0.12 * Math.sin(k * 11) * (1 - k));
        skin.own.uSunk.value = 1;
        if (k * 7 > bang) {
          bang += 1;
          this.effects.bubble(new Vector3(view.at.x + Math.sin(bang * 2.7) * 0.22, -0.3, view.at.z + 0.24));
        }
        if (!dust && k > 0.66) {
          // The water closes over it.
          dust = true;
          this.effects.splash(new Vector3(view.at.x, SEA, view.at.z), big ? 1 : 0.5);
        }
      } else {
        // A big one cracks here and there before it goes to pieces.
        const whole = voice ? 0.62 : big ? 0.45 : 0;
        view.fall = Math.max(0, (k - whole) / (1 - whole));
        if (big && k < whole && k * 9 > bang) {
          bang += 1;
          view.hit = 0.7;
          this.effects.pow(new Vector3(view.at.x + Math.sin(bang * 2.4) * 0.6, height * (0.35 + 0.2 * (bang % 3)), view.at.z + 0.5), 0xffd45e, 1);
        }
        if (voice && k < whole && k * 7 > bang) {
          bang += 1;
          this.effects.ring(view.at.clone().setY(0.3), 0xb79bff, 1 + bang * 0.35, 0.8);
          this.effects.spark({ at: this.chest(view), color: 0xffd9a0, count: 9, speed: 0.4, up: 2.4, size: 0.2, gravity: -1, life: 1, spread: 0.3 });
        }
        if (voice && !dust && k >= whole) {
          dust = true;
          burst();
          shatter();
        }
        if (crew && !dust && view.fall > 0.58) {
          dust = true;
          this.effects.puff(view.at.clone(), 5, 0.4);
        }
      }
      skin.own.uGone.value = Math.max(0, view.fall - 0.8) * 5;
    }
    this.removeUnit(view);
  }

  /** The shapes stay for the next one of its kind. */
  private removeUnit({ figure }: UnitView): void {
    this.root.remove(figure.root);
    figure.skin.dispose();
    figure.free();
  }

  private removeProp(id: number): void {
    const view = this.props.get(id);
    if (!view) return;
    this.root.remove(view.root);
    release(view.root);
    this.props.delete(id);
  }

  private animate(view: UnitView, dt: number): void {
    const { figure, unit } = view;
    // A face in pain needs its time, also when somebody hurries.
    view.since += view.action === 'hurt' ? dt / Math.sqrt(Math.max(1, this.speed)) : dt;
    const k = view.since / view.length;
    if (k >= 1) view.action = 'idle';
    // Whoever is hit turns round at once: a pain that one sees from behind is none.
    view.calm = view.action === 'hurt' ? 1 : view.walk > 0 || view.action !== 'idle' ? 0 : view.calm + dt;
    // Between orders people turn to the player, or one would see nothing but backs: they always walk away from the camera.
    const rests = unit.side === 'crew' && view.calm > 0.3;
    const { front } = this.stage;
    const goal = rests ? front + Math.sin(view.turnGoal - front) * 0.5 : view.turnGoal;
    view.look += ((rests ? 1 : 0) - view.look) * Math.min(1, dt * 8);
    let turn = (goal - view.turn) % (Math.PI * 2);
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    view.turn += turn * Math.min(1, dt * 14);
    view.hit = Math.max(0, view.hit - dt * 5);
    view.crust += ((unit.side === 'foe' && !view.lit ? 1 : 0) - view.crust) * Math.min(1, dt * 4);
    figure.root.position.copy(this.stood(view));
    figure.root.rotation.y = front;
    // A blow squeezes the body for a moment, as in a cartoon.
    const squeeze = this.still ? 0 : view.action === 'hurt' ? squash(view.since) * (unit.size === 2 ? 0.1 : 0.2) : Math.sin(Math.min(1, view.hit) * Math.PI) * 0.16;
    const size = unit.kind === 'undertow' ? 1.08 : unit.kind === 'wake' ? 1.2 : 1;
    figure.root.scale.set(size * (1 + squeeze * 0.75), size * (1 - squeeze), size * (1 + squeeze * 0.75));
    figure.skin.own.uHit.value = view.hit ** 3 * 0.85;
    figure.skin.own.uCrust.value = view.crust;
    figure.skin.own.uRim.value = this.gloomy && DUSKY.has(unit.kind) ? view.crust : 0;
    figure.skin.own.uOurs.value = unit.side === 'crew' ? 1 : 0;
    if (swims(unit)) {
      view.afloat += ((terrain(this.battle, { x: Math.round(view.at.x), y: Math.round(view.at.z) }) === 'water' ? (unit.size === 2 ? 0.02 : 0.24) : 0) - view.afloat) * Math.min(1, dt * 12);
      figure.skin.own.uSunk.value = view.sunk > 0 || view.afloat > 0.02 ? 1 : 0;
    } else if (unit.side === 'crew') figure.skin.own.uSunk.value = view.sunk > 0 ? 1 : 0;
    const time = shared.uTime.value + unit.id * 1.7;
    const tense = unit.intents.length > 0;
    // The last note of the Choir is not a cry.
    const face: Face = view.beaten ? (view.action === 'shoot' ? 'still' : 'hurt') : view.action === 'hurt' && k < 0.8 ? 'hurt' : tense || view.action !== 'idle' ? 'mean' : 'still';
    figure.pose({ face, stuck: (unit.stuck ?? 0) >= this.battle.turn, time: this.still ? unit.id : time, walk: view.walk, stride: view.stride, action: view.action, using: view.action === 'idle' ? undefined : view.using, k: Math.min(1, k), tense: tense ? 1 : 0, look: view.look, turn: view.turn - front + (view.action === 'spin' && !this.still ? spun(k) * Math.PI * 2 : 0), fall: view.fall, sunk: Math.max(view.sunk, view.afloat) });
    if (unit.side === 'crew') {
      const lantern = shared.uLantern.value[CREW_LIGHT[unit.kind as CrewKind]]!;
      lantern.set(view.at.x, 0.75, view.at.z, unit.hp > 0 ? 1 : 0);
    }
  }

  update(dt: number): void {
    const time = shared.uTime.value;
    shared.uFlicker.value = this.still ? 1 : 0.94 + 0.04 * Math.sin(time * 9.1) + 0.03 * Math.sin(time * 23.7);
    const quick = dt * this.speed;
    this.lastStep = quick;
    for (const timer of [...this.timers]) {
      timer.left -= quick;
      if (timer.left > 0) continue;
      this.timers.splice(this.timers.indexOf(timer), 1);
      timer.done();
    }
    for (const kind of PEOPLE) if (![...this.units.values()].some((view) => view.unit.kind === kind)) shared.uLantern.value[CREW_LIGHT[kind]]!.w *= 0.9;
    for (const view of this.units.values()) this.animate(view, quick);
    const { front } = this.stage;
    this.spread(dt);
    this.reveal(dt);
    this.shift?.update(this.still ? 1 : time, front);
    for (const [id, { root, update }] of this.props) {
      root.rotation.y = front;
      update(dt);
      const chest = this.battle.props.find((prop) => prop.id === id && prop.kind === 'crate');
      if (chest) this.peep(chest, root, dt);
    }
    this.flames.update(this.still ? 1 : time, front, this.still ? 1 : Math.min(1, dt * 14));
    this.halos.update(dt, this.still);
    this.effects.burn(this.fires, dt * Math.min(1, this.speed));
    if (!this.still) this.effects.drift(this.battle.w, this.battle.h, dt);
    // Whoever hurries sees them sooner over, or the smoke of one blast would hide the next. Not three times as fast: nobody could see them.
    this.effects.update(dt * Math.min(this.speed, Math.sqrt(this.speed)));
    this.effects.scale = this.stage.scale;
    this.effects.turned = front;
    this.field.update(dt);
    this.stage.lightning = this.weather.update(dt, this.still);
    this.stage.shake = this.still ? 0 : this.effects.shake;
  }

  /** Works out where it is drawn. */
  private stood({ at, stand, aside, back }: UnitView): Vector3 {
    const { front } = this.stage;
    const [cos, sin] = [Math.cos(front), Math.sin(front)];
    return stand.set(at.x + aside * cos - back * sin, at.y, at.z - aside * sin - back * cos);
  }

  /** A creature that stands on a chest would hide it, so the chest looks out behind its shoulder. */
  private peep(chest: Cell, root: Object3D, dt: number): void {
    const { front } = this.stage;
    const on = [...this.units.values()].find(({ unit, at }) => unit.side === 'foe' && Math.max(Math.abs(at.x - chest.x), Math.abs(at.z - chest.y)) < 0.5 * unit.size);
    const [across, back] = on ? [on.aside > 0.05 ? -0.36 : 0.36, 0.42] : [0, 0];
    const share = this.still ? 1 : Math.min(1, dt * 8);
    root.position.x += (chest.x + across * Math.cos(front) - back * Math.sin(front) - root.position.x) * share;
    root.position.z += (chest.y - across * Math.sin(front) - back * Math.cos(front) - root.position.z) * share;
  }

  /** Two creatures one behind the other must not look like one long one: the one behind looks out at the side, to the left and to the right in turns. */
  private spread(dt: number): void {
    const { front } = this.stage;
    const [cos, sin] = [Math.cos(front), Math.sin(front)];
    for (const view of this.units.values()) {
      const { unit, at } = view;
      let side = 0;
      let left = false;
      let right = false;
      if (unit.side === 'foe' && unit.size === 1) {
        for (const other of this.units.values()) {
          if (other === view) continue;
          const half = (other.unit.size - 1) / 2;
          const across = (other.at.x - at.x) * cos - (other.at.z - at.z) * sin;
          const near = (other.at.x - at.x) * sin + (other.at.z - at.z) * cos;
          if (other.unit.side === 'foe' && Math.abs(across) < 0.4 + half && near > 0.5 && near < 1.5 + half) side = Math.round(at.x * sin + at.z * cos) % 2 === 0 ? 1 : -1;
          if (Math.abs(near) < 0.5 + half && Math.abs(across) < 1.4 + half) {
            left ||= across < 0;
            right ||= across >= 0;
          }
        }
        // Not into whoever stands beside it, if there is room on the other side.
        if (left !== right && side) side = left ? 1 : -1;
      }
      const share = Math.min(1, dt * 7);
      view.aside += (side * 0.2 - view.aside) * share;
      view.back += ((side ? 0.13 : 0) - view.back) * share;
    }
  }

  /** Whom the explanation or the card is about. It has to be seen, also where others lose no more than their feet. */
  about: number | null = null;

  /** Whoever is covered by somebody taller is seen through them. Not at the first touch, and not all at once: people walk past each other. */
  private reveal(dt: number): void {
    const { front } = this.stage;
    const [cos, sin] = [Math.cos(front), Math.sin(front)];
    for (const { stand: at, figure, outline, head } of this.units.values()) {
      const { gaze } = figure;
      outline.x = at.x * cos - at.z * sin;
      outline.near = head.near = at.x * sin + at.z * cos + figure.near;
      outline.foot = at.y * Math.cos(this.stage.pitch) - outline.near * Math.sin(this.stage.pitch);
      outline.top = outline.foot + figure.top * Math.cos(PITCH);
      head.x = outline.x + gaze.x;
      head.wide = gaze.w / 2;
      head.foot = outline.foot + gaze.y - gaze.h / 2;
      head.top = head.foot + gaze.h;
    }
    for (const view of this.units.values()) {
      // The face counts as much as all the rest: somebody without feet is still somebody.
      const hidden = Math.max(veiled(view.outline, this.units), view.head.wide > 0 ? veiled(view.head, this.units) : 0);
      const goal = Math.min(1, Math.max(0, (hidden - (view.unit.id === this.about ? 0.05 : 0.3)) / 0.12));
      view.through += (goal - view.through) * Math.min(1, dt * 6);
      view.figure.peek(view.through);
      view.figure.edge(view.unit.side === 'foe' && this.covers(view));
    }
  }

  /** Is there a creature behind this one that it hides a part of? */
  private covers({ outline }: UnitView): boolean {
    for (const { unit, outline: other } of this.units.values()) {
      if (unit.side === 'foe' && other.near < outline.near && Math.abs(other.x - outline.x) < other.wide + outline.wide && other.foot < outline.top && other.top > outline.foot) return true;
    }
    return false;
  }

  /** Whoever is nearest to a point of the screen, if a finger there can mean them. */
  unitUnder(x: number, y: number): Unit | null {
    let best: { unit: Unit; far: number } | null = null;
    for (const view of this.units.values()) {
      const foot = this.stage.toScreen(view.stand.clone());
      const head = this.stage.over(view.stand, view.figure.height, view.figure.near);
      const tall = Math.hypot(head.x - foot.x, head.y - foot.y);
      // Distance to the line from the feet to the head.
      const along = Math.min(1, Math.max(0, ((x - foot.x) * (head.x - foot.x) + (y - foot.y) * (head.y - foot.y)) / Math.max(1, tall * tall)));
      const far = Math.hypot(x - foot.x - (head.x - foot.x) * along, y - foot.y - (head.y - foot.y) * along);
      if (far > tall * (view.unit.size === 2 ? 0.52 : 0.28) + 6) continue;
      if (!best || far < best.far) best = { unit: view.unit, far };
    }
    return best?.unit ?? null;
  }

  /**
   * Whoever is drawn at this point of the screen, to a pixel or as many as a finger is wrong by. Of two the one in front. As long as the
   * drawings are on their way it is whoever is about there.
   */
  drawnAt(x: number, y: number, slack = SLACK): Unit | null {
    for (const wrong of slack > 0 ? [0, slack] : [0]) {
      let front: UnitView | null = null;
      for (const view of this.units.values()) if ((!front || front.outline.near < view.outline.near) && this.touches(view, x, y, wrong)) front = view;
      if (front) return front.unit;
    }
    return null;
  }

  /** Everybody who is drawn there, also those of whom somebody else hides that part. The one in front comes first. */
  allAt(x: number, y: number): Unit[] {
    return [...this.units.values()].filter((view) => this.touches(view, x, y, SLACK)).sort((one, two) => two.outline.near - one.outline.near).map(({ unit }) => unit);
  }

  private touches({ unit, stand, figure }: UnitView, x: number, y: number, wrong: number): boolean {
    const foot = this.stage.over(stand, 0, figure.near);
    // As long as one cell is on the screen, there.
    const long = foot.y - this.stage.over(stand, 1 / Math.cos(PITCH), figure.near).y;
    const [dx, dy] = [(x - foot.x) / long / figure.root.scale.x, (foot.y - y) / long / figure.root.scale.y];
    if (Math.abs(dx) > figure.wide * 2 + 0.5 || dy < -0.6 || dy > figure.top + 0.5) return false;
    const off = wrong / long;
    const ring = wrong === 0 ? [[0, 0] as const] : AROUND;
    return ring.some(([ox, oy]) => figure.on(dx + ox * off, dy + oy * off) ?? this.outlined(x, y) === unit);
  }

  /** Whoever stands about there: a body with a round head and some room at its feet. Of two the one in front. */
  outlined(x: number, y: number): Unit | null {
    let front: UnitView | null = null;
    for (const view of this.units.values()) {
      const { stand: at, figure, outline } = view;
      const foot = this.stage.over(at, 0, figure.near);
      const wide = figure.wide * this.across * 1.15;
      const tall = foot.y - this.stage.over(at, figure.top, figure.near).y;
      // A body is round at the top. Below it are the feet, and a finger is not that exact.
      const [off, up] = [Math.abs(x - foot.x) / wide, (foot.y - y) / tall];
      if (up < -0.06 || off > 1 || up > 1 - 0.35 * off * off || (front && front.outline.near >= outline.near)) continue;
      front = view;
    }
    return front?.unit ?? null;
  }

  /**
   * Is there room for a finger on the ground of this cell, with no creature in front of it? Room is a free square: a thin rim around
   * somebody is much ground that no finger gets to. Only a creature can make it not so.
   */
  fair(cell: Cell): boolean {
    const step = 2;
    const corners = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([dx, dy]) => this.screen({ x: cell.x + dx!, y: cell.y + dy! }));
    const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const wide = Math.floor((Math.max(...xs) - left) / step) + 1;
    /** For every point of the row before: how long the side of the square is that ends there, of the ground and of what is free of it. */
    let [bare, above] = [Array<number>(wide).fill(0), Array<number>(wide).fill(0)];
    let [most, room] = [0, 0];
    const side = (on: boolean, i: number, row: readonly number[], before: readonly number[]): number => (on ? 1 + Math.min(before[i]!, i > 0 ? before[i - 1]! : 0, i > 0 ? row[i - 1]! : 0) : 0);
    for (let y = top; y <= Math.max(...ys); y += step) {
      const [ground, free]: [number[], number[]] = [[], []];
      for (let i = 0; i < wide; i++) {
        const x = left + i * step;
        const at = this.stage.pick(x, y);
        const here = at !== null && at.x === cell.x && at.y === cell.y;
        ground.push(side(here, i, ground, bare));
        free.push(side(here && this.drawnAt(x, y)?.side !== 'foe', i, free, above));
        if (free[i]! * step >= FINGER) return true;
        [most, room] = [Math.max(most, ground[i]!), Math.max(room, free[i]!)];
      }
      [bare, above] = [ground, free];
    }
    return room >= most * ENOUGH;
  }

  /** How wide a cell is on the screen, in pixels. */
  private get across(): number {
    const [one, next] = [0, 1].map((x) => this.screen({ x, y: 4 }));
    return Math.hypot(next!.x - one!.x, next!.y - one!.y);
  }

  /** Near the middle of this cell, so that no other can be meant? Within is a share of the cell. */
  inside(cell: Cell, x: number, y: number, within: number): boolean {
    const middle = this.screen(cell);
    return Math.hypot(x - middle.x, y - middle.y) < this.across * within;
  }

  /** Is this point of the screen on a lamp, from its foot to its light? Exactly there, or as near as a finger gets. */
  onLamp(lamp: Cell, x: number, y: number, exact: boolean): boolean {
    const foot = this.screen(lamp);
    const top = this.stage.over(new Vector3(lamp.x, 0, lamp.y), (LAMP_HEIGHT * Math.cos(this.stage.pitch)) / Math.cos(PITCH), 0.16);
    const tall = Math.hypot(top.x - foot.x, top.y - foot.y);
    const along = Math.min(1, Math.max(0, ((x - foot.x) * (top.x - foot.x) + (y - foot.y) * (top.y - foot.y)) / Math.max(1, tall * tall)));
    return Math.hypot(x - foot.x - (top.x - foot.x) * along, y - foot.y - (top.y - foot.y) * along) < tall * (exact ? 0.2 : 0.3) + (exact ? 0 : 4);
  }

  /** The top of a figure on the screen. */
  head(id: number): { x: number; y: number } | null {
    const view = this.units.get(id);
    return view ? this.stage.over(view.stand, view.figure.height, view.figure.near) : null;
  }

  /** The middle of a cell on the screen. */
  screen(cell: Cell): { x: number; y: number } {
    return this.stage.toScreen(new Vector3(cell.x, 0, cell.y));
  }
}
