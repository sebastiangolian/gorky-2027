import { Vector3 } from 'three';
import { t } from './core/lang';
import type { Moment } from './game/moment';
import { FOES, type FoeKind } from './game/kinds';
import type { Battle, Event } from './game/state';
import type { Stage } from './render/stage';
import { together, type BattleView } from './render/view';

/** Seconds until the board is dark, and until the picture has opened. */
const SHUT = 0.32;
/** A breath before the blow. */
const BREATH = 0.3;
/** Nobody has to watch for longer than this, whatever happens in it. */
const LONGEST = 3.9;
/** How slow it is, unless there is too much to show. */
const SLOW = 1 / 3;
/** How long the dark lies over the page that follows. A second tap in a hurry ends there. */
const FADE = 350;

/** About how long the view takes for each of them. */
const TAKES: Partial<Record<Event['t'], number>> = { attack: 0.36, hurt: 0.16, push: 0.13, bump: 0.17, splash: 0.12, die: 0.2, boom: 0.22, prop: 0.22, heel: 0.45, roll: 0.16, terrain: 0.4, flash: 0.35, emerge: 0.32, dive: 0.84 };

/** How long these events take at the usual speed. What happens at the same moment counts once. */
export const lasts = (events: readonly Event[]): number => {
  let sum = 0;
  for (let i = 0; i < events.length; i++) {
    const takes = (one: number): number => { const event = events[one]!; return event.t === 'move' ? event.path.length * 0.13 : TAKES[event.t] ?? 0; };
    const chains = together(events, i);
    if (chains.length > 1) {
      sum += Math.max(...chains.map((chain, n) => n * 0.05 + chain.reduce((all, one) => all + takes(one), 0)));
      i = Math.max(...chains.flat());
    } else sum += takes(i);
  }
  return sum;
};

/** How fast the blow is shown, how fast the fall after it, and how long one looks at that. Great creatures take their time by themselves. */
export const tempo = ({ events, last, drowned }: Moment): { blow: number; fall: number; rest: number } => {
  const { boss, pulls } = FOES[last.kind as FoeKind];
  const { fall, rest } = boss ? { fall: pulls ? 1.1 : last.size === 2 ? 0.95 : 1.2, rest: 1.65 } : drowned ? { fall: 0.7, rest: 1.35 } : { fall: 0.5, rest: 1.3 };
  const until = events.findIndex((event) => event.t === 'die' && event.id === last.id);
  return { blow: Math.min(1, Math.max(SLOW, lasts(events.slice(0, until)) / (LONGEST - BREATH - rest))), fall, rest };
};

/** The last blow of a battle once more, slowly and from close by, as at the end of a film. One tap or any key ends it. */
export class Reel {
  private readonly root = document.createElement('div');
  /** Seconds since the picture opened. Nothing goes on while the page is hidden. */
  private time = 0;
  private ends = LONGEST;
  private state: 'dark' | 'runs' | 'shuts' | 'over' = 'dark';
  private fell = false;
  private readonly tempo;
  private finish!: () => void;
  /** It has been seen, or skipped. */
  readonly ended = new Promise<void>((done) => void (this.finish = done));

  constructor(private readonly parent: HTMLElement, private readonly stage: Stage, private readonly view: BattleView, private readonly moment: Moment) {
    this.tempo = tempo(moment);
    this.root.className = 'reel';
    this.root.innerHTML = `<p role="status">${t('Once more')}</p><button type="button" class="skip">${t('Skip')}</button><i></i>`;
    // The whole screen is the button. The tap is over by then, so nothing behind it gets any of it.
    this.root.addEventListener('click', () => this.skip());
    window.addEventListener('keydown', this.key, true);
    parent.append(this.root);
    void this.begin();
  }

  private readonly key = (event: KeyboardEvent): void => {
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    this.skip();
  };

  private async begin(): Promise<void> {
    const { view, stage, moment } = this;
    this.lid('shuts');
    view.speed = 1;
    await view.wait(SHUT);
    if (this.state !== 'dark') return;
    await view.cut(moment.start);
    if (this.state !== 'dark') return;
    view.speed = this.tempo.blow;
    // The signs of the battle are gone while this is seen, and a film has its own frame.
    this.parent.classList.add('filming');
    const goal = moment.cells.at(-1)!;
    const { height } = this.root.querySelector('p')!.getBoundingClientRect();
    stage.near({ cells: moment.cells, goal, share: 1 - (2 * height) / stage.size.h, seconds: LONGEST });
    this.state = 'runs';
    this.lid('opens');
    await view.wait(BREATH * view.speed);
    if (this.state === 'runs') await view.play(moment.events);
  }

  /** The dark closes on where it happens, or opens there. */
  private lid(way: 'opens' | 'shuts'): void {
    const { last, cells } = this.moment;
    const seen = this.view.units.get(last.id)?.at ?? new Vector3(cells.at(-1)!.x, 0, cells.at(-1)!.y);
    const { x, y } = this.stage.toScreen(seen.clone().setY(0.4));
    this.root.style.setProperty('--x', `${Math.round(x)}px`);
    this.root.style.setProperty('--y', `${Math.round(y)}px`);
    this.root.classList.toggle('shuts', way === 'shuts');
    this.root.classList.toggle('opens', way === 'opens');
  }

  update(dt: number): void {
    if (this.state !== 'runs' && this.state !== 'shuts') return;
    const { view, tempo: { fall, rest } } = this;
    this.time += dt;
    if (!this.fell && !view.units.has(this.moment.last.id)) {
      this.fell = true;
      this.ends = Math.min(this.ends, this.time + rest);
      void view.wait(rest * 0.35 * fall).then(() => (this.state === 'runs' ? view.cheer() : undefined));
    }
    if (this.fell) view.speed += (fall - view.speed) * Math.min(1, dt * 5);
    if (this.state === 'runs' && this.time >= this.ends) {
      this.state = 'shuts';
      this.lid('shuts');
    } else if (this.time >= this.ends + SHUT) this.skip();
  }

  skip(): void {
    if (this.state === 'over') return;
    this.state = 'over';
    this.finish();
  }

  /** The page is there. The dark goes, and the board behind it is the one at the end of the battle. */
  async leave(battle: Battle): Promise<void> {
    this.root.classList.add('leaves');
    this.parent.classList.remove('filming');
    setTimeout(() => this.clear(), FADE);
    this.stage.near(null);
    await this.view.cut(battle);
    this.view.speed = 1;
  }

  private clear(): void {
    this.root.remove();
    window.removeEventListener('keydown', this.key, true);
  }

  /** The battle has been left in the middle of it. */
  dispose(): void {
    this.skip();
    this.clear();
    this.parent.classList.remove('filming');
    this.stage.near(null);
  }
}
