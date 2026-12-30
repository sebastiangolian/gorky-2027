import { Random } from '../core/random';
import { wardOf } from '../game/board';
import type { Battle } from '../game/state';
import { beanRow, cottage, fence, steps } from './garden';
import { house, kelp, LAMPLIGHT, PLASTER, ROOFS, shell, SOOT, type House } from './pieces';
import { TABLE } from './shift';
import type { Drawn, Shapes } from './shapes';
import { PALETTES, type Hour, type Palette, type Theme } from './themes';

/** Larger things around the board that say where this is. Behind it they may be tall, in front of it they lie low. */

const WOOD = 0x7a5634;
const STEEL = 0x8f4a2c;
const IRON = 0x55616a;

/** A rowing boat. */
const boat = (s: Shapes, x: number, y: number, turn: number, color: number): void => {
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  const at = (along: number, high: number, side = 0): [number, number, number] => [x + along * c + side * n, high, y - along * n + side * c];
  s.hull(color, 1.2, 0.26, 0.5, { at: at(0, -0.3), turn: [0, turn, 0], shade: 0.3 }).hull(0x3b2a20, 1.02, 0.05, 0.38, { at: at(-0.01, -0.15), turn: [0, turn, 0] });
  for (const along of [-0.28, 0.12]) s.box(0xb98a57, 0.13, 0.04, 0.42, { at: at(along, -0.11), turn: [0, turn, 0] });
  s.tube(0xb98a57, 0.018, 0.018, 1.0, 5, { at: at(0.05, -0.07, 0.1), turn: [0, turn + 0.3, Math.PI / 2] });
};

/** The Petrel, waiting at the pier. */
const tug = (s: Shapes, x: number, y: number): void => {
  s.hull(0x8f2f2a, 3.5, 0.44, 1.12, { at: [x + 0.16, -0.27, y], shade: 0.4 }).hull(0xe9dfc8, 3.62, 0.09, 1.2, { at: [x + 0.17, -0.03, y] }).hull(0x9b7448, 3.36, 0.06, 0.98, { at: [x + 0.15, 0.03, y], drawn: 'grain' });
  s.box(0xf0e8d6, 0.95, 0.42, 0.62, { at: [x + 0.35, 0.2, y], shade: 0.25 }).box(0x2f6b74, 1.08, 0.07, 0.74, { at: [x + 0.35, 0.44, y] });
  for (const at of [0.08, 0.36, 0.64]) s.box(LAMPLIGHT, 0.17, 0.15, 0.04, { at: [x + at, 0.25, y + 0.31], shade: 0, glow: 2.4 });
  s.tube(0xd9772e, 0.16, 0.18, 0.5, 9, { at: [x - 0.42, 0.26, y] }).tube(SOOT, 0.17, 0.17, 0.13, 9, { at: [x - 0.42, 0.53, y] });
  for (const at of [-1.0, -0.2, 0.7, 1.4]) s.ring(0x25282c, 0.13, 0.05, { at: [x + at, -0.12, y + 0.5] });
};

const buoy = (s: Shapes, x: number, y: number): void => {
  s.tube(0xc4402e, 0.1, 0.26, 0.4, 8, { at: [x, -0.2, y], turn: [0.12, 0, 0.1] }).tube(0xf0e6d0, 0.17, 0.2, 0.1, 8, { at: [x, -0.2, y], turn: [0.12, 0, 0.1] }).ball(LAMPLIGHT, 0.07, 1, { at: [x - 0.03, 0.05, y + 0.03], shade: 0, glow: 2 });
};

const graves = (s: Shapes, x: number, y: number, random: Random): void => {
  s.ball(0x3d4b52, 0.75, 2, { at: [x, -0.62, y], size: [1.3, 0.55, 0.9], rough: 0.05 });
  for (const at of [-0.45, 0, 0.45]) {
    const lean = random.range(-0.25, 0.25);
    s.box(0x9aa2ae, 0.07, 0.44, 0.07, { at: [x + at, 0, y + random.range(-0.15, 0.15)], turn: [0, 0, lean] }).box(0x9aa2ae, 0.27, 0.07, 0.07, { at: [x + at - Math.sin(lean) * 0.08, 0.09, y], turn: [0, 0, lean] });
  }
};

/** A heap of salt with a shovel in it. */
const heap = (s: Shapes, x: number, y: number, size: number): void => {
  s.cone(0xe4ebe6, 0.62 * size, 0.62 * size, 9, { at: [x, 0.24 * size, y], rough: 0.03, shade: 0.35 });
  s.tube(0x8a5f38, 0.02, 0.02, 0.6, 5, { at: [x + 0.3 * size, 0.42, y + 0.24], turn: [0.3, 0, -0.45] }).box(0x59656b, 0.16, 0.2, 0.03, { at: [x + 0.17 * size, 0.16, y + 0.17], turn: [0.3, 0, -0.45] });
};

const stack = (s: Shapes, x: number, y: number, high: number): void => {
  s.tube(0x8e4a38, 0.28, 0.4, high, 10, { at: [x, high / 2 - 0.05, y], shade: 0.5 }).tube(0xe0d6c4, 0.31, 0.32, 0.12, 10, { at: [x, high * 0.82, y] }).tube(SOOT, 0.32, 0.32, 0.12, 10, { at: [x, high - 0.06, y] });
};

/** Rails with a wagon of salt. */
const wagon = (s: Shapes, x: number, y: number): void => {
  for (let i = -3; i <= 3; i++) s.box(0x5a4632, 0.12, 0.05, 0.8, { at: [x + i * 0.45, -0.03, y] });
  for (const side of [-0.25, 0.25]) s.box(0x8a959b, 3.2, 0.05, 0.05, { at: [x, 0.02, y + side] });
  s.taper(0x4f5f68, 0.62, 0.34, 0.5, 1.25, { at: [x + 0.4, 0.32, y], shade: 0.4 }).ball(0xdfe8e4, 0.34, 2, { at: [x + 0.4, 0.44, y], size: [1.05, 0.55, 0.8], rough: 0.03 });
  for (const at of [0.16, 0.64]) s.tube(SOOT, 0.11, 0.11, 0.06, 8, { at: [x + at, 0.12, y + 0.29], turn: [Math.PI / 2, 0, 0] });
};

const prop = (s: Shapes, x: number, y: number): void => {
  for (const side of [-0.7, 0.7]) s.box(0x7a5634, 0.17, 1.0, 0.17, { at: [x + side, 0.4, y] });
  s.box(0x8f6840, 1.8, 0.17, 0.2, { at: [x, 0.95, y], drawn: 'grain' }).ball(LAMPLIGHT, 0.09, 1, { at: [x, 0.72, y], shade: 0, glow: 2.4 }).tube(SOOT, 0.02, 0.02, 0.16, 5, { at: [x, 0.85, y] });
};

/** What is left of a ship, lying on its side. */
const wreck = (s: Shapes, x: number, y: number): void => {
  // One looks into her: dark planks, the ribs, and the rail around them.
  s.hull(0x7a5138, 4.9, 0.62, 1.5, { at: [x, 0.16, y], turn: [0.38, 0.08, 0], shade: 0.4, drawn: 'boards' }).hull(0x8a3a2c, 4.96, 0.1, 1.56, { at: [x, 0.44, y + 0.1], turn: [0.38, 0.08, 0] }).hull(0x2a1d16, 4.6, 0.1, 1.24, { at: [x, 0.5, y + 0.11], turn: [0.38, 0.08, 0], drawn: 'grain' });
  for (let i = 0; i < 8; i++) s.taper(0x6e4c33, 0.13, 1.15 - Math.abs(i - 3.5) * 0.1, 0.13, 0.55, { at: [x - 1.75 + i * 0.5, 0.62, y - 0.28], turn: [-0.35, 0, 0] });
  s.tube(0x7a5634, 0.05, 0.08, 2.4, 7, { at: [x + 0.7, 0.75, y + 0.1], turn: [0.3, 0, -0.9] }).box(0xc9b78f, 0.9, 0.02, 0.6, { at: [x + 1.35, 0.62, y + 0.35], turn: [0.5, 0.3, -0.4], shade: 0.3 });
  s.tube(0x2b3942, 0.13, 0.13, 0.05, 9, { at: [x - 1.1, 0.24, y + 0.64], turn: [Math.PI / 2 - 0.35, 0, 0] }).tube(0x2b3942, 0.13, 0.13, 0.05, 9, { at: [x + 0.1, 0.24, y + 0.7], turn: [Math.PI / 2 - 0.35, 0, 0] });
};

const anchor = (s: Shapes, x: number, y: number): void => {
  s.box(0x55616a, 0.09, 0.09, 1.0, { at: [x, 0.1, y], turn: [0.12, 0.5, 0] }).box(0x55616a, 0.5, 0.07, 0.07, { at: [x - 0.19, 0.16, y - 0.34], turn: [0, 0.5, 0] }).ring(0x55616a, 0.08, 0.025, { at: [x - 0.26, 0.18, y - 0.46] });
  s.taper(0x55616a, 0.8, 0.09, 0.12, 1, { at: [x + 0.23, 0.05, y + 0.42], turn: [0, 0.5, 0] });
  for (let i = 0; i < 5; i++) s.ring(0x55616a, 0.055, 0.02, { at: [x - 0.4 - i * 0.13, 0.03, y - 0.5 + (i % 2) * 0.05], turn: [Math.PI / 2, 0, i % 2 ? 0 : 0.8] });
};

