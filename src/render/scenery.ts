import { Random } from '../core/random';
import { terrain } from '../game/board';
import type { Battle } from '../game/state';
import type { Shapes } from './shapes';
import { PALETTES, type Theme } from './themes';

/** What the places are made of: ground, houses, machines, and everything that lies around the board. */

const BRASS = 0xc9973f;
const SOOT = 0x343b40;
const LAMPLIGHT = 0xffc46a;

const CORAL = [0xd9705a, 0xe09a4e, 0xb65a86] as const;

/** A shell or a starfish. */
const shell = (s: Shapes, x: number, y: number, random: Random): void => {
  if (random.chance(0.5)) for (let i = 0; i < 5; i++) s.box(0xd9705a, 0.05, 0.03, 0.12, { at: [x + Math.sin(i * 1.257) * 0.06, 0.015, y + Math.cos(i * 1.257) * 0.06], turn: [0, i * 1.257, 0], shade: 0.1 });
  else s.ball(0xe8d9c4, 0.07, 1, { at: [x, 0.02, y], size: [1.1, 0.6, 1], shade: 0.4 });
};

const kelp = (s: Shapes, x: number, y: number, random: Random, high: number): void => {
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + random.range(0, 1);
    const tall = high * random.range(0.6, 1);
    s.taper(random.pick([0x4f7f4a, 0x67904a, 0x3d6a4c]), 0.13, tall, 0.04, 0.25, { at: [x + Math.cos(a) * 0.17, tall / 2 - 0.04, y + Math.sin(a) * 0.17], turn: [Math.sin(a) * 0.4, a, -Math.cos(a) * 0.4], shade: 0.5 });
  }
};

/** Branches of coral that grew where nobody saw them. */
const coral = (s: Shapes, x: number, high: number, y: number, random: Random): void => {
  const color = random.pick(CORAL);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + random.range(-0.3, 0.3);
    const tall = random.range(0.2, 0.36);
    s.tube(color, 0.028, 0.045, tall, 5, { at: [x + Math.cos(a) * 0.12, high + tall / 2, y + Math.sin(a) * 0.12], turn: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] }).ball(color, 0.05, 1, { at: [x + Math.cos(a) * (0.12 + tall * 0.24), high + tall, y + Math.sin(a) * (0.12 + tall * 0.24)] });
  }
};

export const floor = (s: Shapes, theme: Theme, x: number, y: number, random: Random, color: number, sunk: boolean): void => {
  const top = sunk ? -0.05 : 0;
  if (theme === 'pier') {
    for (let i = 0; i < 4; i++) s.box(color, 0.98, 0.09, 0.225, { at: [x + random.range(-0.012, 0.012), top - 0.045 + random.range(-0.012, 0), y - 0.375 + i * 0.25], shade: 0.5 });
    s.box(0x3a2d23, 0.12, 0.7, 0.12, { at: [x - 0.36, -0.42, y] });
    return;
  }
  if (theme === 'town' || theme === 'chapel') {
    const split = random.range(-0.15, 0.15);
    s.box(color, 0.47 + split, 0.4, 0.96, { at: [x - 0.245 + split / 2, top - 0.2 + random.range(-0.02, 0), y], shade: 0.6 });
    s.box(color, 0.47 - split, 0.4, 0.96, { at: [x + 0.245 + split / 2, top - 0.2 + random.range(-0.02, 0), y], shade: 0.6 });
    return;
  }
  if (theme === 'ebb') {
    // Wet sand, with the ripples the water left.
    s.box(color, 1, 0.4, 1, { at: [x, top - 0.2 + random.range(-0.008, 0), y], shade: 0.5 });
    if (sunk) return;
    if (random.chance(0.6)) for (let i = 0; i < 2; i++) s.box(PALETTES.ebb.ground, random.range(0.3, 0.7), 0.012, 0.03, { at: [x + random.range(-0.12, 0.12), 0, y - 0.2 + i * 0.36 + random.range(-0.08, 0.08)], turn: [0, random.range(-0.12, 0.12), 0], shade: 0 });
    if (random.chance(0.14)) shell(s, x + random.range(-0.3, 0.3), y + random.range(-0.3, 0.3), random);
    return;
  }
  if (theme === 'rig') {
    s.box(color, 0.97, 0.12, 0.97, { at: [x, top - 0.06, y], shade: 0.4 }).box(0x3d484e, 0.97, 0.16, 0.12, { at: [x, -0.18, y] });
    for (const [dx, dy] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]] as const) s.box(0x8d9ca3, 0.05, 0.02, 0.05, { at: [x + dx, top + 0.005, y + dy], shade: 0 });
    if (!sunk && random.chance(0.35)) for (let i = 0; i < 4; i++) s.box(0x3d484e, 0.5, 0.012, 0.035, { at: [x, top + 0.004, y - 0.18 + i * 0.12], shade: 0 });
    if ((x + y) % 3 === 0) s.tube(0x4a565c, 0.1, 0.1, 1.2, 7, { at: [x, -0.7, y] });
    return;
  }
  s.taper(color, 0.985, 0.4, 0.985, 0.97, { at: [x, top - 0.2 + random.range(-0.018, 0), y], shade: 0.6 });
  if (theme !== 'tower' && !sunk && random.chance(0.3)) s.crystals(PALETTES[theme].trim, 3, 0.08, 0.1, [x + random.range(-0.35, 0.35), -0.02, y + random.range(-0.35, 0.35)]);
};

