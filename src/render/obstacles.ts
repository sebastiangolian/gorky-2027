import type { Random } from '../core/random';
import { kelp, SOOT } from './pieces';
import type { Shapes } from './shapes';
import { PALETTES } from './themes';

/** What stands in the way on the board. All of it fills its cell, so that nobody looks for a way through, and stays below the heads of whoever is behind it. */

const WOOD = 0x8a5f38;
const PALE = 0xb98a57;
const STEEL = 0x8d9ca3;
const SALT = 0xe4ebe6;

/** A sack of salt that stands, with its neck tied and the ends of the cloth above it. */
export const sack = (s: Shapes, color: number, x: number, low: number, y: number, size = 1, lean = 0): void => {
  s.ball(color, 0.24 * size, 2, { at: [x, low + 0.2 * size, y], size: [1, 0.92, 0.88], rough: 0.012, shade: 0.45 });
  s.tube(0x7a4a34, 0.07 * size, 0.09 * size, 0.06 * size, 7, { at: [x + lean * 0.3, low + 0.41 * size, y], shade: 0 }).tube(color, 0.1 * size, 0.06 * size, 0.09 * size, 7, { at: [x + lean * 0.4, low + 0.48 * size, y], turn: [0.2, 0, -lean], shade: 0, thin: true });
};

/** Things of a small town. `high` is how tall they may be. */
type Thing = (s: Shapes, x: number, y: number, high: number, random: Random) => void;

export const handcart: Thing = (s, x, y, high, random) => {
  const bed = high * 0.46;
  const side = random.chance(0.5) ? 1 : -1;
  s.box(SOOT, 0.6, bed, 0.5, { at: [x, bed / 2, y], shade: 0 });
  s.box(WOOD, 0.8, 0.07, 0.62, { at: [x - side * 0.05, bed, y], drawn: 'grain' });
  for (const dy of [-0.29, 0.29]) {
    s.box(PALE, 0.8, 0.13, 0.05, { at: [x - side * 0.05, bed + 0.08, y + dy] });
    // The shafts lie on the ground in front of the cart.
    s.box(WOOD, 0.3, 0.05, 0.05, { at: [x + side * 0.4, bed * 0.62, y + dy], turn: [0, 0, -side * 0.7] });
  }
  for (const dy of [-0.37, 0.37]) {
    s.ring(0x5d3f26, 0.2, 0.035, { at: [x - side * 0.08, 0.22, y + dy] }).tube(PALE, 0.055, 0.055, 0.1, 7, { at: [x - side * 0.08, 0.22, y + dy], turn: [Math.PI / 2, 0, 0] });
    for (const turn of [0.4, 0.4 + Math.PI / 3, 0.4 + (Math.PI * 2) / 3]) s.box(PALE, 0.37, 0.035, 0.03, { at: [x - side * 0.08, 0.22, y + dy], turn: [0, 0, turn], thin: true });
  }
  const load = bed + 0.03;
  const size = Math.min(0.95, (high - load + 0.12) / 0.5);
  sack(s, 0xd8c9a4, x - side * 0.27, load, y - 0.06, size, -0.15);
  sack(s, 0xb9a477, x + side * 0.17, load, y - 0.1, size * 0.95, 0.1);
  sack(s, 0xe8dec2, x - side * 0.05, load, y + 0.1, size * 0.85, 0.2);
};

/** A bed behind a low wall of stones: cabbages, or roses for whoever has time for them. */
export const garden: Thing = (s, x, y, high, random) => {
  const wall = high * 0.55;
  s.box(0x9a9c92, 0.94, wall, 0.94, { at: [x, wall / 2, y], shade: 0.45, drawn: 'blocks' });
  for (const side of [-0.43, 0.43]) s.box(0xc2c2b2, 1, 0.07, 0.14, { at: [x, wall + 0.03, y + side] }).box(0xc2c2b2, 0.14, 0.07, 0.72, { at: [x + side, wall + 0.03, y] });
  s.box(0x4a3a2c, 0.72, 0.03, 0.72, { at: [x, wall + 0.01, y], shade: 0 });
  const roses = random.chance(0.5);
  for (const [dx, dy] of [[-0.18, -0.17], [0.18, -0.18], [-0.17, 0.17], [0.19, 0.16]] as const) {
    const tall = high - wall;
    s.ball(random.pick([0x5f8a4a, 0x4f7a48, 0x729a52]), 0.2, 2, { at: [x + dx, wall + tall * 0.42, y + dy], size: [1, Math.min(1.1, tall * 2.8), 1], rough: 0.022, shade: 0.45 });
    if (roses) for (const [rx, ry] of [[-0.05, 0.05], [0.09, -0.02]] as const) s.ball(0xd9705a, 0.05, 1, { at: [x + dx + rx, wall + tall * 0.42 + Math.min(1.1, tall * 2.8) * 0.18, y + dy + ry] });
  }
};

