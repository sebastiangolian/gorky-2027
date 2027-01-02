import { Vector3 } from 'three';
import { same, step, walk as steps, type Cell, type Dir, DIRS } from './core/grid';
import { remark, type Remark } from './barks';
import { safe } from './core/html';
import { listed, many, small, t, told } from './core/lang';
import type { AttackId } from './game/attacks';
import { allowed, floodRow, puller, run, SEA_DAMAGE } from './game/battle';
import { at, attackOf, blockAt, cellsOf, covered, floods, goalLamps, isAid, isLit, lampsBy, lightOf, pumpBy, reachable, struck, targets, terrain, unitAt, unitById, wardOf, inside, walkable } from './game/board';
import type { GiftId } from './game/gifts';
import { about, aboutThem, aboutTilt, blasts, carried, chestNews, forgotten, growthNews, crossed, crossText, furyNews, hunted, huntersOf, fallNews, idle, inVain, isMarked, lampNews, LESSONS, lessonText, nearsHalf, parting, reasons, redCells, renew, roughNews, snuffed, sumUp, toll, waves, type Lesson } from './lessons';
import { doomed, laneCells, namesLane } from './barrels';
import { costsOf, darkened, foretell, halvedBy, halvedInHand, type Costs } from './foretell';
import { taskOf, whyLost, type Dared } from './game/dares';
import type { FeatId } from './game/feats';
import { pointedAt, type Advice } from './game/advice';
import { helpsOn, helpsThere, type Help } from './game/helps';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind, type WardKind } from './game/kinds';
import { missionById, type Feeling } from './game/missions';
import { goodMove, type Idea, type Heeds } from './game/thinker';
import { hintOf, type Spot } from './hint';
import { fate, saying, striking } from './idea';
import { momentOf } from './game/moment';
import type { Battle, Command, Event, Prop, Unit } from './game/state';
import { fallsIn } from './game/falls';
import type { Marks, Pushed } from './render/board';
import { bestPlace, bestStrike, emptyText, harmText, insteadText, missed, noRoom, noWay, sparedText, spoiling, throughBrine, why, whyNot, wouldKill, wouldKillText } from './reach';
import { Reel } from './reel';
import { portrait } from './render/portraits';
import type { Stage } from './render/stage';
import type { Theme } from './render/themes';
import { BattleView } from './render/view';
import type { Weather } from './render/weather';
import type { Seen } from './ui/balloon';
import { mark, signs } from './ui/marks';
import { Hud, standing, type Forecast, type HudState, type Risk } from './ui/hud';

/** What helps with a riddle after two tries, and how often it did not work out. That is counted here. */
export interface Tried {
  readonly hint: string;
  failed: number;
  fail: () => void;
}

export interface PlayOptions {
  battle: Battle;
  theme: Theme;
  weather?: Weather | undefined;
  goalText: string;
  par?: number | undefined;
  rewinds: number;
  /** A riddle is one turn that can be tried as often as one likes: every step can be undone, and a turn that did not work out as well. */
  riddle?: Tried | undefined;
  /** The chests here hold no salvage any more: the mission has been won before. */
  unpaid?: boolean;
  /** Its chests have certainly been opened before. */
  emptied?: boolean;
  /** The starts of the last turns, if the battle was begun before. */
  turns?: readonly Battle[] | undefined;
  /** What the last steps can be taken back to, if it was begun before. */
  undos?: readonly Battle[] | undefined;
  /** Nobody has won this before. */
  first: boolean;
  /** What is shown once more is heard faintly. */
  sound: (name: string, faintly?: boolean) => void;
  /** What is special about this mission, by turn. */
  tips?: Partial<Record<number, string>>;
  /** What somebody says when the battle begins. */
  opening?: { who: CrewKind; text: string } | null;
  /** What somebody says to whoever tries once more. It stays until it has been read. */
  advice?: Advice | null;
  /** Where there is a light bulb: what else counts there besides the rules, whether the button is explained at once, and whether the whole order can be had. */
  shows?: { heeds?: Heeds | undefined; soon: boolean; moves?: boolean } | undefined;
  /** Lessons that have been shown. New ones are added. */
  learned: string[];
  /** Creatures the player knows. New ones are introduced and added. */
  met: FoeKind[];
  /** Those of them that have not been met for some missions. The first tap on one says again what it does. */
  faded?: ReadonlySet<FoeKind> | undefined;
  /** What people have said in battles. It is added to. */
  said: Set<string>;
  onPause: () => void;
  /** Something can be chosen before the turn begins. */
  onGifts?: ((gifts: readonly GiftId[], take: (gift: GiftId) => void) => void) | undefined;
  /** The moment the battle is decided, before anything is shown, so that closing the page cannot take it away. */
  onDecided: (battle: Battle) => void;
  /** Later, when the last blow has been shown. */
  onEnd: (battle: Battle) => void;
  /** Called after everything that changes the battle, so that it can be kept. */
  onChange: (battle: Battle, rewinds: number, turns: readonly Battle[], undos: readonly Battle[]) => void;
  /** After every command, before it is shown. */
  onPlayed: (before: Battle, command: Command, events: readonly Event[], after: Battle) => FeatId[];
  /** Tricks from an earlier battle that nobody has been praised for yet. */
  unpraised?: readonly FeatId[] | undefined;
  /** These have been praised. */
  onPraised?: ((tricks: readonly FeatId[]) => void) | undefined;
}

/** The explanation of the light bulb. */
const IDEA = LESSONS.find(({ id }) => id === 'idea')!;
/** What the small number at an attack means. */
const USES = LESSONS.find(({ id }) => id === 'uses')!;
/** What the pale frames around a creature mean. */
const CORNERS = LESSONS.find(({ id }) => id === 'corners')!;
/** After so many lamps nobody has to be told any more what lighting one is good for. */
const KINDLED = ['kindled-1', 'kindled-2', 'kindled-3'];
/** While the creatures move, their attacks are new ones, about which nothing is known yet. */
const NOBODY: ReadonlySet<number> = new Set();

/** An order that puts a barrel down. */
const puts = (b: Battle, command: Command): boolean => command.do === 'attack' && attackOf(unitById(b, command.id)!, command.attack).keg === true;

/** An arrow, and whose it is. */
type Track = Pushed & { id: number };

/** Where things go when they are pushed: from their cell to the last one, or into whatever stops them. */
const pushes = (events: readonly Event[], b: Battle): Track[] => {
  const tracks = new Map<number, Track>();
  const wet: Track[] = [];
  for (const [i, event] of events.entries()) {
    if (event.t !== 'push' && event.t !== 'bump') continue;
    const unit = unitById(b, event.id);
    if (!unit) continue;
    // Whoever of the crew falls into the water climbs out where they fell in, which is where they were before.
    const next = events[i + 1];
    if (event.t === 'push' && next?.t === 'splash' && next.id === event.id && unit.side === 'crew' && events[i + 2]?.t === 'push') {
      const from = tracks.get(event.id)?.to ?? { x: unit.x, y: unit.y };
      wet.push({ id: event.id, from, to: event.to, crash: true });
    }
    const track = tracks.get(event.id) ?? { id: event.id, from: { x: unit.x, y: unit.y }, to: { x: unit.x, y: unit.y }, crash: false };
    tracks.set(event.id, event.t === 'push' ? { ...track, to: event.to } : { ...track, to: step(track.to, event.dir), crash: true });
  }
  return [...[...tracks.values()].filter(({ from, to }) => !same(from, to)), ...wet];
};

/** Where everything on a tilting deck goes: most of it one cell, and what is round a long way. */
const slides = (events: readonly Event[]): Track[] => {
  const [first] = events;
  if (first?.t !== 'heel') return [];
  const ways = new Map<number, Track>();
  for (const event of events) {
    if ((event.t !== 'push' || event.drag) && event.t !== 'roll') continue;
    // Something that rolls goes on in the same direction.
    const way = ways.get(event.id);
    ways.set(event.id, { id: event.id, from: way?.from ?? step(event.to, first.dir, -1), to: event.to, crash: false, slides: event.t === 'roll' || way ? 'rolls' : 'slides' });
  }
  return [...ways.values()];
};

/** One mission as the player sees it: taps go in, commands go to the rules, events go to the view. */
/** How many turns can be gone back to after a defeat. */
const KEPT = 5;
/** So many turns at least lie between two reminders that somebody has done nothing. */
const REMIND = 3;
/** An opening line stays for so many milliseconds: longer than a joke, because it is news. */
const GREETING = 5000;
/** Two taps in less than so many milliseconds are one tap of an unsteady finger. They do not answer a warning that nobody can have read. */
const TWICE = 450;
/** So many milliseconds the line about lamps stays when the creatures are done, and the one about a chest. */
const LAMPS = 5000;
/** So long it is said that the dare is lost: it happens once, and the flag alone is easy to miss. */
const LOST_DARE = 8000;
/** For so many milliseconds somebody thinks before the game goes on: with that a slow phone still draws in time. */
const THINK = 8;
/** Nobody has to be told that somebody is thinking if it takes no longer than this. */
const PAUSE = 150;
/** So many seconds at least a trick is praised, unless the player hurries. */
const PRAISE = 1.8;
/** So many seconds all the lamps that are the goal are seen burning at the end. */
const ADMIRE = 1.5;
/** The first sentence, and the next one as well if that says next to nothing. */
const brief = (text: string): string => text.split('. ').reduce((all, one, i, { length }) => (i > 0 && all.length >= 25 ? all : `${all} ${one}${i < length - 1 ? '.' : ''}`.trim()), '');
/** How long somebody needs to read this, in milliseconds. */
export const takes = (text: string): number => Math.max(2000, text.length * 50);

/** Two lines of the card at 320 px, with the name of the creature in front. */
const TWO_LINES = 56;

/** Why the usual blow does not go, and why the other one is held back: only the second where both are too long. */
const refusedText = (gone: string, hurts: string, name: string): string => (!hurts ? gone : `${name}. ${gone} ${hurts}`.length <= TWO_LINES ? `${gone} ${hurts}` : hurts);

export class Play {
  readonly view: BattleView;
  readonly hud: Hud;
  battle: Battle;
  busy = false;
  private awaits = 0;
  /** What is special about this mission, until it has been read: a new creature is introduced first. */
  private tip: string | null = null;
  private tipping = false;
  /** What waits here from another mission, until the first order: it is pointed at before anything else is explained. */
  private news: readonly Help[] = [];
  /** What heals, on a ship that a great creature hangs on: its rules come first, and this when somebody is hurt or in the next turn. */
  private put: readonly Help[] = [];
  /** It is won, all lamps burn, and somebody has seen enough of that. */
  private enough: (() => void) | null = null;
  private hurried = false;
  /** What somebody says to whoever tries once more, until it has been read or closed. */
  private counsel: Advice | null = null;
  /** The player has picked somebody and wants to read about them, so what can wait does. */
  private aside = false;
  /** What is on the panel, and since when. */
  private reading = { text: '', since: 0 };
  /** For how many milliseconds other texts have been there. */
  private readonly beheld = new Map<string, number>();
  /** While the creatures have their turn: how many lamps still burn, as far as it has been shown. */
  private burning: number | null = null;
  /** A creature nobody knows can still be introduced in this turn: something more urgent came first. */
  private owed = false;
  /** How many things have been explained in this turn. */
  private taught = 0;
  /** A tap made while somebody was still walking. The last one counts, and is carried out when they stand. */
  private later: (() => void) | null = null;
  private selected: number | null = null;
  private attack: AttackId | null = null;
  /** The player has picked somebody in this turn. */
  private picked = false;
  /** A command that waits for the second tap, and since when it has been on the screen. */
  private pending: Command | null = null;
  private posed: { what: Command | null; at: number } = { what: null, at: 0 };
  /** The strike that has just been refused. */
  private held: Command | null = null;
  /** A preview that came with the button of an attack all around: no tap on the board has chosen it yet. */
  private unaimed: Command | null = null;
  /** The friend who has just been said to be too far for the bandage. */
  private far: number | null = null;
  /** After a walk that puts a blow on somebody else, or onto something that is only for whoever is hurt: on which board that is so, and what is said. */
  private turned: { battle: Battle; title: string; text: string; struck?: ReadonlySet<number> } | null = null;
  /** Takes away the line about lamps with the next tap or key. */
  private wipe: (() => void) | null = null;
  private looked: number | null = null;
  /** An attack without a use left was meant for that creature, and nothing harmless could take its place. */
  private usedUp: { unit: number; foe: number; attack: AttackId } | null = null;
  /** It was tapped once more: the reason has been read, and now it is about the creature itself. */
  private more = false;
  /** Nobody has read about its kind before. */
  private unread = false;
  /** Nor what the frames around it mean. */
  private framed = false;
  /** The kinds in this battle that one has been reminded of, and the creature that is being done for now. */
  private readonly recalled = new Set<string>();
  private recalls: number | null = null;
  /** The creature being introduced, if that is why it is looked at. */
  private fresh: number | null = null;
  private readonly undos: Battle[];
  private turns: Battle[];
  private rewinds: number;
  private forecast = new Map<number, Forecast>();
  /** Creatures to whom the dark matters now: whoever is looked at, and whom the attack in hand really does only half to. */
  private half: ReadonlySet<number> = NOBODY;
  /** A cell that one of them hides so well that no finger gets to it, although somebody could walk there: there is a button for it. */
  private behind: Cell | null = null;
  /** A lamp or a pump was tapped from too far: where it works from, and the cell to offer. It holds as long as its card is read. */
  private beside: { card: object; cells: Cell[]; to: Cell | null } | null = null;
  /** An attack that nobody chose: a tap on the creature meant it. */
  private quick: Command | null = null;
  /** Where the tap landed that chose it. */
  private tapped: Cell | null = null;
  /** The creature that a blow through brine is meant for. It is aimed at another cell than the one it stands on. */
  private wired: { command: Command; foe: number } | null = null;
  /** Where the creatures' turn would throw people. */
  private thrown: Track[] = [];
  /** Barrels on a ship that somebody sets off before they can roll. */
  private doomed: ReadonlySet<number> = new Set();
  /** People who fall into the sea and are hauled out again. */
  private wet: ReadonlySet<number> = new Set();
  /** The turn from which on somebody may speak again. */
  private quiet = 1;
  /** People whom the rising sea will carry off at the end of the turn. */
  private swept: ReadonlySet<number> = new Set();
  /** Creatures whose attacks will hit nothing. */
  private spent: ReadonlySet<number> = new Set();
  /** Who of the crew will fall when the turn ends, or what they guard will break: as everybody stands, or after the attack in hand. */
  private falls: ReadonlySet<number> = NOBODY;
  private fells: ReadonlySet<number> = NOBODY;
  /** The creatures that whoever is chosen can strike from where they stand. */
  private reached: ReadonlySet<number> = NOBODY;
  /** The creatures that the chosen attack can reach. */
  private within: ReadonlySet<number> = new Set();
  /** What the creatures' turn would do, step by step. */
  private ahead: readonly Event[] = [];
  private over = false;
  /** Somebody is chosen who can still walk, so the large pins must not be in the way. */
  private roams = false;
  /** The last blow is being shown once more. */
  private reel: Reel | null = null;
  /** This battle has been left. Whatever is still being shown must not touch the game any more. */
  private gone = false;
  /** The cell chosen with the arrow keys. Nobody sees it until the first arrow. */
  private cursor: Cell | null = null;
  /** The explanation on the panel until the next command. */
  private lesson: string | null = null;
  /** Which one that is. */
  private topic: Lesson | null = null;
  /** It is about the dark, so the creatures in it are marked. */
  private darkness = false;
  /** The creature the explanation is about. */
  private meant: number | null = null;
  /** Something on the board that was tapped to read about it. */
  private read: { title: string; text: string; /** What lights up on the board. */ lit?: readonly Spot[]; moves?: boolean } | 'tilt' | 'dare' | null = null;
  /** The dare as it is shown at the top. */
  private dare: Dared | undefined;
  /** The clock was tapped and waits for a yes. */
  private asking = false;
  /** The creatures are having their turn. */
  private theirs = false;
  /** Blows are falling, of one side or the other. */
  private blows = false;
  /** The turn in which it was last said that somebody has done nothing. */
  private warned = -Infinity;
  /** Somebody is thinking about what could be done. */
  private thought: { steps: ReturnType<typeof goodMove>; since: number; told: boolean } | null = null;
  /** The orders that are being shown. The first of them waits for a yes. */
  private does: readonly Command[] = [];
  /** The first of two shown steps has been done, and this is the other one. Explanations wait until it is answered. */
  private second = false;
  /** This battle was lost or begun once more, so nobody has to find out by themselves that there is a button for that. */
  private stuck: boolean;
  /** The attack in hand is one that the game has taken for a tap on a creature. Nobody has to put away what they have not chosen. */
  private lent = false;
  /** An attack without a use left has just been tapped. The next tap on a creature says what takes its place. */
  private empty: AttackId | null = null;
  /** Whose attack has run out, and which one, as far as that has been said. */
  private readonly emptied = new Set<string>();
  /** What the small number at the attack in hand means is said with it: nobody has read that before. */
  private counting = false;
  /** So much is left out of what a kind of creature does, when that is said together with a blow: nothing, all but the first sentence, or everything. */
  private trim: 0 | 1 | 2 = 0;
  /** An attack that was swapped for one that reaches. */
  private swapped: { command: Command; from: AttackId } | null = null;
  /** What is marked on the board. */
  private painted: Marks = {};
  /** The screen the board was last fitted to, in which turn, where the panel began, and how many rows are seen. */
  private fitted = { w: 0, h: 0, top: Infinity, bottom: -Infinity, rows: 0, turn: 0 };

