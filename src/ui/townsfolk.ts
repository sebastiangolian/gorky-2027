import type { Feeling } from '../game/missions';
import { brows, eye, f, INK, l, lips, s, type Expression } from './drawn';

/**
 * People of the town, for the films. A sheet is 200 wide and 320 high with the feet 10 above its lower
 * edge, like the pictures of the crew. Heads are drawn like the portraits: 200 wide, turned a little to the right.
 */

interface Arms {
  /** Behind the body, and in front of everything, the face too. */
  far: string;
  near: string;
  /** What only this gesture needs in front of the body. */
  more?: string;
}

interface Person {
  coat: string;
  dark: string;
  skirt: boolean;
  tall: number;
  head: string;
  hat?: string;
  front: string;
  /** What only this one does. */
  does: (coat: string, dark: string) => Arms;
  /** Turned to the left. */
  left?: boolean;
  /** How far the body and the head bend forwards. */
  bend?: number;
}

const HAND = '#dba27e';
const hand = (x: number, y: number): string => s(`M${x - 9} ${y}a9 9.500 0 1 1 18 0a9 9.500 0 1 1 -18 0z`, HAND, 4);
/** A sleeve from the shoulder over the elbow to the wrist, and the hand it ends in. */
const arm = (d: string, sleeve: string, [x, y]: readonly [number, number]): string => hand(x, y) + l(d, 28, INK) + l(d, 19, sleeve);
const HIP = (coat: string): string => arm('M-28 -156L-54 -126L-38 -100', coat, [-30, -94]);
const WAVE = (dark: string): string => arm('M26 -156L58 -172L62 -206', dark, [64, -220]);

/** What people in a crowd do, one after the other. */
const CROWD: readonly Person['does'][] = [
  (coat, dark) => ({ far: WAVE(dark), near: arm('M-28 -156L-42 -124L-38 -98', coat, [-38, -86]) }),
  (coat, dark) => ({ far: arm('M26 -156L44 -124L16 -110', dark, [8, -108]), near: arm('M-28 -156L-46 -122L-14 -108', coat, [-2, -106]) }),
  // A hand over the eyes, to see better.
  (coat, dark) => ({ far: arm('M26 -156L52 -128L38 -102', dark, [32, -96]), near: arm('M-28 -156L-58 -186L-30 -218', coat, [-18, -224]) }),
];

/** A bare head: the ear, the face and what it says. Hair, beards and hats come over it. */
const head = (skin: string, shade: string, hair: string, feeling: Feeling, look: Expression = 'still', iris = '#6a4a2a', lid = 0.3, size = 1): string =>
  s('M68 62C62 92 68 114 84 128C94 136 106 136 114 128C128 116 134 98 133 78L128 54H74z', skin, 5) + f('M69 62C64 92 69 113 85 126C92 132 99 133 104 132C92 124 85 112 83 98C81 84 82 74 88 60z', shade) + s('M73 88C61 80 56 92 60 102C63 111 72 111 77 105z', skin, 3.6)
  + eye({ x: 95, y: 90, size: 1.15 * size, iris, skin, lid }, look, feeling) + eye({ x: 121, y: 89, size: 0.98 * size, iris, skin, lid }, look, feeling)
  + brows(feeling, l('M83 77Q93 70 105 75', 5, hair), l('M114 74Q122 70 130 74', 4.4, hair)) + l('M110 92Q118 101 117 106Q113 110 108 107', 3);
const glad = lips('glad', 107, 116, 12, '');

/** What the evening choir wears: white, with a blue collar. */
const SURPLICE = { coat: '#f2f3ee', dark: '#c6d0d3', skirt: true, front: s('M-22 -90Q4 -72 26 -90L29 -72Q4 -52 -27 -72z', '#7f97c4', 3) + s('M-3 -70L5 -52L13 -70Q5 -66 -3 -70z', '#c9973f', 2.4) + l('M-12 -44Q-18 0 -26 32M14 -44Q18 0 24 34', 2.4, '#93a7ad') };

const TOQUE = s('M66 46C34 30 48 -6 80 2C90 -20 124 -16 130 4C156 4 156 34 134 42Q98 28 66 46z', '#f5efe0', 5) + f('M80 34C60 34 52 18 58 8C42 14 44 34 66 46Q74 40 84 38z', '#cfc7b2') + s('M66 64Q100 44 134 58L134 38Q98 26 64 44z', '#fbf7ea', 4.4) + l('M96 24V6M114 24L118 8', 2.6);
const MOUSTACHE = s('M84 112Q96 101 108 109Q121 101 132 110Q125 121 108 115Q93 123 84 112z', '#6a4326', 3.2);
const BAKER: Person = {
  coat: '#e8e2d2', dark: '#c3b99f', skirt: false, tall: 1,
  head: head('#e2a987', '#bf8260', '#5b3a22', 'glad') + glad + MOUSTACHE + s('M66 60Q60 74 65 88L75 84L78 60z', '#6a4326', 3.4),
  hat: TOQUE,
  front: s('M-22 -62H28L32 26H-28z', '#fbf7ea', 3.2) + l('M-22 -62L-14 -88M28 -62L18 -88M-10 -14H20', 3),
  does: (coat, dark) => ({ far: WAVE(dark), near: HIP(coat) }),
};

