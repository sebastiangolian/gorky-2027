import type { Random } from '../core/random';
import { terrain } from '../game/board';
import type { Battle } from '../game/state';
import { LAMPLIGHT, SOOT } from './pieces';
import type { Shapes } from './shapes';

/** The keeper's garden, and his cottage behind it: the same place as `garden` in ui/places.ts, seen from above. */

const EARTH = 0x4d3828;
const PLANK = 0xa07548;
const POLE = 0x9a7046;
const LEAVES = [0x5f8f4a, 0x4a7d48, 0x74a052] as const;
const BLOOM = 0xe0604a;
const ROSE = 0xf08c98;
const PLASTER = 0xe2d7bd;
const ROOF = 0xa5483a;
const DOOR = 0x35697c;
const FENCE = 0xd8d2c2;

/** With few corners: there are many of them, and small as they are they look like leaves. */
const leaf = (s: Shapes, color: number, x: number, high: number, y: number, size: number, flat = 0.5): void => {
  s.ball(color, 0.07, 0, { at: [x, high, y], size: [size * 1.1, size * flat * 1.1, size * 1.1], shade: 0.4 });
};

/** Planks around dark earth. Whatever grows in it stands on `top`. */
const frame = (s: Shapes, x: number, y: number, top: number): void => {
  s.box(EARTH, 0.84, top - 0.02, 0.84, { at: [x, top / 2 - 0.01, y], shade: 0 });
  for (const side of [-0.44, 0.44]) s.box(PLANK, 0.96, top + 0.04, 0.08, { at: [x, top / 2 + 0.02, y + side], shade: 0.4, drawn: 'boards' }).box(PLANK, 0.08, top + 0.04, 0.8, { at: [x + side, top / 2 + 0.02, y], shade: 0.4, drawn: 'boards' });
};

/** What stands in the way in the garden. `high` is how tall it may be. */
type Plant = (s: Shapes, x: number, y: number, high: number, random: Random) => void;

/** Beans on poles that lean on each other in pairs, with a pole across the top and red flowers. */
const beans: Plant = (s, x, y, high, random) => {
  frame(s, x, y, 0.16);
  const tall = high + 0.3;
  for (const dx of [-0.29, 0, 0.29]) for (const side of [-1, 1]) {
    s.tube(POLE, 0.028, 0.034, tall, 5, { at: [x + dx, 0.12 + tall / 2, y + side * 0.13], turn: [-side * 0.34, 0, 0], shade: 0.15, thin: true });
    for (let i = 0; i < 4; i++) leaf(s, random.pick(LEAVES), x + dx + (i % 2 ? 0.08 : -0.08), 0.24 + i * tall * 0.2, y + side * (0.32 - i * 0.075) + 0.02, 2.1 - i * 0.2, 0.7);
  }
  s.tube(POLE, 0.03, 0.03, 0.86, 5, { at: [x, tall * 0.88 + 0.1, y], turn: [0, 0, Math.PI / 2], shade: 0, thin: true });
  for (const [dx, up, dy] of [[-0.3, 0.22, 0.42], [0.12, 0.4, 0.33], [-0.14, 0.62, 0.25], [0.36, 0.55, 0.26], [0.27, 0.16, 0.44]] as const) s.ball(BLOOM, 0.05, 0, { at: [x + dx, 0.16 + up * tall, y + dy], shade: 0 });
};

/** Two rows of cabbages: a pale heart in a ring of open leaves. */
const cabbages: Plant = (s, x, y, high, random) => {
  const top = high * 0.5;
  frame(s, x, y, top);
  for (const [dx, dy] of [[-0.2, -0.19], [0.2, -0.2], [-0.2, 0.19], [0.2, 0.18]] as const) {
    const turn = random.range(0, 1);
    for (let i = 0; i < 5; i++) leaf(s, i % 2 ? 0x4f8550 : 0x67995a, x + dx + Math.cos(turn + i * 1.257) * 0.11, top + 0.05, y + dy + Math.sin(turn + i * 1.257) * 0.11, 1.35, 0.6);
    s.ball(0xa9c777, 0.07, 1, { at: [x + dx, top + 0.11, y + dy], size: [1.5, 1.4, 1.5], shade: 0.3 });
  }
};

