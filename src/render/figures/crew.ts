import type { CrewKind } from '../../game/kinds';
import { blow, bump, type Figure, type Mood } from './figure';
import { BUILDS, hipHeight, OWN_TOOLS, partsOf } from './people';
import { onPaper, Puppet, type Pen } from './puppet';

/** How each person carries what is in their hands. Angles in degrees: 0 hangs down, 90 points forwards. */
interface Hold {
  near: readonly [upper: number, fore: number];
  far: readonly [upper: number, fore: number];
  /** The tool: 0 points forwards, 90 up. */
  tool: number;
  /** Points where the enemy is. Other tools are raised instead. */
  aims?: boolean;
  /** Tools that hang or stand, whatever the arm does. */
  steady?: boolean;
  /** Something in the other hand. */
  other?: boolean;
}
const HOLDS: Record<CrewKind, Hold> = {
  mara: { near: [-14, 62], far: [28, 78], tool: 14, aims: true },
  rook: { near: [-16, 58], far: [8, 40], tool: -4, aims: true },
  juno: { near: [-18, 52], far: [16, 74], tool: 34, other: true },
  hessel: { near: [-14, 78], far: [-6, 16], tool: 0, steady: true },
  edda: { near: [-16, 30], far: [12, 62], tool: 0, steady: true, other: true },
  tam: { near: [-12, 92], far: [10, 50], tool: 0, aims: true, steady: true, other: true },
};

const RAD = Math.PI / 180;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const FAR = 0.8;

/** From the ground to the neck, in units of the drawings. */
const neckOf = (kind: CrewKind): number => hipHeight(BUILDS[kind]) + 88 * BUILDS[kind].torso;

/** How far somebody lies who has been falling for a while. */
const lying = (fall: number): number => Math.min(1, Math.max(0, (fall - 0.25) / 0.35)) ** 2;