/** The derrick over the bore hole. */
const derrick = (s: Shapes, x: number, y: number): void => {
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) s.tube(STEEL, 0.05, 0.07, 3.1, 6, { at: [x + dx * 0.42, 1.4, y + dy * 0.42], turn: [-dy * 0.17, 0, dx * 0.17] });
  for (let i = 0; i < 4; i++) {
    const wide = 1.25 - i * 0.29;
    for (const side of [-1, 1]) s.box(STEEL, wide, 0.06, 0.06, { at: [x, 0.35 + i * 0.75, y + (side * wide) / 2] }).box(STEEL, 0.06, 0.06, wide, { at: [x + (side * wide) / 2, 0.35 + i * 0.75, y] });
  }
  s.box(SOOT, 0.42, 0.16, 0.42, { at: [x, 2.95, y] }).ball(LAMPLIGHT, 0.1, 1, { at: [x, 3.12, y], shade: 0, glow: 2.4 }).tube(0x8d9ca3, 0.07, 0.07, 2.6, 7, { at: [x, 1.4, y] });
};

const tank = (s: Shapes, x: number, y: number): void => {
  s.tube(0xb8622f, 0.75, 0.75, 1.0, 14, { at: [x, 0.35, y], shade: 0.5 }).tube(0xe8dcc0, 0.765, 0.765, 0.34, 14, { at: [x, 0.42, y], shade: 0.1 }).cone(0x55616a, 0.8, 0.2, 14, { at: [x, 0.95, y] });
  // The number on the side.
  s.ring(0x2b3942, 0.075, 0.022, { at: [x, 0.5, y + 0.77] }).box(0x2b3942, 0.04, 0.17, 0.03, { at: [x + 0.075, 0.4, y + 0.77], shade: 0 });
};

/** Shelves of the store: tins, bottles and lamps, as somebody left them who counted everything twice. */
const racks = (s: Shapes, x: number, y: number, random: Random): void => {
  for (const side of [-1, 1]) s.box(0x6d4a2c, 0.12, 1.9, 0.5, { at: [x + side * 1.25, 0.95, y] });
  s.box(0x5a3f2e, 2.5, 1.8, 0.06, { at: [x, 0.95, y - 0.24], shade: 0.4, drawn: 'boards' });
  for (const high of [0.3, 0.88, 1.46]) {
    s.box(0x9b6d3f, 2.5, 0.09, 0.52, { at: [x, high, y], drawn: 'grain' });
    for (let i = 0; i < 6; i++) {
      const at: [number, number, number] = [x - 1 + i * 0.4, high + 0.2, y + 0.08];
      const kind = random.int(0, 4);
      if (kind === 0) continue;
      if (kind === 1) s.box(random.pick([0xb98a57, 0x8a6644]), 0.3, 0.3, 0.28, { at, shade: 0.3 });
      else if (kind === 2) s.tube(0x5f8f9a, 0.07, 0.09, 0.3, 8, { at }).tube(0x2b3942, 0.03, 0.03, 0.1, 6, { at: [at[0], at[1] + 0.2, at[2]] });
      else s.tube(random.pick([0xc4402e, 0xd9a441, 0x6d9468]), 0.12, 0.12, 0.28, 10, { at, shade: 0.3 }).tube(0xe8dcc0, 0.124, 0.124, 0.1, 10, { at });
    }
  }
};

/** Ribs of a ship much older than the others, still standing in two rows. */
const ribs = (s: Shapes, x: number, y: number): void => {
  s.box(0x5a3f2e, 5.2, 0.16, 0.2, { at: [x, 0, y], turn: [0, 0.06, 0], drawn: 'boards' });
  for (let i = 0; i < 8; i++) {
    const high = 1.5 - Math.abs(i - 3.2) * 0.17;
    for (const side of [-1, 1]) {
      if (i === 5 && side === 1) continue;
      s.taper(0x6e4c33, 0.15, high, 0.17, 0.6, { at: [x - 2.2 + i * 0.62, high * 0.42, y + side * 0.62], turn: [side * 0.42, 0, 0], drawn: 'grain' });
      s.taper(0x6e4c33, 0.13, high * 0.55, 0.14, 0.5, { at: [x - 2.2 + i * 0.62, high * 1.02, y + side * 0.68], turn: [-side * 0.5, 0, 0] });
    }
  }
  s.tube(0x6e4c33, 0.07, 0.1, 1.5, 7, { at: [x + 2.75, 0.55, y], turn: [0, 0, -0.7] });
};

/** A ship that still has her colours, leaning on her side. */
const hull = (s: Shapes, x: number, y: number): void => {
  s.hull(0x3f7a5a, 5.2, 0.95, 1.7, { at: [x, 0.36, y], turn: [0.3, 0.05, 0.05], shade: 0.45, drawn: 'boards' }).hull(0xf0e9d8, 5.3, 0.14, 1.78, { at: [x - 0.02, 0.84, y + 0.13], turn: [0.3, 0.05, 0.05] }).hull(0x8a6a48, 4.9, 0.12, 1.5, { at: [x - 0.03, 0.9, y + 0.14], turn: [0.3, 0.05, 0.05], drawn: 'grain' });
  for (let i = 0; i < 5; i++) s.tube(0x2b3942, 0.12, 0.12, 0.05, 9, { at: [x - 1.5 + i * 0.72, 0.4 + i * 0.035, y + 0.7], turn: [Math.PI / 2 - 0.2, 0, 0] });
  s.box(0xe3d8c0, 1.3, 0.55, 0.8, { at: [x + 0.9, 1.12, y - 0.1], turn: [0.2, 0.05, 0.05], shade: 0.35 }).tube(SOOT, 0.17, 0.2, 0.8, 9, { at: [x - 0.1, 1.3, y - 0.2], turn: [0.2, 0, 0.12] }).tube(WOOD, 0.045, 0.07, 1.9, 6, { at: [x - 1.5, 1.6, y - 0.1], turn: [0.2, 0, 0.18] });
};

/** A buoy that lies where the sea has left it, with its chain. */
const stranded = (s: Shapes, x: number, y: number): void => {
  s.tube(0xc4402e, 0.16, 0.42, 0.62, 9, { at: [x, 0.24, y], turn: [0.2, 0, 1.05], shade: 0.4 }).tube(0xf0e6d0, 0.27, 0.33, 0.16, 9, { at: [x, 0.25, y], turn: [0.2, 0, 1.05] }).ball(SOOT, 0.1, 1, { at: [x - 0.36, 0.42, y + 0.04] });
  for (let i = 0; i < 6; i++) s.ring(IRON, 0.07, 0.024, { at: [x + 0.4 + i * 0.15, 0.03, y + (i % 2) * 0.07], turn: [Math.PI / 2, 0, i % 2 ? 0 : 0.8] });
};

/** A stone beacon of the old channel, without its lamp. */
const beacon = (s: Shapes, x: number, y: number): void => {
  s.ball(0x4d5560, 0.8, 1, { at: [x, -0.1, y], size: [1.3, 0.6, 1], rough: 0.09 });
  s.taper(0xb8b2a0, 0.7, 1.5, 0.7, 0.68, { at: [x, 0.9, y], shade: 0.45 }).box(0x9c4a3a, 0.62, 0.22, 0.62, { at: [x, 1.0, y] }).box(0x8d897b, 0.68, 0.09, 0.68, { at: [x, 1.68, y] });
  for (const [dx, dy] of [[-0.24, -0.24], [0.24, -0.24], [0.24, 0.24]] as const) s.tube(SOOT, 0.025, 0.025, 0.5, 5, { at: [x + dx, 1.95, y + dy] });
};

/** A crane with a small lit cab. */
const crane = (s: Shapes, x: number, y: number, side: 1 | -1, color = 0xc9973f): void => {
  s.tube(SOOT, 0.34, 0.4, 0.3, 9, { at: [x, 0.1, y] }).box(color, 0.24, 2.3, 0.24, { at: [x, 1.3, y], shade: 0.4 });
  s.box(0xe8dcc0, 0.5, 0.42, 0.46, { at: [x, 1.55, y + 0.12], shade: 0.3 }).box(LAMPLIGHT, 0.32, 0.18, 0.04, { at: [x, 1.6, y + 0.36], shade: 0, glow: 2.4 }).box(SOOT, 0.58, 0.06, 0.54, { at: [x, 1.79, y + 0.12] });
  s.box(color, 2.9, 0.15, 0.15, { at: [x + side * 0.95, 2.56, y], turn: [0, 0, side * 0.1], shade: 0.2 }).box(SOOT, 0.46, 0.36, 0.34, { at: [x - side * 0.52, 2.36, y] });
  for (let i = 0; i < 4; i++) s.box(SOOT, 0.05, 0.17, 0.17, { at: [x + side * (0.35 + i * 0.55), 2.5 + i * 0.055, y], turn: [0, 0, side * 0.1], shade: 0 });
  s.tube(SOOT, 0.018, 0.018, 1.2, 5, { at: [x + side * 2.2, 2.06, y] }).box(0xb0412f, 0.2, 0.2, 0.16, { at: [x + side * 2.2, 1.4, y] }).ring(SOOT, 0.08, 0.026, { at: [x + side * 2.2, 1.24, y] });
};

