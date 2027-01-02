import type { Stood } from '../stood';
import { atSea, buy, changeLine, chestsIn, crewChange, leadsTo, wanting, daresOf, giveBack, canSpend, hasDared, healthOf, isBegun, isCharted, isOffered, isOpen, lampBurns, maxHp, nextFor, nextMission, seaIsOut, treat, TREAT_COST, UPGRADES, type Campaign, type Difficulty, type Part, type Reward } from '../game/campaign';
import { ATTACKS, type AttackId } from '../game/attacks';
import type { Daily } from '../game/daily';
import { DARE_COUNT, DARES, sent, taskOf, type Dare } from '../game/dares';
import { CREW, CREW_KINDS, FOES, FOE_KINDS, type CrewKind, type FoeKind } from '../game/kinds';
import { ALL_MISSIONS, EBB_ASIDE, EBB_MISSIONS, MISSIONS, SIDE_MISSIONS, STORY, WAY_MISSIONS, missionById, type Feeling, type Line, type Mission } from '../game/missions';
import { NOTES } from '../game/notes';
import { thicker } from '../game/setup';
import { viewFor } from '../render/landmarks';
import { portrait, standing } from '../render/portraits';
import { drawn } from './drawn';
import type { Theme } from '../render/themes';
import type { Interrupted, Settings } from '../store';
import { film, frame, viewOf, type FilmId } from './film';
import { furnish, hasHome, THINGS, type Thing } from '../game/home';
import { thing } from './home';
import { attackIcon, ICONS } from './icons';
import { mark, signs, type MarkKind } from './marks';
import { sign } from './signs';
import { island } from './island';
import { meeting, meetingOf } from './meetings';
import { place, type Look, type Place } from './places';
import { recapOf } from '../game/recap';
import { passage } from './passage';
import { seabed } from './seabed';
import { Rhythm } from './rhythm';
import { html, safe, type Html } from '../core/html';
import { listed, LOCALE, many, OTHER, small, t, told } from '../core/lang';
import { isKnown, riddleBattle, riddleCrew, RIDDLES, type Riddle } from '../game/riddles';
import { GIFTS, type GiftId } from '../game/gifts';
import { FEAT_IDS, FEATS, shownFeats, type FeatId } from '../game/feats';
import { metRules } from '../game/met';
import { away, HELPS, helpsIn, type Help } from '../game/helps';
import { heard, listen, speakers, waiting, type Talk } from '../game/fireside';
import { byHand, canInstall } from '../install';
import { finer } from '../size';
import { GRIM } from '../game/battle';
import type { Battle } from '../game/state';
import type { Fate } from '../lessons';

/** What the page for moving the game needs. */
export interface Moving {
  /** The game of this device, or null when there is none yet. */
  code: string | null;
  /** A battle is under way, and goes along. */
  fighting?: boolean;
  copy: (code: string) => Promise<boolean>;
  /** What came of it. Nothing has changed unless it says `moved`. `partly`: this version does not know everything in it, and `anyway` takes the rest. */
  use: (text: string, anyway: boolean) => 'moved' | 'cut' | 'newer' | 'partly' | 'full';
}

const PLACES: Record<Theme, string> = { pier: t('The old pier'), town: t('The empty street'), garden: t("The keeper's garden"), works: t('The salt works'), pans: t('The raking floors'), chapel: t('The chapel yard'), mine: t('The lower gallery'), tower: t('The foot of the tower'), ebb: t('The sea bed'), rig: t('The iron deck'), stage: t('The landing stage'), deck: t('The deck of the Petrel'), lightship: t('The lightship') };
/** What salvage was paid for. */
const PARTS: Record<Part, string> = { mission: t('mission'), chests: t('chests'), stars: t('stars'), 'great creature': t('great creature'), Grim: t('Grim|paid'), dare: t('dare') };

/** Why a code was not used. In each case the game that was here still is. */
const REFUSED: Record<Exclude<ReturnType<Moving['use']>, 'moved'>, string> = {
  cut: t('This is not a whole code. It begins with SALT and is one long word.'),
  newer: t('This code is from a newer version of the game. Close the game here and open it again, then it is new too.'),
  partly: t('Not everything in this code is known here. Close the game and open it again to have the newest one, or tap once more to take over the rest.'),
  full: t('There is no room for it on this device. Nothing has changed.'),
};

/** Words in the middle of a sentence that are printed in bold. */
const BOLD = { b: html('<b>'), '/b': html('</b>') };
/** The signs on the board, as they are shown in "How to play". */
const said = (kind: MarkKind, text: string): Html => html(signs('said', mark(kind, text)));
const MARKS = { red: said('plan', '2'), spent: said('plan spent', '2'), white: said('threat', '−2'), fall: said('fall', ICONS.skull), heart: said('hp', '3'), green: said('own', ICONS.skull), half: said('dark', '½') };

interface Staged {
  /** The speaker stands on the right. */
  right: boolean;
  /** Who is listening on the other side, still looking the way they did when they last spoke. */
  other: { who: CrewKind; feeling: Feeling } | null;
}
/** Puts people on two sides, so that a talk goes to and fro. Somebody new takes the place of whoever has been silent longer. */
export const staged = (lines: readonly Line[]): Staged[] => {
  const sides: ({ who: CrewKind; feeling: Feeling } | null)[] = [null, null];
  let last = 1;
  return lines.map(([who, , feeling = 'calm']) => {
    if (!who) return { right: false, other: null };
    const known = sides.findIndex((one) => one?.who === who);
    const side = known >= 0 ? known : 1 - last;
    sides[side] = { who, feeling };
    last = side;
    return { right: side === 1, other: sides[1 - side] ?? null };
  });
};

/** Full-screen pages between battles. One is open at a time. */
/** The place of a conversation. */
export interface Where extends Look {
  theme: Place;
  /** Things went wrong there. */
  dark?: boolean;
  /** Only a part of the screen is left for it when the screen lies. */
  beside?: boolean;
}

/** Places that only their picture knows: on the board they are a view of the sea bed like others. */
const OWN: Partial<Record<string, Place>> = { wrecks: 'graveyard' };
/** The place of a mission. */
export const whereOf = ({ id, scene, theme, weather }: Mission): Where => ({ theme: scene ?? OWN[id] ?? theme, weather });

/** The views of the sea bed, as `landmarks.ts` counts them, and their pictures. */
const SEA_BED: readonly Place[] = ['ebb', 'rock', 'graveyard', 'channel', 'wreck'];
/** The place of a battle that belongs to no mission. Nobody waits on the rock for a riddle. */
export const pictured = (theme: Theme, battle: Battle): Where => (theme === 'ebb' ? { theme: SEA_BED[viewFor(theme, battle)]!, done: true } : { theme });

/** What waits in another mission from now on, and in which. What lies on no chart yet is not told. */
const meant = (campaign: Campaign, { name, to }: Help, bold = false): string => {
  const [thing, there] = [bold ? `<b>${small(name)}</b>` : small(name), missionById(to)!];
  return isCharted(campaign, there) ? t('{thing} for “{mission}”', { thing: html(thing), mission: there.name }) : bold ? `${thing} ${t('for later')}` : thing;
};

/** The last mission of a chapter. */
export const endsChapter = (mission: Mission): boolean => [MISSIONS, EBB_MISSIONS, WAY_MISSIONS].some((chapter) => chapter.at(-1) === mission);
/** Nights that are held until morning end with one, and so do all chapters. */
export const bringsDawn = (mission: Mission): boolean => mission.goal.kind === 'survive' || endsChapter(mission);

/** Those who go, with this dare or with none. */
const going = ({ crew }: Mission, dare?: Dare): CrewKind[] => sent(crew.map((kind) => ({ kind })), dare).map(({ kind }) => kind);

/** What a lost battle can go back to. */
export interface Chance {
  turns: readonly number[];
  /** The one to begin with. */
  best: number;
  /** How often this can still be done. */
  left: number;
  to: (turn: number) => void;
}

/** For so many milliseconds a page that comes up at the end of a battle does not answer. */
const LONG = 700;

const wayBack = (chance: Chance | 'spent' | undefined): string =>
  chance === 'spent' ? `<p class="spent">${t('No turn is left to take back.')}</p>`
  : chance ? `<div class="turns${chance.turns.length > 3 ? ' many' : ''}" role="group" aria-label="${t('Take back')}"><span>${t('Take back to turn')}<small>${many(chance.left, 'This can be done once', '{n} times left')}</small></span>${chance.turns.map((turn) => `<button type="button" data-go="rewind" data-value="${safe(turn)}" aria-label="${t('Back to the start of turn {turn}', { turn })}" ${turn === chance.best ? 'class="big" data-first' : ''}>${safe(turn)}</button>`).join('')}</div>` : '';

const goBack = (chance: Chance | 'spent' | undefined) => (turn: string): void => {
  if (typeof chance === 'object') chance.to(Number(turn));
};

export interface Folk {
  /** Skills that run out, and how often each can still be used. */
  uses?: readonly { attack: AttackId; left: number; most: number }[];
  kind: CrewKind;
  hp: number;
  most: number;
}

/** Faces with their health under them. */
const folk = (crew: readonly Folk[]): string =>
  `<div class="folk">${crew.map(({ kind, hp, most, uses = [] }) => `<span role="img" aria-label="${[t('{name}: {hp} of {most} health', { name: CREW[kind].name, hp, most }), ...uses.map(({ attack, left, most: all }) => t('{name} {left} of {all}', { name: ATTACKS[attack].name, left, all }))].join(', ')}"><img src="${portrait(kind)}" alt=""><i class="${hp * 2 <= most ? 'low' : ''}"><b style="width:${Math.round((hp / most) * 100)}%"></b></i><em>${safe(hp)}</em>${uses.length > 0 ? `<small>${uses.map(({ attack, left, most: all }) => `<u class="${left === 0 ? 'out' : ''}">${attackIcon(attack)}${safe(left)}/${all}</u>`).join('')}</small>` : ''}</span>`).join('')}</div>`;

/**
 * After a side mission the chart stays where one was: another side mission next to it, if one is open. Otherwise the story decides.
 * A mission that is won once more opens nothing, so the chart is there again as it was left.
 */
export const beside = (campaign: Campaign, mission: Mission, replay = false): string | null => {
  if (replay) return mission.id;
  const sheet = [EBB_ASIDE, SIDE_MISSIONS].find((all) => all.includes(mission));
  if (!sheet) return null;
  const next = nextMission(campaign);
  if (next && (sheet === EBB_ASIDE ? EBB_MISSIONS : MISSIONS).includes(next)) return null;
  const far = ({ spot }: Mission): number => Math.hypot(spot[0] - mission.spot[0], spot[1] - mission.spot[1]);
  const left = sheet.filter((one) => one !== mission && campaign.stars[one.id] === undefined && isOpen(campaign, one)).sort((one, two) => far(one) - far(two));
  return (left[0] ?? mission).id;
};

/** Who fell when, and to what. It is what one can learn from a defeat. */
const fellTo = (fates: readonly Fate[]): string =>
  fates.length > 0 ? `<h3 class="who-fell">${t('Who fell, and to what')}</h3><ul class="fell">${fates.map(({ kind, turn, how }) => `<li><b>${CREW[kind].name}</b>${turn === undefined ? '' : `, ${t('turn {turn}', { turn })}`}${how ? `: ${safe(how)}` : ''}</li>`).join('')}</ul>` : '';

export const LEVELS: Record<Difficulty, { name: string; text: string }> = {
  calm: { name: t('Calm'), text: t('More health, for what you guard too. Everyone rests between missions, three turns can be taken back.') },
  steady: { name: t('Steady'), text: t('The way the game was made. One turn can be taken back.') },
  grim: { name: t('Grim'), text: t('Tougher creatures, and more of them. Whoever has acted can only walk 1 more cell. No turn can be taken back.') },
};

/** The row that leads to the level, where it can be chosen. */
interface LevelRow {
  now: Difficulty;
  open: () => void;
}
const levelRow = (row?: LevelRow): string => (row ? `<button type="button" data-go="level">${t('How dark is the night?')}<small>${t('Difficulty: {name}', { name: LEVELS[row.now].name })}</small></button>` : '');

const faces = (talk: Talk): string => speakers(talk).map((kind) => `<img src="${portrait(kind)}" alt="">`).join('');
const chatting = (talk: Talk): string => t('{names} are talking', { names: listed(speakers(talk).map((kind) => CREW[kind].name)) });
/** The boat house, where the crew lives. */
const inside = (campaign: Campaign, talk?: Talk): Where => ({ theme: 'camp', things: campaign.home, dry: seaIsOut(campaign), sea: atSea(campaign), ...(talk ? { talking: speakers(talk) } : {}) });