  constructor(readonly stage: Stage, private readonly parent: HTMLElement, private readonly options: PlayOptions) {
    this.battle = options.battle;
    // A turn nothing has been done in yet is the battle itself.
    const kept = options.turns ?? [];
    this.turns = kept.length === 0 ? [options.battle] : JSON.stringify(kept.at(-1)) === JSON.stringify(options.battle) ? [...kept.slice(0, -1), options.battle] : [...kept];
    // The same goes for the first step of a turn.
    this.undos = (options.undos ?? []).map((one) => (JSON.stringify(one) === JSON.stringify(this.turns.at(-1)) ? this.turns.at(-1)! : one));
    this.rewinds = options.rewinds;
    this.stuck = options.battle.again === true;
    renew(options.battle, options.learned);
    this.hud = new Hud(parent, {
      select: (id) => this.select(id),
      choose: (attack) => this.choose(attack),
      confirm: () => void this.confirm(),
      cancel: () => this.cancel(),
      undo: () => this.undo(),
      rewind: () => this.askRewind(),
      end: () => this.end(),
      ask: () => this.ask(),
      unveil: () => this.unveil(),
      pause: () => { this.forget(); options.onPause(); },
      tilt: () => this.consult('tilt'),
      dare: () => this.consult('dare'),
      more: () => this.tell(),
      behind: () => this.sneak(),
    });
    this.hud.goalText = options.goalText;
    this.view = new BattleView(stage, this.battle, options.theme, {
      sound: (name) => options.sound(name, this.reel !== null),
      float: (place, text, kind) => this.hud.float(place, stage, text, kind),
    }, options.weather);
    this.selected = this.crew()[0]?.id ?? null;
    this.busy = true;
    this.refresh();
  }

  /** The conversation is over: from now on the player may act. A great creature shows itself, unless it was met just now. */
  begin(met = false): void {
    if (this.gone || !this.busy) return;
    this.busy = false;
    const fresh = this.battle.turn === 1 && this.battle === this.turns.at(-1);
    if (this.battle === this.turns.at(-1)) this.tip = this.told(this.battle);
    if (fresh && this.battle.again && this.options.advice) {
      this.counsel = this.options.advice;
      // It takes the place of what has been said here before.
      this.tip = null;
    } else if (fresh) {
      const there = helpsThere(this.battle);
      const waits = (one: Help): boolean => this.tip !== null && puller(this.battle) !== undefined && one.cells.some((cell) => this.battle.props.some((prop) => isAid(prop) && same(prop, cell)));
      this.put = there.filter(waits);
      this.news = there.filter((one) => !waits(one));
    }
    // A tap too many on the talk is not meant for the board.
    this.awaits = performance.now() + 350;
    if (this.unit) this.hud.iris(this.stage.toScreen(new Vector3(this.unit.x, 0.5, this.unit.y)));
    const boss = this.battle.units.find((unit) => unit.side === 'foe' && FOES[unit.kind as FoeKind].boss);
    if (boss && this.battle.turn === 1 && !met) void this.meet(boss).then(() => this.greet());
    else {
      this.explain();
      this.refresh();
      if (fresh) void this.greet();
    }
    // Kept only now: a page closed during the conversation starts with the conversation again.
    this.options.onChange(this.battle, this.rewinds, this.turns, this.undos);
    // What was done just before a battle was left has not been praised yet.
    this.praise.push(...(this.options.unpraised ?? []));
    this.applaud();
    this.offer();
  }

  /** What was put off can be told now, if it is still there. */
  private bring(): void {
    if (this.put.length === 0 || (this.battle.turn === 1 && this.crew().every(({ hp, maxHp }) => hp >= maxHp))) return;
    const there = helpsThere(this.battle);
    const told = this.put.filter(({ id }) => there.some((one) => one.id === id));
    this.put = [];
    this.news = told;
    if (told.length > 0) void this.greet(true);
  }

  /** When the board is there, somebody says what is new here, or what they know since the last time. A tap before that is no reason to be silent, an order is. */
  private async greet(late = false): Promise<void> {
    const { battle, options: { opening } } = this;
    // What somebody says about a thing goes with it.
    const about = (helps: readonly Help[]): boolean => helps.some(({ says }) => says === opening?.text);
    if (!opening || (late ? !about(this.news) : battle.turn > 1 || about(this.put))) return;
    await this.view.wait(this.hud.opening ? 1 : 0.2);
    const speaker = this.crew().find(({ kind }) => kind === opening.who);
    if (speaker && !this.gone && !this.busy && this.battle === battle) this.bark({ id: speaker.id, text: opening.text, at: 0 }, true, GREETING);
  }

  private offer(): void {
    const { gifts } = this.battle;
    if (gifts?.length) this.options.onGifts?.(gifts, (gift) => void this.send({ do: 'gift', gift }));
  }

  /** One text at a time: first what cannot wait, then a creature nobody knows, one in a turn, then everything else. */
  private explain(begins = true): void {
    if (begins) this.owed = true;
    // The page with the gifts lies on top. Afterwards it can be read.
    if (this.battle.gifts?.length) return;
    if (this.options.learned.includes('walk') && this.teach(true)) return;
    if (this.meetCross()) return;
    if (this.news.length > 0 || this.counsel) return;
    const foe = this.owed ? this.stranger() : undefined;
    // What the player is aiming or reading lies on top. The card would count as read without having been seen, so it waits for the next order.
    if (foe && (this.attack || this.pending || this.asking || this.read || this.looked !== null)) return;
    this.owed = false;
    if (foe) {
      this.options.met.push(foe.kind as FoeKind);
      this.looked = this.fresh = foe.id;
    }
    if (this.looked === null) this.teach();
  }

  private scene(): { threatened: boolean; canRewind: boolean; helps: boolean; crossed: boolean; unpaid: boolean } {
    return { unpaid: this.options.unpaid === true, crossed: this.crosses(), threatened: this.anybodyHit(), canRewind: this.rewinds > 0 && this.battle !== this.turns[0], helps: this.asks && (this.stuck || this.options.shows?.soon === true) };
  }

  /** There is a red cross on the board: whoever is chosen is hunted, and can walk to where that does not help. */
  private crosses(): boolean {
    return this.unit?.side === 'crew' && !this.unit.moved && this.chased(this.unit).length > 0;
  }

  /** The cells with a red cross. For each of them the turn is played to its end, so on one board that is done once for everybody. */
  private chased(unit: Unit): readonly number[] {
    const { battle } = this;
    if (huntersOf(battle, unit).length === 0) return [];
    if (this.crossings?.battle !== battle || this.crossings.id !== unit.id) this.crossings = { battle, id: unit.id, cells: hunted(battle, unit, reachable(battle, unit).filter(({ path }) => path.length > 0)).map((cell) => at(battle, cell)) };
    return this.crossings.cells;
  }
  private crossings: { battle: Battle; id: number; cells: readonly number[] } | null = null;

  /** The board is another one now. What was explained may not be on it, and comes back when it is. */
  private recheck(): void {
    const told = this.current;
    if (!told) return;
    this.meant = told.who?.(this.battle)?.id ?? null;
    if (told.when(this.battle, this.scene())) return;
    this.lesson = null;
    this.unlearn(told);
  }

  /** The explanation on the panel, or the one that waits there for somebody who can do it. */
  private get current(): Lesson | null {
    return this.lesson === null ? null : this.topic ?? null;
  }

  /** It comes back when it is true again. */
  private unlearn({ id }: Lesson): void {
    const at = this.options.learned.indexOf(id);
    if (at < 0) return;
    this.options.learned.splice(at, 1);
    this.taught -= 1;
  }

  /** Whoever is chosen reads the explanation. After somebody has been picked, one that not everybody can follow waits for those who can. */
  private get speaks(): boolean {
    const { current: held } = this;
    return this.lesson !== null && (!this.aside || !held?.by || held.by(this.battle).some(({ id }) => id === this.selected));
  }

  /** An order has been given. What only some can do is not over with that: it comes back until somebody has done it, or until nobody can any more. */
  private pass(before: Battle, events: readonly Event[], after: Battle): void {
    const { current: held } = this;
    this.lesson = null;
    if (!held?.followed || held.followed(before, events)) return;
    if (held.when(after, { threatened: false, canRewind: false }) || !this.known(lessonText(held, before))) this.unlearn(held);
  }

  /** A sign that is only there for whoever is chosen is explained when it can be seen for the first time. */
  private meetCross(): boolean {
    const { learned } = this.options;
    const { current: held } = this;
    if (!learned.includes('walk') || learned.includes('cross') || held?.urgent || !this.crosses()) return false;
    return this.teach(true, LESSONS.filter(({ id }) => id === 'cross'));
  }

  /** Picks the next thing to explain, if there is one on the board. */
  private teach(urgent = false, lessons = LESSONS): boolean {
    const scene = this.scene();
    // Something more urgent takes the place of what nobody has followed yet.
    if (this.current?.followed && this.current.when(this.battle, scene)) this.unlearn(this.current);
    // The mission itself comes first, and more than two new things in one turn nobody remembers.
    const waits = this.tip !== null && this.options.learned.includes('walk');
    const next = lessons.find((lesson) => (lesson.urgent || lessons !== LESSONS || (!urgent && this.taught < 2 && !waits)) && !this.options.learned.includes(lesson.id) && lesson.when(this.battle, scene));
    this.topic = next ?? null;
    this.lesson = next ? t(next.text, next.parts?.(this.battle)) : null;
    this.darkness = next?.id === 'dark';
    this.meant = next?.who?.(this.battle)?.id ?? null;
    if (next) {
      this.options.learned.push(next.id);
      this.taught += 1;
    }
    return next !== undefined;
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
    // Whatever was tapped meanwhile was meant for a board nobody had seen. Kept, it would be done after the next order.
    this.later = null;
    this.explain();
    this.refresh();
  }

  /** The creatures of a kind that nobody has told about yet. They are introduced one in a turn, so until then they have a sign. */
  private get strangers(): ReadonlySet<number> {
    const { learned, met } = this.options;
    return !learned.includes('walk') ? NOBODY : new Set(this.battle.units.filter(({ side, kind }) => side === 'foe' && !met.includes(kind as FoeKind)).map(({ id }) => id));
  }

  /** One creature the player has not seen before, but not before the player knows how to walk. */
  private stranger(): Unit | undefined {
    if (!this.options.learned.includes('walk')) return undefined;
    // Nobody needs to know what will be gone in a moment.
    const { goal, turn } = this.battle;
    if (goal.kind === 'survive' && turn >= goal.turns) return undefined;
    return this.battle.units.find((unit) => unit.side === 'foe' && !this.options.met.includes(unit.kind as FoeKind));
  }

  get theme(): Theme {
    return this.options.theme;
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
    if (this.pending !== this.posed.what) this.posed = { what: this.pending, at: performance.now() };
    const marks: Marks = {};
    this.forecast = new Map();
    this.half = NOBODY;
    this.within = NOBODY;
    this.falls = this.fells = this.reached = NOBODY;
    if (!this.busy && !this.over) {
      const coming = this.foresee();
      Object.assign(marks, redCells(battle, this.ahead, this.looked === this.fresh ? null : this.looked));
      const row = waves(battle);
      if (row !== null) marks.flood = Array.from({ length: battle.w }, (_, x) => ({ x, y: row })).filter((cell) => terrain(battle, cell) !== 'wall').map((cell) => at(battle, cell));
      if (this.pending && this.pending.do !== 'end') {
        this.aimAt(this.pending, marks);
        if (this.showing && this.pending.do === 'move') {
          // Nothing has changed yet, so all the numbers stay. The frames say where to go, and what the blow after that will hit.
          this.forecast = coming;
          marks.pushed = this.dimmed(this.thrown);
          marks.here = [at(battle, this.pending.to)];
          marks.aim = this.meets();
        }
      }
      else if (unit && this.attack) {
        const cells = targets(battle, unit, this.attack);
        marks.aim = cells.map((cell) => at(battle, cell));
        const wet = throughBrine(battle, unit, this.attack);
        this.within = new Set([...cells.flatMap((cell) => unitAt(battle, cell)?.id ?? []), ...wet.keys()]);
        marks.prey = [...cells.filter((cell) => unitAt(battle, cell)?.side === 'foe'), ...[...wet.keys()].flatMap((id) => cellsOf(unitById(battle, id)!).filter((cell) => terrain(battle, cell) === 'brine'))].map((cell) => at(battle, cell));
        this.half = new Set([...halvedInHand(battle, unit, this.attack, cells), ...[...wet].flatMap(([id, half]) => (half ? [id] : []))]);
      }
      else if (unit && !unit.moved && (this.looked === null || this.looked === this.fresh)) {
        marks.walk = reachable(battle, unit).filter(({ path: way }) => way.length > 0).map((cell) => at(battle, cell));
        marks.hunted = this.chased(unit);
      }
      // Once somebody is picked, one sees at once what is about them. Where they could go, everything stays as red as it is.
      if (unit && this.picked && !this.pending && !this.attack && (this.looked === null || this.looked === this.fresh)) {
        const theirs = new Set([...aboutThem(battle, this.ahead, unit), ...(marks.walk ?? []), at(battle, unit)]);
        marks.faint = [...(marks.danger ?? [])].filter((cell) => !theirs.has(cell));
      }
      if (!this.pending || this.pending.do === 'end') {
        this.forecast = coming;
        // Where people would be thrown or dragged.
        marks.pushed = this.dimmed(this.thrown);
      }
      if (this.pending && this.pending.do !== 'end') {
        // Of what is being shown, all the steps count: the one after this may be what saves them, or what does not.
        this.falls = this.doomedBy(this.showing ? this.does : [this.pending]);
        this.fells = this.goneFrom(run(battle, this.pending).battle);
      } else this.falls = new Set([...this.forecast].flatMap(([id, { dies }]) => (dies && unitById(battle, id)?.side !== 'foe' ? [id] : [])));
      if (unit && !unit.acted) this.reached = new Set(unit.attacks.filter((id) => unit.charges[id] !== 0 && attackOf(unit, id).damage > 0).flatMap((id) => [...targets(battle, unit, id).flatMap((cell) => unitAt(battle, cell)?.id ?? []), ...throughBrine(battle, unit, id).keys()]));
      const looked = this.looked === null ? undefined : unitById(battle, this.looked);
      if (!this.pending && ((looked && !this.attack) || (this.darkness && this.lesson !== null))) {
        const light = lightOf(battle);
        this.half = new Set(battle.units.filter((one) => one.side === 'foe' && (one === looked || (this.darkness && this.lesson !== null)) && !isLit(battle, one, light)).map(({ id }) => id));
      }
      // Where the creature could go after its attack.
      if (looked && !this.pending) marks.reach = reachable(battle, looked).filter(({ path: way }) => way.length > 0).flatMap((cell) => cellsOf({ ...cell, size: looked.size })).map((cell) => at(battle, cell));
      if (unit && !this.pending) marks.chosen = [at(battle, unit)];
      if (typeof this.read === 'object' && this.read?.lit) marks.glow = this.read.lit;
      if (this.besideNow) marks.stand = this.besideNow.cells.map((cell) => at(battle, cell));
      if (this.telling) marks.here = (this.counsel ? pointedAt(this.counsel, battle) : this.news.flatMap(({ cells }) => cells)).map((cell) => at(battle, cell));
    }
    if (this.cursor && !this.busy) marks.cursor = [at(battle, this.cursor)];
    this.roams = !this.busy && !this.over && this.pending?.do !== 'end' && this.walkers().some(({ id }) => id === this.selected);
    this.painted = marks;
    this.view.mark(marks);
    this.trim = 0;
    this.hud.draw(this.state());
    // With a blow it takes three lines at most, or four on a narrow phone: the blow is what one wants to read.
    while (this.pending && this.recalls !== null && !this.busy && this.trim < 2 && this.hud.lines > (this.fitted.w < 360 ? 4 : 3)) {
      this.trim = this.trim === 0 ? 1 : 2;
      this.hud.draw(this.state());
    }
    // The lane of what tilts the ship, while somebody reads about it or looks at it: known only once the panel has its words.
    const lane = this.busy || this.over ? [] : laneCells(battle);
    if (lane.length > 0 && (this.looked === puller(battle)!.id || namesLane(this.reading.text))) {
      marks.lane = lane;
      this.view.mark(marks);
    }
    // What nobody has read is said another time.
    if (this.trim === 2) this.recalled.delete(unitById(battle, this.recalls!)!.kind);
    // First the card of a creature does without what is known, and what is said of an old one is only how it begins.
    if ((this.looked !== null || this.recalls !== null) && !this.busy && this.hud.crammed) this.hud.draw(this.state(true));
    // There is room for every text, so the board keeps still as long as somebody plays. The head line may take more in another turn.
    const { w, h, top, bottom, rows } = this.fitted;
    const free = this.hud.free(w, h);
    const later = this.fitted.turn !== battle.turn;
    this.fitted.turn = battle.turn;
    // Rows that have gone under need no room: the camera comes nearer, or goes back if the turn is taken back.
    if (!this.busy && rows > 0 && rows !== this.rows()) this.resize(w, h, !this.view.still);
    else if (later && (free.bottom < bottom - 1 || free.top > top + 1)) this.resize(w, h);
  }

