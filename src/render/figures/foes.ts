import type { Group } from 'three';
import type { FoeKind } from '../../game/kinds';
import { blow, bump, Rig, type Figure } from './figure';

/** What the salt made of the sea. Pale crust outside, something soft and wet inside. */
const SALT = 0xdfe8e6;
const SALT_DARK = 0x9fb4b8;
const FLESH = 0x4f7f7c;
const PLUM = 0x7b4a68;
const EYE = 0xffe9a0;
const MOUTH = 0x3a1420;
const IRON = 0x5d5249;
const RUST = 0x8a4a2c;
const BRASS = 0xc9973f;

const HURT = (k: number): number => Math.exp(-k * 4) * Math.sin(Math.min(1, k * 5) * Math.PI * 0.5);

/** A pair of legs on each side that walk like an insect's. */
const legsOf = (rig: Rig, count: number, wide: number, long: number, color: number, y: number): Group[] =>
  Array.from({ length: count * 2 }, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2) - (count - 1) / 2;
    return rig.part((s) => {
      s.tube(color, 0.032, 0.042, long, 5, { at: [side * long * 0.36, long * 0.16, 0], turn: [0, 0, side * -1.15] });
      s.cone(SALT_DARK, 0.034, long * 0.95, 5, { at: [side * long * 0.84, -long * 0.1, 0], turn: [Math.PI, 0, side * 0.22] });
    }, [side * wide, y, row * 0.17], rig.body, i + 1);
  });
const crawl = (legs: Group[], stride: number, walk: number, time: number): void =>
  legs.forEach((leg, i) => {
    const phase = stride * 11 + (i % 4 < 2 ? 0 : Math.PI);
    leg.rotation.y = Math.sin(phase) * 0.45 * walk;
    leg.rotation.z = Math.max(0, Math.cos(phase)) * 0.35 * walk * (i % 2 === 0 ? -1 : 1) + Math.sin(time * 2 + i) * 0.02;
  });

const shuck = (): Figure => {
  const rig = new Rig('shuck');
  const legs = legsOf(rig, 3, 0.15, 0.27, FLESH, 0.17);
  const shell = rig.part((s) => {
    s.ball(FLESH, 0.24, 1, { size: [1, 0.55, 1.05] });
    s.ball(SALT, 0.29, 1, { at: [0, 0.07, -0.04], size: [1.05, 0.72, 1.05], rough: 0.025, shade: 0.5 });
    s.crystals(SALT, 5, 0.13, 0.24, [0, 0.2, -0.08]);
    for (const x of [-0.09, 0.09]) s.tube(FLESH, 0.018, 0.024, 0.12, 5, { at: [x, 0.08, 0.24], turn: [0.6, 0, 0] }).ball(EYE, 0.042, 1, { at: [x, 0.14, 0.28], shade: 0 });
  }, [0, 0.24, 0]);
  const claw = (side: number) => rig.part((s) => {
    s.tube(FLESH, 0.035, 0.045, 0.2, 5, { at: [0, 0, 0.08], turn: [Math.PI / 2, 0, 0] });
    s.ball(PLUM, 0.1, 1, { at: [0, 0, 0.23], size: [0.75, 0.6, 1.15] });
    s.cone(SALT, 0.04, 0.19, 4, { at: [0.035, 0, 0.36], turn: [Math.PI / 2, 0, 0.15] }).cone(SALT, 0.035, 0.16, 4, { at: [-0.045, 0, 0.34], turn: [Math.PI / 2, 0, -0.15] });
  }, [0.19 * side, 0.2, 0.14]);
  const claws = [claw(-1), claw(1)] as const;
  return rig.done(0.62, ({ time, walk, stride, action, k, tense }) => {
    crawl(legs, stride, walk, time);
    const b = action === 'strike' ? blow(k) : 0;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    shell.position.y = 0.24 + Math.sin(time * 3) * 0.012 + tense * Math.sin(time * 17) * 0.006;
    shell.rotation.set(-hurt * 0.6, 0, Math.sin(stride * 11) * 0.06 * walk);
    rig.body.position.z = b * 0.34 - hurt * 0.15;
    claws.forEach((one, i) => {
      const side = i === 0 ? -1 : 1;
      one.rotation.set(-0.25 - tense * 0.5 + b * 0.5 + Math.sin(time * 4 + i) * 0.08, side * (0.35 - Math.max(0, b) * 0.6), 0);
    });
  });
};

