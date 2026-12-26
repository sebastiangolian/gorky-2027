import { Vector3 } from 'three';
import { many, t } from '../core/lang';
import type { AttackId } from '../game/attacks';
import { floodIn, floodRow, heelIn } from '../game/battle';
import { tiltsTo } from '../lessons';
import { taskOf, type Dared } from '../game/dares';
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
import { arrange, type Stand, type Tag } from './labels';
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
  /** What the crew has dared to do. */
  dare: Dared | undefined;
  /** What is about to be done, or the end of the turn, would lose the dare. */
  risk: boolean;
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
  dare: () => void;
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
  tags: Shown[];
  /** Where its owner stood on the board when the places were chosen. */
  x: number;
  y: number;
}

/** A bar or a sign on the screen. Now is where it is on the way to its place. */
interface Shown extends Tag {
  element: HTMLElement;
  now: { x: number; y: number } | null;
  written: string;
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

/** The flag of a dare: how far it is, a cross when it is lost, and nothing else for as long as it stands. */
const flag = (dare: Dared, turn: number, risk: boolean): { name: string; look: string; html: string } => {
  const lost = dare.state === 'failed';
  const far = lost ? ICONS.close : dare.kind === 'drown' && dare.count >= dare.n ? ICONS.check : dare.n > 0 && dare.kind !== 'swift' ? `${dare.count}/${dare.n}` : '';
  return { name: `${t('Dare')}: ${taskOf(dare)}. ${standing(dare, turn, risk)}`, look: `pennon ${lost ? 'lost' : risk ? 'risk' : ''}`, html: `<i>${ICONS.flag}${far}${risk && !lost ? '!' : ''}</i>` };
};
/** The same in words. */
export const standing = ({ state, kind, count, n }: Dared, turn: number, risk: boolean): string => {
  if (state === 'failed') return t('That is over. The mission still counts.');
  const far = kind === 'swift' ? t('This is turn {turn}.', { turn }) : kind === 'hurt' && n > 0 ? t('Lost so far: {n}.', { n: count }) : kind === 'drown' ? t('Drowned so far: {n}.', { n: count }) : t('So far so good.');
  return risk ? `${far} ${t('It would be over if the turn ended now.')}` : far;
};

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
  // Beside the flag of a dare there is less room.
  return ` · ${more && b.dare ? t('creatures: {n}+', { n: left }) : more ? t('creatures: {n}, more to come', { n: left }) : t('creatures: {n}', { n: left })}`;
};

/** How long the note of a trick is there, in milliseconds. */
const TOAST = 3400;

export class Hud {
  readonly root: HTMLElement;
  private readonly goal: HTMLElement;
  private readonly tilt: HTMLButtonElement;
  private readonly dare: HTMLButtonElement;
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
  /** How wide a cell was when places were chosen for the labels. */
  private cell = 0;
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
    this.dare = make('button', 'pennon', line);
    this.dare.onclick = actions.dare;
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
    const key = JSON.stringify([battle.turn, battle.salvage, battle.props.length, battle.units.filter((unit) => unit.side === 'crew'), goalText(battle), selected?.id, attack, hint, confirm, busy, locked, state.canUndo, state.rewinds, state.canRewind, state.feelings, state.done, state.sideways, state.dare, state.risk]);
    if (key === this.old) return;
    this.old = key;
    this.refused.textContent = '';
    this.root.classList.toggle('busy', busy);
    const { goal } = battle;
    const { dare } = state;
    const last = goal.kind === 'survive' ? goal.turns : dare?.kind === 'swift' && dare.state !== 'failed' ? dare.n : 0;
    const turn = last > 0 ? t('Turn {turn} of {all}', { turn: Math.min(battle.turn, last), all: last }) : t('Turn {turn}', { turn: battle.turn });
    const words = goal.kind === 'survive' ? turn : goal.kind === 'riddle' ? goalText(battle).slice(3) : `${turn}${tideText(battle)}${goalText(battle)}`;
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