  /** Who of the crew falls through these orders, or would when the turn ends after them. The sign goes away as soon as an order that saves them is being aimed. */
  private doomedBy(orders: readonly Command[]): ReadonlySet<number> {
    const after = orders.reduce((now, command) => run(now, command).battle, this.battle);
    return this.goneFrom(after.result === 'playing' ? run(after, { do: 'end' }).battle : after);
  }

  /** Who of the crew is not there any more, and what is guarded if it broke. */
  private goneFrom(then: Battle): ReadonlySet<number> {
    const ward = wardOf(this.battle);
    return new Set([...this.crew().filter(({ id }) => !unitById(then, id)).map(({ id }) => id), ...(ward && wardOf(then)?.hp === 0 ? [ward.id] : [])]);
  }

  /** What the creatures' turn will do to people where they stand now. */
  private foresee(): Map<number, Forecast> {
    const { coming, events, swept, thrown, doomed } = this.outlook(this.battle);
    this.ahead = events;
    this.swept = swept;
    this.spent = idle(this.battle, events);
    this.thrown = thrown;
    this.doomed = doomed;
    this.wet = new Set(events.flatMap((event) => (event.t === 'splash' && this.crew().some(({ id }) => id === event.id) ? [event.id] : [])));
    return coming;
  }

  /** The same for any battle, such as the one there will be after an order. */
  private outlook(battle: Battle): { coming: Map<number, Forecast>; events: readonly Event[]; swept: ReadonlySet<number>; thrown: Track[]; doomed: ReadonlySet<number> } {
    const coming = new Map<number, Forecast>();
    const { battle: after, events } = run(battle, { do: 'end' });
    const { swept, moves } = carried(events);
    const tilt = events.findIndex(({ t }) => t === 'heel');
    const rises = events.findIndex(floods);
    const washed = battle.units.filter(({ id, side }) => side === 'crew' && swept.has(id) && unitById(after, id));
    /** Before the sea and the deck: that is what the blows do. */
    const blown = (event: Event): boolean => [tilt, rises].every((from) => from < 0 || events.indexOf(event) < from);
    /** Where the water picks somebody up. After a tilt that is not where they slid to, so the arrow begins where they stand now. */
    const lifted = (unit: Unit): Cell => (tilt < 0 ? events.slice(0, rises).reduce<Cell>((place, event) => (event.t === 'push' && event.id === unit.id ? event.to : place), unit) : unit);
    const slid = tilt < 0 ? [] : slides(events.slice(tilt)).filter(({ id }) => !washed.some((unit) => unit.id === id) && [...battle.units, ...battle.props].some((one) => one.id === id));
    // Before the deck tilts one sees where everything goes, also those who go over the side. A creature that is pushed first slides from there, so its push is shown as well.
    const thrown = pushes(moves.filter(({ id }) => unitById(battle, id)?.side === 'crew' || slid.some((one) => one.id === id)).filter(blown), battle);
    const all = [...thrown, ...slid, ...washed.map((unit) => { const { x, y } = unitById(after, unit.id)!; const from = lifted(unit); return { id: unit.id, from: { x: from.x, y: from.y }, to: { x, y }, crash: false, swept: true }; }).filter(({ from, to }) => !same(from, to))];
    for (const unit of battle.units) {
      // One that blows itself up is no surprise. One that is hit by its own side is.
      if (!this.options.riddle && unit.intents.some(({ attack }) => attackOf(unit, attack).last)) continue;
      if (events.some((event) => event.t === 'leave' && event.id === unit.id)) {
        coming.set(unit.id, { loss: 0, dies: false, heal: 0, threat: true, leaves: true });
        continue;
      }
      const later = unitById(after, unit.id);
      const { loss, heal } = toll(unit, later, events);
      const strikes = events.findIndex((event) => event.t === 'attack' && event.id === unit.id);
      const late = !later && strikes >= 0 && strikes < events.findIndex((event) => event.t === 'die' && event.id === unit.id);
      if (loss > 0 || heal > 0) coming.set(unit.id, { loss, dies: !later, heal, threat: true, late });
    }
    this.watch(coming, after, true);
    if (battle === this.battle) this.parting = parting(battle, events, after);
return { coming, events, swept, thrown: all, doomed: doomed(battle, events) };
  }

  /** What there is to say when the creatures that are left go by themselves. */
  private parting: string | null = null;

  /** Says what has been done well. In the creatures' turn, or after the last blow, there is nothing to order, so it covers nothing that is needed. */
  private applaud(): void {
    if (this.praise.length === 0) return;
    this.hud.toast(this.praise);
    this.options.onPraised?.(this.praise);
    this.options.sound('trick');
    this.praise = [];
  }

  /** The rows that are shown since this turn began. */
  private seen = 0;

  /** Nobody was left to fight, so the crew did the rest by themselves. */
  alone = false;

  /** Chests that were still shut when nobody was left to fight. The crew went and got them. */
  fetched = 0;

  /** Tricks that are praised when this turn is over: until then every line on the screen is needed. */
  private praise: FeatId[] = [];

  /** The thing to guard, among those who are about to lose health. */
  private watch(coming: Map<number, Forecast>, after: Battle, threat: boolean): void {
    const ward = wardOf(this.battle);
    const left = wardOf(after)?.hp ?? 0;
    if (ward && left < ward.hp) coming.set(ward.id, { loss: ward.hp - left, dies: left === 0, heal: 0, threat });
  }

  private anybodyHit(): boolean {
    const coming = this.foresee();
    return this.crew().some(({ id }) => coming.has(id));
  }

  private anybodyFalls(): boolean {
    const coming = this.foresee();
    const ward = wardOf(this.battle);
    if (ward && coming.get(ward.id)?.dies) return true;
    return this.crew().some(({ id }) => coming.get(id)?.dies);
  }

  /** On a crowded deck the arrows of the others step back once somebody has been picked. Those that the order changes stay as they are. */
  private dimmed(tracks: readonly Track[]): Track[] {
    if (!this.battle.heel || !this.unit || !(this.picked || this.attack || this.pending)) return [...tracks];
    const known = (one: Track): boolean => this.thrown.some(({ id, from, to }) => id === one.id && same(from, one.from) && same(to, one.to));
    return tracks.map((one) => (one.id !== this.unit!.id && known(one) ? { ...one, faint: true } : one));
  }

  private aimAt(command: Command, marks: Marks): void {
    const { battle } = this;
    const { battle: after, events } = run(battle, command);
    marks.pushed = pushes(events, battle);
    // Where the deck would take everybody after that. A slide can finish what a push begins.
    const then = after.result === 'playing' && (after.heel || puts(battle, command)) ? this.outlook(after) : null;
    // Whoever is pushed by a creature before they slide has two arrows. Whoever only comes out with this attack stands nowhere yet, and has none.
    if (then) marks.pushed = [...marks.pushed, ...this.dimmed(then.thrown).filter(({ id }, _, all) => all.some((one) => one.id === id && one.slides) && (unitById(battle, id) || after.props.some((prop) => prop.id === id)))];
    // The signs on the barrels are about the same board as the arrows.
    this.doomed = then?.doomed ?? NOBODY;
    // Something that is only put down changes nothing until the turn ends.
    if (then && puts(battle, command)) this.forecast = then.coming;
    // An explosion reaches further than the attack that sets it off, and puts lamps out.
    marks.aim = blasts(battle, events);
    marks.danger = [...(marks.danger ?? []), ...darkened(events).map((lamp) => at(battle, lamp))];
    for (const unit of battle.units) {
      const later = unitById(after, unit.id);
      const { loss, heal } = toll(unit, later, events);
      if (loss > 0 || heal > 0) this.forecast.set(unit.id, { loss, heal, dies: !later, threat: false });
    }
    this.watch(this.forecast, after, false);
    this.outlast(after, then?.coming, command.do === 'attack');
    if (command.do === 'move') marks.chosen = [at(battle, command.to)];
    else {
      // What gets light from it, and who loses the crust.
      const [now, then] = [lightOf(battle), lightOf(after)];
      marks.lit = then.flatMap((light, i) => (light === 1 && now[i] !== 1 && battle.terrain[i] !== 'wall' ? [i] : []));
      this.half = halvedBy(events);
    }
    if (command.do === 'attack') {
      const unit = unitById(battle, command.id)!;
      const attack = attackOf(unit, command.attack);
      const aim = targets(battle, unit, command.attack).find((cell) => same(cell, command.at))!.aim;
      marks.chosen = struck(attack, covered(battle, unit, attack, aim)).map((cell) => at(battle, cell));
      if (attack.heal) marks.chosen = [at(battle, command.at)];
    }
    if (command.do === 'pump') {
      // What it is good for is seen when the turn ends, so that is what the board shows.
      const { coming, thrown } = this.outlook(after);
      this.forecast = coming;
      marks.pushed = this.dimmed(thrown);
      delete marks.flood;
      marks.chosen = battle.props.filter(({ id }) => id === command.pump).map((pump) => at(battle, pump));
    }
    if (command.do === 'kindle') {
      const lamp = battle.props.find(({ id }) => id === command.lamp);
      if (lamp) marks.chosen = [at(battle, lamp)];
    }
  }

  /**
   * Which creatures will not outlive the turn, as the board will be after what is being aimed: those that it does nothing to keep their
   * sign, and of those that it hits one sees that something will finish them. After a blow, also who of the crew is still to be hurt.
   */
  private outlast(after: Battle, known?: Map<number, Forecast>, attacked = false): void {
    if (after.result !== 'playing') return;
    for (const [id, coming] of known ?? this.outlook(after).coming) {
      const now = this.forecast.get(id);
      // Of the crew, and of what they guard, one sees what they will still lose after this blow. Its own number stays in front.
      if (unitById(this.battle, id)?.side !== 'foe') {
        if (!attacked || coming.loss === 0) continue;
        if (!now) this.forecast.set(id, coming);
        else if (!now.threat && !now.dies) this.forecast.set(id, { ...now, then: coming.loss });
        continue;
      }
      if (!(coming.dies || coming.leaves)) continue;
      if (!now) this.forecast.set(id, coming);
      else if (!now.threat && !now.dies) this.forecast.set(id, { ...now, ...(coming.leaves ? { leaves: true } : { soon: true }) });
    }
  }

  /** What the walk that is being shown is for: the cells that the attack after it will hit, the lamp or the pump. */
  private meets(): number[] {
    const [first, second] = this.does;
    if (second?.do === 'kindle' || second?.do === 'pump') return this.battle.props.filter(({ id }) => id === (second.do === 'kindle' ? second.lamp : second.pump)).map((prop) => at(this.battle, prop));
    if (!first || second?.do !== 'attack') return [];
    const there = run(this.battle, first).battle;
    const unit = unitById(there, second.id)!;
    const attack = attackOf(unit, second.attack);
    return struck(attack, covered(there, unit, attack, targets(there, unit, second.attack).find((cell) => same(cell, second.at))!.aim)).map((cell) => at(there, cell));
  }

  /** What the faces on the buttons say: who is about to be hit, who is hurt, and who is about to do something. */
  private feelings(): Record<number, Feeling> {
    return Object.fromEntries(this.crew().map((unit): [number, Feeling] => {
      const coming = this.forecast.get(unit.id);
      if (this.battle.result === 'won' || (coming && coming.heal > 0 && coming.loss === 0 && !coming.then)) return [unit.id, 'glad'];
      // While an order that saves them is waiting for its yes, they are only worried.
      if (coming?.dies && this.falls.has(unit.id)) return [unit.id, 'surprised'];
      if ((coming && (coming.loss > 0 || coming.then)) || unit.hp <= unit.maxHp / 3) return [unit.id, 'worried'];
      return [unit.id, this.attack && unit.id === this.unit?.id ? 'stern' : 'calm'];
    }));
  }

  /**
   * A creature that was tapped. First only why whoever is chosen does not get to it, and what it is if nobody has read that before.
   * With the button for more all about it, and in words what the signs on the board only show for whoever is looked at. `short` is without what
   * is on the board as well.
   */
  private card(foe: Unit, short: boolean): NonNullable<HudState['hint']> {
    const { battle, unit } = this;
    const info = FOES[foe.kind as FoeKind];
    const fresh = this.fresh === foe.id;
    const picture = portrait(foe.kind);
    const gone = this.usedUp && this.usedUp.unit === unit?.id && this.usedUp.foe === foe.id && unit.charges[this.usedUp.attack] === 0 ? this.usedUp.attack : null;
    const reason = !unit ? '' : this.attack ? `${t('Out of reach.')} ${why(battle, unit, this.attack, foe)}` : gone ? refusedText(emptyText(gone, attackOf(unit, gone).name), harmText(battle, unit, foe), info.name) : whyNot(battle, unit, foe);
    if (!fresh && !this.more && reason) return { title: `${info.name}.`, text: `${reason}${this.unread || this.recalls === foe.id ? ` ${info.text}` : ''}${this.framed ? ` ${t(CORNERS.text)}` : ''}`, picture };
    const text: string[] = [];
    const coming = this.forecast.get(foe.id);
    const blow = foe.intents.map(({ attack }) => attackOf(foe, attack).damage).filter((damage) => damage > 0);
    if (!fresh && this.spent.has(foe.id) && blow.length > 0) text.push(`${signs('said', mark('plan spent', safe(blow[0]!)))} ${t('Its blow hits nobody now.')}`);
    if (!fresh && !isLit(battle, foe)) text.push(`${signs('said', mark('dark', '½'))} ${t('Half damage in the dark.')}`);
    if (!fresh && coming?.threat && coming.loss > 0 && !coming.leaves) text.push(coming.dies ? t('Falls by itself when the turn ends.') : t('Loses {n} by itself when the turn ends.', { n: coming.loss }));
    if (!fresh && coming?.leaves) text.push(t('Goes into the water by itself.'));
    if (foe.stuck === battle.turn) text.push(t('It is stuck and will do nothing this turn.'));
    if (foe.intents.length > (info.boss && this.more ? 0 : 1)) text.push(t('This turn: {attacks}.', { attacks: foe.intents.map(({ attack }) => `${attackOf(foe, attack).name} ${attackOf(foe, attack).damage}`).join(t(', then ')) }));
    const bolt = info.boss ? helpsOn(battle).find(({ kind }) => kind === 'bolt') : undefined;
    const kind = `${info.text}${info.later && (this.more || nearsHalf(foe)) ? ` ${info.later}` : ''}${bolt ? ` ${bolt.text}` : ''}`;
    // Of one that is new, what it is comes first. Of any other what it does now: the rest may be longer than the panel.
    if (fresh) text.unshift(kind);
    else text.push(kind);
    if (!short && info.move > 0 && (!fresh || this.options.met.length <= 3)) text.push(t(CORNERS.text));
    return { title: fresh ? `${t('New:')} ${info.name}.` : `${info.name}, ${t('{hp} of {most} health', { hp: foe.hp, most: foe.maxHp })}.`, text: text.filter(Boolean).join(' '), picture };
  }