const wheeze = (): Figure => {
  const rig = new Rig('wheeze');
  const legs = legsOf(rig, 2, 0.08, 0.36, FLESH, 0.24);
  const sac = rig.part((s) => {
    s.ball(PLUM, 0.23, 2, { at: [0, 0.16, -0.02], shade: 0.5 });
    for (let i = 0; i < 6; i++) s.ball(0xb9748f, 0.045, 0, { at: [Math.sin(i * 2.1) * 0.17, 0.2 + Math.cos(i * 1.3) * 0.1, -0.05 + Math.cos(i * 2.1) * 0.16] });
    s.crystals(SALT, 4, 0.08, 0.17, [0, 0.33, -0.06]);
  }, [0, 0.3, 0]);
  const neck = rig.part((s) => {
    s.tube(FLESH, 0.055, 0.1, 0.24, 7, { at: [0, 0.02, 0.1], turn: [1.2, 0, 0] });
    s.tube(SALT, 0.1, 0.055, 0.12, 8, { at: [0, 0.07, 0.25], turn: [1.35, 0, 0] }).tube(MOUTH, 0.075, 0.075, 0.02, 8, { at: [0, 0.085, 0.31], turn: [1.35, 0, 0], shade: 0 });
    for (const x of [-0.08, 0.08]) s.ball(EYE, 0.034, 1, { at: [x, 0.15, 0.2], shade: 0 });
  }, [0, 0.42, 0.13]);
  return rig.done(0.86, ({ time, walk, stride, action, k, tense }) => {
    crawl(legs, stride, walk, time);
    const hurt = action === 'hurt' ? HURT(k) : 0;
    const fill = action === 'shoot' ? (k < 0.35 ? k / 0.35 : Math.exp(-(k - 0.35) * 8)) : tense * 0.4;
    const breath = Math.sin(time * 2.4) * 0.05 + fill * 0.32;
    sac.scale.set(1 + breath, 1 + breath * 0.8, 1 + breath);
    neck.rotation.x = -fill * 0.5 + (action === 'shoot' && k > 0.35 ? Math.exp(-(k - 0.35) * 7) * 0.7 : 0) + Math.sin(time * 1.4) * 0.08;
    rig.body.position.set(0, Math.sin(time * 2.4) * 0.015, -hurt * 0.15);
    rig.body.rotation.x = -hurt * 0.4;
  });
};

const drudge = (): Figure => {
  const rig = new Rig('drudge');
  const hips = rig.part((s) => s.box(IRON, 0.36, 0.16, 0.26, { rough: 0.02 }), [0, 0.38, 0]);
  const leg = (side: number) => rig.part((s) => {
    s.taper(SALT_DARK, 0.17, 0.3, 0.18, 0.85, { at: [0, -0.14, 0], rough: 0.018 }).box(SALT, 0.2, 0.13, 0.26, { at: [0, -0.31, 0.03], rough: 0.025 });
  }, [0.12 * side, 0, 0], hips, side + 4);
  const legs = [leg(-1), leg(1)] as const;
  const chest = rig.part((s) => {
    s.taper(SALT, 0.42, 0.44, 0.32, 1.25, { at: [0, 0.2, 0], rough: 0.03, shade: 0.5 });
    s.box(PLUM, 0.2, 0.2, 0.06, { at: [0, 0.17, 0.17], rough: 0.02 });
    for (let i = 0; i < 3; i++) s.box(SALT, 0.26, 0.022, 0.03, { at: [0, 0.1 + i * 0.07, 0.205] });
    s.crystals(SALT, 7, 0.16, 0.36, [-0.18, 0.36, -0.06]).crystals(SALT_DARK, 4, 0.09, 0.22, [0.2, 0.38, -0.05]);
  }, [0, 0.06, 0], hips, 3);
  const head = rig.part((s) => {
    s.ball(SALT_DARK, 0.15, 1, { at: [0, 0.07, 0.05], size: [1, 0.95, 1], rough: 0.02 });
    s.box(MOUTH, 0.12, 0.06, 0.04, { at: [0, 0.005, 0.175], shade: 0 });
    s.ball(EYE, 0.034, 1, { at: [-0.055, 0.09, 0.175], shade: 0 }).ball(EYE, 0.024, 1, { at: [0.06, 0.095, 0.17], shade: 0 });
  }, [0.02, 0.43, 0.1], chest);
  const arm = (side: number, big: number) => rig.part((s) => {
    s.taper(FLESH, 0.12, 0.3, 0.13, 1.2, { at: [0, -0.13, 0], rough: 0.012 });
    s.ball(SALT, 0.15 * big, 1, { at: [0, -0.36, 0.02], size: [1, 1.15, 1], rough: 0.035 }).crystals(SALT, big > 1 ? 6 : 3, 0.1, 0.2 * big, [0, -0.4, 0.07]);
  }, [0.29 * side, 0.36, 0], chest, side + 7);
  const arms = [arm(-1, 0.85), arm(1, 1.25)] as const;
  return rig.done(1.22, ({ time, walk, stride, action, k, tense }) => {
    const swing = Math.sin(stride * 5) * walk;
    const b = action === 'strike' ? blow(k) : 0;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    legs[0].rotation.x = swing * 0.6;
    legs[1].rotation.x = -swing * 0.6;
    hips.rotation.z = swing * 0.09;
    hips.position.y = 0.38 + Math.abs(swing) * 0.03;
    chest.rotation.set(0.16 + Math.sin(time * 1.3) * 0.03 + b * 0.35 - hurt * 0.4, -b * 0.4, 0);
    head.rotation.set(-0.1 + Math.sin(time * 0.9) * 0.06, Math.sin(time * 0.5) * 0.2, Math.sin(time * 0.7) * 0.12);
    arms[0].rotation.set(-0.15 + swing * 0.4 - Math.max(0, b) * 1.1, 0, -0.18);
    arms[1].rotation.set(-0.2 - swing * 0.4 - tense * 0.9 + b * 0.4 - (action === 'strike' && k < 0.4 ? 1.5 * Math.sin((k / 0.4) * Math.PI) : 0) - Math.max(0, b) * 0.9, 0, 0.18 + tense * 0.1);
    rig.body.position.z = Math.max(0, b) * 0.18 - hurt * 0.1;
  });
};

