import { Random } from '../core/random';
import { terrain } from '../game/board';
import type { Battle } from '../game/state';
import { landmarks } from './landmarks';
import { house, kelp, PLASTER, ROOFS, shell, SOOT } from './pieces';
import type { Shapes } from './shapes';
import { isIron, PALETTES, type Theme } from './themes';

/** What the places are made of: ground, houses, machines, and everything that lies around the board. */

const BRASS = 0xc9973f;
const CORAL = [0xd9705a, 0xe09a4e, 0xb65a86] as const;

/** Branches of coral that grew where nobody saw them. */
const coral = (s: Shapes, x: number, high: number, y: number, random: Random): void => {
  const color = random.pick(CORAL);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + random.range(-0.3, 0.3);
    const tall = random.range(0.2, 0.36);
    s.tube(color, 0.028, 0.045, tall, 5, { at: [x + Math.cos(a) * 0.12, high + tall / 2, y + Math.sin(a) * 0.12], turn: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], thin: true }).ball(color, 0.05, 1, { at: [x + Math.cos(a) * (0.12 + tall * 0.24), high + tall, y + Math.sin(a) * (0.12 + tall * 0.24)] });
  }
};

export const floor = (s: Shapes, theme: Theme, x: number, y: number, random: Random, color: number, sunk: boolean): void => {
  const top = sunk ? -0.05 : 0;
  if (theme === 'pier') {
    for (let i = 0; i < 4; i++) s.box(color, 0.98, 0.09, 0.225, { at: [x + random.range(-0.012, 0.012), top - 0.045 + random.range(-0.012, 0), y - 0.375 + i * 0.25], shade: 0.5, drawn: 'grain' });
    s.box(0x3a2d23, 0.12, 0.7, 0.12, { at: [x - 0.36, -0.42, y] });
    return;
  }
  if (theme === 'town' || theme === 'chapel') {
    const split = random.range(-0.15, 0.15);
    s.box(color, 0.47 + split, 0.4, 0.96, { at: [x - 0.245 + split / 2, top - 0.2 + random.range(-0.02, 0), y], shade: 0.6, drawn: 'ground' });
    s.box(color, 0.47 - split, 0.4, 0.96, { at: [x + 0.245 + split / 2, top - 0.2 + random.range(-0.02, 0), y], shade: 0.6, drawn: 'ground' });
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
  if (isIron(theme)) {
    s.box(color, 0.97, 0.12, 0.97, { at: [x, top - 0.06, y], shade: 0.4 }).box(0x3d484e, 0.97, 0.16, 0.12, { at: [x, -0.18, y] });
    for (const [dx, dy] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]] as const) s.box(0x8d9ca3, 0.05, 0.02, 0.05, { at: [x + dx, top + 0.005, y + dy], shade: 0 });
    if (!sunk && random.chance(0.35)) for (let i = 0; i < 4; i++) s.box(0x3d484e, 0.5, 0.012, 0.035, { at: [x, top + 0.004, y - 0.18 + i * 0.12], shade: 0 });
    if ((x + y) % 3 === 0) s.tube(0x4a565c, 0.1, 0.1, 1.2, 7, { at: [x, -0.7, y] });
    return;
  }
  s.taper(color, 0.985, 0.4, 0.985, 0.97, { at: [x, top - 0.2 + random.range(-0.018, 0), y], shade: 0.6, drawn: 'ground' });
  if (theme !== 'tower' && !sunk && random.chance(0.3)) s.crystals(PALETTES[theme].trim, 3, 0.08, 0.1, [x + random.range(-0.35, 0.35), -0.02, y + random.range(-0.35, 0.35)]);
};

