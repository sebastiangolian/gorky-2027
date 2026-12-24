import { same, step, type Cell, type Dir } from './core/grid';
import type { AttackId } from './game/attacks';
import { allowed, floodRow, run } from './game/battle';
import { at, attackOf, blockAt, cellsOf, covered, lampsBy, reachable, struck, targets, terrain, unitAt, unitById } from './game/board';
import { CREW, FOES, type CrewKind, type FoeKind } from './game/kinds';
import type { Battle, Command, Unit } from './game/state';
import type { Marks, Theme } from './render/board';
import { portrait } from './render/portraits';
import type { Stage } from './render/stage';
import { BattleView } from './render/view';
import type { Weather } from './render/weather';
import { Hud, type Forecast, type HudState } from './ui/hud';

export interface PlayOptions {
  battle: Battle;
  theme: Theme;
  weather?: Weather | undefined;
  goalText: string;
  rewinds: number;
  sound: (name: string) => void;
  /** Lines that teach, by turn. */
  tips?: Partial<Record<number, string>>;
  /** Creatures the player knows. New ones are introduced and added. */
  met: FoeKind[];
  onPause: () => void;
  /** The moment the battle is decided, before anything is shown, so that closing the page cannot take it away. */
  onDecided: (battle: Battle) => void;
  /** Later, when the last blow has been shown. */
  onEnd: (battle: Battle) => void;
  /** Called after everything that changes the battle, so that it can be kept. */
  onChange: (battle: Battle, rewinds: number) => void;
}

/** One mission as the player sees it: taps go in, commands go to the rules, events go to the view. */
export class Play {
  readonly view: BattleView;
  readonly hud: Hud;
  battle: Battle;
  busy = false;
  private selected: number | null = null;
  private attack: AttackId | null = null;
  /** A command that waits for the second tap. */
  private pending: Command | null = null;
  private looked: number | null = null;
  /** The creature being introduced, if that is why it is looked at. */
  private fresh: number | null = null;
  private readonly undos: Battle[] = [];
  private turns: Battle[];
  private rewinds: number;
  private forecast = new Map<number, Forecast>();
  private over = false;
  /** This battle has been left. Whatever is still being shown must not touch the game any more. */
  private gone = false;
  /** The cell chosen with the arrow keys. Nobody sees it until the first arrow. */
  private cursor: Cell | null = null;
  /** The creatures are having their turn. */
  private theirs = false;

  constructor(private readonly stage: Stage, parent: HTMLElement, private readonly options: PlayOptions) {
    this.battle = options.battle;
    this.turns = [options.battle];
    this.rewinds = options.rewinds;
    this.hud = new Hud(parent, {
      select: (id) => this.select(id),
      choose: (attack) => this.choose(attack),
      confirm: () => void this.confirm(),
      cancel: () => this.cancel(),
      undo: () => this.undo(),
      rewind: () => this.rewind(),
      end: () => this.end(),
      pause: options.onPause,
    });
    this.hud.goalText = options.goalText;
    this.view = new BattleView(stage, this.battle, options.theme, {
      sound: options.sound,
      float: (place, text, kind) => this.hud.float(place, stage, text, kind),
    }, options.weather);
    this.selected = this.crew()[0]?.id ?? null;
    const boss = this.battle.units.find((unit) => unit.side === 'foe' && FOES[unit.kind as FoeKind].boss);
    if (boss && this.battle.turn === 1) void this.meet(boss);
    else {
      this.introduce();
      this.refresh();
    }
  }

  private async meet(boss: Unit): Promise<void> {
    this.busy = true;
    this.refresh();
    this.hud.announce(FOES[boss.kind as FoeKind].name, 'foes slow');
    this.options.sound(boss.kind === 'toll' ? 'use-peal' : boss.kind === 'choir' ? 'use-hymn' : 'use-surge');
    await this.view.entrance(boss);
    if (this.gone) return;
    this.view.speed = 1;
    this.busy = false;
    this.refresh();
  }

