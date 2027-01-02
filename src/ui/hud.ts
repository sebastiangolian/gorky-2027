import { Vector3 } from 'three';
import { safe } from '../core/html';
import { listed, many, small, t } from '../core/lang';
import type { AttackId } from '../game/attacks';
import { floodIn, floodRow, heelIn, stillToCome } from '../game/battle';
import { tiltsTo } from '../lessons';
import { groupOf } from '../stood';
import { own } from '../size';
import { counts, isMet, taskOf, type Dared } from '../game/dares';
import { attackOf, goalLamps, terrain } from '../game/board';
import { FEATS, type FeatId } from '../game/feats';
import { CREW, FOES, PEOPLE, WARDS, type CrewKind, type FoeKind, type WardKind } from '../game/kinds';
import type { Feeling } from '../game/missions';
import type { Battle, Mark, Prop, Unit } from '../game/state';
import { portrait } from '../render/portraits';
import type { Free, Stage } from '../render/stage';
import type { UnitView } from '../render/view';
import { drawn } from './drawn';
import { spot, type Box, type Seen } from './balloon';
import { arrange, type Pin, type Stand, type Tag } from './labels';
import { attackIcon, ICONS } from './icons';
import { falling, LEAD, mark, pointer, signs } from './marks';

/** What will happen to a unit, shown above its head before the player decides. */
export interface Forecast {
  loss: number;
  dies: boolean;
  heal: number;
  /** A lasting forecast of the creatures' turn, as opposed to the attack being aimed. */
  threat: boolean;
  /** A creature that falls in its own turn, but only after it has struck. */
  late?: boolean;
  /** A creature that goes by itself. */
  leaves?: boolean;
  /** A creature that lives through the blow, but not through the end of the turn. */
  soon?: boolean;
  /** Of the crew, while an attack is being aimed: what the end of the turn takes after what the attack does. */
  then?: number;
}

/** What would lose the dare: the order that is being aimed, or the end of the turn as everybody stands now. */
export type Risk = 'order' | 'turn' | null;

export interface HudState {
  battle: Battle;
  selected: Unit | null;
  attack: AttackId | null;
  /** `closes` is for what can be put away with a cross, `moves` for what has the button that shows the whole order. */
  hint: { title: string; text: string; picture?: string; closes?: true; moves?: boolean } | null;
  /** The light bulb, if it is there: it waits, it has just been explained, or somebody is thinking. */
  idea: 'waits' | 'new' | 'thinks' | null;
  /** How many of the lamps that are the goal burn, as far as it has been shown. */
  lit: number;
  confirm: string | null;
  /** What is being aimed puts out a lamp that counts. */
  snuffs: boolean;
  /** There is more to read about the creature that the panel is about, and whether anybody has read about its kind before. */
  more: 'known' | 'new' | null;
  /** A cell to walk to is hidden behind that creature, or one from which the tapped lamp or pump works. */
  behind: 'it' | 'beside' | null;
  busy: boolean;
  /** What is about to be done to friends, or to what they guard, in two words. Nothing, if it hurts nobody. */
  harm: string | null;
  /** All of them together lose less than without it, so that is no warning. */
  spares: boolean;
  /** Somebody would not get up from it. */
  fatal: boolean;
  /** Nothing at all would come of the attack. */
  vain: boolean;
  /** What the crew has dared to do. */
  dare: Dared | undefined;
  /** What would lose the dare, if anything. */
  risk: Risk;
  /** The last turn in which the star for being quick can be won. */
  par: number | undefined;
  /** Nothing can be ordered, not even for later. */
  locked: boolean;
  canUndo: boolean;
  rewinds: number;
  /** Is there a turn to go back to? */
  canRewind: boolean;
  /** Who of the crew will fall when the turn ends, after what is being aimed, or at once through it. The thing to guard as well, if it breaks. */
  falls: ReadonlySet<number>;
  /** Those of them whom the order that is being aimed fells at once. */
  fells: ReadonlySet<number>;
  /** Whom a blow has just moved onto. */
  struck: ReadonlySet<number>;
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
  ask: () => void;
  /** Shows the whole order behind a hint. */
  unveil: () => void;
  undo: () => void;
  rewind: () => void;
  end: () => void;
  pause: () => void;
  tilt: () => void;
  dare: () => void;
  more: () => void;
  behind: () => void;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, parent: HTMLElement, label?: string): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.className = name;
  if (label) element.setAttribute('aria-label', label);
  if (element instanceof HTMLButtonElement) element.type = 'button';
  parent.append(element);
  return element;
};

interface Label {
  root: HTMLElement;
  html: string;
  tags: Shown[];
  /** Where its owner stood on the board when the places were chosen. */
  x: number;
  y: number;
  /** Where they stood in the last picture. */
  last: { x: number; y: number };
  pin?: Stuck;
}

/** A large sign with a tip, and where it is on the way to its place. */
interface Stuck extends Pin {
  root: HTMLElement;
  now?: { x: number; y: number };
}