  /** Whom a walk of somebody else has just put a blow on. */
  private get struckNow(): ReadonlySet<number> {
    return !this.busy && this.turned?.battle === this.battle ? this.turned.struck ?? NOBODY : NOBODY;
  }

  /** `short` leaves out of the card of a creature what there is no room for. */
  private state(short = false): HudState {
    const { unit, battle } = this;
    let hint: HudState['hint'] = null;
    let confirm: string | null = null;
    const risk = this.risks;
    // What becomes of the dare is not given away before the blow has been seen.
    if (!this.busy || !this.dare) this.dare = battle.dare;
    if (this.asking) {
      const to = this.battle === this.turns.at(-1) ? this.battle.turn - 1 : this.battle.turn;
      hint = { title: t('Back to the start of turn {turn}?', { turn: to }), text: many(this.rewinds, 'This can be done once.', '{n} left.') };
      confirm = t('Go back');
    } else if (this.over) hint = { title: '', text: '' };
    else if (this.busy) hint = { title: '', text: this.theirs ? t('Tap the board to go faster.') : '' };
    else if (this.pending) {
      hint = this.showing ? this.offered(this.pending) : this.describe(this.pending);
      const known = this.pending.do === 'attack' ? unitById(battle, this.recalls ?? -1) : undefined;
      if (known && this.trim < 2) {
        const { name, text } = FOES[known.kind as FoeKind];
        hint = { ...hint, text: `${hint.text} ${name}: ${small(this.trim === 1 ? text.replace(/([.!?]) .*$/, '$1') : short ? brief(text) : text)}` };
      }
      if (risk && hint.title !== t('That is the end of the dare.') && !hint.text.includes(t('That wins the mission, but not the dare.'))) hint = { ...hint, text: `${hint.text} ${t('That is the end of the dare.')}` };
      if (this.held === this.pending && (this.harms || this.snuffs)) hint = { ...hint, text: `<i class="harm">${this.heldBack}</i> ${hint.text}` };
      confirm = { kindle: t('Light|do'), pump: t('Pump|do'), end: t('End'), attack: t('Go|do'), move: t('Go|do'), gift: t('Go|do') }[this.pending.do];
    } else if (this.looked !== null && unitById(battle, this.looked)) {
      hint = this.card(unitById(battle, this.looked)!, short);
    } else if (this.read === 'dare') hint = battle.dare ? { title: `${taskOf(battle.dare)}.`, text: standing(battle.dare, battle, risk) } : null;
    else if (this.read) hint = this.read === 'tilt' ? aboutTilt(battle, this.stage.sideways) : this.read;
    else if (unit && this.attack) hint = { title: `${safe(attackOf(unit, this.attack).name)}.`, text: `${safe(told(attackOf(unit, this.attack).text))}${['line', 'beam', 'lob'].includes(attackOf(unit, this.attack).shape) ? ` ${t('Reaches {n} cells.', { n: attackOf(unit, this.attack).range })}` : ''}${this.counting ? ` ${t(USES.text)}` : ''}` };
    // A blow that has moved onto somebody comes before anything there is to explain.
    else if (this.turned?.struck && this.turned.battle === battle) hint = this.turned;
    else if (this.parting) hint = { title: '', text: this.parting };
    else if (this.speaks) hint = { title: '', text: this.current ? lessonText(this.current, battle) : this.lesson! };
    else if (this.turned?.battle === battle) hint = this.turned;
    else if (this.counsel && !this.aside) hint = { title: `${CREW[this.counsel.who].name}:`, text: this.counsel.text, picture: portrait(this.counsel.who), closes: true };
    else if (this.news.length > 0 && !this.aside) hint = { title: '', text: this.news.map((one) => `${missionById(one.from)!.name}: ${small(one.name)}.${this.news.length > 1 ? '' : ` ${one.text}`}`).join(' ') };
    // The text of a riddle stays until there is nothing left to do.
    else if (this.tip !== null && !this.aside && !(this.options.riddle && this.done) && !this.grave) hint = { title: '', text: this.tip };
    else if (unit) {
      const text = this.advice(unit);
      // This is about everybody, not about whoever happens to be chosen.
      hint = { title: text === t('Everybody is done. End the turn.') ? '' : `${CREW[unit.kind as CrewKind].name}.`, text };
    }
    if (this.thought?.told) hint = { title: '', text: t('Let us think…') };
    if (this.tip !== null && hint?.text === this.tip) this.tipping = true;
    this.behold(hint?.text ?? '');
    return { battle, lit: this.burning ?? goalLamps(battle).filter(({ lit }) => lit).length, harm: this.harmed || null, spares: this.costs.spares, fatal: this.fatal, vain: this.vain, snuffs: this.snuffs, dare: this.dare, risk, par: this.options.par, selected: unit, attack: this.attack, hint, idea: this.thought ? 'thinks' : !this.asks ? null : this.lesson === t(IDEA.text) ? 'new' : 'waits', confirm, more: this.busy || this.over || !this.subject || (this.looked !== null && (this.more || this.fresh === this.looked)) ? null : this.unknown ? 'new' : 'known', behind: this.behind ? 'it' : this.besideNow?.to ? 'beside' : null, busy: this.busy || this.over, locked: this.over || (this.busy && this.theirs), canUndo: this.undos.length > 0, rewinds: this.rewinds, canRewind: this.battle !== this.turns[0], falls: this.falls, fells: this.fells, struck: this.struckNow, feelings: this.feelings(), done: this.done, sideways: this.stage.sideways };
  }

  /** Keeps count of how long every text has been on the panel. */
  private behold(text: string): void {
    const { reading } = this;
    if (reading.text === text) return;
    const now = performance.now();
    this.beheld.set(reading.text, (this.beheld.get(reading.text) ?? 0) + now - reading.since);
    this.reading = { text, since: now };
  }

  /** Has this been there for long enough? */
  private known(text: string): boolean {
    const { reading } = this;
    return (this.beheld.get(text) ?? 0) + (reading.text === text ? performance.now() - reading.since : 0) >= takes(text);
  }

  /**
   * Whoever picks somebody wants to read about them. What has stood on the panel gives way, and comes back after the next order if
   * nobody can have read it by now. What cannot wait stays, and so does the text of a riddle.
   */
  private giveWay(): void {
    if (this.options.riddle) return;
    const lesson = this.current;
    if (lesson?.urgent) return;
    // What not everybody can do waits for whoever can.
    if (lesson && !(lesson.followed && lesson.when(this.battle, this.scene()))) {
      if (!this.known(lessonText(lesson, this.battle))) this.unlearn(lesson);
      this.lesson = null;
      this.meant = null;
      this.darkness = false;
    }
    this.aside = true;
    this.tipping = false;
    if (this.tip !== null && this.known(this.tip)) this.tip = null;
    if (this.counsel && this.known(this.counsel.text)) this.counsel = null;
  }

  /** Whom of ours what is being aimed costs health, and what is guarded: at once, or when the turn ends. */
  private get costs(): Costs {
    return this.pending?.do === 'attack' ? costsOf(this.battle, this.pending) : { each: new Map(), spares: false, undone: new Map(), dusk: 0, snuffs: false };
  }

  /** It costs them more than it saves, or it strikes them: that waits for the button. */
  private get harms(): boolean {
    const { each, spares } = this.costs;
    return [...each.values()].some(({ now }) => !spares || now > 0);
  }

  /** It puts out a lamp where that spoils the mission or the dare. */
  private get snuffs(): boolean {
    return this.costs.snuffs;
  }

  /** What that does to them, in as few words as a button has room for: nobody reads the sentence beside it in every turn. */
  private get harmed(): string {
    const { battle } = this;
    const hurt = [...this.costs.each].flatMap(([id, { loss, dies }]) => {
      const unit = unitById(battle, id);
      const ward = battle.props.find((prop) => prop.id === id);
      if (!(unit || ward)) return [];
      return [{ name: unit ? CREW[unit.kind as CrewKind].name : WARDS[ward!.kind as WardKind].name, loss, dies, thing: !unit }];
    });
    const falls = hurt.filter(({ dies }) => dies);
    const [one] = falls.length > 0 ? falls : hurt;
    if (!one) return '';
    if (falls.length > 1) return many(falls.length, '{n} fall', '{n} fall');
    if (falls.length === 1) return one.thing ? t('{name} breaks', { name: one.name }) : t('{name} falls', { name: one.name });
    return hurt.length > 1 ? many(hurt.length, '{n} hurt', '{n} hurt') : `${one.name} −${one.loss}`;
  }

  /** Somebody of ours, or what they guard, does not get up from what is being aimed. */
  private get fatal(): boolean {
    return [...this.costs.each.values()].some(({ dies }) => dies);
  }

  /** This order would be the end of a dare that still stands. */
  private loses(command: Command): boolean {
    return this.battle.dare?.state === 'open' && run(this.battle, command).battle.dare?.state === 'failed';
  }

  /** What is being aimed would lose the dare, or else the end of the turn as everybody stands now. */
  private get risks(): Risk {
    if (this.busy || this.over || !this.loses(this.pending ?? { do: 'end' })) return null;
    return this.pending && this.pending.do !== 'end' ? 'order' : 'turn';
  }

  /** Nobody would be hit, and the action would be gone. */
  private get vain(): boolean {
    return this.pending !== null && inVain(this.battle, this.pending);
  }

  /** Somebody would fall. The news of the watch can wait until that is settled. */
  private get grave(): boolean {
    return this.battle.goal.kind === 'watch' && this.crew().some(({ id }) => this.forecast.get(id)?.dies);
  }

  private get done(): boolean {
    return this.crew().every(({ acted }) => acted) && this.walkers().length === 0;
  }

  private advice(unit: Unit): string {
    const coming = this.forecast.get(unit.id);
    const what = coming?.threat ? reasons(this.battle, this.ahead, unit.id) : '';
    if (coming?.threat && this.swept.has(unit.id) && !coming.dies) {
      const said = { n: coming.loss };
      const sum = what.includes(',') || coming.heal > 0 ? ` ${sumUp(coming, what)}` : '';
      // Over a wall it costs more. That has to be known before, not found out.
      const over = this.ahead.some((event) => event.t === 'hurt' && event.id === unit.id && event.cause === 'sea' && event.amount > SEA_DAMAGE);
      return `${sum ? over ? t('Goes with the sea over what is in the way, to where the arrow points.') : t('Goes with the sea to where the arrow points.') : over ? t('Goes with the sea over what is in the way, to where the arrow points, for {n} health.', said) : t('Goes with the sea to where the arrow points, for {n} health.', said)}${sum} ${this.next(unit)}`;
    }
    // One number needs no sum, except for who can do nothing about it: then the why is all there is to say.
    const sum = coming?.threat ? sumUp(coming, what) || (unit.acted && what && coming.loss > 0 && !coming.leaves ? t('Would lose {n}: {what}.', { n: coming.loss, what: small(what) }) : '') : '';
    const wet = this.wet.has(unit.id) && !coming?.dies ? t('Will land in the water and climb out.') : '';
    return [sum, wet, this.next(unit)].filter(Boolean).join(' ');
  }

  private next(unit: Unit): string {
    const lamp = !unit.acted && lampsBy(this.battle, unit).length > 0;
    const holder = unit.held && unitById(this.battle, unit.held[0]!);
    if (holder && !unit.acted) return t('{foe} holds on: no walking. Kill it or push it away.', { foe: FOES[holder.kind as FoeKind].name });
    if (this.pumps(unit)) return unit.moved ? t('Choose an attack, or tap the pump to stop the sea for a turn.') : t('Tap a blue cell to move, choose an attack, or tap the pump to stop the sea for a turn.');
    if (!unit.moved && !unit.acted) {
      if (!this.walkers().some(({ id }) => id === unit.id)) return lamp ? t('No way out from here. Choose an attack, or tap the lamp.') : t('No way out from here. Choose an attack.');
      return lamp ? t('Tap a blue cell to move, choose an attack, or tap the lamp to light it.') : t('Tap a blue cell to move, or choose an attack.');
    }
    if (!unit.acted) return lamp ? t('Choose an attack, or tap the lamp to light it.') : t('Choose an attack, or tap a creature in reach.');
    if (this.walkers().some(({ id }) => id === unit.id)) return this.battle.grim ? t('Can still walk 1 cell.') : t('Can still walk.');
    const waiting = this.crew().filter((one) => !one.acted).map(({ kind }) => CREW[kind as CrewKind].name);
    if (waiting.length > 0) return t(waiting.length > 1 ? 'Done. {names} can still act.|several' : 'Done. {names} can still act.', { names: listed(waiting) });
    const walkers = this.walkers();
    if (walkers.length === 0) return t('Everybody is done. End the turn.');
    const hit = walkers.filter(({ id }) => this.threatened(id));
    const names = (hit.length > 0 ? hit : walkers).map(({ kind }) => CREW[kind as CrewKind].name);
    return hit.length > 0 ? t(names.length > 1 ? 'Done. {names} can still walk out of the way.|several' : 'Done. {names} can still walk out of the way.', { names: listed(names) }) : t(names.length > 1 ? 'Done. {names} can still walk, or end the turn.|several' : 'Done. {names} can still walk, or end the turn.', { names: listed(names) });
  }

  /** The order to work the pump beside somebody, if there is one and it is of use. */
  private pumps(unit: Unit): Extract<Command, { do: 'pump' }> | null {
    const pump = pumpBy(this.battle, unit);
    const command = pump && ({ do: 'pump', id: unit.id, pump: pump.id } as const);
    return command && allowed(this.battle, command) ? command : null;
  }

  /** Those who have not walked yet and have somewhere to go. */
  private walkers(): Unit[] {
    return this.crew().filter((one) => !one.moved && reachable(this.battle, one).some(({ path }) => path.length > 0));
  }

  private threatened(id: number): boolean {
    const coming = this.forecast.get(id);
    return coming !== undefined && coming.threat && coming.loss > 0;
  }

  /** What is being shown, said by whoever would do it. */
  private offered(command: Command): NonNullable<HudState['hint']> {
    const { kind } = this.unit!;
    const picture = portrait(kind);
    const said = saying(this.battle, this.does);
    // Where there are two steps, so that the second yes does not look like the first one once more.
    const step = this.second ? '2/2 · ' : this.does.length > 1 ? '1/2 · ' : '';
    if (command.do === 'move' || command.do === 'end') return { title: `${step}${CREW[kind as CrewKind].name}:`, text: said, picture };
    const { title, text: asked } = this.describe(command);
    const text = command.do === 'attack' ? striking(this.battle, this.does) : asked;
    // Who falls comes first, also before what the order itself does.
    const end = fate(this.battle, this.does);
    return { title: `${step}${title}`, text: [end, text, said.slice(end.length).trim()].filter(Boolean).join(' '), picture };
  }