const ROOFS = [0x9c4a3a, 0x3f6f78, 0x7a5a78, 0x5c6f52] as const;
const PLASTER = [0xb06a4c, 0xc7a678, 0x7f9a98, 0xa8877a] as const;

interface House {
  w: number;
  d: number;
  /** Height of the walls and of the roof above them. */
  h: number;
  top: number;
  roof: number;
  plaster: number;
  /** Ridge from north to south. */
  along?: boolean;
  windows?: boolean;
  chimney?: boolean;
}

/** A house with a tiled roof. Its front looks at the player. */
const house = (s: Shapes, x: number, y: number, random: Random, { w, d, h, top, roof, plaster, along = false, windows = true, chimney = false }: House): void => {
  s.box(plaster, w, h, d, { at: [x, h / 2, y], shade: 0.45 });
  const turn: readonly [number, number, number] = [0, along ? Math.PI / 2 : 0, 0];
  const [long, deep] = along ? [d, w] : [w, d];
  s.roof(roof, long + 0.1, top, deep + 0.16, { at: [x, h + top / 2 - 0.01, y], turn, shade: 0.3 });
  // Rows of tiles, drawn as a few lines.
  const slope = Math.atan2(top, (deep + 0.16) / 2);
  for (const side of [-1, 1]) {
    for (const k of [0.36, 0.7]) {
      const off = side * k * (deep + 0.16) * 0.5;
      const high = h + top * (1 - k) + 0.012;
      if (along) s.box(roof, 0.05, 0.022, long + 0.12, { at: [x + off, high, y], turn: [0, 0, -side * slope], shade: 0.75 });
      else s.box(roof, long + 0.12, 0.022, 0.05, { at: [x, high, y + off], turn: [side * slope, 0, 0], shade: 0.75 });
    }
  }
  s.box(SOOT, long + 0.14, 0.05, 0.07, { at: [x, h + top, y], turn });
  if (chimney) {
    const cx = x + w * random.pick([-0.28, 0.28]);
    s.box(0x7c5a4c, 0.17, top + 0.16, 0.17, { at: [cx, h + top * 0.5 + 0.12, y - d * 0.16] }).box(SOOT, 0.21, 0.04, 0.21, { at: [cx, h + top + 0.21, y - d * 0.16] });
  }
  if (!windows || h < 0.2) return;
  const many = Math.max(1, Math.round(w / 0.55));
  const door = many > 2 ? random.int(0, many - 1) : -1;
  for (let i = 0; i < many; i++) {
    const at = x - w / 2 + ((i + 0.5) * w) / many;
    const front = y + d / 2;
    if (i === door) s.box(0x4a3226, 0.2, h * 0.8, 0.05, { at: [at, h * 0.4, front] });
    else {
      const lit = random.chance(0.4);
      s.box(0xe3d8c0, 0.27, Math.min(0.26, h * 0.7), 0.04, { at: [at, h * 0.55, front], shade: 0 });
      s.box(lit ? LAMPLIGHT : 0x25404a, 0.2, Math.min(0.19, h * 0.52), 0.05, { at: [at, h * 0.55, front + 0.006], shade: 0, glow: lit ? 2.4 : 1 });
    }
  }
};

