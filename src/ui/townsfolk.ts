import { f, l, s } from './drawn';

/** People of the town, for the films. A sheet is 200 wide and 320 high with the feet 10 above its lower edge, like the pictures of the crew. */

interface Person {
  coat: string;
  dark: string;
  skirt: boolean;
  tall: number;
  head: string;
  front: string;
}

const face = (skin: string, eyes: string): string => s('M-22 -30Q-25 6 -14 20Q0 31 14 20Q26 4 23 -30Q0 -46 -22 -30z', skin) + f(`M-9 -8a3 4 0 1 0 .1 0zM11 -8a3 4 0 1 0 .1 0z`, '#17121a') + l('M-15 -17Q-10 -21 -4 -18M6 -18Q12 -21 17 -17', 2.6, eyes) + l('M2 -6Q8 2 1 5', 2);

/** What the evening choir wears: white, with a blue collar. */
const SURPLICE = { coat: '#f2f3ee', dark: '#c6d0d3', skirt: true, front: s('M-22 -90Q0 -72 22 -90L27 -72Q0 -52 -27 -72z', '#7f97c4', 2.6) + s('M-7 -72L0 -56L8 -72Q0 -68 -7 -72z', '#c9973f', 2) + l('M-12 -44Q-18 0 -26 32M12 -44Q16 0 22 34', 2, '#93a7ad') };

const PEOPLE: readonly Person[] = [
  // The baker.
  {
    coat: '#e8e2d2', dark: '#c3b99f', skirt: false, tall: 1,
    head: face('#e2a987', '#5b3a22') + s('M-15 9Q-8 3 1 8Q10 3 17 9Q10 16 1 12Q-8 16 -15 9z', '#6a4326', 2.4) + s('M-25 -30C-46 -52 -28 -74 -10 -66C-2 -80 22 -78 24 -64C42 -66 42 -42 25 -30Q0 -40 -25 -30z', '#f5efe0') + l('M-10 -40V-54M8 -41V-56', 2),
    front: s('M-24 -62H24L30 26H-30z', '#fbf7ea', 2.6) + l('M-24 -62L-12 -88M24 -62L12 -88M-14 -14H16', 2.4),
  },
  // A girl with plaits.
  {
    coat: '#c4553f', dark: '#933a2c', skirt: true, tall: 0.76,
    head: s('M-22 -6Q-40 8 -34 40L-24 38Q-24 14 -14 4zM22 -6Q40 8 34 40L24 38Q24 14 14 4z', '#d9a23c') + face('#eab794', '#9c6f22') + s('M-27 -8C-34 -52 -8 -58 2 -56C24 -58 34 -38 27 -8Q18 -30 2 -34Q-16 -32 -27 -8z', '#d9a23c') + s('M-36 34L-22 32L-24 42L-34 44zM36 34L22 32L24 42L34 44z', '#5b86ab', 2.2) + l('M-5 15Q2 20 9 14', 2.4),
    front: s('M-14 -92Q0 -78 14 -92L10 -76Q0 -70 -10 -76z', '#f3ead4', 2.4) + l('M0 -70V-20', 2.2),
  },
  // The harbour master.
  {
    coat: '#4f6d5c', dark: '#364d40', skirt: false, tall: 1.06,
    head: s('M-24 0Q-30 36 0 46Q30 36 25 0Q0 14 -24 0z', '#8d6a4a') + face('#c98d66', '#4a3322') + s('M-22 6Q0 -2 23 6Q24 38 0 42Q-24 38 -22 6z', '#8d6a4a') + l('M-6 17Q2 13 10 17', 2.6) + s('M-40 -28Q0 -44 40 -28Q36 -18 0 -24Q-36 -18 -40 -28z', '#2f3540') + s('M-25 -30C-30 -68 -12 -74 0 -74C14 -74 30 -66 25 -30Q0 -42 -25 -30z', '#3d4552') + f('M-26 -42Q0 -52 26 -42V-33Q0 -44 -26 -33z', '#c9973f'),
    front: l('M0 -84V18', 2.6) + s('M-14 -94L-26 -80L-2 -52L22 -80L12 -94L0 -76z', '#364d40', 2.6) + s('M10 -30a4 4 0 1 0 .1 0zM10 -8a4 4 0 1 0 .1 0z', '#c9973f', 1.8),
  },
  // The evening choir: Anna, Per and Little Per.
  {
    ...SURPLICE, tall: 0.98,
    head: s('M-12 -52a14 13 0 1 1 26 0z', '#7a4a30') + face('#e2a987', '#5b3a22') + s('M-27 -2C-36 -48 -12 -60 2 -58C26 -58 36 -42 27 -2Q24 -26 4 -36Q-18 -30 -27 -2z', '#7a4a30') + l('M-6 15Q2 20 10 14', 2.4),
  },
  {
    ...SURPLICE, tall: 1.06,
    head: face('#d39a74', '#3a2a20') + s('M-16 8Q-8 1 1 6Q11 1 18 8Q10 15 1 10Q-8 15 -16 8z', '#4a3322', 2.4) + s('M-26 -14C-34 -52 -14 -62 0 -60C22 -62 34 -46 26 -14Q24 -30 14 -38Q-6 -30 -20 -36Q-25 -28 -26 -14z', '#4a3322'),
  },
  {
    ...SURPLICE, tall: 0.74,
    head: face('#eab794', '#9c6f22') + s('M-26 -12C-38 -40 -26 -52 -18 -54C-14 -64 0 -58 4 -62C14 -64 20 -56 22 -52C36 -46 34 -26 26 -12Q22 -26 14 -34L6 -26L-2 -36L-12 -26Q-22 -26 -26 -12z', '#e0b04a') + l('M-5 14Q2 19 9 13', 2.4),
  },
];

