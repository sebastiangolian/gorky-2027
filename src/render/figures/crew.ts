import type { Group } from 'three';
import type { CrewKind } from '../../game/kinds';
import type { Shapes } from '../shapes';
import { blow, bump, Rig, type Figure } from './figure';

interface Look {
  coat: number;
  coatDark: number;
  trousers: number;
  boots: number;
  skin: number;
  wide: number;
  tall: number;
  /** Length of the coat below the belt. */
  skirt: number;
  head: (s: Shapes, look: Expression) => void;
  back?: (s: Shapes) => void;
  tool: (s: Shapes) => void;
  off?: (s: Shapes) => void;
}

const BRASS = 0xc9973f;
const STEEL = 0x8d9ca3;
const WOOD = 0x7a5232;

const LINE = 0x15131a;

/** The eyes shut for a moment, or the mouth open in the middle of a word or a blow. */
export type Expression = 'still' | 'blink' | 'talk';

interface Face {
  skin: number;
  /** Darker skin: lips, the shadow under the nose. */
  lip: number;
  brow: number;
  iris: number;
  /** Height of the eyes and how far forward the face is. */
  y?: number;
  z?: number;
  /** Lean of the brows: above 0 looks determined, below 0 looks kind. */
  frown?: number;
  thick?: number;
  nose?: readonly [number, number, number];
  mouth?: number;
}

/** Large eyes, brows, a nose and a mouth. Each part gets its own ink line, so the face reads from afar. */
const face = (s: Shapes, { skin, lip, brow, iris, y = 0.18, z = 0.145, frown = 0.2, thick = 0.02, nose = [0.032, 0.04, 0.045], mouth = 0.07 }: Face, look: Expression): void => {
  for (const side of [-1, 1]) {
    const x = side * 0.06;
    // Dark behind white: the line around the eye.
    s.ball(LINE, 0.045, 2, { at: [x, y, z - 0.016], size: [1, 1.14, 0.6], shade: 0 });
    s.ball(0xfbf6e8, 0.038, 2, { at: [x, y - 0.002, z - 0.006], size: [0.95, 1.1, 0.6], shade: 0 });
    s.ball(iris, 0.021, 1, { at: [x - side * 0.007, y - 0.006, z + 0.013], size: [1, 1.15, 0.5], shade: 0 });
    s.ball(LINE, 0.012, 1, { at: [x - side * 0.008, y - 0.006, z + 0.021], size: [1, 1.15, 0.5], shade: 0 });
    // The upper lid takes the stare out of it.
    if (look === 'blink') s.ball(skin, 0.043, 2, { at: [x, y - 0.002, z + 0.004], size: [1.04, 1.12, 0.66], shade: 0 }).box(LINE, 0.066, 0.008, 0.012, { at: [x, y - 0.018, z + 0.032], turn: [0, side * 0.35, 0], shade: 0 });
    s.ball(skin, 0.043, 2, { at: [x, y + 0.026, z - 0.003], size: [1.02, 0.5, 0.66], turn: [0, 0, side * frown * 0.7], shade: 0 });
    s.box(brow, 0.082, thick, 0.026, { at: [x, y + 0.055, z + 0.014], turn: [0, side * 0.3, side * frown], shade: 0 });
    s.ball(skin, 0.036, 1, { at: [side * 0.163, y - 0.02, 0], size: [0.5, 1, 0.8], shade: 0 });
  }
  const [wide, high, deep] = nose;
  s.ball(LINE, 1, 2, { at: [0, y - 0.05, z + 0.006], size: [wide + 0.006, high + 0.006, deep * 0.8], shade: 0 });
  s.ball(skin, 1, 2, { at: [0, y - 0.047, z + 0.02], size: [wide, high, deep], shade: 0 });
  // The ink around it is the line of the mouth.
  if (mouth > 0 && look === 'talk') s.ball(lip, 1, 2, { at: [0.002, y - 0.116, z - 0.02], size: [mouth * 0.46, 0.026, 0.026], shade: 0 }).ball(0x3a1218, 1, 2, { at: [0.002, y - 0.117, z - 0.01], size: [mouth * 0.34, 0.017, 0.022], shade: 0 });
  else if (mouth > 0) s.box(lip, mouth, 0.012, 0.02, { at: [0.004, y - 0.112, z - 0.009], turn: [0.25, 0, 0.09], shade: 0 });
};