/** A shed at the end of a pier on poles, with nets and boxes for the fish. */
const jetty = (s: Shapes, x: number, y: number, random: Random): void => {
  for (let i = 0; i < 9; i++) s.box(random.pick([0x8a6644, 0x956f4a, 0x7c5a3b]), 0.4, 0.07, 1.5, { at: [x - 1.7 + i * 0.42, 0, y], shade: 0.4, drawn: 'grain' });
  for (const dx of [-1.6, -0.4, 0.8, 1.6]) s.tube(0x4a3a2c, 0.08, 0.1, 1.1, 7, { at: [x + dx, -0.2, y + 0.75] });
  house(s, x - 0.6, y - 0.1, random, { w: 1.6, d: 0.9, h: 0.6, top: 0.5, roof: 0x3f6f78, plaster: 0x9c5a3c });
  for (let i = 0; i < 3; i++) s.box(i === 1 ? 0x5f8f9a : 0xb98a57, 0.34, 0.18, 0.26, { at: [x + 0.75 + (i % 2) * 0.4, 0.13 + (i > 1 ? 0.18 : 0), y + 0.1 + (i % 2) * 0.12], turn: [0, i * 0.3, 0] });
  for (const dx of [0.6, 1.7]) s.tube(WOOD, 0.03, 0.04, 1.1, 6, { at: [x + dx, 0.55, y - 0.5] });
  s.box(0x6f8a86, 1.1, 0.5, 0.02, { at: [x + 1.15, 0.78, y - 0.5], turn: [0.1, 0, 0], shade: 0.5 });
};

/** What still stands of the bell tower. */
const belfry = (s: Shapes, x: number, y: number): void => {
  const stone = 0x8f94ab;
  for (const side of [-1, 1]) s.taper(stone, 0.55, 2.0, 0.6, 0.86, { at: [x + side * 0.8, 0.6, y], shade: 0.5 }).box(0xb9c0cc, 0.6, 0.09, 0.66, { at: [x + side * 0.8, 1.2, y] });
  s.box(stone, 2.2, 0.26, 0.6, { at: [x, 1.72, y], shade: 0.3, drawn: 'blocks' }).roof(0x4b5a78, 2.3, 0.6, 0.8, { at: [x, 2.14, y], shade: 0.35, drawn: 'tiles' });
  s.box(WOOD, 1.2, 0.1, 0.12, { at: [x, 1.5, y] }).tube(0xc9973f, 0.13, 0.33, 0.44, 10, { at: [x, 1.2, y], turn: [0, 0, 0.18], shade: 0.4 }).ball(SOOT, 0.07, 1, { at: [x - 0.04, 0.96, y] });
};

/** A wall of the nave. Two of its tall windows are whole, and in one the glass still has its colours. */
const nave = (s: Shapes, x: number, y: number): void => {
  const stone = 0x8f94ab;
  s.box(stone, 4.6, 0.6, 0.4, { at: [x, 0.1, y], shade: 0.4, drawn: 'blocks' });
  [1.7, 1.9, 1.9, 1.2, 0.6].forEach((high, i) => {
    const at = x - 2.1 + i * 1.05;
    s.box(stone, 0.34, high, 0.44, { at: [at, high / 2 + 0.2, y], shade: 0.45, drawn: 'blocks' }).box(0xb9c0cc, 0.4, 0.08, 0.5, { at: [at, high + 0.2, y] });
    if (i > 2) return;
    s.box(stone, 0.8, 0.22, 0.4, { at: [at + 0.52, 1.92 - (i > 1 ? 0.3 : 0), y], turn: [0, 0, i > 1 ? -0.34 : 0], drawn: 'blocks' });
    if (i > 1) return;
    for (let k = 0; k < 6; k++) s.box([0xd9705a, 0xe0b045, 0x4d8f9a][(k + i) % 3]!, 0.3, 0.38, 0.05, { at: [at + 0.36 + (k % 2) * 0.32, 0.62 + Math.floor(k / 2) * 0.41, y], shade: 0, glow: i === 0 ? 1.5 : 0.7 });
  });
};

/** Washing on a line between two houses. */
const washing = (s: Shapes, x: number, y: number, long: number): void => {
  for (const side of [-1, 1]) s.tube(WOOD, 0.04, 0.05, 1.2, 6, { at: [x + (side * long) / 2, 0.55, y] });
  s.tube(0xe3d8c0, 0.012, 0.012, long, 4, { at: [x, 1.06, y], turn: [0, 0, Math.PI / 2] });
  [0xe8e2d0, 0xc4553f, 0x5f8f9a, 0xe0b045].forEach((color, i) => s.box(color, 0.3, i % 2 ? 0.34 : 0.46, 0.025, { at: [x - long * 0.36 + (i * long) / 4.2, 1.04 - (i % 2 ? 0.17 : 0.23), y], turn: [0.12, 0, i % 2 ? 0.05 : -0.04], shade: 0.3 }));
};

/** A stall with a striped roof, and what nobody has bought. */
const stall = (s: Shapes, x: number, y: number): void => {
  for (const side of [-0.6, 0.6]) s.tube(WOOD, 0.035, 0.04, 1.1, 6, { at: [x + side, 0.5, y + 0.3] }).tube(WOOD, 0.035, 0.04, 1.3, 6, { at: [x + side, 0.6, y - 0.3] });
  for (let i = 0; i < 6; i++) s.box(i % 2 ? 0xe8dcc0 : 0xb0412f, 0.25, 0.04, 0.95, { at: [x - 0.63 + i * 0.25, 1.15, y + 0.02], turn: [0.24, 0, 0], shade: 0.1 });
  s.box(0x8a5f38, 1.3, 0.42, 0.5, { at: [x, 0.2, y], shade: 0.4, drawn: 'boards' });
  for (let i = 0; i < 4; i++) s.ball([0xd9772e, 0x6f8a4a, 0xc4402e, 0xd8c27a][i]!, 0.12, 1, { at: [x - 0.42 + i * 0.28, 0.48, y + 0.08] });
};

const pump = (s: Shapes, x: number, y: number): void => {
  s.tube(0x8b938f, 0.5, 0.56, 0.36, 10, { at: [x, 0.12, y], shade: 0.4 }).tube(0x1f4a56, 0.4, 0.4, 0.03, 10, { at: [x, 0.3, y], shade: 0 });
  s.tube(0x3f6f78, 0.09, 0.12, 0.95, 8, { at: [x, 0.7, y - 0.2] }).ball(0x3f6f78, 0.12, 1, { at: [x, 1.2, y - 0.2] }).box(SOOT, 0.42, 0.05, 0.05, { at: [x + 0.24, 1.05, y - 0.2], turn: [0, 0, 0.5] }).tube(SOOT, 0.04, 0.04, 0.26, 6, { at: [x, 0.92, y - 0.02], turn: [1.2, 0, 0] });
};

/** A belt that carries salt up into a silo. */
const conveyor = (s: Shapes, x: number, y: number): void => {
  s.tube(0x9a5a42, 0.8, 0.8, 1.9, 12, { at: [x + 2, 0.9, y], shade: 0.5, drawn: 'boards' }).cone(0x55707a, 0.92, 0.55, 12, { at: [x + 2, 2.1, y] });
  for (const high of [0.5, 1.1, 1.6]) s.tube(SOOT, 0.82, 0.82, 0.05, 12, { at: [x + 2, high, y], shade: 0 });
  s.box(0x59656b, 3.3, 0.1, 0.42, { at: [x, 1.05, y + 0.1], turn: [0, 0, 0.55], shade: 0.2 }).box(0xe4ebe6, 3.1, 0.1, 0.26, { at: [x - 0.02, 1.12, y + 0.1], turn: [0, 0, 0.55], rough: 0.02 });
  for (const [dx, high] of [[-0.8, 0.55], [0.1, 1.1], [0.9, 1.6]] as const) for (const side of [-0.16, 0.36]) s.tube(SOOT, 0.04, 0.05, high, 6, { at: [x + dx, high / 2 - 0.05, y + side] });
  heap(s, x - 1.6, y + 0.1, 0.9);
};