  private describe(command: Command): { title: string; text: string } {
    if (command.do === 'end') {
      const doomed = this.crew().filter(({ id }) => this.forecast.get(id)?.dies);
      const falling = doomed.map(({ kind }) => CREW[kind as CrewKind].name);
      // Whoever falls without having struck: that can still be helped.
      const [done, idle] = [true, false].map((acted) => doomed.filter((one) => one.acted === acted).map(({ kind }) => CREW[kind as CrewKind].name)) as [string[], string[]];
      const fall = [done.length > 0 ? t('{names} will fall.', { names: listed(done) }) : '', idle.length > 0 ? t(idle.length > 1 ? '{names} have not struck yet, and will fall.|several' : '{names} has not struck yet, and will fall.', { names: listed(idle) }) : ''].filter(Boolean).join(' ');
      const ward = wardOf(this.battle);
      if (ward && this.forecast.get(ward.id)?.dies) return { title: t('{name} will break.', { name: WARDS[ward.kind].name }), text: t('End the turn anyway? The mission would be lost.') };
      return { title: falling.length > 0 ? fall : this.loses(command) ? t('That is the end of the dare.') : this.idle || !this.unit ? t('Nobody has done anything yet.') : t('{name} has not done anything yet.', { name: CREW[this.unit.kind as CrewKind].name }), text: t('End the turn anyway?') };
    }
    if (command.do === 'kindle') return { title: t('Light the lamp?'), text: KINDLED.every((id) => this.options.learned.includes(id)) ? '' : t('Creatures in its light take full damage. Lighting it counts as the strike of this turn.') };
    if (command.do === 'pump') return { title: t('Work the pump?'), text: t('This turn the sea takes no row. It takes the action, and it works once.') };
    // Any other walk is done at once.
    if (command.do === 'move') {
      const walker = unitById(this.battle, command.id)!;
      return { title: t('That is the end of the dare.'), text: `${hunted(this.battle, walker, [command.to]).length > 0 ? `${crossText(this.battle, walker)} ` : ''}${t('Walk there anyway?')}` };
    }
    if (command.do !== 'attack') return { title: '', text: '' };
    const { name, text, dark } = foretell(this.battle, command);
    const swapped = this.swapped?.command === command ? this.swapped : null;
    // What was chosen stays. If something else would kill, that is said, but not to whoever is being shown a move.
    const foe = this.preyOf(command);
    const better = swapped || this.showing ? null : wouldKill(this.battle, command, foe);
    const unit = unitById(this.battle, command.id)!;
    return {
      title: swapped ? `${insteadText(unit, swapped.from, command.attack, foe!)}:` : `${name}:`,
      text: [`${text}.`, better ? wouldKillText(attackOf(unit, better).name) : this.quick === command ? sparedText(this.battle, unit, foe!) : '', dark].filter(Boolean).join(' '),
    };
  }

  /** True if this has to wait until the walk or the blow is over. In the creatures' half of the turn nothing is remembered. */
  private waits(what: () => void): boolean {
    if (!this.busy) return false;
    if (!this.theirs && !this.over) {
      this.later = what;
      this.view.speed = 3;
    }
    return true;
  }

  select(id: number): void {
    if (this.waits(() => this.select(id))) return;
    this.options.sound('tap');
    // The arrows start from whoever is chosen.
    this.cursor = null;
    this.selected = id;
    this.picked = true;
    this.settle();
    this.giveWay();
    this.meetCross();
    this.refresh();
  }

  choose(attack: AttackId): void {
    const { unit } = this;
    if (!unit || unit.acted || this.waits(() => this.choose(attack))) return;
    this.options.sound('tap');
    const again = this.attack === attack;
    this.settle();
    if (unit.charges[attack] === 0) {
      this.empty = attack;
      this.read = { title: emptyText(attack, attackOf(unit, attack).name), text: t(USES.text) };
      this.learn(USES);
      this.refresh();
      return;
    }
    this.attack = again ? null : attack;
    if (this.attack) {
      // An attack without a choice of direction goes straight to the preview.
      const shape = attackOf(unit, attack).shape;
      const first = targets(this.battle, unit, attack)[0];
      if ((shape === 'around' || shape === 'ring') && first) this.pending = this.unaimed = { do: 'attack', id: unit.id, attack, at: { x: first.x, y: first.y } };
      this.counting = !this.pending && unit.charges[attack] !== undefined && this.learn(USES);
    }
    this.refresh();
  }

  /** Says whether it is new. */
  private learn({ id }: Lesson): boolean {
    const { learned } = this.options;
    if (learned.includes(id)) return false;
    learned.push(id);
    return true;
  }

  /** Something at the top was tapped. The little ship: when the deck tilts, where to, and what happens then. The flag: how the dare stands. */
  private consult(what: 'tilt' | 'dare'): void {
    if (this.over || this.waits(() => this.consult(what))) return;
    this.options.sound('tap');
    const again = this.read === what;
    this.settle();
    if (!again) this.read = what;
    this.refresh();
  }

  /** There is a light bulb here, and this is a moment for it. It gives nothing away, so it may be asked as often as one likes. */
  private get asks(): boolean {
    return this.options.shows !== undefined && !this.battle.grim && !this.busy && !this.over && !this.pending && !this.asking && !this.done;
  }

  /** In this turn a whole order has been shown, for this board or for another one. */
  private get unveiled(): 'here' | 'gone' | undefined {
    const { shown, turn } = this.battle;
    return shown?.turn === turn ? shown.move : undefined;
  }

  /** What waits for a yes is what somebody has shown, and not an order of the player. */
  private get showing(): boolean {
    return this.pending !== null && this.pending === this.does[0];
  }

  /** What matters most on this board. A good order is thought about in small pieces, so that the picture never stops, and the hint is made from it. */
  ask(): void {
    if (this.thought || this.waits(() => this.ask())) return;
    if (!this.asks) return;
    this.options.sound('tap');
    this.cursor = null;
    this.settle();
    // Whoever has found the button does not need to be told about it.
    if (!this.options.learned.includes(IDEA.id)) this.options.learned.push(IDEA.id);
    if (this.lesson === t(IDEA.text)) this.lesson = null;
    const kept = this.battle.shown?.idea;
    // One that an update of the rules has made impossible is thought about again.
    if (kept && this.possible(kept.does)) {
      this.advise(kept);
      return;
    }
    this.thought = { steps: goodMove(this.battle, this.options.shows?.heeds), since: performance.now(), told: false };
    this.ponder();
  }

  /** Every step of it can still be done, one after the other. */
  private possible(does: readonly Command[]): boolean {
    let { battle } = this;
    return does.every((command) => {
      if (!allowed(battle, command)) return false;
      battle = run(battle, command).battle;
      return true;
    });
  }

  /** Thinks on for a moment. Whoever does something else in the meantime has made up their mind. */
  private ponder(): void {
    const { thought } = this;
    if (!thought || this.gone) return;
    const now = performance.now();
    while (performance.now() - now < THINK) {
      const { done, value } = thought.steps.next();
      if (!done) continue;
      this.thought = null;
      // With nothing left that helps, whoever can still act says so.
      const idea = value ?? { id: (this.unit && !(this.unit.moved && this.unit.acted) ? this.unit : this.crew().find(({ moved, acted }) => !moved || !acted) ?? this.crew()[0]!).id, does: [{ do: 'end' } as const] };
      // Kept with the board at once, so that closing the page does not bring another one.
      const move = this.unveiled;
      this.battle.shown = { turn: this.battle.turn, idea, ...(move ? { move } : {}) };
      this.options.onChange(this.battle, this.rewinds, this.turns, this.undos);
      this.advise(idea);
      return;
    }
    if (!thought.told && now - thought.since > PAUSE) {
      thought.told = true;
      this.refresh();
    }
    window.setTimeout(() => {
      if (this.thought === thought) this.ponder();
    });
  }

  /** Nobody waits for it any more. */
  private forget(): void {
    if (!this.thought) return;
    this.thought = null;
    this.hud.draw(this.state());
  }

  /** What matters, in one sentence, and the two whom it is about in lamp light. */
  private advise({ does }: Idea): void {
    this.settle();
    const { text, lit } = hintOf(this.battle, does);
    this.read = { title: '', text, lit, moves: this.options.shows?.moves === true && does[0]?.do !== 'end' && this.unveiled !== 'gone' };
    this.refresh();
  }

  /** On Calm the whole order can be had as well, once a turn. Nothing is done without a yes. */
  private unveil(): void {
    const { read, battle: { shown } } = this;
    if (this.busy || typeof read !== 'object' || !read?.moves || !shown?.idea) return;
    this.options.sound('tap');
    shown.move = 'here';
    this.options.onChange(this.battle, this.rewinds, this.turns, this.undos);
    this.show(shown.idea);
  }

  /** The first step is there as if the player had chosen it. */
  private show({ id, does }: Idea, second = false): void {
    const [first] = does;
    this.settle();
    this.second = second;
    this.selected = id;
    this.picked = true;
    this.does = does;
    this.pending = first ?? null;
    if (first?.do === 'attack') this.attack = first.attack;
    this.refresh();
  }

  cancel(): void {
    if (this.busy) return;
    if (this.thought) {
      this.thought = null;
      this.refresh();
      return;
    }
    // A no to what was shown is a no to all of it.
    if (this.showing) {
      const { second } = this;
      this.settle();
      // What has waited for the other step comes now.
      if (second) this.explain(false);
    } else if (this.asking || this.read) {
      this.asking = false;
      this.read = null;
      this.empty = null;
    } else if (this.pending) {
      // Whoever closes the preview of an attack that they have not chosen is free to walk, as before the tap. One all around is chosen and aimed at once, so both end together.
      if (this.lent || (this.attack && ['around', 'ring'].includes(attackOf(this.unit!, this.attack).shape))) this.attack = null;
      this.pending = this.behind = null;
    }
    // All about a creature was asked for with something in hand: closing that keeps it there.
    else if (this.attack && !(this.more && this.looked !== null)) this.attack = null;
    else if (this.telling && this.counsel) {
      this.counsel = null;
      this.aside = true;
      // Not after the page has been opened again either.
      delete this.battle.again;
      this.options.onChange(this.battle, this.rewinds, this.turns, this.undos);
    } else {
      this.looked = this.behind = null;
      this.more = false;
    }
    this.refresh();
  }

  /** Ends the turn, but asks first when that would cost a life or the dare, or when nobody has done anything, or one person has not: that is a slip of the finger. */
  private end(): void {
    if (this.over || this.waits(() => this.end())) return;
    if (this.pending?.do === 'end') {
      if (!this.hasty) void this.confirm();
      return;
    }
    // Worked out again: while an attack is being aimed, the numbers on the board are about that attack.
    const asks = this.idle || this.anybodyFalls() || this.loses({ do: 'end' });
    const left = asks ? null : this.overlooked();
    if (!asks && !left) {
      void this.send({ do: 'end' });
      return;
    }
    this.options.sound('tap');
    this.settle();
    this.pending = { do: 'end' };
    if (left) {
      // Whoever says no has them in hand.
      this.selected = left.id;
      this.warned = this.battle.turn;
    }
    this.refresh();
  }

  /** Somebody who was forgotten, but not every time: a person may be left alone on purpose. */
  private overlooked(): Unit | null {
    return this.options.riddle || this.battle.turn - this.warned < REMIND ? null : forgotten(this.battle);
  }

  /** An explanation is on the screen, and nothing else is being done or read. */
  private get explaining(): boolean {
    return this.speaks && !this.busy && !this.asking && !this.pending && !this.attack && this.read === null && this.looked === null;
  }

  /** What waits here is being pointed at. */
  private get telling(): boolean {
    return (this.news.length > 0 || this.counsel !== null) && !this.aside && this.parting === null && this.lesson === null && !this.busy && !this.asking && !this.pending && !this.attack && this.read === null && this.looked === null;
  }

  /** Nobody has moved or acted in this turn. */
  private get idle(): boolean {
    return this.crew().every((unit) => (!unit.moved || unit.held !== undefined) && !unit.acted);
  }

  /** The clock is rare and next to nothing undoes it, so it asks. */
  private askRewind(): void {
    if (this.busy || this.over || this.rewinds === 0) return;
    if (this.options.riddle) return this.rewind();
    this.options.sound('tap');
    this.settle();
    this.asking = true;
    this.refresh();
  }

  /** Forgets everything that was being looked at or aimed. */
  private settle(): void {
    this.held = null;
    this.behind = null;
    this.quick = null;
    this.more = false;
    this.recalls = null;
    this.thought = null;
    this.does = [];
    this.second = false;
    this.attack = null;
    this.lent = false;
    this.empty = null;
    this.usedUp = null;
    this.counting = false;
    this.pending = null;
    this.looked = null;
    this.fresh = null;
    this.read = null;
    this.asking = false;
  }

  async confirm(): Promise<void> {
    // What has only just come up has not been read: a tap or Enter that was meant for something else is no yes.
    if (this.showing && this.hasty) return;
    if (this.asking) {
      this.asking = false;
      this.rewind();
      return;
    }
    // Whoever ends the turn all the same has left them alone on purpose, and is not asked again in this battle.
    if (this.pending?.do === 'end' && this.warned === this.battle.turn && !this.idle && !this.anybodyFalls() && !this.loses(this.pending)) this.warned = Infinity;
    if (this.pending) await this.send(this.pending);
  }

  undo(): void {
    if (this.busy || this.over) return;
    const before = this.undos.pop();
    if (!before) return;
    this.options.sound('undo');
    // A step back gives no second order: it is still once a turn.
    if (this.unveiled && !(before.shown?.turn === before.turn && before.shown.move)) before.shown = { turn: before.turn, ...(before.shown?.turn === before.turn ? before.shown : {}), move: 'gone' };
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
    // The turn begins anew, and with it what may be asked.
    delete this.turns.at(-1)!.shown;
    this.options.sound('undo');
    this.tip = this.told(this.turns.at(-1)!);
    this.tipping = false;
    this.aside = false;
    this.restore(this.turns.at(-1)!);
    if (!this.options.riddle) this.hud.announce(t('Turn taken back'), 'calm');
  }

  /** What there is to say about this turn. Whoever has tried a riddle twice hears a little more. */
  private told(battle: Battle): string | null {
    const { riddle, tips } = this.options;
    return riddle && riddle.failed > 1 ? riddle.hint : tips?.[battle.turn] ?? roughNews(battle) ?? growthNews(battle) ?? furyNews(battle, this.turns[this.turns.indexOf(battle) - 1]);
  }

  /** What it takes to go back to them after a break. */
  get kept(): { rewinds: number; turns: readonly Battle[] } {
    return { rewinds: this.rewinds, turns: this.turns };
  }

  /** It was lost before the page was closed: nobody moves any more, but a turn can still be taken back. */
  lies(): void {
    this.busy = false;
    this.over = true;
    this.refresh();
  }

  /** The turns a lost battle can go on from, the oldest first. A battle is lost some turns before it is over. */
  get chances(): { turns: number[]; best: number; left: number } | null {
    if (this.rewinds === 0) return null;
    const most = Math.max(...this.turns.map((battle) => battle.units.filter(({ side }) => side === 'crew').length));
    // The last turn with everybody there.
    const best = [...this.turns].reverse().find((battle) => battle.units.filter(({ side }) => side === 'crew').length === most)!;
    return { turns: this.turns.map(({ turn }) => turn), best: best.turn, left: this.rewinds };
  }

  /** Goes back to the start of one of those turns. It costs the same as taking back one. */
  revive(turn: number): void {
    const start = this.turns.findIndex((battle) => battle.turn === turn);
    if (this.gone || this.battle.result !== 'lost' || this.rewinds === 0 || start < 0) return;
    this.over = false;
    this.turns.length = start + 1;
    this.stuck = true;
    this.taught = 0;
    this.rewind();
    // The light bulb may be what they need now.
    this.explain();
    this.refresh();
  }