  /** Shows one creature the player has not seen before. Tips of the first turns go first. */
  private introduce(): void {
    if (this.options.tips?.[this.battle.turn] && this.battle.turn === 1) return;
    const foe = this.battle.units.find((unit) => unit.side === 'foe' && !this.options.met.includes(unit.kind as FoeKind));
    if (!foe) return;
    this.options.met.push(foe.kind as FoeKind);
    this.looked = this.fresh = foe.id;
  }

  private crew(): Unit[] {
    return this.battle.units.filter((unit) => unit.side === 'crew');
  }

  private get unit(): Unit | null {
    return this.selected === null ? null : unitById(this.battle, this.selected) ?? null;
  }

  /** Works out everything that is drawn from the state of the battle. */
  refresh(): void {
    const { battle, unit } = this;
    const marks: Marks = {};
    this.forecast = new Map();
    if (!this.busy && !this.over) {
      const danger = new Set<number>();
      const path = new Set<number>();
      for (const foe of battle.units) {
        if (foe.side !== 'foe' || (this.looked !== null && this.looked !== foe.id)) continue;
        for (const intent of foe.intents) {
          const attack = attackOf(foe, intent.attack);
          const cells = covered(battle, foe, attack, intent.aim);
          for (const cell of cells) path.add(at(battle, cell));
          for (const cell of struck(attack, cells)) danger.add(at(battle, cell));
        }
      }
      for (const cell of danger) path.delete(cell);
      marks.danger = danger;
      marks.path = path;
      const row = floodRow(battle);
      if (row !== null && battle.turn >= battle.flood! - 1) marks.flood = Array.from({ length: battle.w }, (_, x) => ({ x, y: row })).filter((cell) => terrain(battle, cell) !== 'wall').map((cell) => at(battle, cell));
      if (this.pending && this.pending.do !== 'end') this.aimAt(this.pending, marks);
      else if (unit && this.attack) marks.aim = targets(battle, unit, this.attack).map((cell) => at(battle, cell));
      else if (unit && !unit.moved && this.looked === null) marks.walk = reachable(battle, unit).filter(({ path: way }) => way.length > 0).map((cell) => at(battle, cell));
      if (!this.pending || this.pending.do === 'end') this.forecast = this.foresee();
      const looked = this.looked === null ? undefined : unitById(battle, this.looked);
      // Where the creature could go after its attack.
      if (looked && !this.pending) marks.reach = reachable(battle, looked).filter(({ path: way }) => way.length > 0).flatMap((cell) => cellsOf({ ...cell, size: looked.size })).map((cell) => at(battle, cell));
      if (unit && !this.pending) marks.chosen = [at(battle, unit)];
    }
    if (this.cursor && !this.busy) marks.cursor = [at(battle, this.cursor)];
    this.view.mark(marks);
    this.hud.draw(this.state());
  }

  /** What the creatures' turn will do to people where they stand now. */
  private foresee(): Map<number, Forecast> {
    const coming = new Map<number, Forecast>();
    const { battle: after } = run(this.battle, { do: 'end' });
    for (const unit of this.crew()) {
      const later = unitById(after, unit.id);
      const loss = unit.hp - (later?.hp ?? 0);
      if (loss > 0) coming.set(unit.id, { loss, dies: !later, heal: 0, threat: true });
    }
    return coming;
  }

  private aimAt(command: Command, marks: Marks): void {
    const { battle } = this;
    const { battle: after } = run(battle, command);
    for (const unit of battle.units) {
      const later = unitById(after, unit.id);
      const change = (later?.hp ?? 0) - unit.hp;
      if (change !== 0) this.forecast.set(unit.id, { loss: Math.max(0, -change), heal: Math.max(0, change), dies: !later, threat: false });
    }
    if (command.do === 'attack') {
      const unit = unitById(battle, command.id)!;
      const attack = attackOf(unit, command.attack);
      const aim = targets(battle, unit, command.attack).find((cell) => same(cell, command.at))!.aim;
      marks.chosen = struck(attack, covered(battle, unit, attack, aim)).map((cell) => at(battle, cell));
      if (attack.heal) marks.chosen = [at(battle, command.at)];
      // Where pushed creatures will end up.
      marks.path = after.units.filter((one) => {
        const before = unitById(battle, one.id);
        return before && !same(before, one);
      }).map((one) => at(battle, one));
    }
    if (command.do === 'kindle') {
      const lamp = battle.props.find(({ id }) => id === command.lamp);
      if (lamp) marks.chosen = [at(battle, lamp)];
    }
  }

