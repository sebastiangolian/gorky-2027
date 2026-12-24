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
  head: (s: Shapes) => void;
  back?: (s: Shapes) => void;
  tool: (s: Shapes) => void;
  off?: (s: Shapes) => void;
}

const BRASS = 0xc9973f;
const STEEL = 0x8d9ca3;
const WOOD = 0x7a5232;

const eyes = (s: Shapes, y = 0.17, z = 0.155): void => {
  s.box(0x14181c, 0.035, 0.05, 0.02, { at: [-0.065, y, z], shade: 0 }).box(0x14181c, 0.035, 0.05, 0.02, { at: [0.065, y, z], shade: 0 });
};

const LOOKS: Record<CrewKind, Look> = {
  // A yellow oilskin, a dark plait and a flat cap.
  mara: {
    coat: 0xe0a526, coatDark: 0xa87414, trousers: 0x2c3f4c, boots: 0x1c2226, skin: 0xc98f68, wide: 1, tall: 1, skirt: 0.2,
    head: (s) => {
      s.ball(0xc98f68, 0.165, 1, { at: [0, 0.16, 0], size: [1, 1.08, 0.98], shade: 0.2 });
      s.ball(0x2a1b16, 0.178, 1, { at: [0, 0.2, -0.035], size: [1.02, 0.95, 0.95] });
      s.tube(0x22384a, 0.19, 0.175, 0.08, 9, { at: [0, 0.31, -0.01] }).box(0x182833, 0.22, 0.025, 0.12, { at: [0, 0.28, 0.17], turn: [0.2, 0, 0] });
      s.box(BRASS, 0.05, 0.04, 0.02, { at: [0, 0.315, 0.175] });
      for (let i = 0; i < 4; i++) s.ball(0x2a1b16, 0.055 - i * 0.007, 0, { at: [0.02, 0.07 - i * 0.075, -0.17 - i * 0.005] });
      eyes(s);
    },
    back: (s) => s.tube(WOOD, 0.018, 0.018, 0.95, 5, { at: [0.02, 0.2, -0.17], turn: [0, 0, 0.6] }).cone(STEEL, 0.045, 0.14, 4, { at: [-0.27, 0.6, -0.17], turn: [0, 0, 0.6] }),
    tool: (s) => {
      s.box(0x39444a, 0.07, 0.09, 0.42, { at: [0, 0, 0.14] }).box(WOOD, 0.06, 0.12, 0.13, { at: [0, -0.03, -0.09] });
      s.tube(STEEL, 0.016, 0.016, 0.42, 5, { at: [0, 0.06, 0.32], turn: [Math.PI / 2, 0, 0] }).cone(STEEL, 0.05, 0.13, 4, { at: [0, 0.06, 0.57], turn: [Math.PI / 2, 0, 0] });
    },
  },
  // A big man in a blue-green boiler suit, welding mask pushed up.
  rook: {
    coat: 0x2f7f86, coatDark: 0x205a61, trousers: 0x28656c, boots: 0x2b2320, skin: 0x5b3a28, wide: 1.28, tall: 1.06, skirt: 0.04,
    head: (s) => {
      s.ball(0x5b3a28, 0.165, 1, { at: [0, 0.15, 0], size: [1.02, 1.05, 0.98], shade: 0.2 });
      s.ball(0x17110e, 0.13, 1, { at: [0, 0.055, 0.07], size: [1.15, 0.75, 0.85] });
      s.ring(0x4c3b2a, 0.17, 0.018, { at: [0, 0.22, 0], turn: [Math.PI / 2, 0, 0] });
      s.box(0x4a5359, 0.27, 0.2, 0.07, { at: [0, 0.36, 0.1], turn: [-0.95, 0, 0] }).box(0x0e1a1c, 0.18, 0.05, 0.03, { at: [0, 0.39, 0.13], turn: [-0.95, 0, 0] });
      eyes(s, 0.18);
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
    coat: 0xc9502c, coatDark: 0x8d3219, trousers: 0xb4431f, boots: 0x23292d, skin: 0xe3b492, wide: 0.88, tall: 0.96, skirt: 0.02,
    head: (s) => {
      s.ball(0xe3b492, 0.16, 1, { at: [0, 0.17, 0], size: [0.98, 1.08, 0.98], shade: 0.2 });
      s.ball(0x6b2114, 0.172, 1, { at: [0, 0.225, -0.03], size: [1.05, 0.88, 1.02], rough: 0.02 });
      s.box(0x6b2114, 0.17, 0.07, 0.05, { at: [-0.05, 0.27, 0.135], turn: [0.1, 0, 0.25] });
      s.ring(BRASS, 0.15, 0.035, { at: [0, 0.0, 0], turn: [Math.PI / 2, 0, 0] });
      eyes(s, 0.175, 0.15);
    },
    back: (s) => s.tube(BRASS, 0.09, 0.09, 0.32, 8, { at: [0, 0.2, -0.18] }).ball(BRASS, 0.09, 1, { at: [0, 0.36, -0.18] }).box(0x3a2a20, 0.26, 0.04, 0.04, { at: [0, 0.22, -0.1] }),
    tool: (s) => s.tube(0x2b2320, 0.025, 0.025, 0.12, 6, { at: [0, 0, 0.02], turn: [Math.PI / 2, 0, 0] }).box(BRASS, 0.09, 0.025, 0.02, { at: [0, 0, 0.09] }).taper(0xc4d2d6, 0.05, 0.27, 0.018, 0.2, { at: [0, 0, 0.23], turn: [Math.PI / 2, 0, 0] }),
    off: (s) => s.tube(0xd8442c, 0.028, 0.028, 0.2, 6, { at: [0, 0, 0.08], turn: [Math.PI / 2, 0, 0] }).tube(0xefe3cf, 0.03, 0.03, 0.04, 6, { at: [0, 0, 0.19], turn: [Math.PI / 2, 0, 0] }),
  },
  // An old man in a long navy coat with a white beard and a mirror on a pole.
  hessel: {
    coat: 0x2f3f63, coatDark: 0x1f2a45, trousers: 0x23293a, boots: 0x1a1b20, skin: 0xd2a585, wide: 1.04, tall: 1, skirt: 0.27,
    head: (s) => {
      s.ball(0xd2a585, 0.16, 1, { at: [0, 0.16, 0], size: [1, 1.05, 0.98], shade: 0.2 });
      s.ball(0xe9e6dc, 0.14, 1, { at: [0, 0.055, 0.075], size: [1.1, 1.15, 0.75], rough: 0.012 });
      s.ball(0xe9e6dc, 0.168, 1, { at: [0, 0.17, -0.05], size: [1.02, 0.85, 0.9] });
      s.ball(0x55657a, 0.17, 1, { at: [0, 0.27, -0.01], size: [1.02, 0.7, 1.02] }).tube(0x414f63, 0.18, 0.18, 0.055, 9, { at: [0, 0.235, 0] });
      eyes(s, 0.17);
    },
    tool: (s) => {
      s.tube(WOOD, 0.02, 0.024, 1.05, 6, { at: [0, 0.12, 0.02] }).ring(BRASS, 0.16, 0.025, { at: [0, 0.74, 0.02] });
      s.tube(0xd9f0f2, 0.15, 0.15, 0.025, 12, { at: [0, 0.74, 0.02], turn: [Math.PI / 2, 0, 0], shade: 0 });
    },
  },
};

export const crewFigure = (kind: CrewKind): Figure => {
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
  const head = rig.part(look.head, [0, 0.41, 0.01], chest);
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

  return rig.done(1.12 * look.tall, ({ time, walk, stride, action, k }) => {
    const breath = Math.sin(time * 2.1) * (1 - walk);
    const swing = Math.sin(stride * 7.5) * walk;
    hips.position.y = 0.36 + Math.abs(Math.cos(stride * 7.5)) * 0.045 * walk + breath * 0.006;
    legs[0].rotation.x = swing * 0.85;
    legs[1].rotation.x = -swing * 0.85;
    chest.rotation.set(0.05 + walk * 0.14, swing * 0.12, 0);
    chest.scale.y = 1 + breath * 0.012;
    head.rotation.set(-0.04 - walk * 0.1, Math.sin(time * 0.6) * 0.18 * (1 - walk), 0);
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
  });
};
