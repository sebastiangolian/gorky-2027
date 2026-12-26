import { Vector3 } from 'three';
import { many, t } from '../core/lang';
import type { AttackId } from '../game/attacks';
import { floodIn, floodRow, heelIn } from '../game/battle';
import { tiltsTo } from '../lessons';
import { attackOf, goalLamps, terrain } from '../game/board';
import { FEATS, type FeatId } from '../game/feats';
import { CREW, FOES, type CrewKind, type FoeKind } from '../game/kinds';
import type { Feeling } from '../game/missions';
import type { Battle, Mark, Prop, Unit } from '../game/state';
import { portrait } from '../render/portraits';
import type { Stage } from '../render/stage';
import type { UnitView } from '../render/view';
import { drawn } from './drawn';
import { spot, type Box, type Seen } from './balloon';
import { attackIcon, ICONS } from './icons';

/** What will happen to a unit, shown above its head before the player decides. */
export interface Forecast {
  loss: number;
  dies: boolean;
  heal: number;
  /** A lasting forecast of the creatures' turn, as opposed to the attack being aimed. */
  threat: boolean;
  /** A creature that falls in its own turn, but only after it has struck. */
  late?: boolean;
}

export interface HudState {
  battle: Battle;
  selected: Unit | null;
  attack: AttackId | null;
  hint: { title: string; text: string; picture?: string } | null;
  confirm: string | null;
  busy: boolean;
  /** What is about to be done hurts friends, or what they guard. */
  harm: boolean;
  /** Nothing at all would come of the attack. */
  vain: boolean;
  /** The last turn in which the star for being quick can be won. */
  par: number | undefined;
  /** Nothing can be ordered, not even for later. */
  locked: boolean;
  canUndo: boolean;
  rewinds: number;
  /** Is there a turn to go back to? */
  canRewind: boolean;
  /** Faces of the crew, by id. */
  feelings: Readonly<Record<number, Feeling>>;
  /** Nothing is left to do that would matter. */
  done: boolean;
  /** The board lies on its side. */
  sideways: boolean;
}

export interface HudActions {
  select: (id: number) => void;
  choose: (attack: AttackId) => void;
  confirm: () => void;
  cancel: () => void;
  undo: () => void;
  rewind: () => void;
  end: () => void;
  pause: () => void;
  tilt: () => void;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, parent: HTMLElement, label?: string): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.className = name;
  if (label) element.setAttribute('aria-label', label);
  if (element instanceof HTMLButtonElement) element.type = 'button';
  parent.append(element);
  return element;
};

const pips = (hp: number, most: number): string => Array.from({ length: most }, (_, i) => `<i class="${i < hp ? 'on' : ''}"></i>`).join('');

interface Label {
  root: HTMLElement;
  html: string;
}

/** In the watch the sea comes a row at a time, so people need to know when. */
const tideText = (b: Battle): string => {
  const left = floodIn(b);
  return b.goal.kind !== 'watch' || left > 4 || floodRow(b) === null ? '' : ` · ${left === 0 ? t('tide after this turn') : many(left, 'tide in 1 turn', 'tide in {n} turns')}`;
};

/** On a ship: a small one that leans to the side the deck tilts to next, and the turns until then. */
const tilt = (b: Battle, sideways: boolean): { name: string; look: string; html: string } | null => {
  const { turns, dir } = heelIn(b);
  if (turns > 9) return null;
  const when = turns === 0 ? t('deck tilts after this turn') : many(turns, 'deck tilts in 1 turn', 'deck tilts in {n} turns');
  return { name: `${when}, ${tiltsTo(dir, sideways)}`, look: `tilt ${dir === 1 ? 'right' : 'left'} ${turns === 0 ? 'now' : ''}`, html: `<i>${SHIP}${turns === 0 ? '!' : turns}${ARROW}</i>` };
};
const SHIP = '<svg class="ship" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 14h20l-3.500 6h-13zM7 13V8.500h7V13zM10 8V3.500l5 2.500-5 1.500z"/></svg>';
const ARROW = '<svg class="way" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 4.500h5V1.500L11.500 6 6 10.500v-3H1z"/></svg>';