const pose = (pen: Pen, kind: CrewKind, back: boolean, mood: Mood): void => {
  const build = BUILDS[kind];
  const hold = HOLDS[kind];
  const hipY = hipHeight(build);
  const thigh = 36 * build.leg;
  const [upper, fore] = [34 * build.torso, 32 * build.torso];
  const neck = 88 * build.torso;
  const shoulderY = 76 * build.torso;

  const { time, walk, stride, action, k, look = 0, turn = Math.PI / 2, fall = 0, using } = mood;
  const breath = Math.sin(time * 2.1) * (1 - walk);
  const step = stride * 7.5;
  const swing = Math.sin(step) * walk;
  let lean = 3 + walk * 7 + breath * 0.6;
  let nod = look * 2 + Math.sin(time * 0.6) * 3 * (1 - walk);
  let shift = 0;
  let hop = Math.abs(Math.cos(step)) * 7 * walk + breath * 1.2;
  const near = [hold.near[0] - swing * 18, hold.near[1] - swing * 10];
  const far = [hold.far[0] + swing * 22, hold.far[1] + swing * 16];
  let tool = hold.tool + breath * 1.5;
  const legs = [[swing * 34, swing * 34 - Math.max(0, Math.cos(step)) * 52 * walk], [-swing * 34, -swing * 34 - Math.max(0, -Math.cos(step)) * 52 * walk]];
  /** Up the board, down the board or across it. */
  const up = -Math.cos(turn);
  const rise = up * 78;
  // What points away from us or to us looks shorter.
  const short = 1 - Math.abs(up) * 0.25;

  if (action === 'strike') {
    const b = blow(k);
    const wind = Math.min(1, Math.max(0, -b) * 2.9);
    // Held for a moment, so that one sees where it went.
    const hit = Math.min(1, Math.max(0, b) * 1.5);
    near[0] = mix(mix(near[0]!, 206, wind), 78 + rise * 0.9, hit);
    near[1] = mix(mix(near[1]!, 188, wind), 84 + rise, hit);
    if (!hold.steady) tool = mix(mix(tool, 100, wind), rise - 6, hit);
    else tool = mix(mix(tool, 25, wind), -58, hit);
    lean += hit * 16 - wind * 10;
    shift = hit * 20 - wind * 8;
    legs[0] = [hit * 30, hit * 12];
    legs[1] = [-hit * 26, -hit * 40];
    hop -= hit * 7;
  } else if (action === 'shoot') {
    const kick = k > 0.35 ? Math.exp(-(k - 0.35) * 9) : 0;
    const aim = Math.min(1, k / 0.25) * Math.min(1, (1 - k) / 0.2);
    const at = 90 + rise + kick * 14;
    near[0] = mix(near[0]!, at - 22, aim);
    near[1] = mix(near[1]!, at, aim);
    far[0] = mix(far[0]!, hold.aims ? at - 34 : 100 + rise, aim);
    far[1] = mix(far[1]!, at - 2, aim);
    if (!hold.steady) tool = mix(tool, at - 90, aim);
    lean -= kick * 12;
    shift = -kick * 9;
  } else if (action === 'spin') {
    // Once around, with the arm straight out.
    const wind = Math.min(1, k / 0.2) * (1 - Math.min(1, Math.max(0, k - 0.2) / 0.1));
    const out = Math.min(1, Math.max(0, k - 0.2) / 0.1) * Math.min(1, (1 - k) / 0.15);
    near[0] = mix(mix(near[0]!, 20, wind), 88 + rise * 0.6, out);
    near[1] = mix(mix(near[1]!, 40, wind), 92 + rise * 0.6, out);
    far[0] = mix(far[0]!, -50, out);
    far[1] = mix(far[1]!, -20, out);
    tool = mix(mix(tool, -60, wind), rise * 0.7, out);
    lean += wind * 10 - out * 12;
    legs[0] = [out * 24, out * 14];
    legs[1] = [-out * 24, -out * 34];
    hop -= wind * 8;
  } else if (action === 'throw') {
    const b = blow(k);
    const wind = Math.min(1, Math.max(0, -b) * 2.9);
    const hit = Math.max(0, b);
    far[0] = mix(mix(far[0]!, 160, wind), 84 + rise, hit);
    far[1] = mix(mix(far[1]!, 200, wind), 74 + rise, hit);
    lean += hit * 13 - wind * 12;
    shift = hit * 10;
  } else if (action === 'raise') {
    const high = Math.min(1, bump(k) * 1.4);
    // Past the shoulder, so that the arm does not cover the face.
    near[0] = mix(near[0]!, 212, high);
    near[1] = mix(near[1]!, 186, high);
    far[0] = mix(far[0]!, 138, high);
    far[1] = mix(far[1]!, 166, high);
    if (!hold.steady) tool = mix(tool, 80, high);
    hop += high * 8;
    nod += high * 8;
  } else if (action === 'hurt') {
    const hurt = Math.exp(-k * 4) * Math.sin(Math.min(1, k * 5) * Math.PI * 0.5);
    lean -= hurt * 30;
    nod += hurt * 18;
    shift = -hurt * 14;
    near[0]! -= hurt * 40;
    far[0]! += hurt * 70;
    far[1]! += hurt * 90;
    legs[0] = [hurt * 26, hurt * 10];
  }

  if (fall > 0) {
    // First the knees give way, then the arms fly up and the whole body goes over.
    const knees = Math.min(1, fall / 0.3);
    const over = lying(fall);
    legs[0] = [mix(knees * 62, 8, over), mix(-knees * 58, -14, over)];
    legs[1] = [mix(knees * 44, -10, over), mix(-knees * 70, 10, over)];
    hop -= knees * (1 - over) * 0.42 * thigh * 2;
    near[0] = mix(mix(near[0]!, 26, knees), 128, over);
    near[1] = mix(mix(near[1]!, 40, knees), 150, over);
    far[0] = mix(mix(far[0]!, 34, knees), -70, over);
    far[1] = mix(mix(far[1]!, 60, knees), -40, over);
    if (!hold.steady) tool = mix(tool, 30, knees);
    lean = mix(lean + knees * 12, 0, over);
    nod = mix(nod - knees * 22, 8, over);
  }

  const [ls, lc] = [Math.sin(lean * RAD), Math.cos(lean * RAD)];
  // Leaning into it moves up or down the screen as well.
  lean *= 1 - Math.abs(up) * (action === 'idle' ? 0 : 0.7);
  const hx = shift * Math.abs(Math.sin(turn));
  hop += shift * up;
  const hy = hipY + hop - (walk > 0 ? 3 : 0);
  /** A point of the torso, which leans around the hips. */
  const on = (x: number, y: number): readonly [number, number] => [hx + x * lc + y * ls, hy - x * ls + y * lc];
  const leg = ([a, b]: readonly number[], x: number, tint: number): void => {
    const [ua, fa] = [a! * RAD, b! * RAD];
    const px = hx + x;
    pen.put('shin', px + Math.sin(ua) * thigh, hy - Math.cos(ua) * thigh, fa, tint);
    pen.put('thigh', px, hy, ua, tint);
  };
  const arm = ([a, b]: readonly number[], side: number, tint: number, holds?: 'tool' | 'other', part?: 'upper' | 'fore'): void => {
    const [ua, fa] = [a! * RAD, b! * RAD];
    const [sx, sy] = on(side * build.shoulder, shoulderY);
    const [ex, ey] = [sx + Math.sin(ua) * upper, sy - Math.cos(ua) * upper];
    const [wx, wy] = [ex + Math.sin(fa) * fore, ey - Math.cos(fa) * fore];
    if (part !== 'fore') pen.put('upper', sx, sy, ua, tint);
    if (part === 'upper') return;
    if (holds === 'tool') pen.put(using && OWN_TOOLS[kind]?.[using] ? using : 'tool', wx, wy, tool * RAD, 1, action === 'idle' ? 1 : short, 1);
    if (holds === 'other' && hold.other) pen.put('other', wx, wy, 0, tint);
    pen.put('fore', ex, ey, fa, tint);
  };

  const effort = action !== 'idle' && action !== 'hurt' && k > 0.12 && k < 0.8;
  const face = back ? 'nape' : fall > 0.1 ? 'blink' : action === 'hurt' && k < 0.8 ? 'ouch' : effort ? 'talk' : time % 3.9 < 0.13 ? 'blink' : 'still';
  const [nx, ny] = on(2, neck);
  // From behind, the hand with the tool is the one farther from us on the paper.
  if (back) {
    arm(near, 1, FAR, 'tool');
    // The other hand is before the body, which hides it.
    arm(far, -1, FAR, 'other', 'fore');
  } else arm(far, 1, FAR, 'other');
  leg(legs[1]!, build.hip, FAR);
  leg(legs[0]!, -build.hip, 1);
  pen.put(back ? 'back' : 'front', hx, hy, -lean * RAD, 1, 1, 1 + breath * 0.008);
  if (back) arm(far, -1, 1, 'other', 'upper');
  pen.put(face, nx, ny, (nod - lean * 0.4) * RAD);
  if (!back) arm(near, -1, 1, 'tool');
};

export const crewFigure = (kind: CrewKind): Figure => {
  const { shoulder, head } = BUILDS[kind];
  const puppet = new Puppet(kind, () => partsOf(kind), 1.12, 0.17 + shoulder * 0.0035);
  return puppet.done(neckOf(kind) + 60, neckOf(kind) + 100 * head + 8, (mood) => {
    puppet.face(mood);
    pose(puppet, kind, puppet.back, mood);
    puppet.sink((mood.sunk ?? 0) * (neckOf(kind) + 140));
    puppet.show(lying(mood.fall ?? 0));
  });
};

/** Somebody from head to foot on a sheet 200 wide and 320 high, with the feet 10 above its lower edge. */
export const crewPicture = (kind: CrewKind, mood: Partial<Mood> = {}, back = false): string =>
  onPaper(partsOf(kind), (pen) => pose(pen, kind, back, { time: 1, walk: 0, stride: 0, action: 'idle', k: 0, tense: 0, ...mood }), [-100, 310, 200, 320]);