/** A tank for water on four legs. */
const tower = (s: Shapes, x: number, y: number): void => {
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) s.tube(SOOT, 0.05, 0.06, 1.5, 6, { at: [x + dx * 0.5, 0.65, y + dy * 0.45], turn: [-dy * 0.1, 0, dx * 0.1] });
  s.box(SOOT, 1.1, 0.05, 0.05, { at: [x, 0.7, y + 0.5], turn: [0, 0, 0.7] }).box(SOOT, 1.1, 0.05, 0.05, { at: [x, 0.7, y + 0.5], turn: [0, 0, -0.7] });
  s.tube(0x8a5f38, 0.72, 0.68, 0.95, 12, { at: [x, 1.85, y], shade: 0.4 }).cone(0x55707a, 0.82, 0.45, 12, { at: [x, 2.52, y] });
  for (const high of [1.55, 2.1]) s.tube(SOOT, 0.73, 0.73, 0.05, 12, { at: [x, high, y], shade: 0 });
};

/** The wheel that pulls the cage up the shaft. */
const winding = (s: Shapes, x: number, y: number): void => {
  for (const side of [-1, 1]) s.box(WOOD, 0.17, 2.7, 0.17, { at: [x + side * 0.72, 1.0, y - 0.1], turn: [0, 0, side * 0.24], shade: 0.4, drawn: 'grain' });
  s.box(0x8f6840, 1.5, 0.15, 0.2, { at: [x, 0.95, y - 0.1] });
  s.ring(IRON, 0.72, 0.07, { at: [x, 1.95, y + 0.08] }).ball(0xc9973f, 0.13, 1, { at: [x, 1.95, y + 0.1] });
  for (let i = 0; i < 3; i++) s.box(IRON, 1.4, 0.05, 0.05, { at: [x, 1.95, y + 0.08], turn: [0, 0, (i * Math.PI) / 3] });
  s.tube(SOOT, 0.02, 0.02, 1.9, 5, { at: [x + 0.72, 1.0, y + 0.08] }).box(0x4f5f68, 0.6, 0.65, 0.4, { at: [x + 0.72, 0.25, y + 0.08], shade: 0.4 }).ball(LAMPLIGHT, 0.09, 1, { at: [x + 0.72, 0.7, y + 0.2], shade: 0, glow: 2.4 });
};

/** Salt that had a hundred years to grow. */
const giants = (s: Shapes, x: number, y: number): void => {
  for (const [dx, dy, high, lean, wide] of [[0, 0, 2.3, 0.12, 0.42], [-0.7, 0.2, 1.6, 0.42, 0.33], [0.72, 0.1, 1.75, -0.36, 0.36], [1.25, 0.35, 0.95, -0.7, 0.26], [-1.15, 0.4, 0.85, 0.75, 0.24]] as const) {
    s.taper(0xb7d6da, wide, high, wide, 0.62, { at: [x + dx, high * 0.42, y + dy], turn: [0, 0.6, lean], shade: 0.35 }).cone(0xe6f2f0, wide * 0.47, wide * 0.8, 4, { at: [x + dx - Math.sin(lean) * (high * 0.5 + wide * 0.36), high * 0.42 + Math.cos(lean) * (high * 0.5 + wide * 0.36), y + dy], turn: [0, 0.6 + Math.PI / 4, lean] });
  }
};

/** Rooms for people who worked here, one on top of the other. */
const cabins = (s: Shapes, x: number, y: number): void => {
  [[0, 0, 0xb8622f], [0.25, 0.72, 0x3f6f78], [1.95, 0, 0xc9a25a]].forEach(([dx, high, color], i) => {
    s.box(color!, 1.8, 0.68, 0.9, { at: [x + dx!, high! + 0.28, y], shade: 0.4, drawn: 'boards' }).box(SOOT, 1.86, 0.06, 0.96, { at: [x + dx!, high! + 0.63, y] });
    for (const at of [-0.55, 0, 0.55]) s.box(0xe8dcc0, 0.32, 0.27, 0.03, { at: [x + dx! + at, high! + 0.34, y + 0.45], shade: 0 }).box((i + at * 2) % 2 > 0.5 ? LAMPLIGHT : 0x25404a, 0.24, 0.19, 0.05, { at: [x + dx! + at, high! + 0.34, y + 0.455], shade: 0, glow: (i + at * 2) % 2 > 0.5 ? 2.4 : 1 });
  });
};

/** A pipe that burns off what comes up with the brine. */
const flare = (s: Shapes, x: number, y: number): void => {
  s.tube(STEEL, 0.07, 0.11, 3, 7, { at: [x, 1.3, y], shade: 0.4 }).tube(SOOT, 0.13, 0.08, 0.2, 8, { at: [x, 2.85, y] }).ball(LAMPLIGHT, 0.2, 1, { at: [x, 3.08, y], size: [0.8, 1.4, 0.8], shade: 0, glow: 2.6 });
  for (const side of [-1, 1]) s.tube(SOOT, 0.016, 0.016, 2.4, 4, { at: [x + side * 0.45, 1, y], turn: [0, 0, side * 0.4] });
};

const pipes = (s: Shapes, x: number, y: number): void => {
  for (const [dx, high] of [[-0.3, 0], [0, 0], [0.3, 0], [-0.15, 0.25], [0.15, 0.25]] as const) s.tube(0x8d9ca3, 0.14, 0.14, 1.7, 8, { at: [x, 0.1 + high, y + dx], turn: [0, 0, Math.PI / 2], shade: 0.3 });
  for (const at of [-0.5, 0.5]) s.box(0xe0b045, 0.06, 0.46, 1.0, { at: [x + at, 0.22, y] });
};

type Point = readonly [x: number, high: number, y: number];
/** A straight piece of wood from one point to another. */
const beam = (s: Shapes, color: number, [ax, ah, ay]: Point, [bx, bh, by]: Point, wide: number, deep: number): void => {
  const long = Math.hypot(bx - ax, bh - ah, by - ay);
  const flat = Math.hypot(bx - ax, by - ay);
  s.box(color, long + wide * 0.5, wide, deep, { at: [(ax + bx) / 2, (ah + bh) / 2, (ay + by) / 2], turn: [0, Math.atan2(ay - by, bx - ax), Math.atan2(bh - ah, flat)], shade: 0.25, drawn: 'grain' });
};

/**
 * What is left of a great ship, with the board inside her: ribs along both sides, the stem in the distance, a low stern in front.
 * Everything leans outwards, so far that it covers no cell, also when the board lies on its side.
 */
const carcass = (s: Shapes, w: number, h: number, random: Random): void => {
  const WET = 0x5a4030;
  const mid = (w - 1) / 2;
  /** Half of her width: the board, and then in to the stem. */
  const half = (y: number): number => (y >= -0.6 ? w / 2 : (w / 2) * Math.sqrt(Math.max(0, 1 - ((-0.6 - y) / 2.75) ** 2)));
  const curve = [[0.14, -0.1], [0.36, 0.42], [0.66, 0.95], [0.86, 1.36]] as const;
  /** Near the stern little is left of her sides. A phone shows nothing beside the lowest rows, and high ribs would be cut in half there. */
  const low = (y: number): number => Math.min(1, Math.max(0.3, (h - y) * 0.2));
  for (let y = h - 0.5; y > -3.2; y -= y > -0.6 ? 1 : 0.62) {
    for (const side of [-1, 1]) {
      // Some of them have broken off.
      const left = random.chance(0.2) ? 2 : 3;
      const more = y < -0.6 ? 1.12 : low(y);
      const at = ([out, high]: readonly [number, number]): Point => [mid + side * (half(y) + out * (y < -0.6 ? 0.7 : low(y))), high * more, y];
      for (let i = 0; i < left; i++) beam(s, i ? WOOD : WET, at(curve[i]!), at(curve[i + 1]!), 0.17 - i * 0.025, 0.2 - i * 0.02);
    }
  }
  // Planks that still hold on to the ribs, with gaps where the sea took the others.
  for (const side of [-1, 1]) for (const [out, high, holes] of [[0.4, 0.3, 0.12], [0.62, 0.68, 0.45]] as const) {
    for (let y = h - 0.5; y > -2.6; y -= y > -0.6 ? 1 : 0.62) {
      const next = y - (y > -0.6 ? 1 : 0.62);
      if (random.chance(holes)) continue;
      const at = (one: number): Point => [mid + side * (half(one) + out * (one < -0.6 ? 0.8 : low(one))), high * (one < -0.6 ? 1 : low(one)), one];
      beam(s, random.pick([0x6e4c33, 0x7a5638, 0x64452e]), at(y), at(next), 0.27, 0.06);
    }
  }
  // Her floor goes on up to the stem.
  for (let y = -0.75; y > -3.1; y -= 0.5) s.box(0x6b5138, half(y) * 2 + 0.1, 0.1, 0.5, { at: [mid, -0.06, y], shade: 0.2, drawn: 'boards' });
  s.box(WET, 0.3, 0.1, 2.7, { at: [mid, 0.02, -1.9], drawn: 'grain' });
  beam(s, WET, [mid, -0.1, -3.25], [mid, 1.5, -3.6], 0.3, 0.3);
  beam(s, WOOD, [mid, 1.45, -3.6], [mid, 2.5, -4.1], 0.24, 0.24);
  // The mast went over the side and took a rag of the sail along.
  beam(s, WOOD, [mid - 1.7, 0.1, -1.15], [mid + 1.9, 0.75, -2.0], 0.17, 0.17);
  s.box(0xb9b094, 1.25, 0.03, 0.8, { at: [mid + 0.5, 0.42, -1.45], turn: [0.5, 0.2, 0.16], shade: 0.35 });
  // The stern: one looks over it.
  s.box(WET, w + 0.5, 0.26, 0.16, { at: [mid, 0.02, h - 0.32], drawn: 'boards' }).box(0x7a5638, w + 0.2, 0.2, 0.12, { at: [mid, 0.0, h - 0.18], drawn: 'boards' });
};