const PEOPLE: readonly Person[] = [
  BAKER,
  // A girl with plaits. The last of the salt is on her hand.
  {
    coat: '#c4553f', dark: '#933a2c', skirt: true, tall: 0.78,
    head: s('M70 98Q40 108 34 142L52 148Q60 126 82 116z', '#d9a23c', 4.4) + s('M50 140L32 134L28 160L46 164z', '#5b86ab', 3.4) + head('#eab794', '#cf9270', '#9c6f22', 'glad', 'still', '#4f8f58', 0.15, 1.12) + glad
      + s('M66 92C46 42 74 22 102 22C134 22 148 50 134 82Q130 60 114 50Q94 68 76 66Q70 76 66 92z', '#d9a23c', 5) + l('M84 34Q78 46 80 58M106 26Q112 36 112 46', 2.6, '#a87420') + s('M126 96Q148 108 148 138L134 140Q132 122 120 112z', '#d9a23c', 4) + s('M133 134L150 132L154 156L138 158z', '#5b86ab', 3.4),
    front: s('M-14 -92Q4 -78 18 -92L14 -76Q4 -70 -8 -76z', '#f3ead4', 3) + l('M4 -70V-20', 2.6),
    does: (coat, dark) => ({ far: arm('M22 -154L46 -126L66 -136', dark, [80, -140]) + s('M68 -146L74 -160L80 -154L86 -166L94 -146Q80 -140 68 -146z', '#f6fbfb', 3), near: arm('M-24 -154L-40 -122L-30 -98', coat, [-24, -90]) }),
  },
  // The harbour master, hat off.
  {
    coat: '#4f6d5c', dark: '#364d40', skirt: false, tall: 1.04,
    head: head('#c98d66', '#a06744', '#5d4430', 'calm', 'still', '#5b86ab', 0.45) + s('M65 94C58 130 72 156 100 156C128 154 140 126 134 94Q128 108 118 105Q106 98 94 107Q76 112 65 94z', '#8d6a4a', 5) + f('M65 94C58 130 72 156 100 156C84 146 78 130 76 108z', '#6b4d34') + l('M95 120Q106 128 120 118', 3.4) + l('M90 136Q94 146 98 148M112 134Q112 144 108 148', 2.4, '#5d4430')
      + s('M66 88C52 54 72 32 100 32C128 32 142 50 134 74Q122 54 104 55Q86 56 76 66Q74 78 66 88z', '#8d6a4a', 5),
    hat: s('M46 62Q98 30 152 56Q148 70 100 64Q56 72 46 62z', '#2f3540', 4.4) + s('M66 56C58 14 78 4 100 4C124 4 142 14 134 52Q98 40 66 56z', '#3d4552', 5) + f('M66 40Q100 26 136 38V52Q98 40 66 56z', '#c9973f'),
    front: l('M4 -84V18', 3) + s('M-14 -94L-24 -80L4 -52L26 -80L14 -94L4 -76z', '#364d40', 3.2) + s('M14 -30a4 4 0 1 0 .1 0zM14 -8a4 4 0 1 0 .1 0z', '#c9973f', 2.2),
    does: (coat, dark) => ({ far: `<g transform="translate(-28 -292) rotate(18 90 30) scale(.8)">${PEOPLE[2]!.hat}</g>` + arm('M28 -156L62 -170L66 -206', dark, [68, -222]), near: HIP(coat) }),
  },
  // The evening choir: Anna, Per and Little Per between them.
  {
    ...SURPLICE, tall: 0.98,
    head: s('M66 58C38 60 36 28 58 24C74 20 84 34 82 48z', '#7a4a30', 4.4) + head('#e2a987', '#bf8260', '#5b3a22', 'glad') + glad + s('M66 96C44 50 70 22 102 22C136 22 148 52 134 80Q128 58 108 48Q98 64 78 68Q68 78 66 96z', '#7a4a30', 5) + l('M80 40Q74 50 76 60M104 28Q112 36 114 46', 2.6, '#55301d'),
    does: (coat, dark) => ({ far: arm('M24 -154L54 -142L76 -114', dark, [84, -104]), near: arm('M-28 -156L-46 -122L-14 -108', coat, [-2, -106]) }),
  },
  {
    ...SURPLICE, tall: 1.06, left: true,
    head: head('#d39a74', '#ae7450', '#3a2a20', 'calm') + l('M98 124Q107 130 116 123', 3.2) + s('M84 112Q96 101 108 109Q121 101 132 110Q125 120 108 115Q93 122 84 112z', '#4a3322', 3.2) + s('M66 88C46 44 72 20 102 20C134 20 148 44 134 74Q126 58 120 50Q98 60 84 54Q74 62 74 80z', '#4a3322', 5) + l('M88 30Q80 38 82 48M108 26Q118 32 120 44', 2.6, '#2c1c12'),
    does: (coat, dark) => ({ far: arm('M26 -156L48 -180L66 -172', dark, [76, -166]), near: arm('M-28 -156L-46 -120L-10 -118', coat, [2, -120]) }),
  },
  {
    ...SURPLICE, tall: 0.76,
    head: head('#eab794', '#cf9270', '#9c6f22', 'glad', 'still', '#5b86ab', 0.1, 1.12) + glad + s('M64 88C44 56 56 34 72 32C76 14 98 20 104 14C118 10 130 22 132 32C152 38 146 66 134 78Q128 62 118 52L108 62L98 50L86 62Q74 64 64 88z', '#e0b04a', 5) + l('M80 38Q76 48 80 56M106 24Q112 34 110 46', 2.6, '#a87420'),
    does: (coat, dark) => ({ far: arm('M22 -154L40 -124L16 -110', dark, [8, -108]), near: arm('M-24 -154L-42 -122L-12 -110', coat, [0, -108]) }),
  },
  // The baker once more, and what somebody hears in the last picture of the first chapter.
  {
    ...BAKER, tall: 0.94, bend: 9,
    head: head('#e2a987', '#bf8260', '#5b3a22', 'worried', 'blink') + s('M67 66C64 28 134 24 134 62Q100 54 67 66z', '#e2a987', 5) + MOUSTACHE + s('M66 60Q60 74 65 88L75 84L78 60z', '#6a4326', 3.4),
    hat: `<g transform="rotate(-20 70 60) translate(4 -12) scale(.94)">${TOQUE}</g>`,
    does: (coat) => ({ far: '', near: arm('M-26 -156L-40 -128L-36 -100', coat, [-36, -88]), more: arm('M28 -154L58 -170L8 -178', coat, [-6, -180]) + l('M66 -196L78 -204M70 -184L86 -184M66 -172L78 -164', 3.4, '#f2f6f3') }),
  },
];