/** A stall with a striped roof that slopes to the front, and what nobody has bought. */
export const stall: Thing = (s, x, y, high, random) => {
  const cloth = random.pick([0xb0412f, 0x3f6f78, 0xc7952f]);
  const counter = high * 0.5;
  s.box(WOOD, 0.94, counter, 0.84, { at: [x, counter / 2, y + 0.04], shade: 0.45, drawn: 'boards' }).box(PALE, 0.98, 0.05, 0.3, { at: [x, counter, y + 0.34], drawn: 'grain' });
  for (const side of [-0.43, 0.43]) s.box(0x5d3f26, 0.05, high, 0.05, { at: [x + side, high / 2, y + 0.12] });
  for (let i = 0; i < 6; i++) s.box(i % 2 ? 0xeee2c8 : cloth, 0.168, 0.05, 0.62, { at: [x - 0.42 + i * 0.168, high - 0.05, y - 0.15], turn: [0.24, 0, 0], shade: 0.1 }).box(i % 2 ? 0xeee2c8 : cloth, 0.168, 0.09, 0.03, { at: [x - 0.42 + i * 0.168, high - 0.15, y + 0.155], shade: 0.1 });
  for (let i = 0; i < 4; i++) s.ball([0xd9772e, 0x7f9a4a, 0xd8c27a, 0xd9772e][i]!, 0.07, 1, { at: [x - 0.33 + i * 0.22, counter + 0.06, y + 0.38], size: [1.35, 1.2, 1.2] });
};

const fish = (s: Shapes, x: number, high: number, y: number, turn: number): void => {
  s.ball(0x9fc0c8, 0.065, 1, { at: [x, high, y], size: [2, 0.7, 0.95], turn: [0, turn, 0], shade: 0.5 });
  s.cone(0x6f98a4, 0.055, 0.09, 4, { at: [x - Math.cos(turn) * 0.15, high, y + Math.sin(turn) * 0.15], turn: [0, turn, -Math.PI / 2], shade: 0 });
};

/** Crates from the last boat that came home, with fish on ice. */
export const fishCrates: Thing = (s, x, y, high, random) => {
  const side = random.chance(0.5) ? 1 : -1;
  const one = high * 0.48;
  const crate = (cx: number, low: number, cy: number, w: number, d: number, turn: number): void => {
    s.box(PALE, w, one, d, { at: [cx, low + one / 2, cy], turn: [0, turn, 0], shade: 0.45, drawn: 'boards' }).box(SALT, w - 0.09, 0.03, d - 0.09, { at: [cx, low + one + 0.005, cy], turn: [0, turn, 0], shade: 0 });
  };
  crate(x - side * 0.22, 0, y, 0.5, 0.9, 0);
  crate(x + side * 0.26, 0, y + 0.03, 0.42, 0.84, 0.06);
  crate(x - side * 0.1, one, y - 0.16, 0.66, 0.5, side * 0.14);
  for (const [dx, dy, turn] of [[-0.18, -0.02, 1.2], [0, 0, 1.5], [0.17, 0.01, 1.8]] as const) fish(s, x - side * 0.1 + dx, one * 2 + 0.04, y - 0.16 + dy, turn);
  for (const dy of [0.2, 0.33]) fish(s, x + side * 0.26, one + 0.04, y + dy, 0.1);
  fish(s, x - side * 0.24, one + 0.04, y + 0.27, -0.2);
};