/** A can or a cone that marked the channel, on its side where the water left it, and the chain that held it. */
const dryBuoy = (s: Shapes, x: number, y: number, color: number, lean: number, k = 1): void => {
  s.tube(color, 0.24 * k, 0.35 * k, 0.5 * k, 11, { at: [x, 0.24 * k, y], turn: [0.1, 0, lean], shade: 0.35 }).tube(0xf0e6d0, 0.3 * k, 0.32 * k, 0.13 * k, 11, { at: [x, 0.25 * k, y], turn: [0.1, 0, lean], shade: 0.1 });
  s.tube(IRON, 0.05 * k, 0.09 * k, 0.26 * k, 7, { at: [x - Math.sin(lean) * 0.36 * k, (0.24 + Math.cos(lean) * 0.36) * k, y], turn: [0.1, 0, lean] });
  for (let i = 0; i < 9; i++) s.ring(IRON, 0.085 * k, 0.03, { at: [x + (0.1 + Math.sin(i * 0.9) * 0.1) * k, 0.03, y + (0.42 + i * 0.17) * k], turn: [Math.PI / 2, 0, i % 2 ? 0 : 0.8] });
};

/** Where the deep channel turns around the corner of the flat: on the right of the board and behind it. */
const BEND = { x: 2, y: -2 } as const;
/** The edge of the deep channel: a stone kerb with bollards, and poles with marks that show ships the way. */
const kerb = (s: Shapes, w: number, h: number): void => {
  const stones: [x: number, y: number, along: boolean][] = [];
  for (let y = h + 2; y >= BEND.y + 1; y--) stones.push([w - 0.3, y, false]);
  for (let x = w - 1; x >= BEND.x; x--) stones.push([x, BEND.y + 0.7, true]);
  stones.forEach(([x, y, along], i) => {
    s.box(i % 2 ? 0x9a958e : 0x8b8782, along ? 0.97 : 0.36, 0.6, along ? 0.36 : 0.97, { at: [x, -0.16, y], shade: 0.5, drawn: 'blocks' });
    if (y >= h || i % 2) return;
    // Not in the row of a lamp of the mission: one would take the pole for a part of it.
    if (i % 4 === 0) {
      s.tube(IRON, 0.09, 0.07, 0.2, 8, { at: [x, 0.22, y] }).tube(IRON, 0.12, 0.12, 0.05, 8, { at: [x, 0.33, y] });
      return;
    }
    const red = i % 8 === 2;
    for (let k = 0; k < 4; k++) s.tube(k % 2 ? 0xf0e6d0 : red ? 0xc4402e : 0x2f7a58, 0.055, 0.055, 0.26, 7, { at: [x + 0.06, 0.25 + k * 0.26, y], shade: 0 });
    if (red) s.box(0xc4402e, 0.34, 0.3, 0.1, { at: [x + 0.06, 1.3, y] });
    else s.cone(0x2f7a58, 0.24, 0.36, 4, { at: [x + 0.06, 1.32, y], turn: [0, Math.PI / 4, 0] });
  });
};

/** Water that stayed behind on the flat and has the last light in it. Long and narrow, as the ripples run. */
const pools = (s: Shapes, w: number, h: number, random: Random): void => {
  for (const [x, y, long] of [[-1.5, 2.4, 1.1], [w + 0.5, 4.7, 1.2], [-1.3, 6.2, 0.7], [w + 0.4, 1.2, 0.8], [-1.3, -1.5, 1.2], [w - 0.1, -1.9, 1.5], [1.3, h + 0.8, 1.5], [5.3, h + 1.2, 1.1]] as const) {
    // Three tongues that run into each other, first the wet sand around them all.
    const parts = [0, 1, 2].map((i) => [x + (i - 1) * long * 0.42 + random.range(-0.1, 0.1), y + (i - 1) * 0.16 + random.range(-0.07, 0.07), long * random.range(0.42, 0.62), random.range(0.13, 0.21)] as const);
    parts.forEach(([px, py, wide, deep], i) => s.tube(0x7a5748, 1, 1, 0.02, 18, { at: [px, -0.03 + i * 0.001, py], size: [wide + 0.13, 1, deep + 0.11], shade: 0, thin: true }));
    parts.forEach(([px, py, wide, deep], i) => s.ball(0x9c88ae, 1, 2, { at: [px, -0.022 + i * 0.001, py], size: [wide, 0.012, deep], shade: 0 }));
    for (const [px, py, wide, deep] of parts.slice(0, 2)) s.box(0xffd2a0, wide * 1.1, 0.012, deep * 0.24, { at: [px + 0.05, 0, py - deep * 0.2], shade: 0, glow: 1.3, thin: true });
  }
};

/** Where the Petrel is steered from: white, with a light in every window, the funnel behind it and the mast on top. */
const wheelhouse = (s: Shapes, x: number, y: number): void => {
  s.box(0x7e2a24, 7, 0.5, 3, { at: [x, -0.36, y], shade: 0.5 }).box(0xb58a58, 7, 0.09, 3, { at: [x, -0.045, y], drawn: 'boards' });
  s.box(0xece2cb, 4.4, 0.95, 1.7, { at: [x, 0.47, y - 0.1], shade: 0.3, drawn: 'boards' }).box(0xb23a2c, 4.44, 0.14, 1.74, { at: [x, 0.2, y - 0.1], shade: 0.2 }).box(0x2f6b74, 4.7, 0.1, 2, { at: [x, 0.99, y - 0.1] });
  s.box(0xece2cb, 2.6, 0.62, 1.1, { at: [x, 1.35, y - 0.25], shade: 0.3 }).box(0x2f6b74, 2.9, 0.1, 1.4, { at: [x, 1.7, y - 0.2] });
  for (const dx of [-0.9, -0.3, 0.3, 0.9]) s.box(0x3a2a22, 0.5, 0.4, 0.04, { at: [x + dx, 1.38, y + 0.31], shade: 0 }).box(LAMPLIGHT, 0.42, 0.32, 0.05, { at: [x + dx, 1.38, y + 0.315], shade: 0, glow: 2.1 });
  for (const dx of [-1.75, -1.05, 1.05, 1.75]) s.tube(0xc9973f, 0.19, 0.19, 0.05, 12, { at: [x + dx, 0.56, y + 0.76], turn: [Math.PI / 2, 0, 0] }).tube(LAMPLIGHT, 0.13, 0.13, 0.06, 12, { at: [x + dx, 0.56, y + 0.765], turn: [Math.PI / 2, 0, 0], shade: 0, glow: 2 });
  s.box(0x6d4a2c, 0.5, 0.74, 0.05, { at: [x, 0.38, y + 0.76] }).ball(0xc9973f, 0.04, 1, { at: [x + 0.16, 0.38, y + 0.8] });
  s.tube(0xd9772e, 0.36, 0.4, 1.5, 12, { at: [x + 1.55, 1.7, y - 0.55], shade: 0.4 }).tube(0xf0e6d0, 0.375, 0.375, 0.2, 12, { at: [x + 1.55, 2.0, y - 0.55] }).tube(SOOT, 0.38, 0.38, 0.22, 12, { at: [x + 1.55, 2.42, y - 0.55] });
  s.tube(0x6d4a2c, 0.05, 0.07, 1.8, 7, { at: [x - 0.7, 2.55, y - 0.4] }).box(0x6d4a2c, 1, 0.05, 0.05, { at: [x - 0.7, 3.0, y - 0.4] }).ball(LAMPLIGHT, 0.11, 1, { at: [x - 0.7, 3.42, y - 0.4], shade: 0, glow: 2.6 });
  for (const side of [-1, 1]) s.ring(0xe9ece6, 0.2, 0.06, { at: [x + side * 2.05, 0.5, y + 0.82] }).box(0xb23a2c, 0.1, 0.13, 0.13, { at: [x + side * 2.05, 0.7, y + 0.83], shade: 0 }).box(0xb23a2c, 0.1, 0.13, 0.13, { at: [x + side * 2.05, 0.3, y + 0.83], shade: 0 });
};