  private state(): HudState {
    const { unit, battle } = this;
    let hint: HudState['hint'] = null;
    let confirm: string | null = null;
    if (this.busy) hint = { title: '', text: this.theirs ? 'Tap the board to go faster.' : '' };
    else if (this.pending) {
      hint = this.describe(this.pending);
      confirm = { kindle: 'Light', end: 'End', attack: 'Go', move: 'Go' }[this.pending.do];
    } else if (this.looked !== null && unitById(battle, this.looked)) {
      const foe = unitById(battle, this.looked)!;
      const info = FOES[foe.kind as FoeKind];
      hint = { title: `${this.fresh === foe.id ? 'New: ' : ''}${info.name}.`, text: info.text, picture: portrait(foe.kind) };
    } else if (unit && this.attack) hint = { title: `${attackOf(unit, this.attack).name}.`, text: attackOf(unit, this.attack).text };
    else if (this.options.tips?.[battle.turn]) hint = { title: '', text: this.options.tips[battle.turn]! };
    else if (unit) hint = { title: `${CREW[unit.kind as CrewKind].name}.`, text: this.advice(unit) };
    return { battle, selected: unit, attack: this.attack, hint, confirm, busy: this.busy || this.over, canUndo: this.undos.length > 0, rewinds: this.rewinds, canRewind: this.battle !== this.turns[0] };
  }

  private advice(unit: Unit): string {
    if (!unit.acted && lampsBy(this.battle, unit).length > 0) return 'Tap the lamp to light it.';
    if (!unit.moved && !unit.acted) return 'Tap a blue cell to move, or choose an attack.';
    if (!unit.acted) return 'Choose an attack, or tap a creature in reach.';
    if (!unit.moved) return 'Can still move.';
    return 'Done for this turn.';
  }

  private describe(command: Command): { title: string; text: string } {
    if (command.do === 'end') {
      const falling = this.crew().filter(({ id }) => this.forecast.get(id)?.dies).map(({ kind }) => CREW[kind as CrewKind].name);
      return { title: `${falling.join(' and ')} will fall.`, text: 'End the turn anyway?' };
    }
    if (command.do === 'kindle') return { title: 'Light the lamp?', text: 'Creatures near it lose their crust.' };
    if (command.do !== 'attack') return { title: '', text: '' };
    const unit = unitById(this.battle, command.id)!;
    const name = attackOf(unit, command.attack).name;
    const { battle: after, events } = run(this.battle, command);
    const parts: string[] = [];
    for (const [id, { loss, dies, heal }] of this.forecast) {
      const other = unitById(this.battle, id)!;
      const who = other.side === 'crew' ? CREW[other.kind as CrewKind].name : FOES[other.kind as FoeKind].name;
      const drowned = events.some((event) => event.t === 'die' && event.id === id && event.drowned);
      parts.push(drowned ? `${who} drowns` : dies ? `${who} falls` : heal > 0 ? `${who} +${heal}` : `${who} −${loss}`);
    }
    const half = events.some((event) => event.t === 'hurt' && event.dark);
    if (parts.length === 0) parts.push(after.props.length > this.battle.props.length ? 'a new lamp here' : 'nobody is hit');
    return { title: `${name}:`, text: `${parts.slice(0, 3).join(', ')}${parts.length > 3 ? ` and ${parts.length - 3} more` : ''}.${half ? ' In the dark: half damage.' : ''}` };
  }