/** Signs on the screen. Now is where they are on the way to their place. */
interface Shown extends Tag {
  /** What they are about. */
  about: string;
  /** Which way they stand on the screen, and for which size of the labels they were measured. */
  stood?: number;
  sized?: number;
  element: HTMLElement;
  now: { x: number; y: number } | null;
  written: string;
  /** The pointer to whoever they are about, once there was one. */
  leads?: HTMLElement;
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

/** Those who can still do something about the dare. */
type Standing = { turn: number; units: readonly Pick<Unit, 'side' | 'kind'>[] };
/** Of a dare that everybody has a part in: whoever has not done it yet. */
const waiting = ({ did = [] }: Dared, { units }: Standing): CrewKind[] => units.flatMap(({ side, kind }) => (side === 'crew' && !did.includes(kind as CrewKind) ? [kind as CrewKind] : []));
const faces = (kinds: readonly (CrewKind | FoeKind)[]): string => kinds.map((kind) => `<img src="${portrait(kind)}" alt="">`).join('');

/** What a dare is about, as signs. A face beside a skull is whoever has to deal the blow. A number of two parts wants to be filled up. A single one is what is left, and must not run out. */
const signsOf = (dare: Dared, b: Standing): string => {
  const { kind, n, count, who } = dare;
  const [whom, so] = [who ? faces([who]) : '', `${Math.min(count, n)}/${safe(n)}`];
  if (kind === 'swift') return `${ICONS.end}${Math.max(0, n - b.turn + 1)}`;
  if (kind === 'hurt') return `${ICONS.heart}${n > 0 ? Math.max(0, n - count) : ''}`;
  if (kind === 'dark') return ICONS.dark;
  if (kind === 'lamps') return ICONS.lamp;
  if (kind === 'last') return `${whom}${ICONS.skull}`;
  if (kind === 'drown') return `${ICONS.sea}${so}`;
  if (kind === 'own') return `${faces(['shuck'])}${ICONS.skull}${so}`;
  if (kind === 'each') return `${ICONS.skull}${faces(waiting(dare, b))}`;
  if (kind === 'many') return `${ICONS.bang}${so}`;
  if (kind === 'few') return `${ICONS.tent}${whom}`;
  return ICONS.shield;
};

/** The flag of a dare. It says what it is about and how far it is: pale while it stands, red in danger, gold with a tick when only the mission is left to win, grey with a cross when it is lost. */
const flag = (dare: Dared, b: Standing, risk: Risk): { name: string; look: string; html: string } => {
  const look = dare.state === 'failed' ? 'lost' : isMet(dare) ? 'met' : risk ? 'risk' : '';
  // How far it was does not matter any more.
  const signs = look === 'lost' || look === 'met' ? signsOf({ ...dare, did: b.units.map(({ kind }) => kind as CrewKind) }, b).replace(/[\d/]+$/, '') : signsOf(dare, b);
  return { name: `${t('Dare')}: ${taskOf(dare)}. ${standing(dare, b, risk)}`, look: `pennon ${look}`, html: `<i>${signs}${{ lost: ICONS.close, met: ICONS.check, risk: '<b>!</b>', '': '' }[look]}</i>` };
};
const late = (names: readonly string[]): string => (names.length === 1 ? t('Still to come: {name}. Only their own blow counts.', { name: names[0]! }) : t('Still to come: {names}. Only their own blows count.', { names: listed(names) }));
/** The same in words, and what counts. */
export const standing = (dare: Dared, b: Standing, risk: Risk): string => {
  const { state, kind, count, n } = dare;
  if (state === 'failed') return t('That is over. The mission still counts.');
  if (isMet(dare)) return t('That is done. Now win the mission.');
  const far = kind === 'swift' ? t('This is turn {turn}.', { turn: b.turn })
    : kind === 'hurt' && n > 0 ? count < n ? t('Lost so far: {n}. You can lose {left} more.', { n: count, left: n - count }) : t('Lost so far: {n}. Nothing more may be lost.', { n: count })
    : kind === 'last' ? t('Only a blow counts. A fire, the sea or another creature must not be faster.')
    : kind === 'each' ? late(waiting(dare, b).map((one) => CREW[one].name))
    : counts(dare) ? `${t('{n} of {all} so far.', { n: count, all: n })} ${kind === 'drown' ? t('Whoever is pushed into the water counts.') : kind === 'own' ? t('It counts when one creature fells another, or pushes it into the water.') : t('All in one blow, with everything it sets off.')}`
    : t('So far so good.');
  return risk === 'order' ? `${far} ${t('That is the end of the dare.')}` : risk ? `${far} ${t('It would be over if the turn ended now.')}` : far;
};

/** How far the goal is. */
const goalText = (b: Battle, lit: number): string => {
  const { goal, props, units } = b;
  if (goal.kind === 'gather') return ` · ${t('chests: {n}', { n: props.filter(({ kind }) => kind === 'crate').length })}`;
  if (goal.kind === 'lamps') {
    return ` · ${t('{some} of {all} lit', { some: lit, all: goalLamps(b).length })}`;
  }
  if (goal.kind === 'exit') {
    const crew = units.filter(({ side }) => side === 'crew');
    return ` · ${t('{some} of {all} there', { some: crew.filter((unit) => terrain(b, unit) === 'exit').length, all: crew.length })}`;
  }
  if (goal.kind === 'hunt') {
    const left = units.filter(({ kind }) => kind === goal.foe).length;
    // A big one is alone, the others are counted down to the last.
    return FOES[goal.foe].size === 2 ? '' : ` · ${goal.foe === 'choir' ? small(groupOf(goal.foe)) : groupOf(goal.foe)}: ${left}`;
  }
  if (goal.kind !== 'clear' && goal.kind !== 'riddle') return '';
  const left = units.filter(({ side }) => side === 'foe').length;
  const coming = stillToCome(b);
  if (coming?.n === 0) return ` · ${t('creatures: {n}', { n: left })}`;
  // Beside the flag of a dare there is less room, and none for a number that may not come true.
  if (coming?.atMost) return ` · ${b.dare ? t('creatures: {n}+', { n: left }) : t('creatures: {left}, at most {n} more', { left, n: coming.n })}`;
  if (coming) return ` · ${b.dare ? t('creatures: {n}+{more}', { n: left, more: coming.n }) : many(coming.n, 'creatures: {left}, {n} more to come', 'creatures: {left}, {n} more to come', { left })}`;
  const more = b.marks.length > 0 || Object.keys(b.waves).some((turn) => Number(turn) > b.turn);
  return ` · ${more && b.dare ? t('creatures: {n}+', { n: left }) : more ? t('creatures: {n}, more to come', { n: left }) : t('creatures: {n}', { n: left })}`;
};

/** How long the note of a trick is there, in milliseconds. */
const TOAST = 3400;
/** The number of a pin is that of whoever it is about, and this. */
const PINS = 1e6;
/** So many signs in one corner are too many: there the health of a creature that hurts nobody and is out of reach is only a small dark heart, unless there is room for the number. */
const CROWD = 5;
/** Everybody has to stand for this long before the board counts as resting. */
const REST = 150;
/** For how many milliseconds the number of lamps stands out after it has changed. */
const SWING = 1500;

/** Up to this height a screen that is wider than high is a phone that lies, as in the styles. */
const LOW = 480;

export class Hud {
  readonly root: HTMLElement;
  private readonly goal: HTMLElement;
  private readonly tilt: HTMLButtonElement;
  private readonly dare: HTMLButtonElement;
  private readonly turn: HTMLElement;
  private readonly wide: ResizeObserver;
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
  /** Somebody was still walking when places were chosen, so the others kept theirs. */
  private hasty = false;
  /** How many large signs there were in the last picture. */
  private pins = 0;
  /** When somebody on the board last took a step. */
  private stirred = -Infinity;
  private readonly banner: HTMLElement;
  /** Why nothing happened. Whoever sees the red button does not need it. */
  private readonly refused: HTMLElement;
  /** Who is about to fall. Whoever sees the board does not need it. */
  private readonly alarm: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly top: HTMLElement;
  private old = '';
  /** How many lamps burned in the last picture, and when that changed. */
  private lit: number | null = null;
  private swing: { way: 'up' | 'down'; at: number } | null = null;
  /** The line about what has just happened to the lamps. */
  private line: HTMLElement | null = null;
  private lineTimer = 0;
  /** A phone that lies: everything is in one column on the right, and the board has all the rest. */
  private low = false;
  private praise: { element: HTMLElement; since: number } | null = null;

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
    // Another width, or another size of the letters, breaks the line somewhere else.
    this.wide = new ResizeObserver(() => this.trimDots());
    this.wide.observe(middle);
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
    this.alarm = make('p', 'heard', this.root);
    this.alarm.setAttribute('role', 'alert');