const wickeater = (): Figure => {
  const rig = new Rig('wickeater');
  const bell = rig.part((s) => {
    s.ball(0x6d6fa8, 0.25, 2, { size: [1, 0.72, 1], shade: 0.6 }).ball(0xb7b9e6, 0.12, 1, { at: [0, 0.12, 0], size: [1, 0.6, 1] });
    for (let i = 0; i < 8; i++) s.ball(SALT, 0.045, 0, { at: [Math.cos(i * 0.785) * 0.23, -0.05, Math.sin(i * 0.785) * 0.23] });
    s.ball(0x14101c, 0.1, 1, { at: [0, -0.07, 0.17], size: [1, 0.8, 0.6] }).ball(EYE, 0.045, 1, { at: [0, -0.06, 0.225], shade: 0 });
  });
  const strands = Array.from({ length: 6 }, (_, i) => rig.part((s) => {
    for (let j = 0; j < 4; j++) s.ball(j === 3 ? SALT : 0x8f7fb8, 0.034 - j * 0.004, 0, { at: [0, -0.05 - j * 0.085, 0] });
  }, [Math.cos(i * 1.047) * 0.12, -0.1, Math.sin(i * 1.047) * 0.12]));
  return rig.done(1.2, ({ time, walk, action, k }) => {
    const beat = Math.sin(time * 3.2);
    const b = action === 'strike' ? blow(k) : 0;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    bell.scale.set(1 + beat * 0.07, 1 - beat * 0.09, 1 + beat * 0.07);
    rig.body.position.set(0, 0.78 + beat * 0.05 - Math.max(0, b) * 0.2, b * 0.4 - hurt * 0.2);
    rig.body.rotation.x = walk * 0.35 + b * 0.5 - hurt * 0.6;
    strands.forEach((one, i) => one.rotation.set(Math.sin(time * 2.5 + i) * 0.25 + walk * 0.5 - Math.max(0, b) * 1.2, 0, Math.cos(time * 2.1 + i * 1.7) * 0.22));
  });
};

const angler = (): Figure => {
  const rig = new Rig('angler');
  const legs = legsOf(rig, 2, 0.17, 0.24, FLESH, 0.16);
  const body = rig.part((s) => {
    s.ball(0x3f5f73, 0.32, 1, { at: [0, 0.05, -0.08], size: [1, 0.85, 1.15], shade: 0.5 });
    s.ball(SALT, 0.26, 1, { at: [0, 0.2, -0.16], size: [1.05, 0.55, 1], rough: 0.03 }).crystals(SALT, 5, 0.14, 0.2, [0, 0.27, -0.2]);
    s.ball(MOUTH, 0.24, 1, { at: [0, 0.02, 0.17], size: [1.08, 0.62, 0.7], shade: 0 });
    for (const x of [-0.2, 0.2]) s.ball(EYE, 0.045, 1, { at: [x, 0.19, 0.13], shade: 0 });
    for (let i = 0; i < 6; i++) s.cone(SALT, 0.028, 0.12, 4, { at: [-0.175 + i * 0.07, 0.11, 0.31 - Math.abs(i - 2.5) * 0.02], turn: [Math.PI, 0, 0] });
  }, [0, 0.26, 0]);
  const jaw = rig.part((s) => {
    s.ball(0x3f5f73, 0.25, 1, { at: [0, -0.02, 0.1], size: [1.08, 0.38, 0.95] });
    for (let i = 0; i < 5; i++) s.cone(SALT, 0.03, 0.14, 4, { at: [-0.15 + i * 0.075, 0.09, 0.3 - Math.abs(i - 2) * 0.025] });
  }, [0, 0.16, 0.08]);
  const rod = rig.part((s) => {
    s.tube(FLESH, 0.016, 0.026, 0.42, 5, { at: [0, 0.2, 0.02], turn: [0.15, 0, 0] }).tube(FLESH, 0.012, 0.016, 0.26, 5, { at: [0, 0.4, 0.16], turn: [1.35, 0, 0] });
    s.ball(0xffd76a, 0.065, 1, { at: [0, 0.38, 0.31], shade: 0 });
  }, [0, 0.4, -0.02]);
  return rig.done(0.98, ({ time, walk, stride, action, k, tense }) => {
    crawl(legs, stride, walk, time);
    const open = action === 'shoot' ? bump(k) : 0.15 + tense * 0.3 + Math.sin(time * 1.5) * 0.08;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    jaw.rotation.x = open * 0.7;
    body.rotation.x = -open * 0.22;
    rod.rotation.set(Math.sin(time * 1.7) * 0.12 + (action === 'shoot' ? bump(k) * 0.9 : 0), Math.sin(time * 1.1) * 0.2, 0);
    rig.body.position.set(0, Math.sin(time * 2) * 0.012, (action === 'shoot' ? bump(k) * 0.12 : 0) - hurt * 0.14);
    rig.body.rotation.x = -hurt * 0.35;
  });
};

const burr = (): Figure => {
  const rig = new Rig('burr');
  const ball = rig.part((s) => {
    s.ball(0xa8483a, 0.2, 1, { shade: 0.4 });
    for (let i = 0; i < 26; i++) {
      const y = 1 - (i / 25) * 2;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.4;
      const n = [Math.cos(a) * r, y, Math.sin(a) * r] as const;
      s.cone(i % 3 === 0 ? SALT : 0xe07a4f, 0.035, 0.2, 4, { at: [n[0] * 0.26, n[1] * 0.26, n[2] * 0.26], turn: [Math.acos(y) * Math.cos(Math.PI / 2 - a), 0, -Math.acos(y) * Math.sin(Math.PI / 2 - a) || 0], shade: 0.2 });
    }
    s.ball(EYE, 0.05, 1, { at: [-0.06, 0.05, 0.18], shade: 0 }).ball(EYE, 0.035, 1, { at: [0.08, 0.02, 0.18], shade: 0 });
  }, [0, 0.32, 0]);
  return rig.done(0.66, ({ time, walk, stride, action, k, tense }) => {
    const swell = action === 'burst' ? k * 0.9 : tense * (0.1 + 0.08 * Math.sin(time * 9)) + Math.sin(time * 2.6) * 0.03;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    ball.scale.setScalar(1 + swell);
    ball.rotation.x = walk > 0 ? stride * 4 : Math.sin(time * 1.3) * 0.08;
    ball.position.y = 0.32 + Math.abs(Math.sin(stride * 6)) * 0.1 * walk;
    rig.body.position.z = -hurt * 0.15;
  });
};