  select(id: number): void {
    if (this.busy) return;
    this.options.sound('tap');
    // The arrows start from whoever is chosen.
    this.cursor = null;
    this.selected = id;
    this.attack = null;
    this.pending = null;
    this.looked = null;
    this.refresh();
  }

  choose(attack: AttackId): void {
    const { unit } = this;
    if (this.busy || !unit || unit.acted) return;
    this.options.sound('tap');
    this.looked = null;
    this.pending = null;
    this.attack = this.attack === attack ? null : attack;
    if (this.attack) {
      // An attack without a choice of direction goes straight to the preview.
      const shape = attackOf(unit, attack).shape;
      const first = targets(this.battle, unit, attack)[0];
      if ((shape === 'around' || shape === 'ring') && first) this.pending = { do: 'attack', id: unit.id, attack, at: { x: first.x, y: first.y } };
    }
    this.refresh();
  }

  cancel(): void {
    if (this.busy) return;
    if (this.pending) this.pending = null;
    else if (this.attack) this.attack = null;
    else this.looked = null;
    this.refresh();
  }

  /** Ends the turn, but asks first when that would cost a life. */
  private end(): void {
    if (this.busy || this.over) return;
    // Worked out again: while an attack is being aimed, the numbers on the board are about that attack.
    const falls = [...this.foresee().values()].some(({ dies }) => dies);
    if (falls && this.pending?.do !== 'end') {
      this.options.sound('tap');
      this.attack = null;
      this.looked = null;
      this.pending = { do: 'end' };
      this.refresh();
    } else void this.send({ do: 'end' });
  }

  async confirm(): Promise<void> {
    if (this.pending) await this.send(this.pending);
  }

  undo(): void {
    if (this.busy || this.over) return;
    const before = this.undos.pop();
    if (!before) return;
    this.options.sound('undo');
    this.restore(before);
  }

  rewind(): void {
    if (this.busy || this.over || this.rewinds === 0) return;
    const start = this.turns.at(-1)!;
    // Nothing done this turn yet: go back to the one before.
    const fresh = this.battle === start;
    if (fresh && this.turns.length === 1) return;
    if (fresh) this.turns.pop();
    this.rewinds -= 1;
    this.undos.length = 0;
    this.options.sound('undo');
    this.restore(this.turns.at(-1)!);
    this.hud.announce('Turn taken back', 'calm');
  }

  /** Goes back to the start of the turn that lost the battle. */
  revive(): void {
    if (this.gone || this.battle.result !== 'lost' || this.rewinds === 0) return;
    this.over = false;
    this.rewind();
  }

  get canRevive(): boolean {
    return this.rewinds > 0;
  }

  private restore(battle: Battle): void {
    this.battle = battle;
    this.options.onChange(battle, this.rewinds);
    this.view.show(battle);
    this.attack = null;
    this.pending = null;
    this.looked = null;
    if (!this.unit) this.selected = this.crew()[0]?.id ?? null;
    this.refresh();
  }

  /** A tap or click on the board. */
  tap(x: number, y: number): void {
    if (this.busy) {
      this.view.speed = 3;
      return;
    }
    if (this.over) return;
    this.cursor = null;
    const cell = this.stage.pick(x, y);
    const body = this.view.unitUnder(x, y);
    const middle = cell && this.view.screen(cell);
    // The finger is on somebody's head, although the ground behind it belongs to the next cell.
    const onBody = body && (!middle || body.far < Math.hypot(x - middle.x, y - middle.y) * 0.45);
    this.point(cell, body?.unit ?? null, Boolean(onBody));
  }