/** A box under glass. One of its two windows stands open, and there is lettuce in it. */
const coldFrame: Plant = (s, x, y, high) => {
  const [back, front] = [high * 0.86, high * 0.52];
  const lean = Math.atan2(back - front, 0.86);
  s.box(PLANK, 0.96, front, 0.92, { at: [x, front / 2, y], shade: 0.4, drawn: 'boards' }).box(PLANK, 0.96, back - front, 0.1, { at: [x, (back + front) / 2, y - 0.41], shade: 0, drawn: 'boards' });
  for (const side of [-0.45, 0.45]) s.box(PLANK, 0.06, (back - front) * 0.6, 0.84, { at: [x + side, front + (back - front) * 0.3, y - 0.02], turn: [lean * 0.7, 0, 0], shade: 0 });
  s.box(EARTH, 0.42, 0.04, 0.78, { at: [x - 0.22, front + 0.01, y], shade: 0 });
  for (const [dx, dy] of [[-0.32, -0.2], [-0.13, -0.05], [-0.32, 0.12], [-0.13, 0.26]] as const) {
    for (const turn of [0, 1.05, 2.1]) s.ball(0x8fbf5a, 0.07, 0, { at: [x + dx, front + 0.05, y + dy], turn: [0, turn, 0], size: [1.9, 0.8, 1], shade: 0.4 });
    s.ball(0xc0dd80, 0.06, 0, { at: [x + dx, front + 0.1, y + dy], shade: 0 });
  }
  const mid = (back + front) / 2 + 0.05;
  s.box(0xf0ead8, 0.46, 0.05, 0.96, { at: [x + 0.23, mid, y], turn: [lean, 0, 0], shade: 0 });
  // Glass with the sky in it.
  for (const dy of [-0.22, 0.22]) {
    s.box(0x7fb0b4, 0.36, 0.05, 0.37, { at: [x + 0.23, mid + 0.012 - dy * Math.sin(lean), y + dy], turn: [lean, 0, 0], shade: 0, thin: true });
    s.box(0xd4ecea, 0.05, 0.05, 0.26, { at: [x + 0.2, mid + 0.018 - dy * Math.sin(lean), y + dy], turn: [lean, 0.7, 0], shade: 0, thin: true });
  }
};

/** A wheelbarrow with what has been dug up today: pumpkins, and a spade beside them. */
const barrow: Plant = (s, x, y, high) => {
  const bed = high * 0.42;
  // Upside down, so that it is wider above.
  s.taper(0x5f9aa0, 0.8, high * 0.4, 0.74, 0.66, { at: [x + 0.04, bed + high * 0.12, y], turn: [Math.PI, 0, 0], shade: -0.4 });
  s.box(EARTH, 0.7, 0.03, 0.64, { at: [x + 0.04, bed + high * 0.32, y], shade: 0 });
  s.tube(SOOT, 0.17, 0.17, 0.1, 12, { at: [x - 0.36, 0.17, y], turn: [Math.PI / 2, 0, 0], shade: 0 }).tube(0xd9b04a, 0.07, 0.07, 0.12, 8, { at: [x - 0.36, 0.17, y], turn: [Math.PI / 2, 0, 0], shade: 0 });
  for (const side of [-0.27, 0.27]) s.box(PLANK, 1, 0.07, 0.07, { at: [x + 0.04, bed * 0.95, y + side * 1.45], turn: [0, 0, 0.1], shade: 0, thin: true }).box(PLANK, 0.06, bed, 0.06, { at: [x + 0.32, bed / 2, y + side] });
  const top = bed + high * 0.32;
  for (const [dx, dy, size] of [[-0.13, 0.08, 1], [0.21, -0.1, 0.86], [0.2, 0.2, 0.62]] as const) {
    for (const turn of [0, 1.05, 2.1]) s.ball(0xe08a35, 0.07, 1, { at: [x + dx, top + 0.09 * size, y + dy], turn: [0, turn, 0], size: [2.7 * size, 1.7 * size, 1.5 * size], shade: 0.35 });
    s.tube(0x5d7a3e, 0.018, 0.03, 0.1, 5, { at: [x + dx, top + 0.23 * size, y + dy], turn: [0, 0, 0.3], shade: 0, thin: true });
  }
  leaf(s, LEAVES[0], x - 0.2, top + 0.05, y - 0.2, 2, 0.6);
};

