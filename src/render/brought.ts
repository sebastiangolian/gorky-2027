import type { HelpKind } from '../game/helps';
import type { Shapes } from './shapes';

/** What the crew has brought to a board from somewhere else, where it is ground or something solid. It must not look like what always stood there. */

const [SACK, SEAM, HEMP, HEMP_DARK] = [0xc9ae78, 0x8a6b3e, 0xe0c68c, 0xa8864c];

/** Sacks of sand that lie across each other like bricks. */
const bags = (s: Shapes, x: number, y: number): void => {
  const lay = (dx: number, low: number, dy: number, turn = 0): void => {
    s.ball(SACK, 0.2, 2, { at: [x + dx, low + 0.1, y + dy], size: [1.25, 0.56, 0.86], turn: [0, turn, 0], rough: 0.012, shade: 0.45 });
    s.box(SEAM, 0.035, 0.06, 0.12, { at: [x + dx + 0.235, low + 0.1, y + dy], turn: [0, turn, 0], shade: 0, thin: true });
  };
  for (const dy of [-0.24, 0.24]) for (const dx of [-0.25, 0.22]) lay(dx, 0, dy, dx * dy);
  lay(-0.02, 0.19, 0.22, 0.06);
  lay(-0.24, 0.19, -0.2, -0.1);
  lay(0.22, 0.19, -0.18, 0.12);
  lay(0, 0.38, 0, -0.05);
};

/** A pump with a long lever, and a hose that goes over the edge. */
const pump = (s: Shapes, x: number, y: number): void => {
  s.box(0x8a5f38, 0.86, 0.1, 0.7, { at: [x, 0.05, y], drawn: 'boards' });
  s.tube(0xb9502f, 0.19, 0.22, 0.42, 12, { at: [x - 0.12, 0.31, y], shade: 0.45 }).tube(0xd9b04a, 0.23, 0.23, 0.06, 12, { at: [x - 0.12, 0.53, y] });
  s.tube(0x8d9ca3, 0.04, 0.04, 0.22, 7, { at: [x - 0.12, 0.64, y] });
  s.box(0xb98a57, 0.92, 0.06, 0.07, { at: [x + 0.08, 0.72, y], turn: [0, 0, 0.16] }).box(0xb98a57, 0.07, 0.06, 0.5, { at: [x + 0.5, 0.79, y] });
  s.ring(0x35505a, 0.17, 0.045, { at: [x + 0.24, 0.13, y + 0.1], turn: [Math.PI / 2, 0, 0] }).ring(0x35505a, 0.15, 0.045, { at: [x + 0.24, 0.21, y + 0.1], turn: [Math.PI / 2, 0, 0] });
};

/** Logs on empty barrels, tied together. It lies a little lower than the planks beside it. */
const raft = (s: Shapes, x: number, y: number): void => {
  for (let i = 0; i < 4; i++) s.tube(i % 2 ? 0xb98a57 : 0xa87646, 0.115, 0.115, 0.98, 8, { at: [x, -0.11, y - 0.36 + i * 0.24], turn: [0, 0, Math.PI / 2], shade: 0.4 });
  for (const dx of [-0.32, 0.32]) s.box(HEMP, 0.07, 0.05, 0.96, { at: [x + dx, 0, y], shade: 0 });
  for (const dy of [-0.2, 0.2]) s.tube(0x4f7f8c, 0.16, 0.16, 0.8, 10, { at: [x, -0.32, y + dy], turn: [0, 0, Math.PI / 2] });
};

/** Two ropes along the side, where the rail is missing, with a knot on each post. */
const line = (s: Shapes, x: number, y: number, side: -1 | 1): void => {
  const at = x + side * 0.5;
  for (const [high, sag] of [[0.34, 0.05], [0.17, 0.03]] as const) {
    for (const end of [-1, 1]) s.tube(HEMP, 0.06, 0.06, 0.54, 7, { at: [at + side * (0.34 - high) * 0.7, high - sag / 2, y + end * 0.25], turn: [Math.PI / 2 - end * 0.1, 0, 0], shade: 0.2, thin: true });
    for (const end of [-0.5, 0.5]) s.ball(HEMP_DARK, 0.09, 1, { at: [at + side * (0.34 - high) * 0.7, high + 0.01, y + end], thin: true });
  }
};

/** Draws what was brought to a cell, if it is ground or something solid. Lamps and tins are drawn like all others. */
export const brought = (kind: HelpKind, ground: Shapes, tall: Shapes, x: number, y: number): void => {
  if (kind === 'bags') bags(tall, x, y);
  else if (kind === 'pump') pump(tall, x, y);
  else if (kind === 'raft') raft(ground, x, y);
  else if (kind === 'line') line(tall, x, y, x === 0 ? -1 : 1);
};