/** A fishing boat that was turned over for the winter: as long as the wall it stands for. */
export const boatOver = (s: Shapes, x: number, y: number, long: number, high: number, across: boolean, random: Random): void => {
  const turn = across ? 0 : Math.PI / 2;
  const color = random.pick([0x3f7a80, 0xb7563a, 0x5c6f8f]);
  const at = (along: number, up: number, side = 0): [number, number, number] => (across ? [x + along, up, y + side] : [x + side, up, y - along]);
  // Two logs, so that she does not lie in the wet.
  for (const along of [-long * 0.3, long * 0.26]) s.box(0x5d3f26, 0.12, 0.12, 0.92, { at: at(along, 0.06), turn: [0, turn, 0] });
  s.hull(color, long, high - 0.12, 0.86, { at: at(0, high / 2 + 0.05), turn: across ? [Math.PI, 0, 0] : [Math.PI, Math.PI / 2, 0], shade: -0.35, drawn: 'boards' });
  s.box(0xeadfc8, long * 0.8, 0.05, 0.07, { at: at(-long * 0.05, high + 0.01), turn: [0, turn, 0] });
  // An oar leans on her.
  s.box(PALE, long * 0.55, 0.035, 0.045, { at: at(-long * 0.1, high * 0.55, 0.42), turn: [0, turn, 0.12] }).box(PALE, 0.22, 0.03, 0.12, { at: at(long * 0.2, high * 0.55 + 0.05, 0.43), turn: [0, turn, 0.12] });
};

/** A dry stone wall with a hedge behind it. */
export const hedge = (s: Shapes, x: number, y: number, long: number, high: number, across: boolean, random: Random): void => {
  const wall = high * 0.62;
  const at = (along: number, up: number, side: number): [number, number, number] => (across ? [x + along, up, y + side] : [x + side, up, y + along]);
  const box = (color: number, l: number, h: number, d: number, place: [number, number, number], drawn?: 'blocks'): void => { s.box(color, across ? l : d, h, across ? d : l, { at: place, shade: 0.45, ...(drawn ? { drawn } : {}) }); };
  box(0x9a9c92, long, wall, 0.9, at(0, wall / 2, 0), 'blocks');
  const many = Math.round(long / 0.32);
  for (let i = 0; i < many; i++) {
    const along = ((i + 0.5) / many - 0.5) * long;
    // Cap stones, no two of the same size.
    box(0xc2c2b2, long / many - 0.02, random.range(0.06, 0.1), 0.22, at(along, wall + 0.03, 0.35));
    s.ball(random.pick([0x5f8a4a, 0x4f7a48, 0x729a52]), 0.23, 2, { at: at(along, wall + (high - wall) * 0.35, -0.12), size: [1, (high - wall) * 3, 1.25], rough: 0.024, shade: 0.45 });
    if (random.chance(0.4)) s.ball(0xeadfc8, 0.05, 1, { at: at(along + 0.05, high + 0.02, -0.02) });
  }
};