  private restore(battle: Battle): void {
    // Taking a step back does not take away the card of a new creature. If the creature is gone as well, both come back together.
    const card = this.fresh !== null && this.looked === this.fresh ? unitById(this.battle, this.fresh) : undefined;
    if (card) this.options.met.splice(this.options.met.indexOf(card.kind as FoeKind), 1);
    this.battle = battle;
    this.hud.tell('');
    this.recheck();
    this.seen = 0;
    this.options.onChange(battle, this.rewinds, this.turns, this.undos);
    this.view.show(battle);
    this.settle();
    if (card) {
      this.owed = true;
      this.explain(false);
    }
    if (!this.unit) this.selected = this.crew()[0]?.id ?? null;
    this.refresh();
    this.offer();
  }

  /** For a moment taps on the board do nothing. */
  get deaf(): boolean {
    return this.hud.opening || performance.now() < this.awaits;
  }

  /** A tap or click on the board. */
  tap(x: number, y: number): void {
    // One tap too many: on the talk, or to hurry the creatures. Nobody has seen the board yet.
    if (!this.busy && this.deaf) return;
    if (this.busy) {
      this.view.speed = 3;
      // A tap on the ground only hurries: remembered, it would send off whoever is chosen next.
      const met = this.view.drawnAt(x, y)?.id;
      if (met !== undefined) this.waits(() => {
        const one = unitById(this.battle, met);
        if (one) this.point({ x: one.x, y: one.y }, one);
      });
      return;
    }
    if (this.over) return this.hurry();
    this.cursor = null;
    const picked = this.stage.pick(x, y);
    // The board is blue where one can walk to, as long as nothing is being aimed. There a finger on the ground means the ground.
    const blue = picked !== null && !this.attack && (!this.pending || this.pending.do === 'move') && this.unit !== null && allowed(this.battle, { do: 'move', id: this.unit.id, to: picked });
    const near = picked !== null && this.view.inside(picked, x, y, blue ? 0.33 : 0.24);
    // Whoever is drawn there is what one points at. Beside the drawing it is the ground, if enough of it is to be seen for a finger.
    const front = this.view.drawnAt(x, y, 0);
    // Where two creatures overlap, a finger means the one that can be hit.
    const better = this.overlapped(front ?? this.view.drawnAt(x, y) ?? this.view.outlined(x, y), picked, x, y);
    const exact = better ?? front;
    // In the middle of a cell with a barrel or a chest in it a pixel beside the drawing is that thing.
    const thing = near && !blue && !exact && this.battle.props.some((prop) => same(prop, picked!));
    const drawn = thing ? null : exact ?? this.view.drawnAt(x, y);
    // The same with an attack in hand that does not get to whoever stands in front: then the finger may have meant the ground.
    const open = blue || (picked !== null && this.unit !== null && exact?.side === 'foe' && !this.canHit(exact.id) && allowed(this.battle, { do: 'move', id: this.unit.id, to: picked }));
    const hidden = open && !this.view.fair(picked!);
    // What is marked and can be gone to now is meant, whoever's body stands in front of it from the cell below. But a finger on the
    // drawing of a creature that can be struck from here means the creature.
    const prey = exact?.side === 'foe' && this.reached.has(exact.id);
    const goal = picked !== null && !prey && !this.attack && this.pending?.do !== 'attack' && this.marked(picked);
    const body = goal ? null : this.pointed(picked, near, blue, drawn ?? (thing || (blue && !hidden) ? null : this.view.outlined(x, y)), drawn !== null);
    // Behind a creature there may be a cell that nobody can point at.
    this.behind = body?.side === 'foe' && hidden ? picked : null;
    const { behind } = this;
    if (body) {
      const [px, py] = [picked?.x ?? body.x, picked?.y ?? body.y];
      this.point({ x: Math.min(Math.max(px, body.x), body.x + body.size - 1), y: Math.min(Math.max(py, body.y), body.y + body.size - 1) }, body);
      if (behind && !this.busy) {
        this.behind = behind;
        this.refresh();
      }
      return;
    }
    // A lamp that can be lit is as tall as a person, and its head stands in front of the next cell.
    // On the drawing it is the lamp, also where that is the middle of a cell one can walk to. A finger only near it there means the ground.
    const lamp = this.unit && !this.unit.acted ? lampsBy(this.battle, this.unit).find((one) => this.view.onLamp(one, x, y, blue)) : undefined;
    this.point(lamp ? { x: lamp.x, y: lamp.y } : picked, this.view.unitUnder(x, y));
  }

  /** The attack in hand reaches this creature, or without one anything that whoever is chosen can strike with. */
  private canHit(id: number): boolean {
    const { battle, unit } = this;
    // One that nobody has chosen is not in hand.
    const attack = this.lent || this.showing ? null : this.pending?.do === 'attack' ? this.pending.attack : this.attack;
    if (!attack || !unit) return this.reached.has(id);
    return targets(battle, unit, attack).some((cell) => unitAt(battle, cell)?.id === id) || throughBrine(battle, unit, attack).has(id);
  }

  /** Whoever stands in front cannot be hit now, but somebody who is drawn there as well can. On its own cell the one in front is meant all the same. */
  private overlapped(front: Unit | null, cell: Cell | null, x: number, y: number): Unit | null {
    if (front?.side !== 'foe' || !cell || cellsOf(front).some((one) => same(one, cell)) || this.canHit(front.id)) return null;
    // Whoever stands in the cell under the finger comes first, also where the one in front hides all of them.
    return [unitAt(this.battle, cell), ...this.view.allAt(x, y)].find((one) => one?.side === 'foe' && one.id !== front.id && this.canHit(one.id)) ?? null;
  }

  /** A way out or a chest that whoever is chosen can walk to now, or a lamp that they can light. */
  private marked(cell: Cell): boolean {
    const { battle, unit } = this;
    if (!unit || unitAt(battle, cell)) return false;
    if (!unit.acted && lampsBy(battle, unit).some((lamp) => same(lamp, cell))) return true;
    const goal = (battle.goal.kind === 'exit' && terrain(battle, cell) === 'exit') || battle.props.some((prop) => same(prop, cell));
    return goal && allowed(battle, { do: 'move', id: unit.id, to: cell });
  }

  /** The finger is on somebody, or so near that they could be meant. Is it them, if their head stands in front of another cell? */
  private pointed(cell: Cell | null, near: boolean, blue: boolean, body: Unit | null, drawn: boolean): Unit | null {
    if (!body || !cell || cellsOf(body).some((one) => same(one, cell))) return body;
    // Beside a drawing it is whoever stands in that cell. A friend never is in the way of a walk or a blow.
    const other = unitAt(this.battle, cell);
    if (other) return (near && !drawn) || (body.side === 'crew' && this.attack) ? null : body;
    // Whoever is chosen already does not need to be chosen again, but the lamp behind their head may be meant.
    if (body.id === this.unit?.id && !body.acted && lampsBy(this.battle, body).some((lamp) => same(lamp, cell))) return null;
    return body.side === 'crew' && (blue || this.attack) ? null : body;
  }

  private get heldBack(): string {
    if (!this.harms) return t('Held back: it would put out a lamp.');
    const friends = [...this.costs.each.keys()].some((id) => unitById(this.battle, id)?.side === 'crew');
    if (friends) return t('Held back: it would hurt friends too.');
    return { bell: t('Held back: it would hurt the bell.'), engine: t('Held back: it would hurt the engine.'), stove: t('Held back: it would hurt the stove.') }[wardOf(this.battle)!.kind];
  }

  /** A friend was tapped, and the attack in hand would do nothing but harm them: that finger wanted to choose them. */
  private meansFriend(command: Command | null, cell: Cell | null): Unit | null {
    const friend = cell ? unitAt(this.battle, cell) : undefined;
    if (command?.do !== 'attack' || friend?.side !== 'crew') return null;
    const attack = attackOf(unitById(this.battle, command.id)!, command.attack);
    if (attack.damage === 0) return null;
    const { events } = run(this.battle, command);
    const touched = events.some((event) => (event.t === 'hurt' || event.t === 'push') && unitById(this.battle, event.id)?.side === 'foe');
    // In a riddle a push that helps a friend along may be the way to solve it.
    if (this.options.riddle && events.some((event) => event.t === 'push' && event.id === friend.id)) return null;
    return touched ? null : friend;
  }

  /** A question or a warning is waiting for its answer, and it has only just appeared. */
  private get hasty(): boolean {
    return this.pending !== null && performance.now() - this.posed.at < TWICE && (this.showing || this.pending.do === 'end' || this.loses(this.pending) || this.unknown);
  }

  /** What is being aimed at is of a kind that nobody has read about. Two quick taps on it may be a wish to know, and a blow cannot be taken back. */
  private get unknown(): boolean {
    const { subject } = this;
    return subject !== undefined && !this.options.met.includes(subject.kind as FoeKind);
  }

  /** The creature that the panel is about: whoever is looked at, or whom the attack is aimed at. */
  private get subject(): Unit | undefined {
    const found = this.looked !== null ? unitById(this.battle, this.looked) : this.pending?.do === 'attack' && !this.showing ? this.preyOf(this.pending) : undefined;
    return found?.side === 'foe' ? found : undefined;
  }

  /** All there is to know about the creature that the panel is about, in reach or not. What was being aimed is put away, an attack that was chosen stays in hand: a tap on the creature aims it again. */
  tell(): void {
    const { subject, behind, attack, lent } = this;
    if (!subject || this.waits(() => this.tell())) return;
    this.options.sound('tap');
    this.settle();
    this.attack = lent ? null : attack;
    this.looked = subject.id;
    this.behind = behind;
    this.more = true;
    if (!this.options.met.includes(subject.kind as FoeKind)) this.options.met.push(subject.kind as FoeKind);
    this.refresh();
  }

  /** To the cell that a creature hides, or beside the lamp or the pump that was tapped. */
  private sneak(): void {
    const { unit } = this;
    const to = this.behind ?? this.besideNow?.to;
    if (!to || !unit || this.busy) return;
    this.settle();
    this.stroll({ do: 'move', id: unit.id, to });
  }

  private get besideNow() {
    return this.beside && this.beside.card === this.read && !this.busy && !this.over ? this.beside : null;
  }

  /** The cells beside an unlit lamp or an unworked pump, and of those that can be walked to now the safest, then the nearest. */
  private standBy(thing: Prop, unit: Unit): { cells: Cell[]; to: Cell | null } | null {
    const { battle } = this;
    if (!(thing.kind === 'lamp' ? !thing.lit : thing.kind === 'pump' && thing.worked === undefined && floodRow(battle) !== null)) return null;
    const cells = DIRS.map((dir) => step(thing, dir)).filter((cell) => inside(battle, cell) && walkable(battle, unit, cell));
    // Who is beside it already needs no showing.
    if (cells.some((cell) => same(cell, unit))) return null;
    const use: Command = thing.kind === 'lamp' ? { do: 'kindle', id: unit.id, lamp: thing.id } : { do: 'pump', id: unit.id, pump: thing.id };
    const ways = reachable(battle, unit).flatMap(({ x, y, path }) => {
      const move: Command = { do: 'move', id: unit.id, to: { x, y } };
      if (!cells.some((cell) => same(cell, { x, y })) || !allowed(battle, move)) return [];
      const there = run(battle, move).battle;
      if (!allowed(there, use)) return [];
      const used = run(there, use).battle;
      const end = used.result === 'playing' ? run(used, { do: 'end' }).battle : used;
      return [{ to: { x, y }, hp: unitById(end, unit.id)?.hp ?? 0, far: path.length }];
    });
    const [best] = ways.sort((one, two) => two.hp - one.hp || one.far - two.far);
    return { cells, to: best?.to ?? null };
  }

  private inArea(blow: Extract<Command, { do: 'attack' }>, cell: Cell | null, under: Unit | null): boolean {
    const unit = unitById(this.battle, blow.id)!;
    const { shape, range } = attackOf(unit, blow.attack);
    return (shape === 'around' || shape === 'ring') && (under?.id === unit.id || (cell !== null && Math.max(Math.abs(cell.x - unit.x), Math.abs(cell.y - unit.y)) <= range));
  }

  /** A second tap on what is being aimed at. It may only be meant for a creature nearby, so what hurts friends or nobody at all needs the button, except in a riddle, where every step can be undone. */
  private again(): void {
    if (this.hasty) return;
    if ((this.harms || this.snuffs) && !this.options.riddle) {
      this.held = this.pending;
      this.options.sound('bump');
      this.refresh();
      this.hud.nudge('harm', this.heldBack);
    } else if (this.vain && !this.options.riddle) {
      this.options.sound('tap');
      this.hud.nudge('vain');
    } else if (this.pending) void this.send(this.pending);
  }

  /** Somebody points at a cell, with a finger or with the keyboard. */
  private point(cell: Cell | null, under: Unit | null): void {
    this.aimed(cell, under);
    this.recall();
  }

  /** The first tap on a creature that nobody has met for some missions says what it does, whatever else that tap is for. */
  private recall(): void {
    const { subject } = this;
    if (this.recalls !== null && this.recalls !== subject?.id) this.recalls = null;
    if (!subject || this.busy || !this.options.faded?.has(subject.kind as FoeKind) || this.recalled.has(subject.kind)) return;
    this.recalled.add(subject.kind);
    this.recalls = subject.id;
    this.refresh();
  }

