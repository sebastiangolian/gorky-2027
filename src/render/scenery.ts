import { Random } from '../core/random';
import { terrain } from '../game/board';
import type { Battle } from '../game/state';
import { plant, pond, steps, tree } from './garden';
import { landmarks, lookOf, viewFor } from './landmarks';
import { boatOver, fishCrates, garden, handcart, hedge, machine, pew, sack, stall, turret } from './obstacles';
import { house, kelp, PLASTER, ROOFS, shell, SOOT } from './pieces';
import type { Drawn, Shapes } from './shapes';
import { isIron, isShip, PALETTES, type Theme } from './themes';

/** What the places are made of: ground, houses, machines, and everything that lies around the board. */

const BRASS = 0xc9973f;
const IRON = 0x55616a;
const LAMPLIT = 0xffc66a;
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

/** What the ground is made of, where it is not planks, sand or the iron of a ship. */
const PAVING: Partial<Record<Theme, Drawn>> = { town: 'cobbles', garden: 'trodden', works: 'paved', pans: 'raked', mine: 'hewn', chapel: 'inlay', tower: 'round', rig: 'plate', stage: 'plate' };

export const floor = (s: Shapes, theme: Theme, x: number, y: number, random: Random, color: number, sunk: boolean, drawn: Drawn = 'sand'): void => {
  const top = sunk ? -0.05 : 0;
  if (theme === 'pier') {
    for (let i = 0; i < 4; i++) s.box(color, 0.98, 0.09, 0.225, { at: [x + random.range(-0.012, 0.012), top - 0.045 + random.range(-0.012, 0), y - 0.375 + i * 0.25], shade: 0.5, drawn: 'grain' });
    s.box(0x3a2d23, 0.12, 0.7, 0.12, { at: [x - 0.36, -0.42, y] });
    return;
  }
  if (theme === 'deck') {
    // Narrow planks from bow to stern, tarred between, on a red hull.
    for (let i = 0; i < 5; i++) s.box(color, 0.186, 0.09, 1, { at: [x - 0.4 + i * 0.2, top - 0.045 + random.range(-0.008, 0), y], shade: 0.4, drawn: 'grain' });
    s.box(0x7e2a24, 1, 0.5, 1, { at: [x, -0.36, y], shade: 0.5 });
    return;
  }
  if (theme === 'ebb') {
    // Wet sand, with the ripples the water left.
    s.box(color, 1, 0.4, 1, { at: [x, top - 0.2 + random.range(-0.008, 0), y], shade: 0.5, drawn });
    if (sunk) return;
    if (random.chance(0.14)) shell(s, x + random.range(-0.3, 0.3), y + random.range(-0.3, 0.3), random);
    return;
  }
  if (isIron(theme)) {
    s.box(color, 0.97, 0.12, 0.97, { at: [x, top - 0.06, y], shade: 0.4, drawn: PAVING[theme] }).box(0x3d484e, 0.97, 0.16, 0.12, { at: [x, -0.18, y] });
    if (!isShip(theme)) {
      if ((x + y) % 3 === 0) s.tube(0x4a565c, 0.1, 0.1, 1.2, 7, { at: [x, -0.7, y] });
      return;
    }
    for (const [dx, dy] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]] as const) s.box(0x8d9ca3, 0.05, 0.02, 0.05, { at: [x + dx, top + 0.005, y + dy], shade: 0 });
    if (!sunk && random.chance(0.35)) for (let i = 0; i < 4; i++) s.box(0x3d484e, 0.5, 0.012, 0.035, { at: [x, top + 0.004, y - 0.18 + i * 0.12], shade: 0 });
    s.box(0xa3321f, 1, 0.5, 1, { at: [x, -0.45, y], shade: 0.5 });
    return;
  }
  s.box(color, 0.97, 0.4, 0.97, { at: [x, top - 0.2 + random.range(-0.018, 0), y], shade: 0.6, drawn: PAVING[theme] });
  // From the gate to the door of the cottage, between the ponds and the beds.
  if (theme === 'garden' && x === 3 && !sunk) return steps(s, x, y, random);
  if (sunk || !random.chance(theme === 'mine' ? 0.2 : 0.14)) return;
  // Crystals that lie about look like the ones that hurt, so where salt is made it lies in small heaps.
  if (theme === 'pans') s.ball(0xe4ebe6, 0.15, 2, { at: [x + random.range(-0.3, 0.3), 0, y + random.range(-0.3, 0.3)], size: [1.2, 0.4, 0.9], rough: 0.012, shade: 0.2 });
  if (theme === 'mine') s.crystals(PALETTES[theme].trim, 3, 0.08, 0.1, [x + random.range(-0.35, 0.35), -0.02, y + random.range(-0.35, 0.35)]);
};