const COATS = [['#5b86ab', '#3d607e'], ['#c4703a', '#8f4c24'], ['#7c8b4e', '#56622f'], ['#8a6aa8', '#62487c'], ['#d3b36a', '#a08243'], ['#a8483a', '#772f26'], ['#4d8586', '#33595b']] as const;
const plain = l('M4 -84V14', 2.8) + s('M-12 -92L-20 -80L4 -58L22 -80L14 -92L4 -78z', '#efe6d2', 3);

/** One of the people of the town, waking up. With a number for the coat they wear that one and do what people in a crowd do, and there are enough of them for one. */
export const townsperson = (which: number, worn?: number, gesture = worn): string => {
  const one = PEOPLE[which % PEOPLE.length]!;
  const [coat, dark] = worn === undefined ? [one.coat, one.dark] : COATS[worn % COATS.length]!;
  const { skirt, tall, head: face, hat = '', left = false, bend = 0 } = one;
  const { far, near, more = '' } = (gesture === undefined ? one.does : CROWD[gesture % CROWD.length]!)(coat, dark);
  const legs = [-15, 17].map((x) => s(`M${x - 10} -66H${x + 10}V-14H${x - 10}z`, skirt ? '#f3ead4' : '#4a4640', 4.4) + s(`M${x - 12} -18H${x + 11}Q${x + 24} -14 ${x + 23} 0H${x - 12}z`, '#3a2c26', 4.4)).join('');
  const trunk = skirt ? 'M-24 -174Q0 -184 24 -174L28 -110L50 -44Q0 -28 -46 -46L-28 -110z' : 'M-34 -174Q0 -188 34 -174L38 -50Q0 -40 -38 -50z';
  const shade = skirt ? 'M12 -176L22 -172L26 -110L47 -45Q34 -40 24 -39z' : 'M18 -179L32 -172L36 -52Q28 -47 20 -46z';
  const bare = gesture === undefined && which % PEOPLE.length === 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="320" viewBox="-100 -310 200 320" stroke-linecap="round" stroke-linejoin="round"><g transform="scale(${left ? -tall : tall} ${tall})">${legs}<g transform="rotate(${bend} 0 -60)">${far}${s(trunk, coat, 5)}${f(shade, dark)}<g transform="translate(0 -84)">${one.front && worn === undefined ? one.front : plain}</g><g transform="translate(3 -208) scale(.88) translate(-100 -90)">${face}${bare ? '' : hat}</g>${near}${more}</g></g></svg>`;
};