  /** Somebody points at a cell, with a finger or with the keyboard. */
  private point(cell: Cell | null, under: Unit | null, onBody = false): void {
    const { unit, battle } = this;
    if (this.pending && cell && unit) {
      // The second tap in the same direction confirms.
      const again = this.pending.do === 'attack' ? this.command(unit, this.pending.attack, cell, under) : this.pending.do === 'kindle' && battle.props.some((prop) => prop.id === (this.pending as { lamp: number }).lamp && same(prop, cell)) ? this.pending : null;
      if (again && this.alike(again, this.pending)) {
        void this.send(this.pending);
        return;
      }
      if (again) {
        this.pending = again;
        this.options.sound('tap');
        this.refresh();
        return;
      }
      const asked = this.pending.do === 'end';
      this.pending = null;
      this.attack = null;
      if (asked) {
        this.refresh();
        return;
      }
    } else if (this.attack && unit) {
      const command = cell ? this.command(unit, this.attack, cell, under) : null;
      if (command) {
        this.pending = command;
        this.options.sound('tap');
        this.refresh();
        return;
      }
      this.attack = null;
    }
    const target = (cell ? unitAt(battle, cell) : undefined) ?? undefined;
    // An empty cell in reach wins over the head of somebody who stands in front of it.
    const walk = cell && !target && !(onBody && under?.side === 'foe') && unit && allowed(battle, { do: 'move', id: unit.id, to: cell });
    const who = target ?? (walk ? undefined : under ? unitById(battle, under.id) : undefined);
    if (walk) {
      void this.send({ do: 'move', id: unit.id, to: cell });
      return;
    }
    if (who?.side === 'crew') {
      this.select(who.id);
      return;
    }
    if (who) {
      const again = this.looked === who.id;
      const quick = unit && !unit.acted ? this.quick(unit, who) : null;
      this.options.sound('tap');
      if (quick) {
        this.attack = quick.attack;
        this.pending = quick;
        this.looked = null;
      } else this.looked = again ? null : who.id;
      this.refresh();
      return;
    }
    const lamp = cell ? blockAt(battle, cell) : undefined;
    if (lamp && unit && allowed(battle, { do: 'kindle', id: unit.id, lamp: lamp.id })) {
      this.pending = { do: 'kindle', id: unit.id, lamp: lamp.id };
      this.options.sound('tap');
    }
    this.looked = null;
    this.refresh();
  }

  private alike(one: Command, two: Command): boolean {
    if (one.do !== 'attack' || two.do !== 'attack') return one.do === two.do;
    const unit = unitById(this.battle, one.id)!;
    const aims = targets(this.battle, unit, one.attack);
    const aim = (command: typeof one) => JSON.stringify(aims.find((cell) => same(cell, command.at))?.aim);
    return aim(one) === aim(two);
  }

  /** The attack on a tapped cell, or on the body that was tapped when its feet are one row lower. */
  private command(unit: Unit, attack: AttackId, cell: Cell, under: Unit | null): Extract<Command, { do: 'attack' }> | null {
    const body = under && under.id !== unit.id ? unitById(this.battle, under.id) : undefined;
    for (const place of unitAt(this.battle, cell) || !body ? [cell] : [{ x: body.x, y: body.y }, cell]) {
      const command = { do: 'attack', id: unit.id, attack, at: { x: place.x, y: place.y } } as const;
      if (allowed(this.battle, command)) return command;
    }
    return null;
  }

  /** The best free way to hit a tapped creature from here. */
  private quick(unit: Unit, foe: Unit): Extract<Command, { do: 'attack' }> | null {
    let best: { command: Extract<Command, { do: 'attack' }>; score: number } | null = null;
    for (const attack of unit.attacks) {
      const info = attackOf(unit, attack);
      if (info.damage === 0) continue;
      for (const { x, y } of targets(this.battle, unit, attack)) {
        const command = { do: 'attack', id: unit.id, attack, at: { x, y } } as const;
        if (!allowed(this.battle, command) || !(unitAt(this.battle, { x, y })?.id === foe.id)) continue;
        const loss = foe.hp - (unitById(run(this.battle, command).battle, foe.id)?.hp ?? 0);
        const score = loss - (info.charges === undefined ? 0 : 1.5);
        if (loss > 0 && (!best || score > best.score)) best = { command, score };
        break;
      }
    }
    return best?.command ?? null;
  }