/** Rails of the salt wagons, from one end of the mine to the other. Here and there a piece is missing. They lie flat, below the marks on the cells. */
export const track = (s: Shapes, battle: Battle, x: number, y: number, random: Random): void => {
  if (x !== [1, 5, 2][viewFor('mine', battle) % 3] || ['brine', 'exit'].includes(terrain(battle, { x, y })) || random.chance(0.2)) return;
  for (const dy of [-0.34, 0, 0.34]) s.box(0x5a4632, 0.62, 0.02, 0.12, { at: [x + random.range(-0.02, 0.02), 0.002, y + dy], turn: [0, random.range(-0.06, 0.06), 0], shade: 0 });
  for (const side of [-0.2, 0.2]) s.box(0x9aa4a8, 0.045, 0.03, 1, { at: [x + side, 0.013, y], shade: 0 });
};

/** The keel and the frames of the ship the board lies in. Between the cells, and flat, below the marks. */
export const frames = (s: Shapes, battle: Battle, x: number, y: number): void => {
  if (['brine', 'exit'].includes(terrain(battle, { x, y }))) return;
  if (x === (battle.w - 1) / 2) s.box(0x5a4030, 0.3, 0.02, 1, { at: [x, 0.004, y], shade: 0, drawn: 'grain' });
  if (y > 0 && terrain(battle, { x, y: y - 1 }) !== 'water') s.box(0x5a4030, 1, 0.026, 0.13, { at: [x, 0.006, y - 0.5], shade: 0 });
};

/** A boiler that stands on bricks: rivets, a dome, a fire behind its door and a pipe. Lying ones looked like treasure chests. */
const boiler = (s: Shapes, x: number, y: number, random: Random, h: number): void => {
  const copper = random.pick([0xb8653a, 0x4d8586, 0x9c7540]);
  const [r, high] = [0.4, h * 0.95 + 0.06];
  s.box(0x7d4a38, 0.98, 0.14, 0.96, { at: [x, 0.07, y], shade: 0.4, drawn: 'bricks' });
  s.tube(copper, r, r, high, 14, { at: [x, 0.14 + high / 2, y], shade: 0.4 });
  for (const at of [0.12, 0.92]) s.tube(SOOT, r + 0.02, r + 0.02, 0.06, 14, { at: [x, 0.14 + high * at, y], shade: 0.2 });
  s.ball(copper, r * 0.97, 2, { at: [x, 0.14 + high, y], size: [1, 0.36, 1] });
  // The fire is out in some of them.
  const burns = random.chance(0.6);
  s.box(SOOT, 0.34, Math.min(0.26, high * 0.6), 0.06, { at: [x, 0.16 + high * 0.42, y + r - 0.01], shade: 0 }).box(burns ? 0xffa23c : 0x2b2622, 0.22, Math.min(0.12, high * 0.32), 0.07, { at: [x, 0.15 + high * 0.4, y + r], shade: 0, glow: burns ? 1.7 : 1 });
  if (random.chance(0.5)) s.tube(SOOT, 0.09, 0.09, 0.3, 8, { at: [x - 0.12, 0.3 + high, y - 0.08] }).tube(BRASS, 0.12, 0.12, 0.05, 8, { at: [x - 0.12, 0.45 + high, y - 0.08] });
  else s.tube(0xf2ead6, 0.12, 0.12, 0.05, 10, { at: [x, 0.32 + high, y + 0.06], turn: [0.6, 0, 0], shade: 0 }).box(0xb7472e, 0.02, 0.03, 0.1, { at: [x, 0.35 + high, y + 0.08], turn: [0.6, 0.6, 0], shade: 0 });
};

