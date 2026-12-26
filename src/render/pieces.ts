import type { Random } from '../core/random';
import type { Shapes } from './shapes';

/** Small things and houses that stand both on the board and around it. */

export const SOOT = 0x343b40;
export const LAMPLIGHT = 0xffc46a;

/** A shell or a starfish. */
export const shell = (s: Shapes, x: number, y: number, random: Random): void => {
  if (random.chance(0.5)) for (let i = 0; i < 5; i++) s.box(0xd9705a, 0.05, 0.03, 0.12, { at: [x + Math.sin(i * 1.257) * 0.06, 0.015, y + Math.cos(i * 1.257) * 0.06], turn: [0, i * 1.257, 0], shade: 0.1, thin: true });
  else s.ball(0xe8d9c4, 0.07, 1, { at: [x, 0.02, y], size: [1.1, 0.6, 1], shade: 0.4 });
};

export const kelp = (s: Shapes, x: number, y: number, random: Random, high: number): void => {
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + random.range(0, 1);
    const tall = high * random.range(0.6, 1);
    s.taper(random.pick([0x4f7f4a, 0x67904a, 0x3d6a4c]), 0.13, tall, 0.04, 0.25, { at: [x + Math.cos(a) * 0.17, tall / 2 - 0.04, y + Math.sin(a) * 0.17], turn: [Math.sin(a) * 0.4, a, -Math.cos(a) * 0.4], shade: 0.5, thin: true });
  }
};

export const ROOFS = [0x9c4a3a, 0x3f6f78, 0x7a5a78, 0x5c6f52] as const;
export const PLASTER = [0xb06a4c, 0xc7a678, 0x7f9a98, 0xa8877a] as const;

export interface House {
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
  /** On the board, where people stand beside it: small windows close under the eaves and in the roof, and no door. */
  upper?: boolean;
}

/** A house with a tiled roof. Its front looks at the player. */
export const house = (s: Shapes, x: number, y: number, random: Random, { w, d, h, top, roof, plaster, along = false, windows = true, chimney = false, upper = false }: House): void => {
  s.box(plaster, w, h, d, { at: [x, h / 2, y], shade: 0.45, drawn: 'bricks' });
  const turn: readonly [number, number, number] = [0, along ? Math.PI / 2 : 0, 0];
  const [long, deep] = along ? [d, w] : [w, d];
  s.roof(roof, long + 0.1, top, deep + 0.16, { at: [x, h + top / 2 - 0.01, y], turn, shade: 0.3, drawn: 'tiles' });
  s.box(SOOT, long + 0.14, 0.05, 0.07, { at: [x, h + top, y], turn });
  if (chimney) {
    const cx = x + w * random.pick([-0.28, 0.28]);
    s.box(0x7c5a4c, 0.17, top + 0.16, 0.17, { at: [cx, h + top * 0.5 + 0.12, y - d * 0.16], drawn: 'bricks' }).box(SOOT, 0.21, 0.04, 0.21, { at: [cx, h + top + 0.21, y - d * 0.16] });
  }
  if (upper) {
    const pane = (at: number, high: number, front: number, wide = 0.13): void => {
      const lit = random.chance(0.4);
      s.box(0xe3d8c0, wide + 0.06, 0.18, 0.04, { at: [at, high, front], shade: 0 });
      for (const side of [-1, 1]) s.box(lit ? LAMPLIGHT : 0x25404a, wide / 2 - 0.01, 0.12, 0.05, { at: [at + (side * wide) / 4, high, front + 0.006], shade: 0, glow: lit ? 2.2 : 1, thin: true });
    };
    const many = Math.max(1, Math.round(w / 0.42));
    for (let i = 0; i < many; i++) pane(x - w / 2 + ((i + 0.5) * w) / many, h * 0.68, y + d / 2);
    if (along) return pane(x, h + top * 0.32, y + d / 2 + 0.03, 0.16);
    // A window in the roof, with a small roof of its own.
    const at = x + w * random.pick([-0.22, 0.05, 0.24]);
    s.box(plaster, 0.3, 0.2, 0.3, { at: [at, h + top * 0.42, y + d * 0.24], shade: 0.2 }).roof(roof, 0.4, 0.13, 0.38, { at: [at, h + top * 0.42 + 0.155, y + d * 0.24], turn: [0, Math.PI / 2, 0], shade: 0.2 });
    return pane(at, h + top * 0.42, y + d * 0.24 + 0.15, 0.15);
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