  async send(command: Command): Promise<void> {
    if (this.busy || this.over || !allowed(this.battle, command)) return;
    const before = this.battle;
    const { battle, events } = run(before, command);
    if (command.do === 'move') this.undos.push(before);
    else this.undos.length = 0;
    this.battle = battle;
    // Kept before the animation, so that closing the page does not undo a turn.
    this.options.onChange(battle, this.rewinds);
    if (battle.result !== 'playing') {
      this.over = true;
      this.options.onDecided(battle);
    }
    this.busy = true;
    this.theirs = command.do === 'end';
    this.attack = null;
    this.pending = null;
    this.looked = null;
    this.refresh();
    if (command.do === 'end') {
      this.hud.announce('They move', 'foes');
      this.view.speed = 1.25;
      await this.view.wait(0.35);
    }
    await this.view.play(events);
    if (this.gone) return;
    this.view.speed = 1;
    this.view.show(battle);
    this.busy = false;
    if (battle.result !== 'playing') {
      this.refresh();
      await this.view.wait(0.3);
      if (battle.result === 'won') await this.view.cheer();
      else await this.view.wait(0.5);
      if (!this.gone) this.options.onEnd(battle);
      return;
    }
    if (command.do === 'end') {
      this.turns.push(battle);
      if (this.turns.length > 3) this.turns.shift();
      this.hud.announce(`Turn ${battle.turn}`, 'ours');
      this.selected = this.crew()[0]?.id ?? null;
      this.introduce();
      if ([...this.foresee().values()].some(({ dies }) => dies)) this.options.sound('heart');
    } else if (this.unit?.acted ?? true) {
      // Go on to whoever still has something to do.
      this.selected = (this.unit && !this.unit.moved ? this.unit : this.crew().find((unit) => !unit.acted) ?? this.unit ?? this.crew()[0])?.id ?? null;
    }
    this.refresh();
  }

  key(key: string): void {
    if (this.over) return;
    if (this.busy) {
      if (key === 'Enter' || key === ' ') this.view.speed = 3;
      return;
    }
    const people = this.crew();
    const number = Number(key);
    if (number >= 1 && number <= people.length) this.select(people[number - 1]!.id);
    const attack = this.unit?.attacks[['q', 'w', 'e'].indexOf(key.toLowerCase())];
    if (attack && !(attackOf(this.unit!, attack).charges !== undefined && !this.unit!.charges[attack])) this.choose(attack);
    const arrow = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(key);
    if (arrow >= 0) this.steer(arrow);
    if (key === ' ') {
      if (this.cursor) this.point(this.cursor, null);
      else if (this.pending) void this.confirm();
    }
    if (key === 'Enter') void (this.pending ? this.confirm() : this.end());
    if (key === 'u' || key === 'Backspace') this.undo();
    if (key === 'Escape') {
      if (this.pending || this.attack || this.looked !== null) this.cancel();
      else this.options.onPause();
    }
  }

  /** Arrows move over the board as it is seen, also when it lies on its side. */
  private steer(arrow: number): void {
    const from = this.cursor ?? this.unit ?? { x: 3, y: 4 };
    const to = step(from, ((arrow + (this.stage.sideways ? 1 : 0)) % 4) as Dir);
    this.cursor = to.x >= 0 && to.y >= 0 && to.x < this.battle.w && to.y < this.battle.h ? to : { x: from.x, y: from.y };
    this.refresh();
  }

  resize(w: number, h: number): void {
    this.stage.fit(w, h, this.battle, this.hud.free(w, h));
  }

  /** Runs after the picture is drawn, so that labels sit where the camera is now. */
  update(dt: number): void {
    this.view.update(dt);
    this.hud.label(this.view.units.values(), this.stage, this.busy ? new Map() : this.forecast, this.looked);
  }

  /** For tests: the middle of a cell on the screen. */
  screen(cell: Cell): { x: number; y: number } {
    return this.view.screen(cell);
  }

  dispose(): void {
    this.gone = true;
    this.view.dispose();
    this.hud.dispose();
  }
}