/** A boiler lying on a brick base, with bands, a pipe and a gauge. */
const boiler = (s: Shapes, x: number, y: number, random: Random, h: number): void => {
  const copper = random.pick([0xa8593a, 0x4d7f80, 0x8d6a3c]);
  const base = h * 0.4;
  s.box(0x7d4a38, 1, base, 0.96, { at: [x, base / 2, y], shade: 0.5 }).box(0x9a9c94, 1.03, 0.05, 1, { at: [x, base, y] });
  const r = Math.min(0.36, (h - base) * 0.72 + 0.08);
  s.tube(copper, r, r, 0.86, 10, { at: [x, base + r * 0.72, y], turn: [0, 0, Math.PI / 2], shade: 0.4 });
  for (const at of [-0.3, 0, 0.3]) s.tube(SOOT, r + 0.018, r + 0.018, 0.06, 10, { at: [x + at, base + r * 0.72, y], turn: [0, 0, Math.PI / 2], shade: 0.2 });
  if (random.chance(0.5)) s.tube(0xf2ead6, 0.1, 0.1, 0.05, 9, { at: [x + 0.15, base + r * 1.3, y + r * 0.72], turn: [0.9, 0, 0], shade: 0 }).box(0xb7472e, 0.02, 0.03, 0.09, { at: [x + 0.15, base + r * 1.38, y + r * 0.75], turn: [0.9, 0.6, 0], shade: 0 });
  else s.tube(SOOT, 0.09, 0.11, 0.2, 8, { at: [x - 0.16, base + r * 1.75, y] }).tube(BRASS, 0.12, 0.12, 0.04, 8, { at: [x - 0.16, base + r * 1.75 + 0.1, y] });
};

/** A buttress of the chapel with a slate cap and a narrow window. */
const pillar = (s: Shapes, x: number, y: number, random: Random, h: number, front: boolean): void => {
  const stone = 0x8f94ab;
  s.box(stone, 0.96, h, 0.96, { at: [x, h / 2, y], shade: 0.45 });
  s.box(0xb9c0cc, 1.02, 0.07, 1.02, { at: [x, h, y] });
  const top = front ? 0.16 : 0.42;
  s.taper(0x4e5f80, 0.94, top, 0.94, 0.12, { at: [x, h + top / 2 + 0.03, y], shade: 0.3 });
  if (front) return;
  s.ball(0xd9c27a, 0.06, 1, { at: [x, h + top + 0.06, y] });
  const color = random.pick([0xe07a4a, 0x59b5b0, 0xd9b04a]);
  s.box(0x2b2f3d, 0.26, h * 0.7, 0.04, { at: [x, h * 0.48, y + 0.48], shade: 0 }).box(color, 0.17, h * 0.55, 0.05, { at: [x, h * 0.48, y + 0.485], shade: 0, glow: 1.7 });
};