/** A boiler lying on a brick base, with bands, a pipe and a gauge. */
const boiler = (s: Shapes, x: number, y: number, random: Random, h: number): void => {
  const copper = random.pick([0xa8593a, 0x4d7f80, 0x8d6a3c]);
  const base = h * 0.4;
  s.box(0x7d4a38, 1, base, 0.96, { at: [x, base / 2, y], shade: 0.5, drawn: 'bricks' }).box(0x9a9c94, 1.03, 0.05, 1, { at: [x, base, y] });
  const r = Math.min(0.36, (h - base) * 0.72 + 0.08);
  s.tube(copper, r, r, 0.86, 10, { at: [x, base + r * 0.72, y], turn: [0, 0, Math.PI / 2], shade: 0.4 });
  for (const at of [-0.3, 0, 0.3]) s.tube(SOOT, r + 0.018, r + 0.018, 0.06, 10, { at: [x + at, base + r * 0.72, y], turn: [0, 0, Math.PI / 2], shade: 0.2 });
  if (random.chance(0.5)) s.tube(0xf2ead6, 0.1, 0.1, 0.05, 9, { at: [x + 0.15, base + r * 1.3, y + r * 0.72], turn: [0.9, 0, 0], shade: 0 }).box(0xb7472e, 0.02, 0.03, 0.09, { at: [x + 0.15, base + r * 1.38, y + r * 0.75], turn: [0.9, 0.6, 0], shade: 0 });
  else s.tube(SOOT, 0.09, 0.11, 0.2, 8, { at: [x - 0.16, base + r * 1.75, y] }).tube(BRASS, 0.12, 0.12, 0.04, 8, { at: [x - 0.16, base + r * 1.75 + 0.1, y] });
};

/** A buttress of the chapel with a slate cap and a narrow window. */
const pillar = (s: Shapes, x: number, y: number, random: Random, h: number, front: boolean): void => {
  const stone = 0x8f94ab;
  s.box(stone, 0.96, h, 0.96, { at: [x, h / 2, y], shade: 0.45, drawn: 'blocks' });
  s.box(0xb9c0cc, 1.02, 0.07, 1.02, { at: [x, h, y] });
  const top = front ? 0.16 : 0.42;
  s.taper(0x4e5f80, 0.94, top, 0.94, 0.12, { at: [x, h + top / 2 + 0.03, y], shade: 0.3, drawn: 'tiles' });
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
    s.box(color, 0.84, 0.46, 0.84, { at: [x, 0.23, y], turn: [0, random.range(-0.06, 0.06), 0], drawn: 'boards' });
    for (const z of [-0.3, 0.3]) s.box(trim, 0.87, 0.07, 0.07, { at: [x, 0.36, y + z] }).box(trim, 0.87, 0.07, 0.07, { at: [x, 0.09, y + z] });
    if (front) return;
    if (random.chance(0.6)) s.box(0x4e6d72, 0.52, 0.32, 0.5, { at: [x + random.range(-0.1, 0.1), 0.62, y], turn: [0, random.range(-0.5, 0.5), 0] });
    else s.tube(trim, 0.2, 0.24, 0.14, 8, { at: [x, 0.53, y] });
    return;
  }
  if (theme === 'mine') {
    const high = h + (hides && !front ? 0.1 : 0.25);
    s.taper(color, 1.02, high, 1.02, front ? 0.85 : 0.72, { at: [x, high / 2, y], rough: 0.09, shade: 0.55, drawn: 'rock' });
    if (random.chance(0.55)) s.crystals(trim, 5, 0.22, 0.4, [x + random.range(-0.15, 0.15), h + 0.1, y]);
    return;
  }
  if (theme === 'works') return boiler(s, x, y, random, h);
  if (theme === 'ebb') {
    s.taper(color, 1.02, h, 1.02, 0.7, { at: [x, h / 2, y], rough: 0.08, shade: 0.5, drawn: 'rock' }).ball(0x5d6a5c, 0.3, 2, { at: [x + random.range(-0.15, 0.15), h, y], size: [1.2, 0.3, 1] });
    if (!front) coral(s, x + random.range(-0.2, 0.2), h, y, random);
    return;
  }
  if (isIron(theme)) {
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
    s.box(0xe8e2d2, 0.98, h * 0.75, 0.98, { at: [x, h * 0.375, y], shade: 0.4, drawn: 'blocks' }).box(color, 1, h * 0.26, 1, { at: [x, h * 0.4, y] });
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
  if (isIron(theme)) {
    for (const [dx, high, dy] of [[-0.2, 0.13, -0.12], [0.23, 0.13, 0.08], [0, 0.36, 0]] as const) s.box(rubble, 0.42, 0.24, 0.42, { at: [x + dx, high, y + dy], turn: [0, dx, 0], drawn: 'boards' }).box(trim, 0.44, 0.05, 0.1, { at: [x + dx, high + 0.05, y + dy], turn: [0, dx, 0], shade: 0 });
    s.ring(0x4a565c, 0.12, 0.035, { at: [x - 0.3, 0.05, y + 0.32], turn: [Math.PI / 2, 0, 0] });
    return;
  }
  for (let i = 0; i < 5; i++) s.box(i === 4 ? trim : rubble, random.range(0.18, 0.4), random.range(0.14, 0.3), random.range(0.18, 0.36), { at: [x + random.range(-0.26, 0.26), 0.1 + (i > 2 ? 0.14 : 0), y + random.range(-0.26, 0.26)], turn: [random.range(-0.3, 0.3), random.range(0, 3), random.range(-0.3, 0.3)], rough: 0.02 });
};