/** The small boat, hanging from two arms. */
const dinghy = (s: Shapes, x: number, y: number): void => {
  s.hull(0xf0ead8, 1.7, 0.4, 0.72, { at: [x, 0.42, y], turn: [0, Math.PI / 2, 0] }).box(0x2f6b74, 0.62, 0.06, 1.5, { at: [x, 0.66, y] });
  for (const dy of [-0.62, 0.62]) s.tube(0x4f5f68, 0.04, 0.05, 1.3, 6, { at: [x + 0.5, 0.65, y + dy] }).box(0x4f5f68, 0.6, 0.06, 0.06, { at: [x + 0.22, 1.28, y + dy] });
};

const gulls = (s: Shapes, x: number, y: number): void => {
  for (const [dx, high, dy] of [[0, 1.2, 0], [0.9, 1.7, -1.4], [0.4, 0.8, 1.5]] as const) for (const side of [-1, 1]) s.box(0xf4f1e6, 0.34, 0.03, 0.12, { at: [x + dx + side * 0.15, high, y + dy], turn: [0, side * 0.3, side * 0.45], shade: 0 });
};

/** The mast of a lightship, taller than anything else at sea, with the lantern on top. */
const lightMast = (s: Shapes, x: number, y: number, lit: boolean): void => {
  s.box(0xa3321f, 7, 0.5, 3, { at: [x, -0.45, y], shade: 0.5 }).box(0x7f8f8a, 7, 0.12, 3, { at: [x, -0.06, y] });
  s.box(0xc8402f, 4.8, 0.9, 1.6, { at: [x, 0.45, y - 0.1], shade: 0.3 }).box(0xf0ead8, 4.84, 0.24, 1.64, { at: [x, 0.5, y - 0.1], shade: 0.2 }).box(0xf0ead8, 5, 0.1, 1.8, { at: [x, 0.95, y - 0.1] });
  for (const dx of [-1.9, -1.2, 1.2, 1.9]) s.tube(0xc9973f, 0.17, 0.17, 0.05, 12, { at: [x + dx, 0.5, y + 0.74], turn: [Math.PI / 2, 0, 0] }).tube(lit ? LAMPLIGHT : 0x24333a, 0.12, 0.12, 0.06, 12, { at: [x + dx, 0.5, y + 0.745], turn: [Math.PI / 2, 0, 0], shade: 0, glow: lit ? 2 : 1 });
  s.box(0x5c3a26, 0.5, 0.72, 0.05, { at: [x, 0.37, y + 0.74] });
  for (const [dx, dy] of [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.3], [0.5, 0.3]] as const) s.tube(0xf0ead8, 0.05, 0.06, 2.4, 6, { at: [x + dx * 0.72, 2.1, y + dy * 0.72], turn: [dy * 0.2, 0, dx * -0.24] });
  for (const high of [1.5, 2.1, 2.7]) s.box(0xc8402f, 0.95 - high * 0.13, 0.06, 0.06, { at: [x, high, y + 0.24 - high * 0.03] });
  s.tube(0xc8402f, 0.62, 0.55, 0.12, 12, { at: [x, 3.32, y] }).tube(lit ? LAMPLIGHT : 0x35505a, 0.36, 0.36, 0.62, 12, { at: [x, 3.7, y], shade: 0, glow: lit ? 3 : 1 });
  for (let i = 0; i < 6; i++) s.box(0x3d484e, 0.04, 0.64, 0.04, { at: [x + Math.cos(i * 1.047) * 0.38, 3.7, y + Math.sin(i * 1.047) * 0.38] });
  s.cone(0xc8402f, 0.55, 0.42, 12, { at: [x, 4.22, y] }).ball(0xc9973f, 0.08, 1, { at: [x, 4.46, y] });
};
/** The round end of her, with a winch. */
const stern = (s: Shapes, x: number, h: number): void => {
  [6.6, 5.4].forEach((wide, i) => s.box(0xa3321f, wide, 0.5, 0.5, { at: [x, -0.45, h - 0.27 + i * 0.5], shade: 0.5 }).box(0x7f8f8a, wide - 0.1, 0.1, 0.49, { at: [x, -0.07, h - 0.27 + i * 0.5] }).box(0xf0ead8, 0.1, 0.18, 0.5, { at: [x - wide / 2 + 0.05, 0.08, h - 0.27 + i * 0.5] }).box(0xf0ead8, 0.1, 0.18, 0.5, { at: [x + wide / 2 - 0.05, 0.08, h - 0.27 + i * 0.5] }));
};

/** Her bow, and what they took from Number Nine lashed to it. */
const bow = (s: Shapes, x: number, h: number, bare = false): void => {
  const rows = [6.7, 6, 4.9, 3.3, 1.3];
  rows.forEach((wide, i) => {
    const y = h - 0.27 + i * 0.5;
    s.box(0x7e2a24, wide, 0.5, 0.5, { at: [x, -0.38 + i * 0.015, y], shade: 0.5 }).box(0xb58a58, wide - 0.1, 0.08, 0.49, { at: [x, -0.06 + i * 0.015, y], drawn: 'boards' });
    for (const side of [-1, 1]) s.box(0xb23a2c, 0.12, 0.2, 0.62, { at: [x + side * (wide / 2 - 0.06), 0.06 + i * 0.015, y + 0.06], turn: [0, side * -0.16 * i, 0] });
  });
  if (bare) return;
  // The drill: they never could leave anything behind that was worth money.
  s.cone(0xaab6bb, 0.46, 1.3, 12, { at: [x + 0.1, 0.36, h + 0.75], turn: [Math.PI / 2, 0, -1.2], shade: 0.4 }).tube(0x4f5f68, 0.5, 0.5, 0.26, 12, { at: [x - 0.6, 0.38, h + 0.5], turn: [Math.PI / 2, 0, -1.2], shade: 0.3 });
  for (const [dx, r] of [[-0.3, 0.42], [0.02, 0.31], [0.34, 0.2]] as const) s.ring(0x6b7a83, r, 0.035, { at: [x + dx, 0.37, h + 0.61 + dx * 0.36], turn: [0, 1.2, 0] });
  for (const dx of [-0.45, 0.12]) s.box(0xe3d6b4, 0.06, 0.05, 1.3, { at: [x + dx, 0.8 - (dx + 0.45) * 0.35, h + 0.65], turn: [0, 0.35, 0], shade: 0 });
};

type Sight = (s: Shapes, place: { w: number; h: number; mid: number }, random: Random) => { x: number; y: number }[];

const cells = (xs: readonly number[], ys: readonly number[]): { x: number; y: number }[] => xs.flatMap((x) => ys.map((y) => ({ x, y })));
const ALONG = [-1, 0, 1, 2, 3, 4, 5, 6, 7];
const BACK = cells(ALONG, [-2, -3]);

const look = (random: Random): Pick<House, 'roof' | 'plaster'> => ({ roof: random.pick(ROOFS), plaster: random.pick(PLASTER) });

const seabed = (s: Shapes, { w, h }: { w: number; h: number }, random: Random): { x: number; y: number }[] => {
  for (const [x, y] of [[-1.5, 1.4], [w + 0.6, 3.2], [-1.4, h - 2.4], [w + 0.4, h - 1.2], [0.4, h + 1.2]] as const) kelp(s, x, y, random, 0.75);
  for (let i = 0; i < 6; i++) shell(s, random.range(0, w), h + random.range(0.6, 2), random);
  return [...BACK, ...cells([-2, w + 1], [1, 3, h - 2, h - 1]), ...cells([0, 2, 3, 4, 5], [h + 1])];
};