export const wall = (s: Shapes, theme: Theme, x: number, y: number, random: Random, battle: Battle): void => {
  const { wall: color, trim } = PALETTES[theme];
  // Walls in the front rows are lower, so that nobody disappears behind them.
  const front = y >= battle.h - 3 && y < battle.h;
  const solid = (dx: number, dy: number): boolean => terrain(battle, { x: x + dx, y: y + dy }) === 'wall' && x + dx >= 0 && x + dx < battle.w && y + dy >= 0 && y + dy < battle.h;
  // The same goes for a wall with a cell behind it that somebody can stand on.
  const hides = y > 0 && !solid(0, -1);
  const h = front ? 0.3 : (hides ? 0.44 : 0.72) + random.range(0, hides ? 0.06 : 0.12);
  if (theme === 'pier') {
    // Stacked cargo.
    s.box(color, 0.84, 0.46, 0.84, { at: [x, 0.23, y], turn: [0, random.range(-0.06, 0.06), 0] });
    for (const z of [-0.3, 0.3]) s.box(trim, 0.87, 0.07, 0.07, { at: [x, 0.36, y + z] }).box(trim, 0.87, 0.07, 0.07, { at: [x, 0.09, y + z] });
    if (front) return;
    if (random.chance(0.6)) s.box(0x4e6d72, 0.52, 0.32, 0.5, { at: [x + random.range(-0.1, 0.1), 0.62, y], turn: [0, random.range(-0.5, 0.5), 0] });
    else s.tube(trim, 0.2, 0.24, 0.14, 8, { at: [x, 0.53, y] });
    return;
  }
  if (theme === 'mine') {
    const high = h + (hides && !front ? 0.1 : 0.25);
    s.taper(color, 1.02, high, 1.02, front ? 0.85 : 0.72, { at: [x, high / 2, y], rough: 0.09, shade: 0.55 });
    if (random.chance(0.55)) s.crystals(trim, 5, 0.22, 0.4, [x + random.range(-0.15, 0.15), h + 0.1, y]);
    return;
  }
  if (theme === 'works') return boiler(s, x, y, random, h);
  if (theme === 'ebb') {
    s.taper(color, 1.02, h, 1.02, 0.7, { at: [x, h / 2, y], rough: 0.08, shade: 0.5 }).ball(0x5d6a5c, 0.3, 2, { at: [x + random.range(-0.15, 0.15), h, y], size: [1.2, 0.3, 1] });
    if (!front) coral(s, x + random.range(-0.2, 0.2), h, y, random);
    return;
  }
  if (theme === 'rig') {
    // A pump: a painted drum in a frame, with a wheel on top.
    const r = 0.38;
    s.box(0x3d484e, 0.98, 0.1, 0.98, { at: [x, 0.05, y] }).tube(color, r, r, h, 10, { at: [x, h / 2 + 0.05, y], shade: 0.45 }).tube(trim, r + 0.015, r + 0.015, 0.09, 10, { at: [x, h * 0.6, y], shade: 0 });
    s.tube(0x4a565c, r * 0.9, r, 0.07, 10, { at: [x, h + 0.07, y] });
    if (random.chance(0.6)) s.ring(0xc4402e, 0.16, 0.03, { at: [x, h + 0.2, y], turn: [Math.PI / 2, 0, 0] }).tube(SOOT, 0.025, 0.025, 0.2, 5, { at: [x, h + 0.13, y] });
    else s.tube(0x8d9ca3, 0.07, 0.07, 1, 7, { at: [x, h + 0.13, y], turn: [0, 0, Math.PI / 2] });
    return;
  }
  if (theme === 'chapel') return pillar(s, x, y, random, front ? 0.3 : h, front);
  if (theme === 'tower') {
    s.box(0xe8e2d2, 0.98, h * 0.75, 0.98, { at: [x, h * 0.375, y], shade: 0.4 }).box(color, 1, h * 0.26, 1, { at: [x, h * 0.4, y] });
    s.taper(color, 1.06, 0.26, 1.06, 0.3, { at: [x, h * 0.75 + 0.13, y], shade: 0.3 }).box(0xe8e2d2, 0.34, 0.05, 0.34, { at: [x, h * 0.75 + 0.27, y] });
    return;
  }
  // Cells in a row are one house, so they have one roof.
  let first = x;
  if (solid(-1, 0) || solid(1, 0)) while (terrain(battle, { x: first - 1, y }) === 'wall' && first > 0) first--;
  let last = x;
  while (solid(last + 1 - x, 0)) last++;
  if (x !== first) return;
  const look = Random.for(first, y, 41);
  const w = last - first + 1;
  const tall = front ? 0.2 : hides ? 0.3 : 0.46;
  house(s, (first + last) / 2, y, look, { w: w - 0.04, d: 0.92, h: tall, top: front ? 0.22 : hides ? 0.26 : 0.4, roof: look.pick(ROOFS), plaster: look.pick(PLASTER), along: w === 1 && solid(0, 1) !== solid(0, -1), chimney: !front && look.chance(0.7) });
};