const LOOKS: Record<CrewKind, Look> = {
  // A yellow oilskin, a dark plait and a flat cap.
  mara: {
    coat: 0xf2b52a, coatDark: 0xb9781a, trousers: 0x2c3f4c, boots: 0x1c2226, skin: 0xd49a70, wide: 1, tall: 1, skirt: 0.2,
    head: (s, look) => {
      s.ball(0xd49a70, 0.165, 3, { at: [0, 0.16, 0], size: [1, 1.08, 0.98], shade: 0.2 });
      s.ball(0x3a231b, 0.178, 1, { at: [0, 0.2, -0.035], size: [1.02, 0.95, 0.95] });
      s.tube(0x22384a, 0.19, 0.175, 0.08, 9, { at: [0, 0.31, -0.01] }).box(0x182833, 0.22, 0.025, 0.12, { at: [0, 0.28, 0.17], turn: [0.2, 0, 0] });
      s.box(BRASS, 0.05, 0.04, 0.02, { at: [0, 0.315, 0.175] });
      for (let i = 0; i < 4; i++) s.ball(0x3a231b, 0.058 - i * 0.007, 1, { at: [0.02, 0.07 - i * 0.075, -0.17 - i * 0.005] });
      // A streak of hair that never stays under the cap.
      s.ball(0x3a231b, 0.05, 1, { at: [-0.13, 0.2, 0.09], size: [0.6, 1.5, 0.7], turn: [0, 0, -0.2] });
      face(s, { skin: 0xd49a70, lip: 0x8c3b34, brow: 0x2a1710, iris: 0x3f7a58, frown: 0.28, nose: [0.026, 0.042, 0.044] }, look);
    },
    back: (s) => s.tube(WOOD, 0.018, 0.018, 0.95, 5, { at: [0.02, 0.14, -0.17], turn: [0, 0, 1] }).cone(STEEL, 0.045, 0.14, 4, { at: [-0.42, 0.42, -0.17], turn: [0, 0, 1] }),
    tool: (s) => {
      s.box(0x39444a, 0.07, 0.09, 0.42, { at: [0, 0, 0.14] }).box(WOOD, 0.06, 0.12, 0.13, { at: [0, -0.03, -0.09] });
      s.tube(STEEL, 0.016, 0.016, 0.42, 5, { at: [0, 0.06, 0.32], turn: [Math.PI / 2, 0, 0] }).cone(STEEL, 0.05, 0.13, 4, { at: [0, 0.06, 0.57], turn: [Math.PI / 2, 0, 0] });
    },
  },
  // A big man in a blue-green boiler suit, welding mask pushed up.
  rook: {
    coat: 0x2f959c, coatDark: 0x1f666e, trousers: 0x2a747b, boots: 0x2b2320, skin: 0x7a4c33, wide: 1.28, tall: 1.06, skirt: 0.04,
    head: (s, look) => {
      s.ball(0x7a4c33, 0.165, 3, { at: [0, 0.15, 0], size: [1.02, 1.05, 0.98], shade: 0.2 });
      s.ball(0x17110e, 0.13, 1, { at: [0, 0.055, 0.07], size: [1.15, 0.75, 0.85] });
      s.ring(0x4c3b2a, 0.165, 0.016, { at: [0, 0.27, 0], turn: [Math.PI / 2, 0, 0] });
      s.box(0x4a5359, 0.27, 0.2, 0.07, { at: [0, 0.36, 0.1], turn: [-0.95, 0, 0] }).box(0x0e1a1c, 0.18, 0.05, 0.03, { at: [0, 0.39, 0.13], turn: [-0.95, 0, 0] });
      face(s, { skin: 0x7a4c33, lip: 0x4b221c, brow: 0x130d0b, iris: 0x7a4a20, y: 0.185, frown: 0.12, thick: 0.03, nose: [0.05, 0.042, 0.048], mouth: 0 }, look);
      // A moustache, and a gap for a smile.
      s.box(0x1d1512, 0.13, 0.03, 0.04, { at: [0, 0.112, 0.17] });
      if (look === 'talk') s.ball(0x4b1a1c, 1, 2, { at: [0.004, 0.078, 0.168], size: [0.036, 0.024, 0.022], shade: 0 }).box(0xf4ead8, 0.048, 0.01, 0.014, { at: [0.004, 0.092, 0.186], shade: 0 });
      else s.box(0xf4ead8, 0.055, 0.014, 0.02, { at: [0.004, 0.087, 0.182], shade: 0 });
    },
    back: (s) => {
      s.tube(0xb7472e, 0.085, 0.085, 0.34, 8, { at: [-0.09, 0.2, -0.2] }).tube(0x4d6b78, 0.085, 0.085, 0.34, 8, { at: [0.09, 0.2, -0.2] });
      s.tube(BRASS, 0.03, 0.03, 0.06, 6, { at: [-0.09, 0.4, -0.2] }).tube(BRASS, 0.03, 0.03, 0.06, 6, { at: [0.09, 0.4, -0.2] });
    },
    tool: (s) => {
      s.box(0xb7472e, 0.1, 0.13, 0.26, { at: [0, 0.01, 0.1] }).tube(STEEL, 0.04, 0.045, 0.2, 7, { at: [0, 0.02, 0.32], turn: [Math.PI / 2, 0, 0] });
      s.tube(BRASS, 0.055, 0.055, 0.12, 7, { at: [0, 0.12, 0.08], turn: [Math.PI / 2, 0, 0] });
    },
  },
  // A slim diver: orange suit, brass collar, short red hair.
  juno: {
    coat: 0xe05a2f, coatDark: 0x9c3719, trousers: 0xc94c24, boots: 0x23292d, skin: 0xf0c09c, wide: 0.88, tall: 0.96, skirt: 0.02,
    head: (s, look) => {
      s.ball(0xf0c09c, 0.16, 3, { at: [0, 0.17, 0], size: [0.98, 1.08, 0.98], shade: 0.2 });
      s.ball(0x9c3018, 0.172, 1, { at: [0, 0.225, -0.03], size: [1.05, 0.88, 1.02], rough: 0.02 });
      s.box(0x9c3018, 0.17, 0.07, 0.05, { at: [-0.05, 0.27, 0.135], turn: [0.1, 0, 0.25] });
      s.ring(BRASS, 0.15, 0.035, { at: [0, 0.0, 0], turn: [Math.PI / 2, 0, 0] });
      face(s, { skin: 0xf0c09c, lip: 0xb5483f, brow: 0x7a2616, iris: 0x2f7fa6, y: 0.178, z: 0.142, frown: -0.1, thick: 0.016, nose: [0.022, 0.032, 0.036], mouth: 0.06 }, look);
    },
    back: (s) => s.tube(BRASS, 0.09, 0.09, 0.32, 8, { at: [0, 0.2, -0.18] }).ball(BRASS, 0.09, 1, { at: [0, 0.36, -0.18] }).box(0x3a2a20, 0.26, 0.04, 0.04, { at: [0, 0.22, -0.1] }),
    tool: (s) => s.tube(0x2b2320, 0.025, 0.025, 0.12, 6, { at: [0, 0, 0.02], turn: [Math.PI / 2, 0, 0] }).box(BRASS, 0.09, 0.025, 0.02, { at: [0, 0, 0.09] }).taper(0xc4d2d6, 0.05, 0.27, 0.018, 0.2, { at: [0, 0, 0.23], turn: [Math.PI / 2, 0, 0] }),
    off: (s) => s.tube(0xd8442c, 0.028, 0.028, 0.2, 6, { at: [0, 0, 0.08], turn: [Math.PI / 2, 0, 0] }).tube(0xefe3cf, 0.03, 0.03, 0.04, 6, { at: [0, 0, 0.19], turn: [Math.PI / 2, 0, 0] }),
  },
  // A stout woman in a green cardigan and an apron, glasses, grey bun, and a strap full of weights.
  edda: {
    coat: 0x3f8a56, coatDark: 0x2a5d3c, trousers: 0x6b4a3a, boots: 0x2a2320, skin: 0xe2ab88, wide: 1.16, tall: 0.94, skirt: 0.24,
    head: (s, look) => {
      s.ball(0xe2ab88, 0.165, 3, { at: [0, 0.16, 0], size: [1.05, 1.04, 0.98], shade: 0.2 });
      s.ball(0xa9a4a0, 0.176, 1, { at: [0, 0.21, -0.04], size: [1.06, 0.92, 0.98] }).ball(0xa9a4a0, 0.085, 1, { at: [0, 0.4, -0.05] }).ring(0xb5483f, 0.062, 0.018, { at: [0, 0.35, -0.05], turn: [Math.PI / 2, 0, 0] });
      for (const side of [-1, 1]) s.ball(0xa9a4a0, 0.07, 1, { at: [side * 0.13, 0.25, 0.07], size: [0.8, 0.7, 0.8] });
      face(s, { skin: 0xe2ab88, lip: 0xa0443c, brow: 0x6f6a66, iris: 0x6a5a34, y: 0.178, frown: -0.04, thick: 0.018, nose: [0.03, 0.034, 0.042], mouth: 0.075 }, look);
      for (const side of [-1, 1]) s.ring(BRASS, 0.05, 0.007, { at: [side * 0.062, 0.176, 0.178], turn: [0, side * 0.22, 0] });
      s.box(BRASS, 0.03, 0.01, 0.01, { at: [0, 0.182, 0.19], shade: 0 });
    },
    back: (s) => {
      // The apron, and a pencil that is always there when somebody owes something.
      s.taper(0xeadfc6, 0.27, 0.3, 0.02, 0.8, { at: [0, 0.16, 0.115], shade: 0.15 }).box(0xb5483f, 0.1, 0.13, 0.03, { at: [0.06, 0.13, 0.13], turn: [0, 0, 0.1] });
      s.tube(0x7a5232, 0.03, 0.03, 0.44, 6, { at: [0, 0.2, -0.13], turn: [0, 0, 0.8] });
    },
    tool: (s) => s.tube(0x4a5359, 0.02, 0.02, 0.14, 5, { at: [0, -0.02, 0.02] }).tube(BRASS, 0.055, 0.085, 0.13, 8, { at: [0, -0.15, 0.02] }).ring(BRASS, 0.035, 0.013, { at: [0, -0.06, 0.02] }),
    off: (s) => s.ring(0xc9a86a, 0.09, 0.022, { at: [0, -0.06, 0.03], turn: [0, 0.4, 0] }).ring(0xb3925a, 0.075, 0.02, { at: [0.02, -0.07, 0.05], turn: [0, 0.6, 0] }),
  },
  // A boy in a striped jersey and his father's cap, with a watch he is very careful with.
  tam: {
    coat: 0xe8e0cc, coatDark: 0x34598a, trousers: 0x6a5138, boots: 0x3a2a20, skin: 0xf0c3a0, wide: 0.84, tall: 0.78, skirt: 0.02,
    head: (s, look) => {
      s.ball(0xf0c3a0, 0.17, 3, { at: [0, 0.17, 0], size: [1.02, 1.04, 0.98], shade: 0.2 });
      s.ball(0xd9a441, 0.176, 1, { at: [0, 0.215, -0.035], size: [1.04, 0.9, 1], rough: 0.02 });
      for (const side of [-1, 1]) s.ball(0xd9a441, 0.05, 1, { at: [side * 0.13, 0.255, 0.09], size: [1, 0.8, 0.7], turn: [0, 0, side * 0.5] });
      s.tube(0x22384a, 0.215, 0.195, 0.09, 10, { at: [0.015, 0.33, -0.02], turn: [0.04, 0, -0.14] }).box(0x182833, 0.24, 0.025, 0.13, { at: [0.01, 0.3, 0.17], turn: [0.24, 0, -0.14] });
      face(s, { skin: 0xf0c3a0, lip: 0xb5533f, brow: 0x9c6f22, iris: 0x4a7a4a, y: 0.18, z: 0.15, frown: -0.2, thick: 0.017, nose: [0.024, 0.026, 0.034], mouth: 0.06 }, look);
      for (const side of [-1, 1]) for (const dx of [0, 0.022]) s.ball(0xc9835c, 0.007, 1, { at: [side * (0.07 + dx), 0.128 + dx * 0.3, 0.152 - dx * 0.4], shade: 0 });
    },
    back: (s) => {
      for (const y of [0.09, 0.19, 0.29]) s.box(0x34598a, 0.268, 0.045, 0.224, { at: [0, y, 0], shade: 0 });
      s.box(0x8a5f38, 0.2, 0.17, 0.08, { at: [0, 0.18, -0.14] }).box(0x6a4528, 0.21, 0.05, 0.09, { at: [0, 0.25, -0.14] });
    },
    tool: (s) => s.tube(WOOD, 0.016, 0.02, 0.16, 6, { at: [0, 0.03, 0.02] }).tube(WOOD, 0.012, 0.012, 0.12, 5, { at: [-0.04, 0.15, 0.02], turn: [0, 0, 0.5] }).tube(WOOD, 0.012, 0.012, 0.12, 5, { at: [0.04, 0.15, 0.02], turn: [0, 0, -0.5] }),
    off: (s) => s.tube(BRASS, 0.05, 0.05, 0.02, 12, { at: [0, -0.02, 0.06], turn: [Math.PI / 2, 0, 0] }).tube(0xf4ead8, 0.04, 0.04, 0.024, 12, { at: [0, -0.02, 0.06], turn: [Math.PI / 2, 0, 0], shade: 0 }),
  },
  // An old man in a long navy coat with a white beard and a mirror on a pole.
  hessel: {
    coat: 0x3d5590, coatDark: 0x283a68, trousers: 0x2e3850, boots: 0x1a1b20, skin: 0xdcae8c, wide: 1.04, tall: 1, skirt: 0.27,
    head: (s, look) => {
      s.ball(0xdcae8c, 0.16, 3, { at: [0, 0.16, 0], size: [1, 1.05, 0.98], shade: 0.2 });
      s.ball(0xe9e6dc, 0.14, 1, { at: [0, 0.055, 0.075], size: [1.1, 1.15, 0.75], rough: 0.012 });
      s.ball(0xe9e6dc, 0.168, 1, { at: [0, 0.17, -0.05], size: [1.02, 0.85, 0.9] });
      s.ball(0x55657a, 0.17, 1, { at: [0, 0.27, -0.01], size: [1.02, 0.7, 1.02] }).tube(0x414f63, 0.18, 0.18, 0.055, 9, { at: [0, 0.235, 0] });
      face(s, { skin: 0xdcae8c, lip: 0x7b3b33, brow: 0xf4f1e8, iris: 0x4f6f8c, y: 0.178, frown: -0.22, thick: 0.034, nose: [0.042, 0.05, 0.056], mouth: 0 }, look);
      for (const side of [-1, 1]) s.ball(0xf4f1e8, 0.05, 1, { at: [side * 0.045, 0.098, 0.155], size: [1.25, 0.55, 0.6], turn: [0, 0, side * -0.35], shade: 0 });
      if (look === 'talk') s.ball(0x4b1a1c, 1, 2, { at: [0, 0.066, 0.168], size: [0.034, 0.024, 0.024], shade: 0 });
    },
    tool: (s) => {
      s.tube(WOOD, 0.02, 0.024, 1.05, 6, { at: [0, 0.12, 0.02] }).ring(BRASS, 0.16, 0.025, { at: [0, 0.74, 0.02] });
      s.tube(0xd9f0f2, 0.15, 0.15, 0.025, 12, { at: [0, 0.74, 0.02], turn: [Math.PI / 2, 0, 0], shade: 0 });
    },
  },
};

