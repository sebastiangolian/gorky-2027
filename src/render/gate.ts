import { terrain } from '../game/board';
import type { Battle } from '../game/state';
import { LAMPLIGHT, SOOT } from './pieces';
import type { Shapes } from './shapes';
import { isIron, isShip, type Theme } from './themes';

/** The way out, where a mission has one: a painted threshold, and at its far side a gate with flags that says from afar where to go. */

export const THRESHOLD = 0x4c9160;
const CREAM = 0xf6ecd0;
const FLAGS = [0xd9482f, CREAM, 0x2f8f9a, 0xf0b13c] as const;
const PLANK = 0x9b6d3f;

/** Does the way lead out behind the first row or in front of the last one? */
const leadsUp = ({ terrain: ground, w }: Battle): boolean => ground.slice(0, w).includes('exit');

/** Two marks on every cell of the threshold, pointing the way out. Under the frames, so that those stay as clear as elsewhere. */
export const threshold = (s: Shapes, battle: Battle, x: number, y: number): void => {
  const out = leadsUp(battle) ? -1 : 1;
  for (const back of [-0.05, 0.21]) for (const side of [-1, 1]) s.box(CREAM, 0.37, 0.016, 0.085, { at: [x + side * 0.115, 0.008, y - out * back], turn: [0, out * side * 0.78, 0], shade: 0, thin: true });
};

/** Between two posts, with a flag every few hands. It hangs through in the middle. */
const garland = (s: Shapes, from: number, to: number, y: number, high: number, deep: number, size: number): void => {
  const count = Math.max(4, Math.round((to - from) / 0.36));
  const at = (i: number): readonly [number, number] => [from + ((to - from) * i) / count, high - deep * (1 - ((2 * i) / count - 1) ** 2)];
  for (let i = 0; i < count; i++) {
    const [[ax, ay], [bx, by]] = [at(i), at(i + 1)];
    s.box(CREAM, Math.hypot(bx - ax, by - ay) + 0.02, 0.03, 0.03, { at: [(ax + bx) / 2, (ay + by) / 2, y], turn: [0, 0, Math.atan2(by - ay, bx - ax)], shade: 0, thin: true });
    // Half turned, so that they are flags from the front and from the side as well, for a board that lies.
    s.cone(FLAGS[i % FLAGS.length]!, size * 0.66, size, 4, { at: [(ax + bx) / 2, (ay + by) / 2 - size / 2, y], turn: [Math.PI, 0.7, 0], size: [1, 1, 0.12], shade: 0.1, thin: true });
  }
};

const post = (s: Shapes, theme: Theme, x: number, y: number, high: number): void => {
  if (theme === 'town') s.box(0xa9a58f, 0.3, high, 0.3, { at: [x, high / 2, y], shade: 0.4, drawn: 'blocks' }).box(0xd6d0b8, 0.4, 0.09, 0.4, { at: [x, high + 0.02, y] });
  else if (isShip(theme)) for (const i of [0, 1, 2, 3, 4]) s.tube(i % 2 ? CREAM : 0xc8402f, 0.075, 0.075, (high + 0.4) / 5, 9, { at: [x, -0.4 + ((high + 0.4) / 5) * (i + 0.5), y], shade: 0 });
  else if (isIron(theme)) s.box(0xe0b045, 0.15, high + 0.4, 0.15, { at: [x, high / 2 - 0.2, y], shade: 0.3 }).box(SOOT, 0.17, 0.12, 0.17, { at: [x, high * 0.45, y], shade: 0 }).box(SOOT, 0.17, 0.12, 0.17, { at: [x, high * 0.8, y], shade: 0 });
  else s.taper(theme === 'ebb' ? 0x6e4c33 : 0x7a5634, 0.2, high + 0.1, 0.2, 0.8, { at: [x, high / 2 - 0.05, y], drawn: 'grain' });
  s.ball(LAMPLIGHT, 0.1, 1, { at: [x, high + 0.12, y], shade: 0, glow: 2.4 });
};

export const gate = (s: Shapes, battle: Battle, theme: Theme): void => {
  if (battle.goal.kind !== 'exit') return;
  const up = leadsUp(battle);
  const row = up ? 0 : battle.h - 1;
  const cells = Array.from({ length: battle.w }, (_, x) => x).filter((x) => terrain(battle, { x, y: row }) === 'exit');
  const [from, to] = [cells[0]! - 0.5, cells.at(-1)! + 0.5];
  const [mid, wide] = [(from + to) / 2, to - from];
  if (!up) {
    // In front of the last row nothing may be higher than a knee. The posts stand beside it.
    const y = row + 0.58;
    for (const x of [from, to]) post(s, theme, x, y, 0.95);
    garland(s, from, to, y, 0.34, 0.08, 0.2);
    return;
  }
  const y = -0.62;
  const high = 1.3;
  for (const x of [from, to]) post(s, theme, x, y, high);
  const beam = theme === 'town' || theme === 'mine';
  garland(s, from, to, y + (beam ? 0.1 : 0), high - (beam ? 0.16 : 0.08), 0.14, 0.27);
  if (beam) s.box(theme === 'town' ? 0x8a5a34 : 0x8f6840, wide + 0.5, 0.17, 0.24, { at: [mid, high + 0.02, y], drawn: 'grain' });
  // Both halves of the door stand open.
  if (theme === 'town') for (const [x, side] of [[from, 1], [to, -1]] as const) s.box(PLANK, 0.08, 0.95, 0.9, { at: [x + side * 0.16, 0.46, y - 0.5], turn: [0, side * 0.25, 0], drawn: 'boards' });
  // Something to walk on, to the wreck, up the stairs or across to the Petrel.
  if (theme === 'ebb' || isShip(theme)) s.box(PLANK, 1.1, 0.09, 1.7, { at: [mid, 0.14, y - 0.6], turn: [0.16, 0, 0], drawn: 'boards' });
  if (isIron(theme) && !isShip(theme)) for (const i of [0, 1, 2, 3]) s.box(0x8d9ca3, 1.5, 0.08, 0.3, { at: [mid, 0.08 + i * 0.15, y - 0.1 - i * 0.3] });
};