/** A round bush of roses in a ring of stones. */
const roses: Plant = (s, x, y, high, random) => {
  for (let i = 0; i < 10; i++) s.box(i % 2 ? 0xb3b1a3 : 0x9b9a8e, 0.27, 0.15, 0.17, { at: [x + Math.sin(i * 0.628) * 0.41, 0.07, y + Math.cos(i * 0.628) * 0.41], turn: [0, i * 0.628, 0], shade: 0.3 });
  s.tube(EARTH, 0.38, 0.38, 0.1, 10, { at: [x, 0.05, y], shade: 0 });
  for (const [dx, dy, up, size] of [[-0.2, -0.14, 0.62, 3.2], [0.2, -0.16, 0.6, 3.2], [0, 0.18, 0.46, 3.6], [0.02, -0.06, 0.8, 3]] as const) s.ball(random.pick(LEAVES), 0.07, 1, { at: [x + dx, high * up, y + dy], size: [size, size * high * 1.3, size], rough: 0.008, shade: 0.45 });
  for (const [dx, dy, up] of [[-0.24, 0.08, 0.72], [0.02, 0.36, 0.7], [0.27, 0.06, 0.74], [-0.09, 0.09, 1.02], [0.14, -0.04, 1.08], [-0.17, 0.32, 0.4], [0.2, 0.33, 0.46]] as const) s.ball(ROSE, 0.07, 0, { at: [x + dx, high * up, y + dy], size: [1.1, 1, 1.1], shade: 0.15 }).ball(0xfbd0c8, 0.034, 0, { at: [x + dx - 0.01, high * up + 0.045, y + dy + 0.03], shade: 0 });
};

/** What fills a cell. The tall beans stand only where nobody can stand behind them, and no two neighbours are the same. */
export const plant = (s: Shapes, x: number, y: number, high: number, tall: boolean, random: Random): void => {
  (tall ? beans : [cabbages, coldFrame, barrow, roses][((x >> 1) + (y >> 1) * 2) % 4]!)(s, x, y, high, random);
};

/** An old apple tree, or a bush. */
export const tree = (s: Shapes, x: number, y: number, random: Random): void => {
  const small = random.chance(0.45);
  const [trunk, k] = small ? [0.1, 0.72] : [0.75, 1];
  if (!small) s.tube(0x6d4f38, 0.09, 0.14, trunk + 0.1, 7, { at: [x, trunk / 2, y], turn: [0, 0, random.range(-0.12, 0.12)], shade: 0.3 });
  for (const [dx, up, dy, r] of [[-0.24, 0.2, 0.05, 0.36], [0.25, 0.23, -0.02, 0.35], [0, 0.46, -0.05, 0.38], [0.03, 0.16, 0.24, 0.32]] as const) s.ball(random.pick(LEAVES), 0.07, 1, { at: [x + dx * k, trunk + up * k, y + dy * k], size: [r * k * 14.5, r * k * 13.5, r * k * 14.5], rough: 0.004, shade: 0.45 });
  if (!small) for (const [dx, up, dy] of [[-0.3, 0.3, 0.38], [0.12, 0.3, 0.54], [0.36, 0.42, 0.28], [0.02, 0.66, 0.28]] as const) s.ball(BLOOM, 0.06, 0, { at: [x + dx, trunk + up, y + dy] });
};

/** Flat stones to step on, in a line that is not quite straight. They lie below the marks on the cells. */
export const steps = (s: Shapes, x: number, y: number, random: Random): void => {
  for (const dy of [-0.26, 0.24]) s.tube(random.pick([0xb0ac9c, 0xa39f90, 0xbab6a4]), 0.19, 0.2, 0.05, 7, { at: [x + Math.sin((y + dy) * 2.6) * 0.14 + random.range(-0.03, 0.03), -0.012, y + dy], turn: [0, random.range(0, 3), 0], size: [1.25, 1, 0.88], shade: 0 });
};

/** Pickets from one point to another, along a side of the board. */
export const fence = (s: Shapes, [ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]): void => {
  const long = Math.hypot(bx - ax, by - ay);
  const across = ay === by;
  for (const high of [0.11, 0.25]) s.box(FENCE, across ? long : 0.04, 0.04, across ? 0.04 : long, { at: [(ax + bx) / 2, high, (ay + by) / 2], shade: 0, thin: true });
  const many = Math.round(long / 0.4);
  for (let i = 0; i <= many; i++) s.taper(FENCE, 0.1, 0.42, 0.1, 0.45, { at: [ax + ((bx - ax) * i) / many, 0.17, ay + ((by - ay) * i) / many], shade: 0.25, thin: true });
};

/**
 * The cottage: pale walls, a red roof, a blue door, ivy at one corner and light in one window, with flowers under it.
 * Tall, as the lamps are, because one sees it from above. `turn` is where its front looks: 0 is to the player.
 */