/** Machines of the company: a pump, a set of pipes, a transformer. Round and red is what blows up, so they are neither. */
export const machine = (s: Shapes, kind: number, x: number, y: number, h: number, joined: boolean): void => {
  const { wall: BODY, trim: YELLOW } = PALETTES.rig;
  const DARK = 0x35606a;
  s.box(0x3d484e, 0.98, 0.1, 0.98, { at: [x, 0.05, y] });
  if (joined) s.tube(STEEL, 0.07, 0.07, 0.5, 7, { at: [x + 0.5, 0.17, y + 0.2], turn: [0, 0, Math.PI / 2] });
  if (kind === 0) {
    // The pump: a round housing with a flange, a neck to the front and a hand wheel.
    const body = h * 0.72;
    s.tube(BODY, 0.35, 0.38, body, 12, { at: [x, 0.1 + body / 2, y - 0.04], shade: 0.45 }).tube(DARK, 0.43, 0.43, 0.07, 12, { at: [x, 0.1 + body, y - 0.04] });
    s.ball(BODY, 0.27, 2, { at: [x, 0.12 + body, y - 0.04], size: [1, 0.62, 1] }).tube(STEEL, 0.07, 0.09, 0.14, 8, { at: [x, 0.33 + body, y - 0.04] }).tube(DARK, 0.11, 0.11, 0.05, 8, { at: [x, 0.41 + body, y - 0.04] });
    for (let i = 0; i < 8; i++) s.box(YELLOW, 0.05, 0.03, 0.05, { at: [x + Math.cos(i * 0.785 + 0.39) * 0.375, 0.145 + body, y - 0.04 + Math.sin(i * 0.785 + 0.39) * 0.375], shade: 0, thin: true });
    // The wheel stands on the neck and is turned to the player.
    const [wheel, front, tilt] = [0.1 + body * 0.72, y + 0.42, 0.6];
    s.tube(STEEL, 0.05, 0.05, 0.16, 6, { at: [x, wheel - 0.02, front - 0.07], turn: [Math.PI / 2 - tilt, 0, 0] }).ring(0xd4553a, 0.17, 0.03, { at: [x, wheel, front], turn: [-tilt, 0, 0] }).ball(YELLOW, 0.05, 1, { at: [x, wheel, front] });
    for (const turn of [Math.PI / 6, Math.PI / 2, (Math.PI * 5) / 6]) s.box(0xd4553a, 0.33, 0.03, 0.025, { at: [x, wheel, front], turn: [-tilt, 0, turn], thin: true });
    return;
  }
  if (kind === 1) {
    // Three pipes side by side: up at the back, over, and down again before the player.
    [[-0.31, h * 0.86, STEEL], [0, h + 0.1, BODY], [0.31, h * 0.86, STEEL]].forEach(([dx, top, color]) => {
      const [back, front] = [y - 0.3, y + 0.24];
      s.tube(color!, 0.115, 0.115, top!, 8, { at: [x + dx!, 0.1 + top! / 2, front], shade: 0.5 }).tube(color!, 0.115, 0.115, front - back, 8, { at: [x + dx!, 0.1 + top!, (back + front) / 2], turn: [Math.PI / 2, 0, 0], shade: 0.3 });
      s.tube(color!, 0.115, 0.115, top!, 8, { at: [x + dx!, 0.1 + top! / 2, back], shade: 0.5 });
      for (const end of [back, front]) s.ball(color!, 0.07, 1, { at: [x + dx!, 0.1 + top!, end], size: [1.64, 1.64, 1.64], shade: 0 });
      s.tube(DARK, 0.155, 0.155, 0.06, 8, { at: [x + dx!, 0.17, front] }).tube(YELLOW, 0.145, 0.145, 0.07, 8, { at: [x + dx!, 0.1 + top!, y - 0.04], turn: [Math.PI / 2, 0, 0], shade: 0.1 });
    });
    return;
  }
  // The transformer: ribs that cool it, a sign nobody needs to have read, and three insulators.
  const body = h * 0.82;
  s.box(DARK, 0.72, body, 0.58, { at: [x, 0.1 + body / 2, y - 0.03], shade: 0.4 }).box(BODY, 0.84, 0.07, 0.72, { at: [x, 0.12 + body, y - 0.03] });
  for (const dx of [-0.33, -0.2, 0.2, 0.33]) s.box(BODY, 0.06, body * 0.8, 0.14, { at: [x + dx, 0.1 + body * 0.45, y + 0.32], shade: 0.4 });
  for (const dy of [-0.22, -0.03, 0.16]) s.box(BODY, 0.96, body * 0.8, 0.06, { at: [x, 0.1 + body * 0.45, y + dy], shade: 0.4 });
  s.box(YELLOW, 0.27, Math.min(0.26, body * 0.8), 0.04, { at: [x, 0.1 + body * 0.52, y + 0.35], shade: 0 });
  for (const [dx, up] of [[0.02, 0.045], [-0.02, -0.045]] as const) s.box(SOOT, 0.045, 0.11, 0.02, { at: [x + dx, 0.1 + body * 0.52 + up, y + 0.375], turn: [0, 0, -0.45], shade: 0, thin: true });
  for (const dx of [-0.26, 0, 0.26]) {
    for (const [up, r] of [[0.05, 0.1], [0.12, 0.085], [0.19, 0.07]] as const) s.tube(0xf0e6d0, r * 0.6, r, 0.07, 8, { at: [x + dx, 0.15 + body + up, y - 0.08], shade: 0.3 });
    s.ball(0xb8653a, 0.05, 1, { at: [x + dx, 0.38 + body, y - 0.08] });
  }
};