/** A bin of planks, full of salt, with a rake in some of them. */
const bin = (s: Shapes, color: number, x: number, y: number, random: Random, h: number): void => {
  const high = h * 0.72;
  s.box(color, 0.9, high, 0.86, { at: [x, high / 2, y], shade: 0.4, drawn: 'boards' });
  for (const dx of [-0.42, 0.42]) for (const dy of [-0.4, 0.4]) s.box(0x5a4026, 0.1, high + 0.06, 0.1, { at: [x + dx, high / 2 + 0.03, y + dy] });
  s.ball(0xe4ebe6, 0.4, 2, { at: [x, high - 0.03, y], size: [1, 0.55, 0.95], rough: 0.02, shade: 0.2 });
  if (random.chance(0.4)) s.tube(0x6d4a2c, 0.025, 0.025, 0.3, 6, { at: [x + 0.14, high + 0.2, y], turn: [0, 0, -0.9], thin: true });
};

/** Boulders that lean on each other and fill a cell. */
const boulders = (s: Shapes, color: number, x: number, y: number, high: number, random: Random): void => {
  const side = random.chance(0.5) ? 1 : -1;
  s.ball(color, 0.5, 2, { at: [x - side * 0.08, high * 0.34, y - 0.04], size: [0.98, high * 1.32, 0.94], turn: [0, random.range(0, 3), 0], rough: 0.032, shade: 0.5, drawn: 'rock' });
  s.ball(color, 0.3, 2, { at: [x + side * 0.27, high * 0.2, y + 0.22], size: [0.95, high * 1.2, 0.85], turn: [0, random.range(0, 3), 0], rough: 0.024, shade: 0.5, drawn: 'rock' });
  s.ball(color, 0.2, 2, { at: [x - side * 0.34, high * 0.14, y + 0.3], size: [1, 0.8, 0.8], turn: [0, random.range(0, 3), 0], rough: 0.03, shade: 0.45, drawn: 'rock' });
};

/** What is left of masts and frames, in a heap. No casks: those on the board blow up. */
const timbers = (s: Shapes, color: number, x: number, y: number, high: number, random: Random): void => {
  const side = random.chance(0.5) ? 1 : -1;
  s.box(color, 0.94, 0.17, 0.2, { at: [x, 0.09, y + 0.28], turn: [0, side * 0.09, 0], drawn: 'grain' }).box(color, 0.94, 0.17, 0.2, { at: [x, 0.09, y - 0.26], turn: [0, side * -0.12, 0], drawn: 'grain' });
  s.box(color, 0.2, 0.17, 0.94, { at: [x - side * 0.24, 0.24, y], turn: [0, side * 0.12, 0], drawn: 'grain' });
  // The stump of a mast, broken off, with an iron band and a rope around it.
  s.tube(0x7a5638, 0.17, 0.2, high * 0.8, 9, { at: [x + side * 0.17, 0.1 + high * 0.4, y - 0.02], turn: [0.06, 0, side * -0.12], shade: 0.4, drawn: 'boards' }).cone(0xb08a5c, 0.16, 0.2, 5, { at: [x + side * (0.17 + high * 0.09), 0.1 + high * 0.86, y - 0.04], turn: [0.2, 0.4, side * -0.3], shade: 0.1 });
  s.tube(IRON, 0.2, 0.2, 0.06, 9, { at: [x + side * 0.2, 0.1 + high * 0.6, y - 0.02], turn: [0.06, 0, side * -0.12], shade: 0 }).ring(0xb9a06c, 0.24, 0.05, { at: [x + side * 0.16, 0.36, y], turn: [Math.PI / 2, 0, 0] });
};

