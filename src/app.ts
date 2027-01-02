import { Random } from './core/random';
import { MOODS, type Mood } from './audio/music';
import { Sound } from './audio/sound';
import { changeLevel, changeLevelAmidBattle, crewFor, see, easier, daresOf, fighter, finish, hasDared, DARKER, harder, isBegun, lampBurns, lose, unlose, maxHp, newCampaign, seaIsOut, smooth, wayTo, type Campaign, type Reward } from './game/campaign';
import { listed, OTHER, t } from './core/lang';
import { createDaily, dayOf, streakOn, type DailyRecord } from './game/daily';
import { awayLong, dayNumber } from './game/recap';
import { held, joinDaily, reckonDaily, reckonWatch, toBeat } from './game/records';
import { byChance, dareNow, drift, sent, taken, tipsWith } from './game/dares';
import { witness } from './game/deeds';
import { feats, remember } from './game/feats';
import { gather, mourn } from './game/fireside';
import { helped, helpsIn, helpsThere, tipsAfter } from './game/helps';
import { endingOf, hindsight, seaWon } from './game/hindsight';
import { adviceOn, meaning, type Advice } from './game/advice';
import { attackOf, wardOf } from './game/board';
import { faded } from './game/met';
import { ATTACKS } from './game/attacks';
import { CREW, CREW_KINDS, FOE_KINDS, FOES, WARDS, type CrewKind, type FoeKind } from './game/kinds';
import { ALL_MISSIONS, EBB_ASIDE, EBB_MISSIONS, MISSIONS, STORY, missionById, type Line, type Mission } from './game/missions';
import { isKnown, nextRiddle, riddleBattle, riddleCrew, RIDDLES, type Riddle } from './game/riddles';
import { hasToday, isSolved, joinToday, keepToday, riddleOf, trusted } from './game/today';
import { createBattle } from './game/setup';
import { stood } from './stood';
import { createWatch } from './game/watch';
import type { Battle } from './game/state';
import { due, Pace } from './pace';
import { fates, LESSONS } from './lessons';
import { Play, type PlayOptions, type Tried } from './play';
import { PALETTES, type Theme } from './render/themes';
import { shared } from './render/materials';
import { Stage, type Quality } from './render/stage';
import { Awake } from './awake';
import { boast, boastRiddle, boastSea, share } from './share';
import { allSaved, load, loadBattle, loadDefeat, loadFeats, loadDaily, loadRiddles, loadSaid, loadToday, loadTries, replaceAll, saveToday, saveTries, readRiddles, saveRiddles, saveSaid, moveOldWatch, save, saveBattle, saveFeats, loadUnpraised, saveUnpraised, saveLanguage, saveDaily, type BattleKind, type Interrupted, type Settings } from './store';
import { meetingOf } from './ui/meetings';
import { bringsDawn, endsChapter, pictured, Screens, whereOf, type Chance, type Moving } from './ui/screens';
import { arrival, pack, settle, unpack, type Luggage } from './travel';
import { byHand, install } from './install';
import { own, settleIn } from './size';
import { outdated } from './update';

const REWINDS = { calm: 3, steady: 1, grim: 0 } as const;

type Kept = Pick<Interrupted, 'rewinds' | 'turns' | 'undos' | 'beat'>;

interface Fight {
  kind: BattleKind | 'riddle';
  /** A mission, the date of a watch of the day, or null for any other watch. */
  mission: string | null;
  /** What is left of a battle that was begun before. */
  kept: Kept | undefined;
  /** Only for riddles. */
  riddle?: Tried;
  /** Nobody has won this before. */
  first?: boolean;
  opening?: { who: CrewKind; text: string } | null;
  advice?: Advice | null;
  shows?: PlayOptions['shows'];
  again: () => void;
  onDecided: (battle: Battle) => void;
  onEnd: (battle: Battle) => void;
}

/** From this turn on a battle that is left is worth a question. */
const LONG_ENOUGH = 2;

const mood = (battle: Battle, theme: Theme): Mood => (battle.units.some((unit) => unit.side === 'foe' && FOES[unit.kind as FoeKind].boss) ? 'boss' : MOODS[theme]);

/** The turn in which the last of the crew fell, or nothing when somebody was left, as in a watch that was ended. */
const fellIn = ({ units, turn }: Battle): number | undefined => (units.some(({ side }) => side === 'crew') ? undefined : turn);

/** The crew of a battle, those who fell as well. */
const wereThere = ({ units, fallen }: Battle): CrewKind[] => CREW_KINDS.filter((kind) => fallen.includes(kind) || units.some((unit) => unit.kind === kind));

