import { FOES, type FoeKind } from '../../game/kinds';
import { BEASTS } from './beasts';
import { blow, bump, type Face, type Figure, type Mood } from './figure';
import { COARSE, onPaper, Puppet, type Pen } from './puppet';

type Eager = Mood & { hit: number; wind: number; hurt: number; face: Face };

/** How creatures are put together and how they move. Lengths are in units of the drawings, y grows upwards. */
interface Creature {
  height: number;
  /** Half of the shadow, in cells. */
  wide: number;
  /** Has drawings from the front and from behind, so it does not lean. */
  round?: boolean;
  /** Leans to where it shoots, not only to where it strikes. */
  dives?: boolean;
  pose: (pen: Pen, mood: Eager) => void;
}

const FAR = 0.76;
const HURT = (k: number): number => Math.exp(-k * 4) * Math.sin(Math.min(1, k * 5) * Math.PI * 0.5);
const { sin, cos, max, abs, PI } = Math;

/** Legs that point away from the middle and walk one after the other. */
const legs = (pen: Pen, places: readonly number[], y: number, { stride, walk, time }: Mood, tint = 1, size = 1): void =>
  places.forEach((x, i) => {
    const side = x < 0 ? -1 : 1;
    const step = stride * 11 + i * 2.2 + (tint < 1 ? PI : 0);
    pen.put('leg', x, y + max(0, cos(step)) * 12 * walk, side * (sin(step) * 0.32 * walk + sin(time * 2 + i) * 0.03), tint, side * size, size);
  });