/** The same kind of place does not look the same twice: every kind has a few views. */
const SIGHTS: Record<Theme, readonly Sight[]> = {
  pier: [
    (s, { w, h, mid }) => {
      tug(s, mid + 0.1, h + 0.9);
      boat(s, -1.6, 1.6, 1.2, 0x3f7a80);
      boat(s, w + 0.8, h * 0.55, 1.75, 0xb7663a);
      buoy(s, 1, -2.2);
      return [...cells([mid - 1, mid, mid + 1, mid + 2], [h + 1]), { x: -2, y: 2 }, { x: w + 1, y: Math.round(h * 0.55) }, { x: 1, y: -2 }];
    },
    (s, { w, h, mid }, random) => {
      jetty(s, mid - 0.5, -2.4, random);
      boat(s, w - 0.4, -1.9, 0.5, 0xb7663a);
      boat(s, mid - 1.2, h + 1, 0.15, 0x3f7a80);
      buoy(s, mid + 1.8, h + 1.2);
      return [...BACK, ...cells([0, 1, 2, 3, 4, 5], [h + 1])];
    },
    (s, { w, h, mid }) => {
      crane(s, 0.6, -2.2, 1);
      tug(s, mid + 1.1, -3);
      boat(s, -1.6, h * 0.6, 1.5, 0x5c6f8f);
      boat(s, w + 0.8, 1.8, 1.7, 0x3f7a80);
      boat(s, mid + 0.8, h + 1, -0.2, 0xb7663a);
      return [...BACK, { x: -2, y: Math.round(h * 0.6) }, { x: w + 1, y: 2 }, ...cells([2, 3, 4, 5], [h + 1])];
    },
  ],
  chapel: [
    (s, { w, h, mid }, random) => {
      graves(s, 0.6, -2.4, random);
      graves(s, w - 0.4, -1.9, random);
      boat(s, mid + 0.6, h + 0.9, 0.2, 0x5c6f8f);
      return [...cells([0, 1, w - 1], [-2]), ...cells([mid, mid + 1], [h + 1])];
    },
    (s, { h, mid }, random) => {
      belfry(s, mid - 0.6, -2.5);
      graves(s, mid + 2.2, -2.2, random);
      graves(s, mid - 1.4, h + 1.2, random);
      return [...BACK, ...cells([0, 1, 2], [h + 1])];
    },
    (s, { h, mid }, random) => {
      nave(s, mid, -2.3);
      boat(s, mid - 1, h + 1, -0.3, 0x8a5f38);
      graves(s, mid + 2, h + 1.3, random);
      return [...BACK, ...cells([1, 2, 3, 4, 5], [h + 1])];
    },
  ],
  tower: [
    (s, { w, h, mid }) => {
      boat(s, w + 0.6, h * 0.7, 1.4, 0xb7663a);
      buoy(s, mid - 1.4, h + 1.1);
      return [{ x: w + 1, y: Math.round(h * 0.7) }, { x: Math.round(mid - 1.4), y: h + 1 }];
    },
  ],
  town: [
    (s, { h, mid }, random) => {
      house(s, 0.2, -2.6, random, { w: 2.3, d: 1.5, h: 0.7, top: 0.7, chimney: true, ...look(random) });
      house(s, 2.9, -3.0, random, { w: 1.5, d: 1.9, h: 0.9, top: 0.6, along: true, ...look(random) });
      house(s, 5.7, -2.5, random, { w: 2.5, d: 1.4, h: 0.6, top: 0.65, chimney: true, ...look(random) });
      boat(s, mid + 1.6, h + 1.35, 0.35, 0x3f7a80);
      return [...BACK, ...cells([mid + 1, mid + 2], [h + 1])];
    },
    (s, { h, mid }, random) => {
      house(s, 0.4, -3, random, { w: 1.6, d: 1.6, h: 1.2, top: 0.6, along: true, ...look(random) });
      washing(s, 2.5, -2.4, 2.1);
      house(s, 5, -2.8, random, { w: 2.7, d: 1.5, h: 1.0, top: 0.6, chimney: true, ...look(random) });
      pump(s, mid - 1.6, h + 1.1);
      return [...BACK, ...cells([0, 1, 2], [h + 1])];
    },
    (s, { h, mid }, random) => {
      stall(s, 0.7, -2.1);
      house(s, 3.3, -2.8, random, { w: 2.2, d: 1.5, h: 0.8, top: 0.9, along: true, chimney: true, ...look(random) });
      stall(s, 5.8, -2.2);
      boat(s, mid - 1, h + 1.2, -0.25, 0xb7663a);
      return [...BACK, ...cells([1, 2, 3], [h + 1])];
    },
  ],
  garden: [
    // Upright one sees the cottage behind the board. Where the board lies on its side its right is far away, and there stands the other end of the house.
    (s, { w, h, mid }, random) => {
      cottage(s, mid - 0.2, -1.4, 5, 0);
      cottage(s, w + 0.75, 1.1, 3.2, -Math.PI / 2);
      beanRow(s, w + 0.95, 3.9, h - 1, random);
      fence(s, [-0.82, -0.5], [-0.82, h - 0.3]);
      fence(s, [w - 0.18, -0.5], [w - 0.18, h - 0.3]);
      // The gate stands open.
      fence(s, [-0.82, h - 0.3], [mid - 0.75, h - 0.3]);
      fence(s, [mid + 0.75, h - 0.3], [w - 0.18, h - 0.3]);
      for (const y of [-1, h, h + 1]) steps(s, mid, y, random);
      return [...BACK, ...cells([w, w + 1, w + 2], Array.from({ length: h + 3 }, (_, i) => i - 2)), ...cells([mid - 1, mid, mid + 1], [h, h + 1]), ...cells(ALONG, [-1])];
    },
  ],
  works: [
    (s, { h }, random) => {
      stack(s, 0.4, -2.6, 2.1);
      stack(s, 1.5, -3.0, 1.7);
      house(s, 4.4, -2.8, random, { w: 3.2, d: 1.5, h: 0.7, top: 0.45, roof: 0x55707a, plaster: 0x9a5a42 });
      heap(s, 6.8, -1.9, 1.1);
      heap(s, 0.8, h + 1.1, 0.9);
      heap(s, 1.7, h + 1.5, 0.7);
      return [...BACK, ...cells([1, 2], [h + 1])];
    },
    (s, { h, mid }, random) => {
      for (const x of [0.4, 3.2, 6]) racks(s, x, -2.1, random);
      wagon(s, mid + 0.6, h + 1.1);
      return [...BACK, ...cells([2, 3, 4, 5], [h + 1])];
    },
  ],
  pans: [
    (s, { h, mid }) => {
      tower(s, 0.9, -2.7);
      conveyor(s, 3.4, -2.8);
      tower(s, 6, -2.5);
      heap(s, mid + 1.4, h + 1.2, 1);
      return [...BACK, ...cells([4, 5], [h + 1])];
    },
    (s, { h, mid }, random) => {
      tower(s, 0.5, -2.7);
      heap(s, 2.2, -2.1, 1.2);
      heap(s, 3.3, -2.6, 0.9);
      stack(s, 6.6, -3.0, 1.6);
      house(s, 5.2, -2.7, random, { w: 2, d: 1.4, h: 0.6, top: 0.5, roof: 0x55707a, plaster: 0xb08a62 });
      wagon(s, mid - 0.8, h + 1.1);
      return [...BACK, ...cells([1, 2, 3], [h + 1])];
    },
  ],
  mine: [
    (s, { h, mid }) => {
      prop(s, mid, -1.8);
      prop(s, mid, -3.2);
      wagon(s, mid - 0.4, h + 1.0);
      return [...cells([2, 3, 4], [-2, -3, -4]), ...cells([0, 1, 2, 3, 4, 5], [h + 1])];
    },
    (s, { h, mid }) => {
      winding(s, mid - 1, -2.3);
      wagon(s, mid + 2, -2.2);
      heap(s, mid + 1.4, h + 1.2, 0.8);
      return [...BACK, ...cells([4, 5], [h + 1])];
    },
    (s, { h, mid }) => {
      giants(s, mid - 1.2, -2.3);
      prop(s, mid + 2, -2.1);
      heap(s, mid - 1.6, h + 1.2, 0.8);
      return [...BACK, ...cells([1, 2], [h + 1])];
    },
  ],
  ebb: [
    // The open flat: the wreck, and pools with the last of the sun in them.
    (s, place, random) => {
      wreck(s, 2.6, -2.7);
      pools(s, place.w, place.h, random);
      gulls(s, place.w - 0.2, -2.4);
      anchor(s, place.mid + 1.4, place.h + 1.1);
      for (let i = 0; i < 6; i++) shell(s, random.range(0, place.w), place.h + random.range(0.6, 2), random);
      return [...BACK, ...cells([-3, -2, -1, place.w, place.w + 1], Array.from({ length: place.h + 6 }, (_, i) => i - 3)), ...cells([1, 2, 4, 5], [place.h, place.h + 1])];
    },
    (s, place, random) => {
      ribs(s, place.mid + 0.1, -2.6);
      stranded(s, place.mid - 0.6, place.h + 1.1);
      return seabed(s, place, random);
    },
    // Inside a ship that nobody has counted.
    (s, { w, h, mid }, random) => {
      carcass(s, w, h, random);
      anchor(s, mid - 0.8, h + 1.1);
      return [...cells(ALONG, [-1, -2, -3, -4]), ...cells([-2, -1, w, w + 1], Array.from({ length: h + 2 }, (_, i) => i)), ...cells([1, 2, 3], [h, h + 1])];
    },
    // Beside the deep channel, with everything that used to mark it.
    (s, { w, h }, random) => {
      kerb(s, w, h);
      beacon(s, 0.3, -2.2);
      buoy(s, w + 0.75, 1.2);
      buoy(s, 2.7, -2.5);
      boat(s, 5, -2.5, 0.2, 0xb7663a);
      // Smaller and closer to the board the nearer they lie, and none beside the lowest rows: there a phone would cut them in half.
      for (const [i, [x, y, k]] of ([[-0.92, 0.3, 0.86], [-0.8, 2.9, 0.7], [-0.72, 5.1, 0.56]] as const).entries()) dryBuoy(s, x, y, i % 2 ? 0x2f7a58 : 0xc4402e, i % 2 ? 0.7 : -0.6, k);
      dryBuoy(s, 1.6, h + 0.95, 0xc4402e, 1.2);
      kelp(s, 1.4, -1.5, random, 0.6);
      return [...BACK, ...cells(ALONG, [-1]), ...cells([-2, -1, w, w + 1], Array.from({ length: h + 2 }, (_, i) => i)), ...cells([0, 1, 2, 3], [h, h + 1])];
    },
    (s, place, random) => {
      hull(s, place.mid, -2.2);
      stranded(s, place.mid + 1.2, place.h + 1.1);
      return seabed(s, place, random);
    },
  ],
  deck: [
    (s, { h, mid }) => {
      wheelhouse(s, mid, -2.1);
      bow(s, mid, h);
      return [...BACK, ...cells(ALONG, [-1, h, h + 1, h + 2])];
    },
    (s, { w, h, mid }) => {
      wheelhouse(s, mid + 0.6, -2.1);
      dinghy(s, mid - 2.9, -1.7);
      bow(s, mid, h);
      gulls(s, w + 1.6, 2.5);
      return [...BACK, ...cells(ALONG, [-1, h, h + 1, h + 2])];
    },
    (s, { h, mid }) => {
      wheelhouse(s, mid - 0.7, -2.1);
      dinghy(s, mid + 2.8, -1.7);
      bow(s, mid, h);
      return [...BACK, ...cells(ALONG, [-1, h, h + 1, h + 2])];
    },
    // Afterwards: the drill has gone over the side.
    (s, { w, h, mid }) => {
      wheelhouse(s, mid, -2.1);
      dinghy(s, mid - 3.4, -1.7);
      bow(s, mid, h, true);
      gulls(s, w + 1.6, 3.5);
      return [...BACK, ...cells(ALONG, [-1, h, h + 1, h + 2])];
    },
  ],
  lightship: [
    (s, { h, mid }) => {
      lightMast(s, mid, -2, false);
      stern(s, mid, h);
      return [...BACK, ...cells(ALONG, [-1, h, h + 1])];
    },
    (s, { h, mid }) => {
      lightMast(s, mid, -2, true);
      stern(s, mid, h);
      return [...BACK, ...cells(ALONG, [-1, h, h + 1])];
    },
  ],
  stage: [
    (s, place, random) => {
      derrick(s, 1.1, -2.4);
      tank(s, 4.1, -2.3);
      tank(s, 5.8, -2.8);
      for (const x of [2.6, 5]) s.tube(0x8d9ca3, 0.09, 0.09, 1.5, 7, { at: [x, 0.05, -1.9], turn: [0, 0, Math.PI / 2] });
      anchor(s, place.mid - 1.4, place.h + 1.1);
      return [...seabed(s, place, random), ...cells(ALONG, [-1])];
    },
  ],
  rig: [
    (s, { h, mid }) => {
      derrick(s, 1.1, -2.2);
      tank(s, 4.1, -2.1);
      tank(s, 5.8, -2.6);
      for (const x of [2.6, 5]) s.tube(0x8d9ca3, 0.09, 0.09, 1.5, 7, { at: [x, 0.05, -1.7], turn: [0, 0, Math.PI / 2] });
      buoy(s, mid + 1.6, h + 1.0);
      return [...BACK, ...cells(ALONG, [-1]), { x: Math.round(mid + 1.6), y: h + 1 }];
    },
    (s, { h, mid }) => {
      cabins(s, 1.1, -2.4);
      crane(s, 6.3, -2.5, -1, 0xe0b045);
      boat(s, mid - 1, h + 1, 0.2, 0xd9772e);
      return [...BACK, ...cells(ALONG, [-1]), ...cells([1, 2, 3], [h + 1])];
    },
    (s, { h, mid }) => {
      flare(s, 0.6, -2.6);
      tank(s, 2.5, -2.4);
      pipes(s, 4.9, -2.1);
      derrick(s, 6.4, -3.1);
      buoy(s, mid - 1.8, h + 1.0);
      return [...BACK, ...cells(ALONG, [-1]), { x: Math.round(mid - 1.8), y: h + 1 }];
    },
    (s, { h, mid }) => {
      cabins(s, 3.6, -2.3);
      flare(s, 0.6, -2.5);
      pipes(s, 1.7, -1.9);
      boat(s, mid + 1.4, h + 1, -0.25, 0x3f7a80);
      return [...BACK, ...cells(ALONG, [-1]), ...cells([3, 4, 5, 6], [h + 1])];
    },
  ],
};

