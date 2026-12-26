import { buy, giveBack, canSpend, healthOf, isOffered, isOpen, lampBurns, maxHp, nextMission, treat, TREAT_COST, UPGRADES, type Campaign, type Upgrade, type Difficulty, type Reward } from '../game/campaign';
import { ATTACKS, type AttackId } from '../game/attacks';
import type { Daily } from '../game/daily';
import { CREW, CREW_KINDS, FOES, FOE_KINDS, type CrewKind, type FoeKind } from '../game/kinds';
import { ALL_MISSIONS, EBB_ASIDE, EBB_MISSIONS, MISSIONS, SIDE_MISSIONS, STORY, missionById, type Feeling, type Line, type Mission } from '../game/missions';
import { NOTES } from '../game/notes';
import { portrait, standing } from '../render/portraits';
import { drawn } from './drawn';
import type { Theme } from '../render/themes';
import type { Interrupted, Settings } from '../store';
import { film, frame, viewOf, type FilmId } from './film';
import { attackIcon, ICONS } from './icons';
import { island } from './island';
import { meeting, meetingOf } from './meetings';
import { place, type Look, type Place } from './places';
import { seabed } from './seabed';
import { GIFTS, type GiftId } from '../game/gifts';
import { FEAT_IDS, FEATS, type FeatId } from '../game/feats';
import { forgetful } from '../travel';
import { GRIM } from '../game/battle';
import type { Fate } from '../lessons';

/** What the page for moving the game needs. */
export interface Moving {
  /** The game of this device, or null when there is none yet. */
  code: string | null;
  copy: (code: string) => Promise<boolean>;
  /** Says whether the code was good. */
  use: (text: string) => boolean;
}

const PLACES: Record<Theme, string> = { pier: 'The old pier', town: 'The empty street', works: 'The salt works', chapel: 'The chapel yard', mine: 'The lower gallery', tower: 'The foot of the tower', ebb: 'The sea bed', rig: 'The iron deck', stage: 'The landing stage' };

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
}

/** The place of a mission. */
export const whereOf = ({ scene, theme, weather }: Mission): Where => ({ theme: scene ?? theme, weather });

/** Nights that are held until morning end with one, and so do both chapters. */
export const bringsDawn = (mission: Mission): boolean => mission.goal.kind === 'survive' || mission === MISSIONS.at(-1) || mission === STORY.at(-1);

/** What a lost battle can go back to. */
export interface Chance {
  turns: readonly number[];
  /** The one to begin with. */
  best: number;
  /** How often this can still be done. */
  left: number;
  to: (turn: number) => void;
}

const wayBack = (chance: Chance | 'spent' | undefined): string =>
  chance === 'spent' ? '<p class="spent">No turn is left to take back.</p>'
  : chance ? `<div class="turns${chance.turns.length > 3 ? ' many' : ''}" role="group" aria-label="Take back"><span>Take back to turn<small>${chance.left === 1 ? 'This can be done once' : `${chance.left} times left`}</small></span>${chance.turns.map((turn) => `<button type="button" data-go="rewind" data-value="${turn}" aria-label="Back to the start of turn ${turn}" ${turn === chance.best ? 'class="big" data-first' : ''}>${turn}</button>`).join('')}</div>` : '';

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
  `<div class="folk">${crew.map(({ kind, hp, most, uses = [] }) => `<span role="img" aria-label="${[`${CREW[kind].name}: ${hp} of ${most} health`, ...uses.map(({ attack, left, most: all }) => `${ATTACKS[attack].name} ${left} of ${all}`)].join(', ')}"><img src="${portrait(kind)}" alt=""><i class="${hp * 2 <= most ? 'low' : ''}"><b style="width:${Math.round((hp / most) * 100)}%"></b></i><em>${hp}</em>${uses.length > 0 ? `<small>${uses.map(({ attack, left, most: all }) => `<u class="${left === 0 ? 'out' : ''}">${attackIcon(attack)}${left}/${all}</u>`).join('')}</small>` : ''}</span>`).join('')}</div>`;