const hullback = (): Figure => {
  const rig = new Rig('hullback');
  const legs = legsOf(rig, 3, 0.24, 0.32, RUST, 0.2);
  const hull = rig.part((s) => {
    // Half of a rowing boat, worn like a shell.
    for (let i = 0; i < 5; i++) s.taper(i % 2 ? 0x6b4a33 : 0x7f5a3d, 0.74 - i * 0.12, 0.13, 0.86 - i * 0.12, 0.88, { at: [0, 0.06 + i * 0.115, -0.05 - i * 0.02], rough: 0.012 });
    s.box(0x3c2a1e, 0.05, 0.08, 0.9, { at: [0, 0.6, -0.1] }).taper(IRON, 0.2, 0.34, 0.12, 0.6, { at: [0, 0.18, 0.44], turn: [0.35, 0, 0] });
    s.crystals(SALT, 8, 0.24, 0.32, [0.12, 0.46, -0.24]).crystals(SALT, 4, 0.12, 0.2, [-0.24, 0.32, 0.1]);
  }, [0, 0.24, 0], rig.body, 5);
  const head = rig.part((s) => {
    s.ball(PLUM, 0.17, 1, { size: [1.2, 0.7, 1] });
    for (const x of [-0.11, 0.11]) s.ball(EYE, 0.042, 1, { at: [x, 0.06, 0.13], shade: 0 });
    for (const x of [-0.17, 0.17]) s.cone(SALT, 0.06, 0.34, 5, { at: [x, -0.02, 0.24], turn: [Math.PI / 2, 0, x * 1.5] });
  }, [0, 0.2, 0.36]);
  return rig.done(1.05, ({ time, walk, stride, action, k, tense }) => {
    crawl(legs, stride * 0.8, walk, time);
    const b = action === 'strike' ? blow(k) : 0;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    hull.position.y = 0.24 + Math.sin(time * 1.6) * 0.012;
    hull.rotation.set(b * 0.2 + tense * 0.09 - hurt * 0.12, 0, Math.sin(stride * 9) * 0.05 * walk);
    head.position.z = 0.36 + Math.max(0, b) * 0.18 - tense * 0.05;
    head.rotation.y = Math.sin(time * 0.8) * 0.18;
    rig.body.position.z = b * 0.28 - tense * 0.05;
  });
};

const bloom = (): Figure => {
  const rig = new Rig('bloom');
  rig.part((s) => {
    s.ball(SALT_DARK, 0.4, 1, { at: [0, 0.03, 0], size: [1.05, 0.4, 1.05], rough: 0.04 });
    s.crystals(SALT, 11, 0.36, 0.62, [0, 0.04, 0]);
  }, [0, 0, 0], rig.body, 9);
  const petals = Array.from({ length: 6 }, (_, i) => {
    const turn = rig.part(() => undefined, [0, 0.34, 0]);
    turn.rotation.y = (i / 6) * Math.PI * 2;
    return rig.part((s) => s.taper(0xb5486a, 0.2, 0.36, 0.05, 0.35, { at: [0, 0.18, 0], shade: 0.5 }).cone(SALT, 0.03, 0.12, 4, { at: [0, 0.4, 0] }), [0, 0, 0.12], turn);
  });
  const heart = rig.part((s) => s.ball(0xffb03a, 0.13, 1, { shade: 0.1 }), [0, 0.44, 0]);
  return rig.done(0.95, ({ time, action, k }) => {
    const open = 0.55 + Math.sin(time * 1.1) * 0.12 + (action === 'raise' ? bump(k) * 0.6 : 0) - (action === 'hurt' ? HURT(k) * 0.6 : 0);
    petals.forEach((petal) => (petal.rotation.x = open));
    heart.scale.setScalar(1 + Math.sin(time * 4) * 0.1);
  });
};