/** A stone of the channel wall, with a white band and a ring to make fast to. */
const pillar = (s: Shapes, color: number, x: number, y: number, high: number): void => {
  s.box(0x6a6a74, 0.96, 0.16, 0.94, { at: [x, 0.08, y], shade: 0.4, drawn: 'blocks' });
  s.taper(color, 0.72, high, 0.7, 0.8, { at: [x, 0.16 + high / 2, y], shade: 0.4, drawn: 'blocks' }).taper(0xe9e4d4, 0.7, high * 0.3, 0.68, 0.94, { at: [x, 0.16 + high * 0.6, y], shade: 0.15 });
  s.box(0x50525e, 0.7, 0.09, 0.68, { at: [x, 0.19 + high, y] }).ring(0xc9973f, 0.09, 0.025, { at: [x, 0.16 + high * 0.24, y + 0.35] });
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
  if (isShip(theme)) {
    const roof = theme === 'deck' ? 0x2f6b74 : 0xf0ead8;
    // A hatch where somebody has to be seen behind it, a cabin where not.
    if (front || hides) {
      s.box(color, 0.92, 0.24, 0.92, { at: [x, 0.12, y], shade: 0.35 }).box(roof, 0.98, 0.07, 0.98, { at: [x, 0.27, y], drawn: 'boards' });
      for (const dx of [-0.3, 0.3]) s.box(0xc9a25a, 0.05, 0.03, 0.9, { at: [x + dx, 0.32, y], shade: 0 });
      return;
    }
    s.box(color, 0.98, 0.62, 0.94, { at: [x, 0.31, y], shade: 0.3, drawn: 'boards' }).box(roof, 1.04, 0.08, 1.02, { at: [x, 0.66, y] });
    s.tube(0xc9973f, 0.17, 0.17, 0.05, 12, { at: [x, 0.36, y + 0.48], turn: [Math.PI / 2, 0, 0] }).tube(LAMPLIT, 0.12, 0.12, 0.06, 12, { at: [x, 0.36, y + 0.485], turn: [Math.PI / 2, 0, 0], shade: 0, glow: random.chance(0.6) ? 1.9 : 0.4 });
    return;
  }
  if (theme === 'mine') {
    const high = h + (hides && !front ? 0.1 : 0.25);
    boulders(s, color, x, y, high, random);
    if (random.chance(0.55)) s.crystals(trim, 5, 0.22, 0.4, [x + random.range(-0.15, 0.15), h + 0.1, y]);
    return;
  }
  if (theme === 'works') return boiler(s, x, y, random, h);
  if (theme === 'pans') return bin(s, color, x, y, random, h);
  const { stands } = lookOf(theme, battle);
  if (stands === 'timbers') return timbers(s, PALETTES.ebb.rubble, x, y, front ? 0.42 : 0.62, random);
  if (stands === 'pillars') return pillar(s, 0x8f8b88, x, y, front ? 0.34 : 0.56);
  if (theme === 'ebb') {
    boulders(s, color, x, y, h, random);
    s.ball(0x5d7a5c, 0.26, 2, { at: [x + random.range(-0.08, 0.08), h * 0.92, y - 0.02], size: [1.2, 0.36, 1] });
    if (!front) coral(s, x + random.range(-0.2, 0.2), h, y, random);
    return;
  }
  // Never the same machine twice in a row, nor above one another.
  if (isIron(theme)) return machine(s, (x + (x > 3 ? 1 : 0) + (y + (y > 4 ? 1 : 0)) * 2 + 30) % 3, x, y, h, solid(1, 0));
  if (theme === 'chapel') return turret(s, x, y, random, front ? 0.3 : h, front);
  if (theme === 'tower') {
    // A turret of the gallery, painted like the tower itself.
    s.tube(0xe8e2d2, 0.4, 0.44, h, 12, { at: [x, h / 2, y], shade: 0.4, drawn: 'blocks' }).tube(color, 0.43, 0.445, h * 0.28, 12, { at: [x, h * 0.42, y], shade: 0.2 });
    s.tube(0xe8e2d2, 0.48, 0.48, 0.06, 12, { at: [x, h + 0.02, y], shade: 0.1 }).tube(0x2b2f3d, 0.33, 0.35, 0.07, 12, { at: [x, h + 0.08, y], shade: 0 });
    // Red and white like a parasol was too much of a parasol: a dome in four parts, with a ledge around it.
    s.ball(color, 0.34, 2, { at: [x, h + 0.11, y], size: [1, 0.8, 1], shade: 0.3 }).ball(BRASS, 0.07, 1, { at: [x, h + 0.42, y] });
    for (const turn of [0, Math.PI / 2]) s.ring(0xe8e2d2, 0.335, 0.02, { at: [x, h + 0.11, y], turn: [0, turn + Math.PI / 4, 0], size: [1, 0.82, 1] });
    return;
  }
  const outside = x < 0 || y < 0 || x >= battle.w || y >= battle.h;
  if (theme === 'garden') return outside ? tree(s, x, y, random) : plant(s, x, y, front ? 0.42 : hides ? 0.54 : 0.76, !front && !hides, Random.for(x, y, 41));
  if (outside) return house(s, x, y, random, { w: 0.96, d: 0.92, h: 0.46, top: 0.4, roof: random.pick(ROOFS), plaster: random.pick(PLASTER), upper: true, chimney: random.chance(0.7) });
  // Cells next to each other are one thing. A row across goes before one that leads away from the player.
  const across = solid(-1, 0) || solid(1, 0);
  const joins = (dx: number, dy: number): boolean => solid(dx, dy) && (dx !== 0 || (!solid(dx - 1, dy) && !solid(dx + 1, dy)));
  const [dx, dy] = across ? [1, 0] : [0, 1];
  if (joins(-dx, -dy)) return;
  let long = 1;
  while (joins(dx * long, dy * long)) long++;
  const last = y + dy * (long - 1);
  const low = hides || last >= battle.h - 3;
  const look = Random.for(x, y, 41);
  const [mx, my] = [x + (dx * (long - 1)) / 2, y + (dy * (long - 1)) / 2];
  /** How tall it may be, in a row where people stand behind it. */
  const high = last >= battle.h - 3 ? 0.42 : hides ? 0.54 : 0.76;
  // Mixed so that neighbours differ, two cells away as well.
  if (long === 1) return [handcart, garden, stall, fishCrates][(x * 3 + (x >> 1) + y * 5 + (y >> 1) + (y >> 3) * 2) % 4]!(s, x, y, high, look);
  // A house only where there is room for one and nobody stands behind it. We see its upper floor over the heads of people, not a door for dwarfs.
  if (!low) return house(s, mx, my, look, { w: across ? long - 0.04 : 0.92, d: across ? 0.92 : long - 0.08, h: 0.46, top: 0.4, roof: look.pick(ROOFS), plaster: look.pick(PLASTER), along: !across, upper: true, chimney: look.chance(0.7) });
  if (long < 4 && (x + y) % 2 === 0) return boatOver(s, mx, my, long - 0.08, high, across, look);
  hedge(s, mx, my, long - 0.06, high, across, look);
};