    // One listener for buttons that are drawn again and again.
    this.panel.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-do]');
      if (!button || button.disabled) return;
      const { do: what, value = '' } = button.dataset;
      if (what === 'select') actions.select(Number(value));
      if (what === 'choose') actions.choose(value as AttackId);
      if (what === 'confirm') actions.confirm();
      if (what === 'cancel') actions.cancel();
      if (what === 'ask') actions.ask();
      if (what === 'unveil') actions.unveil();
      if (what === 'more') actions.more();
      if (what === 'behind') actions.behind();
    });
  }

  set goalText(text: string) {
    this.goal.textContent = text;
  }

  draw(state: HudState): void {
    const { battle, selected, attack, hint, confirm, busy, locked } = state;
    const key = JSON.stringify([battle.turn, battle.salvage, battle.props.length, battle.units.filter((unit) => unit.side === 'crew'), goalText(battle, state.lit), selected?.id, attack, hint, state.idea, confirm, state.more, state.behind, busy, locked, state.canUndo, state.rewinds, state.canRewind, state.feelings, [...state.falls], [...state.fells], [...state.struck], state.done, state.sideways, state.dare, state.risk]);
    if (key === this.old) return;
    this.old = key;
    this.refused.textContent = '';
    this.root.classList.toggle('busy', busy);
    const named = (now: boolean): string[] => battle.units.filter(({ id }) => state.falls.has(id) && state.fells.has(id) === now).map(({ kind }) => CREW[kind as CrewKind].name);
    const [at, later] = [named(true), named(false)];
    const breaks = battle.props.find(({ id }) => state.falls.has(id));
    const alarm = [at.length > 0 ? t('{names} will fall at once.', { names: listed(at) }) : '', later.length > 0 ? t('{names} will fall when the turn ends.', { names: listed(later) }) : '', breaks ? t('{name} will break.', { name: WARDS[breaks.kind as WardKind].name }) : ''].filter(Boolean).join(' ');
    // Only a change is read out, so nobody hears it again after every step. A new turn is news.
    if ((!busy || locked) && this.alarm.textContent !== alarm) this.alarm.textContent = alarm;
    const { goal } = battle;
    const { dare } = state;
    const turn = goal.kind === 'survive' ? t('Turn {turn} of {all}', { turn: Math.min(battle.turn, goal.turns), all: goal.turns }) : t('Turn {turn}', { turn: battle.turn });
    const words = goal.kind === 'survive' ? turn : goal.kind === 'riddle' ? goalText(battle, state.lit).slice(3) : `${turn}${tideText(battle)}${goalText(battle, state.lit)}`;
    const star = state.par && battle.turn <= state.par ? ` · ${t('★ by turn {n}', { n: state.par })}` : '';
    // A line ends between two things, not in the middle of one.
    if (goal.kind === 'lamps') {
      if (this.lit !== null && this.lit !== state.lit) this.swing = { way: state.lit > this.lit ? 'up' : 'down', at: performance.now() };
      this.lit = state.lit;
    }
    // The line is written again for every tap. That must not cut short what shows that the number has changed, nor begin it again.
    const since = this.swing ? performance.now() - this.swing.at : SWING;
    const count = goal.kind === 'lamps' && since < SWING ? goalText(battle, state.lit).slice(3) : null;
    this.turn.innerHTML = `${words}${star}`.split(' · ').map((part) => (part === count ? `<span class="${this.swing!.way}" style="animation-delay:-${Math.round(since)}ms">${part}</span>` : `<span>${part}</span>`)).join('<i class="dot">\u00a0· </i>');
    this.trimDots();

    const ship = tilt(battle, state.sideways);
    this.tilt.hidden = ship === null;
    if (ship) {
      this.tilt.className = ship.look;
      this.tilt.innerHTML = ship.html;
      this.tilt.setAttribute('aria-label', ship.name);
    }

    const waving = dare && flag(dare, battle, state.risk);
    this.dare.hidden = !waving;
    if (waving && this.dare.getAttribute('aria-label') !== waving.name) {
      // It shakes when it is lost and jumps when it is met, once each: not when the page is opened, and not for every number after that.
      const news = this.dare.className !== waving.look && this.dare.getAttribute('aria-label') !== null;
      this.dare.className = waving.look;
      this.dare.innerHTML = waving.html;
      this.dare.firstElementChild!.classList.toggle('news', news);
      this.dare.setAttribute('aria-label', waving.name);
    }

    // On a phone that lies there is room for whoever it is about.
    const face = hint?.picture ?? (selected && drawn(selected.kind as CrewKind, 'still', false, state.feelings[selected.id]));
    this.who.innerHTML = face ? `<img src="${face}" alt="" class="${hint?.picture ? 'foe' : ''}">` : '';
    this.hint.classList.toggle('blank', !state.idea && (!hint || (!hint.title && !hint.text)));
    const no = `<button type="button" class="no" data-do="cancel" aria-label="${t('Cancel')}">${ICONS.close}</button>`;
    // A yes that hurts friends is red, and says what it does instead of "Go". One that saves more than it costs says it as well, but is no warning.
    const harm = state.spares && state.snuffs ? null : state.harm;
    const own = state.spares ? t('{name}, costs your own side less than it saves', { name: confirm ?? '' }) : t('{name}, hurts your own side', { name: confirm ?? '' });
    const about = harm ? ` aria-label="${own}: ${harm}"` : state.snuffs ? ` aria-label="${t('{name}, puts out a lamp', { name: confirm ?? '' })}"` : state.vain ? ` aria-label="${t('{name}, hits nobody', { name: confirm ?? '' })}"` : '';
    const yes = confirm ? `<button type="button" class="yes ${state.snuffs || (state.harm && !state.spares) ? 'harm' : harm ? 'costs' : state.vain ? 'vain' : ''}" data-do="confirm"${about}>${harm || state.snuffs ? `<b>${harm ? (state.fatal ? ICONS.skull : ICONS.burst) : ICONS.lamp}${t('Go|do')}</b> <span>${harm || t('A lamp goes out|button')}</span>` : `${ICONS.check}<span>${confirm}</span>`}</button>` : '';
    const bulb = t('Hint: what matters most now');
    const idea = state.idea ? `<button type="button" class="idea ${state.idea}" data-do="ask" aria-label="${bulb}" title="${bulb} (H)" aria-keyshortcuts="h" aria-busy="${state.idea === 'thinks'}">${ICONS.idea}<span>${t('Hint|button')}</span></button>` : '';
    // The light bulb is at the left end, far from where a yes comes up: a second tap in its place agrees to nothing.
    // They stand on the edge of the panel, where they take no room from the words, and far from the yes.
    const tabs = hint && (state.more || state.behind) ? `<div class="tabs">${state.more ? `<button type="button" class="more ${state.more}" data-do="more" aria-keyshortcuts="i"><span><i>i</i>${state.more === 'new' ? t('New: what is it?') : t('More|button')}</span></button>` : ''}${state.behind ? `<button type="button" class="behind" data-do="behind"><span>${ICONS.steps}${state.behind === 'beside' ? t('Stand beside it') : t('Walk behind it')}</span></button>` : ''}</div>` : '';
    this.hint.innerHTML = tabs + idea + (hint
      ? `${hint.picture ? `<img src="${hint.picture}" alt="">` : ''}<p><b>${hint.title}</b> ${hint.text}</p>${hint.closes ? `<button type="button" class="no" data-do="cancel" aria-label="${t('Close')}">${ICONS.close}</button>` : ''}${hint.moves ? `<button type="button" class="unveil" data-do="unveil">${t('Show the move')}</button>` : ''}${confirm ? no + yes : ''}`
      : '');
    this.fitText();
    this.attacks.innerHTML = selected
      ? selected.attacks.map((id) => {
        const info = attackOf(selected, id);
        const left = info.charges === undefined ? null : selected.charges[id] ?? 0;
        const off = locked || selected.acted;
        // One that is used up can be tapped all the same: then it says so.
        const empty = !off && left === 0;
        const what = info.damage > 0 ? info.shape === 'around' ? t('{n} to all', { n: info.damage }) : many(info.damage, '{n} damage', '{n} damage') : info.heal ? t('+{n} health', { n: info.heal }) : info.push ? t('push {n}', { n: info.push }) : info.pull ? t('drag') : info.keg ? t('puts one down') : t('light');
        return `<button type="button" data-do="choose" data-value="${id}" class="${attack === id ? 'chosen' : ''}" ${off ? 'disabled' : ''} ${empty ? 'aria-disabled="true"' : ''} aria-pressed="${attack === id}">
          ${attackIcon(id)}<span><b>${safe(info.name)}</b><small>${what}</small></span>${left === null ? '' : `<em aria-label="${t('{n} left', { n: left })}">${safe(left)}</em>`}</button>`;
      }).join('')
      : '';
    // Everybody keeps their place among the others, wherever on the map they begin.
    const people = battle.units.filter((unit) => unit.side === 'crew').sort((one, two) => PEOPLE.indexOf(one.kind as CrewKind) - PEOPLE.indexOf(two.kind as CrewKind));
    this.crew.innerHTML = people.map((unit) => {
      const { name } = CREW[unit.kind as CrewKind];
      const done = unit.moved && unit.acted;
      const falls = state.falls.has(unit.id);
      return `<button type="button" data-do="select" data-value="${safe(unit.id)}" class="${selected?.id === unit.id ? 'chosen' : ''} ${done ? 'done' : ''} ${falls ? 'falls' : ''} ${state.struck.has(unit.id) ? 'struck' : ''}" aria-pressed="${selected?.id === unit.id}" aria-label="${name}, ${t('{hp} of {most} health', { hp: unit.hp, most: unit.maxHp })}${falls ? `, ${state.fells.has(unit.id) ? t('will fall at once') : t('will fall when the turn ends')}` : ''}">
        <img src="${drawn(unit.kind as CrewKind, 'still', true, state.feelings[unit.id])}" alt=""><span class="bar"><i style="width:${(unit.hp / unit.maxHp) * 100}%"></i></span><b>${safe(unit.hp)}</b>
        <span class="left"><i class="${unit.moved ? '' : 'on'}"></i><i class="${unit.acted ? '' : 'on'}"></i></span>${falls ? `<span class="skull">${ICONS.skull}</span>` : ''}</button>`;
    }).join('');
    this.end.disabled = locked;
    this.end.innerHTML = `${ICONS.end}<span>${t('End turn')}</span>`;
    this.end.classList.toggle('ready', state.done && !busy);
    this.undo.disabled = busy || !state.canUndo;
    this.rewind.innerHTML = `${ICONS.rewind}${Number.isFinite(state.rewinds) ? `<em>${safe(state.rewinds)}</em>` : ''}`;
    this.rewind.setAttribute('aria-label', Number.isFinite(state.rewinds) ? t('Take back a turn, {n} left', { n: state.rewinds }) : t('Start again'));
    this.rewind.disabled = busy || state.rewinds === 0 || !state.canRewind;
  }

  /** Between two lines there is no dot: at the end of one it looks as if something were missing. It keeps its place, so nothing else moves. */
  private trimDots(): void {
    if (!this.turn.isConnected) return;
    for (const dot of this.turn.querySelectorAll<HTMLElement>('.dot')) {
      const [before, after] = [dot.previousElementSibling!.getBoundingClientRect(), dot.nextElementSibling!.getBoundingClientRect()];
      dot.style.visibility = after.top >= before.bottom - before.height / 2 ? 'hidden' : '';
    }
  }

  /** There is more to say than fits. */
  crammed = false;
  /** So many lines the text on the panel takes. */
  lines = 0;

  /** What is too long for the room there is gets smaller letters, then the place of the picture, and then it scrolls, also with the keyboard. */
  private fitText(): void {
    // Without a screen there is nothing to measure.
    if (!this.hint.isConnected) return;
    const words = this.hint.querySelector('p');
    this.hint.classList.remove('wordy', 'bare', 'further');
    const { maxHeight, paddingTop, paddingBottom } = getComputedStyle(this.hint);
    this.lines = words ? Math.round(words.offsetHeight / parseFloat(getComputedStyle(words).lineHeight)) || 0 : 0;
    // In the column of a lying phone the words get what the rest leaves.
    this.crammed = words !== null && (words.scrollHeight > words.clientHeight + 1 || words.offsetHeight + parseFloat(paddingTop) + parseFloat(paddingBottom) > (parseFloat(maxHeight) || Infinity) + 1);
    if (!words || !this.crammed) return;
    const over = (): boolean => words.scrollHeight > words.clientHeight + 1;
    this.hint.classList.add('wordy');
    if (over()) this.hint.classList.add('bare');
    if (!over()) return;
    words.tabIndex = 0;
    // As long as something stands below the edge, one sees that it goes on.
    const goesOn = (): void => { this.hint.classList.toggle('further', words.scrollTop + words.clientHeight < words.scrollHeight - 2); };
    words.addEventListener('scroll', goesOn, { passive: true });
    goesOn();
  }

  /** Nothing is written over anybody from an attack until everything rests. */
  set hushed(on: boolean) {
    this.labels.classList.toggle('hushed', on);
  }

  /** The label with this number, with this in it. Each group of signs finds its own place. */
  private written(id: number, name: string, html: string): Label {
    let label = this.shown.get(id);
    if (!label) {
      label = { root: make('div', `label ${name}`, this.labels), html: '', tags: [], x: NaN, y: NaN, last: { x: NaN, y: NaN } };
      this.shown.set(id, label);
    }
    if (html !== label.html) {
      const before = label.tags;
      label.root.innerHTML = label.html = html;
      label.tags = [...label.root.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child.childElementCount > 0).map((element) => {
        const about = element.className;
        // What takes the place of another one stays there, if it can.
        const old = before.find((one) => one.about === about);
        return { element, about, written: '', ways: [{ w: 0, h: 0 }], way: old?.way ?? 0, x: old?.x ?? 0, y: old?.y ?? 0, now: old?.now ?? null, ...(old?.spot === undefined ? {} : { spot: old.spot }) };
      });
      // Places are looked for again.
      label.x = NaN;
    }
    return label;
  }

  /** Health and intentions of everybody, each in the own cell. */
  label(views: Iterable<UnitView>, props: readonly Prop[], stage: Stage, forecast: Map<number, Forecast>, marked: number | null, { chosen, half, strange, spent, within, focus, marks, turn, doomed, wet, falls, struck, roams, meant, reached }: { chosen: number | null; half: ReadonlySet<number>; strange: ReadonlySet<number>; spent: ReadonlySet<number>; within: ReadonlySet<number>; focus: boolean; marks: readonly Mark[]; turn: number; doomed: ReadonlySet<number>; wet: ReadonlySet<number>; falls: ReadonlySet<number>; struck: ReadonlySet<number>; roams: boolean; meant: number | null; reached: ReadonlySet<number> }): void {
    this.labels.classList.toggle('focus', focus);
    this.root.classList.toggle('sideways', stage.sideways);
    const seen = new Set<number>();
    const all = [...views];
    const stands: (Stand & { label: Label; on: { x: number; y: number }; pin?: Stuck })[] = [];
    const [here, next] = [0, 1].map((x) => stage.toScreen(new Vector3(x, 0, 4)));
    const cell = Math.hypot(next!.x - here!.x, next!.y - here!.y);
    // How high a cell looks: the board is seen from above and in front.
    const deep = Math.max(...[new Vector3(0, 0, 5), new Vector3(1, 0, 4)].map((at) => Math.abs(stage.toScreen(at).y - here!.y)));
    // Labels shrink with the cells, but nothing gets smaller than 14 px, and they grow a little.
    const size = Math.min(1.05, Math.max(0.74, cell / 46));
    // What must not be missed stays larger than that.
    const large = Math.max(0.86, size);
    let boss = '';
    // Whatever strikes, falls or stands in a corner full of signs.
    const speaks = all.filter(({ unit }) => unit.intents.length > 0 || forecast.has(unit.id) || unit.side === 'foe').map(({ unit }) => unit);
    const crowded = (unit: Unit): boolean => speaks.filter((other) => other !== unit && Math.abs(other.x - unit.x) <= 1 && Math.abs(other.y - unit.y) <= 1).length >= CROWD - 1;
    const pinned = (id: number, html: string, r: number): Stuck => {
      seen.add(id + PINS);
      const label = this.written(id + PINS, 'pinned', html);
      label.pin ??= { root: label.root, r: 0, tail: 0, x: 0, y: 0, angle: 0 };
      // On a phone that lies the cells are low: a drop of the full size lies on those that have to be tapped.
      const half = this.low ? 0.5 : 1;
      label.root.classList.toggle('half', this.low);
      return Object.assign(label.pin, { r: r * large * half, tail: r * large * half * 0.55 });
    };
    for (const view of all) {
      const { unit, at, stand, figure } = view;
      seen.add(unit.id);
      const coming = forecast.get(unit.id);
      // One sign for every attack that is coming.
      const hits = unit.intents.map((intent) => attackOf(unit, intent.attack).damage).filter((damage) => damage > 0);
      const shown = coming && !coming.threat ? Math.max(0, unit.hp - coming.loss + (coming.loss > 0 ? coming.heal : 0)) : unit.hp;
      const crew = unit.side === 'crew';
      const big = unit.size === 2;
      // The health of a big one stands at the top of the screen, where it covers nobody.
      // Until an attack has happened, the number and the bar stay. What it would take is a part of the bar that pulses.
      if (big) {
        const left = Math.min(shown, unit.hp);
        const takes = left < unit.hp ? `<s style="width:${((unit.hp - left) / unit.maxHp) * 100}%"></s>` : '';
        boss = `<span class="life"><span class="long"><i style="width:${(left / unit.maxHp) * 100}%"></i>${takes}</span><em>${takes ? `${safe(unit.hp)} → ${safe(left)}` : safe(unit.hp)}</em></span>`;
      }
      // What is there for everybody has to matter in this turn. The rest is quiet until it does: for whoever is chosen or looked at, and for whom the attack in hand reaches.
      const near = marked === unit.id || chosen === unit.id || within.has(unit.id) || (coming !== undefined && !coming.threat);
      // Of the crew the faces below have the number.
      const strikes = hits.length > 0 && !spent.has(unit.id);
      // One that dies by itself has nothing left, and in a corner full of signs one that does nothing says nothing.
      const heap = !crew && !near && !big && !coming?.dies && !strikes && !reached.has(unit.id) && crowded(unit);
      const quiet = heap || (!crew && !near && !big && coming?.dies === true);
      const health = (quiet && !heap) || big || coming?.soon || (coming?.leaves && !coming.threat && coming.loss > 0) || (coming?.dies && !coming.threat) || (crew && (!near || shown === unit.maxHp)) ? '' : mark(crew ? 'hp ours' : 'hp', safe(shown));
      const kind = !coming?.threat ? (crew ? 'friend' : 'loss') : crew ? 'threat' : 'own';
      let news = '';
      if (coming?.leaves) news = `${!coming.threat && coming.loss > 0 ? `${mark('loss', `−${coming.loss}`)}<i>›</i>` : ''}${mark('own', ICONS.sea)}`;
      // For one of the crew there is the pin.
      else if (coming?.dies) news = crew ? '' : mark(kind === 'loss' ? 'kill' : kind, !crew && FOES[unit.kind as FoeKind].pulls ? ICONS.sea : ICONS.skull);
      // It loses something now, and the rest of it by itself.
      else if (coming?.soon) news = `${coming.loss > 0 ? `${mark('loss', `−${coming.loss}`)}<i>›</i>` : ''}${mark('own', ICONS.skull)}`;
      // What a creature loses through its own side does not change what it does this turn. Of a big one nothing else is said on the board.
      else if (coming && (kind !== 'own' || near || big)) news = `${coming.loss > 0 ? mark(kind, `−${coming.loss}`) : ''}${coming.heal > 0 ? mark('heal', `+${coming.heal}`) : ''}${coming.then ? `<i>›</i>${mark('threat', `−${coming.then}`)}` : ''}`;
      const plans = !crew && hits.length > 0 && (strikes || !quiet) && (!news || coming?.threat) ? hits.map((damage) => mark(spent.has(unit.id) ? 'plan spent' : 'plan', safe(damage))).join('') : '';
      // While somebody may walk, a large pin would lie on where to go: a small skull at their own number says the same.
      if (roams && crew && falls.has(unit.id)) news = `${news}${mark('fall', ICONS.skull)}`;
      const dark = !coming?.dies && half.has(unit.id) ? mark('dark', '½') : '';
      const unknown = strange.has(unit.id) ? mark('new', '?') : '';
      // A wrench in the works: nobody has to step aside. An eel: no walking. The sea: they go overboard.
      const state = near ? `${unit.stuck === turn ? mark('stuck', ICONS.close) : ''}${unit.held === undefined ? '' : mark('held', ICONS.rope)}${wet.has(unit.id) ? mark('wet', ICONS.sea) : ''}` : '';
      // What happens one after the other stays together. Everything else may stand on both sides of a face.
      const late = coming?.late && plans;
      // How hard it hits and what it has left are one thing to look at, and so are what somebody loses and what is left of that.
      const html = late ? `${signs('all', plans, '<i>›</i>', news)}${signs('more', health, state, dark, unknown)}` : `${signs(heap && !plans && !news ? 'all may' : 'all', plans || news, health)}${signs('more', plans ? news : '', state, dark, unknown)}`;
      const label = this.written(unit.id, unit.side, html);
      // What the crew loses lies on top of everything else.
      label.root.classList.toggle('grave', crew && news !== '');
      const pin = crew && falls.has(unit.id) && !roams ? pinned(unit.id, falling(drawn(unit.kind as CrewKind, 'still', true, 'surprised')), 24) : meant === unit.id ? pinned(unit.id, pointer(), 17) : undefined;
      label.root.classList.toggle('struck', struck.has(unit.id));
      this.shown.get(unit.id + PINS)?.root.classList.toggle('struck', struck.has(unit.id));
      if (label.root.classList.contains('marked') !== (marked === unit.id)) {
        label.root.classList.toggle('marked', marked === unit.id);
        for (const tag of label.tags) delete tag.sized;
        label.x = NaN;
      }
      const { x, y } = stage.toScreen(at.clone());
      const foot = stage.over(stand, 0, figure.near);
      const { gaze } = figure;
      const wide = figure.wide * cell * 1.15;
      stands.push({
        x, y, label, on: { x: at.x, y: at.z }, across: (cell * unit.size) / 2, deep: (deep * unit.size) / 2 - 1, first: crew && news !== '', tags: label.tags, ...(pin ? { pin } : {}),
        body: { left: foot.x - wide, right: foot.x + wide, top: stage.over(stand, figure.top, figure.near).y, bottom: foot.y },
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
      const news = !coming || coming.dies ? '' : `${mark(kind, `−${coming.loss}`)}${coming.then ? `<i>›</i>${mark('threat', `−${coming.then}`)}` : ''}`;
      // A barrel may blow up before it can roll.
      const skull = roams && falls.has(prop.id) ? mark('fall', ICONS.skull) : '';
      const label = this.written(prop.id, 'ward', goes ? signs('all', mark('threat', ICONS.burst)) : signs('all', news, skull, mark('hp ward', safe(left))));
      label.root.classList.toggle('grave', news !== '');
      const pin = falls.has(prop.id) && !roams ? pinned(prop.id, falling(null), 24) : undefined;
      const { x, y } = stage.toScreen(new Vector3(prop.x, 0, prop.y));
      const { y: top } = stage.toScreen(new Vector3(prop.x, 0.95, prop.y));
      stands.push({ x, y, label, on: prop, across: cell / 2, deep: deep / 2 - 1, first: news !== '', tags: label.tags, ...(pin ? { pin } : {}), face: null, body: { left: x - cell * 0.36, right: x + cell * 0.36, top, bottom: y + deep * 0.15 } });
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
    const other = Math.abs(cell / this.cell - 1) > 0.12;
    const needs = stands.map(({ on, label, pin }) => other || (pin !== undefined && pin.spot === undefined) || !(Math.abs(label.x - on.x) + Math.abs(label.y - on.y) < 0.2));
    // A pin that comes or goes changes what is free around it.
    const pins = stands.filter(({ pin }) => pin).length;
    if (pins !== this.pins) this.hasty = true;
    this.pins = pins;
    // While somebody walks past, the signs of those who stand still do not jump about. Everybody's place is thought over when all of them rest.
    // One frame without a step is no rest: on a fast screen, or when two frames come at once, somebody in mid-walk hardly moves.
    const now = performance.now();
    if (stands.some(({ on, label: { last } }) => Math.abs(last.x - on.x) + Math.abs(last.y - on.y) > 0.01)) this.stirred = now;
    const walks = now - this.stirred < REST;
    for (const { on, label } of stands) label.last = { x: on.x, y: on.y };
    if (needs.includes(true) || (this.hasty && !walks)) {
      this.hasty = walks && !other;
      this.cell = cell;
      for (const [i, { on, label }] of stands.entries()) if (needs[i] || !this.hasty) Object.assign(label, { x: on.x, y: on.y });
      for (const { label: { tags } } of stands) for (const tag of tags) {
        if (tag.sized === size) continue;
        tag.sized = size;
        tag.element.classList.remove('out');
        if (tag.element.classList.contains('may')) tag.small = { w: 13 * size, h: 12 * size };
        const parts = [...tag.element.children].filter((one) => one !== tag.leads).map((one) => ({ w: (one as HTMLElement).offsetWidth * size, h: (one as HTMLElement).offsetHeight * size }));
        const [w, h] = [parts.map((one) => one.w), parts.map((one) => one.h)];
        const [sum, most] = [(all: number[]) => all.reduce((one, two) => one + two, 0), (all: number[]) => Math.max(...all)];
        // Two of them can stand one above the other. What happens one after the other is read from the left to the right.
        tag.ways = parts.length === 2 ? [{ w: sum(w), h: most(h) }, { w: most(w), h: sum(h) }] : [{ w: sum(w), h: most(h) }];
      }
      const [top, bottom] = [this.top.getBoundingClientRect().bottom, this.panel.getBoundingClientRect().top].map(own) as [number, number];
      // Beside the orders on a phone that lies, and above them on one that stands.
      arrange(stands, stage.size.w, this.hasty ? (i) => !needs[i] : undefined, { top: this.low ? 0 : top - 14, bottom: bottom > top + 60 ? bottom : stage.size.h });
    }
    for (const { x, y, label } of stands) {
      label.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${size.toFixed(2)})`;
      for (const tag of label.tags) {
        if (tag.small) tag.element.classList.toggle('out', tag.out === true);
        if (tag.way !== tag.stood) tag.element.classList.toggle('stood', (tag.stood = tag.way) === 1);
        // Somebody who walks by does not make it jump.
        const { x: from, y: on } = tag.now ?? tag;
        tag.now = Math.abs(tag.x - from) + Math.abs(tag.y - on) < 0.3 ? { x: tag.x, y: tag.y } : { x: from + (tag.x - from) * 0.3, y: on + (tag.y - on) * 0.3 };
        const written = `translate(${(tag.now.x / size).toFixed(1)}px, ${(tag.now.y / size).toFixed(1)}px)`;
        if (written !== tag.written) tag.element.style.transform = tag.written = written;
        this.lead(tag, size);
      }
    }
    for (const { x, y, pin } of stands) {
      if (!pin) continue;
      const { x: from, y: on } = pin.now ?? pin;
      pin.now = Math.abs(pin.x - from) + Math.abs(pin.y - on) < 0.3 ? { x: pin.x, y: pin.y } : { x: from + (pin.x - from) * 0.3, y: on + (pin.y - on) * 0.3 };
      const written = `translate(${(x + pin.now.x).toFixed(1)}px, ${(y + pin.now.y).toFixed(1)}px) scale(${(large * (this.low ? 0.5 : 1)).toFixed(2)})`;
      if (pin.root.style.transform !== written) pin.root.style.transform = written;
      pin.root.style.setProperty('--to', `${pin.angle.toFixed(2)}rad`);
    }
    if (this.boss.innerHTML !== boss) this.boss.innerHTML = boss;
    for (const [id, label] of this.shown) {
      if (seen.has(id)) continue;
      label.root.remove();
      this.shown.delete(id);
    }
  }

  /** The pointer from signs to whoever they are about. It begins under them, so only its tip is seen. */
  private lead(tag: Shown, size: number): void {
    if (!tag.lead) {
      if (tag.leads) tag.leads.hidden = true;
      return;
    }
    if (!tag.leads) {
      tag.leads = document.createElement('i');
      tag.leads.className = 'lead';
      tag.leads.innerHTML = LEAD;
      tag.element.append(tag.leads);
    }
    const { w, h } = tag.ways[tag.way]!;
    const { x, y } = tag.lead;
    tag.leads.hidden = false;
    tag.leads.style.width = `${(Math.hypot(x, y) / size).toFixed(1)}px`;
    tag.leads.style.transform = `translate(${(w / 2 / size).toFixed(1)}px, ${(h / 2 / size - 6).toFixed(1)}px) rotate(${Math.atan2(y, x).toFixed(2)}rad)`;
  }

  float(at: Vector3, stage: Stage, text: string, kind: string): void {
    const place = stage.toScreen(at);
    const element = make('div', `float ${kind}`, this.labels);
    element.textContent = text;
    element.style.left = `${place.x}px`;
    // Under the head line, up to where it rises.
    element.style.top = `${Math.max(place.y, (this.low ? 0 : own(this.top.getBoundingClientRect().bottom)) + element.offsetHeight * 1.9)}px`;
    // All of it stays in the picture, also while it is a little larger.
    const half = element.offsetWidth * 0.625 + 6;
    element.style.left = `${Math.max(half, Math.min(this.labels.clientWidth - half, place.x))}px`;
    element.addEventListener('animationend', () => element.remove());
    // Animations never end on a hidden page.
    setTimeout(() => element.remove(), 2000);
  }

  /** Something waits for the button itself. */
  nudge(reason: 'harm' | 'vain' | 'reach', held = ''): void {
    if (reason === 'reach') {
      const words = this.hint.querySelector<HTMLElement>('p');
      if (!words) return;
      words.classList.remove('nudge');
      void words.offsetWidth;
      words.classList.add('nudge');
      return;
    }
    const button = this.hint.querySelector<HTMLElement>('.yes');
    if (!button) return;
    button.classList.remove('nudge');
    void button.offsetWidth;
    button.classList.add('nudge');
    // Only a change is read out, so the same words end in another space the next time.
    const name = button.querySelector('span')!.textContent!;
    const why = reason === 'harm' ? `${held} ${t('The button "{name}" does it anyway.', { name })}` : t('Nothing was done: it would hit nobody. The button "{name}" does it anyway.', { name });
    this.refused.textContent = this.refused.textContent === why ? `${why}\u00a0` : why;
  }

  /** One line under the head line about what the creatures have done to the lamps, or what was in a chest, or that the dare is lost. It goes by itself when its time is over, so no hint can hide it. */
  tell(text: string, stays?: number, icon: 'lamp' | 'salvage' | 'flag' | 'skull' = 'lamp'): void {
    window.clearTimeout(this.lineTimer);
    if (!text) {
      this.line?.remove();
      this.line = null;
      return;
    }
    if (!this.line) {
      this.line = make('p', 'lampline', this.root);
      this.line.setAttribute('role', 'status');
      this.line.style.top = `${this.low ? 5 : Math.round(own(this.top.getBoundingClientRect().bottom)) - 2}px`;
      // "They move" stands in the same place and has been read by now.
      if (this.banner.classList.contains('foes')) this.banner.className = 'banner';
    }
    if (this.line.dataset.about !== icon) this.line.innerHTML = `${ICONS[icon]}<span></span>`;
    this.line.dataset.about = icon;
    const words = this.line.lastElementChild!;
    if (words.textContent !== text) words.textContent = text;
    if (stays !== undefined) this.lineTimer = window.setTimeout(() => this.tell(''), stays);
  }

  hush(): void {
    this.root.querySelector('.bark')?.remove();
  }

  /** What somebody says, in a balloon near their head. It is gone with the next tap. If it may be left out, it hides nobody. */
  bark(text: string, { head, feet, room, others, needed, stays = 2600 }: { head: { x: number; y: number }; feet: { x: number; y: number }; room: Box; others: readonly Seen[]; needed: boolean; stays?: number }): boolean {
    this.hush();
    const element = make('div', 'bark', this.root);
    element.textContent = text;
    // Two short lines leave a wide balloon half empty. It is measured before it begins to grow.
    element.style.animation = 'none';
    const lines = document.createRange();
    lines.selectNodeContents(element);
    element.style.width = `${Math.ceil(Math.max(...[...lines.getClientRects()].map(({ width }) => own(width)))) + 31}px`;
    element.style.animation = '';
    const { x, y, tail, lean, under, hides, far } = spot({ w: element.offsetWidth, h: element.offsetHeight }, head, feet, room, others);
    if (hides > 0.6 && !needed) {
      element.remove();
      return false;
    }
    element.classList.toggle('below', under);
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
    // The tail stays with whoever speaks, also at the edge of the screen.
    element.style.setProperty('--tail', `${Math.round(tail)}px`);
    // The farther away, the longer it is, up to a point.
    const long = Math.min(46, Math.round(far));
    element.style.setProperty('--far', `${long}px`);
    element.style.setProperty('--lean', `${Math.atan(lean / (12 + long)).toFixed(3)}rad`);
    const away = (): void => {
      element.remove();
      window.removeEventListener('pointerdown', away, true);
    };
    window.addEventListener('pointerdown', away, true);
    setTimeout(away, stays);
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

  /** Something to be proud of. It comes while nothing can be ordered, in the place of the orders, and goes by itself, or when it is called with nothing. */
  toast(feats: readonly FeatId[]): void {
    this.praise?.element.remove();
    this.praise = null;
    if (feats.length === 0) return;
    const element = make('div', 'toast', this.panel);
    element.setAttribute('role', 'status');
    // Of several there is room for the names. The rest is in the notebook.
    element.innerHTML = feats.map((id) => `<p>${ICONS.star}<b>${FEATS[id].name}</b>${feats.length > 1 ? '' : `<small>${FEATS[id].text}</small>`}</p>`).join('');
    this.praise = { element, since: performance.now() };
    setTimeout(() => element.remove(), TOAST);
  }

  /** For how many seconds it has been there. Nothing if there is none, or none any more. */
  get praised(): number | null {
    return this.praise?.element.isConnected ? (performance.now() - this.praise.since) / 1000 : null;
  }

  /** The part of the screen that the panels leave for the board. */
  free(w: number, h: number): Free {
    const top = this.top.getBoundingClientRect();
    const panel = this.panel.getBoundingClientRect();
    const [left, above, below] = [panel.left, panel.top, top.bottom].map(own) as [number, number, number];
    const beside = left > w * 0.4;
    this.low = beside && h <= LOW;
    // Beside the column there is nothing but the board, up to where the screen is round or has a hole.
    if (this.low) {
      const [notch, brow, sill] = (({ paddingLeft, paddingTop, paddingBottom }) => [paddingLeft, paddingTop, paddingBottom].map(parseFloat))(getComputedStyle(this.labels)) as [number, number, number];
      return { left: notch + 5, top: brow + 4, right: left - 3, bottom: h - sill - 5, low: true };
    }
    // As if the words took all the room they may ever take: then the board stays where it is, whatever is said.
    const more = Math.max(0, (parseFloat(getComputedStyle(this.hint).maxHeight) || 0) - this.hint.offsetHeight);
    // Hats and spines in the last row need some room.
    return { left: beside ? 8 : 4, top: below + (beside ? 24 : 12), right: beside ? left - 8 : w - 4, bottom: beside ? h - 8 : above - more - 8 };
  }

  dispose(): void {
    window.clearTimeout(this.lineTimer);
    this.wide.disconnect();
    this.root.remove();
  }
}