/** A giant hermit crab that lives in the bell of the drowned chapel. */
const toll = (): Figure => {
  const rig = new Rig('toll');
  const legs = legsOf(rig, 4, 0.42, 0.52, PLUM, 0.32);
  legs.forEach((leg, i) => (leg.position.z = (Math.floor(i / 2) - 1.5) * 0.3));
  const bell = rig.part((s) => {
    s.tube(0xa8803a, 0.2, 0.34, 0.24, 12, { at: [0, 1.18, 0] }).tube(0xb98d42, 0.34, 0.5, 0.56, 12, { at: [0, 0.78, 0], shade: 0.4 }).tube(0x967031, 0.5, 0.78, 0.4, 12, { at: [0, 0.3, 0], shade: 0.5 });
    s.ring(0xd6aa58, 0.76, 0.05, { at: [0, 0.12, 0], turn: [Math.PI / 2, 0, 0] }).ring(0x7f5e28, 0.47, 0.03, { at: [0, 0.55, 0], turn: [Math.PI / 2, 0, 0] });
    s.ring(IRON, 0.13, 0.045, { at: [0, 1.4, 0] });
    s.crystals(SALT, 9, 0.3, 0.5, [-0.36, 0.55, -0.25]).crystals(SALT, 6, 0.2, 0.36, [0.42, 0.42, -0.18]);
  }, [0, 0.34, -0.1], rig.body, 11);
  const face = rig.part((s) => {
    s.ball(PLUM, 0.34, 1, { size: [1.25, 0.62, 0.9] });
    for (const x of [-0.2, 0.2]) s.tube(PLUM, 0.03, 0.045, 0.24, 5, { at: [x, 0.2, 0.18], turn: [0.35, 0, -x] }).ball(EYE, 0.075, 1, { at: [x * 1.15, 0.33, 0.23], shade: 0 });
    for (let i = 0; i < 5; i++) s.cone(SALT, 0.035, 0.2, 4, { at: [-0.18 + i * 0.09, -0.12, 0.27], turn: [2.8, 0, 0] });
  }, [0, 0.36, 0.55]);
  const claw = (side: number, big: number) => rig.part((s) => {
    s.tube(PLUM, 0.09, 0.11, 0.42, 6, { at: [0, 0, 0.18], turn: [Math.PI / 2, 0, 0] });
    s.ball(0x9a5f80, 0.24 * big, 1, { at: [0, 0, 0.5], size: [0.8, 0.65, 1.2] });
    s.cone(SALT, 0.1 * big, 0.46 * big, 5, { at: [0.09, 0, 0.82], turn: [Math.PI / 2, 0, 0.2] }).cone(SALT, 0.08 * big, 0.38 * big, 5, { at: [-0.11, 0, 0.78], turn: [Math.PI / 2, 0, -0.2] });
  }, [0.56 * side, 0.42, 0.34]);
  const claws = [claw(-1, 0.85), claw(1, 1.15)] as const;
  return rig.done(1.9, ({ time, walk, stride, action, k, tense }) => {
    crawl(legs, stride * 0.6, walk, time);
    const ring = action === 'raise' ? Math.sin(k * 26) * (1 - k) : 0;
    const b = action === 'strike' ? blow(k) : 0;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    bell.rotation.set(ring * 0.1 - hurt * 0.12, 0, ring * 0.22 + Math.sin(time * 1.2) * 0.02);
    rig.body.position.y = Math.sin(time * 1.4) * 0.02 + Math.max(0, -b) * 0.25 - Math.max(0, b) * 0.08;
    face.rotation.set(Math.sin(time * 1.1) * 0.05 - hurt * 0.2, Math.sin(time * 0.6) * 0.12, 0);
    claws.forEach((one, i) => one.rotation.set(-0.12 - tense * 0.25 + Math.sin(time * 2 + i * 2) * 0.05 - Math.max(0, -b) * 2 + Math.max(0, b) * 0.35, (i === 0 ? -1 : 1) * 0.12, 0));
  });
};

/** One of three tall figures of salt that sing. */
const choir = (): Figure => {
  const rig = new Rig('choir');
  rig.part((s) => {
    s.taper(SALT, 0.62, 0.8, 0.5, 0.55, { at: [0, 0.4, 0], rough: 0.035, shade: 0.55 }).crystals(SALT_DARK, 8, 0.4, 0.3, [0, 0, 0]);
    for (const x of [-0.12, 0, 0.12]) s.box(SALT_DARK, 0.03, 0.6, 0.03, { at: [x, 0.36, 0.23 - Math.abs(x) * 0.2], turn: [-0.14, 0, 0] });
  }, [0, 0, 0], rig.body, 13);
  const head = rig.part((s) => {
    s.ball(SALT, 0.24, 1, { size: [0.85, 1.2, 0.9], rough: 0.02 }).box(MOUTH, 0.03, 0.06, 0.03, { at: [-0.08, 0.08, 0.19], shade: 0 }).box(MOUTH, 0.03, 0.06, 0.03, { at: [0.08, 0.08, 0.19], shade: 0 });
    for (let i = 0; i < 7; i++) s.cone(SALT, 0.045, 0.34 - Math.abs(i - 3) * 0.05, 4, { at: [-0.2 + i * 0.066, 0.36 - Math.abs(i - 3) * 0.045, -0.06], turn: [0, 0, -(i - 3) * 0.2] });
  }, [0, 1.02, 0.02]);
  const mouth = rig.part((s) => s.ball(0xffa63d, 0.07, 1, { shade: 0 }), [0, -0.08, 0.2], head);
  const arm = (side: number) => rig.part((s) => s.taper(SALT_DARK, 0.09, 0.44, 0.09, 1.4, { at: [0, -0.2, 0], rough: 0.012 }).cone(SALT, 0.05, 0.18, 4, { at: [0, -0.48, 0], turn: [Math.PI, 0, 0] }), [0.24 * side, 0.76, 0.05]);
  const arms = [arm(-1), arm(1)] as const;
  return rig.done(1.55, ({ time, action, k, tense }) => {
    const sing = action === 'shoot' ? bump(k) : tense * 0.35 + Math.sin(time * 2.2) * 0.1;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    mouth.scale.set(1, 1 + sing * 1.8, 1);
    head.rotation.set(-sing * 0.35 - hurt * 0.5, Math.sin(time * 0.7) * 0.12, Math.sin(time * 0.9) * 0.05);
    arms.forEach((one, i) => one.rotation.set(-0.5 - sing * 1.3, 0, (i === 0 ? -1 : 1) * (0.2 + sing * 0.7)));
    rig.body.rotation.x = -hurt * 0.12;
    rig.body.rotation.z = Math.sin(time * 0.8) * 0.02;
  });
};