const COATS = [['#5b86ab', '#3d607e'], ['#c4703a', '#8f4c24'], ['#7c8b4e', '#56622f'], ['#8a6aa8', '#62487c'], ['#d3b36a', '#a08243'], ['#a8483a', '#772f26'], ['#4d8586', '#33595b']] as const;
const plain = l('M0 -84V14', 2.4) + s('M-12 -92L-22 -80L0 -58L20 -80L12 -92L0 -78z', '#efe6d2', 2.4);

/** One of the people of the town, waking up. With a number for the coat they wear that one, and there are enough of them for a crowd. */
export const townsperson = (which: number, worn?: number): string => {
  const one = PEOPLE[which % PEOPLE.length]!;
  const [coat, dark] = worn === undefined ? [one.coat, one.dark] : COATS[worn % COATS.length]!;
  const { skirt, tall, head } = one;
  const front = worn === undefined ? one.front : plain;
  const legs = [-15, 15].map((x) => s(`M${x - 10} -66H${x + 10}V-14H${x - 10}z`, skirt ? '#f3ead4' : '#4a4640') + s(`M${x - 12} -18H${x + 11}Q${x + 22} -14 ${x + 21} 0H${x - 12}z`, '#3a2c26')).join('');
  const arm = (side: 1 | -1): string => s(`M${side * 30} -170Q${side * 58} -150 ${side * 50} -98L${side * 34} -100Q${side * 38} -136 ${side * 24} -148z`, side > 0 ? dark : coat) + s(`M${side * 50} -100a10 10 0 1 1 ${side * -17} 0z`, '#dba27e', 2.6);
  const trunk = skirt ? 'M-24 -174Q0 -184 24 -174L28 -110L48 -44Q0 -30 -48 -44L-28 -110z' : 'M-34 -174Q0 -188 34 -174L38 -50Q0 -40 -38 -50z';
  const shade = skirt ? 'M12 -178L24 -174L28 -110L48 -44Q34 -40 22 -39z' : 'M16 -181L34 -174L38 -50Q28 -47 18 -46z';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="320" viewBox="-100 -310 200 320" stroke-linecap="round" stroke-linejoin="round"><g transform="scale(${tall})">${arm(1)}${legs}${s(trunk, coat, 3.4)}${f(shade, dark)}<g transform="translate(0 -84)">${front}</g>${arm(-1)}<g transform="translate(2 -204) scale(1.12)">${head}</g></g></svg>`;
};