export const rubble = (s: Shapes, theme: Theme, x: number, y: number, random: Random): void => {
  const { rubble, trim } = PALETTES[theme];
  if (theme === 'works') {
    // Sacks of salt that nobody came for. Heaps looked too much like spikes.
    for (const [dx, high, dy, turn] of [[-0.21, 0.13, -0.16, 0.15], [0.22, 0.13, -0.1, -0.2], [-0.02, 0.13, 0.22, 1.5], [0.02, 0.36, -0.02, 0.6]] as const) {
      s.box(rubble, 0.4, 0.24, 0.52, { at: [x + dx, high, y + dy], turn: [0, turn, 0], rough: 0.03 }).box(0x5d4630, 0.42, 0.03, 0.06, { at: [x + dx, high + 0.12, y + dy], turn: [0, turn, 0] });
    }
    return;
  }
  if (theme === 'pier') {
    s.ring(0xa58a5c, 0.24, 0.07, { at: [x, 0.07, y], turn: [Math.PI / 2, 0, 0] }).ring(0x94794c, 0.22, 0.07, { at: [x, 0.17, y], turn: [Math.PI / 2, 0, 0] }).box(rubble, 0.2, 0.4, 0.2, { at: [x, 0.2, y] });
    return;
  }
  if (theme === 'chapel') {
    s.box(rubble, 0.92, 0.07, 0.26, { at: [x, 0.24, y + 0.06] }).box(rubble, 0.92, 0.34, 0.06, { at: [x, 0.36, y - 0.14] }).box(rubble, 0.07, 0.26, 0.3, { at: [x - 0.38, 0.13, y] }).box(rubble, 0.07, 0.26, 0.3, { at: [x + 0.38, 0.13, y] });
    return;
  }
  if (theme === 'ebb') {
    // Ribs of a boat that has been down there for a long time.
    s.box(rubble, 0.94, 0.1, 0.12, { at: [x, 0.05, y] });
    for (const dx of [-0.32, 0, 0.32]) for (const side of [-1, 1]) s.taper(rubble, 0.09, random.range(0.3, 0.46), 0.09, 0.7, { at: [x + dx, 0.18, y + side * 0.24], turn: [side * 0.45, 0, 0] });
    if (random.chance(0.5)) kelp(s, x + 0.2, y, random, 0.4);
    return;
  }
  if (theme === 'rig') {
    for (const [dx, high, dy] of [[-0.2, 0.13, -0.12], [0.23, 0.13, 0.08], [0, 0.36, 0]] as const) s.box(rubble, 0.42, 0.24, 0.42, { at: [x + dx, high, y + dy], turn: [0, dx, 0] }).box(trim, 0.44, 0.05, 0.1, { at: [x + dx, high + 0.05, y + dy], turn: [0, dx, 0], shade: 0 });
    s.ring(0x4a565c, 0.12, 0.035, { at: [x - 0.3, 0.05, y + 0.32], turn: [Math.PI / 2, 0, 0] });
    return;
  }
  for (let i = 0; i < 5; i++) s.box(i === 4 ? trim : rubble, random.range(0.18, 0.4), random.range(0.14, 0.3), random.range(0.18, 0.36), { at: [x + random.range(-0.26, 0.26), 0.1 + (i > 2 ? 0.14 : 0), y + random.range(-0.26, 0.26)], turn: [random.range(-0.3, 0.3), random.range(0, 3), random.range(-0.3, 0.3)], rough: 0.02 });
};

/** A rowing boat. */
const boat = (s: Shapes, x: number, y: number, turn: number, color: number): void => {
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  const at = (along: number, high: number, side = 0): [number, number, number] => [x + along * c + side * n, high, y - along * n + side * c];
  s.taper(color, 1.0, 0.24, 0.4, 1.2, { at: at(0, -0.32), turn: [0, turn, 0], shade: 0.3 }).box(0x3b2a20, 1.04, 0.03, 0.36, { at: at(0, -0.21), turn: [0, turn, 0] });
  for (const along of [-0.28, 0.12]) s.box(0xb98a57, 0.13, 0.04, 0.5, { at: at(along, -0.18), turn: [0, turn, 0] });
  s.tube(0xb98a57, 0.018, 0.018, 1.0, 5, { at: at(0.05, -0.14, 0.1), turn: [0, turn + 0.3, Math.PI / 2] });
};

/** The Petrel, waiting at the pier. */
const tug = (s: Shapes, x: number, y: number): void => {
  s.taper(0x8f2f2a, 2.7, 0.42, 1.0, 1.08, { at: [x, -0.28, y], shade: 0.4 }).taper(0x8f2f2a, 0.7, 0.42, 0.62, 1.1, { at: [x + 1.5, -0.28, y], shade: 0.4 });
  s.box(0xe9dfc8, 3.3, 0.07, 0.98, { at: [x + 0.16, -0.05, y] }).box(0x9b7448, 3.1, 0.04, 0.8, { at: [x + 0.12, 0, y] });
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
  s.box(0x8f6840, 1.8, 0.17, 0.2, { at: [x, 0.95, y] }).ball(LAMPLIGHT, 0.09, 1, { at: [x, 0.72, y], shade: 0, glow: 2.4 }).tube(SOOT, 0.02, 0.02, 0.16, 5, { at: [x, 0.85, y] });
};