/** The last one: a head like a wreck, wrapped around what is left of the great lamp. */
const undertow = (): Figure => {
  const rig = new Rig('undertow');
  const head = rig.part((s) => {
    s.ball(0x274653, 0.78, 2, { at: [0, 0.55, -0.1], size: [1.15, 0.95, 1], shade: 0.6 });
    s.ball(SALT, 0.7, 1, { at: [0, 0.95, -0.28], size: [1.15, 0.6, 0.95], rough: 0.06 });
    s.crystals(SALT, 14, 0.6, 0.85, [0, 1.12, -0.3]);
    for (const [x, y, r] of [[-0.42, 0.72, 0.1], [0.42, 0.72, 0.1], [-0.24, 0.9, 0.065], [0.24, 0.9, 0.065], [-0.6, 0.55, 0.06], [0.6, 0.55, 0.06]] as const) s.ball(EYE, r, 1, { at: [x, y, 0.56 - Math.abs(x) * 0.22], shade: 0 });
    for (let i = 0; i < 8; i++) s.cone(SALT, 0.055, 0.32, 4, { at: [-0.35 + i * 0.1, 0.47, 0.63 - Math.abs(i - 3.5) * 0.03], turn: [Math.PI, 0, 0] });
  }, [0, 0.05, 0], rig.body, 17);
  const jaw = rig.part((s) => {
    s.ball(MOUTH, 0.46, 1, { at: [0, 0, 0.12], size: [1.1, 0.45, 0.8], shade: 0 }).ball(0x274653, 0.5, 1, { at: [0, -0.1, 0.12], size: [1.15, 0.4, 0.95] });
    for (let i = 0; i < 7; i++) s.cone(SALT, 0.05, 0.26, 4, { at: [-0.3 + i * 0.1, 0.14, 0.55 - Math.abs(i - 3) * 0.035] });
  }, [0, 0.32, 0.12]);
  const light = rig.part((s) => s.ball(0xffb84d, 0.17, 1, { shade: 0 }), [0, 0.05, 0.3], jaw);
  const tentacle = (side: number, z: number, size: number) => {
    const joints: Group[] = [];
    let parent: Group = rig.body;
    for (let i = 0; i < 6; i++) {
      const thick = (0.17 - i * 0.024) * size;
      const joint = rig.part((s) => {
        s.tube(0x31566a, thick * 0.85, thick, 0.3 * size, 7, { at: [0, 0.15 * size, 0], shade: 0.2 }).ball(SALT, thick * 0.5, 0, { at: [side * thick, 0.14 * size, 0] });
        if (i === 5) s.cone(SALT, thick, 0.24, 5, { at: [0, 0.4 * size, 0] });
      }, i === 0 ? [side * 0.72, 0, z] : [0, 0.28 * size, 0], parent);
      joints.push(joint);
      parent = joint;
    }
    return { side, joints };
  };
  const arms = [tentacle(-1, 0.42, 1), tentacle(1, 0.42, 1), tentacle(-1, -0.3, 1.25), tentacle(1, -0.3, 1.25)];
  return rig.done(2.1, ({ time, action, k, tense }) => {
    const roar = action === 'shoot' || action === 'raise' ? bump(k) : 0.1 + tense * 0.12 + Math.sin(time * 1.2) * 0.05;
    const b = action === 'strike' ? blow(k) : 0;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    jaw.rotation.x = roar * 0.6;
    light.scale.setScalar(1 + Math.sin(time * 5) * 0.12 + roar * 0.4);
    head.rotation.set(-roar * 0.16 - hurt * 0.2, Math.sin(time * 0.5) * 0.07, Math.sin(time * 0.8) * 0.03);
    rig.body.position.y = Math.sin(time * 1.1) * 0.05;
    arms.forEach(({ side, joints }, arm) => joints.forEach((joint, i) => {
      const wave = Math.sin(time * 1.7 - i * 0.7 + arm * 1.4) * 0.16;
      const slam = arm < 2 ? b * 0.32 : action === 'raise' ? -bump(k) * 0.12 : 0;
      joint.rotation.set(slam + wave * 0.4, 0, -side * (i === 0 ? 0.55 : -0.2 + tense * 0.05) + wave);
    }));
  });
};

/** A cuttlefish of cold ink that drifts over the sand with a cloak of darkness around it. */
const murk = (): Figure => {
  const rig = new Rig('murk');
  const INK = 0x232a4a;
  const body = rig.part((s) => {
    s.ball(INK, 0.24, 2, { at: [0, 0.12, -0.02], size: [1, 1.35, 0.9], shade: 0.6 }).ball(0x394273, 0.15, 1, { at: [0, 0.34, -0.05], size: [1, 1.2, 0.9] });
    s.crystals(0x59659c, 6, 0.12, 0.3, [0, 0.42, -0.08]);
    for (const x of [-0.1, 0.1]) s.ball(0xbfe6ff, 0.062, 1, { at: [x, 0.14, 0.185], size: [1.1, 0.8, 0.6], shade: 0, glow: 1.6 }).ball(0x0c1024, 0.024, 1, { at: [x * 0.9, 0.135, 0.225], shade: 0 });
  });
  const arms = Array.from({ length: 9 }, (_, i) => rig.part((s) => {
    for (let j = 0; j < 5; j++) s.ball(j > 3 ? 0x59659c : INK, 0.06 - j * 0.008, 0, { at: [0, -0.04 - j * 0.085, 0] });
  }, [Math.cos(i * 0.698) * 0.15, -0.06, Math.sin(i * 0.698) * 0.13]));
  return rig.done(1.2, ({ time, walk, action, k, tense }) => {
    const b = action === 'strike' ? blow(k) : 0;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    const beat = Math.sin(time * 1.9);
    rig.body.position.set(0, 0.58 + beat * 0.05, b * 0.35 - hurt * 0.18);
    rig.body.rotation.x = walk * 0.3 + b * 0.4 - hurt * 0.5;
    body.scale.set(1 - beat * 0.04, 1 + beat * 0.05, 1);
    arms.forEach((one, i) => {
      const angle = i * 0.698;
      const wide = 0.35 + tense * 0.15 + beat * 0.12 - Math.max(0, b) * 0.6;
      one.rotation.set(-Math.sin(angle) * wide + Math.sin(time * 2.3 + i) * 0.12 + walk * 0.4, 0, Math.cos(angle) * wide + Math.cos(time * 2 + i * 1.6) * 0.12);
    });
  });
};