export const rubble = (s: Shapes, theme: Theme, x: number, y: number, random: Random): void => {
  const { rubble, trim } = PALETTES[theme];
  if (theme === 'works' || theme === 'pans') {
    // Sacks of salt that nobody came for. Heaps looked too much like spikes.
    for (const [dx, dy, size, lean] of [[-0.24, -0.16, 1, -0.2], [0.23, -0.18, 0.95, 0.25], [-0.02, 0.16, 0.9, 0.1]] as const) sack(s, rubble, x + dx, 0, y + dy, size, lean);
    s.ball(0xe4ebe6, 0.17, 2, { at: [x + 0.33, 0, y + 0.24], size: [1, 0.5, 0.8], shade: 0.2 });
    return;
  }
  if (isShip(theme)) {
    // Boxes under a net, made fast to the deck.
    s.box(rubble, 0.86, 0.3, 0.62, { at: [x, 0.15, y + 0.02], drawn: 'boards' }).box(0xb98d58, 0.46, 0.26, 0.42, { at: [x - 0.12, 0.43, y - 0.04], turn: [0, 0.14, 0], drawn: 'boards' });
    for (const [dx, high] of [[-0.12, 0.57], [0.29, 0.31]] as const) s.box(0xf0e3bd, 0.085, 0.03, 0.64, { at: [x + dx, high, y], shade: 0 }).box(0xf0e3bd, 0.085, high, 0.03, { at: [x + dx, high / 2, y + 0.335], shade: 0 });
    return;
  }
  if (theme === 'pier') {
    s.ring(0xa58a5c, 0.24, 0.07, { at: [x, 0.07, y], turn: [Math.PI / 2, 0, 0] }).ring(0x94794c, 0.22, 0.07, { at: [x, 0.17, y], turn: [Math.PI / 2, 0, 0] }).box(rubble, 0.2, 0.4, 0.2, { at: [x, 0.2, y] });
    return;
  }
  if (theme === 'chapel') {
    pew(s, x, y, random);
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
  // Broken stones, the big ones below.
  const flip = random.chance(0.5) ? 1 : -1;
  for (const [dx, high, dy, r] of [[-0.24, 0.12, -0.12, 0.21], [0.2, 0.13, -0.14, 0.23], [0.02, 0.12, 0.14, 0.22], [-0.33, 0.07, 0.22, 0.12], [0.34, 0.07, 0.2, 0.13], [0, 0.33, -0.04, 0.17]] as const) {
    s.ball(high > 0.3 ? trim : rubble, r, 1, { at: [x + dx * flip, high, y + dy], size: [1.1, 0.8, 1], turn: [random.range(-0.3, 0.3), random.range(0, 3), 0], rough: r * 0.16, shade: 0.45, drawn: 'rock' });
  }
};

/** Beyond the edge: the sea with whatever lies in it, or dark ground with whatever the place is known for. */
/** A low rail where the board ends at the open sea: nobody can be pushed over it. Where the water is part of the board there is none. */
export const rail = (s: Shapes, battle: Battle, theme: Theme, x: number, y: number): void => {
  if (PALETTES[theme].around !== 'sea' || terrain(battle, { x, y }) === 'wall') return;
  const [beam, post] = theme === 'deck' ? [0xb23a2c, 0xece2cb] : theme === 'lightship' ? [0xf0ead8, 0xc8402f] : isIron(theme) ? [0xc7952f, 0x5b4a3c] : theme === 'tower' || theme === 'chapel' ? [0x8a8fa3, 0x5f6478] : [0x6d4a2c, 0x4a321e];
  for (const [dx, dy, over] of [[-1, 0, x === 0], [1, 0, x === battle.w - 1], [0, -1, y === 0], [0, 1, y === battle.h - 1]] as const) {
    // At the way out it is open.
    if (!over || (dy && terrain(battle, { x, y }) === 'exit')) continue;
    const [px, py] = [x + dx * 0.53, y + dy * 0.53];
    s.box(beam, dx ? 0.09 : 1.06, 0.07, dx ? 1.06 : 0.09, { at: [px, 0.15, py], thin: true });
    for (const side of [-0.5, 0.5]) s.box(post, 0.1, 0.24, 0.1, { at: [dx ? px : x + side, 0.03, dx ? y + side : py], thin: true });
  }
};

export const surroundings = (ground: Shapes, tall: Shapes, battle: Battle, theme: Theme): void => {
  const palette = lookOf(theme, battle);
  const random = Random.for(battle.w, battle.h, 5);
  const taken = landmarks(tall, theme, battle);
  // No sea comes up there, so the ponds stay as they are.
  if (theme === 'garden') pond(tall, battle, Random.for(battle.w, battle.h, 7));
  const outside = (x: number, y: number): boolean => x < 0 || y < 0 || x >= battle.w || y >= battle.h;
  for (let y = -5; y < battle.h + 4; y++) {
    for (let x = -5; x < battle.w + 5; x++) {
      if (!outside(x, y) || palette.under?.(x, y, battle)) continue;
      const gap = Math.max(-x, x - battle.w + 1, -y, y - battle.h + 1);
      const free = !taken.some((one) => Math.abs(one.x - x) < 1 && Math.abs(one.y - y) < 1);
      if (palette.around === 'land') {
        // The bed of the sea and grass are all one, paved ground is not.
        const grass = theme === 'town' || theme === 'garden';
        if (theme === 'ebb' || theme === 'stage' || grass) ground.box(palette.ground, 1, 0.5, 1, { at: [x, -0.28 - gap * 0.02, y], shade: 0.5, drawn: grass ? 'grass' : 'sand' });
        else ground.taper(palette.ground, 1.04, 0.5, 1.04, 0.94, { at: [x, -0.3 - gap * 0.03 + random.range(-0.05, 0.03), y], rough: 0.03, shade: 0.5, drawn: PAVING[theme] });
        if (random.chance(0.13)) {
          if (free && (theme === 'ebb' || theme === 'stage')) kelp(tall, x, y, random, 0.5);
          else if (free) tall.crystals(palette.trim, 4, 0.2, 0.4, [x, -0.08, y]);
        // Nothing tall in front of the board, or it would cover the first row.
        } else if (gap > 1 && y < battle.h && random.chance(theme === 'stage' ? 0.07 : 0.22) && free) wall(tall, theme, x, y, random, battle);
      } else if (gap > 1 && !isShip(theme) && random.chance(0.13)) {
        if (!free) continue;
        tall.ball(0x39464a, 0.42, 1, { at: [x, -0.4, y], size: [1.1, 0.7, 1], rough: 0.08 });
        if (random.chance(0.5)) tall.crystals(0xb9cfd0, 4, 0.2, 0.4, [x, -0.2, y]);
      } else if (!isShip(theme) && gap === 1 && y > -2 && y < battle.h && (x === -1 || x === battle.w) && y % 3 === 1) {
        tall.tube(isIron(theme) ? 0x8f4a2c : 0x4a3a2c, 0.09, 0.1, 0.95, 7, { at: [x + (x < 0 ? 0.35 : -0.35), -0.1, y] }).tube(0xdfe8e6, 0.1, 0.1, 0.06, 7, { at: [x + (x < 0 ? 0.35 : -0.35), 0.38, y] });
      }
    }
  }
};