/** What is left of a ship, lying on its side. */
const wreck = (s: Shapes, x: number, y: number): void => {
  s.taper(0x5a3f2e, 4.4, 0.5, 1.2, 0.86, { at: [x, 0.1, y], turn: [0.35, 0.08, 0], shade: 0.4 }).box(0x8a3a2c, 4.1, 0.09, 0.1, { at: [x, 0.38, y + 0.42], turn: [0.35, 0.08, 0] });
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
  const STEEL = 0x8f4a2c;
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

/** Larger things around the board that say where this is. Behind it they may be tall, in front of it they lie low. */
const landmarks = (s: Shapes, theme: Theme, { w, h }: Battle, random: Random): { x: number; y: number }[] => {
  const mid = (w - 1) / 2;
  const seed = h + w;
  if (theme === 'pier') {
    tug(s, mid + 0.1, h + 0.9);
    boat(s, -1.6, 1.6, 1.2, 0x3f7a80);
    boat(s, w + 0.8, h * 0.55, 1.75, 0xb7663a);
    buoy(s, 1, -2.2);
    return [{ x: mid - 1, y: h + 1 }, { x: mid, y: h + 1 }, { x: mid + 1, y: h + 1 }, { x: mid + 2, y: h + 1 }, { x: -2, y: 2 }, { x: w + 1, y: Math.round(h * 0.55) }, { x: 1, y: -2 }];
  }
  if (theme === 'chapel') {
    graves(s, 0.6, -2.4, random);
    graves(s, w - 0.4, -1.9, random);
    boat(s, mid + 0.6, h + 0.9, 0.2, 0x5c6f8f);
    return [{ x: 0, y: -2 }, { x: 1, y: -2 }, { x: w - 1, y: -2 }, { x: mid, y: h + 1 }, { x: mid + 1, y: h + 1 }];
  }
  if (theme === 'tower') {
    boat(s, w + 0.6, h * 0.7, 1.4, 0xb7663a);
    buoy(s, mid - 1.4, h + 1.1);
    return [{ x: w + 1, y: Math.round(h * 0.7) }, { x: Math.round(mid - 1.4), y: h + 1 }];
  }
  if (theme === 'rig') {
    derrick(s, 1.1, -2.2);
    tank(s, 4.1, -2.1);
    tank(s, 5.8, -2.6);
    for (const x of [2.6, 5]) s.tube(0x8d9ca3, 0.09, 0.09, 1.5, 7, { at: [x, 0.05, -1.7], turn: [0, 0, Math.PI / 2] });
    buoy(s, mid + 1.6, h + 1.0);
    return [...[-1, 0, 1, 2, 3, 4, 5, 6, 7].flatMap((x) => [-1, -2, -3].map((y) => ({ x, y }))), { x: Math.round(mid + 1.6), y: h + 1 }];
  }
  const taken = [-1, 0, 1, 2, 3, 4, 5, 6, 7].flatMap((x) => [-2, -3].map((y) => ({ x, y })));
  if (theme === 'town') {
    const look = (): Pick<House, 'roof' | 'plaster'> => ({ roof: random.pick(ROOFS), plaster: random.pick(PLASTER) });
    house(s, 0.2, -2.6, random, { w: 2.3, d: 1.5, h: 0.7, top: 0.7, chimney: true, ...look() });
    house(s, 2.9 + (seed % 2) * 0.3, -3.0, random, { w: 1.5, d: 1.9, h: 0.9, top: 0.6, along: true, ...look() });
    house(s, 5.7, -2.5, random, { w: 2.5, d: 1.4, h: 0.6, top: 0.65, chimney: true, ...look() });
    boat(s, mid + 1.6, h + 1.35, 0.35, 0x3f7a80);
    return [...taken, { x: mid + 1, y: h + 1 }, { x: mid + 2, y: h + 1 }];
  }
  if (theme === 'ebb') {
    if (seed % 2) wreck(s, 2.6, -2.7);
    else {
      wreck(s, 4.4, -3.1);
      anchor(s, 0.6, -2.1);
    }
    for (const [x, y] of [[-1.5, 1.4], [w + 0.6, 3.2], [-1.4, h - 2.4], [w + 0.4, h - 1.2], [0.4, h + 1.2]] as const) kelp(s, x, y, random, 0.75);
    anchor(s, mid + 1.4, h + 1.1);
    for (let i = 0; i < 6; i++) shell(s, random.range(0, w), h + random.range(0.6, 2), random);
    return [...taken, ...[-2, w + 1].flatMap((x) => [1, 3, h - 2, h - 1].map((y) => ({ x, y }))), ...[0, 3, 4, 5].map((x) => ({ x, y: h + 1 }))];
  }
  if (theme === 'works') {
    stack(s, 0.4, -2.6, 2.1);
    stack(s, 1.5, -3.0, 1.7);
    house(s, 4.4, -2.8, random, { w: 3.2, d: 1.5, h: 0.7, top: 0.45, roof: 0x55707a, plaster: 0x9a5a42 });
    heap(s, 6.8, -1.9, 1.1);
    heap(s, 0.8, h + 1.1, 0.9);
    heap(s, 1.7, h + 1.5, 0.7);
    return [...taken, { x: 1, y: h + 1 }, { x: 2, y: h + 1 }];
  }
  prop(s, mid, -1.8);
  prop(s, mid, -3.2);
  wagon(s, mid - 0.4, h + 1.0);
  return [...[2, 3, 4].flatMap((x) => [-2, -3, -4].map((y) => ({ x, y }))), ...[0, 1, 2, 3, 4, 5].map((x) => ({ x, y: h + 1 }))];
};

/** Beyond the edge: the sea with whatever lies in it, or dark ground with whatever the place is known for. */
export const surroundings = (ground: Shapes, tall: Shapes, battle: Battle, theme: Theme): void => {
  const palette = PALETTES[theme];
  const random = Random.for(battle.w, battle.h, 5);
  const taken = landmarks(tall, theme, battle, Random.for(battle.w, battle.h, 6));
  const outside = (x: number, y: number): boolean => x < 0 || y < 0 || x >= battle.w || y >= battle.h;
  for (let y = -5; y < battle.h + 4; y++) {
    for (let x = -5; x < battle.w + 5; x++) {
      if (!outside(x, y)) continue;
      const gap = Math.max(-x, x - battle.w + 1, -y, y - battle.h + 1);
      const free = !taken.some((one) => Math.abs(one.x - x) < 1 && Math.abs(one.y - y) < 1);
      if (palette.around === 'land') {
        ground.taper(palette.ground, 1.04, 0.5, 1.04, 0.94, { at: [x, -0.3 - gap * 0.03 + random.range(-0.05, 0.03), y], rough: 0.03, shade: 0.5 });
        if (random.chance(0.13)) {
          if (free && theme === 'ebb') kelp(tall, x, y, random, 0.5);
          else if (free) tall.crystals(palette.trim, 4, 0.2, 0.4, [x, -0.08, y]);
        // Nothing tall in front of the board, or it would cover the first row.
        } else if (gap > 1 && y < battle.h && random.chance(0.22) && free) wall(tall, theme, x, y, random, battle);
      } else if (gap > 1 && random.chance(0.13)) {
        if (!free) continue;
        tall.ball(0x39464a, 0.42, 1, { at: [x, -0.4, y], size: [1.1, 0.7, 1], rough: 0.08 });
        if (random.chance(0.5)) tall.crystals(0xb9cfd0, 4, 0.2, 0.4, [x, -0.2, y]);
      } else if (gap === 1 && y > -2 && y < battle.h && (x === -1 || x === battle.w) && y % 3 === 1) {
        tall.tube(theme === 'rig' ? 0x8f4a2c : 0x4a3a2c, 0.09, 0.1, 0.95, 7, { at: [x + (x < 0 ? 0.35 : -0.35), -0.1, y] }).tube(0xdfe8e6, 0.1, 0.1, 0.06, 7, { at: [x + (x < 0 ? 0.35 : -0.35), 0.38, y] });
      }
    }
  }
};