/** A mother crab with a back full of eggs. Something in there is already awake. */
const brood = (): Figure => {
  const rig = new Rig('brood');
  const legs = legsOf(rig, 3, 0.2, 0.3, 0x8a5a4a, 0.2);
  const shell = rig.part((s) => {
    s.ball(0x8a5a4a, 0.3, 1, { size: [1.1, 0.55, 1.05] });
    for (const x of [-0.1, 0.1]) s.ball(EYE, 0.05, 1, { at: [x, 0.08, 0.3], shade: 0 });
    s.crystals(SALT, 4, 0.1, 0.16, [0, 0.1, 0.16]);
  }, [0, 0.24, 0], rig.body, 21);
  const eggs = rig.part((s) => {
    for (const [x, y, z, r] of [[0, 0.13, -0.08, 0.2], [-0.19, 0.06, -0.02, 0.15], [0.2, 0.06, -0.03, 0.15], [-0.1, 0.07, -0.25, 0.14], [0.12, 0.08, -0.26, 0.14], [0.02, 0.27, -0.16, 0.13]] as const) {
      s.ball(0xe8a25c, r, 2, { at: [x, y, z], shade: 0.4 });
      s.ball(0x3c2430, r * 0.34, 1, { at: [x * 1.1, y + r * 0.62, z + r * 0.55], shade: 0 }).ball(EYE, r * 0.14, 0, { at: [x * 1.1 - 0.02, y + r * 0.72, z + r * 0.8], shade: 0 });
    }
  }, [0, 0.36, 0]);
  const claws = [-1, 1].map((side) => rig.part((s) => {
    s.ball(0xa86a52, 0.11, 1, { at: [0, 0, 0.12], size: [0.8, 0.7, 1.2] }).cone(SALT, 0.045, 0.2, 5, { at: [0.035, 0, 0.27], turn: [Math.PI / 2, 0, 0.15] }).cone(SALT, 0.035, 0.16, 5, { at: [-0.045, 0, 0.25], turn: [Math.PI / 2, 0, -0.15] });
  }, [0.26 * side, 0.22, 0.2]));
  return rig.done(0.86, ({ time, walk, stride, action, k, tense }) => {
    crawl(legs, stride * 0.8, walk, time);
    const b = action === 'strike' ? blow(k) : 0;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    shell.position.y = 0.24 + Math.sin(time * 2.2) * 0.015;
    eggs.scale.set(1 + Math.sin(time * 3.1) * 0.03, 1 + Math.sin(time * 3.1 + 1) * 0.06, 1);
    eggs.rotation.z = Math.sin(stride * 9) * 0.1 * walk;
    rig.body.position.z = b * 0.3 - hurt * 0.14;
    claws.forEach((one, i) => one.rotation.set(-0.2 - tense * 0.5 + b * 0.5 + Math.sin(time * 3 + i) * 0.07, (i === 0 ? -1 : 1) * (0.3 - Math.max(0, b) * 0.5), 0));
  });
};

/** Tall, thin and careful, with a warm light in its belly. */
const tender = (): Figure => {
  const rig = new Rig('tender');
  const GREEN = 0x5c8f7d;
  const legs = legsOf(rig, 2, 0.07, 0.42, GREEN, 0.3);
  const trunk = rig.part((s) => {
    s.taper(GREEN, 0.2, 0.42, 0.18, 0.7, { at: [0, 0.2, 0], shade: 0.5 }).ball(0xa8ffc0, 0.115, 2, { at: [0, 0.13, 0.075], shade: 0, glow: 1.5 });
    for (let i = 0; i < 3; i++) s.box(SALT, 0.24 - i * 0.03, 0.03, 0.2 - i * 0.02, { at: [0, 0.26 + i * 0.07, 0] });
  }, [0, 0.34, 0]);
  const head = rig.part((s) => {
    s.ball(SALT, 0.13, 1, { size: [0.9, 1, 1.05], rough: 0.012 }).cone(SALT_DARK, 0.055, 0.3, 5, { at: [0, -0.04, 0.22], turn: [Math.PI / 2 + 0.35, 0, 0] });
    for (const x of [-0.07, 0.07]) s.ball(0xa8ffc0, 0.036, 1, { at: [x, 0.035, 0.1], shade: 0, glow: 1.4 });
    for (const x of [-0.05, 0, 0.05]) s.cone(SALT, 0.025, 0.17, 4, { at: [x, 0.15, -0.05], turn: [-0.5, 0, -x * 5] });
  }, [0, 0.5, 0.03], trunk);
  const arms = [-1, 1].map((side) => rig.part((s) => {
    s.tube(GREEN, 0.02, 0.028, 0.32, 5, { at: [side * 0.1, 0.02, 0.1], turn: [1, 0, -side * 0.7] }).cone(SALT, 0.02, 0.24, 4, { at: [side * 0.18, 0.06, 0.32], turn: [Math.PI / 2, 0, side * 0.2] });
  }, [0.12 * side, 0.32, 0.02], trunk));
  return rig.done(1.18, ({ time, walk, stride, action, k }) => {
    crawl(legs, stride * 0.8, walk, time);
    const hurt = action === 'hurt' ? HURT(k) : 0;
    trunk.rotation.set(0.1 + Math.sin(time * 1.2) * 0.05 - hurt * 0.5, 0, Math.sin(time * 0.9) * 0.05);
    head.rotation.set(0.15 + Math.sin(time * 1.6) * 0.12, Math.sin(time * 0.8) * 0.5, 0);
    arms.forEach((one, i) => one.rotation.set(Math.sin(time * 5 + i * 1.6) * 0.18 - 0.15, 0, 0));
    rig.body.position.set(0, Math.sin(time * 2) * 0.015, -hurt * 0.15);
  });
};