/** How far the goal is. */
const goalText = (b: Battle): string => {
  const { goal, props, units } = b;
  if (goal.kind === 'gather') return ` · ${t('chests: {n}', { n: props.filter(({ kind }) => kind === 'crate').length })}`;
  if (goal.kind === 'lamps') {
    const lamps = goalLamps(b);
    return ` · ${t('{some} of {all} lit', { some: lamps.filter(({ lit }) => lit).length, all: lamps.length })}`;
  }
  if (goal.kind === 'exit') {
    const crew = units.filter(({ side }) => side === 'crew');
    return ` · ${t('{some} of {all} there', { some: crew.filter((unit) => terrain(b, unit) === 'exit').length, all: crew.length })}`;
  }
  if (goal.kind === 'hunt') {
    const left = units.filter(({ kind }) => kind === goal.foe).length;
    // A big one is alone, the others are counted down to the last.
    return FOES[goal.foe].size === 2 ? '' : ` · ${FOES[goal.foe].name}: ${left}`;
  }
  if (goal.kind !== 'clear' && goal.kind !== 'riddle') return '';
  const left = units.filter(({ side }) => side === 'foe').length;
  const more = b.marks.length > 0 || Object.keys(b.waves).some((turn) => Number(turn) > b.turn);
  return ` · ${more ? t('creatures: {n}, more to come', { n: left }) : t('creatures: {n}', { n: left })}`;
};

/** How long the note of a trick is there, in milliseconds. */
const TOAST = 3400;

export class Hud {
  readonly root: HTMLElement;
  private readonly goal: HTMLElement;
  private readonly tilt: HTMLButtonElement;
  private readonly turn: HTMLElement;
  private readonly boss: HTMLElement;
  private readonly who: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly crew: HTMLElement;
  private readonly attacks: HTMLElement;
  private readonly end: HTMLButtonElement;
  private readonly undo: HTMLButtonElement;
  private readonly rewind: HTMLButtonElement;
  private readonly labels: HTMLElement;
  private readonly shown = new Map<number, Label>();
  private readonly banner: HTMLElement;
  /** Why nothing happened. Whoever sees the red button does not need it. */
  private readonly refused: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly top: HTMLElement;
  private old = '';