export const cottage = (s: Shapes, x: number, y: number, long: number, turn: number): void => {
  const [c, n] = [Math.cos(turn), Math.sin(turn)];
  const at = (along: number, high: number, out: number): [number, number, number] => [x + along * c + out * n, high, y - along * n + out * c];
  const box = (color: number, w: number, h: number, d: number, place: [number, number, number], more: { shade?: number; glow?: number; drawn?: 'blocks' | 'boards' | 'bricks'; thin?: boolean } = {}): void => { s.box(color, w, h, d, { at: place, turn: [0, turn, 0], shade: 0, ...more }); };
  const [high, deep] = [1.45, 1.5];
  box(PLASTER, long, high, deep, at(0, high / 2, -deep / 2), { shade: 0.3, drawn: 'bricks' });
  box(0x9a968a, long + 0.06, 0.16, 0.1, at(0, 0.08, 0.02), { shade: 0.3, drawn: 'blocks' });
  s.roof(ROOF, long + 0.3, 0.85, deep + 0.4, { at: at(0, high + 0.4, -deep / 2), turn: [0, turn, 0], shade: 0.25, drawn: 'tiles' });
  box(0x74322a, long + 0.34, 0.07, 0.1, at(0, high + 0.83, -deep / 2));
  box(0x8a6650, 0.4, 0.8, 0.36, at(long * 0.2, high + 0.75, -deep * 0.62), { shade: 0.3, drawn: 'bricks' });
  box(0xa07c66, 0.5, 0.1, 0.46, at(long * 0.2, high + 1.18, -deep * 0.62));
  const lit = -long * 0.27;
  box(0xf5efdd, 1, 0.86, 0.06, at(lit, 0.86, 0.02));
  for (const side of [-0.21, 0.21]) for (const up of [-0.18, 0.18]) box(LAMPLIGHT, 0.37, 0.31, 0.08, at(lit + side, 0.88 + up, 0.03), { glow: 2.4, thin: true });
  box(0x8a6440, 1.12, 0.15, 0.2, at(lit, 0.4, 0.13), { drawn: 'boards' });
  for (let i = 0; i < 5; i++) {
    const [px, , py] = at(lit - 0.44 + i * 0.22, 0, 0.16);
    leaf(s, LEAVES[i % 3]!, px, 0.5, py, 1.6, 0.8);
    s.ball(BLOOM, 0.055, 0, { at: [px, 0.58, py], shade: 0 });
  }
  box(SOOT, 0.66, 1.2, 0.05, at(long * 0.06, 0.62, 0.02));
  box(DOOR, 0.54, 1.12, 0.08, at(long * 0.06, 0.6, 0.03), { shade: 0.2, drawn: 'boards' });
  s.ball(0xe0b045, 0.045, 1, { at: at(long * 0.06 + 0.18, 0.58, 0.1), shade: 0 });
  box(0xa9a698, 0.8, 0.1, 0.36, at(long * 0.06, 0.05, 0.18), { shade: 0.2 });
  // Ivy, from the ground up to the roof.
  for (let i = 0; i < 16; i++) {
    const up = i / 15;
    const [px, ph, py] = at(long * 0.45 - Math.abs(Math.sin(i * 2.4)) * (0.95 - up * 0.55), 0.1 + up * 1.45, 0.04);
    leaf(s, [0x4f8a55, 0x5c9a5c, 0x437a4b][i % 3]!, px, ph, py, 2.6, 0.9);
  }
};

/** Stones around the water, and lilies on it, so that it is a pond. Nothing of it is higher than the marks on the cells. */
export const pond = (s: Shapes, battle: Battle, random: Random): void => {
  const wet = (x: number, y: number): boolean => terrain(battle, { x, y }) === 'water';
  for (let y = 0; y < battle.h; y++) for (let x = 0; x < battle.w; x++) {
    if (!wet(x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (wet(x + dx, y + dy)) continue;
      for (const along of [-0.34, 0, 0.34]) s.tube(random.pick([0x9fa09a, 0xb4b2a6, 0x8b8e8a]), 0.15, 0.165, 0.12, 8, { at: [x + dx * 0.44 + dy * along, -0.05 + random.range(-0.02, 0), y + dy * 0.44 + dx * along], turn: [0, random.range(0, 3), 0], size: dx ? [0.8, 1, random.range(1.1, 1.35)] : [random.range(1.1, 1.35), 1, 0.8], shade: 0.4 });
    }
    if ((x + y) % 2) continue;
    for (const [dx, dy, size] of [[-0.12, 0.1, 1], [0.2, -0.1, 0.75]] as const) s.tube(0x5f9a5c, 0.17 * size, 0.17 * size, 0.02, 8, { at: [x + dx, -0.38, y + dy], turn: [0, random.range(0, 3), 0], shade: 0 });
    for (let i = 0; i < 3; i++) s.ball(0xf6dfe0, 0.05, 0, { at: [x - 0.12 + Math.cos(i * 2.1) * 0.045, -0.34, y + 0.1 + Math.sin(i * 2.1) * 0.045], shade: 0 });
  }
};

/** A row of beans beyond the fence, along the board. */
export const beanRow = (s: Shapes, x: number, from: number, to: number, random: Random): void => {
  for (let y = from; y <= to; y += 1.05) beans(s, x, y, 1, random);
};