/** After a side mission the chart stays where one was: another side mission next to it, if one is open. Otherwise the story decides. */
export const beside = (campaign: Campaign, mission: Mission): string | null => {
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
  fates.length > 0 ? `<ul class="fell">${fates.map(({ kind, turn, how }) => `<li><b>${CREW[kind].name}</b> turn ${turn}${how ? `: ${how}` : ''}</li>`).join('')}</ul>` : '';

export const LEVELS: Record<Difficulty, { name: string; text: string }> = {
  calm: { name: 'Calm', text: 'More health, everyone rests between missions, three turns can be taken back.' },
  steady: { name: 'Steady', text: 'The way the game was made. One turn can be taken back.' },
  grim: { name: 'Grim', text: 'Tougher creatures, and more of them. Whoever has acted can only walk 1 more cell. No turn can be taken back.' },
};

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

  constructor(parent: HTMLElement, private readonly sound: (name: string) => void) {
    this.root = document.createElement('div');
    this.root.className = 'screens';
    parent.append(this.root);
    this.root.addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('button:not(:disabled)')) this.sound('tap');
    });
  }

  close(): void {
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
    this.set({ theme: 'cover', dawn, dry: dawn && nextMission(campaign!) !== undefined, crew: order.filter((kind) => (campaign ? campaign.crew[kind] : kind === 'mara' || kind === 'rook')) });
  }

  /** Puts a drawn place behind the pages that follow. */
  private set(where?: Where): void {
    const before = this.root.querySelector<HTMLElement>('.scene');
    const key = where ? [where.theme, where.dawn ? 'dawn' : where.weather ?? 'calm', where.dark ? 'dark' : '', where.dry ? 'dry' : '', where.done ? 'done' : '', ...(where.crew ?? [])].join(' ') : '';
    this.where = where;
    if (before?.dataset.place === key) return;
    before?.remove();
    if (!where) return;
    const scene = document.createElement('div');
    scene.className = `scene${where.dawn ? ' dawn' : ''}${where.dark ? ' dark' : ''}`;
    scene.dataset.place = key;
    this.wide = window.innerWidth > window.innerHeight;
    scene.innerHTML = place(where.theme, this.wide, where);
    this.root.prepend(scene);
  }

  private show(name: string, html: string, actions: Record<string, unknown>, retreat = actions.back): HTMLElement {
    window.clearInterval(this.chatter);
    this.retreat = typeof retreat === 'function' ? () => void retreat() : null;
    this.root.className = `screens open ${name}`;
    // The place behind a page stays from one page to the next, for as long as people are there.
    if (name.startsWith('film')) this.root.querySelector('.scene')?.remove();
    this.root.querySelector('.page')?.remove();
    const page = document.createElement('section');
    page.className = 'page';
    page.innerHTML = html;
    this.root.append(page);
    page.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-go]');
      const action = button && !button.disabled ? actions[button.dataset.go!] : undefined;
      if (typeof action === 'function') action(button!.dataset.value ?? '');
    });
    (page.querySelector<HTMLElement>('[data-first]') ?? page.querySelector('button'))?.focus({ preventScroll: true });
    return page;
  }

  title(campaign: Campaign | null, kept: { mission: Interrupted | null; watch: Interrupted | null; today: number | null }, actions: { go: () => void; fresh: () => void; settings: () => void; watch: () => void }): void {
    const next = campaign ? nextMission(campaign) : undefined;
    const where = kept.mission ? `${missionById(kept.mission.mission ?? '')?.name ?? ''}, turn ${kept.mission.battle.turn}` : next ? next.name : `${Object.values(campaign?.stars ?? {}).reduce((sum, stars) => sum + stars, 0)} of ${ALL_MISSIONS.length * 3} stars`;
    const lit = lampBurns(campaign);
    const lead = !lit ? 'The light on Varn Skerry has gone out.' : next ? 'The light is burning. The sea has gone out.' : 'The light on Varn Skerry is burning.';
    this.cover(campaign);
    this.show(lit ? 'title dawn' : 'title', `
      <h1>Saltlight</h1>
      <p class="lead">${lead}</p>
      ${campaign && forgetful() ? '<p class="warn">Put the game on the home screen, or Safari may forget it.</p>' : ''}
      <div class="stack">
        ${campaign ? `<button type="button" class="big" data-go="go" data-first>Continue<small>${where}</small></button>` : ''}
        <button type="button" class="${campaign ? '' : 'big'}" data-go="fresh">New game</button>
        ${campaign?.stars.toll !== undefined ? `<button type="button" data-go="watch">Night watch<small>${kept.watch ? `Go on, turn ${kept.watch.battle.turn}` : kept.today !== null ? `Tonight: ${kept.today} ${kept.today === 1 ? 'turn' : 'turns'}` : 'A new place every night'}</small></button>` : ''}
        <button type="button" data-go="settings">Settings</button>
      </div>`, actions);
  }

  /** The watch of the day, and the one with a random place. */
  watches(state: { tonight: Daily; kept: Interrupted | null; today: number | null; streak: number; record: number; other: Interrupted | null; best: number }, actions: { tonight: () => void; other: () => void; back: () => void }): void {
    const { tonight, kept, today, streak, record, other, best } = state;
    const turns = (count: number): string => `${count} ${count === 1 ? 'turn' : 'turns'}`;
    const date = new Date(`${tonight.day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    const marks = [today !== null ? `Tonight: ${turns(today)}` : '', record > 0 ? `Longest: ${turns(record)}` : '', streak > 1 ? `${streak} nights in a row` : ''].filter(Boolean);
    // Tonight's place, as it will be there.
    this.set({ theme: tonight.place.theme });
    this.show('choice watches', `
      <h2>Night watch</h2>
      <section class="card tonight"><b>${PLACES[tonight.place.theme]}</b><small>${date}. The same place and the same tools for everybody.</small>
        <ul>${tonight.gifts.map(({ who, name, text }) => `<li><img src="${portrait(who)}" alt=""><span><b>${CREW[who].name}</b> ${name}<small>${text}</small></span></li>`).join('')}</ul>
        ${marks.length > 0 ? `<p class="marks">${marks.join(' · ')}</p>` : ''}
        <button type="button" class="yes" data-go="tonight" data-first>${kept ? `Go on, turn ${kept.battle.turn}` : today !== null ? 'Again' : 'Take the watch'}</button></section>
      <div class="stack"><button type="button" data-go="other">Another place<small>${other ? `Go on, turn ${other.battle.turn}` : best > 0 ? `Best: ${turns(best)}` : 'With your own crew'}</small></button>
      <button type="button" data-go="back">Back</button></div>`, actions);
  }

  difficulty(old: Campaign | null, actions: { pick: (difficulty: Difficulty) => void; back: () => void }): void {
    this.show('choice levels', `
      <h2>How dark is the night?</h2>
      ${old ? '<p class="warn">A new game replaces the one you have.</p>' : ''}
      <div class="stack">${Object.entries(LEVELS).map(([id, { name, text }]) => `<button type="button" class="card" data-go="pick" data-value="${id}" ${id === 'steady' ? 'data-first' : ''}><b>${name}</b><small>${text}</small></button>`).join('')}
      <button type="button" data-go="back">Back</button></div>`, {
      // Hours of play are not lost to one tap.
      pick: (value: string) => (old && Object.keys(old.stars).length > 0 ? this.replace(old, () => actions.pick(value as Difficulty), actions.back) : actions.pick(value as Difficulty)),
      back: actions.back,
    });
  }

  private replace(old: Campaign, go: () => void, back: () => void): void {
    const stars = Object.values(old.stars).reduce((sum, one) => sum + one, 0);
    const done = STORY.filter(({ id }) => old.stars[id] !== undefined).length;
    this.show('choice', `
      <h2>Start again?</h2>
      <p class="lead">The game you have will be gone: ${done === STORY.length ? 'the whole story' : done === 1 ? 'one mission' : `${done} missions`}, ${stars} ${stars === 1 ? 'star' : 'stars'} and everything from the camp.</p>
      <div class="stack"><button type="button" class="big" data-go="back" data-first>Keep my game</button><button type="button" data-go="go">Start again</button></div>`, { go, back });
  }

  /** The same choice in the middle of a game. */
  level(campaign: Campaign, actions: { pick: (difficulty: Difficulty) => void; back: () => void }): void {
    this.show('choice levels', `
      <h2>How dark is the night?</h2>
      <p>From the next mission on. Everything you have won and bought stays. Stars won on Grim shine cold, and the first win there brings 2 salvage, also in a mission you have won before.</p>
      <div class="stack">${Object.entries(LEVELS).map(([id, { name, text }]) => `<button type="button" class="card" data-go="pick" data-value="${id}" aria-pressed="${id === campaign.difficulty}" ${id === campaign.difficulty ? 'data-first' : ''}><b>${name}</b><small>${text}</small></button>`).join('')}
      <button type="button" data-go="back">Back</button></div>`, { pick: (value: string) => actions.pick(value as Difficulty), back: actions.back });
  }

  /** After the last film: what is still there to do. */
  left(campaign: Campaign, tricks: number, actions: { chart: () => void; side: () => void; notes: () => void; grim: () => void; watch: () => void; back: () => void }): void {
    const total = Object.values(campaign.stars).reduce((sum, stars) => sum + stars, 0);
    const unseen = ALL_MISSIONS.filter(({ id }) => campaign.stars[id] === undefined).length;
    const cold = campaign.grim.length;
    const line = (go: string, text: string, more: string): string => `<button type="button" data-go="${go}">${text}<small>${more}</small></button>`;
    this.cover(campaign);
    this.show('choice menu left', `
      <h2>The light is burning</h2>
      <p>The story is over. The island is still there.</p>
      <div class="stack"><button type="button" class="big" data-go="back" data-first>Good night</button>
      ${unseen > 0 ? line('side', `${unseen} ${unseen === 1 ? 'place' : 'places'} nobody has been to`, 'Show me') : ''}
      ${total < ALL_MISSIONS.length * 3 ? line('chart', `${total} of ${ALL_MISSIONS.length * 3} stars`, 'Chart') : ''}
      ${tricks < FEAT_IDS.length ? line('notes', `${tricks} of ${FEAT_IDS.length} tricks`, 'Notes') : ''}
      ${cold < ALL_MISSIONS.length ? line('grim', `Won on Grim: ${cold} of ${ALL_MISSIONS.length}`, 'Begin') : ''}
      ${line('watch', 'Night watch', 'A new place every night')}</div>`, actions);
  }

  chart(campaign: Campaign, actions: { play: (mission: Mission) => void; camp: () => void; notes: () => void; back: () => void }, far?: boolean): void {
    this.cover(campaign);
    const next = nextMission(campaign);
    const picked = this.picked === null ? undefined : missionById(this.picked);
    // When the story is over: a place nobody has been to, if there is one.
    const start = picked && isOpen(campaign, picked) ? picked : next ?? ALL_MISSIONS.find(({ id }) => campaign.stars[id] === undefined) ?? STORY.at(-1)!;
    const cold = (id: string): string => (campaign.grim.includes(id) ? ', won on Grim' : '');
    const shine = (id: string): string => (cold(id) ? ' class="cold"' : '');
    // Two charts: the island, and what the sea left behind.
    const out = [...EBB_MISSIONS, ...EBB_ASIDE].includes(start);
    const ebb = far ?? out;
    const missions = ebb ? EBB_MISSIONS : MISSIONS;
    const total = Object.values(campaign.stars).reduce((sum, stars) => sum + stars, 0);
    const page = this.show('chart', `
      <header><button type="button" class="round" data-go="back" aria-label="Title">${ICONS.undo}</button><h2>${ebb ? 'Sea bed' : 'Varn Skerry'}${campaign.difficulty === 'steady' ? '' : `<small class="${campaign.difficulty}">${LEVELS[campaign.difficulty].name}</small>`}</h2>
      <span class="purse">${ICONS.star}${total}<span class="gap"></span>${ICONS.salvage}${campaign.salvage}</span></header>
      <div class="sheet"><div class="isle">
        ${ebb ? seabed(campaign) : island(campaign)}
        ${missions.map((mission) => {
          const stars = campaign.stars[mission.id];
          const open = isOpen(campaign, mission);
          const number = STORY.indexOf(mission) + 1;
          return `<button type="button" class="spot ${stars !== undefined ? 'done' : ''} ${mission === next ? 'next' : ''}" style="left:${mission.spot[0]}%;top:${mission.spot[1]}%" data-go="pick" data-value="${mission.id}" ${open ? '' : 'disabled'} aria-label="${number}. ${mission.name}${stars !== undefined ? `, ${stars} of 3 stars${cold(mission.id)}` : open ? '' : ', closed'}"><span>${number}</span>${stars === undefined ? '' : `<i${shine(mission.id)}>${'★'.repeat(stars)}</i>`}</button>`;
        }).join('')}
        ${(ebb ? EBB_ASIDE : SIDE_MISSIONS).filter((mission) => isOpen(campaign, mission)).map((mission) => {
          const stars = campaign.stars[mission.id];
          return `<button type="button" class="spot aside ${stars !== undefined ? 'done' : ''}" style="left:${mission.spot[0]}%;top:${mission.spot[1]}%" data-go="pick" data-value="${mission.id}" aria-label="On the way: ${mission.name}${stars !== undefined ? `, ${stars} of 3 stars${cold(mission.id)}` : ''}"><span></span>${stars === undefined ? '' : `<i${shine(mission.id)}>${'★'.repeat(stars)}</i>`}</button>`;
        }).join('')}
        ${lampBurns(campaign) ? `<button type="button" class="leaf" data-go="leaf">${ebb ? 'Island' : 'Sea bed'}</button>` : ''}
      </div></div>
      <section class="card about" aria-live="polite"></section>
      <div class="pair"><button type="button" class="wide ${canSpend(campaign) ? 'glow' : ''}" data-go="camp">Camp<small></small></button><button type="button" class="wide" data-go="notes">Notes</button></div>`, {
      ...actions,
      leaf: () => {
        this.picked = null;
        this.chart(campaign, actions, !ebb);
      },
      pick: (id: string) => {
        this.picked = id;
        describe(missionById(id)!);
      },
      play: (id: string) => actions.play(missionById(id)!),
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
    const describe = (mission: Mission): void => {
      const hurt = mission.crew.filter((kind) => health(kind) && health(kind)!.hp * 2 <= health(kind)!.most);
      page.querySelector('[data-go=camp] small')!.textContent = hurt.length > 1 ? `${hurt.length} are hurt` : hurt[0] ? `${CREW[hurt[0]].name} is hurt` : canSpend(campaign) ? 'Salvage to spend' : '';
      const stars = campaign.stars[mission.id] ?? 0;
      page.querySelectorAll('.spot').forEach((spot) => spot.classList.toggle('chosen', (spot as HTMLElement).dataset.value === mission.id));
      about.innerHTML = `<div><b>${mission.name}</b><small>${mission.opens && campaign.stars[mission.id] === undefined ? `<i class="aside">Extra: up to ${mission.map.join('').split('$').length + 3} salvage</i>` : ''}${campaign.difficulty === 'grim' && !campaign.grim?.includes(mission.id) ? '<i class="aside cold">Grim: +2 salvage</i>' : ''}${mission.goalText} · nobody falls · ${mission.par ? `within ${mission.par} turns` : 'every chest'}</small><span class="line"><span class="stars${campaign.grim?.includes(mission.id) ? ' cold' : ''}" role="img" aria-label="${stars} of 3 stars${cold(mission.id)}">${[0, 1, 2].map((i) => `<i class="${i < stars ? 'on' : ''}">${ICONS.star}</i>`).join('')}</span>
        <span class="goes" role="img" aria-label="Goes: ${mission.crew.map((kind) => CREW[kind].name).join(', ')}${hurt.length > 0 ? `. Hurt: ${hurt.map((kind) => `${CREW[kind].name}, ${health(kind)!.hp} of ${health(kind)!.most} health`).join('; ')}` : ''}">${mission.crew.map((kind) => `<span><img src="${portrait(kind)}" alt="">${bar(kind)}</span>`).join('')}</span></span></div>
        <button type="button" class="yes" data-go="play" data-value="${mission.id}">${campaign.stars[mission.id] === undefined ? 'Go' : 'Again'}</button>`;
    };
    // On the other chart: the next mission there, or the last one that can be played.
    describe(out === ebb ? start : missions.filter((mission) => isOpen(campaign, mission)).at(-1)!);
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
        <button type="button" class="skip" data-go="skip">Skip</button>
        <button type="button" class="say ${right ? 'right' : ''}" data-go="next" data-first>
          ${who ? `<img src="${drawn(who, 'still', false, feeling)}" alt=""><b>${CREW[who].name}<small>${CREW[who].role}</small></b>` : ''}
          ${other ? `<img class="other" src="${drawn(other.who, 'still', false, other.feeling)}" alt="">` : ''}
          <span class="text">${text}</span><span class="more" aria-hidden="true">${i + 1 < lines.length ? '▾' : '●'}</span>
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
      const open = letter !== undefined && /[a-z]/i.test(letter) && i % 3 !== 0;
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
      this.show('film', `${frame(shot, window.innerWidth > window.innerHeight)}<button type="button" class="tell" data-go="next" data-first><span>${shot.text}<i aria-hidden="true">${i + 1 < shots.length ? '▾' : '●'}</i></span></button>
        <button type="button" class="skip" data-go="skip">Skip</button>`, { next, skip, back });
      if (shot.sound) this.sound(shot.sound);
    };
    draw(0);
  }

  /** All there was to see and hear around a mission, one after the other. */
  private retell(mission: Mission, done: () => void): void {
    const { films, goal, crew, theme, weather } = mission;
    // A film says what the lines without a speaker say otherwise.
    const spoken = (lines: readonly Line[], shown: unknown): readonly Line[] => (shown ? lines.filter(([who]) => who !== null) : lines);
    const after = (): void => {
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
    this.show('film meet', `${draw((this.wide = window.innerWidth > window.innerHeight))}<button type="button" class="tell" data-go="next" data-first><span><strong>${FOES[kind].name}</strong>${text}<i aria-hidden="true">●</i></span></button>`, { next: done, back });
    this.redraw = draw;
    this.sound(sound);
  }

  /** The phone was turned: a film shows another part of its picture and goes on. */
  resize(w: number, h: number): void {
    const scene = this.root.querySelector('.scene');
    if (scene && this.where && w > h !== this.wide) {
      this.wide = w > h;
      scene.innerHTML = place(this.where.theme, this.wide, this.where);
    } else if (this.root.classList.contains('meet')) {
      if (w > h !== this.wide) this.root.querySelector('svg')!.outerHTML = this.redraw!((this.wide = w > h));
    } else if (this.root.classList.contains('film')) this.root.querySelector('svg')?.setAttribute('viewBox', viewOf(w > h));
  }

  /** Whatever was got during this visit can be given back until somebody leaves the camp. */
  camp(campaign: Campaign, actions: { change: (campaign: Campaign) => void; back: () => void }, who: CrewKind = 'mara', glad = false, got: readonly string[] = []): void {
    const people = CREW_KINDS.filter((kind) => campaign.crew[kind]);
    const one = campaign.crew[who]!;
    const most = maxHp(campaign, who);
    const hp = healthOf(campaign, who);
    // What can be had now comes first. What they have already takes one line at the end.
    const own = UPGRADES.filter((upgrade) => upgrade.who === who);
    const owned = own.filter(({ id }) => one.upgrades.includes(id) && !got.includes(id));
    const rank = (upgrade: Upgrade): number => (got.includes(upgrade.id) || isOffered(campaign, upgrade) ? 0 : 1);
    const list = own.filter((upgrade) => !owned.includes(upgrade)).sort((a, b) => rank(a) - rank(b));
    // The mission chosen on the chart, or else the next one.
    const ahead = (this.picked === null ? undefined : missionById(this.picked)) ?? nextMission(campaign);
    this.set({ theme: 'camp' });
    this.show('camp', `
      <header><button type="button" class="round" data-go="back" aria-label="Back to the chart">${ICONS.undo}</button><h2>Camp</h2><span class="purse">${ICONS.salvage}${campaign.salvage}</span></header>
      <nav class="people">${people.map((kind) => {
        return `<button type="button" data-go="who" data-value="${kind}" class="${kind === who ? 'chosen' : ''}" aria-pressed="${kind === who}"><img src="${portrait(kind)}" alt=""><b>${CREW[kind].name}</b><span class="bar"><i style="width:${(healthOf(campaign, kind) / maxHp(campaign, kind)) * 100}%"></i></span></button>`;
      }).join('')}</nav>
      <div class="card health"><img src="${standing(who, glad)}" alt=""><div><b>${CREW[who].name}, ${CREW[who].role.toLowerCase()}</b><small>${hp} of ${most} health${ahead ? (ahead.crew.includes(who) ? ' · goes next' : ' · stays at home next') : ''}</small></div>
        <button type="button" class="yes" data-go="treat" ${hp >= most || campaign.salvage < TREAT_COST ? 'disabled' : ''}>${hp >= most ? 'Healthy' : `Treat ${ICONS.salvage}${TREAT_COST}`}</button></div>
      <div class="list">${list.map((upgrade) => {
        const has = one.upgrades.includes(upgrade.id);
        const icon = upgrade.learns ?? upgrade.mod?.[0];
        return `<div class="card">${icon ? attackIcon(icon) : upgrade.hp ? ICONS.patch : ICONS.star}<div><b>${upgrade.name}</b><small>${upgrade.text}${!has && upgrade.needs && !one.upgrades.includes(upgrade.needs) ? `. Needs ${UPGRADES.find(({ id }) => id === upgrade.needs)!.name}` : ''}</small></div>
          ${has ? `<button type="button" class="yes giveback" data-go="undo" data-value="${upgrade.id}" aria-label="Give ${upgrade.name} back">Undo</button></div>` : `<button type="button" class="yes" data-go="buy" data-value="${upgrade.id}" aria-label="Get ${upgrade.name} for ${upgrade.cost}" ${!isOffered(campaign, upgrade) || campaign.salvage < upgrade.cost ? 'disabled' : ''}>${ICONS.salvage}${upgrade.cost}</button></div>`}`;
      }).join('')}${owned.length > 0 ? `<ul class="owned" aria-label="${CREW[who].name} has">${owned.map((upgrade) => `<li><details name="owned"><summary>${upgrade.learns || upgrade.mod ? attackIcon(upgrade.learns ?? upgrade.mod![0]) : upgrade.hp ? ICONS.patch : ICONS.star}${upgrade.name}</summary>${upgrade.text}</details></li>`).join('')}</ul>` : ''}</div>`, {
      back: actions.back,
      who: (kind: string) => this.camp(campaign, actions, kind as CrewKind, false, got),
      treat: () => {
        const after = treat(campaign, who);
        actions.change(after);
        this.camp(after, actions, who, true, got);
      },
      buy: (id: string) => {
        const after = buy(campaign, id);
        this.sound('buy');
        actions.change(after);
        this.camp(after, actions, who, true, [...got, id]);
      },
      undo: (id: string) => {
        const after = giveBack(campaign, id);
        actions.change(after);
        this.camp(after, actions, who, false, got.filter((one) => Object.values(after.crew).some(({ upgrades }) => upgrades.includes(one))));
      },
    });
  }

  /** What is known about the creatures, and everything that has been said so far. */
  notes(campaign: Campaign, actions: { back: () => void }, feats: readonly FeatId[]): void {
    this.cover(campaign);
    const known = FOE_KINDS.filter((kind) => campaign.met.includes(kind));
    const card = (kind: FoeKind): string => {
      const { name, text, hp, move, attacks, boss } = FOES[kind];
      // On Grim they are stronger, and these pages have to agree with the board.
      const [more, harder] = campaign.difficulty === 'grim' ? [boss ? GRIM.boss : GRIM.hp, GRIM.damage] : [0, 0];
      const [who, note] = NOTES[kind];
      const hits = attacks.map((id) => `${ATTACKS[id].name} ${ATTACKS[id].damage + harder}`).join(', ');
      return `<li><img src="${portrait(kind)}" alt=""><div><b>${name}</b><small>${hp + more} health · ${move > 0 ? `moves ${move}` : 'does not move'}${hits ? ` · ${hits}` : ''}</small><p>${text}</p><q>${note}</q> <cite>${CREW[who].name}</cite></div></li>`;
    };
    const told = ALL_MISSIONS.filter(({ id }) => campaign.stars[id] !== undefined);
    const page = this.show('notes', `
      <header><button type="button" class="round" data-go="back" aria-label="Back to the chart">${ICONS.undo}</button><h2>Notes</h2><span class="purse">${known.length} of ${FOE_KINDS.length} creatures</span></header>
      <div class="paper"><h3>What comes up at night</h3>
      ${known.length > 0 ? `<ul>${known.map(card).join('')}</ul>` : '<p>Nothing yet. That will change.</p>'}
      ${known.length < FOE_KINDS.length ? `<p class="blank">${FOE_KINDS.length - known.length} more ${FOE_KINDS.length - known.length === 1 ? 'page is' : 'pages are'} still empty.</p>` : ''}
      <h3>Tricks</h3><ul class="tricks" aria-label="${feats.length} of ${FEAT_IDS.length} done">${FEAT_IDS.map((id) => `<li class="${feats.includes(id) ? 'has' : ''}">${ICONS.star}<div><b>${FEATS[id].name}</b><small>${FEATS[id].text}${feats.includes(id) ? ' Done.' : ''}</small></div></li>`).join('')}</ul>
      ${told.length > 0 ? `<h3>What was said</h3><div class="told">${told.map(({ id, name }) => `<button type="button" data-go="tell" data-value="${id}">${name}</button>`).join('')}</div>` : ''}</div>`, {
      ...actions,
      tell: (id: string) => {
        const mission = missionById(id)!;
        const far = page.scrollTop;
        this.retell(mission, () => {
          this.notes(campaign, actions, feats);
          this.root.querySelector('.page')!.scrollTop = far;
        });
      },
    });
  }

  /** Everybody who was there, with the face that fits. */
  private cast(crew: readonly CrewKind[], face: (kind: CrewKind) => Feeling): string {
    return `<div class="cast" aria-hidden="true">${crew.map((kind) => `<img src="${drawn(kind, 'still', false, face(kind))}" alt="" class="${face(kind)}">`).join('')}</div>`;
  }

  /** The chart will open on this mission. */
  point(id: string): void {
    this.picked = id;
  }

  won(campaign: Campaign, mission: Mission, reward: Reward, rest: string | null, fallen: readonly CrewKind[], actions: { go: () => void }, where?: Where): void {
    this.set(where);
    this.picked = beside(campaign, mission);
    const line = (good: boolean, text: string): string => `<li class="${good ? 'good' : ''}">${ICONS.star}<span>${text}</span></li>`;
    this.show('result won', `
      ${this.cast(mission.crew, (kind) => (fallen.includes(kind) ? 'worried' : 'glad'))}<div class="slip">
      <h2>${mission.name}</h2>
      <ul class="earned">${line(true, mission.goalText)}${line(reward.nobodyFell, 'Nobody fell')}${line(reward.extra, mission.par ? `Within ${mission.par} turns` : 'Every chest opened')}</ul>
      <p class="purse">${ICONS.salvage} +${reward.salvage} salvage${reward.parts.length > 1 ? `<small>${reward.parts.map(([name, amount]) => `${name} ${amount}`).join(' · ')}</small>` : ''}</p>${rest === null ? '' : `<p class="rest">${rest}</p>`}
      <div class="stack"><button type="button" class="big" data-go="go" data-first>Go on</button></div></div>`, actions);
  }

  lost(reason: string, crew: readonly CrewKind[], fates: readonly Fate[], actions: { rewind: Chance | 'spent' | undefined; again: () => void; back: () => void }, where?: Where): void {
    this.set(where && { ...where, dark: true });
    this.show('result lost', `
      ${this.cast(crew, (kind) => (kind === 'mara' || kind === 'hessel' ? 'worried' : 'surprised'))}<div class="slip">
      <h2>The dark closes in</h2><p class="lead">${reason}</p>${fellTo(fates)}
      <div class="stack">${wayBack(actions.rewind)}<button type="button" ${typeof actions.rewind === 'object' ? '' : 'class="big" data-first'} data-go="again">Try again</button><button type="button" data-go="back">Leave</button></div></div>`, { ...actions, rewind: goBack(actions.rewind) }, null);
  }

  /** A quiet hour of the night watch. One has to choose. */
  gifts(gifts: readonly GiftId[], crew: readonly Folk[], actions: { take: (gift: GiftId) => void }): void {
    this.show('choice levels gifts', `
      <section class="slip"><h2>A quiet hour</h2>
      <p>Nothing came up this time. That leaves time for one thing.</p>
      ${folk(crew)}</section>
      <div class="stack">${gifts.map((id, i) => `<button type="button" class="card" data-go="take" data-value="${id}" ${i === 0 ? 'data-first' : ''}><b>${GIFTS[id].name}</b><small>${GIFTS[id].text}</small></button>`).join('')}</div>`, { take: (id: string) => actions.take(id as GiftId) }, null);
  }

  watched(turns: number, beaten: number, best: boolean, crew: readonly CrewKind[], fates: readonly Fate[], actions: { rewind: Chance | 'spent' | undefined; again: () => void; back: () => void; share: () => Promise<string> }, where: Where & { tonight: boolean }): void {
    const { tonight } = where;
    this.set({ ...where, dark: !best });
    const page = this.show('result watched', `
      ${this.cast(crew, () => (best ? 'glad' : 'worried'))}<div class="slip">
      <h2>${!best ? 'The watch is over' : tonight ? 'Your best tonight' : 'Your longest watch'}</h2><p class="lead">You held for <b>${turns}</b> ${turns === 1 ? 'turn' : 'turns'}${beaten > 0 ? ` and beat <b>${beaten}</b> ${beaten === 1 ? 'creature' : 'creatures'}` : ''}.</p>${fellTo(fates)}
      <div class="stack">${wayBack(actions.rewind)}<button type="button" ${typeof actions.rewind === 'object' ? '' : 'class="big" data-first'} data-go="again">${tonight ? 'Try again' : 'Another place'}</button><button type="button" data-go="share">Tell somebody</button><button type="button" data-go="back">Leave</button></div></div>`, {
      ...actions, rewind: goBack(actions.rewind),
      share: () => void actions.share().then((how) => {
        if (how === 'copied') page.querySelector('[data-go=share]')!.innerHTML = 'Tell somebody<small role="status">Copied</small>';
      }),
    }, null);
  }

  pause(settings: Settings, actions: { go: () => void; again: () => void; leave: () => void; change: (settings: Settings) => void }): void {
    this.show('choice menu', `
      <h2>Paused</h2>
      <div class="stack"><button type="button" class="big" data-go="go" data-first>Continue</button>${this.switches(settings)}
      <button type="button" data-go="help">How to play</button><button type="button" data-go="again">Start this mission again</button><button type="button" data-go="leave">Leave</button></div>`, {
      ...actions, ...this.toggles(settings, actions.change, (changed) => this.pause(changed, actions)), help: () => this.help(() => this.pause(settings, actions)),
    }, actions.go);
  }

  settings(settings: Settings, actions: { change: (settings: Settings) => void; back: () => void; luggage: Moving; level?: { now: Difficulty; open: () => void } }): void {
    this.show('choice menu', `
      <h2>Settings</h2>
      <div class="stack">${this.switches(settings)}${actions.level ? `<button type="button" data-go="level">How dark is the night?<small>${LEVELS[actions.level.now].name}</small></button>` : ''}<button type="button" data-go="help">How to play</button><button type="button" data-go="move">Move the game<small>To another device</small></button><button type="button" data-go="back">Back</button></div>`, {
      ...actions, ...this.toggles(settings, actions.change, (changed) => this.settings(changed, actions)), level: actions.level?.open, move: () => this.move(actions.luggage, () => this.settings(settings, actions)), help: () => this.help(() => this.settings(settings, actions)),
    });
  }

  /** The whole game as a line of text, out and in. */
  private move({ code, use, copy }: Moving, back: () => void): void {
    const page = this.show('choice move', `
      <h2>Move the game</h2>
      <p class="lead">The game is kept in this browser and nowhere else. Its code can be sent to another device, or kept somewhere safe.</p>
      ${forgetful() ? '<p class="warn">Safari forgets games that were not opened for a week. Put this one on the home screen, or keep its code.</p>' : ''}
      <div class="stack">${code ? '<button type="button" class="big" data-go="copy" data-first>Copy the code<small role="status"></small></button>' : ''}
      <label class="card">A code from another device<textarea rows="3" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></label>
      <p class="warn" role="alert" hidden></p>
      <button type="button" data-go="use">Use this code${code ? '<small>Replaces the game here</small>' : ''}</button><button type="button" data-go="back">Back</button></div>`, {
      back,
      copy: () => void copy(code!).then((done) => {
        page.querySelector('[data-go=copy] small')!.textContent = done ? 'Copied' : 'Copy it from the box below';
        if (!done) page.querySelector('textarea')!.value = code!;
      }),
      use: () => {
        if (use(page.querySelector('textarea')!.value)) return;
        const wrong = page.querySelector<HTMLElement>('[role=alert]')!;
        wrong.hidden = false;
        wrong.textContent = 'This is not a whole code. It begins with SALT1 and is one long word.';
      },
    });
  }

  private switches(settings: Settings): string {
    const names = { low: 'Fast', medium: 'Balanced', high: 'Best' };
    return `<button type="button" data-go="sound" aria-pressed="${settings.sound}">Sound<small>${settings.sound ? 'On' : 'Off'}</small></button>
      <button type="button" data-go="music" aria-pressed="${settings.music}">Music<small>${settings.music ? 'On' : 'Off'}</small></button>
      <button type="button" data-go="quality">Picture<small>${names[settings.quality]}</small></button>`;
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

  help(back: () => void): void {
    this.show('choice help', `
      <h2>How to play</h2>
      <dl>
        <dt>Each turn</dt><dd>Everyone can move once and act once, in any order. Then the creatures do what they showed.</dd>
        <dt>Red, hatched cells</dt><dd>These will be hit. <span class="mark" style="background:#ff6a50;color:#1c0905">2</span> above a creature is how hard it hits, <span class="mark" style="background:#fff;color:#a51f0c">−2</span> above a person what they would lose, <span class="mark" style="background:#8df0a4;color:#0b3316">−2</span> a creature hit by its own side. A grey, crossed out number will hit nobody. Move away, or push the creature.</dd>
        <dt>Red crosses</dt><dd>A Gaff goes after one person. On the blue cells with a cross it still hits them. Get far enough away, or behind something.</dd>
        <dt>Something to guard</dt><dd>A bell, an engine or a stove cannot step aside, and when it breaks the mission is lost. Push, drag or strike whoever aims at it. Your own attacks do it no harm, explosions do.</dd>
        <dt>Portraits</dt><dd>The blue dot: can still walk. The yellow square: can still act. The number on a skill: uses left in this mission.</dd>
        <dt>Taking back</dt><dd>The arrow undoes steps. The clock takes back a whole turn, as often as its number says. After a defeat you choose which turn.</dd>
        <dt>Light</dt><dd>In the dark creatures have a hard crust <span class="mark" style="background:#1c3a4a;color:#a9dcff">½</span> and take half damage. Lamps, flares, fire and your own lanterns break it. Stand next to a dark lamp and tap it to light it. An attack on its cell can put it out.</dd>
        <dt>Push and pull</dt><dd>Water drowns creatures and salt spikes deal 2, except to those that fly. So do crystals: when a lamp or a flare makes them shine, they pass the light on, and creatures next to them lose 1. A collision costs both sides 1. A rising sea takes 2 health from people and throws them where the arrow points.</dd>
        <dt>Brine</dt><dd>The arc welder runs through green pools to everyone inside, friends too.</dd>
        <dt>Purple rings</dt><dd>Something comes up here when the turn ends. Stand on it to keep it down, at the cost of 1 health.</dd>
        <dt>Creatures</dt><dd>Tap one that is out of reach to read about it and to see how far it can walk.</dd>
        <dt class="keys">Keyboard</dt><dd class="keys">1–4 people, arrows and Space cells, Q W E attacks, Enter confirms or ends the turn, U undoes.</dd>
        <dt>Chests</dt><dd>Walk onto one to open it: salvage for the camp, and one spent use back for every skill.</dd>
        <dt>Stars</dt><dd>One for the goal, one if nobody falls, one for opening every chest or for being quick. The chart says which. When no creature is left to beat, the crew opens the chests it can walk to. Stars won on Grim shine cold.</dd>
        <dt>Level</dt><dd>Too easy or too hard? Settings, How dark is the night. It counts from the next mission on, and nothing is lost.</dd>
        <dt>Night watch</dt><dd>It never ends well, but it can end late. After every fifth turn nothing comes up, and you choose one of three things.</dd>
      </dl>
      <div class="stack"><button type="button" class="big" data-go="back" data-first>Got it</button></div>`, { back });
  }
}