  constructor(parent: HTMLElement, actions: HudActions) {
    this.root = make('div', 'hud', parent);
    this.labels = make('div', 'labels', this.root);
    this.labels.setAttribute('aria-hidden', 'true');
    this.top = make('header', 'top', this.root);
    const pause = make('button', 'round pause', this.top, t('Pause'));
    pause.innerHTML = ICONS.pause;
    pause.onclick = actions.pause;
    const middle = make('div', 'goal', this.top);
    this.goal = make('strong', '', middle);
    const line = make('div', '', middle);
    this.tilt = make('button', 'tilt', line);
    this.tilt.onclick = actions.tilt;
    this.turn = make('span', '', line);
    this.boss = make('div', 'boss', middle);
    this.boss.setAttribute('aria-hidden', 'true');
    this.rewind = make('button', 'round rewind', this.top, t('Take back a turn'));
    this.rewind.onclick = actions.rewind;
    this.panel = make('section', 'panel', this.root, t('Orders'));
    this.who = make('div', 'who', this.panel);
    this.hint = make('div', 'hint', this.panel);
    this.hint.setAttribute('role', 'status');
    this.attacks = make('div', 'attacks', this.panel);
    const row = make('div', 'row', this.panel);
    this.crew = make('div', 'crew', row);
    const side = make('div', 'side', row);
    this.undo = make('button', 'undo', side, t('Undo move'));
    this.undo.innerHTML = ICONS.undo;
    this.undo.onclick = actions.undo;
    this.end = make('button', 'end', side);
    this.end.onclick = actions.end;
    this.banner = make('div', 'banner', this.root);
    this.banner.setAttribute('role', 'alert');
    this.refused = make('p', 'heard', this.root);
    this.refused.setAttribute('role', 'alert');

    // One listener for buttons that are drawn again and again.
    this.panel.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-do]');
      if (!button || button.disabled) return;
      const { do: what, value = '' } = button.dataset;
      if (what === 'select') actions.select(Number(value));
      if (what === 'choose') actions.choose(value as AttackId);
      if (what === 'confirm') actions.confirm();
      if (what === 'cancel') actions.cancel();
    });
  }

  set goalText(text: string) {
    this.goal.textContent = text;
  }

  draw(state: HudState): void {
    const { battle, selected, attack, hint, confirm, busy, locked } = state;
    const key = JSON.stringify([battle.turn, battle.salvage, battle.props.length, battle.units.filter((unit) => unit.side === 'crew'), goalText(battle), selected?.id, attack, hint, confirm, busy, locked, state.canUndo, state.rewinds, state.canRewind, state.feelings, state.done, state.sideways]);
    if (key === this.old) return;
    this.old = key;
    this.refused.textContent = '';
    this.root.classList.toggle('busy', busy);
    const { goal } = battle;
    const words = goal.kind === 'survive' ? t('Turn {turn} of {all}', { turn: Math.min(battle.turn, goal.turns), all: goal.turns }) : goal.kind === 'riddle' ? goalText(battle).slice(3) : `${t('Turn {turn}', { turn: battle.turn })}${tideText(battle)}${goalText(battle)}`;
    const star = state.par && battle.turn <= state.par ? ` · ${t('★ until {n}', { n: state.par })}` : '';
    // A line ends between two things, not in the middle of one.
    this.turn.innerHTML = `${words}${star}`.split(' · ').map((part) => `<span>${part}</span>`).join(' · ');

    const ship = tilt(battle, state.sideways);
    this.tilt.hidden = ship === null;
    if (ship) {
      this.tilt.className = ship.look;
      this.tilt.innerHTML = ship.html;
      this.tilt.setAttribute('aria-label', ship.name);
    }

    // On a phone that lies there is room for whoever it is about.
    const face = hint?.picture ?? (selected && drawn(selected.kind as CrewKind, 'still', false, state.feelings[selected.id]));
    this.who.innerHTML = face ? `<img src="${face}" alt="" class="${hint?.picture ? 'foe' : ''}">` : '';
    this.hint.classList.toggle('blank', !hint || (!hint.title && !hint.text));
    this.hint.innerHTML = hint
      ? `${hint.picture ? `<img src="${hint.picture}" alt="">` : ''}<p><b>${hint.title}</b> ${hint.text}</p>${confirm ? `<button type="button" class="no" data-do="cancel" aria-label="${t('Cancel')}">${ICONS.close}</button><button type="button" class="yes ${state.harm ? 'harm' : state.vain ? 'vain' : ''}" data-do="confirm" ${state.harm ? `aria-label="${t('{name}, hurts your own side', { name: confirm })}"` : state.vain ? `aria-label="${t('{name}, hits nobody', { name: confirm })}"` : ''}>${ICONS.check}<span>${confirm}</span></button>` : ''}`
      : '';
    this.attacks.innerHTML = selected
      ? selected.attacks.map((id) => {
        const info = attackOf(selected, id);
        const left = info.charges === undefined ? null : selected.charges[id] ?? 0;
        const off = locked || selected.acted || left === 0;
        const what = info.damage > 0 ? many(info.damage, '{n} damage', '{n} damage') : info.heal ? t('+{n} health', { n: info.heal }) : info.push ? t('push {n}', { n: info.push }) : info.pull ? t('drag') : info.keg ? t('puts one down') : t('light');
        return `<button type="button" data-do="choose" data-value="${id}" class="${attack === id ? 'chosen' : ''}" ${off ? 'disabled' : ''} aria-pressed="${attack === id}">
          ${attackIcon(id)}<span><b>${info.name}</b><small>${what}</small></span>${left === null ? '' : `<em aria-label="${t('{n} left', { n: left })}">${left}</em>`}</button>`;
      }).join('')
      : '';
    const people = battle.units.filter((unit) => unit.side === 'crew');
    this.crew.innerHTML = people.map((unit) => {
      const { name } = CREW[unit.kind as CrewKind];
      const done = unit.moved && unit.acted;
      return `<button type="button" data-do="select" data-value="${unit.id}" class="${selected?.id === unit.id ? 'chosen' : ''} ${done ? 'done' : ''}" aria-pressed="${selected?.id === unit.id}" aria-label="${name}, ${t('{hp} of {most} health', { hp: unit.hp, most: unit.maxHp })}">
        <img src="${drawn(unit.kind as CrewKind, 'still', true, state.feelings[unit.id])}" alt=""><span class="bar"><i style="width:${(unit.hp / unit.maxHp) * 100}%"></i></span><b>${unit.hp}</b>
        <span class="left"><i class="${unit.moved ? '' : 'on'}"></i><i class="${unit.acted ? '' : 'on'}"></i></span></button>`;
    }).join('');
    this.end.disabled = locked;
    this.end.innerHTML = `${ICONS.end}<span>${t('End turn')}</span>`;
    this.end.classList.toggle('ready', state.done && !busy);
    this.undo.disabled = busy || !state.canUndo;
    this.rewind.innerHTML = `${ICONS.rewind}${Number.isFinite(state.rewinds) ? `<em>${state.rewinds}</em>` : ''}`;
    this.rewind.setAttribute('aria-label', Number.isFinite(state.rewinds) ? t('Take back a turn, {n} left', { n: state.rewinds }) : t('Start again'));
    this.rewind.disabled = busy || state.rewinds === 0 || !state.canRewind;
  }

  /** Health and intentions above every head. */
  label(views: Iterable<UnitView>, props: readonly Prop[], stage: Stage, forecast: Map<number, Forecast>, marked: number | null, { lit, spent, aiming, focus, marks, turn, doomed, wet }: { lit: ReadonlySet<number>; spent: ReadonlySet<number>; aiming: boolean; focus: boolean; marks: readonly Mark[]; turn: number; doomed: ReadonlySet<number>; wet: ReadonlySet<number> }): void {
    this.labels.classList.toggle('focus', focus);
    this.root.classList.toggle('sideways', stage.sideways);
    const seen = new Set<number>();
    const placed: { x: number; y: number; high: number; label: Label }[] = [];
    const all = [...views];
    const feet = all.map((view) => ({ view, ...stage.toScreen(view.at.clone()) }));
    const things = props.map(({ x, y }) => stage.toScreen(new Vector3(x, 0, y)));
    const below: { x: number; y: number; high: number; label: Label }[] = [];
    const [here, next] = [0, 1].map((x) => stage.toScreen(new Vector3(x, 0, 4)));
    const cell = Math.hypot(next!.x - here!.x, next!.y - here!.y);
    // How high a cell looks: the board is seen from above and in front.
    const deep = Math.max(...[new Vector3(0, 0, 5), new Vector3(1, 0, 4)].map((at) => Math.abs(stage.toScreen(at).y - here!.y)));
    /** A label never leaves the cell of its owner: it stands on the lower edge of it, or, with somebody in front, on the chest. */
    const within = (foot: { x: number; y: number }, front: boolean): { x: number; y: number; high: number } => ({ x: foot.x, y: front ? foot.y - cell * 0.4 : foot.y + deep * 0.46, high: 100 });
    let boss = '';
    for (const view of all) {
      const { unit, figure } = view;
      seen.add(unit.id);
      let label = this.shown.get(unit.id);
      if (!label) {
        label = { root: make('div', `label ${unit.side}`, this.labels), html: '' };
        this.shown.set(unit.id, label);
      }
      const coming = forecast.get(unit.id);
      // One sign for every attack that is coming.
      const hits = unit.intents.map((intent) => attackOf(unit, intent.attack).damage).filter((damage) => damage > 0);
      const shown = coming && !coming.threat ? Math.max(0, unit.hp - coming.loss) : unit.hp;
      const big = unit.size === 2;
      const life = `<span class="life"><span class="long"><i style="width:${(shown / unit.maxHp) * 100}%"></i></span><em>${shown}</em></span>`;
      // The health of a big one stands at the top of the screen, where it covers nobody.
      if (big) boss = life;
      // The crew in full health needs no bar: the faces below have the number, and somebody else may stand behind it.
      const bar = big || (unit.side === 'crew' && shown === unit.maxHp) ? '' : unit.maxHp > 14
        ? life
        : `<span class="pips${unit.maxHp > 9 ? ' many' : ''}">${pips(shown, unit.maxHp)}</span>`;
      let news = '';
      const kind = !coming?.threat ? (unit.side === 'crew' ? 'friend' : 'loss') : unit.side === 'foe' ? 'own' : 'threat';
      if (coming?.dies) news = `<b class="${kind === 'loss' ? 'kill' : kind}">${unit.side === 'foe' && FOES[unit.kind as FoeKind].pulls ? ICONS.sea : ICONS.skull}</b>`;
      else if (coming && coming.loss > 0) news = `<b class="${kind}">−${coming.loss}</b>`;
      else if (coming && coming.heal > 0) news = `<b class="heal">+${coming.heal}</b>`;
      const plans = unit.side === 'foe' && hits.length > 0 && (!news || coming?.threat) ? hits.map((damage) => `<b class="plan${spent.has(unit.id) ? ' spent' : ''}">${spent.has(unit.id) ? '×' : damage}</b>`).join('') : '';
      // It matters when somebody aims. At other times the creature is grey, and that says enough.
      const dark = !coming?.dies && (aiming || marked === unit.id) && unit.side === 'foe' && !view.lit && !lit.has(unit.id) ? `<b class="dark" title="${t('Half damage in the dark.')}">½</b>` : '';
      // A wrench in the works is worth knowing about: nobody has to step aside.
      const stuck = unit.stuck === turn ? `<b class="stuck">${ICONS.close}</b>` : '';
      const held = unit.held === undefined ? '' : `<b class="held" title="${t('Held!')}">${ICONS.rope}</b>`;
      const html = `<span class="signs">${stuck}${held}${wet.has(unit.id) ? `<b class="wet">${ICONS.sea}</b>` : ''}${coming?.late && plans ? `${plans}<i>›</i>${news}` : `${news}${plans}`}${dark}</span>${bar}`;
      if (html !== label.html) {
        label.root.innerHTML = html;
        label.html = html;
      }
      label.root.classList.toggle('marked', marked === unit.id);
      const foot = feet.find((one) => one.view === view)!;
      const column = feet.filter((one) => one.view !== view && Math.abs(one.x - foot.x) < cell * 0.45);
      // Somebody with a creature or a friend right behind them carries the label under the feet, or it would lie on the one behind.
      const close = (one: { x: number; y: number }): boolean => foot.y - one.y > 0 && foot.y - one.y < cell * (big ? 2.3 : 1.4) && Math.abs(one.x - foot.x) < cell * (big ? 1.1 : 0.45);
      // The same goes for a lamp, a barrel or a chest.
      const hides = [...things, ...feet].some(close);
      const before = column.some((one) => one.y > foot.y && one.y - foot.y < cell * (big ? 2.7 : 2.2));
      // A small creature only gives way if there is room below.
      const behind = hides && (unit.side === 'crew' || big || !before);
      const front = before || big;
      label.root.classList.toggle('under', behind && !front);
      // Somebody in front as well: it lies on their own chest.
      label.root.classList.toggle('across', behind && front);
      // In a crowd the sign stands beside the bar, so that it is clear whose it is, and takes less height.
      const beside = !behind && hides && news === '';
      label.root.classList.toggle('beside', beside);
      if (behind) {
        below.push({ ...within(foot, front), label });
        continue;
      }
      const at = stage.over(view.at, figure.top + 0.06, figure.near);
      placed.push({ ...at, high: beside ? 16 : news || plans || dark ? 32 : 12, label });
    }
    for (const prop of props) {
      const goes = doomed.has(prop.id);
      if (!goes && (prop.hp === undefined || prop.maxHp === undefined)) continue;
      seen.add(prop.id);
      let label = this.shown.get(prop.id);
      if (!label) {
        label = { root: make('div', 'label ward', this.labels), html: '' };
        this.shown.set(prop.id, label);
      }
      if (goes) {
        // It blows up before it can roll.
        const html = `<span class="signs"><b class="threat">${ICONS.burst}</b></span>`;
        if (html !== label.html) label.root.innerHTML = label.html = html;
        const above = stage.toScreen(new Vector3(prop.x, 0.95, prop.y));
        below.push({ x: above.x, y: above.y, high: 100, label });
        continue;
      }
      const coming = forecast.get(prop.id);
      const left = coming && !coming.threat ? Math.max(0, prop.hp! - coming.loss) : prop.hp!;
      const kind = coming?.threat ? 'threat' : 'friend';
      const news = !coming ? '' : coming.dies ? `<b class="${kind}">${ICONS.skull}</b>` : `<b class="${kind}">−${coming.loss}</b>`;
      const html = `<span class="signs">${news}</span><span class="pips">${pips(left, prop.maxHp!)}</span>`;
      if (html !== label.html) {
        label.root.innerHTML = html;
        label.html = html;
      }
      const foot = stage.toScreen(new Vector3(prop.x, 0, prop.y));
      const front = feet.some((one) => Math.abs(one.x - foot.x) < cell * 0.6 && one.y > foot.y && one.y - foot.y < deep * 2.4);
      label.root.classList.toggle('under', !front);
      label.root.classList.toggle('across', front);
      below.push({ ...within(foot, front), label });
    }
    // The shadow of what is under a ring. It lies on the ground, so whoever stands there stands in front of it.
    for (const { x, y, foe } of marks) {
      const id = -1 - (x + y * 100);
      seen.add(id);
      let label = this.shown.get(id);
      if (!label) {
        label = { root: make('div', 'label under', this.labels), html: '' };
        this.shown.set(id, label);
      }
      const html = all.some(({ unit }) => unit.x === x && unit.y === y) ? '' : `<img class="shade" src="${portrait(foe)}" alt="">`;
      if (html !== label.html) label.root.innerHTML = label.html = html;
      const foot = stage.toScreen(new Vector3(x, 0, y));
      below.push({ x: foot.x, y: foot.y, high: 50, label });
    }
    // Labels shrink with the cells. In one column, whoever stands behind gives way a little.
    const size = Math.min(1, Math.max(0.68, cell / 46));
    for (const { x, y, high, label } of below) label.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${size.toFixed(2)}) translate(-50%, ${-high}%)`;
    placed.sort((one, two) => two.y - one.y);
    placed.forEach((one, i) => {
      const lower = placed.slice(0, i).find((other) => Math.abs(one.x - other.x) < cell * 0.4 && one.y > other.y - other.high * size);
      if (lower) one.y = Math.max(one.y - 16, lower.y - lower.high * size - 1);
      one.label.root.style.transform = `translate(${one.x.toFixed(1)}px, ${one.y.toFixed(1)}px) scale(${size.toFixed(2)}) translate(-50%, -100%)`;
    });
    if (this.boss.innerHTML !== boss) this.boss.innerHTML = boss;
    for (const [id, label] of this.shown) {
      if (seen.has(id)) continue;
      label.root.remove();
      this.shown.delete(id);
    }
  }

  float(at: Vector3, stage: Stage, text: string, kind: string): void {
    const place = stage.toScreen(at);
    const element = make('div', `float ${kind}`, this.labels);
    element.textContent = text;
    element.style.left = `${place.x}px`;
    element.style.top = `${place.y}px`;
    // All of it stays in the picture.
    const half = element.offsetWidth / 2 + 4;
    element.style.left = `${Math.max(half, Math.min(this.labels.clientWidth - half, place.x))}px`;
    element.addEventListener('animationend', () => element.remove());
    // Animations never end on a hidden page.
    setTimeout(() => element.remove(), 2000);
  }

  /** Something waits for the button itself. */
  nudge(reason: 'harm' | 'vain'): void {
    const button = this.hint.querySelector<HTMLElement>('.yes');
    if (!button) return;
    button.classList.remove('nudge');
    void button.offsetWidth;
    button.classList.add('nudge');
    // Only a change is read out, so the same words end in another space the next time.
    const name = button.textContent!;
    const why = reason === 'harm' ? t('Nothing was done: it would hurt your own side. The button "{name}" does it anyway.', { name }) : t('Nothing was done: it would hit nobody. The button "{name}" does it anyway.', { name });
    this.refused.textContent = this.refused.textContent === why ? `${why}\u00a0` : why;
  }

  hush(): void {
    this.root.querySelector('.bark')?.remove();
  }

  /** What somebody says, in a balloon near their head. It is gone with the next tap. If it may be left out, it hides nobody. */
  bark(text: string, { head, feet, room, others, needed }: { head: { x: number; y: number }; feet: { x: number; y: number }; room: Box; others: readonly Seen[]; needed: boolean }): boolean {
    this.hush();
    const element = make('div', 'bark', this.root);
    element.textContent = text;
    // Two short lines leave a wide balloon half empty. It is measured before it begins to grow.
    element.style.animation = 'none';
    const lines = document.createRange();
    lines.selectNodeContents(element);
    element.style.width = `${Math.ceil(Math.max(...[...lines.getClientRects()].map(({ width }) => width))) + 31}px`;
    element.style.animation = '';
    const { x, y, tail, under, hides } = spot({ w: element.offsetWidth, h: element.offsetHeight }, head, feet, room, others);
    if (hides > 0.6 && !needed) {
      element.remove();
      return false;
    }
    element.classList.toggle('below', under);
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
    // The tail stays with whoever speaks, also at the edge of the screen.
    element.style.setProperty('--tail', `${Math.round(tail)}px`);
    const away = (): void => {
      element.remove();
      window.removeEventListener('pointerdown', away, true);
    };
    window.addEventListener('pointerdown', away, true);
    setTimeout(away, 2600);
    return true;
  }

  announce(text: string, kind: string): void {
    this.banner.textContent = text;
    this.banner.className = 'banner';
    void this.banner.offsetWidth;
    this.banner.className = `banner show ${kind}`;
  }

  /** The board is still coming out of the dark. */
  get opening(): boolean {
    return this.root.querySelector('.iris') !== null;
  }

  /** The board comes out of the dark in a growing circle, as in old cartoons. */
  iris({ x, y }: { x: number; y: number }): void {
    const dark = make('div', 'iris', this.root);
    dark.style.setProperty('--x', `${Math.round(x)}px`);
    dark.style.setProperty('--y', `${Math.round(y)}px`);
    dark.addEventListener('animationend', () => dark.remove());
    // Without motion there is no animation, and no end of one.
    setTimeout(() => dark.remove(), window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900);
  }

  /** Something to be proud of. It comes and goes by itself. */
  toast(feats: readonly FeatId[]): void {
    // One after the other: together they would hide the upper rows of the board.
    feats.forEach((id, i) => setTimeout(() => {
      const element = make('div', 'toast', this.root);
      element.setAttribute('role', 'status');
      element.innerHTML = `<p>${ICONS.star}<b>${FEATS[id].name}</b><small>${FEATS[id].text}</small></p>`;
      setTimeout(() => element.remove(), TOAST);
    }, i * TOAST));
  }

  /** The part of the screen that the panels leave for the board. */
  free(w: number, h: number): { left: number; top: number; right: number; bottom: number } {
    const top = this.top.getBoundingClientRect();
    const panel = this.panel.getBoundingClientRect();
    const beside = panel.left > w * 0.4;
    // The labels above the heads in the last row need some room.
    return { left: beside ? 8 : 4, top: top.bottom + (beside ? 24 : 32), right: beside ? panel.left - 8 : w - 4, bottom: beside ? h - 8 : panel.top - 4 };
  }

  dispose(): void {
    this.root.remove();
  }
}
