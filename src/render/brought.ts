import type { HelpKind } from '../game/helps';
import type { Shapes } from './shapes';

/** What the crew has brought to a board from somewhere else, where it is ground or something solid. It must not look like what always stood there. */

const [SACK, SACK_DARK, SEAM, HEMP, HEMP_DARK] = [0x7d8f62, 0x66774f, 0xe4d9b4, 0xe0c68c, 0xa8864c];

/** Sacks of sand that lie across each other like bricks. They are of green canvas with a pale seam: the salt of the island stands about in pale sacks with a knot. */
const bags = (s: Shapes, x: number, y: number): void => {
  const lay = (dx: number, low: number, dy: number, turn = 0): void => {
    s.ball(low > 0 ? SACK : SACK_DARK, 0.2, 2, { at: [x + dx, low + 0.1, y + dy], size: [1.25, 0.56, 0.86], turn: [0, turn, 0], rough: 0.012, shade: 0.45 });
    s.box(SEAM, 0.04, 0.075, 0.2, { at: [x + dx + 0.2, low + 0.12, y + dy], turn: [0, turn, 0], shade: 0, thin: true });
  };
  for (const dy of [-0.24, 0.24]) for (const dx of [-0.25, 0.22]) lay(dx, 0, dy, dx * dy);
  lay(-0.02, 0.19, 0.22, 0.06);
  lay(-0.24, 0.19, -0.2, -0.1);
  lay(0.22, 0.19, -0.18, 0.12);
  lay(0, 0.38, 0, -0.05);
};

/** Logs on empty barrels, tied together. It lies askew in its hole, with water on all sides, and its logs go across the planks: nobody takes it for the floor. */
const raft = (s: Shapes, x: number, y: number): void => {
  const askew = 0.13;
  const at = (dx: number, low: number, dy: number): [number, number, number] => [x + dx * Math.cos(askew) + dy * Math.sin(askew), low, y - dx * Math.sin(askew) + dy * Math.cos(askew)];
  for (const dy of [-0.23, 0.23]) for (const [long, wide, color] of [[0.94, 0.13, 0x3f8f9e], [0.84, 0.145, 0x2f6d7c]] as const) s.tube(color, wide, wide, long, 10, { at: at(0, -0.21, dy), turn: [0, askew, Math.PI / 2] });
  for (let i = 0; i < 4; i++) s.tube(i % 2 ? 0xe0b878 : 0xcf9f5c, 0.098, 0.098, i % 2 ? 0.86 : 0.8, 8, { at: at(-0.3 + i * 0.2, -0.06, i % 2 ? 0.02 : -0.01), turn: [Math.PI / 2, 0, askew], shade: 0.4 });
  for (const dy of [-0.23, 0.23]) s.box(HEMP, 0.86, 0.05, 0.075, { at: at(0, 0.035, dy), turn: [0, askew, 0], shade: 0 }).ball(HEMP_DARK, 0.07, 1, { at: at(0.1, 0.06, dy) });
};

/** Two ropes along the side, where the rail is missing, with a knot on each post. */
const line = (s: Shapes, x: number, y: number, side: -1 | 1): void => {
  const at = x + side * 0.5;
  for (const [high, sag] of [[0.34, 0.05], [0.17, 0.03]] as const) {
    for (const end of [-1, 1]) s.tube(HEMP, 0.06, 0.06, 0.54, 7, { at: [at + side * (0.34 - high) * 0.7, high - sag / 2, y + end * 0.25], turn: [Math.PI / 2 - end * 0.1, 0, 0], shade: 0.2, thin: true });
    for (const end of [-0.5, 0.5]) s.ball(HEMP_DARK, 0.09, 1, { at: [at + side * (0.34 - high) * 0.7, high + 0.01, y + end], thin: true });
  }
};

/** Draws what was brought to a cell, if it is ground or something solid. Lamps, tins and the pump are drawn like all others. */
export const brought = (kind: HelpKind, ground: Shapes, tall: Shapes, x: number, y: number): void => {
  if (kind === 'bags') bags(tall, x, y);
  else if (kind === 'raft') raft(ground, x, y);
  else if (kind === 'line') line(tall, x, y, x === 0 ? -1 : 1);
};
