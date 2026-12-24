import { Sound } from './audio/sound';
import { crewFor, finish, newCampaign, nextMission, type Campaign } from './game/campaign';
import { floodRow } from './game/battle';
import { MISSIONS, type Mission } from './game/missions';
import { createBattle, recruit } from './game/setup';
import type { Battle } from './game/state';
import { Play } from './play';
import { shared } from './render/materials';
import { takePortraits } from './render/portraits';
import { Stage } from './render/stage';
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
  private readonly screens: Screens;
  /** The pier behind the menus. */
  private scenery: BattleView | null = null;
  private paused = false;
  private last = performance.now();
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly root: HTMLElement) {
    ({ campaign: this.campaign, settings: this.settings } = load());
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', 'The board');
    root.append(canvas);
    takePortraits();
    this.stage = new Stage(canvas, this.settings.quality);
    this.audio.set(this.settings.sound, this.settings.music);
    this.screens = new Screens(root, this.audio.play);
    window.addEventListener('resize', this.resize);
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

  private keep(campaign = this.campaign): void {
    this.campaign = campaign;
    save({ campaign, settings: this.settings });
  }

  private change(settings: Settings): void {
    this.settings = settings;
    this.stage.quality = settings.quality;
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
    this.play?.dispose();
    this.scenery?.dispose();
    this.scenery = null;
    this.paused = false;
    this.screens.close();
    this.audio.place(mission.goal.kind === 'hunt' && mission.goal.foe !== 'bloom' ? 'boss' : 'danger');
    const battle = createBattle(mission, crewFor(campaign, mission), MISSIONS.indexOf(mission) * 97 + 11, campaign.difficulty === 'grim');
    this.play = new Play(this.stage, this.root, {
      battle, theme: mission.theme, goalText: mission.goalText, rewinds: REWINDS[campaign.difficulty], sound: this.noise, tips: mission.tips,
      onPause: () => this.pause(mission),
      onEnd: (after) => this.end(mission, after),
    });
    this.resize();
  }

  private pause(mission: Mission): void {
    this.paused = true;
    this.screens.pause(this.settings, {
      go: () => {
        this.paused = false;
        this.screens.close();
        this.resize();
      },
      again: () => this.start(mission),
      leave: () => this.chart(),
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