/** Beyond the edge: the sea with whatever lies in it, or dark ground with whatever the place is known for. */
export const surroundings = (ground: Shapes, tall: Shapes, battle: Battle, theme: Theme): void => {
  const palette = PALETTES[theme];
  const random = Random.for(battle.w, battle.h, 5);
  const taken = landmarks(tall, theme, battle);
  const outside = (x: number, y: number): boolean => x < 0 || y < 0 || x >= battle.w || y >= battle.h;
  for (let y = -5; y < battle.h + 4; y++) {
    for (let x = -5; x < battle.w + 5; x++) {
      if (!outside(x, y)) continue;
      const gap = Math.max(-x, x - battle.w + 1, -y, y - battle.h + 1);
      const free = !taken.some((one) => Math.abs(one.x - x) < 1 && Math.abs(one.y - y) < 1);
      if (palette.around === 'land') {
        ground.taper(palette.ground, 1.04, 0.5, 1.04, 0.94, { at: [x, -0.3 - gap * 0.03 + random.range(-0.05, 0.03), y], rough: 0.03, shade: 0.5, drawn: 'ground' });
        if (random.chance(0.13)) {
          if (free && (theme === 'ebb' || theme === 'stage')) kelp(tall, x, y, random, 0.5);
          else if (free) tall.crystals(palette.trim, 4, 0.2, 0.4, [x, -0.08, y]);
        // Nothing tall in front of the board, or it would cover the first row.
        } else if (gap > 1 && y < battle.h && random.chance(0.22) && free) wall(tall, theme, x, y, random, battle);
      } else if (gap > 1 && random.chance(0.13)) {
        if (!free) continue;
        tall.ball(0x39464a, 0.42, 1, { at: [x, -0.4, y], size: [1.1, 0.7, 1], rough: 0.08 });
        if (random.chance(0.5)) tall.crystals(0xb9cfd0, 4, 0.2, 0.4, [x, -0.2, y]);
      } else if (gap === 1 && y > -2 && y < battle.h && (x === -1 || x === battle.w) && y % 3 === 1) {
        tall.tube(isIron(theme) ? 0x8f4a2c : 0x4a3a2c, 0.09, 0.1, 0.95, 7, { at: [x + (x < 0 ? 0.35 : -0.35), -0.1, y] }).tube(0xdfe8e6, 0.1, 0.1, 0.06, 7, { at: [x + (x < 0 ? 0.35 : -0.35), 0.38, y] });
      }
    }
  }
};