  private aimed(cell: Cell | null, under: Unit | null): void {
    const { unit, battle } = this;
    let tried: AttackId | null = null;
    this.thought = null;
    /** Whose card is open. */
    const open = this.fresh === null ? this.looked : null;
    const { read } = this;
    // An introduction must not swallow the first tap, nor the card of somebody whom the attack in hand does not reach.
    if (this.fresh !== null || this.attack) this.looked = null;
    this.fresh = null;
    this.behind = null;
    const { quick: chosen, far } = this;
    this.quick = null;
    this.far = null;
    this.read = null;
    const { empty } = this;
    this.empty = null;
    if (this.asking) {
      this.asking = false;
      this.refresh();
      return;
    }
    const friend = this.pending?.do === 'attack' || (this.attack && !this.pending) ? this.meansFriend(cell && unit ? this.command(unit, this.pending?.do === 'attack' ? this.pending.attack : this.attack!, cell, under) : null, cell) : null;
    if (friend) {
      this.select(friend.id);
      return;
    }
    if (cell && unit && this.walksInstead(unit, cell, under)) {
      this.settle();
      this.stroll({ do: 'move', id: unit.id, to: cell });
      return;
    }
    // All of the marked area is the attack all around, and whoever stands in the middle of it.
    if (this.pending?.do === 'attack' && this.inArea(this.pending, cell, under)) {
      this.quick = chosen;
      // The first tap on the board is a look at it, here as with every other attack.
      if (this.pending === this.unaimed) {
        this.unaimed = null;
        this.options.sound('tap');
        this.refresh();
      } else this.again();
      return;
    }
    // A bandage that does not get there says so, as a blow does. A second tap chooses them.
    const sore = unit && this.attack && !this.showing && attackOf(unit, this.attack).heal && cell ? unitAt(battle, cell) ?? (under ? unitById(battle, under.id) : undefined) : undefined;
    if (sore?.side === 'crew' && sore.id !== far && !this.command(unit!, this.attack!, cell!, under)) {
      this.options.sound('tap');
      this.pending = null;
      this.looked = null;
      this.far = sore.id;
      this.read = { title: `${CREW[sore.kind as CrewKind].name}.`, text: t('Too far for the bandage.') };
      this.refresh();
      return;
    }
    /** The attack that was being aimed at somebody else. */
    const aimed = this.pending?.do === 'attack' && !this.showing ? this.pending.attack : null;
    if (this.pending && cell && unit) {
      // A second tap where the first one chose the blow means that blow. A big creature has other cells that it could be aimed at, and it stays on the one that was shown.
      if (this.pending === chosen && this.tapped && same(this.tapped, cell) && this.sameFoe(chosen, cell, under)) {
        this.quick = chosen;
        this.again();
        return;
      }
      // The second tap in the same direction confirms.
      const again = this.pending.do === 'attack' ? this.command(unit, this.pending.attack, cell, under) : (this.pending.do === 'kindle' && battle.props.some((prop) => prop.id === (this.pending as { lamp: number }).lamp && same(prop, cell))) || (this.pending.do === 'pump' && battle.props.some((prop) => prop.kind === 'pump' && same(prop, cell))) || (this.pending.do === 'move' && same(this.pending.to, cell)) ? this.pending : null;
      if (again && this.alike(again, this.pending)) {
        // The first tap on the board is a look at it, here as with every other attack.
        if (this.pending === this.unaimed) {
          this.unaimed = null;
          this.options.sound('tap');
          this.refresh();
        } else this.again();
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
      tried = this.attack;
      this.attack = null;
    }
    const target = (cell ? unitAt(battle, cell) : undefined) ?? undefined;
    // With something in hand that is put down, a cell where it cannot stand is not a wish to walk, and who has walked already is no reason.
    const room = tried && cell && unit ? noRoom(battle, unit, tried, cell) : null;
    if (room && (steps(unit!, cell!) === 1 || (!isMarked(battle, cell!) && !allowed(battle, { do: 'move', id: unit!.id, to: cell! })))) {
      this.options.sound('tap');
      // It stays in hand: its frames show where it can go.
      this.attack = tried;
      this.read = room;
      this.refresh();
      return;
    }
    // An empty cell in reach wins over somebody who is only near the finger.
    const walk = cell && !target && unit && allowed(battle, { do: 'move', id: unit.id, to: cell });
    // The same goes for a lamp, a barrel or a crate, and for brine, fire, spikes and rings: whoever taps those wants to know what they are.
    const thing = cell && (battle.props.some((prop) => same(prop, cell)) || isMarked(battle, cell));
    const who = target ?? (walk || thing ? undefined : under ? unitById(battle, under.id) : undefined);
    if (walk) {
      this.stroll({ do: 'move', id: unit.id, to: cell });
      return;
    }
    if (who?.side === 'crew') {
      const stays = who.id === unit?.id && read === null && !this.attack;
      this.select(who.id);
      // Whoever is chosen already does not have to be chosen again. What they stand in may be meant.
      if (stays && isMarked(battle, who)) {
        this.read = about(battle, who, !this.options.unpaid);
        this.refresh();
      }
      return;
    }
    if (who) {
      const again = open === who.id;
      const best = unit && !unit.acted ? bestStrike(battle, unit, who) : null;
      const from = best ? tried ?? aimed ?? empty ?? this.ranOut(unit!, who) : null;
      // In the place of what was meant comes only what hurts nobody. Otherwise it is said why that one does not get there.
      const refused = from && from !== best!.attack && spoiling(battle, unit!, who) ? from : null;
      const quick = refused ? null : best;
      this.options.sound('tap');
      this.usedUp = refused && unit!.charges[refused] === 0 ? { unit: unit!.id, foe: who.id, attack: refused } : null;
      if (quick) {
        this.attack = quick.attack;
        this.lent = true;
        this.counting = false;
        this.pending = this.quick = this.wire(quick, who);
        this.tapped = cell && { x: cell.x, y: cell.y };
        if (from && unit!.charges[from] === 0) this.emptied.add(`${unit!.id} ${from}`);
        this.swapped = from && from !== quick.attack ? { command: quick, from } : null;
        this.looked = null;
      } else {
        // The attack stays in hand, so that another target or another place can be tried. The card says why.
        this.attack = refused ? (unit!.charges[refused] === 0 ? null : refused) : tried;
        this.looked = who.id;
        // A second tap means the blow, here as everywhere. There is none, and the reason is there once more.
        this.more = false;
        if (!again) {
          this.unread = !this.options.met.includes(who.kind as FoeKind);
          // One new thing at a time.
          this.framed = !this.unread && reachable(battle, who).some(({ path }) => path.length > 0) && this.learn(CORNERS);
        }
        // Whoever has read about it by themselves is not told again.
        if (!this.options.met.includes(who.kind as FoeKind)) this.options.met.push(who.kind as FoeKind);
      }
      this.refresh();
      if (again && !quick) this.hud.nudge('reach');
      return;
    }
    const lamp = cell ? blockAt(battle, cell) : undefined;
    if (lamp && unit && allowed(battle, { do: 'kindle', id: unit.id, lamp: lamp.id })) {
      this.pending = { do: 'kindle', id: unit.id, lamp: lamp.id };
      this.options.sound('tap');
    } else if (lamp?.kind === 'pump' && unit && this.pumps(unit)) {
      this.pending = this.pumps(unit);
      this.options.sound('tap');
    } else if (cell) {
      const [here, cross] = [about(battle, cell, !this.options.unpaid), crossed(battle, cell)];
      const looked = unitById(battle, open ?? -1);
      const ground = here || cross ? null : looked && reachable(battle, looked).some((to) => to.path.length > 0 && cellsOf({ ...to, size: looked.size }).some((own) => same(own, cell)))
        ? { title: t('Pale frame.'), text: t('{name} can walk here.', { name: FOES[looked.kind as FoeKind].name }) }
        : unit && noWay(battle, unit, cell);
      // Tapped once more, it is put away.
      const again = ground !== null && read !== null && typeof read === 'object' && read.title === ground.title && read.text === ground.text;
      this.read = here && cross ? { title: here.title, text: `${here.text} ${cross.text}` } : here ?? cross ?? (again ? null : ground);
      const spot = lamp && unit && this.read && typeof this.read === 'object' ? this.standBy(lamp, unit) : null;
      this.beside = spot && { card: this.read as object, ...spot };
    }
    this.looked = null;
    this.refresh();
  }

  /**
   * A free cell was tapped with an attack in hand that would do nothing at all there, not even light the ground, and one can walk to it:
   * then that is what the finger wants. It costs no action, and can be undone.
   */
  private walksInstead(unit: Unit, cell: Cell, under: Unit | null): boolean {
    const attack = this.pending ? (this.pending.do === 'attack' && !this.showing ? this.pending.attack : null) : this.attack;
    if (!attack || unitAt(this.battle, cell) || !allowed(this.battle, { do: 'move', id: unit.id, to: cell })) return false;
    const blow = this.pending?.do === 'attack' && this.inArea(this.pending, cell, under) ? this.pending : this.command(unit, attack, cell, under);
    return blow !== null && inVain(this.battle, blow);
  }

  /** What would have been the best attack on this creature, if it had a use left. That is said once. */
  private ranOut(unit: Unit, foe: Unit): AttackId | null {
    const gone = missed(this.battle, unit, foe);
    return gone && !this.emptied.has(`${unit.id} ${gone}`) ? gone : null;
  }

  /** Whom a blow is meant for: whoever stands where it is aimed, or the creature in the brine that was tapped. */
  private preyOf(blow: Extract<Command, { do: 'attack' }>): Unit | undefined {
    return this.wired?.command === blow ? unitById(this.battle, this.wired.foe) : unitAt(this.battle, blow.at);
  }

  /** Is a tap here, on this body, still about the creature that the blow is aimed at? */
  private sameFoe(blow: Command, cell: Cell, under: Unit | null): boolean {
    if (blow.do !== 'attack') return false;
    const foe = this.preyOf(blow);
    const meant = unitAt(this.battle, cell) ?? (under ? unitById(this.battle, under.id) : undefined);
    return foe !== undefined && meant?.id === foe.id;
  }

  private stroll(command: Command): void {
    if (this.loses(command)) {
      // It ends the battle, and there is no undoing that.
      this.pending = command;
      this.options.sound('tap');
      this.refresh();
    } else void this.send(command);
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
    // Some of a big creature is in reach, and that is as good as all of it. The same goes for one that stands in brine that a blow runs through. What is being aimed at it already stays.
    const foe = unitAt(this.battle, cell) ?? body;
    if (foe?.side !== 'foe' || (foe.size === 1 && !attackOf(unit, attack).shock)) return null;
    const { pending } = this;
    if (pending?.do === 'attack' && pending.id === unit.id && pending.attack === attack && this.preyOf(pending)?.id === foe.id) return pending;
    const command = bestPlace(this.battle, unit, attack, foe);
    return command && this.wire(command, foe);
  }

  /** Remembers whom a blow is meant for if it gets there through brine. */
  private wire(command: Extract<Command, { do: 'attack' }>, foe: Unit): Extract<Command, { do: 'attack' }> {
    if (unitAt(this.battle, command.at)?.id !== foe.id) this.wired = { command, foe: foe.id };
    return command;
  }

  async send(command: Command): Promise<void> {
    if (this.busy || this.over || !allowed(this.battle, command)) return;
    // It has been on the panel. What is being aimed may stand there now.
    if (this.tipping && !this.options.riddle && command.do !== 'gift') this.tip = null;
    this.tipping = false;
    this.news = [];
    // Under something more urgent nobody has seen it yet.
    if (this.counsel && !this.aside && (this.reading.text === this.counsel.text || this.beheld.has(this.counsel.text))) this.counsel = null;
    this.aside = false;
    const before = this.battle;
    const steps = this.showing && command === this.pending ? this.does.slice(1) : [];
    if (command.do === 'kindle') this.options.learned.push(...KINDLED.filter((id) => !this.options.learned.includes(id)).slice(0, 1));
    const { battle, events } = run(before, command);
    // What was found was for the board before this order. That an order has been shown counts for the whole turn.
    if (battle.shown?.move) battle.shown = { turn: battle.shown.turn, move: 'gone' };
    else delete battle.shown;
    if (command.do === 'move' || this.options.riddle) this.undos.push(before);
    else this.undos.length = 0;
    this.battle = battle;
    this.turned = command.do === 'move' && battle.result === 'playing' ? this.redirected(before, battle, command.id) ?? this.freed(before, battle, command.id) ?? this.dims(before, battle) ?? this.exposed(before, battle, command) ?? this.spared(before, battle, command.id) : null;
    if (command.do === 'end' && battle.result === 'playing') {
      this.turns.push(battle);
      if (this.turns.length > KEPT) this.turns.shift();
    }
    // The turn begins with what was given, so that the clock goes to the turn before.
    if (command.do === 'gift') this.turns[this.turns.length - 1] = battle;
    const words = this.words(before, command, events, battle);
    // Kept before the animation, so that closing the page does not undo a turn.
    this.options.onChange(battle, this.rewinds, this.turns, this.undos);
    // Whoever has beaten one of them does not need to be introduced to the next.
    for (const event of events) {
      const gone = event.t === 'die' ? unitById(before, event.id) : undefined;
      if (gone?.side === 'foe' && !this.options.met.includes(gone.kind as FoeKind)) this.options.met.push(gone.kind as FoeKind);
    }
    const tricks = this.options.onPlayed(before, command, events, battle);
    const again = this.options.riddle !== undefined && battle.result === 'lost';
    // At once: whoever leaves while it is shown has tried as well.
    if (again) this.options.riddle!.fail();
    if (battle.result !== 'playing' && !again) {
      this.over = true;
      this.hurried = false;
      this.alone = events.some((event) => event.t === 'end' && event.quiet === true);
      // Whoever walks onto a chest has gone there, and whoever is dragged onto one as well.
      this.fetched = events.filter((event) => event.t === 'pickup' && event.fetched).length;
      this.options.onDecided(battle);
    }
    this.busy = true;
    this.theirs = command.do === 'end';
    this.blows = command.do === 'end' || command.do === 'attack';
    this.settle();
    this.pass(before, events, battle);
    const alight = new Set(goalLamps(before).flatMap(({ id, lit }) => (lit ? [id] : [])));
    this.burning = alight.size;
    this.refresh();
    const out = command.do === 'end' ? snuffed(before, events) : [];
    if (command.do === 'end') {
      this.hud.tell('');
      this.hud.announce(t('They move'), 'foes');
      this.applaud();
      await this.view.wait(0.35);
    }
    // Somebody of ours who falls comes before anything else that the line has to say.
    const down = command.do === 'end' ? fallsIn(before, events) : [];
    const downs = events.flatMap((event, i) => (command.do === 'end' && event.t === 'die' && unitById(before, event.id)?.side === 'crew' ? [i] : []));
    const news = (falls: number, lamps: string): void => {
      const text = [fallNews(down.slice(0, falls)), lamps].filter(Boolean).join(' ');
      this.hud.tell(text, undefined, falls > 0 ? 'skull' : 'lamp');
    };
    // In the creatures' turn it is said when it happens. Afterwards everybody is busy with the new numbers.
    let since = 0;
    await this.view.play(events, (i) => {
      if (this.gone) return;
      const event = events[i]!;
      if (event.t === 'gone' || (event.t === 'prop' && event.prop.kind === 'lamp' && !event.prop.own)) {
        if (event.t === 'prop' && event.prop.lit) alight.add(event.prop.id);
        else alight.delete(event.t === 'prop' ? event.prop.id : event.id);
        if (alight.size !== this.burning) {
          this.burning = alight.size;
          this.hud.draw(this.state());
        }
      }
      // One line for all of them, and it stays when the next hint is there.
      if (downs.includes(i) || out.some(({ at: when }) => when === i)) news(downs.filter((when) => when <= i).length, lampNews(out.filter(({ at: when }) => when <= i)));
      if (event.t === 'pickup' && !event.fetched) this.hud.tell(chestNews(before, events.slice(0, i + 2), !this.options.unpaid, this.options.emptied), LAMPS, 'salvage');
      if (command.do === 'end' && words && i === words.at && this.bark(words)) since = performance.now();
    });
    this.burning = null;
    // Where the lamps are what one has come for, it stays until the player goes on.
    const missed = battle.result === 'playing' && battle.goal.kind === 'lamps' && goalLamps(before).some(({ id }) => out.some(({ at: when }) => { const event = events[when]!; return (event.t === 'prop' ? event.prop.id : event.t === 'gone' ? event.id : null) === id; }));
    const fell = down.length > 0 && battle.result === 'playing';
    // Like a lamp that is missed, a fall stays until the player goes on.
    if (fell) news(down.length, lampNews(out));
    else if (out.length > 0) this.hud.tell(lampNews(out), missed ? undefined : LAMPS);
    if ((missed || fell) && !this.gone) this.linger();
    // Once, in words, when it happens. Where the mission is over, the page after it says so.
    if (before.dare?.state === 'open' && battle.dare?.state === 'failed' && battle.result === 'playing' && !fell) this.hud.tell(t('The dare is lost: {why}', { why: whyLost(battle.dare, battle) }), LOST_DARE, 'flag');
    if (since > 0 && this.view.speed === 1) await this.view.wait(Math.max(0, 1.5 - (performance.now() - since) / 1000));
    if (this.gone) return;
    this.hud.hush();
    this.praise.push(...tricks);
    // What the creatures' turn has brought belongs to this turn.
    if (battle.result !== 'playing' || command.do === 'end') this.applaud();
    if (battle.result === 'playing' && command.do === 'end') {
      // It stood where the orders are, and those are needed again. What has only just come up is seen also by whoever hurries.
      const read = this.hud.praised;
      if (read !== null && (this.view.speed === 1 || tricks.length > 0)) await this.view.wait(Math.max(0, PRAISE - read));
      if (this.gone) return;
      this.hud.toast([]);
    }
    if (this.view.speed > 1 && command.do === 'end') this.awaits = performance.now() + 350;
    this.view.speed = 1;
    this.view.show(battle);
    if (again) {
      this.hud.announce(battle.fallen.length > 0 ? t('Nobody may fall') : t('Not yet'), 'foes');
      this.options.sound('lost');
      await this.view.wait(1.3);
      if (this.gone) return;
      // Taps that were meant to hurry this along are not meant for the board.
      this.view.speed = 1;
      this.awaits = performance.now() + 350;
      this.busy = false;
      this.later = null;
      this.undos.pop();
      this.tip = this.told(before);
      this.restore(before);
      return;
    }
    this.busy = false;
    if (battle.result !== 'playing') {
      this.later = null;
      this.refresh();
      await this.view.wait(0.3);
      if (this.alone) {
        this.hud.announce(t('Nobody is left'), 'calm');
        await this.view.wait(1.1);
      }
      const moment = this.view.still ? null : momentOf(before, command, events, this.options.first, battle.dare);
      if (moment && !this.gone) {
        this.reel = new Reel(this.parent, this.stage, this.view, moment);
        await this.reel.ended;
      } else if (battle.result === 'won') {
        await this.view.cheer();
        if (battle.goal.kind === 'lamps' && !this.view.still) await this.admire();
      }
      else await this.view.wait(0.5);
      if (this.gone) return;
      this.options.onEnd(battle);
      // Behind the page everything goes back to where the battle ended.
      await this.reel?.leave(battle);
      if (this.reel && !this.gone) this.resize(this.stage.size.w, this.stage.size.h);
      this.reel = null;
      return;
    }
    if (command.do === 'end') {
      this.hud.announce(t('Turn {turn}', { turn: battle.turn }), 'ours');
      this.selected = this.crew()[0]?.id ?? null;
      this.taught = 0;
      this.picked = false;
      this.seen = 0;
      this.tip = this.told(battle) ?? this.tip;
      this.tipping = false;
      if (this.anybodyFalls()) this.options.sound('heart');
    } else if (this.unit?.acted ?? true) {
      // Go on to whoever still has something to do.
      this.selected = (this.unit && !this.unit.moved ? this.unit : this.crew().find((unit) => !unit.acted) ?? this.unit ?? this.crew()[0])?.id ?? null;
    }
    if (command.do === 'end' || command.do === 'gift') this.owed = true;
    this.bring();
    const { later } = this;
    this.later = null;
    if (later) {
      // Before anything is explained, or this tap would take away a text that nobody has seen.
      this.refresh();
      later();
      // It was the next order. Everything else waits until that one is done.
      if (this.busy) {
        if (words) this.options.said.delete(words.text);
        return;
      }
    }
    const [next] = steps;
    // What was shown goes on. Whatever there is to explain waits until it is done, or until somebody says no.
    if (next && !later && 'id' in next && allowed(battle, next)) this.show({ id: next.id, does: steps }, true);
    else {
      // Under the warning it would count as read without having been seen.
      if (!this.turned?.struck) this.explain(false);
      this.refresh();
    }
    if (words && command.do !== 'end' && this.looked !== null) this.options.said.delete(words.text);
    else if (words && command.do !== 'end') void this.afterwards(words, events.some(({ t }) => t === 'pickup') ? 0.8 : 0.2, events.some((event) => event.t === 'die' && unitById(before, event.id)?.side === 'crew'));
    if (command.do === 'end') this.offer();
  }

  /** Whom of the others a blow will now cost more than before this walk. */
  private redirected(before: Battle, battle: Battle, walker: number): { battle: Battle; title: string; text: string; struck: ReadonlySet<number> } | null {
    const [was, will] = [this.outlook(before).coming, this.outlook(battle).coming];
    const hit = this.crew().filter(({ id }) => id !== walker && (will.get(id)?.loss ?? 0) > (was.get(id)?.loss ?? 0));
    const names = hit.map(({ kind }) => CREW[kind as CrewKind].name);
    return names.length === 0 ? null : { battle, title: '', text: `<i class="harm">${t(names.length > 1 ? 'Now the blow hits {names}.|several' : 'Now the blow hits {names}.', { names: listed(names) })}</i>`, struck: new Set(hit.map(({ id }) => id)) };
  }

  /** The drill would have run into a barrel, and after this walk it does not. It never turns: somebody stands in its way, or nobody draws it any further. */
  private freed(before: Battle, battle: Battle, walker: number): { battle: Battle; title: string; text: string } | null {
    const drill = before.units.find(({ kind }) => kind === 'auger');
    if (!drill) return null;
    const runs = (b: Battle): Extract<Event, { t: 'attack' }> | undefined => run(b, { do: 'end' }).events.find((event): event is Extract<Event, { t: 'attack' }> => event.t === 'attack' && event.id === drill.id && event.attack === 'bore');
    const jams = (b: Battle): boolean => runs(b)?.hits.some((cell) => blockAt(b, cell)?.kind === 'barrel') === true;
    if (!jams(before) || jams(battle)) return null;
    const unit = unitById(battle, walker);
    const stops = unit && runs(battle)?.hits.some((cell) => same(cell, unit));
    return { battle, title: '', text: stops ? t('{name} is in its way now. The drill stops here and does not get to the barrel.', { name: CREW[unit.kind as CrewKind].name }) : t('Now the drill does not get to the barrel.') };
  }

  /** Where the lamps are what one has come for: one more of them will go out now that somebody has walked. */
  private dims(before: Battle, battle: Battle): { battle: Battle; title: string; text: string } | null {
    if (battle.goal.kind !== 'lamps') return null;
    const goals = new Set(goalLamps(battle).map(({ id }) => id));
    const out = (b: Battle): { id: number; by?: Unit | undefined }[] => {
      const { events } = run(b, { do: 'end' });
      return snuffed(b, events).flatMap(({ at: when, by }) => { const event = events[when]!; const id = event.t === 'prop' ? event.prop.id : event.t === 'gone' ? event.id : -1; return goals.has(id) ? [{ id, by }] : []; });
    };
    const known = new Set(out(before).map(({ id }) => id));
    const [fresh] = out(battle).filter(({ id }) => !known.has(id));
    return fresh ? { battle, title: '', text: fresh.by ? t('Now a lamp goes out: {name} hits it.', { name: FOES[fresh.by.kind as FoeKind].name }) : t('Now a lamp goes out when the turn ends.') } : null;
  }

  /** Onto a red cross: what that means, for whoever has forgotten. The step can still be taken back. */
  private exposed(before: Battle, battle: Battle, { id, to }: Extract<Command, { do: 'move' }>): { battle: Battle; title: string; text: string } | null {
    const walker = unitById(before, id)!;
    if (this.options.riddle || !unitById(battle, id) || hunted(before, walker, [to]).length === 0) return null;
    const { coming, events } = this.outlook(battle);
    const loss = coming.get(id);
    return { battle, title: t('Red cross.'), text: [crossText(before, walker), loss ? sumUp(loss, reasons(battle, events, id)) : ''].filter(Boolean).join(' ') };
  }

  /** Whoever is well walks onto what heals, and nothing happens. Without a word that looks like a fault. */
  private spared(before: Battle, battle: Battle, walker: number): { battle: Battle; title: string; text: string } | null {
    const [was, unit] = [unitById(before, walker), unitById(battle, walker)];
    if (!was || !unit || was.hp < was.maxHp || !battle.props.some((prop) => isAid(prop) && same(prop, unit))) return null;
    const what = about(battle, unit);
    return what && { battle, ...what };
  }

  /** Until the first order or tap of this turn. A tap that hurried the creatures along is not one. */
  private linger(): void {
    this.wipe?.();
    const touch = (): void => {
      if (this.busy || this.deaf) return;
      this.wipe?.();
      this.hud.tell('');
    };
    this.wipe = () => {
      window.removeEventListener('pointerdown', touch, true);
      window.removeEventListener('keydown', touch, true);
      this.wipe = null;
    };
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', touch, true);
  }

  /** The place with all its lamps lit, before a page covers it. A tap or a key is enough. */
  private async admire(): Promise<void> {
    if (this.hurried || this.gone) return;
    await Promise.race([this.view.wait(ADMIRE), new Promise<void>((done) => void (this.enough = done))]);
    this.enough = null;
  }

  /** The battle is over, and somebody wants to go on. */
  private hurry(): void {
    this.hurried = true;
    this.enough?.();
  }

  /** Now and then somebody says something, but not every turn. Only a friend who falls is never passed over in silence. */
  private words(before: Battle, command: Command, events: readonly Event[], battle: Battle): Remark | null {
    const parts = events.some((event) => event.t === 'leave') && battle.result !== 'lost';
    if ((battle.result !== 'playing' && !parts) || this.options.riddle) return null;
    if (parts) return remark(before, command, events, battle, this.options.said);
    const falls = events.some((event) => event.t === 'die' && unitById(before, event.id)?.side === 'crew');
    if (battle.turn < this.quiet && !falls) return null;
    const next = command.do === 'end' ? run(battle, { do: 'end' }).battle : null;
    const words = remark(before, command, events, battle, this.options.said, { grave: next !== null && this.crew().some(({ id }) => !unitById(next, id)) });
    if (words) this.quiet = battle.turn + 2;
    return words;
  }

  /** After an order of the player: when the number above the chest has gone, and only if nobody has touched anything since. */
  private async afterwards(words: Remark, pause: number, needed: boolean): Promise<void> {
    const { battle } = this;
    let touched = false;
    const touch = (): void => void (touched = true);
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', touch, true);
    await this.view.wait(pause);
    window.removeEventListener('pointerdown', touch, true);
    window.removeEventListener('keydown', touch, true);
    if (!touched && !this.busy && this.battle === battle) this.bark(words, needed);
  }

  private bark({ id, text }: Remark, needed = true, stays?: number): boolean {
    const speaker = this.view.units.get(id);
    if (!speaker || this.gone) return false;
    const { stage } = this;
    const [one, next] = [0, 1].map((x) => stage.toScreen(new Vector3(x, 0, 4)));
    const half = Math.hypot(next!.x - one!.x, next!.y - one!.y) * 0.4;
    const others: Seen[] = [...this.view.units.values()].filter((view) => view !== speaker).map(({ at, figure, unit }) => {
      const [head, feet] = [stage.over(at, figure.top, figure.near), stage.toScreen(at.clone())];
      // Whoever strikes or is struck next carries a number, at the feet.
      const matters = unit.intents.length > 0 || this.forecast.has(unit.id);
      return { left: feet.x - half * unit.size, right: feet.x + half * unit.size, top: head.y - 4, bottom: feet.y + (matters ? half : 4), weight: matters ? 4 : 2, must: matters };
    });
    // Chests and lamps matter less, but there is often room beside them as well. What is being talked about has to be seen.
    for (const { x, y } of this.battle.props) {
      const [head, feet] = [stage.toScreen(new Vector3(x, 0.8, y)), stage.toScreen(new Vector3(x, 0, y))];
      others.push({ left: feet.x - half, right: feet.x + half, top: head.y, bottom: feet.y + 4, weight: 0.3 });
    }
    for (const { x, y } of this.news.flatMap(({ cells }) => cells)) {
      const [head, feet] = [stage.toScreen(new Vector3(x, 0.8, y)), stage.toScreen(new Vector3(x, 0, y))];
      others.push({ left: feet.x - half, right: feet.x + half, top: head.y, bottom: feet.y + half * 0.8, weight: 4, must: true });
    }
    const free = this.hud.free(stage.size.w, stage.size.h);
    const [head, feet] = [1.45, -0.1].map((y) => stage.toScreen(speaker.at.clone().setY(stage.aloft(y))));
    const heard = this.hud.bark(told(text), {
      head: head!,
      // What the speaker is about to lose stays in sight.
      feet: { x: feet!.x, y: feet!.y + (this.forecast.has(id) && !this.busy ? half : 0) },
      room: { left: 6, right: free.right - 2, top: free.top - 10, bottom: free.bottom + 4 },
      others, needed, ...(stays ? { stays } : {}),
    });
    // What was left out for want of room can be said another time.
    if (!heard) this.options.said.delete(text);
    return heard;
  }

  key(key: string): void {
    this.reel?.skip();
    if (this.over) return this.busy ? undefined : this.hurry();
    if (this.busy) {
      if (key === 'Enter' || key === ' ') this.view.speed = 3;
      return;
    }
    const people = this.crew();
    const number = Number(key);
    if (number >= 1 && number <= people.length) this.select(people[number - 1]!.id);
    const attack = this.unit?.attacks[['q', 'w', 'e'].indexOf(key.toLowerCase())];
    if (attack) this.choose(attack);
    const arrow = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(key);
    if (arrow >= 0) this.steer(arrow);
    // Space is a tap on the board, without a cursor on what is being aimed at. It answers no question, just as a tap does not: that is for Enter and the button.
    if (key === ' ') {
      if (this.cursor) this.point(this.cursor, null);
      else if (this.asking || this.pending?.do === 'end') this.cancel();
      else this.again();
    }
    // While somebody is thinking, Enter is early for the yes it means, and must not end the turn.
    if (key === 'Enter' && !this.hasty && !this.thought) void (this.pending || this.asking ? this.confirm() : this.end());
    // Caps Lock and Shift change nothing.
    if (key.toLowerCase() === 'u' || key === 'Backspace') this.undo();
    // Once more for the whole order, where it can be had.
    if (key.toLowerCase() === 'h') typeof this.read === 'object' && this.read?.moves ? this.unveil() : this.ask();
    if (key.toLowerCase() === 'i') this.tell();
    if (key === 'Escape') {
      if (this.thought || this.pending || this.attack || this.asking || this.read || this.looked !== null) this.cancel();
      else this.options.onPause();
    }
  }

  /** Arrows move over the board as it is seen, also when it lies on its side. */
  private steer(arrow: number): void {
    const from = this.cursor ?? this.unit ?? { x: 3, y: 4 };
    const to = step(from, ((arrow + (this.stage.sideways ? 1 : 0)) % 4) as Dir);
    this.cursor = to.x >= 0 && to.y >= 0 && to.x < this.battle.w && to.y < this.rows() ? to : { x: from.x, y: from.y };
    this.refresh();
  }

  resize(w: number, h: number, travel = false): void {
    const { sideways } = this.stage;
    const free = this.hud.free(w, h);
    const rows = this.rows();
    const { fitted } = this;
    if (fitted.w === w && fitted.h === h) {
      // Room for the longest text so far, or every longer one would move the board a little.
      free.top = Math.max(free.top, fitted.top);
      free.bottom = Math.min(free.bottom, fitted.bottom);
    }
    // The bar of a browser that comes and goes does not turn the board. Turning the phone may.
    const known = fitted.w > 0 && fitted.w > fitted.h === w > h;
    this.fitted = { w, h, top: free.top, bottom: free.bottom, rows, turn: this.battle.turn };
    this.stage.fit(w, h, { w: this.battle.w, h: this.battle.h, rows }, free, { travel, known });
    // The sides of the board have other names now.
    if (this.stage.sideways === sideways) return;
    // And other cells are the ones behind somebody.
    this.view.mark(this.painted);
    this.hud.draw(this.state());
  }

  /** The rows that are still above the water, or have somebody in them. */
  private rows(): number {
    const { battle } = this;
    if (battle.flood === null) return battle.h;
    // In the middle of a turn the camera may go back, if somebody is thrown there, but not come nearer: nobody plans on a board that moves.
    this.seen = Math.max(this.seen, 3, (floodRow(battle) ?? 0) + 1, ...battle.units.map(({ y, size }) => y + size));
    return this.seen;
  }

  /** Runs after the picture is drawn, so that labels sit where the camera is now. */
  update(dt: number): void {
    const about = this.looked ?? (this.explaining ? this.meant : null);
    this.view.about = about;
    this.hud.hushed = this.blows && (this.busy || this.over);
    this.view.update(dt);
    this.reel?.update(dt);
    this.hud.label(this.view.units.values(), this.battle.props, this.stage, this.busy ? new Map() : this.forecast, about, { chosen: this.busy ? null : this.selected, half: this.busy ? NOBODY : this.half, strange: this.busy || this.over ? NOBODY : this.strangers, spent: this.busy ? NOBODY : this.spent, within: this.within, focus: this.looked !== null && this.looked !== this.fresh, marks: this.busy ? [] : this.battle.marks, turn: this.battle.turn, doomed: this.busy ? NOBODY : this.doomed, falls: this.falls, struck: this.struckNow, roams: this.roams, reached: this.reached, meant: this.explaining ? this.meant : null, wet: this.busy || (this.pending && this.pending.do !== 'end') ? NOBODY : this.wet });
  }

  /** For tests: the middle of a cell on the screen. */
  screen(cell: Cell): { x: number; y: number } {
    return this.view.screen(cell);
  }

  dispose(): void {
    this.gone = true;
    this.wipe?.();
    this.reel?.dispose();
    this.view.dispose();
    this.hud.dispose();
  }
}