/** A corner tower of the chapel. The near ones have lost their tops, so that nobody stands behind a roof. */
export const turret = (s: Shapes, x: number, y: number, random: Random, h: number, front: boolean): void => {
  const [STONE, EDGE, SLATE] = [0x9398b0, 0xc3c9d6, 0x4e5f80];
  s.tube(EDGE, 0.5, 0.52, 0.1, 8, { at: [x, 0.05, y], turn: [0, Math.PI / 8, 0] });
  s.tube(STONE, 0.42, 0.46, h, 8, { at: [x, h / 2, y], turn: [0, Math.PI / 8, 0], shade: 0.45, drawn: 'blocks' });
  s.tube(EDGE, 0.5, 0.46, 0.08, 8, { at: [x, h + 0.02, y], turn: [0, Math.PI / 8, 0] });
  if (front) {
    // One looks into it: dark, with a stone missing in the ring.
    s.tube(0x232838, 0.32, 0.32, 0.03, 8, { at: [x, h + 0.06, y], turn: [0, Math.PI / 8, 0], shade: 0 });
    const gone = random.int(0, 7);
    for (let i = 0; i < 8; i++) if (i !== gone) s.box(i % 2 ? STONE : EDGE, 0.17, i % 2 ? 0.09 : 0.16, 0.24, { at: [x + Math.sin(i * 0.785) * 0.38, h + (i % 2 ? 0.1 : 0.14), y + Math.cos(i * 0.785) * 0.38], turn: [0, i * 0.785 + Math.PI / 2, 0], shade: 0.2 });
    kelp(s, x + 0.1, y + 0.06, random, 0.26);
    return;
  }
  // Lower where somebody stands behind it.
  const spire = h > 0.6 ? 0.56 : 0.42;
  // A pointed window on each side one can see, one with colours in it.
  const color = random.pick([0xe07a4a, 0x59b5b0, 0xd9b04a]);
  for (const [i, turn] of [-Math.PI / 4, 0, Math.PI / 4].entries()) {
    const [n, c] = [Math.sin(turn), Math.cos(turn)];
    const lit = i === 1;
    s.box(0x2b2f3d, 0.2, h * 0.5, 0.04, { at: [x + n * 0.41, h * 0.5, y + c * 0.41], turn: [0, turn, 0], shade: 0 }).box(0x2b2f3d, 0.142, 0.142, 0.04, { at: [x + n * 0.41, h * 0.75, y + c * 0.41], turn: [0, turn, Math.PI / 4], shade: 0 });
    if (lit) s.box(color, 0.12, h * 0.46, 0.05, { at: [x, h * 0.5, y + 0.415], shade: 0, glow: 1.7 }).box(color, 0.085, 0.085, 0.05, { at: [x, h * 0.73, y + 0.415], turn: [0, 0, Math.PI / 4], shade: 0, glow: 1.7 });
  }
  for (let i = 0; i < 4; i++) s.cone(EDGE, 0.06, 0.17, 4, { at: [x + Math.sin(i * 1.571 + 0.785) * 0.44, h + 0.13, y + Math.cos(i * 1.571 + 0.785) * 0.44], thin: true });
  s.cone(SLATE, 0.37, spire, 8, { at: [x, h + 0.05 + spire / 2, y], turn: [0, Math.PI / 8, 0], shade: 0.35, drawn: 'tiles' }).ball(0xd9c27a, 0.06, 1, { at: [x, h + 0.07 + spire, y] });
};

/** A pew with carved ends. The edge of the seat is worn light, so that it is a bench also under red cells. */
export const pew = (s: Shapes, x: number, y: number, random: Random): void => {
  const OAK = PALETTES.chapel.rubble;
  const WORN = 0xb08a62;
  s.box(OAK, 0.8, 0.06, 0.34, { at: [x, 0.24, y + 0.06], drawn: 'grain' }).box(WORN, 0.8, 0.065, 0.07, { at: [x, 0.243, y + 0.24] });
  // The back: a rail on top, and boards with gaps between them.
  s.box(0x4a3426, 0.8, 0.2, 0.03, { at: [x, 0.36, y - 0.19], shade: 0 }).box(WORN, 0.84, 0.06, 0.1, { at: [x, 0.5, y - 0.18] });
  for (const dx of [-0.29, -0.1, 0.1, 0.29]) s.box(OAK, 0.13, 0.2, 0.06, { at: [x + dx, 0.37, y - 0.17], shade: 0.2 });
  for (const side of [-0.42, 0.42]) {
    s.box(WORN, 0.09, 0.36, 0.52, { at: [x + side, 0.18, y + 0.02], shade: 0.5 }).box(WORN, 0.09, 0.26, 0.2, { at: [x + side, 0.46, y - 0.15], shade: 0 });
    s.ball(0xcda677, 0.07, 1, { at: [x + side, 0.63, y - 0.15] });
  }
  // Where one kneels, and a book that somebody left.
  s.box(OAK, 0.74, 0.1, 0.16, { at: [x, 0.05, y + 0.38] });
  if (random.chance(0.5)) s.box(0x8c3b3a, 0.15, 0.05, 0.19, { at: [x + random.range(-0.2, 0.2), 0.295, y + 0.06], turn: [0, random.range(-0.4, 0.4), 0], shade: 0 });
};