/** With an expression the face keeps it, for pictures. Without one it follows what the person does. */
export const crewFigure = (kind: CrewKind, expression?: Expression): Figure => {
  const look = LOOKS[kind];
  const rig = new Rig(kind);
  const { wide } = look;
  const hips = rig.part((s) => s.box(look.coatDark, 0.25 * wide, 0.1, 0.18), [0, 0.36, 0]);
  const leg = (side: number): Group =>
    rig.part((s) => {
      s.taper(look.trousers, 0.115, 0.24, 0.13, 1.1, { at: [0, -0.12, 0] });
      s.box(look.boots, 0.125, 0.12, 0.2, { at: [0, -0.29, 0.03] });
    }, [0.075 * side * wide, 0, 0], hips);
  const legs = [leg(-1), leg(1)] as const;
  if (look.skirt > 0.1) {
    rig.part((s) => s.taper(look.coat, 0.36 * wide, look.skirt, 0.29, 0.78, { at: [0, -look.skirt / 2 + 0.05, -0.01], shade: 0.5 }), [0, 0, 0], hips);
  }
  const chest = rig.part((s) => {
    s.taper(look.coat, 0.3 * wide, 0.36, 0.21, 1.08, { at: [0, 0.18, 0] });
    s.box(look.coatDark, 0.31 * wide, 0.05, 0.225, { at: [0, 0.02, 0] }).box(BRASS, 0.05, 0.045, 0.02, { at: [0, 0.02, 0.115], shade: 0 });
    s.box(look.coatDark, 0.03, 0.28, 0.02, { at: [0, 0.18, 0.112] });
    s.taper(look.coatDark, 0.22 * wide, 0.07, 0.19, 0.8, { at: [0, 0.385, 0] });
    look.back?.(s);
    // The lantern on the belt.
    s.tube(BRASS, 0.035, 0.045, 0.03, 6, { at: [-0.19 * wide, 0.06, 0.08] }).tube(0xffd98a, 0.036, 0.036, 0.07, 6, { at: [-0.19 * wide, 0.01, 0.08], shade: 0 }).tube(BRASS, 0.045, 0.045, 0.02, 6, { at: [-0.19 * wide, -0.03, 0.08] });
  }, [0, 0.05, 0], hips);
  // One head for every expression. Only one of them is seen.
  const head = rig.part(() => undefined, [0, 0.41, 0.01], chest);
  const faces = { still: rig.part((s) => look.head(s, 'still'), [0, 0, 0], head), blink: rig.part((s) => look.head(s, 'blink'), [0, 0, 0], head), talk: rig.part((s) => look.head(s, 'talk'), [0, 0, 0], head) };
  const wear = (which: Expression): void => {
    for (const name of ['still', 'blink', 'talk'] as const) faces[name].visible = name === which;
  };
  // Drawn people have large heads. On a phone it is the face that tells them apart.
  head.scale.setScalar(1.3);
  const arm = (side: number, holds?: (s: Shapes) => void): { arm: Group; hand: Group } => {
    const joint = rig.part((s) => {
      s.taper(look.coat, 0.105, 0.21, 0.115, 1.15, { at: [0, -0.09, 0] });
    }, [0.19 * side * wide, 0.32, 0], chest);
    const hand = rig.part((s) => {
      s.box(look.coat, 0.09, 0.1, 0.16, { at: [0, 0, 0.05] }).box(look.skin, 0.075, 0.08, 0.07, { at: [0, 0, 0.16], shade: 0.1 });
    }, [0, -0.19, 0.01], joint);
    if (holds) rig.part(holds, [0, 0.01, 0.18], hand);
    return { arm: joint, hand };
  };
  const right = arm(1, look.tool);
  const left = arm(-1, look.off);
  rig.body.scale.setScalar(look.tall);

  return rig.done(1.2 * look.tall, ({ time, walk, stride, action, k, look: up = 0 }) => {
    const effort = action !== 'idle' && action !== 'hurt' && k > 0.12 && k < 0.8;
    wear(expression ?? (action === 'hurt' && k < 0.8 ? 'blink' : effort ? 'talk' : time % 3.9 < 0.13 ? 'blink' : 'still'));
    const breath = Math.sin(time * 2.1) * (1 - walk);
    const swing = Math.sin(stride * 7.5) * walk;
    hips.position.y = 0.36 + Math.abs(Math.cos(stride * 7.5)) * 0.045 * walk + breath * 0.006;
    legs[0].rotation.x = swing * 0.85;
    legs[1].rotation.x = -swing * 0.85;
    chest.rotation.set(0.05 + walk * 0.14, swing * 0.12, 0);
    chest.scale.y = 1 + breath * 0.012;
    head.rotation.set(-0.04 - walk * 0.1 - up * 0.5, Math.sin(time * 0.6) * 0.18 * (1 - walk), 0);
    right.arm.rotation.set(-0.35 - swing * 0.5, 0, 0.1);
    left.arm.rotation.set(-0.2 + swing * 0.7, 0, -0.12);
    right.hand.rotation.set(0, 0, 0);
    rig.body.position.set(0, 0, 0);
    rig.body.rotation.set(0, 0, 0);
    if (action === 'strike') {
      const b = blow(k);
      right.arm.rotation.x = -0.7 - b * 1.1;
      chest.rotation.y = -b * 0.55;
      chest.rotation.x = 0.05 + b * 0.28;
      rig.body.position.z = Math.max(0, b) * 0.3;
      legs[1].rotation.x = -b * 0.6;
      legs[0].rotation.x = b * 0.4;
    } else if (action === 'shoot') {
      const kick = k > 0.35 ? Math.exp(-(k - 0.35) * 9) : 0;
      const aim = Math.min(1, k / 0.25) * Math.min(1, (1 - k) / 0.2);
      right.arm.rotation.x = -0.35 - aim * 1.2 - kick * 0.45;
      left.arm.rotation.x = -0.2 - aim * 1.15;
      left.arm.rotation.z = 0.35 * aim;
      chest.rotation.x = 0.05 - kick * 0.25;
      rig.body.position.z = -kick * 0.12;
    } else if (action === 'throw') {
      const b = blow(k);
      left.arm.rotation.x = -1.2 - b * 1.7;
      chest.rotation.y = b * 0.5;
      chest.rotation.x = b * 0.25;
    } else if (action === 'raise') {
      const up = bump(k);
      right.arm.rotation.x = -0.35 - up * 1.5;
      left.arm.rotation.x = -0.2 - up * 1.6;
      hips.position.y += up * 0.05;
      head.rotation.x = -up * 0.3;
    } else if (action === 'hurt') {
      const back = Math.exp(-k * 4) * Math.sin(Math.min(1, k * 5) * Math.PI * 0.5);
      chest.rotation.x = -back * 0.65;
      head.rotation.x = -back * 0.5;
      rig.body.position.z = -back * 0.16;
      left.arm.rotation.z = -0.12 - back * 0.8;
      right.arm.rotation.z = 0.1 + back * 0.8;
    }
  }, 1.6 * look.tall + (kind === 'rook' ? 0.06 : 0));
};