const CREATURES: Record<FoeKind, Creature> = {
  shuck: {
    height: 160, wide: 0.34, pose: (pen, mood) => {
      const { time, tense, hit, wind, hurt } = mood;
      pen.base(hit * 46 - wind * 14 - hurt * 26, 0, hurt * 0.25);
      legs(pen, [-44, 40], 42, mood, FAR, 0.94);
      pen.put('claw', 54 + hit * 16, 62, 0.35 + tense * 0.25 - hit * 0.5 + wind * 0.5 + sin(time * 4) * 0.08, FAR, 0.94);
      legs(pen, [-56, -24, 50], 31, mood);
      pen.put('body', 0, 60 + sin(time * 3) * 2 + tense * sin(time * 17) * 1.2, -hit * 0.12 + wind * 0.12, 1, 1 + sin(time * 3) * 0.012, 1 - sin(time * 3) * 0.02);
      pen.over(mood.face);
      pen.put('claw', 44 + hit * 24, 32, 0.12 + tense * 0.3 - hit * 0.2 + wind * 0.7 + sin(time * 4 + 1) * 0.08);
    },
  },
  wheeze: {
    height: 246, wide: 0.3, pose: (pen, mood) => {
      const { time, action, k, tense, hurt } = mood;
      const fill = action === 'shoot' ? (k < 0.35 ? k / 0.35 : Math.exp(-(k - 0.35) * 8)) : tense * 0.4;
      const kick = action === 'shoot' && k > 0.35 ? Math.exp(-(k - 0.35) * 7) : 0;
      const breath = sin(time * 2.4) * 0.025 + fill * 0.16 - hurt * 0.16;
      // The snout points where it is going to spit.
      const up = -cos(mood.turn ?? PI / 2);
      const tilt = up * 1.25;
      const neck = (): void => {
        pen.put('neck', -6 + 38 * cos(tilt) + kick * 8, 108 + 36 * sin(tilt), tilt + 0.05 + fill * 0.35 * (1 - abs(up)) - kick * 0.4 * (1 - abs(up)) + sin(time * 1.4) * 0.05);
        pen.over(mood.face);
      };
      pen.base(-18 - kick * 16 - hurt * 22, sin(time * 2.4) * 2, hurt * 0.3);
      legs(pen, [-26, 34], 74, mood, FAR);
      legs(pen, [-38, 18], 64, mood);
      if (up > 0.45) neck();
      pen.put('sac', -6, 122, sin(time * 1.3) * 0.03, 1, 1 + breath, 1 + breath * 0.8);
      if (up <= 0.45) neck();
    },
  },
  drudge: {
    height: 252, wide: 0.38, pose: (pen, mood) => {
      const { time, walk, stride, tense, hit, wind, hurt } = mood;
      const swing = sin(stride * 5) * walk;
      pen.base(hit * 22 - hurt * 14, 0);
      pen.put('leg', 26, 72 + max(0, -swing) * 8, -swing * 0.4, FAR);
      pen.put('leg', -24, 70 + max(0, swing) * 8, swing * 0.4);
      const lean = -0.03 + sin(time * 1.3) * 0.015 - hit * 0.2 + wind * 0.14 + hurt * 0.22 + swing * 0.05;
      const on = (x: number, y: number): readonly [number, number] => [x * cos(lean) - y * sin(lean), 70 + x * sin(lean) + y * cos(lean)];
      pen.put('arm', ...on(64, 106), 0.35 + swing * 0.3 + hit * 0.9 + sin(time * 1.3) * 0.04, FAR);
      pen.put('torso', ...on(0, 0), lean);
      pen.put('head', ...on(16, 122), lean * 0.6 + sin(time * 0.9) * 0.05);
      pen.over(mood.face);
      pen.put('fist', ...on(-62, 102), 0.05 - swing * 0.3 + tense * 0.35 + wind * 3.1 + hit * 1.15);
    },
  },
  wickeater: {
    height: 246, wide: 0.24, pose: (pen, { time, walk, hit, wind, hurt, face }) => {
      const beat = sin(time * 3.2);
      pen.base(hit * 46 - wind * 16 - hurt * 26, 168 + beat * 8 - hit * 40, -walk * 0.2 - hit * 0.3 + hurt * 0.4);
      for (const [i, x] of [-52, -30, -8, 16, 38, 56].entries()) pen.put('strand', x, -20, sin(time * 2.5 + i * 0.9) * 0.16 - walk * 0.35 + hit * 0.8 - (x / 56) * 0.12 + (x / 56) * hurt * 0.5, i % 2 ? 1 : FAR, 1, 1 + beat * 0.06);
      pen.put('bell', 0, 0, 0, 1, 1 + beat * 0.045, 1 - beat * 0.055);
      pen.over(face);
    },
  },
  angler: {
    height: 178, wide: 0.38, dives: true, pose: (pen, mood) => {
      const { time, action, k, tense, hurt } = mood;
      const pull = action === 'shoot' ? bump(k) : 0;
      const open = pull || 0.12 + tense * 0.25 + sin(time * 1.5) * 0.06 + hurt * 0.6;
      pen.base(pull * 16 - hurt * 22 - 4, sin(time * 2) * 2, hurt * 0.22);
      legs(pen, [-40, 34], 42, mood, FAR);
      pen.put('rod', 6, 128, sin(time * 1.7) * 0.07 - pull * 0.5 + hurt * 0.7, 1, 0.9);
      pen.put('jaw', 4, 52, -open * 0.42);
      pen.put('body', 0, 66, open * 0.14);
      pen.over(mood.face);
      legs(pen, [-52, -22], 32, mood);
    },
  },
  gaff: {
    height: 262, wide: 0.28, dives: true, pose: (pen, { time, walk, stride, action, k, tense, hurt, face }) => {
      // It draws its head back like a bow, and lets go.
      const draw = action === 'shoot' ? (k < 0.34 ? k / 0.34 : Math.exp(-(k - 0.34) * 9)) : tense * 0.35;
      const loose = action === 'shoot' && k > 0.34 ? Math.exp(-(k - 0.34) * 6) : 0;
      const swing = sin(stride * 6) * walk;
      const up = sin(time * 1.6) * 2 + abs(cos(stride * 6)) * 6 * walk;
      pen.base(-20 - hurt * 22 + loose * 14, 0, hurt * 0.24, 0.8);
      pen.put('leg', 16, 116, -swing * 0.5, FAR);
      pen.put('leg', -8, 114, swing * 0.5);
      const tilt = 0.06 + draw * 0.12 - loose * 0.24 + sin(time * 1.1) * 0.02;
      pen.put('body', 0, 140 + up, tilt);
      const bow = draw * 0.42 - loose * 0.75 - walk * 0.1 + sin(time * 1.3) * 0.04;
      const [x, y] = [42, 160 + up];
      pen.put('neck', x, y, bow);
      const [nx, ny] = [28, 100];
      // The look goes from one side to the other, until there is somebody to look at.
      pen.put('crest', x + nx * cos(bow) - ny * sin(bow), y + nx * sin(bow) + ny * cos(bow), bow * 0.3 - draw * 0.12 + (tense > 0 ? 0 : sin(time * 0.8) * 0.1));
      pen.over(face);
    },
  },
  burr: {
    height: 158, wide: 0.28, pose: (pen, { time, walk, stride, action, k, tense, hurt, face }) => {
      const swell = action === 'burst' ? k * 0.8 : tense * (0.07 + 0.05 * sin(time * 9)) + sin(time * 2.6) * 0.02;
      const size = 0.76 * (1 + swell);
      pen.base(-hurt * 22, 76 * (1 + swell * 0.7) + abs(sin(stride * 6)) * 16 * walk);
      const roll = -stride * 4 + sin(time * 1.3) * 0.06;
      pen.put('ball', 0, 0, roll, 1, size);
      // The face stays upright.
      pen.over(face, sin(time * 1.3) * 0.08 - walk * 0.15 - roll);
    },
  },
  hullback: {
    height: 164, wide: 0.42, round: true, pose: (pen, mood) => {
      const { time, walk, stride, tense, hit, wind, hurt } = mood;
      const up = -cos(mood.turn ?? PI / 2);
      if (abs(up) > 0.75) {
        // It runs where it looks, so one has to see where that is.
        pen.base(0, (hit * 32 - wind * 14 - hurt * 10) * Math.sign(up), hurt * 0.08, 0.88);
        legs(pen, [-58, 58], 60, mood, FAR);
        if (up > 0) legs(pen, [-80, 80], 40, mood);
        pen.put('dome', 0, 52 + sin(time * 1.6) * 2, sin(stride * 9) * 0.04 * walk);
        if (up > 0) return;
        legs(pen, [-80, 80], 40, mood);
        pen.put('mask', 0, 50 - hit * 14 + tense * 3 + sin(time * 1.6 + 0.5) * 2, sin(time * 0.8) * 0.04);
        pen.over(mood.face);
        return;
      }
      pen.base(hit * 40 - wind * 18 - hurt * 12 - 12, 0, 0, 0.84);
      legs(pen, [-66, -20, 62], 54, mood, FAR);
      pen.put('hull', 0, 66 + sin(time * 1.6) * 2, sin(stride * 9) * 0.03 * walk - hit * 0.07 + tense * 0.03 + hurt * 0.08);
      legs(pen, [-86, -40], 42, mood);
      pen.put('head', 66 + hit * 22 - tense * 6, 50 + sin(time * 1.6) * 2, sin(time * 0.8) * 0.05 + tense * 0.05 - hit * 0.15);
      pen.over(`side ${mood.face}`);
      legs(pen, [34], 42, mood);
    },
  },
  bloom: {
    height: 188, wide: 0.42, pose: (pen, { time, action, k, hurt, face }) => {
      const open = 1 + sin(time * 1.1) * 0.08 + (action === 'raise' ? bump(k) * 0.35 : 0) - hurt * 0.5;
      for (const [i, a] of [-1.25, 1.25, -0.75, 0.75, -0.26, 0.26].entries()) pen.put('petal', a * 10, 44, a * open, i < 2 ? 1 : 0.92, 1.12);
      const beat = 1 + sin(time * 4) * 0.05 + (action === 'raise' ? bump(k) * 0.25 : 0);
      pen.put('heart', 0, 84, 0, 1, beat);
      pen.over(face);
      pen.put('base', 0, 18);
    },
  },
  murk: {
    height: 262, wide: 0.32, pose: (pen, { time, walk, tense, hit, wind, hurt, face }) => {
      const beat = sin(time * 1.9);
      pen.base(hit * 40 - wind * 14 - hurt * 20, 118 + beat * 7, -walk * 0.16 - hit * 0.22 + hurt * 0.35);
      for (const [i, x] of [-54, 46, -34, 24, -8].entries()) pen.put('arm', x, -20, (x / 56) * (0.32 + tense * 0.15 + beat * 0.1 + hurt * 0.4) + sin(time * 2.3 + i) * 0.12 - walk * 0.3 + hit * 0.7, i < 2 ? FAR : 1, 0.92);
      pen.put('body', 0, 0, 0, 1, 1 - beat * 0.025, 1 + beat * 0.03);
      pen.over(face);
    },
  },
  brood: {
    height: 250, wide: 0.4, pose: (pen, mood) => {
      const { time, walk, stride, tense, hit, wind, hurt } = mood;
      pen.base(hit * 40 - wind * 14 - hurt * 20 - 4, 0, hurt * 0.15);
      legs(pen, [-56, 52], 46, mood, FAR);
      pen.put('claw', 62 + hit * 14, 66, 0.4 + tense * 0.25 - hit * 0.5 + wind * 0.5 + sin(time * 3) * 0.06, FAR, 0.9);
      pen.put('eggs', -8, 100, sin(stride * 9) * 0.05 * walk + sin(time * 1.4) * 0.02, 1, 1 + sin(time * 3.1) * 0.02, 1 + sin(time * 3.1 + 1) * 0.04);
      pen.over(`eggs ${mood.face}`);
      legs(pen, [-68, -34, 56], 34, mood);
      pen.put('shell', 0, 64 + sin(time * 2.2) * 2);
      pen.over(mood.face);
      pen.put('claw', 52 + hit * 22, 30, 0.1 + tense * 0.3 - hit * 0.2 + wind * 0.7 + sin(time * 3 + 1) * 0.06);
    },
  },
  tender: {
    height: 266, wide: 0.24, pose: (pen, mood) => {
      const { time, hurt } = mood;
      pen.base(-hurt * 22 - 8, sin(time * 2) * 2, hurt * 0.3);
      legs(pen, [-14, 20], 78, mood, FAR);
      pen.put('arm', 14, 158, 0.25 + sin(time * 5 + 1.6) * 0.16, FAR, 0.9);
      legs(pen, [-20, 10], 72, mood);
      const nod = sin(time * 1.2) * 0.04;
      pen.put('trunk', 0, 80, nod);
      pen.put('head', 6 - nod * 110, 206, -0.12 + sin(time * 1.6) * 0.09);
      pen.over(mood.face);
      pen.put('arm', 0, 148, -0.1 + sin(time * 5) * 0.18);
    },
  },
  eel: {
    height: 232, wide: 0.34, pose: (pen, { time, walk, stride, tense, hit, wind, hurt, face }) => {
      const sway = sin(time * 1.7) * 0.06 + sin(stride * 9) * 0.1 * walk;
      pen.base(-12 - hurt * 20 + hit * 30 - wind * 12, 0, hurt * 0.12, 0.92);
      pen.put('coil', -6, 34, 0, 1, 1 + sin(time * 1.7) * 0.02 - hit * 0.08, 1 + hit * 0.06);
      // It strikes like a snake: back, and then all of its length forward.
      const bow = sway * 0.6 + tense * 0.06 + wind * 0.3 - hit * 0.95 - hurt * 0.2;
      const [x, y] = [-4, 66];
      pen.put('neck', x, y, bow);
      const [nx, ny] = [22, 140];
      const at = [x + nx * cos(bow) - ny * sin(bow), y + nx * sin(bow) + ny * cos(bow)] as const;
      const look = -0.1 + sway * 0.5 + bow * 0.25 + hit * 0.1;
      const open = 0.12 + tense * (0.14 + sin(time * 5) * 0.04) + wind * 0.5 + (hit > 0.7 ? 0 : hit * 0.6) + hurt * 0.5;
      pen.put('jaw', at[0], at[1] - 4, look - open);
      pen.put('head', at[0], at[1], look + open * 0.4);
      pen.over(face);
    },
  },
  ballast: {
    height: 184, wide: 0.4, pose: (pen, mood) => {
      const { time, stride, tense, hit, wind, hurt } = mood;
      pen.base(hit * 34 - wind * 16 - hurt * 10, 0, 0, 0.92);
      legs(pen, [-46, 44], 30, mood, FAR);
      const turn = -stride * 4 + hit * -0.3 + wind * 0.3 + sin(time * 1.1) * 0.03;
      const y = 92 + abs(sin(time * 1.4)) * 1.5;
      pen.put('ball', 0, y, turn);
      pen.put('face', 8 + hit * 8, y - 14 + tense * sin(time * 15) * 0.8, sin(time * 0.9) * 0.05 - hit * 0.15);
      pen.over(mood.face);
      legs(pen, [-62, 60], 24, mood);
    },
  },
  toll: {
    height: 440, wide: 0.86, pose: (pen, mood) => {
      const { time, tense, action, k, hit, wind, hurt } = mood;
      const ring = action === 'raise' ? sin(k * 26) * (1 - k) : 0;
      pen.base(hit * 24 - hurt * 14, wind * 34 - hit * 8);
      legs(pen, [-120, 110], 100, mood, FAR, 0.92);
      pen.put('bell', 0, 104 + sin(time * 1.4) * 3, ring * 0.16 + sin(time * 1.2) * 0.012 + hurt * 0.08 + (action === 'hurt' ? sin(k * 20) * (1 - k) * 0.07 : 0));
      legs(pen, [-132, -84, 128], 72, mood);
      pen.put('claw', -92, 78, -0.2 - tense * 0.15 + sin(time * 2) * 0.04 - wind * 0.9 + hit * 0.3, 1, -0.86, 0.86);
      pen.put('face', 14, 76 + sin(time * 1.1) * 3, sin(time * 0.6) * 0.03);
      pen.over(mood.face);
      pen.put('claw', 104 + hit * 30, 84, 0.2 + tense * 0.15 + sin(time * 2 + 2) * 0.04 + wind * 1.1 - hit * 0.5);
    },
  },
  choir: {
    height: 296, wide: 0.36, pose: (pen, { time, action, k, tense, hurt, face }) => {
      const sing = action === 'shoot' ? bump(k) : max(0, tense * 0.3 + sin(time * 2.2) * 0.12);
      pen.base(-hurt * 12, 0, sin(time * 0.8) * 0.012 + hurt * 0.1, 0.82);
      pen.put('arm', 44, 182, 0.4 + sing * 1.7 + hurt * 0.9, FAR);
      pen.put('robe', 0, 14);
      const tilt = sing * 0.16 + sin(time * 0.9) * 0.03;
      pen.put('head', 2, 196, tilt);
      pen.over(face);
      pen.put('mouth', 10 - tilt * 14, 210, tilt, 1, 0.8 + sing * 0.3 + hurt * 0.5, 0.5 + sing * 0.75 + hurt * 1.1);
      pen.put('arm', -42, 180, -0.4 - sing * 1.7 - hurt * 0.9);
    },
  },
  undertow: {
    height: 520, wide: 0.92, pose: (pen, { time, action, k, tense, hit, wind, hurt, face }) => {
      const roar = action === 'shoot' || action === 'raise' ? bump(k) : 0.1 + tense * 0.12 + sin(time * 1.2) * 0.05 + hurt * 0.7;
      const arm = (side: number, x: number, size: number, phase: number, tint: number, slam: number): void => {
        let [px, py, a] = [side * x, 0, -side * 0.5];
        for (let i = 0; i < 5; i++) {
          a += sin(time * 1.7 - i * 0.7 + phase) * 0.1 + (i === 0 ? 0 : side * (0.24 - tense * 0.04)) + side * slam * 0.34;
          const thick = size * (1 - i * 0.13);
          pen.put(i === 4 ? 'tip' : 'seg', px, py, a, tint, thick);
          px += -sin(a) * 96 * thick;
          py += cos(a) * 96 * thick;
        }
      };
      pen.base(-hurt * 10, sin(time * 1.1) * 5);
      const lift = action === 'raise' ? bump(k) : 0;
      arm(-1, 190, 0.94, 0, FAR, -lift * 0.3);
      arm(1, 190, 0.94, 1.4, FAR, -lift * 0.3);
      pen.put('jaw', 0, 100 - roar * 14);
      pen.put('light', 0, 118 - roar * 6, 0, 1, 0.9 + sin(time * 5) * 0.06 + roar * 0.35);
      pen.put('head', 0, 128 + roar * 58, sin(time * 0.8) * 0.02 + hurt * 0.06);
      pen.over(face);
      arm(-1, 226, 0.6, 2.8, 1, hit - wind * 0.6);
      arm(1, 226, 0.6, 4.2, 1, hit - wind * 0.6);
    },
  },
  wake: {
    height: 392, wide: 0.86, pose: (pen, { time, action, k, tense, hit, wind, hurt, face }) => {
      const roar = action === 'shoot' || action === 'raise' ? bump(k) : 0.1 + tense * 0.1 + sin(time * 1.3) * 0.05 + hurt * 0.7;
      pen.base(hit * 26 - wind * 10 - hurt * 12, sin(time * 1.1) * 5);
      pen.put('paw', 126, 150, 0.12 + sin(time * 0.9) * 0.03 + wind * 0.6 - hit * 0.4, FAR, 0.9);
      pen.put('body', -22, 22, sin(time * 0.7) * 0.012);
      pen.put('jaw', 8, 112 - roar * 22, -roar * 0.28);
      pen.put('head', 8, 134 + roar * 26, roar * 0.2 + sin(time * 0.8) * 0.02 + hurt * 0.06);
      pen.over(face);
      pen.put('foam', 0, 14, sin(time * 1.3) * 0.015, 1, 1 + sin(time * 2) * 0.02, 1 + sin(time * 1.7) * 0.08);
      pen.put('paw', 58 + hit * 34, 112, -0.05 + sin(time * 0.9 + 1) * 0.03 + wind * 0.9 - hit * 0.5, 1, 0.9);
    },
  },
  auger: {
    height: 408, wide: 0.86, round: true, pose: (pen, mood) => {
      const { time, walk, stride, tense, action, k, hit, wind, hurt, stuck } = mood;
      const throwing = action === 'raise' ? bump(k) : 0;
      const shake = stuck ? 0 : sin(time * 9) * (1 + tense) * 0.8;
      // With something in its works neither the drill nor the engine runs.
      const turned = stuck ? 0 : Math.floor(time * (tense > 0 ? 16 : 5) + walk * stride * 30) % 3;
      const step = (turned + 3) % 3;
      const up = -cos(mood.turn ?? PI / 2);
      if (abs(up) > 0.75) {
        // Up or down the board one sees its face or its back.
        pen.base(0, shake + (hit * 34 - wind * 20) * Math.sign(up), throwing * 0.06 + hurt * 0.06, 1.06);
        if (up > 0) pen.put(`ahead${step}`, 0, 268, 0, FAR, 0.8, -0.72);
        legs(pen, [-112, 112], 118, mood, FAR);
        pen.put('stack', up > 0 ? 8 : -8, 290);
        pen.put(up > 0 ? 'tail' : 'front', 0, 172, sin(time * 0.7) * 0.02);
        if (up <= 0) pen.over(mood.face);
        if (up > 0) pen.put('nine', 0, 190, 0, 1, pen.side < 0 ? -1 : 1, 1);
        else pen.put(`ahead${step}`, 0, 134 - hit * 16, sin(time * 0.7) * 0.02);
        legs(pen, [-126, -92, 92, 126], 84, mood);
        return;
      }
      pen.base(hit * 40 - wind * 24 - hurt * 12 + 4, shake, throwing * 0.12 + hurt * 0.06, 0.94);
      legs(pen, [-190, -90, 70], 92, mood, FAR);
      pen.put('boiler', -74, 158);
      pen.put('nine', -156, 202, 0, 1, pen.side < 0 ? -1 : 1, 1);
      pen.put(`drill${step}`, 112 + hit * 26, 146, sin(time * 0.7) * 0.02);
      pen.put('face', 84, 150, sin(time * 0.7) * 0.02);
      pen.over(`side ${mood.face}`);
      legs(pen, [-214, -120, 40], 72, mood);
    },
  },
};

