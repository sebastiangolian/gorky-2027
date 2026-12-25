import type { CrewKind } from '../../game/kinds';
import { blow, bump, type Figure } from './figure';
import { BUILDS, hipHeight, partsOf } from './people';
import { Puppet } from './puppet';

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
}
const HOLDS: Record<CrewKind, Hold> = {
  mara: { near: [-14, 62], far: [28, 78], tool: 14, aims: true },
  rook: { near: [-16, 58], far: [8, 40], tool: -4, aims: true },
  juno: { near: [-18, 52], far: [16, 74], tool: 34 },
  hessel: { near: [-14, 78], far: [-6, 16], tool: 0, steady: true },
  edda: { near: [-16, 30], far: [12, 62], tool: 0, steady: true },
  tam: { near: [-12, 92], far: [10, 50], tool: 0, aims: true, steady: true },
};

const RAD = Math.PI / 180;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const FAR = 0.8;

export const crewFigure = (kind: CrewKind): Figure => {
  const build = BUILDS[kind];
  const hold = HOLDS[kind];
  const puppet = new Puppet(kind, () => partsOf(kind), 1.12, 0.17 + build.shoulder * 0.0035);
  const parts = partsOf(kind);
  const hipY = hipHeight(build);
  const thigh = 36 * build.leg;
  const [upper, fore] = [34 * build.torso, 32 * build.torso];
  const neck = 88 * build.torso;
  const shoulderY = 76 * build.torso;

  return puppet.done(hipY + neck + 60, hipY + neck + 100 * build.head + 8, (mood) => {
    const { time, walk, stride, action, k, look = 0, turn = 0, fall = 0 } = mood;
    puppet.face(mood);
    const { back } = puppet;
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
    const rise = -Math.cos(turn) * 62;

    if (action === 'strike') {
      const b = blow(k);
      const wind = Math.min(1, Math.max(0, -b) * 2.9);
      const hit = Math.max(0, b);
      near[0] = mix(mix(near[0]!, 206, wind), 78 + rise * 0.5, hit);
      near[1] = mix(mix(near[1]!, 188, wind), 84 + rise * 0.7, hit);
      if (!hold.steady) tool = mix(mix(tool, 100, wind), rise * 0.8 - 8, hit);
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
    } else if (action === 'throw') {
      const b = blow(k);
      const wind = Math.min(1, Math.max(0, -b) * 2.9);
      const hit = Math.max(0, b);
      far[0] = mix(mix(far[0]!, 160, wind), 84 + rise * 0.6, hit);
      far[1] = mix(mix(far[1]!, 200, wind), 74 + rise * 0.6, hit);
      lean += hit * 13 - wind * 12;
      shift = hit * 10;
    } else if (action === 'raise') {
      const up = Math.min(1, bump(k) * 1.4);
      // Past the shoulder, so that the arm does not cover the face.
      near[0] = mix(near[0]!, 212, up);
      near[1] = mix(near[1]!, 186, up);
      far[0] = mix(far[0]!, 138, up);
      far[1] = mix(far[1]!, 166, up);
      if (!hold.steady) tool = mix(tool, 80, up);
      hop += up * 8;
      nod += up * 8;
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

    const [ls, lc] = [Math.sin(lean * RAD), Math.cos(lean * RAD)];
    const hx = shift;
    const hy = hipY + hop - (walk > 0 ? 3 : 0);
    /** A point of the torso, which leans around the hips. */
    const on = (x: number, y: number): readonly [number, number] => [hx + x * lc + y * ls, hy - x * ls + y * lc];
    const leg = ([a, b]: readonly number[], x: number, tint: number): void => {
      const [ua, fa] = [a! * RAD, b! * RAD];
      const px = hx + x;
      puppet.put('shin', px + Math.sin(ua) * thigh, hy - Math.cos(ua) * thigh, fa, tint);
      puppet.put('thigh', px, hy, ua, tint);
    };
    const arm = ([a, b]: readonly number[], side: number, tint: number, holds?: 'tool' | 'other'): void => {
      const [ua, fa] = [a! * RAD, b! * RAD];
      const [sx, sy] = on(side * build.shoulder, shoulderY);
      const [ex, ey] = [sx + Math.sin(ua) * upper, sy - Math.cos(ua) * upper];
      const [wx, wy] = [ex + Math.sin(fa) * fore, ey - Math.cos(fa) * fore];
      puppet.put('upper', sx, sy, ua, tint);
      if (holds === 'tool') puppet.put('tool', wx, wy, tool * RAD);
      if (holds === 'other' && parts.other) puppet.put('other', wx, wy, 0, tint);
      puppet.put('fore', ex, ey, fa, tint);
    };

    const effort = action !== 'idle' && action !== 'hurt' && k > 0.12 && k < 0.8;
    const face = back ? 'nape' : fall > 0.1 || (action === 'hurt' && k < 0.8) ? 'blink' : effort ? 'talk' : time % 3.9 < 0.13 ? 'blink' : 'still';
    const [nx, ny] = on(2, neck);
    // From behind, the hand with the tool is the one farther from us on the paper.
    if (back) arm(near, 1, FAR, 'tool');
    else arm(far, 1, FAR, 'other');
    leg(legs[1]!, build.hip, FAR);
    leg(legs[0]!, -build.hip, 1);
    puppet.put(back ? 'back' : 'front', hx, hy, -lean * RAD, 1, 1, 1 + breath * 0.008);
    if (back) arm(far, -1, 1, 'other');
    puppet.put(face, nx, ny, (nod - lean * 0.4) * RAD);
    if (!back) arm(near, -1, 1, 'tool');
    puppet.show(fall);
  });
};