    const waving = dare && flag(dare, battle.turn, state.risk);
    this.dare.hidden = !waving;
    if (waving && this.dare.getAttribute('aria-label') !== waving.name) {
      // Only when something has changed, because it shakes when it is lost.
      this.dare.className = waving.look;
      this.dare.innerHTML = waving.html;
      this.dare.setAttribute('aria-label', waving.name);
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

  /** Nothing is written over anybody from an attack until everything rests. */
  set hushed(on: boolean) {
    this.labels.classList.toggle('hushed', on);
  }

  /** The label with this number, with this in it. A bar and signs, each of which finds its own place. */
  private written(id: number, name: string, html: string): Label {
    let label = this.shown.get(id);
    if (!label) {
      label = { root: make('div', `label ${name}`, this.labels), html: '', tags: [], x: NaN, y: NaN };
      this.shown.set(id, label);
    }
    if (html !== label.html) {
      const [bars, signs] = [true, false].map((is) => label!.tags.filter(({ bar }) => bar === is));
      label.root.innerHTML = label.html = html;
      label.tags = [...label.root.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child.childElementCount > 0).map((element) => {
        const bar = !element.classList.contains('signs');
        // What takes the place of another one stays there, if it can.
        const old = (bar ? bars : signs)!.shift();
        return { element, written: '', w: 0, h: 0, bar, x: old?.x ?? 0, y: old?.y ?? 0, now: old?.now ?? null, ...(old?.spot === undefined ? {} : { spot: old.spot }) };
      });
      // Places are looked for again.
      label.x = NaN;
    }
    return label;
  }

  /** Health and intentions of everybody, each in the own cell. */
  label(views: Iterable<UnitView>, props: readonly Prop[], stage: Stage, forecast: Map<number, Forecast>, marked: number | null, { lit, spent, within, taught, focus, marks, turn, doomed, wet }: { lit: ReadonlySet<number>; spent: ReadonlySet<number>; within: ReadonlySet<number>; taught: boolean; focus: boolean; marks: readonly Mark[]; turn: number; doomed: ReadonlySet<number>; wet: ReadonlySet<number> }): void {
    this.labels.classList.toggle('focus', focus);
    this.root.classList.toggle('sideways', stage.sideways);
    const seen = new Set<number>();
    const all = [...views];
    const stands: (Stand & { label: Label; on: { x: number; y: number } })[] = [];
    const [here, next] = [0, 1].map((x) => stage.toScreen(new Vector3(x, 0, 4)));
    const cell = Math.hypot(next!.x - here!.x, next!.y - here!.y);
    // How high a cell looks: the board is seen from above and in front.
    const deep = Math.max(...[new Vector3(0, 0, 5), new Vector3(1, 0, 4)].map((at) => Math.abs(stage.toScreen(at).y - here!.y)));
    // Labels shrink with the cells.
    const size = Math.min(1, Math.max(0.74, cell / 46));
    let boss = '';
    for (const view of all) {
      const { unit, at, figure } = view;
      seen.add(unit.id);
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
        : `<span class="pips${shown === unit.maxHp ? ' full' : ''}">${pips(shown, unit.maxHp)}</span>`;
      let news = '';
      const kind = !coming?.threat ? (unit.side === 'crew' ? 'friend' : 'loss') : unit.side === 'foe' ? 'own' : 'threat';
      if (coming?.dies) news = `<b class="${kind === 'loss' ? 'kill' : kind}">${unit.side === 'foe' && FOES[unit.kind as FoeKind].pulls ? ICONS.sea : ICONS.skull}</b>`;
      else if (coming && coming.loss > 0) news = `<b class="${kind}">−${coming.loss}</b>`;
      else if (coming && coming.heal > 0) news = `<b class="heal">+${coming.heal}</b>`;
      const plans = unit.side === 'foe' && hits.length > 0 && (!news || coming?.threat) ? hits.map((damage) => `<b class="plan${spent.has(unit.id) ? ' spent' : ''}">${spent.has(unit.id) ? '×' : damage}</b>`).join('') : '';
      // It matters for those that the attack can reach. At other times the creature is grey, and that says enough.
      const half = taught || marked === unit.id || within.has(unit.id) || (coming !== undefined && !coming.threat && coming.loss > 0);
      const dark = !coming?.dies && half && unit.side === 'foe' && !view.lit && !lit.has(unit.id) ? `<b class="dark" title="${t('Half damage in the dark.')}">½</b>` : '';
      // A wrench in the works is worth knowing about: nobody has to step aside.
      const stuck = unit.stuck === turn ? `<b class="stuck">${ICONS.close}</b>` : '';
      const held = unit.held === undefined ? '' : `<b class="held" title="${t('Held!')}">${ICONS.rope}</b>`;
      const sea = wet.has(unit.id) ? `<b class="wet">${ICONS.sea}</b>` : '';
      // What happens one after the other stays together. Everything else may stand on both sides of a face.
      const signs = coming?.late && plans ? [`${stuck}${held}${sea}`, `${plans}<i>›</i>${news}`, dark] : [`${stuck}${held}${sea}${news}`, `${plans}${dark}`];
      const label = this.written(unit.id, unit.side, `${bar}${signs.map((some) => (some ? `<span class="signs">${some}</span>` : '')).join('')}`);
      // What the crew loses lies on top of everything else.
      label.root.classList.toggle('grave', unit.side === 'crew' && news !== '');
      label.root.classList.toggle('marked', marked === unit.id);
      const { x, y } = stage.toScreen(at.clone());
      const foot = stage.over(at, 0, figure.near);
      const { gaze } = figure;
      const wide = figure.wide * cell * 1.15;
      stands.push({
        x, y, label, on: { x: at.x, y: at.z }, across: (cell * unit.size) / 2, deep: (deep * unit.size) / 2 - 1, first: unit.side === 'crew' && news !== '', tags: label.tags,
        body: { left: foot.x - wide, right: foot.x + wide, top: stage.over(at, figure.top, figure.near).y, bottom: foot.y },
        face: gaze.w > 0 ? { left: foot.x + (gaze.x - gaze.w / 2) * cell, right: foot.x + (gaze.x + gaze.w / 2) * cell, top: foot.y - (gaze.y + gaze.h / 2) * cell, bottom: foot.y - (gaze.y - gaze.h / 2) * cell } : null,
      });
    }
    for (const prop of props) {
      const goes = doomed.has(prop.id);
      if (!goes && (prop.hp === undefined || prop.maxHp === undefined)) continue;
      seen.add(prop.id);
      const coming = forecast.get(prop.id);
      const left = coming && !coming.threat ? Math.max(0, prop.hp! - coming.loss) : prop.hp!;
      const kind = coming?.threat ? 'threat' : 'friend';
      const news = !coming ? '' : `<span class="signs">${coming.dies ? `<b class="${kind}">${ICONS.skull}</b>` : `<b class="${kind}">−${coming.loss}</b>`}</span>`;
      // A barrel may blow up before it can roll.
      const label = this.written(prop.id, 'ward', goes ? `<span class="signs"><b class="threat">${ICONS.burst}</b></span>` : `<span class="pips">${pips(left, prop.maxHp!)}</span>${news}`);
      label.root.classList.toggle('grave', news !== '');
      const { x, y } = stage.toScreen(new Vector3(prop.x, 0, prop.y));
      const { y: top } = stage.toScreen(new Vector3(prop.x, 0.95, prop.y));
      stands.push({ x, y, label, on: prop, across: cell / 2, deep: deep / 2 - 1, first: news !== '', tags: label.tags, face: null, body: { left: x - cell * 0.36, right: x + cell * 0.36, top, bottom: y + deep * 0.15 } });
    }
    // The shadow of what is under a ring. It lies on the ground, so whoever stands there stands in front of it.
    for (const { x, y, foe } of marks) {
      const id = -1 - (x + y * 100);
      seen.add(id);
      const { root } = this.written(id, '', all.some(({ unit }) => unit.x === x && unit.y === y) ? '' : `<img class="shade" src="${portrait(foe)}" alt="">`);
      const foot = stage.toScreen(new Vector3(x, 0, y));
      root.style.transform = `translate(${foot.x.toFixed(1)}px, ${foot.y.toFixed(1)}px) scale(${size.toFixed(2)})`;
    }
    // Places are chosen again only when somebody has moved or something else is said, not when somebody breathes or the camera leans in.
    if (Math.abs(cell / this.cell - 1) > 0.12 || stands.some(({ on, label }) => !(Math.abs(label.x - on.x) + Math.abs(label.y - on.y) < 0.2))) {
      this.cell = cell;
      for (const { on, label } of stands) Object.assign(label, { x: on.x, y: on.y });
      for (const { label: { tags } } of stands) for (const tag of tags) Object.assign(tag, { w: tag.element.offsetWidth * size, h: tag.element.offsetHeight * size });
      arrange(stands, stage.size.w);
    }
    for (const { x, y, label } of stands) {
      label.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${size.toFixed(2)})`;
      for (const tag of label.tags) {
        // Somebody who walks by does not make it jump.
        const { x: from, y: on } = tag.now ?? tag;
        tag.now = Math.abs(tag.x - from) + Math.abs(tag.y - on) < 0.3 ? { x: tag.x, y: tag.y } : { x: from + (tag.x - from) * 0.3, y: on + (tag.y - on) * 0.3 };
        const written = `translate(${(tag.now.x / size).toFixed(1)}px, ${(tag.now.y / size).toFixed(1)}px)`;
        if (written !== tag.written) tag.element.style.transform = tag.written = written;
      }
    }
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
    // Under the head line, up to where it rises.
    element.style.top = `${Math.max(place.y, this.top.getBoundingClientRect().bottom + element.offsetHeight * 1.9)}px`;
    // All of it stays in the picture, also while it is a little larger.
    const half = element.offsetWidth * 0.625 + 6;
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
    // Hats and spines in the last row need some room.
    return { left: beside ? 8 : 4, top: top.bottom + (beside ? 24 : 12), right: beside ? panel.left - 8 : w - 4, bottom: beside ? h - 8 : panel.top - 4 };
  }

  dispose(): void {
    this.root.remove();
  }
}