const eager = (mood: Mood): Eager => {
  const b = mood.action === 'strike' ? blow(mood.k) : 0;
  return { ...mood, face: mood.face ?? 'still', hit: max(0, b), wind: Math.min(1, max(0, -b) * 2.9), hurt: mood.action === 'hurt' ? HURT(mood.k) : 0 };
};

const stand = (pen: Pen, { pose, dives = false, round = false }: Creature, mood: Mood): void => {
  const all = eager(mood);
  pen.aim(mood.turn ?? PI / 2, round ? 0 : all.hit + (dives && mood.action === 'shoot' ? bump(mood.k) : 0));
  pose(pen, all);
};

export const foeFigure = (kind: FoeKind): Figure => {
  const { height, wide } = CREATURES[kind];
  const puppet = new Puppet(kind, BEASTS[kind], 1.12, wide, ...(FOES[kind].size === 2 ? ([0.6, COARSE] as const) : []));
  return puppet.done(height * 0.9, height + 4, (mood) => {
    puppet.face(mood);
    stand(puppet, CREATURES[kind], mood);
    puppet.sink((mood.sunk ?? 0) * (height + 40));
    puppet.show(0, mood.fall);
  });
};

/** The creature as a picture for buttons, the notebook and stories. More room than 1 keeps what it stretches out on the paper. */
export const foePicture = (kind: FoeKind, mood: Partial<Mood> = {}, room = 1, parts = BEASTS[kind]()): string => {
  const { height } = CREATURES[kind];
  const side = Math.max(height * 1.06, FOES[kind].size === 2 ? 620 : 276) * room;
  return onPaper(parts, (pen) => stand(pen, CREATURES[kind], { time: 1, walk: 0, stride: 0, action: 'idle', k: 0, tense: 0, ...mood }), [-side / 2, height + (side - height) * 0.5, side, side]);
};