/** The pump of the rig. Something moved into the boiler, and the drill has been turning ever since. */
const auger = (): Figure => {
  const rig = new Rig('auger');
  const legs = legsOf(rig, 4, 0.5, 0.5, 0x59646b, 0.3);
  legs.forEach((leg, i) => (leg.position.z = (Math.floor(i / 2) - 1.5) * 0.32 - 0.1));
  const boiler = rig.part((s) => {
    s.tube(0xb8622f, 0.56, 0.56, 1.15, 14, { at: [0, 0.3, -0.2], turn: [Math.PI / 2, 0, 0], shade: 0.4 });
    for (const z of [-0.7, -0.25, 0.25]) s.tube(0x4a565c, 0.59, 0.59, 0.09, 14, { at: [0, 0.3, z], turn: [Math.PI / 2, 0, 0], shade: 0.2 });
    s.tube(0xe8dcc0, 0.27, 0.27, 0.04, 14, { at: [0, 0.875, -0.45] }).ring(0x2b3942, 0.085, 0.024, { at: [0, 0.9, -0.5], turn: [Math.PI / 2, 0, 0] }).box(0x2b3942, 0.045, 0.02, 0.2, { at: [0.085, 0.9, -0.4], shade: 0 });
    // A chimney, bent, and salt that grew over the seams.
    s.tube(0x4a565c, 0.12, 0.14, 0.5, 9, { at: [-0.26, 0.95, -0.02], turn: [0.1, 0, 0.25] }).tube(BRASS, 0.16, 0.16, 0.06, 9, { at: [-0.32, 1.19, 0.0], turn: [0.1, 0, 0.25] });
    s.crystals(SALT, 9, 0.28, 0.5, [0.34, 0.66, -0.55]).crystals(SALT, 5, 0.16, 0.3, [-0.42, 0.55, -0.6]);
  }, [0, 0.38, 0], rig.body, 23);
  const face = rig.part((s) => {
    s.tube(0x4a565c, 0.46, 0.56, 0.2, 14, { at: [0, 0, 0], turn: [Math.PI / 2, 0, 0] });
    for (const [x, y, r] of [[-0.27, 0.27, 0.1], [0.27, 0.27, 0.1], [0, 0.4, 0.065]] as const) s.ball(MOUTH, r * 1.25, 1, { at: [x, y, 0.06], size: [1, 1, 0.5], shade: 0 }).ball(0xffa63d, r, 1, { at: [x, y, 0.09], size: [1, 1, 0.6], shade: 0, glow: 2 });
  }, [0, 0.66, 0.46]);
  const drill = rig.part((s) => {
    s.cone(0xaab6bb, 0.36, 0.86, 10, { at: [0, 0, 0.4], turn: [Math.PI / 2, 0, 0], shade: 0.3 });
    // The thread of the drill.
    for (let i = 0; i < 16; i++) {
      const a = i * 0.75;
      const r = 0.36 * (1 - i / 17);
      s.box(0x59646b, 0.13, 0.05, 0.09, { at: [Math.cos(a) * r, Math.sin(a) * r, 0.02 + i * 0.047], turn: [0, 0, a], shade: 0 });
    }
  }, [0, -0.08, 0.1], face);
  return rig.done(1.75, ({ time, walk, stride, action, k, tense }) => {
    crawl(legs, stride * 0.7, walk, time);
    const b = action === 'strike' ? blow(k) : 0;
    const hurt = action === 'hurt' ? HURT(k) : 0;
    const throwing = action === 'raise' ? bump(k) : 0;
    drill.rotation.z = -time * (tense > 0 ? 7 : 1.6) - walk * stride * 20;
    drill.position.z = 0.1 + Math.max(0, b) * 0.2;
    boiler.position.y = 0.38 + Math.sin(time * 9) * 0.008 * (1 + tense) + Math.sin(time * 1.5) * 0.02;
    boiler.rotation.set(-throwing * 0.2 - hurt * 0.12, 0, Math.sin(time * 1.2) * 0.02);
    face.rotation.set(-throwing * 0.3 - hurt * 0.15 + tense * 0.06, Math.sin(time * 0.7) * 0.08, 0);
    face.position.y = 0.66 + Math.sin(time * 1.5) * 0.02;
    rig.body.position.z = b * 0.25 - hurt * 0.08;
  });
};

const BUILD: Record<FoeKind, () => Figure> = { shuck, wheeze, drudge, wickeater, angler, burr, hullback, bloom, toll, choir, undertow, murk, brood, tender, auger };
export const foeFigure = (kind: FoeKind): Figure => BUILD[kind]();
