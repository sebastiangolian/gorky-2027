import type { AttackId } from '../src/game/attacks';
import type { Kind } from '../src/game/kinds';
import type { Battle, Command, Unit } from '../src/game/state';
import { Play } from '../src/play';
import type { Marks } from '../src/render/board';
import type { Forecast } from '../src/ui/hud';
import { find } from './helpers';

/** What these tests look at. */
export interface Inside {
  battle: Battle; pending: Command | null; posed: { at: number }; cursor: { x: number; y: number } | null; selected: number | null; asking: boolean;
  tell: () => void; tap: (x: number, y: number) => void; forecast: Map<number, Forecast>; view: object;
  marks: Marks; signs: { half: ReadonlySet<number>; strange: ReadonlySet<number>; doomed: ReadonlySet<number>; wet: ReadonlySet<number>; falls: ReadonlySet<number>; meant: number | null }; log: string[];
  choose: (attack: AttackId) => void; point: (cell: { x: number; y: number }, under: Unit | null) => void; key: (key: string) => void;
  options: { met: string[]; learned: string[] }; looked: number | null; lesson: string | null; stage: { sideways: boolean }; shown: { falls: ReadonlySet<number>; hint: { title: string; text: string } | null; harm: string | null; spares: boolean; fatal: boolean; snuffs: boolean; more: 'known' | 'new' | null; behind: 'it' | 'beside' | null }; cancel: () => void;
  send: (command: Command) => Promise<void>; undo: () => void; during?: (() => void) | undefined; hud: { free: () => { top: number; bottom: number } }; fitted: { bottom: number };
  explain: (begins?: boolean) => void; settle: () => void; resize: () => void; does: readonly Command[]; attack: AttackId | null; select: (id: number) => void;
  refresh: () => void; update: (dt: number) => void; describe: (command: Command) => { text: string };
}

/** The half of the game that thinks before an order, without a screen. */
export const table = (battle: Battle, who: Kind, riddle = false): Inside => {
  const play = Object.create(Play.prototype) as Inside;
  const log: string[] = [];
  Object.assign(play, {
    log, battle, options: { sound: () => {}, met: [], learned: [], riddle: riddle ? { hint: '', failed: 0, fail: () => {} } : undefined }, selected: find(battle, who).id,
    busy: false, over: false, attack: null, pending: null, looked: null, fresh: null, cursor: null, asking: false, read: null, lesson: null, tip: null, news: [], counsel: null, aside: false, reading: { text: '', since: 0 }, beheld: new Map(), burning: null, praise: [], more: false, unread: false, recalls: null, recalled: new Set(), put: [], swapped: null, emptied: new Set(), undos: [], turns: [battle], rewinds: 1, posed: { what: null, at: 0 },
    stage: { sideways: false }, picked: false, does: [], thought: null, owed: false, taught: 0, fates: [], swept: new Set(), wet: new Set(), thrown: [], ahead: [], forecast: new Map(), lit: new Set(),
    fitted: { w: 0, h: 0, top: 0, bottom: 0, rows: 0, turn: battle.turn }, half: new Set(), behind: null, quick: null,
    view: { mark: (marks: Marks) => { play.marks = marks; }, update: () => {}, units: new Map() },
    hud: { draw: (state: Inside['shown']) => { play.shown = state; }, free: () => ({ top: 0, bottom: 0 }), nudge: (reason: string) => log.push(`refused: ${reason}`), label: (...all: unknown[]) => { play.signs = all[5] as Inside['signs']; } },
    send: (command: Command) => { log.push(command.do); },
  });
  play.refresh();
  return play;
};