/** Is the lying picture of a place the right one? Beside the shelf of the boat house a larger screen leaves a part that is about square, and the other one shows more of the room there. */
const lies = ({ beside }: Where, w: number, h: number): boolean => w > h && !(beside && finer() > 1);

/** What has to be known until somebody leaves the camp. */
interface Visit {
  /** Got during this visit: it can still be given back. */
  got: readonly string[];
  /** All upgrades in the order they had when the page was opened. A list that jumps after a tap makes the next tap buy something else. */
  order: readonly string[];
  /** Somebody who comes along in the next mission for the first time, and was asked after on the chart. */
  guest?: CrewKind;
  /** Who has been listened to by the fire. Their place on the page stays theirs, for the same reason. */
  heard?: Talk;
  /** How far down the page was when they began. */
  far?: number;
}
/** What could be had when somebody came in stands first. */
const arrive = (campaign: Campaign): Visit => {
  const [now, later] = [true, false].map((offered) => UPGRADES.filter((upgrade) => isOffered(campaign, upgrade) === offered).map(({ id }) => id));
  return { got: [], order: [...now!, ...later!] };
};

/** Another level, offered where it is clear that this one does not fit. */
interface Offer {
  to: Difficulty | null;
  pick: (level: Difficulty) => void;
}
/** A button says what it does, so that nobody takes an offer for news. */
const SWITCH: Record<Difficulty, string> = { calm: t('Switch to Calm'), steady: t('Switch to Steady'), grim: t('Switch to Grim') };
const EASIER: Partial<Record<Difficulty, string>> = {
  calm: t('Too hard? More health, for what you guard too, and three turns to take back.'),
  steady: t('Too hard? Fewer creatures, and one turn to take back.'),
};
const HARDER: Partial<Record<Difficulty, string>> = {
  steady: t('Three clean wins in a row. Do you want tougher creatures?'),
  grim: t('Three clean wins in a row. Do you want tougher creatures?'),
};
const offer = (to: Difficulty | null | undefined, names: typeof EASIER): string => {
  const why = to && names[to];
  return why ? `<button type="button" class="offer" data-go="level">${SWITCH[to]}<small>${why}</small></button>` : '';
};

/** How far a film or a talk has got, so that whoever is in a hurry sees that it ends soon: a dot for every step, or two numbers where the dots would be too many to take in. */
const dots = (at: number, all: number): string => (all < 2 ? '' : `<span class="steps">${all > 8 ? `${at + 1}/${all}` : Array.from({ length: all }, (_, i) => (i <= at ? '<b class="gone"></b>' : '<b></b>')).join('')}</span>`);
/** The same for whoever listens. */
const counted = (at: number, all: number): string => (all < 2 ? '' : `<span class="heard">, ${t('{n} of {all}', { n: at + 1, all })}</span>`);

export class Screens {
  private readonly root: HTMLElement;
  /** Moves the face of whoever is talking. */
  private chatter = 0;
  /** Where "back" leads from the open page. */
  private retreat: (() => void) | null = null;
  /** The place behind the page, and the way the phone was held when it was drawn. */
  private where: Where | undefined;
  private wide = false;
  /** Draws the picture of a meeting again when the phone is turned. */
  private redraw: ((wide: boolean) => string) | null = null;
  /** The mission that was chosen on the chart, until something is won. */
  private picked: string | null = null;
  /** The dare that was taken there, for as long as that mission is on the card. */
  private dared: string | null = null;
  /** A line on the chart has led from one mission to another: the card there says so. */
  private came: { from: string; to: string; dare: string | null } | null = null;
  /** A tap is being answered right now. */
  private tapped = false;

  private readonly rhythm = new Rhythm();