export class App {
  play: Play | null = null;
  private readonly audio = new Sound();
  private campaign: Campaign | null;
  private settings: Settings;
  private feats = loadFeats();
  private unpraised = loadUnpraised();
  private riddles = loadRiddles();
  private today = loadToday();
  /** Tries of riddles since the page was opened. */
  private readonly tries = new Map<string, Tried>();
  private readonly said = loadSaid();
  private daily: DailyRecord | null = loadDaily();
  private readonly stage: Stage;
  private quality: Quality;
  private readonly screens: Screens;
  private paused = false;
  /** For how many seconds the board has been out of sight, behind a film or a talk. */
  private hidden = 0;
  /** A board that is built as soon as the talk in front of it is on the screen. */
  private ahead: { board: () => void; timer: number } | null = null;
  private fighting: BattleKind | 'riddle' = 'mission';
  /** The longest watch there was when the one that is going on began. */
  private beat = 0;
  private readonly awake = new Awake();
  private readonly pace = new Pace();
  private last = performance.now();
  /** When the screen was last touched, or a key pressed. */
  private touched = performance.now();
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly root: HTMLElement) {
    moveOldWatch();
    ({ campaign: this.campaign, settings: this.settings } = load());
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', t('The board'));
    root.append(canvas);
    settleIn(root);
    this.quality = this.settings.quality;
    this.stage = new Stage(canvas, this.quality);
    this.audio.set(this.settings.sound, this.settings.music);
    this.screens = new Screens(root, this.audio.play);
    window.addEventListener('resize', this.resize);
    // Phones may take the graphics card away from a page in the background. The battle is saved, so a fresh page brings all back.
    canvas.addEventListener('webglcontextlost', () => {
      const again = (): void => {
        if (!document.hidden) location.reload();
      };
      if (document.hidden) document.addEventListener('visibilitychange', again);
      else again();
    });
    canvas.addEventListener('pointerup', (event) => {
      if (event.isPrimary && !this.paused) this.play?.tap(own(event.clientX), own(event.clientY));
    });
    window.addEventListener('keydown', (event) => {
      this.touched = performance.now();
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || this.screens.open) return;
      // A focused button answers to Enter by itself.
      if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLButtonElement && event.target.matches(':focus-visible')) return;
      if (event.key === ' ' || event.key.startsWith('Arrow')) event.preventDefault();
      this.play?.key(event.key);
    });
    // Phones go back with a button or a swipe from the edge, which would leave the game in the middle of a battle.
    // An extra step in the history catches it. Browsers only count steps made after a touch.
    window.addEventListener('click', () => this.guard(), true);
    // A long press opens no menu of the browser.
    root.addEventListener('contextmenu', (event) => {
      // Where text goes in, the menu with "Paste" is needed.
      if (!(event.target instanceof HTMLTextAreaElement)) event.preventDefault();
    });
    window.addEventListener('popstate', () => {
      if (this.back()) this.guard();
      else history.back();
    });
    window.addEventListener('pointerdown', () => {
      this.touched = performance.now();
      if (this.play) this.awake.touch();
    }, true);
    this.title();
    requestAnimationFrame(this.frame);
  }

  private guard(): void {
    if (!(history.state as { inside?: boolean } | null)?.inside) history.pushState({ inside: true }, '');
  }

  /** One step back. Returns false on the title page, where the only step is out of the game. */
  private back(): boolean {
    if (this.screens.open) return this.screens.back();
    this.play?.key('Escape');
    return true;
  }

  /** Sound, and a short buzz for the things that hurt. */
  private readonly noise = (name: string, faintly = false): void => {
    this.audio.play(name, faintly);
    if (faintly) return;
    const buzz = { ouch: 45, down: [60, 40, 90], boom: 60, bump: 20 }[name];
    if (buzz && this.settings.sound && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(buzz);
  };

  private readonly resize = (): void => {
    const { w, h } = settleIn(this.root);
    this.screens.resize(w, h);
    if (this.play) this.play.resize(w, h);
  };

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    const moving = this.play?.busy === true || this.stage.travels || now - this.touched < 1500;
    if (!due(now - this.last, moving)) return;
    // A slow phone shows fewer pictures, not a slower game. Only a real pause is cut short.
    const dt = Math.min(0.15, (now - this.last) / 1000);
    // Lowered for this visit only. What the player chose stays in the settings.
    const lower = this.paused || !moving || this.screens.covers ? null : this.pace.add((now - this.last) / 1000, this.quality);
    if (lower) this.show(lower);
    this.last = now;
    if (!this.paused) {
      // From the start again after an hour. The graphics card has few digits: rain and waves would begin to stutter on a page that stays open.
      // What is shown once more is slow, and so are the rain and the sea around it.
      shared.uTime.value = (shared.uTime.value + dt * Math.min(1, this.play?.view.speed ?? 1)) % 3600;
      if (this.play) this.play.view.still = this.still.matches;
      // A new board is still drawn for a moment, so that everything is ready when the battle begins.
      this.hidden = this.play && this.screens.covers ? this.hidden + dt : 0;
      this.stage.update(dt, this.play !== null && this.hidden < 1);
      this.play?.update(dt);
    }
  };

  private show(quality: Quality): void {
    this.quality = quality;
    this.stage.quality = quality;
    this.pace.reset();
  }

  /** Shapes held by the graphics card. A test watches that they do not pile up. */
  get shapes(): number {
    return this.stage.renderer.info.memory.geometries;
  }

  private keep(campaign = this.campaign): void {
    this.campaign = campaign;
    // Whoever has been away for long keeps the old day until they have read where the story stands.
    if (campaign && !awayLong(campaign)) campaign.visited = dayNumber();
    save({ campaign, settings: this.settings });
  }

  private change(settings: Settings): void {
    if (settings.quality !== this.settings.quality) this.show(settings.quality);
    this.settings = settings;
    this.audio.set(settings.sound, settings.music);
    this.keep();
  }

  /** After a long time away, what happened so far is told once, before anything else of the story. */
  private recall(then: () => void): void {
    const campaign = this.campaign;
    if (!campaign || !awayLong(campaign)) return then();
    this.screens.recap(campaign, { go: () => {
      campaign.visited = dayNumber();
      this.keep();
      then();
    }, back: () => this.title() });
  }

  /** Leaves the battle. What lies behind the menus is drawn. */
  private ashore(): void {
    window.clearTimeout(this.ahead?.timer);
    this.ahead = null;
    this.play?.dispose();
    this.play = null;
    this.awake.rest();
    this.paused = false;
    this.audio.place(lampBurns(this.campaign) ? 'dawn' : 'shore');
    this.stage.dawn = false;
  }

  /** `came` says what has just arrived from another device. */
  title(came?: string): void {
    // Nothing is going on here: the moment for a new version, if everything is saved.
    if (!came && outdated() && allSaved()) return location.reload();
    this.ashore();
    if (this.campaign && this.campaign.visited !== dayNumber() && !awayLong(this.campaign)) this.keep();
    this.screens.title(this.campaign, { mission: loadBattle('mission') ?? loadDefeat(), watch: this.tonight() ?? loadBattle('watch') ?? loadBattle('sea'), today: this.daily?.day === dayOf(new Date()) ? this.daily.best : null, riddles: this.riddles.length, waits: this.daysOpen && !isSolved(this.today, dayOf(new Date())) }, {
      riddles: () => this.riddling(),
      go: () => this.recall(() => {
        if (!this.resume('mission') && !this.defeated()) this.chart();
      }),
      fresh: () => this.screens.difficulty(this.campaign, {
        pick: (difficulty) => {
          saveBattle('mission', null);
          for (const kind of ['watch', 'sea'] as const) saveBattle(kind, null);
          this.keep(newCampaign(difficulty));
          this.brief(MISSIONS[0]!);
        },
        back: () => this.title(),
      }),
      watch: () => this.watches(),
      settings: () => this.options(),
      language: () => this.translate(),
      install: () => this.install(() => this.title()),
    }, came);
  }

  /** The game speaks the other language from its next start, which is now. */
  private translate(): void {
    const saved = saveLanguage(OTHER.id);
    // Where nothing can be kept, the address remembers it. It counts for more than what is kept.
    if (!saved) location.search = `?lang=${OTHER.id}`;
    else if (location.search) location.search = '';
    else location.reload();
  }

  private options(): void {
    const { campaign } = this;
    this.screens.settings(this.settings, {
      change: (settings) => this.change(settings), back: () => this.title(), language: () => this.translate(), luggage: this.luggage(), install: () => this.install(() => this.options()), known: campaign,
      ...(campaign ? { level: { now: campaign.difficulty, open: () => this.level(() => this.options()) } } : {}),
    });
  }

  /** The browser asks, or the game explains how it is done by hand. */
  private install(back: () => void): void {
    if (byHand()) this.screens.install(this.luggage(), back);
    else install();
  }

  private level(back: () => void, done = back): void {
    this.screens.level(this.campaign!, { pick: (difficulty) => {
      this.keep(changeLevel(this.campaign!, difficulty));
      done();
    }, back });
  }

  /** What there is to do when the story is over. */
  private left(): void {
    const notes = (): void => this.screens.notes(this.campaign!, { back: () => this.left() }, this.feats);
    this.screens.left(this.campaign!, this.feats.length, { chart: () => this.chart(), side: () => this.chart(), notes, grim: () => this.level(() => this.left(), () => {
      // The same nights again, from the first one that is still to be won there.
      if (this.campaign!.difficulty === 'grim') this.screens.point(([...STORY, ...ALL_MISSIONS].find(({ id }) => !this.campaign!.grim.includes(id)) ?? STORY[0]!).id);
      this.chart();
    }), watch: () => this.watches(), back: () => this.title() });
  }

  /** The way of a game from one device to another. */
  private luggage(): Moving {
    // The watch of the day also when its day has passed: it is counted where the game goes on.
    const battles = { mission: loadBattle('mission') ?? loadDefeat(), watch: loadBattle('watch'), sea: loadBattle('sea'), daily: loadBattle('daily') };
    const day = dayOf(new Date());
    const failed = loadTries(day);
    return {
      code: this.campaign && pack({ campaign: this.campaign, daily: this.daily, feats: this.feats, unpraised: this.unpraised, riddles: this.riddles, today: this.today, tries: failed > 0 ? { day, failed } : null, battles }),
      fighting: Object.values(battles).some(Boolean),
      copy: (code) => navigator.clipboard?.writeText(code).then(() => true, () => false) ?? Promise.resolve(false),
      use: (text, anyway) => {
        const found = unpack(text);
        if (typeof found === 'string') return found;
        return found.lacks && !anyway ? 'partly' : this.arrive(found.luggage, found.lacks) ? 'moved' : 'full';
      },
    };
  }

  /** Another game takes the place of this one. What belongs to the player and not to a game is joined. Says no, and changes nothing, when there is no room for it. */
  private arrive(luggage: Luggage, lacks: 'battle' | 'something' | null): boolean {
    const day = dayOf(new Date());
    // The watch of the day that was going on here is given up, and counts as far as it got.
    const left = loadBattle('daily');
    const daily = joinDaily(left ? reckonDaily(this.daily, left.mission!, held(left.battle)).record : this.daily, luggage.daily);
    const tries = Math.max(loadTries(day), luggage.tries?.day === day ? luggage.tries.failed : 0);
    const next = {
      campaign: luggage.campaign, settings: this.settings, battles: luggage.battles ?? {}, daily, today: joinToday(this.today, luggage.today), tries: tries > 0 ? { day, failed: tries } : null,
      feats: [...new Set([...this.feats, ...luggage.feats])], unpraised: [...new Set([...this.unpraised, ...(luggage.unpraised ?? []).filter((id) => !this.feats.includes(id))])], riddles: readRiddles([...this.riddles, ...luggage.riddles]),
    };
    if (!replaceAll(next)) return false;
    ({ campaign: this.campaign, daily: this.daily, today: this.today, feats: this.feats, unpraised: this.unpraised, riddles: this.riddles } = next);
    this.tries.delete(day);
    this.title(arrival(luggage, day, lacks));
    return true;
  }

  /** The watch of the day that was cut short, unless it was of another day. */
  private tonight(): ReturnType<typeof loadBattle> {
    const kept = loadBattle('daily');
    return kept?.mission === dayOf(new Date()) ? kept : null;
  }

  private riddling(): void {
    this.ashore();
    const day = dayOf(new Date());
    const today = this.daysOpen ? { day, crew: riddleCrew(riddleOf(day).riddle), solved: isSolved(this.today, day), streak: streakOn(trusted(this.today, day), day) } : null;
    this.screens.riddles(this.campaign!, this.riddles, today, { play: (riddle) => this.riddle(riddle), today: () => {
      // The page may have been open since yesterday.
      if (dayOf(new Date()) === day) this.riddleToday(day);
      else this.riddling();
    }, back: () => this.title() });
  }

  private tried(id: string, hint: string, failed = 0, keep?: (failed: number) => void): Tried {
    const tried = this.tries.get(id) ?? { hint, failed, fail() { this.failed += 1; keep?.(this.failed); } };
    this.tries.set(id, tried);
    return tried;
  }

  /** Whoever has solved one before knows everything in it, also in a new game. */
  private get daysOpen(): boolean {
    return hasToday(this.campaign) || (this.campaign !== null && this.today !== null);
  }

  /** The same riddle for everybody, another one every day. */
  riddleToday(day = dayOf(new Date())): void {
    let tries = 1;
    this.screens.close();
    const { riddle, first: [who, attack] } = riddleOf(day);
    const tried = this.tried(day, t('{name} can begin: {attack}.', { name: CREW[who].name, attack: ATTACKS[attack].name }), loadTries(day), (failed) => saveTries(day, failed));
    this.fight(riddleBattle(riddle), { theme: riddle.theme, goalText: t('All of them, in one turn'), tips: { 1: t('The same riddle for everybody today. Nobody may fall.') } }, {
      kind: 'riddle', mission: null, kept: { rewinds: Infinity, turns: [] }, riddle: tried, first: !isSolved(this.today, day), again: () => this.riddleToday(day),
      onDecided: () => {
        tries = tried.failed + 1;
        saveToday((this.today = keepToday(this.today, day, tries)));
      },
      onEnd: () => {
        this.audio.play('won');
        this.audio.place('dawn');
        // On the day itself the first time counts.
        const { best } = this.today!.day === day ? this.today! : { best: tries };
        this.screens.solvedToday(riddle, best, streakOn(this.today, day), { share: () => share(boastRiddle(day, best)), back: () => this.riddling() });
      },
    });
    this.play!.begin();
  }

  /** One turn, as often as it takes. Nothing of it is kept but that it was solved. */
  riddle(riddle: Riddle): void {
    this.screens.close();
    const over = (): void => {
      this.audio.play('won');
      this.audio.place('dawn');
      const next = nextRiddle(this.campaign!, this.riddles, riddle);
      this.screens.solved(riddle, this.riddles.length, { ...(next ? { next: () => this.riddle(next) } : {}), back: () => this.riddling() });
    };
    this.fight(riddleBattle(riddle), { theme: riddle.theme, goalText: t('All of them, in one turn'), tips: { 1: riddle.text } }, {
      kind: 'riddle', mission: null, kept: { rewinds: Infinity, turns: [] }, riddle: this.tried(riddle.id, riddle.hint), first: !this.riddles.includes(riddle.id), again: () => this.riddle(riddle),
      onDecided: () => saveRiddles((this.riddles = readRiddles([...this.riddles, riddle.id]))),
      onEnd: over,
    });
    this.play!.begin();
  }

  /** Keeps what a watch that is over has come to. Says whether it is the best one. */
  private reckon(kind: 'watch' | 'sea' | 'daily', day: string | null, turns: number, beat?: number): boolean {
    if (kind !== 'daily') {
      const { campaign, best } = reckonWatch(this.campaign!, kind, turns, beat);
      if (campaign !== this.campaign) this.keep(campaign);
      return best;
    }
    const { record, best } = reckonDaily(this.daily, day!, turns, beat);
    this.daily = record;
    if (record) saveDaily(record);
    return best;
  }

  /** `back` leads to where one came from: the title, or the chart. */
  private watches(back: () => void = () => this.title()): void {
    this.ashore();
    const day = dayOf(new Date());
    // The watch of another day can not be gone on with any more: it is over, and counts.
    const old = loadBattle('daily');
    const over = old && old.mission !== day ? held(old.battle) : 0;
    if (old && old.mission !== day) {
      this.reckon('daily', old.mission, over);
      saveBattle('daily', null);
    }
    this.screens.watches({
      tonight: createDaily(day), kept: this.tonight(), today: this.daily?.day === day ? this.daily.best : null, streak: streakOn(this.daily, day), record: this.daily?.record ?? 0,
      other: loadBattle('watch'), best: this.campaign!.watch, over,
      sea: this.campaign!.stars.wake === undefined ? null : { kept: loadBattle('sea'), best: this.campaign!.sea ?? 0 },
    }, {
      tonight: () => {
        // The page may have been open since yesterday.
        if (dayOf(new Date()) !== day) this.watches(back);
        else if (!this.resume('daily')) this.startDaily(day);
      },
      other: () => {
        if (!this.resume('watch')) this.watch();
      },
      sea: () => {
        if (!this.resume('sea')) this.watch(undefined, true);
      },
      back,
    });
  }

  private startDaily(day: string): void {
    const { place, crew, seed } = createDaily(day);
    this.enterDaily(day, place.theme, createBattle(place, crew, seed));
    this.begin();
  }

  /** The same watch once more. The page may have been open since yesterday: then there is another one. */
  private againDaily(day: string): void {
    if (dayOf(new Date()) === day) this.startDaily(day);
    else this.watches();
  }

  private enterDaily(day: string, theme: Theme, battle: Battle, kept: Kept = { rewinds: REWINDS.steady }): void {
    let best = false;
    this.beat = kept.beat ?? toBeat(this.daily, day);
    this.fight(battle, { theme, goalText: t('Hold as long as you can') }, {
      kind: 'daily', mission: day, kept, again: () => this.againDaily(day),
      onDecided: (after) => {
        best = this.reckon('daily', day, held(after), this.beat);
      },
      onEnd: (after) => {
        this.audio.play('lost');
        this.dailyOver(day, theme, after, best, this.revival());
      },
    });
  }

  private dailyOver(day: string, theme: Theme, after: Battle, best: boolean, rewind: Chance | 'spent' | undefined): void {
    const turns = held(after);
    this.screens.watched(turns, after.beaten ?? 0, best, wereThere(after), fates(after), {
      rewind, again: () => this.againDaily(day), back: () => this.watches(),
      // A night in which not one turn was held is not written down: what is written is about another day.
      share: () => share(this.daily?.day === day ? boast(day, this.daily.best, streakOn(this.daily, day)) : boast(day, turns)),
    }, { ...pictured(theme, after), tonight: true, fell: fellIn(after) });
  }

  chart(): void {
    this.ashore();
    if (awayLong(this.campaign!)) return this.recall(() => this.chart());
    // As on the title: there are none before that mission.
    const waiting = this.campaign!.stars.toll === undefined ? null : this.tonight() ?? loadBattle('watch') ?? loadBattle('sea');
    const opened = this.opened();
    this.screens.chart(this.campaign!, { ...(opened ? { opened } : {}), play: (mission, dare) => this.brief(mission, dare), camp: (who) => this.camp(who), notes: () => this.screens.notes(this.campaign!, { back: () => this.chart() }, this.feats), back: () => this.title(), ...(waiting ? { watch: { turn: waiting.battle.turn, go: () => this.watches(() => this.chart()) } } : {}) });
  }

  /** What the title page has had since the last mission, said once: who plays on never goes back there. Not to those who have found it. */
  private opened(): string {
    const campaign = this.campaign!;
    const fresh = [
      { id: 'opened-riddles', name: t('Riddles'), there: isKnown(campaign, RIDDLES[0]!) && this.riddles.length === 0 },
      { id: 'opened-watch', name: t('Night watch'), there: campaign.stars.toll !== undefined && campaign.watch === 0 && this.daily === null },
    ].filter(({ id, there }) => there && !campaign.learned.includes(id));
    if (fresh.length > 0) this.keep({ ...campaign, learned: [...campaign.learned, ...fresh.map(({ id }) => id)] });
    return listed(fresh.map(({ name }) => name));
  }

  private camp(who?: CrewKind): void {
    this.keep(see(this.campaign!));
    this.screens.camp(this.campaign!, { change: (campaign) => this.keep(see(campaign)), back: () => this.chart(), home: () => this.home() }, who);
  }

  private home(): void {
    this.screens.home(this.campaign!, { change: (campaign) => this.keep(campaign), back: () => this.camp() });
  }

  /** What is said before a mission. Whoever has begun it once knows that, and finds it in the notebook. */
  private brief(mission: Mission, dare?: string): void {
    if (isBegun(this.campaign!, mission)) {
      // Whoever has won here knows how.
      this.start(mission, dare, { again: this.campaign!.stars[mission.id] === undefined });
      return;
    }
    const begin = (met = false): void => {
      this.build();
      this.begin(met);
    };
    const film = mission.films?.before;
    const { goal } = mission;
    // As on the chart, the sea is back over these places when it has turned.
    const before: readonly Line[] = !seaIsOut(this.campaign!) && EBB_ASIDE.includes(mission) ? [[null, t('This was before the sea came home.')], ...mission.before] : mission.before;
    // A great creature is seen once from close by. Whoever skips the talk wants to fight.
    const meet = goal.kind === 'hunt' && meetingOf(goal.foe)
      ? () => this.screens.meet(goal.foe, mission.crew, { theme: mission.theme, weather: mission.weather }, () => begin(true), () => this.chart())
      : () => begin();
    const talk = (lines: readonly Line[]): void => this.screens.talk(lines, meet, () => this.chart(), whereOf(mission), () => begin());
    if (film) this.screens.film(film, () => talk(before.filter(([who]) => who !== null)), () => this.chart());
    else talk(before);
    // On a slow phone the board takes half a second. That is long after a tap, but not for somebody who reads.
    this.ahead = { board: () => this.start(mission, dare, { begin: false }), timer: window.setTimeout(() => this.build(), 150) };
  }

  /** Builds the board that is waiting behind a talk, if it is not there yet. */
  private build(): void {
    const { ahead } = this;
    this.ahead = null;
    window.clearTimeout(ahead?.timer);
    ahead?.board();
  }

  /** From here on the player may act. */
  private begin(met = false): void {
    this.screens.close();
    this.resize();
    this.play?.begin(met);
  }

  /** `again` is for whoever begins once more. It counts only for those who have not got through. */
  start(mission: Mission, dareId?: string, { begin = true, again = false } = {}): void {
    const campaign = this.campaign!;
    const dare = dareNow(dareId);
    const battle = createBattle(helped(mission, helpsIn(campaign, mission, dare)), sent(crewFor(campaign, mission), dare), ALL_MISSIONS.indexOf(mission) * 97 + 11, campaign.difficulty);
    // Whoever has won here before and does what is a dare here, without having been asked, has done it all the same.
    const chance = campaign.stars[mission.id] === undefined ? [] : byChance(daresOf(campaign, mission).filter((one) => one.id !== dare?.id && !hasDared(campaign, one)));
    this.enter(mission, { ...battle, ...(dare ? { dare: taken(dare) } : {}), ...(chance.length > 0 ? { chance } : {}), ...(again && campaign.stars[mission.id] === undefined ? { again } : {}) });
    if (begin) this.begin();
  }

  private enter(mission: Mission, battle: Battle, kept?: Kept): void {
    let reward: Reward | null = null;
    const first = this.campaign!.stars[mission.id] === undefined;
    // Whoever tries again is still dared to do the same.
    const again = (): void => this.start(mission, battle.dare?.id, { again: true });
    // What was learned here the last time counts for more than what has been brought: that is on the panel as well.
    const [help] = helpsThere(battle);
    const advice = adviceOn(mission, battle);
    // One voice at a time, and what works in this very place counts for more than what hurt the last time.
    const opening = advice ? null : hindsight(this.campaign!, mission, wereThere(battle)) ?? (help ? { who: help.who, text: help.says } : null);
    this.fight(battle, { ...mission, tips: tipsAfter(tipsWith(mission.tips, battle.dare), battle, kept?.turns) }, {
      kind: 'mission', mission: mission.id, kept, first, again, opening, advice,
      // Watches are compared with those of others, and riddles have a help of their own. With a dare the advice does not count: it may want the opposite.
      shows: { heeds: battle.dare ? undefined : meaning(mission.id), soon: STORY.indexOf(mission) !== 0 && STORY.indexOf(mission) !== 1, moves: this.campaign!.difficulty === 'calm' },
      onDecided: (after) => {
        if (after.result !== 'won') return;
        if (mission.goal.kind === 'survive' || (endsChapter(mission) && mission !== MISSIONS.at(-1))) this.stage.dawn = true;
        const result = finish(this.campaign!, mission, after);
        reward = result.reward;
        settle();
        this.keep(gather(result.campaign, mission, after, first));
      },
      onEnd: (after) => {
        this.audio.play(after.result);
        this.audio.place(reward ? 'dawn' : 'shore');
        if (reward) this.won(mission, reward, first, after, after.dare?.state === 'failed' ? again : undefined);
        else {
          const before = this.campaign!;
          // Written down at once, because the page may be closed here. Whoever takes a turn back has not lost.
          this.keep(mourn(lose(before, mission, endingOf(after)), mission, after));
          // Somebody may know what would help here. It is said once, and stays lit on the chart.
          const way = wayTo(before, mission, after.dare);
          if (way) this.keep({ ...this.campaign!, ways: [...(this.campaign!.ways ?? []), way.id] });
          if (this.play?.chances) saveBattle('mission', { mission: mission.id, theme: mission.theme, battle: after, ...this.play.kept, before });
          this.lost(mission, after, before);
        }
      },
    });
  }

  /** The page after a defeat. The campaign from before it comes back with the turn. */
  private lost(mission: Mission, after: Battle, before: Campaign): void {
    const ward = wardOf(after);
    const again = (): void => this.start(mission, after.dare?.id, { again: true });
    // Asked of the campaign from before, so the page says the same when it comes back.
    const way = wayTo(before, mission, after.dare);
    const there = wereThere(after);
    // Whoever goes elsewhere has made up their mind.
    const leave = (): void => {
      saveBattle('mission', null);
      this.chart();
    };
    this.screens.lost(ward?.hp === 0 ? WARDS[ward.kind].lost : after.fallen.includes('tam') ? t('Tam has to be carried home.') : seaWon(after) ? t('The sea was faster.') : t('Nobody is left standing.'), mission.crew.filter((kind) => after.fallen.includes(kind) || after.units.some((unit) => unit.kind === kind)), fates(after), {
      rewind: this.revival(() => this.keep(unlose(this.campaign!, before))), again,
      back: leave,
      stood: stood(mission, after, before.difficulty),
      level: { to: easier(before, mission), pick: (to) => { this.keep(changeLevel(this.campaign!, to)); again(); } },
      ...(way ? { way: { ...way, who: there.includes(way.who) ? way.who : there[0]!, go: () => { this.screens.point(way.from); leave(); } } } : {}),
    }, whereOf(mission));
  }

  private won(mission: Mission, reward: Reward, first: boolean, after: Battle, again?: () => void): void {
    const { fallen } = after;
    // Nobody needs to rest at the end of the story, nor when nobody was hurt.
    const rest = mission === STORY.at(-1) || !reward.rested ? null : this.campaign!.difficulty === 'calm' ? t('Everybody rests until they are well.') : t('Everybody rests: 2 health back, and nobody starts with less than half.');
    // Side missions can be left for after the end. They lead back to the chart.
    const ending = first && endsChapter(mission);
    const where = { ...whereOf(mission), done: true, dawn: bringsDawn(mission) };
    // Said instead of the other offer, and it says the same, so that one is not made afterwards.
    const darker = !ending && smooth(this.campaign!, mission, after);
    const more = ending || darker ? null : harder(this.campaign!, after);
    // Whoever has won here for the first time hears what comes of it, wherever they go from here.
    const story = (on: () => void): void => {
      const film = first ? mission.films?.after : undefined;
      if (film) this.screens.film(film, () => this.screens.talk(mission.after.filter(([who]) => who !== null), on, undefined, where));
      else this.screens.talk(first ? mission.after : [], on, undefined, where);
    };
    if (more) this.keep({ ...this.campaign!, learned: [...this.campaign!.learned, `level-${more}`] });
    if (darker) this.keep({ ...this.campaign!, learned: [...this.campaign!.learned, DARKER, 'level-grim'] });
    const alone = this.play?.alone;
    const fetched = this.play && !alone ? this.play.fetched : 0;
    // The page is there again after a look at the levels, with the offer only if nothing was chosen.
    const page = (offered: boolean): void => this.screens.won(this.campaign!, mission, reward, alone ? t('Nobody was left to fight, so the crew did the rest by themselves.') : rest, fetched, fallen, { ...(offered ? { darker: () => this.level(() => page(true), () => page(false)) } : {}), level: { to: more, pick: (level) => this.keep(changeLevel(this.campaign!, level)) }, replay: !first, go: () => {
      if (ending) this.ashore();
      // The second chapter ends on the way home, so it leads on to the chart of that voyage.
      story(() => (mission === STORY.at(-1) && ending ? this.left() : ending && mission !== EBB_MISSIONS.at(-1) ? this.title() : this.chart()));
      // The end of a chapter has its own way on, and only this one. The dare waits on the chart.
    }, ...(again && !ending ? { again: () => story(again) } : {}) }, where);
    page(darker);
  }

  /** What the button on the page of a lost battle does, if a turn can still be taken back. */
  private revival(first?: () => void): Chance | 'spent' | undefined {
    const { play } = this;
    const chances = play?.chances;
    if (!play) return undefined;
    // On Grim there never was one.
    if (!chances) return play.battle.grim ? undefined : 'spent';
    return { ...chances, to: (turn) => {
      first?.();
      this.screens.close();
      play.revive(turn);
      this.audio.place(mood(play.battle, play.theme));
    } };
  }

  /** Holds out in a random place for as long as possible, with everybody rested. */
  watch(seed = Date.now() % 1_000_000, sea = false): void {
    const campaign = this.campaign!;
    const all = CREW_KINDS.filter((kind) => campaign.crew[kind]);
    // Four at a time. Who stays at home is another matter every night.
    const home = all.length > 4 ? new Random(seed).pick(all) : null;
    const kinds = all.filter((kind) => kind !== home);
    const place = createWatch(seed, kinds, sea);
    const crew = kinds.map((kind) => ({ ...fighter(campaign, kind), hp: maxHp(campaign, kind) }));
    this.enterWatch(sea ? 'sea' : 'watch', place.theme, createBattle(place, crew, seed, campaign.difficulty));
    this.begin();
  }

  private enterWatch(kind: 'watch' | 'sea', theme: Theme, battle: Battle, kept?: Kept): void {
    let best = false;
    this.beat = kept?.beat ?? this.campaign![kind] ?? 0;
    this.fight(battle, { theme, goalText: t('Hold as long as you can') }, {
      kind, mission: null, kept, again: () => this.watch(undefined, kind === 'sea'),
      onDecided: (after) => {
        best = this.reckon(kind, null, held(after), this.beat);
      },
      onEnd: (after) => {
        this.audio.play('lost');
        this.watchOver(kind, theme, after, best, this.revival());
      },
    });
  }

  private watchOver(kind: 'watch' | 'sea', theme: Theme, after: Battle, best: boolean, rewind: Chance | 'spent' | undefined): void {
    const turns = held(after);
    this.screens.watched(turns, after.beaten ?? 0, best, wereThere(after), fates(after), { rewind, again: () => this.watch(undefined, kind === 'sea'), back: () => this.watches(), share: () => share(kind === 'sea' ? boastSea(turns) : boast(null, turns)) }, { ...pictured(theme, after), tonight: false, fell: fellIn(after) });
  }

  /** The page after a defeat once more, if it was closed there. */
  private defeated(): boolean {
    const kept = this.campaign ? loadDefeat() : null;
    const mission = kept && missionById(kept.mission);
    if (!kept || !mission) return false;
    try {
      this.enter(mission, kept.battle, kept);
      this.play!.lies();
      this.audio.place('shore');
      this.lost(mission, kept.battle, kept.before);
      return true;
    } catch {
      saveBattle('mission', null);
      return false;
    }
  }

  /** Goes on with the battle that was cut short. Returns false when there is none, or it no longer fits. */
  private resume(kind: BattleKind): boolean {
    const kept = !this.campaign ? null : kind === 'daily' ? this.tonight() : loadBattle(kind);
    if (!kept) return false;
    const mission = kind !== 'mission' || kept.mission === null ? undefined : missionById(kept.mission);
    try {
      if (kind === 'mission' && mission) this.enter(mission, kept.battle, kept);
      else if ((kind === 'watch' || kind === 'sea') && kept.theme in PALETTES) this.enterWatch(kind, kept.theme as Theme, kept.battle, kept);
      else if (kind === 'daily' && kept.theme in PALETTES) this.enterDaily(kept.mission!, kept.theme as Theme, kept.battle, kept);
      else return false;
      this.begin();
      return true;
    } catch {
      saveBattle(kind, null);
      return false;
    }
  }

  private fight(battle: Battle, place: Pick<Mission, 'theme' | 'goalText' | 'tips' | 'weather' | 'par'>, { kind, mission, kept: { rewinds, turns, undos } = { rewinds: REWINDS[this.campaign!.difficulty] }, riddle, first = false, opening = null, advice = null, shows, again, onDecided, onEnd }: Fight): void {
    this.play?.dispose();
    this.stage.dawn = false;
    this.paused = false;
    this.audio.place(mood(battle, place.theme));
    this.fighting = kind;
    const keep = (now: Battle, left: number, starts: readonly Battle[], steps: readonly Battle[]): void => kind === 'riddle' ? undefined : saveBattle(kind, now.result === 'playing' ? { mission, theme: place.theme, battle: now, rewinds: left, turns: starts, undos: steps, ...(kind === 'mission' ? {} : { beat: this.beat }) } : null);
    // The board is saved before anybody can say what was done on it.
    let rest: [number, readonly Battle[], readonly Battle[]] = [rewinds, turns ?? [], undos ?? []];
    this.play = new Play(this.stage, this.root, {
      battle, theme: place.theme, weather: place.weather, goalText: place.goalText, par: place.par, rewinds, turns, undos, sound: this.noise, tips: place.tips,
      riddle, first, opening, advice, shows,
      // Chests pay the first time a mission is won, and never in a riddle.
      unpaid: kind === 'riddle' || (kind === 'mission' && this.campaign!.stars[mission!] !== undefined),
      // All three stars of a mission without a turn to keep to include the one for leaving no chest closed.
      emptied: kind === 'mission' && !place.par && this.campaign!.stars[mission!] === 3,
      unpraised: this.unpraised,
      onPraised: (tricks) => saveUnpraised((this.unpraised = this.unpraised.filter((id) => !tricks.includes(id)))),
      onPlayed: (before, command, events, after) => {
        // A riddle is made for tricks.
        if (kind === 'riddle') return [];
        if (kind === 'mission') after.deeds = witness(before, command, events, after);
        after.tally = remember(before, command, events);
        if (before.chance) after.chance = drift(before.chance, before, command, events, after);
        keep(after, ...rest);
        const fresh = feats(before, command, events, after).filter((id) => !this.feats.includes(id));
        if (fresh.length > 0) {
          saveFeats((this.feats = [...this.feats, ...fresh]));
          // Kept until it has been praised: the battle may be left before that.
          saveUnpraised((this.unpraised = [...this.unpraised, ...fresh]));
        }
        return fresh;
      },
      said: this.said, met: kind === 'riddle' ? [...FOE_KINDS] : this.campaign!.met, faded: kind === 'mission' ? faded(this.campaign!) : undefined, learned: kind === 'riddle' ? [...LESSONS.map(({ id }) => id), ...(this.campaign?.learned ?? [])] : this.campaign!.learned, onPause: () => this.pause(again), onDecided, onEnd,
      onGifts: (gifts, take) => this.screens.gifts(gifts, this.play!.battle.units.filter(({ side }) => side === 'crew').map((unit) => ({ kind: unit.kind as CrewKind, hp: unit.hp, most: unit.maxHp, uses: unit.attacks.flatMap((attack) => { const most = attackOf(unit, attack).charges; return most === undefined ? [] : [{ attack, left: unit.charges[attack] ?? 0, most }]; }) })), { take: (gift) => {
        this.screens.close();
        this.audio.play('buy');
        take(gift);
      } }),
      onChange: (now, left, starts, steps) => {
        rest = [left, starts, steps];
        keep(now, ...rest);
        // Whoever stands on the board has begun this mission, also in a battle from a version that did not write it down.
        const { stars, learned } = this.campaign!;
        if (kind === 'mission' && stars[mission!] === undefined && !learned.includes(`begun-${mission}`)) learned.push(`begun-${mission}`);
        saveSaid(this.said);
        this.keep();
      },
    });
    this.resize();
  }

  /** A watch that is left waits, unless it is ended: then it says what it has come to. */
  private leaveWatch(kind: 'watch' | 'sea' | 'daily', again: () => void): void {
    // What is lost already is not kept, and has been counted.
    const kept = loadBattle(kind);
    if (!kept) return this.watches();
    const { battle, mission } = kept;
    const theme = kept.theme as Theme;
    // The watch of a day that has passed cannot wait any more.
    this.screens.leaveWatch(held(battle), kind !== 'daily' ? 'waits' : mission === dayOf(new Date()) ? 'tonight' : 'over', {
      wait: () => this.watches(),
      end: () => {
        const best = this.reckon(kind, mission, held(battle), this.beat);
        saveBattle(kind, null);
        if (kind === 'daily') this.dailyOver(mission!, theme, battle, best, undefined);
        else this.watchOver(kind, theme, battle, best, undefined);
      },
      back: () => this.pause(again),
    });
  }

  private pause(again: () => void): void {
    const watching = this.fighting === 'mission' || this.fighting === 'riddle' ? null : this.fighting;
    this.paused = true;
    this.screens.pause(this.settings, {
      known: this.campaign,
      // Riddles and night watches have no use for it: one is the same for everybody, the other is under way for good.
      ...(this.fighting === 'mission' ? { level: { now: this.campaign!.difficulty, open: () => this.screens.level(this.campaign!, {
        pick: (difficulty) => {
          this.keep(changeLevelAmidBattle(this.campaign!, difficulty));
          this.pause(again);
        },
        back: () => this.pause(again),
      }, true) } } : {}),
      go: () => {
        this.paused = false;
        this.screens.close();
        this.resize();
      },
      again: () => {
        // The watch that is given up for a new one counts as far as it got.
        const kept = watching && loadBattle(watching);
        if (kept) this.reckon(watching, kept.mission, held(kept.battle));
        again();
      },
      leave: () => {
        if (this.fighting === 'riddle') return this.riddling();
        if (watching) return this.leaveWatch(watching, again);
        const giveUp = (): void => {
          saveBattle('mission', null);
          this.chart();
        };
        // Turns that have been played are not lost to one tap. Where nothing can be kept, nothing can wait.
        const kept = loadBattle('mission');
        if (kept && kept.battle.turn >= LONG_ENOUGH) this.screens.leaveBattle(kept.battle.turn, { wait: () => this.title(), end: giveUp, back: () => this.pause(again) });
        else giveUp();
      },
      change: (settings) => this.change(settings),
    }, this.fighting === 'riddle' ? 'riddle' : watching ? 'watch' : 'mission');
  }
}
