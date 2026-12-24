import { Sound } from './audio/sound';
import type { Mood } from './audio/music';
import { crewFor, fighter, finish, maxHp, newCampaign, nextMission, type Campaign } from './game/campaign';
import { floodRow } from './game/battle';
import { CREW_KINDS } from './game/kinds';
import { MISSIONS, type Mission } from './game/missions';
import { createBattle, recruit } from './game/setup';
import { createWatch } from './game/watch';
import type { Battle } from './game/state';
import { Pace } from './pace';
import { Play } from './play';
import { shared } from './render/materials';
import { takePortraits } from './render/portraits';
import { Stage, type Quality } from './render/stage';
import { BattleView } from './render/view';
import { load, save, type Settings } from './store';
import { Screens } from './ui/screens';

const REWINDS = { calm: 3, steady: 1, grim: 0 } as const;

export class App {
  play: Play | null = null;
  private readonly audio = new Sound();
  private campaign: Campaign | null;
  private settings: Settings;
  private readonly stage: Stage;
  private quality: Quality;
  private readonly screens: Screens;
  /** The pier behind the menus. */
  private scenery: BattleView | null = null;
  private paused = false;
  private readonly pace = new Pace();
  private last = performance.now();
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly root: HTMLElement) {
    ({ campaign: this.campaign, settings: this.settings } = load());
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', 'The board');
    root.append(canvas);
    takePortraits();
    this.quality = this.settings.quality;
    this.stage = new Stage(canvas, this.quality);
    this.audio.set(this.settings.sound, this.settings.music);
    this.screens = new Screens(root, this.audio.play);
    window.addEventListener('resize', this.resize);
    // Phones may take the graphics card away from a page in the background. The rules are safe, only the picture is gone.
    canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    canvas.addEventListener('pointerup', (event) => {
      if (event.isPrimary && !this.paused) this.play?.tap(event.clientX, event.clientY);
    });
    window.addEventListener('keydown', (event) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || this.screens.open) return;
      // A focused button answers to Enter by itself.
      if (event.key === 'Enter' && event.target instanceof HTMLButtonElement) return;
      this.play?.key(event.key);
    });
    this.title();
    requestAnimationFrame(this.frame);
  }

  /** Sound, and a short buzz for the things that hurt. */
  private readonly noise = (name: string): void => {
    this.audio.play(name);
    const buzz = { ouch: 45, down: [60, 40, 90], boom: 60, bump: 20 }[name];
    if (buzz && this.settings.sound && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(buzz);
  };

  private readonly resize = (): void => {
    const { innerWidth: w, innerHeight: h } = window;
    if (this.play) this.play.resize(w, h);
    else if (this.scenery) this.stage.fit(w, h, this.scenery.battle, w > h ? { left: w * 0.42, top: 20, right: w - 10, bottom: h - 10 } : { left: -w * 0.12, top: h * 0.36, right: w * 1.12, bottom: h });
  };

  private readonly frame = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    // Lowered for this visit only. What the player chose stays in the settings.
    const lower = this.paused ? null : this.pace.add((now - this.last) / 1000, this.quality);
    if (lower) this.show(lower);
    this.last = now;
    if (!this.paused) {
      shared.uTime.value += dt;
      const view = this.play?.view ?? this.scenery;
      if (view) view.still = this.still.matches;
      this.scenery?.update(dt);
      this.stage.update(dt);
      this.play?.update(dt);
    }
    requestAnimationFrame(this.frame);
  };

  private show(quality: Quality): void {
    this.quality = quality;
    this.stage.quality = quality;
    this.pace.reset();
  }

  private keep(campaign = this.campaign): void {
    this.campaign = campaign;
    save({ campaign, settings: this.settings });
  }

  private change(settings: Settings): void {
    if (settings.quality !== this.settings.quality) this.show(settings.quality);
    this.settings = settings;
    this.audio.set(settings.sound, settings.music);
    this.keep();
  }

  /** Leaves the battle and puts the quiet pier behind the menus. */
  private ashore(): void {
    this.play?.dispose();
    this.play = null;
    this.paused = false;
    this.audio.place(this.campaign && !nextMission(this.campaign) ? 'dawn' : 'shore');
    if (!this.scenery) {
      const battle = createBattle({ map: ['~~...~~', '~.#..L~', '~..MR.~', '~L.....', '~...#.~', '~~...~~'], goal: { kind: 'clear' } }, [recruit('mara'), recruit('rook')], 3);
      battle.units.forEach((unit, i) => (unit.facing = i === 0 ? 1 : 2));
      this.scenery = new BattleView(this.stage, battle, 'pier', { sound: () => undefined, float: () => undefined });
      this.scenery.mark({});
    }
    this.resize();
  }

  title(): void {
    this.ashore();
    this.screens.title(this.campaign, {
      go: () => this.chart(),
      fresh: () => this.screens.difficulty(this.campaign !== null, {
        pick: (difficulty) => {
          this.keep(newCampaign(difficulty));
          this.brief(MISSIONS[0]!);
        },
        back: () => this.title(),
      }),
      watch: () => this.watch(),
      settings: () => this.screens.settings(this.settings, { change: (settings) => this.change(settings), back: () => this.title() }),
    });
  }

  chart(): void {
    this.ashore();
    this.screens.chart(this.campaign!, { play: (mission) => this.brief(mission), camp: () => this.camp(), back: () => this.title() });
  }

  private camp(): void {
    this.screens.camp(this.campaign!, { change: (campaign) => this.keep(campaign), back: () => this.chart() });
  }

  private brief(mission: Mission): void {
    this.screens.talk(mission.before, () => this.start(mission));
  }

  start(mission: Mission): void {
    const campaign = this.campaign!;
    const battle = createBattle(mission, crewFor(campaign, mission), MISSIONS.indexOf(mission) * 97 + 11, campaign.difficulty === 'grim');
    this.fight(battle, mission, mission.goal.kind === 'hunt' && mission.goal.foe !== 'bloom' ? 'boss' : 'danger', () => this.start(mission), (after) => this.end(mission, after));
  }

  /** Holds out in a random place for as long as possible, with everybody rested. */
  watch(seed = Date.now() % 1_000_000): void {
    const campaign = this.campaign!;
    const kinds = CREW_KINDS.filter((kind) => campaign.crew[kind]);
    const place = createWatch(seed, kinds);
    const crew = kinds.map((kind) => ({ ...fighter(campaign, kind), hp: maxHp(campaign, kind) }));
    const battle = createBattle(place, crew, seed, campaign.difficulty === 'grim');
    this.fight(battle, { theme: place.theme, goalText: 'Hold as long as you can' }, 'danger', () => this.watch(), (after) => {
      const turns = after.turn - 1;
      const best = turns > campaign.watch;
      if (best) this.keep({ ...campaign, watch: turns });
      this.audio.play('lost');
      this.screens.watched(turns, best, { again: () => this.watch(), back: () => this.title() });
    });
  }

  private fight(battle: Battle, place: Pick<Mission, 'theme' | 'goalText' | 'tips'>, mood: Mood, again: () => void, onEnd: (battle: Battle) => void): void {
    this.play?.dispose();
    this.scenery?.dispose();
    this.scenery = null;
    this.paused = false;
    this.screens.close();
    this.audio.place(mood);
    this.play = new Play(this.stage, this.root, {
      battle, theme: place.theme, goalText: place.goalText, rewinds: REWINDS[this.campaign!.difficulty], sound: this.noise, tips: place.tips,
      onPause: () => this.pause(again), onEnd,
    });
    this.resize();
  }

  private pause(again: () => void): void {
    this.paused = true;
    this.screens.pause(this.settings, {
      go: () => {
        this.paused = false;
        this.screens.close();
        this.resize();
      },
      again,
      leave: () => (this.play?.battle.goal.kind === 'watch' ? this.title() : this.chart()),
      change: (settings) => this.change(settings),
    });
  }

  private end(mission: Mission, battle: Battle): void {
    this.audio.play(battle.result);
    this.audio.place(battle.result === 'lost' ? 'shore' : 'dawn');
    if (battle.result === 'lost') {
      this.screens.lost(floodRow(battle) !== null ? 'The sea was faster.' : 'Nobody is left standing.', { again: () => this.start(mission), back: () => this.chart() });
      return;
    }
    const { campaign, reward } = finish(this.campaign!, mission, battle);
    const first = this.campaign!.stars[mission.id] === undefined;
    this.keep(campaign);
    this.screens.won(mission, reward, { go: () => this.screens.talk(first ? mission.after : [], () => (nextMission(campaign) || !first ? this.chart() : this.title())) });
  }
}