  constructor(parent: HTMLElement, private readonly sound: (name: string) => void) {
    this.root = document.createElement('div');
    this.root.className = 'screens';
    parent.append(this.root);
    this.root.addEventListener('click', () => (this.tapped = true), true);
    // Also what goes to the board, while no page is there.
    window.addEventListener('pointerdown', (event) => this.rhythm.beat(event.timeStamp, { x: event.clientX, y: event.clientY }), true);
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') this.rhythm.beat(event.timeStamp, null);
      else if (event.key === 'Tab' || event.key.startsWith('Arrow')) this.rhythm.rest();
    }, true);
    this.root.addEventListener('click', (event) => {
      this.tapped = false;
      if ((event.target as HTMLElement).closest('button:not(:disabled)')) this.sound('tap');
    });
  }

  /**
   * A talk or a film that was tapped through ends under a finger that may go on. What is under it then, a page or the board, hears nothing
   * until the tapping has paused, or for a second and a half at most. The next page waits `first` for that, the board longer: a tap there
   * moves somebody. Keys are not held up.
   */
  private hush(first = 350): void {
    const shield = document.createElement('div');
    shield.className = 'hush';
    shield.setAttribute('aria-hidden', 'true');
    let timer = 0;
    let until = 0;
    const wait = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => shield.remove(), Math.max(350, until - performance.now()));
    };
    shield.addEventListener('pointerdown', wait);
    this.root.parentElement!.append(shield);
    // Whoever never stops tapping is heard after a moment all the same.
    window.setTimeout(() => shield.remove(), 1500);
    // Counted from the moment when what is under it can be seen.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      until = performance.now() + first;
      wait();
    }));
  }

  close(): void {
    if (/talk|film/.test(this.root.className)) this.hush(700);
    this.root.replaceChildren();
    window.clearInterval(this.chatter);
    this.root.className = 'screens';
    this.retreat = null;
  }

  /** The back button of the phone. Pages without a way back stay as they are, only the title says no. */
  back(): boolean {
    if (this.root.classList.contains('title')) return false;
    this.retreat?.();
    return true;
  }

  /** A film or a drawn place lies over the whole board. */
  get covers(): boolean {
    return this.root.classList.contains('film') || this.root.querySelector('.scene') !== null;
  }

  get open(): boolean {
    return this.root.childElementCount > 0;
  }

  /** The cover lies behind all the pages before a game. */
  private cover(campaign: Campaign | null): void {
    const dawn = lampBurns(campaign);
    const order: CrewKind[] = ['rook', 'mara', 'edda', 'juno', 'hessel'];
    this.set({ theme: 'cover', dawn, dry: campaign !== null && seaIsOut(campaign), crew: order.filter((kind) => (campaign ? campaign.crew[kind] : kind === 'mara' || kind === 'rook')) });
  }

  /** Puts a drawn place behind the pages that follow. */
  private set(where?: Where): void {
    const before = this.root.querySelector<HTMLElement>('.scene');
    const key = where ? [where.theme, where.dawn ? 'dawn' : where.weather ?? 'calm', where.dark ? 'dark' : '', where.dry ? 'dry' : '', where.sea ? 'sea' : '', where.done ? 'done' : '', ...(where.crew ?? []), ...(where.things ?? []), ...(where.talking ? ['talking', ...where.talking] : []), ...(where.beside && finer() > 1 ? ['beside'] : [])].join(' ') : '';
    this.where = where;
    if (before?.dataset.place === key) return;
    // The same room with one more thing in it does not open anew.
    const same = where !== undefined && before?.dataset.place?.split(' ')[0] === where.theme && where.theme === 'camp';
    before?.remove();
    if (!where) return;
    const scene = document.createElement('div');
    scene.className = `scene${where.dawn ? ' dawn' : ''}${where.dark ? ' dark' : ''}${same ? ' same' : ''}`;
    scene.dataset.place = key;
    this.wide = lies(where, window.innerWidth, window.innerHeight);
    scene.innerHTML = place(where.theme, this.wide, where);
    this.root.prepend(scene);
  }

  private show(name: string, html: string, actions: Record<string, unknown>, retreat = actions.back): HTMLElement {
    window.clearInterval(this.chatter);
    this.retreat = typeof retreat === 'function' ? () => void retreat() : null;
    // Some pages come up under a finger that is still tapping, on the board or at the end of a talk. A tap that was not meant for them does nothing.
    const wait = /^result|gifts/.test(name) ? LONG : this.tapped && /talk|film/.test(this.root.className) && !/^(talk|film)/.test(name) ? 350 : 0;
    if (wait === 350) this.hush();
    this.root.className = `screens open ${name}`;
    // The place behind a page stays from one page to the next, for as long as people are there.
    if (name.startsWith('film')) this.root.querySelector('.scene')?.remove();
    this.root.querySelector('.page')?.remove();
    const page = document.createElement('section');
    page.className = 'page';
    page.classList.toggle('deaf', wait > 0);
    // Counted from the moment when it can be seen: the first frame only draws it, and on a slow phone it can take a second until it is on the screen and the next one begins.
    if (wait > 0) requestAnimationFrame(() => requestAnimationFrame(() => {
      seen = performance.now();
      setTimeout(() => page.classList.remove('deaf'), wait);
    }));
    page.innerHTML = html;
    this.root.append(page);
    const came = performance.now();
    let seen = came;
    page.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-go]');
      const action = button && !button.disabled ? actions[button.dataset.go!] : undefined;
      if (typeof action !== 'function' || page.classList.contains('deaf')) return;
      // At the end of a battle a finger may still be busy with "End turn", and here something else lies in that place.
      if (wait === LONG && this.rhythm.drums(event.timeStamp, came, seen)) return;
      action(button!.dataset.value ?? '');
    });
    (page.querySelector<HTMLElement>('[data-first]') ?? page.querySelector('button'))?.focus({ preventScroll: true });
    return page;
  }

  title(campaign: Campaign | null, kept: { mission: Interrupted | null; watch: Interrupted | null; today: number | null; riddles: number; waits: boolean }, actions: { riddles: () => void; go: () => void; fresh: () => void; settings: () => void; watch: () => void; language: () => void; install: () => void }, came?: string): void {
    const next = campaign ? nextMission(campaign) : undefined;
    const where = kept.mission ? `${missionById(kept.mission.mission ?? '')?.name ?? ''}, ${t('turn {turn}', { turn: kept.mission.battle.turn })}` : next ? next.name : t('{some} of {all} stars', { some: Object.values(campaign?.stars ?? {}).reduce((sum, stars) => sum + stars, 0), all: ALL_MISSIONS.length * 3 });
    const lit = lampBurns(campaign);
    const lead = !lit ? t('The light on Varn Skerry has gone out.') : next && WAY_MISSIONS.includes(next) ? t('The light is burning. The Petrel is on her way home.') : next ? seaIsOut(campaign!) ? t('The light is burning. The sea has gone out.') : t('The light is burning. The sea is back.') : t('The light on Varn Skerry is burning.');
    this.cover(campaign);
    this.show(lit ? 'title dawn' : 'title', `
      <h1>Saltlight</h1>
      ${came ? `<p class="lead came" role="status">${came}</p>` : `<p class="lead">${lead}</p>`}
      ${campaign && byHand() ? `<p class="warn">${t('Put the game on the home screen, or Safari may forget it.')}</p>` : ''}
      <div class="stack">
        ${campaign ? `<button type="button" class="big" data-go="go" data-first>${t('Continue')}<small>${where}</small></button>` : ''}
        <button type="button" class="${campaign ? '' : 'big'}" data-go="fresh">${t('New game')}</button>
        ${campaign?.stars.toll !== undefined ? `<button type="button" data-go="watch">${t('Night watch')}<small>${kept.watch ? t('Go on, turn {turn}', { turn: kept.watch.battle.turn }) : kept.today !== null ? many(kept.today, 'Tonight: {n} turn', 'Tonight: {n} turns') : t('A new place every night')}</small></button>` : ''}
        ${campaign && (kept.waits || kept.riddles > 0 || isKnown(campaign, RIDDLES[0]!)) ? `<button type="button" data-go="riddles">${t('Riddles')}<small>${kept.waits ? t('One for today') : kept.riddles > 0 ? t('{some} of {all} solved', { some: kept.riddles, all: RIDDLES.length }) : t('One turn each')}</small></button>` : ''}
        <button type="button" data-go="settings">${t('Settings')}</button>
      </div>
      <div class="corner"><button type="button" data-go="install" ${canInstall() ? '' : 'hidden'}>${t('Install')}</button><button type="button" data-go="language" lang="${OTHER.id}">${OTHER.name}</button></div>`, actions);
  }

  /** Small boards to be solved in one turn. They open as the story goes on. */
  riddles(campaign: Campaign, solved: readonly string[], today: { day: string; crew: readonly CrewKind[]; solved: boolean; streak: number } | null, actions: { play: (riddle: Riddle) => void; today: () => void; back: () => void }): void {
    this.cover(campaign);
    const next = RIDDLES.find((one) => !solved.includes(one.id) && isKnown(campaign, one));
    this.show('riddles', `
      <header><button type="button" class="round" data-go="back" aria-label="${t('Back')}">${ICONS.undo}</button><h2>${t('Riddles')}</h2><span class="purse">${ICONS.star}${solved.length}/${RIDDLES.length}</span></header>
      <p class="lead">${t('Nothing may be left standing when the turn is over, and nobody may fall. Try as often as you like.')}</p>
      ${today ? `<button type="button" class="card today" data-go="today" ${today.solved ? '' : 'data-first'}><span class="faces">${today.crew.map((kind) => `<img src="${portrait(kind)}" alt="${CREW[kind].name}">`).join(' ')}</span><span><b>${t('The riddle of the day')}</b><small>${new Date(`${today.day}T12:00:00`).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })}${today.streak > 1 ? ` · ${many(today.streak, '{n} day in a row', '{n} days in a row')}` : ''}</small></span>${!today.solved ? '' : `<em aria-label="${t('solved')}">${ICONS.star}</em>`}</button>` : ''}
      <ol>${RIDDLES.map((one, i) => {
        const done = solved.includes(one.id);
        const known = done || isKnown(campaign, one);
        return `<li><button type="button" class="card ${done ? 'has' : ''}" data-go="play" data-value="${one.id}" ${known ? '' : 'disabled'} ${one === next && (today === null || today.solved) ? 'data-first' : ''}><i>${known ? i + 1 : ICONS.lock}</i><span><b>${known ? one.name : t('Later')}</b><small>${known ? riddleCrew(one).map((kind) => CREW[kind].name).join(', ') : t('After “{name}”', { name: missionById(one.after)!.name })}</small></span>${done ? `<em aria-label="${t('solved')}">${ICONS.star}</em>` : ''}</button></li>`;
      }).join('')}</ol>`, { back: actions.back, today: actions.today, play: (id: string) => actions.play(RIDDLES.find((one) => one.id === id)!) });
  }

  solvedToday(riddle: Pick<Riddle, 'map' | 'theme' | 'extra' | 'heel'>, tries: number, streak: number, actions: { share: () => Promise<string>; back: () => void }): void {
    this.set(pictured(riddle.theme, riddleBattle(riddle)));
    const page = this.show('result won', `
      ${this.cast(riddleCrew(riddle), () => 'glad')}<div class="slip">
      <h2>${t('The riddle of the day')}</h2><p class="lead">${many(tries, 'Solved at the first try.', 'Solved after {n} tries.')}${streak > 1 ? ` ${many(streak, '{n} day in a row', '{n} days in a row')}.` : ''}</p><p class="rest">${t('There is a new one tomorrow. Mondays are easy, Sundays are not.')}</p>
      <div class="stack"><button type="button" class="big" data-go="back" data-first>${t('All riddles')}</button><button type="button" data-go="share">${t('Tell somebody')}</button></div></div>`, { back: actions.back, share: () => this.tell(page, actions.share) });
  }

  /** Where there is nothing to share with, the text is copied, and the button says so. */
  private tell(page: HTMLElement, share: () => Promise<string>): void {
    void share().then((how) => {
      if (how === 'copied') page.querySelector('[data-go=share]')!.innerHTML = `${t('Tell somebody')}<small role="status">${t('Copied')}</small>`;
    });
  }

  solved(riddle: Riddle, count: number, actions: { next?: () => void; back: () => void }): void {
    this.set(pictured(riddle.theme, riddleBattle(riddle)));
    this.show('result won', `
      ${this.cast(riddleCrew(riddle), () => 'glad')}<div class="slip">
      <h2>${riddle.name}</h2><p class="lead">${count === RIDDLES.length ? t('Solved, and that was the last one.') : t('Solved. {some} of {all}.', { some: count, all: RIDDLES.length })}</p>
      <div class="stack">${actions.next ? `<button type="button" class="big" data-go="next" data-first>${t('Next riddle')}</button>` : ''}<button type="button" data-go="back" ${actions.next ? '' : 'class="big" data-first'}>${t('All riddles')}</button></div></div>`, { next: () => actions.next?.(), back: actions.back });
  }

  /** The watch of the day, and the one with a random place. */
  watches(state: { tonight: Daily; kept: Interrupted | null; today: number | null; streak: number; record: number; other: Interrupted | null; best: number; /** How long the watch of an earlier day was held, which is over now. */ over: number; sea: { kept: Interrupted | null; best: number } | null }, actions: { tonight: () => void; other: () => void; sea: () => void; back: () => void }): void {
    const { tonight, kept, today, streak, record, other, best, over, sea } = state;
    const place = (go: string, name: string, was: Interrupted | null, most: number, fresh: string): string => `<button type="button" data-go="${go}">${name}<small>${[was ? t('Go on, turn {turn}', { turn: was.battle.turn }) : '', most > 0 ? many(most, 'Best: {n} turn', 'Best: {n} turns') : was ? '' : fresh].filter(Boolean).join(' · ')}</small></button>`;
    const date = new Date(`${tonight.day}T12:00:00`).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
    const marks = [today !== null ? many(today, 'Tonight: {n} turn', 'Tonight: {n} turns') : '', record > 0 ? many(record, 'Longest: {n} turn', 'Longest: {n} turns') : '', streak > 1 ? many(streak, '{n} night in a row', '{n} nights in a row') : ''].filter(Boolean);
    // Whoever has never held one is told what it is about.
    const known = record > 0 || best > 0 || today !== null;
    // Tonight's place, as it will be there.
    this.set({ theme: tonight.place.theme });
    this.show('choice watches', `
      <div class="intro"><h2>${t('Night watch')}</h2>${known ? '' : `<p class="lead">${t('Creatures keep coming, all night. How many turns can you hold?')}</p>`}${over > 0 ? `<p class="lead">${many(over, 'The last watch of the day is over: {n} turn held.', 'The last watch of the day is over: {n} turns held.')}</p>` : ''}</div>
      <section class="card tonight"><b>${PLACES[tonight.place.theme]}</b><small>${date[0]!.toUpperCase()}${date.slice(1)}. ${t('Every player has the same place and the same tools tonight.')}</small>
        <ul>${tonight.gifts.map(({ who, name, text }) => `<li><img src="${portrait(who)}" alt=""><span><b>${CREW[who].name}</b> ${name}<small>${text}</small></span></li>`).join('')}</ul>
        ${marks.length > 0 ? `<p class="marks">${marks.join(' · ')}</p>` : ''}
        <button type="button" class="yes" data-go="tonight" data-first>${kept ? t('Go on, turn {turn}', { turn: kept.battle.turn }) : today !== null ? t('Again') : t('Take the watch')}</button></section>
      <div class="stack">${place('other', t('Another place'), other, best, t('With your own crew'))}
      ${sea ? place('sea', t('On the Petrel'), sea.kept, sea.best, t('The deck tilts')) : ''}
      <button type="button" data-go="back">${t('Back')}</button></div>`, actions);
  }

  /** Before a night watch is left: it waits, or it is over and says what it came to. */
  leaveWatch(turns: number, how: 'waits' | 'tonight' | 'over', actions: { wait: () => void; end: () => void; back: () => void }): void {
    const over = how === 'over';
    this.show('choice menu', `
      <h2>${over ? t('The watch is over') : t('Leave the watch?')}</h2>
      <p class="lead">${over ? t('Turns held: {b}{n}{/b}.', { ...BOLD, n: turns }) : turns === 0 ? t('The watch has only just begun.') : many(turns, 'So far: {n} turn held.', 'So far: {n} turns held.')} ${over ? t('Midnight has passed, so this watch is over.') : how === 'tonight' ? t('The watch waits for you until midnight.') : t('The watch waits for you. Go on whenever you like.')}</p>
      <div class="stack">${over ? '' : `<button type="button" class="big" data-go="wait" data-first>${t('Leave, it can wait')}</button>`}<button type="button" ${over ? 'class="big" data-first ' : ''}data-go="end">${t('End the watch')}<small>${t('And see the result')}</small></button><button type="button" data-go="back">${t('Back')}</button></div>`, actions);
  }

  /** Before a mission is left in the middle: it can wait, or be given up. */
  leaveBattle(turn: number, actions: { wait: () => void; end: () => void; back: () => void }): void {
    this.show('choice menu', `
      <h2>${t('Leave the battle?')}</h2>
      <p class="lead">${t('It can wait for you in turn {turn}. “Continue” on the title page leads back to it.', { turn })}</p>
      <div class="stack"><button type="button" class="big" data-go="wait" data-first>${t('Leave, the battle waits')}</button><button type="button" data-go="end">${t('Give the battle up')}<small>${t('And on to the chart')}</small></button><button type="button" data-go="back">${t('Back')}</button></div>`, actions);
  }

  difficulty(old: Campaign | null, actions: { pick: (difficulty: Difficulty) => void; back: () => void }): void {
    this.show('choice levels', `
      <h2>${t('How dark is the night?')} <small>${t('Difficulty')}</small></h2>
      ${old ? `<p class="warn">${t('A new game replaces the one you have.')}</p>` : ''}
      <div class="stack">${Object.entries(LEVELS).map(([id, { name, text }]) => `<button type="button" class="card" data-go="pick" data-value="${id}" ${id === 'steady' ? 'data-first' : ''}><b>${name}</b><small>${text}</small></button>`).join('')}
      <button type="button" data-go="back">${t('Back')}</button></div>`, {
      // Hours of play are not lost to one tap.
      pick: (value: string) => (old && Object.keys(old.stars).length > 0 ? this.replace(old, () => actions.pick(value as Difficulty), actions.back) : actions.pick(value as Difficulty)),
      back: actions.back,
    });
  }

  private replace(old: Campaign, go: () => void, back: () => void): void {
    const stars = Object.values(old.stars).reduce((sum, one) => sum + one, 0);
    const done = STORY.filter(({ id }) => old.stars[id] !== undefined).length;
    this.show('choice', `
      <h2>${t('Start again?')}</h2>
      <p class="lead">${t('The game you have will be gone: {story}, {stars} and everything from the camp.', { story: done === STORY.length ? t('the whole story') : many(done, 'one mission', '{n} missions'), stars: many(stars, '{n} star', '{n} stars') })}</p>
      <div class="stack"><button type="button" class="big" data-go="back" data-first>${t('Keep my game')}</button><button type="button" data-go="go">${t('Start again')}</button></div>`, { go, back });
  }

  /** The same choice in the middle of a game. */
  level(campaign: Campaign, actions: { pick: (difficulty: Difficulty) => void; back: () => void }, inBattle = false): void {
    this.show('choice levels', `
      <h2>${t('How dark is the night?')} <small>${t('Difficulty')}</small></h2>
      ${inBattle ? `<p class="warn">${t('This battle goes on as it is. Start the mission again, and the new night is there at once.')}</p>` : ''}
      <p>${inBattle ? '' : `${t('From the next mission on.')} `}${t('Everything you have won and bought stays. Stars won on Grim shine cold, and the first win there brings 2 salvage, also in a mission you have won before.')}</p>
      <div class="stack">${Object.entries(LEVELS).map(([id, { name, text }]) => `<button type="button" class="card" data-go="pick" data-value="${id}" aria-pressed="${id === campaign.difficulty}" ${id === campaign.difficulty ? 'data-first' : ''}><b>${name}</b><small>${text}</small></button>`).join('')}
      <button type="button" data-go="back">${t('Back')}</button></div>`, { pick: (value: string) => actions.pick(value as Difficulty), back: actions.back });
  }

  /** After the last film: what is still there to do. */
  left(campaign: Campaign, tricks: number, actions: { chart: () => void; side: () => void; notes: () => void; grim: () => void; watch: () => void; back: () => void }): void {
    const total = Object.values(campaign.stars).reduce((sum, stars) => sum + stars, 0);
    const unseen = ALL_MISSIONS.filter(({ id }) => campaign.stars[id] === undefined).length;
    const cold = campaign.grim.length;
    // Some that were won do not exist any more.
    const dared = Object.values(DARES).flat().filter((dare) => hasDared(campaign, dare)).length;
    const line = (go: string, text: string, more: string): string => `<button type="button" data-go="${go}">${text}<small>${more}</small></button>`;
    const been = ALL_MISSIONS.length - unseen;
    // All of them stand on the page: behind it the list would hide them.
    this.set({ theme: 'cover', dawn: true, dry: false, crew: [] });
    this.show('choice menu left', `
      ${this.cast(CREW_KINDS.filter((kind) => campaign.crew[kind]), () => 'glad')}
      <h2>${t('The light is burning')}</h2>
      <p>${t('The story is over. The Petrel is home, and the island is still there.')} ${many(been, 'You have been to {n} place, and everybody came home.', 'You have been to {n} places, and everybody came home.')}</p>
      <div class="stack"><button type="button" class="big" data-go="back" data-first>${t('Good night')}</button>
      ${unseen > 0 ? line('side', many(unseen, '{n} place nobody has been to', '{n} places nobody has been to'), t('Show me')) : ''}
      ${total < ALL_MISSIONS.length * 3 ? line('chart', t('{some} of {all} stars', { some: total, all: ALL_MISSIONS.length * 3 }), t('Chart')) : ''}
      ${dared < DARE_COUNT ? line('chart', dared === 0 ? many(DARE_COUNT, '', '{n} dares nobody has taken') : t('{some} of {all} dares', { some: dared, all: DARE_COUNT }), t('Chart')) : ''}
      ${tricks < FEAT_IDS.length ? line('notes', t('{some} of {all} tricks', { some: tricks, all: FEAT_IDS.length }), t('Notes')) : ''}
      ${cold < ALL_MISSIONS.length ? line('grim', cold === 0 ? t('All of it once more, on Grim') : t('Won on Grim: {some} of {all}', { some: cold, all: ALL_MISSIONS.length }), t('Begin')) : ''}
      ${line('watch', t('Night watch'), t('A new place every night'))}</div>`, actions);
  }

  chart(campaign: Campaign, actions: { play: (mission: Mission, dare?: string) => void; camp: (who?: CrewKind) => void; notes: () => void; back: () => void; /** What there is on the title page since a moment ago. */ opened?: string; /** Only while a night watch waits. */ watch?: { turn: number; go: () => void } }, turned?: number): void {
    this.cover(campaign);
    const { watch } = actions;
    // Only for this drawing of the chart: whoever leaves it and comes back reads the usual line.
    let came = this.came;
    this.came = null;
    /** The card that is shown. */
    let shown: string | undefined;
    const talk = waiting(campaign);
    const next = nextMission(campaign);
    const picked = this.picked === null ? undefined : missionById(this.picked);
    // When the story is over: a place nobody has been to, if there is one.
    const start = picked && isOpen(campaign, picked) ? picked : next ?? ALL_MISSIONS.find(({ id }) => campaign.stars[id] === undefined) ?? STORY.at(-1)!;
    const cold = (id: string): string => (campaign.grim.includes(id) ? `, ${t('won on Grim')}` : '');
    const shine = (id: string): string => (cold(id) ? ' class="cold"' : '');
    // A flag for every dare that has been won there.
    const won = (id: string): number => (DARES[id] ?? []).filter((dare) => hasDared(campaign, dare)).length;
    // And when the story is over a pale one for every dare that is still to be had where the crew has won. Before that the way leads on.
    const left = (id: string): number => (next || campaign.stars[id] === undefined ? 0 : daresOf(campaign, { id }).length - won(id));
    const flags = (id: string): string => (won(id) + left(id) > 0 ? `<em>${ICONS.flag.repeat(won(id))}${left(id) > 0 ? `<b>${ICONS.flag.repeat(left(id))}</b>` : ''}</em>` : '');
    /** Something waits there that has not been used yet. */
    const waits = (mission: Mission): boolean => campaign.stars[mission.id] === undefined && helpsIn(campaign, mission).length > 0;
    /** Something can be won there that would have helped after a defeat. It shines until it has been won. */
    const wanted = (id: string): boolean => campaign.stars[id] === undefined && HELPS.some((one) => one.from === id && campaign.ways?.includes(one.id));
    const waving = (id: string): string => `${won(id) > 0 ? `, ${t('dares won: {n}', { n: won(id) })}` : ''}${left(id) > 0 ? `, ${t('dares still open: {n}', { n: left(id) })}` : ''}`;
    // Three charts: the island, what the sea left behind, and the way home.
    const sheets = [
      { name: 'Varn Skerry', leaf: t('Island'), draw: island, missions: MISSIONS, aside: SIDE_MISSIONS },
      { name: t('Sea bed'), leaf: t('Sea bed'), draw: seabed, missions: EBB_MISSIONS, aside: EBB_ASIDE },
      { name: t('Homeward'), leaf: t('Homeward'), draw: passage, missions: WAY_MISSIONS, aside: [] },
    ].slice(0, campaign.stars.nine !== undefined ? 3 : lampBurns(campaign) ? 2 : 1);
    const home = Math.max(0, sheets.findIndex(({ missions, aside }) => [...missions, ...aside].includes(start)));
    const here = turned ?? home;
    const { name: title, draw, missions, aside: extras } = sheets[here]!;
    const after = (here + 1) % sheets.length;
    const total = Object.values(campaign.stars).reduce((sum, stars) => sum + stars, 0);
    const page = this.show('chart', `
      <header><button type="button" class="round" data-go="back" aria-label="${t('Title')}">${ICONS.undo}</button><h2>${title}${campaign.difficulty === 'steady' ? '' : `<small class="${campaign.difficulty}">${LEVELS[campaign.difficulty].name}</small>`}</h2>
      <span class="purse">${ICONS.star}${safe(total)}<span class="gap"></span>${ICONS.salvage}${safe(campaign.salvage)}</span></header>
      <div class="sheet"><div class="isle">
        ${draw(campaign)}
        ${missions.map((mission) => {
          const stars = campaign.stars[mission.id];
          const open = isOpen(campaign, mission);
          const number = STORY.indexOf(mission) + 1;
          return `<button type="button" class="spot ${stars !== undefined ? 'done' : ''} ${mission === next ? 'next' : ''}" style="left:${mission.spot[0]}%;top:${mission.spot[1]}%" data-go="${open ? 'pick' : 'shut'}" data-value="${mission.id}" ${open ? '' : 'aria-disabled="true"'} aria-label="${number}. ${mission.name}${stars !== undefined ? `, ${t('{stars} of 3 stars', { stars })}${cold(mission.id)}${waving(mission.id)}` : open ? '' : `, ${t('closed')}`}"><span>${number}</span>${waits(mission) ? `<u>${ICONS.parcel}</u>` : ''}${flags(mission.id)}${stars === undefined ? '' : `<i${shine(mission.id)}>${'★'.repeat(stars)}</i>`}</button>`;
        }).join('')}
        ${extras.filter((mission) => isOpen(campaign, mission)).map((mission) => {
          const stars = campaign.stars[mission.id];
          return `<button type="button" class="spot aside ${stars !== undefined ? 'done' : ''}" style="left:${mission.spot[0]}%;top:${mission.spot[1]}%" data-go="pick" data-value="${mission.id}" aria-label="${t('On the way: {name}', { name: mission.name })}${wanted(mission.id) ? `, ${t('something useful waits there')}` : ''}${stars !== undefined ? `, ${t('{stars} of 3 stars', { stars })}${cold(mission.id)}${waving(mission.id)}` : ''}"><span></span>${wanted(mission.id) ? `<u class="lit">${ICONS.parcel}</u>` : ''}${flags(mission.id)}${stars === undefined ? '' : `<i${shine(mission.id)}>${'★'.repeat(stars)}</i>`}</button>`;
        }).join('')}
        ${watch ? `<button type="button" class="lantern" data-go="watch" aria-label="${t('Night watch')}: ${t('Go on, turn {turn}', { turn: watch.turn })}">${ICONS.lamp}</button>` : ''}
        ${actions.opened ? `<p class="opened" role="status">${ICONS.undo}<span>${t('New on the title page: {names}', { names: html(`<b>${actions.opened}</b>`) })}</span></p>` : ''}
        ${sheets.length > 1 ? `<button type="button" class="leaf" data-go="leaf">${sheets[after]!.leaf}</button>` : ''}
      </div></div>
      <section class="card about" aria-live="polite"></section>
      <div class="pair"><button type="button" class="wide ${canSpend(campaign) ? 'glow' : ''}" data-go="camp">${t('Camp')}${talk ? `<span class="two" role="img" aria-label="${chatting(talk)}">${faces(talk)}</span>` : ''}<small></small></button><button type="button" class="wide" data-go="notes">${t('Notes')}</button></div>`, {
      ...actions,
      watch: () => watch!.go(),
      // Without a face, whatever else the button hands over.
      camp: () => actions.camp(),
      meet: (who: string) => actions.camp(who as CrewKind),
      leaf: () => {
        this.picked = null;
        this.chart(campaign, actions, after);
      },
      pick: (id: string) => {
        this.picked = id;
        if (came?.to !== id) came = null;
        // From the list of dares back to the card, also for whoever plays with the keyboard.
        const [back, helped] = ['.dares', '.helps'].map((side) => about.querySelector(side)?.contains(document.activeElement));
        describe(missionById(id)!);
        if (back) about.querySelector<HTMLElement>(helped ? '.parcels' : '.dared')?.focus({ preventScroll: true });
      },
      // Closed: the one that leads there is chosen instead, and the card says so.
      shut: () => {
        this.picked = next!.id;
        came = null;
        describe(next!);
        // In the place of what the mission is about, and short, so that the chart does not move under the finger, in wide letters neither.
        about.querySelector('small')!.textContent = t('Mission {n} comes first.', { n: STORY.indexOf(next!) + 1 });
      },
      play: (id: string) => actions.play(missionById(id)!, this.dared ?? undefined),
      // The card turns over, and shows what the crew can be dared to do there.
      dares: (id: string) => {
        const mission = missionById(id)!;
        about.innerHTML = `<div class="dares"><p><b>${t('Dares')}</b><small>${t('One that fails costs nothing.')}</small></p><button type="button" class="round" data-go="pick" data-value="${id}" aria-label="${t('Back')}">${ICONS.close}</button>
          ${daresOf(campaign, mission).map((dare) => (hasDared(campaign, dare)
            ? `<button type="button" class="has" disabled>${ICONS.flag}<span>${taskOf(dare)}</span><em aria-label="${t('won')}">${ICONS.check}</em></button>`
            : `<button type="button" data-go="dare" data-value="${dare.id}" aria-pressed="${dare.id === this.dared}">${ICONS.flag}<span>${taskOf(dare)}</span><em aria-label="${t('+{n} salvage', { n: dare.pays })}">${ICONS.salvage}${dare.pays}</em></button>`)).join('')}</div>`;
        (about.querySelector<HTMLElement>('[data-go=dare]') ?? about.querySelector<HTMLElement>('[data-go=pick]'))!.focus({ preventScroll: true });
        this.retreat = () => describe(mission);
      },
      // The same for what comes from elsewhere, and what is of use elsewhere.
      helps: (id: string) => {
        const mission = missionById(id)!;
        const dare = daresOf(campaign, mission).find((one) => one.id === this.dared);
        const there = helpsIn(campaign, mission, dare);
        // What the dare keeps away is not on the board, whatever it could do there.
        const gone = away(campaign, mission, dare);
        /** What it is, what it does, and a way to the other place. What lies on no chart yet is not told, and neither is what it does there. */
        const row = (kind: string, { name, text }: Help, other: Mission): string => {
          const known = isCharted(campaign, other);
          const words = `${ICONS.parcel}<span><b>${name}</b><small>${known ? text : t('Of use later on')}</small>${known ? `<i>${other.name}</i>` : ''}</span>`;
          return `<li class="${kind}">${known && isOpen(campaign, other) ? `<button type="button" data-go="visit" data-value="${other.id}">${words}</button>` : `<div>${words}</div>`}</li>`;
        };
        about.innerHTML = `<div class="dares helps"><p><b>${t('One helps the other')}</b></p><button type="button" class="round" data-go="pick" data-value="${id}" aria-label="${t('Back')}">${ICONS.close}</button>
          <ul>${HELPS.filter((one) => one.to === id && !gone.includes(one)).map((one) => row(there.includes(one) ? 'here' : 'open', one, missionById(one.from)!)).join('')}
          ${HELPS.filter(({ from }) => from === id).map((one) => row(campaign.stars[id] === undefined ? 'open' : 'later', one, missionById(one.to)!)).join('')}</ul></div>`;
        about.querySelector<HTMLElement>('[data-go=pick]')!.focus({ preventScroll: true });
        this.retreat = () => describe(mission);
      },
      // It may lie on another chart.
      visit: (id: string) => {
        this.came = shown === undefined ? null : { from: shown, to: id, dare: this.dared };
        this.picked = id;
        this.chart(campaign, actions);
        // Not on the button that begins what lies there.
        this.root.querySelector<HTMLElement>('.about .back')?.focus({ preventScroll: true });
      },
      return: (id: string) => {
        this.picked = id;
        // What was dared there still is.
        this.dared = came?.dare ?? null;
        this.chart(campaign, actions);
        this.root.querySelector<HTMLElement>('.about .parcels')?.focus({ preventScroll: true });
      },
      // A second tap takes it back.
      dare: (id: string) => {
        this.dared = this.dared === id ? null : id;
        describe(ALL_MISSIONS.find((mission) => daresOf(campaign, mission).some((dare) => dare.id === id))!);
        about.querySelector<HTMLElement>('.dared')?.focus({ preventScroll: true });
      },
    });
    // How much narrower things have to be drawn to keep their shape on a chart that is wider than its paper.
    const isle = page.querySelector<HTMLElement>('.isle')!;
    const fit = (): void => {
      const { clientWidth: w, clientHeight: h } = isle;
      if (w > 0) isle.style.setProperty('--slim', Math.min(1.1, Math.max(0.35, h / 150 / (w / 100))).toFixed(3));
    };
    fit();
    new ResizeObserver(fit).observe(isle);
    const about = page.querySelector<HTMLElement>('.about')!;
    const health = (kind: CrewKind): { hp: number; most: number } | null => (campaign.crew[kind] ? { hp: healthOf(campaign, kind), most: maxHp(campaign, kind) } : null);
    const bar = (kind: CrewKind): string => {
      const own = health(kind);
      return own ? `<i class="${own.hp * 2 <= own.most ? 'low' : ''}"><b style="width:${Math.round((own.hp / own.most) * 100)}%"></b></i>` : '';
    };
    /** One line on the card, and the rest on its back: what waits there counts for more than what can still be had, and that for more than what is of use later. */
    const parcels = (mission: Mission, dare?: Dare): string => {
      // Whoever has just been led here reads why, and can go back.
      const from = came?.to === mission.id ? missionById(came.from) : undefined;
      const found = from ? HELPS.filter((one) => one.from === mission.id && one.to === from.id) : [];
      if (found.length > 0) {
        const words = t('Reward: {things} for the mission “{name}”', { name: from!.name, things: listed(found.map(({ name }) => small(name))) });
        return `<button type="button" class="parcels back" data-go="return" data-value="${from!.id}" aria-label="${words}. ${t('Go back')}"><i aria-hidden="true">‹</i><span>${words}</span></button>`;
      }
      // The one that would be in the way of the dare is not on the board.
      const gone = away(campaign, mission, dare);
      const there = helpsIn(campaign, mission, dare);
      const open = HELPS.filter((one) => one.to === mission.id && !there.includes(one) && !gone.includes(one));
      const later = HELPS.filter(({ from }) => from === mission.id);
      // What has been used up there is no news.
      if (there.length + open.length + gone.length === 0 && later.every(({ to }) => campaign.stars[to] !== undefined)) return '';
      // For several there is no room to say where: that is on the back.
      const names = (helps: readonly Help[]): string => listed(helps.map(({ name }) => small(name)));
      const line = gone.length > 0 ? t('Not with this dare: {names}', { names: names(gone) }) : there.length > 0 ? t('Waits here: {names}', { names: names(there) }) : open.length > 0 ? t('Would be of use here: {names}', { names: wanting(campaign, open) }) : t('Of use later: {names}', { names: later.length > 1 ? names(later) : later.map((one) => meant(campaign, one)).join('') });
      // Where the line can mean only one thing and one place, a tap goes there.
      const to = gone.length + there.length + later.length === 0 ? leadsTo(campaign, open) : null;
      // There is nothing on the back when it is only about what stays away.
      if (there.length + open.length + later.length === 0) return `<div class="parcels">${ICONS.parcel}<span>${line}</span></div>`;
      return `<button type="button" class="parcels${there.length > 0 ? ' here' : ''}" data-go="${to ? 'visit' : 'helps'}" data-value="${to ?? mission.id}" aria-label="${line}${to ? `. ${t('Show on the chart')}` : ''}">${ICONS.parcel}<span>${line}</span></button>`;
    };
    const describe = (mission: Mission): void => {
      shown = mission.id;
      this.retreat = actions.back;
      const offered = daresOf(campaign, mission);
      const dare = offered.find((one) => one.id === this.dared && !hasDared(campaign, one));
      if (!dare) this.dared = null;
      const crew = going(mission, dare);
      const hurt = crew.filter((kind) => health(kind) && health(kind)!.hp * 2 <= health(kind)!.most);
      page.querySelector('[data-go=camp] small')!.textContent = hurt.length > 1 ? t('{n} are hurt', { n: hurt.length }) : hurt[0] ? t('{name} is hurt', { name: CREW[hurt[0]].name }) : talk ? t('Somebody by the fire') : canSpend(campaign) ? t('Salvage to spend') : '';
      const stars = campaign.stars[mission.id] ?? 0;
      const change = crewChange(campaign);
      const moved = change && change.next === mission ? change : null;
      page.querySelectorAll('.spot').forEach((spot) => spot.classList.toggle('chosen', (spot as HTMLElement).dataset.value === mission.id));
      about.innerHTML = `<div class="${dare ? 'daring' : ''}"><b>${mission.name}</b><small>${mission.opens && campaign.stars[mission.id] === undefined ? `<i class="aside">${t('Extra: up to {n} salvage', { n: chestsIn(mission) + 4 })}</i>` : ''}${campaign.difficulty === 'grim' && !campaign.grim?.includes(mission.id) ? `<i class="aside cold">${t('Grim: +2 salvage')}</i>` : ''}${dare ? `<i class="aside task">${ICONS.flag}${taskOf(dare)}</i>` : ''}${mission.goalText}<span class="terms"> · ${t('nobody falls')} · ${mission.par ? t('within {n} turns', { n: mission.par }) : chestsIn(mission) > 1 ? t('every chest') : t('the chest')}</span></small>${moved ? `<button type="button" class="change" data-go="meet" data-value="${moved.comes[0] ?? moved.stays[0]}">${changeLine(moved)} ›</button>` : ''}${parcels(mission, dare)}<span class="line"><span class="stars${campaign.grim?.includes(mission.id) ? ' cold' : ''}" role="img" aria-label="${t('{stars} of 3 stars', { stars })}${cold(mission.id)}">${[0, 1, 2].map((i) => `<i class="${i < stars ? 'on' : ''}">${ICONS.star}</i>`).join('')}</span>
        <span class="goes" role="img" aria-label="${t('Goes: {names}', { names: crew.map((kind) => CREW[kind].name).join(', ') })}${hurt.length > 0 ? `. ${t('Hurt: {who}', { who: hurt.map((kind) => `${CREW[kind].name}, ${t('{hp} of {most} health', health(kind)!)}`).join('; ') })}` : ''}">${crew.map((kind) => `<span><img src="${portrait(kind)}" alt="">${bar(kind)}</span>`).join('')}</span></span></div>
        <div class="start"><button type="button" class="yes" data-go="play" data-value="${mission.id}">${campaign.stars[mission.id] === undefined ? t('Go') : t('Again')}</button>${offered.length > 0 ? `<button type="button" class="dared" data-go="dares" data-value="${mission.id}" aria-pressed="${dare !== undefined}"${won(mission.id) > 0 ? ` aria-label="${t('Dare')}, ${t('{some} of {all} dares won here', { some: won(mission.id), all: offered.length })}"` : ''}><span>${offered.map((one) => (hasDared(campaign, one) ? `<b>${ICONS.flag}</b>` : ICONS.flag)).join('')}</span>${t('Dare')}</button>` : ''}</div>`;
    };
    // On the other chart: the next mission there, or the last one that can be played.
    describe(home === here ? start : missions.filter((mission) => isOpen(campaign, mission)).at(-1)!);
    page.querySelector<HTMLElement>('.about .yes')?.focus({ preventScroll: true });
  }

  /** A conversation, one line at a time. Skipping it can lead further than hearing it out. */
  talk(lines: readonly Line[], done: () => void, back?: () => void, where?: Where, skip = done): void {
    let i = 0;
    if (lines.length > 0) this.set(where);
    const scene = staged(lines);
    const draw = (): void => {
      const [who, text, feeling = 'calm'] = lines[i]!;
      const { right, other } = scene[i]!;
      this.show(`talk ${who ?? 'nobody'}`, `
        <button type="button" class="skip" data-go="skip">${t('Skip')}</button>
        <button type="button" class="say ${right ? 'right' : ''}" data-go="next" data-first>
          ${who ? `<img src="${drawn(who, 'still', false, feeling)}" alt=""><b>${CREW[who].name}<small>${CREW[who].role}</small></b>` : ''}
          ${other ? `<img class="other" src="${drawn(other.who, 'still', false, other.feeling)}" alt="">` : ''}
          <span class="text">${text}</span>${counted(i, lines.length)}<span class="more" aria-hidden="true">${dots(i, lines.length)}${i + 1 < lines.length ? '▾' : lines.length > 1 ? '' : '●'}</span>
        </button>`, {
        next: () => {
          i += 1;
          if (i < lines.length) draw();
          else done();
        },
        skip, back,
      });
      if (who) this.speak(who, text, feeling);
      // A tap beside the words goes on too, as in the films.
      this.root.querySelector('.page')!.addEventListener('click', (event) => {
        if (!(event.target as HTMLElement).closest('button')) this.root.querySelector<HTMLElement>('.say')?.click();
      });
    };
    if (lines.length === 0) done();
    else draw();
  }

  /** The mouth moves for as long as it takes to say the line, and the eyes blink now and then. */
  private speak(who: CrewKind, text: string, feeling: Feeling): void {
    const image = this.root.querySelector<HTMLImageElement>('.say img');
    if (!image || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const STEP = 95;
    let i = 0;
    this.chatter = window.setInterval(() => {
      i += 1;
      const letter = text[Math.floor((i * STEP) / 45)];
      // Shut between words and at the end of a sentence.
      const open = letter !== undefined && /\p{L}/u.test(letter) && i % 3 !== 0;
      const shown = drawn(who, i % 31 === 12 ? 'blink' : open ? 'talk' : 'still', false, feeling);
      if (image.src !== shown) image.src = shown;
    }, STEP);
  }

  /** A few moving pictures, one tap each. */
  film(id: FilmId, done: () => void, back?: () => void, skip = done): void {
    const shots = film(id);
    const draw = (i: number): void => {
      const shot = shots[i]!;
      const next = i + 1 < shots.length ? () => draw(i + 1) : done;
      this.show('film', `${frame(shot, window.innerWidth > window.innerHeight)}<button type="button" class="tell" data-go="next" data-first><span>${told(shot.text)}${counted(i, shots.length)}<i aria-hidden="true">${dots(i, shots.length)}${i + 1 < shots.length ? '▾' : shots.length > 1 ? '' : '●'}</i></span></button>
        <button type="button" class="skip" data-go="skip">${t('Skip')}</button>`, { next, skip, back });
      if (shot.sound) this.sound(shot.sound);
    };
    draw(0);
  }

  /** All there was to see and hear around a mission, one after the other. What comes after it only when it has been won. */
  private retell(mission: Mission, won: boolean, done: () => void): void {
    const { films, goal, crew, theme, weather } = mission;
    // A film says what the lines without a speaker say otherwise.
    const spoken = (lines: readonly Line[], shown: unknown): readonly Line[] => (shown ? lines.filter(([who]) => who !== null) : lines);
    const after = (): void => {
      if (!won) return done();
      const talk = (): void => this.talk(spoken(mission.after, films?.after), done, done, { ...whereOf(mission), done: true, dawn: bringsDawn(mission) });
      if (films?.after) this.film(films.after, talk, done, done);
      else talk();
    };
    const meet = (): void => (goal.kind === 'hunt' && meetingOf(goal.foe) ? this.meet(goal.foe, crew, { theme, weather }, after, done) : after());
    const before = (): void => this.talk(spoken(mission.before, films?.before), meet, done, whereOf(mission), done);
    if (films?.before) this.film(films.before, before, done, done);
    else before();
  }

  /** The first sight of a great creature, between the talk and the battle. */
  meet(kind: FoeKind, crew: readonly CrewKind[], { theme, ...look }: Where, done: () => void, back?: () => void): void {
    const { text, sound } = meetingOf(kind)!;
    const draw = (wide: boolean): string => (theme === 'cover' ? '' : meeting(kind, theme, look, crew, wide));
    this.show('film meet', `${draw((this.wide = window.innerWidth > window.innerHeight))}<button type="button" class="tell" data-go="next" data-first><span><strong>${FOES[kind].name}</strong>${told(text)}<i aria-hidden="true">●</i></span></button>`, { next: done, back });
    this.redraw = draw;
    this.sound(sound);
  }

  /** The phone was turned: a film shows another part of its picture and goes on. */
  resize(w: number, h: number): void {
    const scene = this.root.querySelector('.scene');
    if (scene && this.where && lies(this.where, w, h) !== this.wide) {
      this.wide = !this.wide;
      scene.innerHTML = place(this.where.theme, this.wide, this.where);
    } else if (this.root.classList.contains('meet')) {
      if (w > h !== this.wide) this.root.querySelector('svg')!.outerHTML = this.redraw!((this.wide = w > h));
    } else if (this.root.classList.contains('film')) this.root.querySelector('svg')?.setAttribute('viewBox', viewOf(w > h));
  }

  camp(campaign: Campaign, actions: { change: (campaign: Campaign) => void; back: () => void; home: () => void }, who: CrewKind = 'mara', glad = false, visit = arrive(campaign)): void {
    const guest = visit.guest ?? (campaign.crew[who] ? undefined : who);
    if (guest !== visit.guest) visit = { ...visit, guest };
    const { got, order } = visit;
    const people = CREW_KINDS.filter((kind) => campaign.crew[kind] || kind === guest);
    const one: { upgrades: readonly string[] } = campaign.crew[who] ?? { upgrades: [] };
    const most = maxHp(campaign, who);
    const hp = healthOf(campaign, who);
    // What they have already takes one line at the end.
    const own = UPGRADES.filter(({ id, who: whose, after }) => whose === who && (!after || campaign.stars[after] !== undefined || one.upgrades.includes(id)));
    const owned = own.filter(({ id }) => one.upgrades.includes(id) && !got.includes(id));
    const list = own.filter((upgrade) => !owned.includes(upgrade)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    // The mission chosen on the chart, or else the next one.
    const ahead = (this.picked === null ? undefined : missionById(this.picked)) ?? nextMission(campaign);
    // Whoever stays at home may still be worth something: so it is said when they go again.
    const goes = ahead !== undefined && going(ahead, DARES[ahead.id]?.find(({ id }) => id === this.dared)).includes(who);
    const later = ahead && !goes ? nextFor(campaign, who, ahead) : undefined;
    const first = nextMission(campaign);
    const wait = later && first ? STORY.indexOf(later) - STORY.indexOf(first) : 0;
    this.set(inside(campaign));
    const talk = waiting(campaign);
    const there = talk ?? visit.heard;
    const sea = atSea(campaign);
    // What has been bought came aboard: it is in the picture, and behind the same button.
    const house = sea ? t('The cabin') : t('The boat house');
    // The same person again, after something was got or given back: the page stays where it was.
    const before = this.root.querySelector<HTMLElement>('.camp .page');
    const far = before ? (before.dataset.who === who ? before.scrollTop : 0) : visit.far ?? 0;
    const page = this.show('camp', `
      <header><button type="button" class="round" data-go="back" aria-label="${t('Back to the chart')}">${ICONS.undo}</button><h2>${sea ? 'Petrel' : t('Camp')}</h2>${hasHome(campaign) ? `<button type="button" class="house" data-go="home" aria-label="${house}, ${t('{some} of {all} things', { some: campaign.home.length, all: THINGS.length })}">${house}<small>${campaign.home.length}/${THINGS.length}</small></button>` : ''}<span class="purse">${ICONS.salvage}${safe(campaign.salvage)}</span></header>
      <div class="hero"><nav class="people">${people.map((kind) => {
        return `<button type="button" data-go="who" data-value="${kind}" class="${kind === who ? 'chosen' : ''}" aria-pressed="${kind === who}"><img src="${portrait(kind)}" alt=""><b>${CREW[kind].name}</b><span class="bar"><i style="width:${(healthOf(campaign, kind) / maxHp(campaign, kind)) * 100}%"></i></span></button>`;
      }).join('')}</nav>
      <div class="card health"><img src="${standing(who, glad)}" alt=""><div><b>${CREW[who].name}<i>${CREW[who].role}</i></b><small><span>${t('{hp} of {most} health', { hp, most })}</span>${ahead ? `<span>${goes ? t('goes next') : sea && WAY_MISSIONS.includes(ahead) ? t('stays at the wheel next') : t('stays at home next')}</span>` : ''}${later ? `<span>${wait > 1 ? many(wait, 'goes again after {n} mission: {name}', 'goes again after {n} missions: {name}', { name: later.name }) : wait === 1 ? t('goes again right after: {name}', { name: later.name }) : t('goes again: {name}', { name: later.name })}</span>` : ''}</small></div>
        ${hp >= most ? `<p class="well">${ICONS.check}${t('Healthy')}</p>` : `<button type="button" class="yes" data-go="treat" ${campaign.salvage < TREAT_COST ? 'disabled' : ''}>${t('Treat')} ${ICONS.salvage}${TREAT_COST}</button>`}</div></div>
      <div class="list">${campaign.crew[who] ? '' : `<p class="card">${t('There will be things to get after this mission.')}</p>`}${there ? `<button type="button" class="card hearth" data-go="listen" ${talk ? '' : 'disabled'}>${faces(there)}<span><b>${t('By the fire')}</b><small>${talk ? chatting(talk) : t('You have heard this.')}</small></span></button>` : ''}${list.map((upgrade) => {
        const has = one.upgrades.includes(upgrade.id);
        const icon = upgrade.learns ?? upgrade.mod?.[0];
        return `<div class="card">${icon ? attackIcon(icon) : upgrade.hp ? ICONS.patch : upgrade.grip ? ICONS.grip : ICONS.star}<div><b>${upgrade.name}</b><small>${upgrade.text}${!has && upgrade.needs && !one.upgrades.includes(upgrade.needs) ? `. ${t('Needs {name}', { name: UPGRADES.find(({ id }) => id === upgrade.needs)!.name })}` : ''}</small></div>
          ${has ? `<button type="button" class="yes giveback" data-go="undo" data-value="${upgrade.id}" aria-label="${t('Give {name} back', { name: upgrade.name })}">${t('Undo')}</button></div>` : `<button type="button" class="yes" data-go="buy" data-value="${upgrade.id}" aria-label="${t('Get {name} for {cost}', { name: upgrade.name, cost: upgrade.cost })}" ${!isOffered(campaign, upgrade) || campaign.salvage < upgrade.cost ? 'disabled' : ''}>${ICONS.salvage}${upgrade.cost}</button></div>`}`;
      }).join('')}${owned.length > 0 ? `<ul class="owned" aria-label="${t('{name} has', { name: CREW[who].name })}">${owned.map((upgrade) => `<li><details name="owned"><summary>${upgrade.learns || upgrade.mod ? attackIcon(upgrade.learns ?? upgrade.mod![0]) : upgrade.hp ? ICONS.patch : upgrade.grip ? ICONS.grip : ICONS.star}${upgrade.name}</summary>${upgrade.text}</details></li>`).join('')}</ul>` : ''}</div>`, {
      back: actions.back, home: actions.home,
      listen: () => {
        const after = listen(campaign);
        const far = page.scrollTop;
        const on = (): void => this.camp(after, actions, who, false, { ...visit, heard: talk!, far });
        actions.change(after);
        this.talk(talk!.lines, on, on, inside(campaign, talk));
      },
      who: (kind: string) => this.camp(campaign, actions, kind as CrewKind, false, visit),
      treat: () => {
        const after = treat(campaign, who);
        actions.change(after);
        this.camp(after, actions, who, true, visit);
      },
      buy: (id: string) => {
        const after = buy(campaign, id);
        this.sound('buy');
        actions.change(after);
        this.camp(after, actions, who, true, { ...visit, got: [...got, id] });
      },
      undo: (id: string) => {
        const after = giveBack(campaign, id);
        actions.change(after);
        this.camp(after, actions, who, false, { ...visit, got: got.filter((one) => Object.values(after.crew).some(({ upgrades }) => upgrades.includes(one))) });
      },
    });
    page.dataset.who = who;
    page.scrollTop = far;
  }

  /** Where the story stands, for whoever has forgotten. */
  recap(campaign: Campaign, actions: { go: () => void; back: () => void }, go = t('Go on')): void {
    this.cover(campaign);
    this.show('choice recap', `
      <h2>${t('What happened so far')}</h2>
      <div class="log">${recapOf(campaign).map((line) => `<p>${line}</p>`).join('')}<small>${t('From the log of the Petrel')}</small></div>
      <ul class="faces">${Object.keys(campaign.crew).map((kind) => `<li><img src="${portrait(kind as CrewKind)}" alt="">${CREW[kind as CrewKind].name}</li>`).join('')}</ul>
      <div class="stack"><button type="button" class="big" data-go="go" data-first>${go}</button></div>`, actions);
  }

  /** What is known about the creatures, and everything that has been said so far. */
  notes(campaign: Campaign, actions: { back: () => void }, feats: readonly FeatId[]): void {
    this.cover(campaign);
    const known = FOE_KINDS.filter((kind) => campaign.met.includes(kind));
    const card = (kind: FoeKind): string => {
      const { name, text, later, hp, move, attacks, boss } = FOES[kind];
      // On Grim they are stronger, on Steady some are tougher, and these pages have to agree with the board.
      const [more, harder] = campaign.difficulty === 'grim' ? [boss ? GRIM.boss : GRIM.hp, GRIM.damage] : [0, 0];
      const [least, most] = thicker(ALL_MISSIONS, kind, campaign.difficulty).map((thick) => hp + more + thick) as [number, number];
      const [who, note] = NOTES[kind];
      const hits = attacks.map((id) => `${ATTACKS[id].name} ${ATTACKS[id].damage + harder}`).join(', ');
      return `<li><img src="${portrait(kind)}" alt=""><div><b>${name}</b><small>${least === most ? t('{hp} health', { hp: least }) : t('{least} to {most} health', { least, most })} · ${move > 0 ? t('moves {move}', { move }) : t('does not move')}${hits ? ` · ${hits}` : ''}</small><p>${text}${later ? ` ${later}` : ''}</p>${campaign.crew[who] ? `<q>${told(note)}</q> <cite>${CREW[who].name}</cite>` : ''}</div></li>`;
    };
    const dares = ALL_MISSIONS.flatMap(({ id, name }) => (DARES[id] ?? []).filter((dare) => hasDared(campaign, dare)).map((dare) => ({ name, dare })));
    const seen = ALL_MISSIONS.filter((mission) => isBegun(campaign, mission));
    const evenings = heard(campaign);
    const shown = shownFeats(campaign, feats);
    /** The way back to the place on the page where one was. */
    const returning = (): (() => void) => {
      const far = page.scrollTop;
      return () => {
        this.notes(campaign, actions, feats);
        this.root.querySelector('.page')!.scrollTop = far;
      };
    };
    const page = this.show('notes', `
      <header><button type="button" class="round" data-go="back" aria-label="${t('Back to the chart')}">${ICONS.undo}</button><h2>${t('Notes')}</h2><span class="purse">${t('{some} of {all} creatures', { some: known.length, all: FOE_KINDS.length })}</span></header>
      <div class="paper"><div class="told"><button type="button" data-go="sofar">${t('What happened so far')}</button></div><h3>${t('What comes up at night')}</h3>
      ${known.length > 0 ? `<ul>${known.map(card).join('')}</ul>` : `<p>${t('Nothing yet. That will change.')}</p>`}
      ${known.length < FOE_KINDS.length ? `<p class="blank">${many(FOE_KINDS.length - known.length, '{n} more page is still empty.', '{n} more pages are still empty.')}</p>` : ''}
      <h3>${t('Tricks')}</h3><ul class="tricks" aria-label="${t('{some} of {all} done', { some: feats.length, all: FEAT_IDS.length })}">${shown.map((id) => `<li class="${feats.includes(id) ? 'has' : ''}">${ICONS.star}<div><b>${FEATS[id].name}</b><small>${FEATS[id].text}${feats.includes(id) ? ` ${t('Done.')}` : ''}</small></div></li>`).join('')}</ul>
      ${shown.length < FEAT_IDS.length ? `<p class="blank">${many(FEAT_IDS.length - shown.length, '{n} more trick is still to be found out about.', '{n} more tricks are still to be found out about.')}</p>` : ''}
      ${dares.length > 0 ? `<h3>${t('Dares')}</h3><p class="blank">${t('{some} of {all} won', { some: dares.length, all: DARE_COUNT })}</p><ul class="tricks">${dares.map(({ name, dare }) => `<li class="has">${ICONS.flag}<div><b>${name}</b><small>${taskOf(dare)}</small></div></li>`).join('')}</ul>` : ''}
      ${seen.length > 0 ? `<h3>${t('What was said')}</h3><div class="told">${seen.map(({ id, name }) => `<button type="button" data-go="tell" data-value="${id}">${name}</button>`).join('')}</div>` : ''}
      ${evenings.length > 0 ? `<h3>${t('What was said by the fire')}</h3><div class="told">${evenings.map((talk) => `<button type="button" data-go="evening" data-value="${talk.id}">${talk.name}<small>${speakers(talk).map((kind) => CREW[kind].name).join(', ')}</small></button>`).join('')}</div>` : ''}</div>`, {
      ...actions,
      sofar: () => {
        const back = returning();
        this.recap(campaign, { go: back, back }, t('Back'));
      },
      evening: (id: string) => {
        const back = returning();
        const talk = evenings.find((one) => one.id === id)!;
        this.talk(talk.lines, back, back, inside(campaign, talk));
      },
      tell: (id: string) => {
        this.retell(missionById(id)!, campaign.stars[id] !== undefined, returning());
      },
    });
  }

  /** Everybody who was there, with the face that fits. */
  /** Whoever is hurt shuts their eyes over it. */
  private cast(crew: readonly CrewKind[], face: (kind: CrewKind) => Feeling | 'hurt'): string {
    return `<div class="cast" aria-hidden="true">${crew.map((kind) => {
      const feels = face(kind);
      return `<img src="${feels === 'hurt' ? drawn(kind, 'ouch', false, 'worried') : drawn(kind, 'still', false, feels)}" alt="" class="${feels}">`;
    }).join('')}</div>`;
  }

  /** The chart will open on this mission. */
  point(id: string): void {
    this.picked = id;
  }

  /** Where the crew lives. Salvage that is left over makes it a home. */
  home(campaign: Campaign, actions: { change: (campaign: Campaign) => void; back: () => void }, last?: Thing, eyed?: Thing): void {
    this.set({ ...inside(campaign), beside: true });
    const whole = campaign.home.length === THINGS.length;
    this.show('home', `
      <header><button type="button" class="round" data-go="back" aria-label="${t('Back')}">${ICONS.undo}</button><h2>${atSea(campaign) ? t('The cabin') : t('The boat house')}</h2><span class="purse">${ICONS.salvage}${safe(campaign.salvage)}</span></header>
      <section class="slip shelf">${eyed ? `<p class="says eyed" role="status">${thing(eyed.id, true)}<span><b>${eyed.name}</b></span><button type="button" class="yes" data-go="furnish" data-value="${eyed.id}">${t('Buy|thing')} ${ICONS.salvage}${eyed.cost}</button></p>` : last ? `<p class="says" role="status"><img src="${portrait(last.who)}" alt=""><span><b>${CREW[last.who].name}</b> ${last.says}</span></p>` : `<p>${atSea(campaign) && campaign.home.length > 0 ? t('Everything from the boat house came along. Edda made a list.') : whole ? t('Nothing is missing here any more.') : t('What the crew needs is in the camp. This is for what makes a home.')}</p>`}
      <div class="things">${THINGS.map((one) => {
        const has = campaign.home.includes(one.id);
        return `<button type="button" class="${has ? 'has' : ''} ${last === one || eyed === one ? 'last' : ''}" data-go="${has ? 'say' : 'eye'}" data-value="${one.id}" ${!has && campaign.salvage < one.cost ? 'disabled' : ''}>${thing(one.id, has)}<b>${one.name}</b><small>${has ? ICONS.check : `${ICONS.salvage}${one.cost}`}</small></button>`;
      }).join('')}</div></section>`, {
      back: actions.back,
      say: (id: string) => this.home(campaign, actions, THINGS.find((one) => one.id === id)),
      // A first tap only shows it: salvage is scarce, and one taps to see what a thing is.
      eye: (id: string) => this.home(campaign, actions, undefined, THINGS.find((one) => one.id === id)),
      furnish: (id: string) => {
        const after = furnish(campaign, id);
        this.sound('buy');
        actions.change(after);
        this.home(after, actions, THINGS.find((one) => one.id === id));
      },
    });
  }

  won(campaign: Campaign, mission: Mission, reward: Reward, word: string | null, fetched: number, fallen: readonly CrewKind[], actions: { go: () => void; /** It had been won before. */ replay?: boolean; /** Once more with the dare that was lost. */ again?: () => void; level?: Offer; /** It goes smoothly: to where the night can be made darker. */ darker?: () => void }, where?: Where): void {
    this.set(where);
    this.picked = beside(campaign, mission, actions.replay);
    const line = (good: boolean, text: string, why = ''): string => `<li class="${good ? 'good' : ''}">${ICONS.star}<span>${text}${why ? `<small>${why}</small>` : ''}</span></li>`;
    // A star for a chest nobody went to needs a word.
    // Where there are several, "it" would sound like all of them.
    const fetches = fetched === 1 && chestsIn(mission) > 1 ? t('The crew fetched one of them after the fight.') : many(fetched, 'The crew fetched it after the fight.', 'The crew fetched {n} of them after the fight.');
    // What was a dare here, and has been done by chance.
    const chance = reward.chance.map((task) => `<li class="good">${ICONS.flag}<span>${task}<small>${t('That was a dare here. It counts.')}</small></span></li>`).join('');
    // A star that was missed says what happened. The words of success beside a grey star would be read as success.
    const [several, n] = [chestsIn(mission) > 1, mission.par];
    const extra = n ? (reward.extra ? t('Within {n} turns', { n }) : t('By turn {n}: not this time (it took {now})', { n, now: reward.turns!.now })) : reward.extra ? (several ? t('Every chest opened') : t('The chest opened')) : several ? t('Not every chest opened') : t('Nobody opened the chest');
    const goals = 3 + Number(reward.dare !== null) + reward.chance.length;
    // Where nothing is paid, how long it took says more than a zero.
    const { turns } = reward;
    const took = turns && `${many(turns.now, '{n} turn', '{n} turns')}${turns.best === undefined ? '' : ` · ${turns.now < turns.best ? t('your best so far') : t('your best: {n}', { n: turns.best })}`}`;
    this.show('result won', `
      ${this.cast(mission.crew.filter((kind) => kind !== reward.dare?.home), (kind) => (fallen.includes(kind) ? 'hurt' : 'glad'))}<div class="slip">
      <h2>${mission.name}</h2>
      <ul class="earned${goals > 3 ? ' four' : ''}">${line(true, mission.goalText)}${line(reward.nobodyFell, reward.nobodyFell ? t('Nobody fell') : t('Nobody fell: not this time'))}${line(reward.extra, extra, !mission.par && reward.extra && fetched > 0 ? fetches : '')}${reward.dare ? `<li class="${reward.dare.won ? 'good' : ''}">${ICONS.flag}<span>${reward.dare.task}${reward.dare.won ? reward.dare.open.map((task) => `<small>${t('Still open here: {task}', { task })}</small>`).join('') : `<small>${reward.dare.short ? t('Not this time: {why}', { why: reward.dare.short }) : t('Not this time')}</small>`}</span></li>` : ''}${chance}</ul>
      ${reward.helps.length === 0 ? '' : `<p class="gained">${ICONS.parcel}<span>${t('You have: {things}', { things: html(reward.helps.map((one) => meant(campaign, one, true)).join(', ')) })}</span></p>`}
      ${reward.salvage === 0 ? (took ? `<p class="took">${took}</p>` : '') : `<p class="purse">${ICONS.salvage} ${t('+{n} salvage', { n: reward.salvage })}${reward.parts.length > 1 ? `<small>${reward.parts.map(([name, amount]) => `${name === 'chests' && amount === 1 ? t('chest') : PARTS[name]}\u00a0+${amount}`).join('\u00a0· ')}</small>` : ''}</p>`}${word === null ? '' : `<p class="rest">${word}</p>`}
      <div class="stack${actions.again ? ' two' : ''}"><button type="button" class="big" data-go="go" data-first>${t('Go on')}</button>${actions.again ? `<button type="button" data-go="again">${t('Try again')}</button>` : ''}${offer(actions.level?.to, HARDER)}${actions.darker ? `<button type="button" class="offer" data-go="darker">${t('How dark is the night?')}<small>${t('This is going smoothly, so you can make the night darker.')}</small></button>` : ''}</div></div>`, { go: actions.go, again: actions.again, darker: actions.darker, level: () => { actions.level!.pick(actions.level!.to!); actions.go(); } });
  }

  lost(reason: string, crew: readonly CrewKind[], fates: readonly Fate[], actions: { rewind: Chance | 'spent' | undefined; again: () => void; back: () => void; /** How the goal stood, and how it is to be had. */ stood?: Stood; level?: Offer; /** Where something waits that would help here, and who says so. */ way?: Help & { go: () => void } }, where?: Where): void {
    const { way, stood } = actions;
    this.set(where && { ...where, dark: true });
    const page = this.show('result lost', `
      ${this.cast(crew, (kind) => (kind === 'mara' || kind === 'hessel' ? 'worried' : 'surprised'))}<div class="slip">
      <h2>${t('The dark closes in')}</h2><p class="lead">${reason}</p>${stood ? `<p class="stood">${stood.text}${stood.how ? ` <span>${stood.how}</span>` : ''}</p>` : ''}${fellTo(fates)}
      <div class="stack${actions.level?.to || way ? ' three' : ''}">${wayBack(actions.rewind)}<button type="button" ${typeof actions.rewind === 'object' ? '' : 'class="big" data-first'} data-go="again">${t('Try again')}</button><button type="button" data-go="back">${t('Leave')}</button>${way ? `<button type="button" class="offer way" data-go="way"><img src="${portrait(way.who)}" alt=""><span><b>${CREW[way.who].name}</b> ${way.way}<i>${ICONS.parcel}${t('Show on the chart')}</i></span></button>` : ''}${offer(actions.level?.to, EASIER)}</div></div>`, { ...actions, rewind: goBack(actions.rewind), way: way?.go, level: () => actions.level!.pick(actions.level!.to!) }, null);
    // Where the page has no room for the line about the goal, the pictures step back, and then the advice goes.
    const long = (): boolean => page.scrollHeight > page.clientHeight;
    if (stood && long()) page.classList.add('tight');
    if (stood && long()) page.querySelector('.stood span')?.remove();
  }

  /** A quiet hour of the night watch. One has to choose. */
  gifts(gifts: readonly GiftId[], crew: readonly Folk[], actions: { take: (gift: GiftId) => void }): void {
    // What helps depends on who stands where, so the page can be put aside. Nothing can be ordered until something is taken.
    let peeks = false;
    const look = (): void => {
      peeks = !peeks;
      this.root.classList.toggle('peek', peeks);
      page.querySelector('[data-go=look]')!.textContent = peeks ? t('Back to the choice') : t('Look at the board');
      page.scrollTop = 0;
      this.retreat = peeks ? look : null;
    };
    const page = this.show('choice levels gifts', `
      <section class="slip"><h2>${t('A quiet hour')}</h2>
      <p>${t('Nothing new came up this turn. That leaves time for one thing.')}</p>
      ${folk(crew)}</section>
      <div class="stack">${gifts.map((id, i) => `<button type="button" class="card" data-go="take" data-value="${id}" ${i === 0 ? 'data-first' : ''}><b>${GIFTS[id].name}</b><small>${GIFTS[id].text}</small></button>`).join('')}<button type="button" class="look" data-go="look">${t('Look at the board')}</button></div>`, { take: (id: string) => actions.take(id as GiftId), look }, null);
  }

  watched(turns: number, beaten: number, best: boolean, crew: readonly CrewKind[], fates: readonly Fate[], actions: { rewind: Chance | 'spent' | undefined; again: () => void; back: () => void; share: () => Promise<string> }, where: Where & { tonight: boolean; /** In which turn the last of the crew fell, if they all did. */ fell?: number | undefined }): void {
    const { tonight, fell } = where;
    this.set({ ...where, dark: !best });
    const page = this.show('result watched', `
      ${this.cast(crew, () => (best ? 'tired' : 'worried'))}<div class="slip">
      <h2>${!best ? t('The watch is over') : tonight ? t('Your best tonight') : t('Your longest watch')}</h2><p class="lead">${[t('Turns held: {b}{n}{/b}.', { ...BOLD, n: turns }), fell === undefined ? '' : t('The crew fell in turn {turn}.', { turn: fell }), beaten > 0 ? t('Creatures beaten: {n}.', { n: beaten }) : ''].filter(Boolean).join(' ')}</p>${fellTo(fates)}
      <div class="stack">${wayBack(actions.rewind)}<button type="button" ${typeof actions.rewind === 'object' ? '' : 'class="big" data-first'} data-go="again">${tonight ? t('Try again') : t('Another place')}</button><button type="button" data-go="share">${t('Tell somebody')}</button><button type="button" data-go="back">${t('Leave')}</button></div></div>`, {
      ...actions, rewind: goBack(actions.rewind),
      share: () => this.tell(page, actions.share),
    }, null);
  }

  pause(settings: Settings, actions: { go: () => void; again: () => void; leave: () => void; change: (settings: Settings) => void; known: Campaign | null; level?: LevelRow }, what: 'mission' | 'riddle' | 'watch' = 'mission'): void {
    this.show('choice menu', `
      <h2>${t('Paused')}</h2>
      <div class="stack"><button type="button" class="big" data-go="go" data-first>${t('Continue')}</button>${this.switches(settings)}
      ${levelRow(actions.level)}<button type="button" data-go="help">${t('How to play')}</button><button type="button" data-go="again">${what === 'riddle' ? t('Start this riddle again') : what === 'watch' ? t('Start a new watch') : t('Start this mission again')}</button><button type="button" data-go="leave">${t('Leave')}</button></div>`, {
      ...actions, ...this.toggles(settings, actions.change, (changed) => this.pause(changed, actions, what)), help: () => this.help(() => this.pause(settings, actions, what), actions.known), level: () => actions.level!.open(),
    }, actions.go);
  }

  settings(settings: Settings, actions: { change: (settings: Settings) => void; back: () => void; language: () => void; install: () => void; luggage: Moving; known: Campaign | null; level?: LevelRow }): void {
    this.show('choice menu', `
      <h2>${t('Settings')}</h2>
      <div class="stack">${this.switches(settings)}<button type="button" data-go="language">${t('Language')}<small>${t('English')}</small></button>${levelRow(actions.level)}<button type="button" data-go="help">${t('How to play')}</button><button type="button" data-go="install" ${canInstall() ? '' : 'hidden'}>${t('Install the game')}<small>${t('On the home screen')}</small></button><button type="button" data-go="move">${t('Move the game')}<small>${t('To another device')}</small></button><button type="button" data-go="back">${t('Back')}</button></div>`, {
      ...actions, ...this.toggles(settings, actions.change, (changed) => this.settings(changed, actions)), level: actions.level?.open, move: () => this.move(actions.luggage, () => this.settings(settings, actions)), help: () => this.help(() => this.settings(settings, actions), actions.known),
    });
  }

  /** An iPhone lets no page ask, so the way is described. */
  install(luggage: Moving, back: () => void): void {
    this.show('choice install', `
      <h2>${t('On the home screen')}</h2>
      <p class="lead">${t('Then the game has the whole screen to itself, works without a network, and Safari does not forget it.')}</p>
      <ol><li>${ICONS.send}<span>${t('Tap “Share” in the browser. It may be behind the three dots.')}</span></li><li>${ICONS.add}<span>${t('Choose “Add to Home Screen”.')}</span></li><li>${ICONS.lamp}<span>${t('From now on, start Saltlight there.')}</span></li></ol>
      ${luggage.code ? `<p class="warn">${t('On the home screen the game begins anew. Take the code of this one along.')}</p>` : ''}
      <div class="stack">${luggage.code ? `<button type="button" data-go="move">${t('Move the game')}</button>` : ''}<button type="button" data-go="back" data-first>${t('Back')}</button></div>`, {
      back, move: () => this.move(luggage, () => this.install(luggage, back)),
    });
  }

  /** The whole game as a line of text, out and in. */
  private move({ code, fighting, use, copy }: Moving, back: () => void): void {
    /** The text that has been said not to be known in full. */
    let warned: string | null = null;
    const page = this.show('choice move', `
      <h2>${t('Move the game')}</h2>
      <p class="lead">${t('The game is kept in this browser and nowhere else. Its code can be sent to another device, or kept somewhere safe.')}</p>
      ${fighting ? `<p>${t('A battle under way comes along, but turns already played cannot be taken back there.')}</p>` : ''}
      ${byHand() ? `<p class="warn">${t('Safari forgets games that were not opened for a week. Put this one on the home screen, or keep its code.')}</p>` : ''}
      <div class="stack">${code ? `<button type="button" class="big" data-go="copy" data-first>${t('Copy the code')}<small role="status"></small></button>` : ''}
      <label class="card">${t('A code from another device')}<textarea rows="3" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></label>
      <p class="warn" role="alert" hidden></p>
      <button type="button" data-go="use">${t('Use this code')}${code ? `<small>${t('Replaces the game here')}</small>` : ''}</button><button type="button" data-go="back">${t('Back')}</button></div>`, {
      back,
      copy: () => void copy(code!).then((done) => {
        page.querySelector('[data-go=copy] small')!.textContent = done ? t('Copied') : t('Copy it from the box below');
        if (!done) page.querySelector('textarea')!.value = code!;
      }),
      use: () => {
        const { value } = page.querySelector('textarea')!;
        const how = use(value, value === warned);
        if (how === 'moved') return;
        warned = how === 'partly' ? value : null;
        const wrong = page.querySelector<HTMLElement>('[role=alert]')!;
        wrong.hidden = false;
        // The same words are read out again only when they were gone in between.
        wrong.textContent = '';
        setTimeout(() => (wrong.textContent = REFUSED[how]), 60);
      },
    });
  }

  private switches(settings: Settings): string {
    const names = { low: t('Fast'), medium: t('Balanced'), high: t('Best') };
    return `<button type="button" data-go="sound" aria-pressed="${settings.sound}">${t('Sound')}<small>${settings.sound ? t('On') : t('Off')}</small></button>
      <button type="button" data-go="music" aria-pressed="${settings.music}">${t('Music')}<small>${settings.music ? t('On') : t('Off')}</small></button>
      <button type="button" data-go="quality">${t('Picture')}<small>${names[settings.quality]}</small></button>`;
  }

  private toggles(settings: Settings, change: (settings: Settings) => void, again: (settings: Settings) => void): Record<string, () => void> {
    const set = (part: Partial<Settings>) => () => {
      const changed = { ...settings, ...part };
      change(changed);
      again(changed);
    };
    const levels = ['low', 'medium', 'high'] as const;
    return { sound: set({ sound: !settings.sound }), music: set({ music: !settings.music }), quality: set({ quality: levels[(levels.indexOf(settings.quality) + 1) % 3]! }) };
  }

  /** What the player has met comes first. The rest is behind one button, on the same page. */
  help(back: () => void, campaign: Campaign | null): void {
    const met = metRules(campaign);
    const rules: [boolean, string][] = [
      [true, `<div><dt>${sign('turn')}${t('Each turn')}</dt><dd>${t('Everyone can move once and act once, in any order. Then the creatures do what they showed.')}</dd></div>`],
      [true, `<div><dt>${sign('red')}${t('Red, hatched cells')}</dt><dd>${t('These will be hit. {red} on a creature is how hard it hits. Hollow and struck through, {spent}, it hits nobody. {white} on a person is what they would lose, and with {fall} they would fall. Move away, or push the creature.', MARKS)}</dd></div>`],
      [true, `<div><dt>${sign('health')}${t('Health')}</dt><dd>${t('{heart} is the health a creature has left. {green} falls by itself when the turn ends. The health of the crew is on the faces below.', MARKS)}</dd></div>`],
      [met.has('cross'), `<div><dt>${sign('cross')}${t('Red crosses')}</dt><dd>${t('A Gaff goes after one person. On the blue cells with a cross it still hits them. Get far enough away, or behind something.')}</dd></div>`],
      [met.has('guard'), `<div><dt>${sign('guard')}${t('Something to guard')}</dt><dd>${t('A bell, an engine or a stove cannot step aside, and when it breaks the mission is lost. Push, drag or strike whoever aims at it. Your own attacks do it no harm, explosions do.')}</dd></div>`],
      [true, `<div><dt>${sign('face')}${t('Portraits')}</dt><dd>${t('The blue dot: can still walk. The yellow square: can still act. The number on a skill: uses left in this mission.')}</dd></div>`],
      [true, `<div><dt>${sign('back')}${t('Taking back')}</dt><dd>${t('The arrow undoes steps. The clock takes back a whole turn, as often as its number says. After a defeat you choose which turn.')}</dd></div>`],
      [met.has('light'), `<div><dt>${sign('light')}${t('Light')}</dt><dd>${t('In the dark creatures have a hard crust {half} and take half damage. The sign is there when the attack in hand would do them only half. Lamps, flares, fire and your own lanterns break the crust. Stand next to a dark lamp, not diagonally, and tap it to light it. An attack on its cell can put it out.', MARKS)}</dd></div>`],
      [true, `<div><dt>${sign('push')}${t('Push and pull')}</dt><dd>${t('Water drowns creatures and salt spikes deal 2, except to those that fly. So do crystals: when a lamp or a flare makes them shine, they pass the light on, and creatures next to them lose 1. A collision costs both sides 1. A rising sea takes 2 health from people, 3 if it throws them over something, and leaves them where the arrow points.')}</dd></div>`],
      [met.has('brine'), `<div><dt>${sign('brine')}${t('Brine')}</dt><dd>${t('The arc welder runs through green pools to everyone inside, friends too.')}</dd></div>`],
      [met.has('ring'), `<div><dt>${sign('ring')}${t('Purple rings')}</dt><dd>${t('Something comes up here when the turn ends. Stand on it to keep it down, at the cost of 1 health.')}</dd></div>`],
      [true, `<div><dt>${sign('creature')}${t('Creatures')}</dt><dd>${t('One tap shows what a blow would do, another one strikes. Out of reach you read why. The button “More” says what it does and how it is, and pale frames show how far it can walk. {new} is a kind you have not read about yet. In a crowd a small heart without a number means that there was no room for it: tap the creature.', { new: said('new', '?') })}</dd></div>`],
      [true, `<div class="keys"><dt>${sign('keys')}${t('Keyboard')}</dt><dd>${t('1–4 people, arrows and Space cells, Q W E attacks, Enter confirms or ends the turn, U undoes, H shows one good move, I tells more about a creature.')}</dd></div>`],
      [met.has('chest'), `<div><dt>${sign('chest')}${t('Chests')}</dt><dd>${t('Walk onto one to open it: salvage for the camp, and each skill gets 1 use back.')}</dd></div>`],
      [met.has('star'), `<div><dt>${sign('star')}${t('Stars')}</dt><dd>${t('One for the goal, one if nobody falls, one for opening every chest or for being quick. The chart says which. When no creature is left to beat, the crew opens the chests it can walk to. Stars won on Grim shine cold.')}</dd></div>`],
      [met.has('dare'), `<div><dt>${sign('dare')}${t('Dares')}</dt><dd>${t('From the fifth mission on, or when you play one again, the chart offers a harder way to win, for more salvage. The flag at the top of the board says how it stands: tap it to read more. A dare that fails costs nothing.')}</dd></div>`],
      [true, `<div><dt>${sign('level')}${t('Level')}</dt><dd>${t('Too easy or too hard? How dark is the night, on the pause page or in Settings. It counts from the next mission on, or once you start this one again. Nothing is lost.')}</dd></div>`],
      [met.has('watch'), `<div><dt>${sign('watch')}${t('Night watch')}</dt><dd>${t('It never ends well, but it can end late. After every fifth turn nothing comes up, and you choose one of three things.')}</dd></div>`],
    ];
    const list = (now: boolean): string => rules.filter(([met]) => met === now).map(([, rule]) => rule).join('');
    const more = list(false);
    const page = this.show('choice help', `
      <h2>${t('How to play')}</h2>
      <dl>${list(true)}</dl>
      ${more ? `<button type="button" class="wide more" data-go="more">${campaign ? t('What has not come up yet') : t('The rest of the rules')}</button><dl class="rest-of" hidden>${more}</dl>` : ''}
      <div class="stack"><button type="button" class="big" data-go="back" data-first>${t('Got it')}</button></div>`, {
      back,
      more: () => {
        page.querySelector('[data-go=more]')!.remove();
        const rest = page.querySelector<HTMLElement>('.rest-of')!;
        rest.hidden = false;
        // The button that had the keyboard is gone: on to what it has opened.
        rest.tabIndex = -1;
        rest.focus({ preventScroll: true });
      },
    });
  }
}