/** Which view a place has. Walls and the gates of the creatures are what no battle changes, so one that goes on later looks the same. */
export const viewFor = (theme: Theme, { w, terrain, gates, goal }: Pick<Battle, 'w' | 'terrain' | 'gates' | 'goal'>): number => {
  // The green ship lies where her chests are looked for, and nowhere else in the story.
  if (theme === 'ebb' && goal.kind === 'gather') return HULL;
  if (theme === 'deck' && goal.kind === 'watch') return BARE;
  const walls = terrain.flatMap((kind, i) => (kind === 'wall' ? [i] : []));
  const view = Random.for(SALT[theme], w, terrain.length, ...walls, ...gates.map(({ x, y }) => -1 - x - y * w)).int(0, theme === 'deck' ? BARE - 1 : SIGHTS[theme].length - 1);
  return theme === 'ebb' && view === HULL && goal.kind !== 'watch' ? GRAVES : view;
};
/** The sights of the sea bed that others ask for. */
const [FLAT, GRAVES, CHANNEL, HULL] = [0, 2, 3, 4];

/** What a view changes about its place: the hour, the ground, and what stands on it. The rules know nothing of it. */
export interface Look extends Palette {
  hour?: Hour;
  drawn?: Drawn;
  stands?: 'timbers' | 'pillars';
  /** So dark that dark creatures need a pale line around them, as long as no light falls on them. */
  gloomy?: true;
  /** Cells around the board that lie under water. */
  under?: (x: number, y: number, board: { w: number; h: number }) => boolean;
}
const SHORES: Record<number, Partial<Look>> = {
  [FLAT]: { floor: [0xc99a6e, 0xd3a578, 0xbd8f64], ground: 0x946b50, hour: { far: 0x2a1620, sky: 0xb58496, earth: 0x2a1a26, moon: 0xffa56e, mist: 0x7c5058, thick: 0.4 } },
  [GRAVES]: { floor: [0x99947a, 0xa39d82, 0x8f8a70], ground: 0x59645a, drawn: 'sunken', stands: 'timbers', hour: { far: 0x061512, sky: 0x5f9c92, earth: 0x14221f, moon: 0xa6e2d2, mist: 0x4a7a70, thick: 0.8 } },
  [CHANNEL]: { floor: [0xa19391, 0xab9d9a, 0x968986], ground: 0x5c5662, water: 0x14527e, stands: 'pillars', under: (x, y, { w }) => x >= w || (y <= BEND.y && x >= BEND.x), hour: { far: 0x090a1e, sky: 0x7079ae, earth: 0x171a2e, moon: 0xa3abe0, mist: 0x363f66, thick: 0.45 }, gloomy: true },
};
export const lookOf = (theme: Theme, battle: Battle): Look => ({ ...PALETTES[theme], ...(theme === 'ebb' ? SHORES[viewFor(theme, battle)] : {}) });
/** The deck of the Petrel without the drill. */
const BARE = 3;

/** Chosen so that missions in the same kind of place all look different. */
const SALT: Record<Theme, number> = { pier: 31, town: 42, garden: 0, works: 1, pans: 0, chapel: 6, mine: 158, tower: 0, ebb: 209, rig: 4, stage: 0, deck: 2, lightship: 4 };

/** The long table of the night shift. The men are drawn, see NightShift. */
const mess: Sight = (s, { h, mid }) => {
  const y = -TABLE.away;
  s.box(0x66777f, TABLE.long + 1.3, 0.14, 2.5, { at: [mid, -0.12, y], shade: 0.4 });
  s.box(0x9b6d3f, TABLE.long, 0.1, 0.62, { at: [mid, TABLE.high, y], shade: 0.35, drawn: 'grain' });
  for (const side of [-1, 1]) {
    s.box(0x6d4a2c, 0.12, TABLE.high, 0.5, { at: [mid + side * (TABLE.long / 2 - 0.35), TABLE.high / 2, y] });
    s.box(0x7a5634, TABLE.long, 0.07, 0.2, { at: [mid, 0.1, y + side * 0.55], drawn: 'grain' });
  }
  // What they had for supper.
  for (const x of [-1.7, 0.2, 1.9]) s.tube(0xe9ece6, 0.13, 0.1, 0.05, 10, { at: [mid + x, TABLE.high + 0.08, y + 0.05] }).ball(0xb8763a, 0.08, 1, { at: [mid + x, TABLE.high + 0.11, y + 0.05] });
  buoy(s, mid + 1.6, h + 1.0);
  return [...BACK, ...cells(ALONG, [-1, -2, -3, -4]), { x: Math.round(mid + 1.6), y: h + 1 }];
};

export const landmarks = (s: Shapes, theme: Theme, battle: Battle): { x: number; y: number }[] =>
  (wardOf(battle)?.kind === 'stove' ? mess : SIGHTS[theme][viewFor(theme, battle)]!)(s, { w: battle.w, h: battle.h, mid: (battle.w - 1) / 2 }, Random.for(battle.w, battle.h, 6));
