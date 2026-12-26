import type { CrewKind } from '../../game/kinds';
import { f, headOf, INK, l, s } from '../../ui/drawn';
import type { Part, Parts } from './puppet';

/**
 * Bodies, backs and tools for the heads of drawn.ts. Everything looks to the right. Joints are at 0, 0:
 * the hip for a torso, the shoulder for an arm, the grip for a tool. Tools point to the right.
 */

export interface Build {
  /** Thigh and shin with the boot. */
  leg: number;
  /** From the hip to the shoulders. */
  torso: number;
  /** Half of the distance between the shoulders and between the hips. */
  shoulder: number;
  hip: number;
  /** Width of the limbs. */
  limb: number;
  head: number;
}

const HIPS = 78;
export const BUILDS: Record<CrewKind, Build> = {
  mara: { leg: 1, torso: 1, shoulder: 34, hip: 15, limb: 1, head: 0.74 },
  rook: { leg: 1, torso: 1.08, shoulder: 46, hip: 20, limb: 1.32, head: 0.76 },
  juno: { leg: 1.04, torso: 0.96, shoulder: 29, hip: 13, limb: 0.9, head: 0.72 },
  hessel: { leg: 0.98, torso: 1.02, shoulder: 37, hip: 15, limb: 1.08, head: 0.74 },
  edda: { leg: 0.8, torso: 0.98, shoulder: 38, hip: 17, limb: 1.12, head: 0.74 },
  tam: { leg: 0.72, torso: 0.72, shoulder: 26, hip: 12, limb: 0.84, head: 0.68 },
};
export const hipHeight = (build: Build): number => HIPS * build.leg + 4;

interface Cloth {
  coat: string;
  dark: string;
  trousers: string;
  trousersDark: string;
  boots: string;
  skin: string;
  cuff?: string;
}
const CLOTHES: Record<CrewKind, Cloth> = {
  mara: { coat: '#f4b92e', dark: '#cf8d17', trousers: '#34506a', trousersDark: '#243a4e', boots: '#2b2f38', skin: '#dda277', cuff: '#cf8d17' },
  rook: { coat: '#33a0a6', dark: '#1f747b', trousers: '#33a0a6', trousersDark: '#1f747b', boots: '#4a3526', skin: '#8a5638', cuff: '#e0a545' },
  juno: { coat: '#e8632f', dark: '#b0431c', trousers: '#e8632f', trousersDark: '#b0431c', boots: '#2b3038', skin: '#f6c9a6', cuff: '#d9a43e' },
  hessel: { coat: '#4463a8', dark: '#2b4176', trousers: '#39404e', trousersDark: '#272c37', boots: '#23222a', skin: '#e3b390', cuff: '#dba63c' },
  edda: { coat: '#469a60', dark: '#2c6b41', trousers: '#7a5341', trousersDark: '#59392c', boots: '#3a2a26', skin: '#eab895', cuff: '#f3ead4' },
  tam: { coat: '#efe7d4', dark: '#c9bda2', trousers: '#7d5d3c', trousersDark: '#5c4229', boots: '#4a3526', skin: '#f8cfae' },
};

const ring = (x: number, y: number, r: number, fill: string, width = 2.4): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="${width}"/>`;
const BRASS = '#dba63c';
const STEEL = '#a9bbc4';
const WOOD = '#8a5b35';

/** The lantern everybody wears on the belt. */
const lantern = (x: number, y: number): string =>
  l(`M${x - 4} ${y - 8}Q${x} ${y - 15} ${x + 4} ${y - 8}`, 2) + s(`M${x - 6} ${y - 7}H${x + 6}L${x + 7} ${y + 9}H${x - 7}z`, '#ffe08a', 2.4) + f(`M${x - 2.5} ${y - 4}H${x + 2.5}V${y + 6}H${x - 2.5}z`, '#fffbe2') + s(`M${x - 8} ${y - 9}H${x + 8}V${y - 5}H${x - 8}zM${x - 8} ${y + 8}H${x + 8}V${y + 12}H${x - 8}z`, BRASS, 2);

const belt = (wide: number, y: number, color: string): string => s(`M${-wide} ${y - 5}Q0 ${y + 5} ${wide} ${y - 6}L${wide + 1} ${y + 5}Q0 ${y + 16} ${-wide - 1} ${y + 6}z`, color, 2.6);

const torsos: Record<CrewKind, (back: boolean) => string> = {
  // From behind the belt is a strap with two buttons, or it would look like the front.
  mara: (back) => {
    const { coat, dark } = CLOTHES.mara;
    const cut = s('M-15 -87C-32 -84 -45 -78 -45 -64L-34 -6L-41 36Q0 48 43 34L34 -8L43 -64C43 -78 32 -84 18 -87z', coat, 3.4) + f('M18 -87C32 -84 43 -78 43 -64L34 -8L43 34Q32 39 18 41L17 -6L22 -58z', dark);
    if (back) return cut + l('M0 -78Q-2 -30 1 42', 2) + l('M-30 -56Q0 -46 30 -58', 2) + s('M-17 -11H17V1H-17z', dark, 2.4) + ring(-11, -5, 2.8, '#8a6420', 1.6) + ring(11, -5, 2.8, '#8a6420', 1.6);
    return s('M-14 -104L-15 -84Q0 -66 17 -84L15 -104z', '#bd7c55') + cut + l('M3 -62L4 -10M4 8L5 44', 2.4) + ring(-5, -44, 2.8, '#8a6420', 1.6) + ring(-4, -24, 2.8, '#8a6420', 1.6) + ring(-3, 24, 2.8, '#8a6420', 1.6)
      + s('M-17 -90L-31 -78L-9 -52L3 -70z', coat, 2.8) + s('M18 -90L33 -79L14 -53L3 -70z', dark, 2.8) + belt(35, -6, '#6b4427') + s('M-4 -9H12V8H-4z', BRASS, 2.2) + f('M0 -5H8V4H0z', '#6b4427') + l('M-34 18L-22 20M22 20L34 16', 2) + lantern(-26, 14);
  },
  rook: (back) => {
    const { coat, dark } = CLOTHES.rook;
    const cut = s('M-20 -92C-42 -90 -58 -82 -58 -66L-42 -4L-42 12Q0 22 42 11L42 -6L58 -66C58 -82 42 -90 22 -92z', coat, 3.4) + f('M22 -92C42 -90 58 -82 58 -66L42 -6L42 11Q32 14 20 15L22 -8L32 -62z', dark);
    const tank = (x: number, color: string, shade: string): string => s(`M${x - 14} -84Q${x} -98 ${x + 14} -84V-18Q${x} -10 ${x - 14} -18z`, color, 3) + f(`M${x + 3} -90Q${x + 10} -90 ${x + 14} -84V-18Q${x + 10} -15 ${x + 3} -14z`, shade) + s(`M${x - 5} -104H${x + 5}V-92H${x - 5}z`, BRASS, 2.2) + l(`M${x - 14} -66Q${x} -60 ${x + 14} -66M${x - 14} -34Q${x} -28 ${x + 14} -34`, 2.4);
    if (back) return cut + tank(-17, '#d5563a', '#a43a24') + tank(17, '#5b8296', '#41616f') + belt(43, 0, '#5b4631');
    return tank(-38, '#d5563a', '#a43a24') + s('M-20 -106L-22 -88Q0 -70 24 -88L20 -106z', '#673b25') + cut + l('M2 -70L3 -6', 2.6)
      + s('M-24 -96L-38 -84L-14 -56L2 -74z', coat, 2.8) + s('M24 -96L40 -85L18 -57L2 -74z', dark, 2.8) + s('M12 -46H32V-26Q22 -20 12 -26z', dark, 2.2) + s('M18 -54H22V-38H18z', BRASS, 1.6) + belt(43, 0, '#5b4631') + s('M-6 -5H12V13H-6z', BRASS, 2.4) + s('M22 0L36 -2L38 24L24 26z', '#7a5a38', 2.4) + l('M28 -8V2M33 -10V0', 3, STEEL) + lantern(-30, 18);
  },
  juno: (back) => {
    const { coat, dark } = CLOTHES.juno;
    const cut = s('M-15 -82C-30 -80 -39 -73 -38 -60L-26 -12L-29 12Q0 20 29 11L26 -13L36 -60C36 -73 29 -80 16 -82z', coat, 3.4) + f('M16 -82C29 -80 36 -73 36 -60L26 -13L29 11Q22 14 13 15L13 -10L20 -52z', dark);
    if (back) return cut + s('M-15 -70Q0 -84 15 -70V-14Q0 -5 -15 -14z', '#e0b04a', 3) + f('M4 -77Q12 -76 15 -70V-14Q11 -11 4 -9z', '#a87420') + s('M-5 -92H5V-78H-5z', STEEL, 2.2) + l('M-26 -62Q0 -48 26 -62M-26 -22Q0 -12 26 -22', 5) + belt(27, 0, '#3a2a24');
    return s('M-38 -72Q-30 -86 -20 -74V-26Q-28 -18 -38 -26z', '#c98f2e', 2.8) + cut + l('M1 -58Q3 -30 1 12', 2.2) + l('M-28 -48Q-16 -42 -14 -30M27 -48Q18 -42 17 -30', 2) + l('M-30 -64L-8 -8', 5, '#3a2a24')
      + s('M-32 -86C-32 -96 -16 -99 0 -99C16 -99 32 -95 32 -86C32 -74 16 -69 0 -69C-16 -69 -32 -74 -32 -86z', '#e0b04a', 3) + f('M-32 -86C-32 -74 -16 -69 0 -69C16 -69 32 -74 32 -86C28 -79 16 -76 0 -76C-16 -76 -28 -79 -32 -86z', '#a87420') + s('M-20 -88Q0 -97 20 -88Q0 -78 -20 -88z', '#4a2a1c', 2) + s('M-9 -106V-88Q0 -83 11 -88V-106z', '#dc9b78', 2.4) + ring(-20, -77, 2.6, '#f3d27a', 1.4) + ring(20, -77, 2.6, '#f3d27a', 1.4)
      + belt(27, 0, '#3a2a24') + s('M8 -4L20 -5L22 9L10 10z', '#7f939d', 2.2) + lantern(-18, 16);
  },
  hessel: (back) => {
    const { coat, dark } = CLOTHES.hessel;
    const cut = s('M-17 -90C-35 -88 -49 -80 -49 -64L-37 -4L-46 54Q0 66 48 52L37 -6L47 -64C47 -80 34 -88 19 -90z', coat, 3.4) + f('M19 -90C34 -88 47 -80 47 -64L37 -6L48 52Q34 57 20 59L18 -4L25 -60z', dark);
    if (back) return cut + s('M-16 -4H16V6H-16z', dark, 2.4) + ring(-10, 1, 2.6, BRASS, 1.4) + ring(10, 1, 2.6, BRASS, 1.4) + l('M0 -80V-6M0 8L1 60M-34 -40Q-22 -30 -24 -14', 2.2);
    return cut + l('M4 -40L4 60', 2.4) + [-34, -14, 8, 30].map((y) => ring(-9, y, 3, BRASS, 1.6) + ring(16, y, 3, BRASS, 1.6)).join('') + s('M-18 -92L-34 -78L-14 -40L4 -58z', dark, 2.8) + s('M20 -92L35 -79L20 -42L4 -58z', dark, 2.8) + l('M-34 14L-20 17M24 17L36 13', 2.4) + lantern(-32, 28);
  },
  edda: (back) => {
    const { coat, dark } = CLOTHES.edda;
    const cut = s('M-17 -87C-36 -85 -50 -78 -50 -62L-43 -6L-51 38Q0 50 52 37L43 -8L49 -62C49 -78 36 -85 19 -87z', coat, 3.4) + f('M19 -87C36 -85 49 -78 49 -62L43 -8L52 37Q38 42 24 43L22 -6L28 -58z', dark);
    if (back) return cut + l('M-20 -84Q0 6 -2 -4', 4, '#f3ead4') + s('M-22 -10Q-26 -24 -4 -8Q18 -26 20 -10Q18 4 -2 -4Q-22 6 -22 -10z', '#f3ead4', 2.4) + s('M-6 -4L-14 26L-4 24L0 -2L6 24L16 24L4 -4z', '#d3c5a4', 2.2) + l('M-32 -56Q0 -44 34 -58', 2);
    return s('M-14 -104L-16 -82Q0 -68 18 -82L16 -104z', '#cb8a66') + cut + s('M-16 -86L2 -66L20 -86L26 -60L29 -8L34 46Q0 56 -32 46L-28 -8L-24 -60z', '#f3ead4', 3) + f('M20 -86L26 -60L29 -8L34 46Q24 50 14 51L14 -8L8 -72z', '#d3c5a4') + s('M-28 -10Q0 -1 29 -11L30 -3Q0 8 -29 -2z', '#c4553f', 2.2) + s('M-14 12H16V32Q1 40 -14 32z', '#e6d9b8', 2.2) + s('M4 4L9 2L14 18L9 20z', '#5b86ab', 1.8) + lantern(-38, 14);
  },
  tam: (back) => {
    const { coat } = CLOTHES.tam;
    const stripe = '#3f69a3';
    const cut = s('M-13 -61C-26 -60 -34 -54 -33 -43L-27 6Q0 14 27 5L32 -43C33 -54 26 -60 14 -61z', coat, 3.2) + f('M-32 -44Q0 -36 32 -45L31 -35Q0 -26 -31 -34zM-30 -24Q0 -16 30 -25L28 -15Q0 -6 -29 -14zM-28 -4Q0 4 28 -5L27 5Q0 13 -27 6z', stripe) + f('M14 -61C26 -60 33 -54 32 -43L27 5Q20 9 13 9L19 -40z', INK, 'opacity=".2"');
    if (back) return cut + s('M-20 -48Q0 -56 20 -48L22 -8Q0 0 -22 -8z', '#a06c40', 3) + s('M-20 -48Q0 -56 20 -48L21 -30Q0 -20 -21 -30z', '#7d5230', 2.6) + s('M-5 -30H5V-20H-5z', BRASS, 1.8);
    return s('M-11 -76L-12 -58Q0 -48 14 -58L12 -76z', '#dfa27e', 2.6) + cut + l('M-24 -58Q-20 -30 -26 -2M22 -58Q24 -30 22 -4', 5, '#7d5230') + lantern(-20, 16);
  },
};

/** Heads from behind, in the space of the portraits. */
const napes: Record<CrewKind, string> = {
  mara: s('M66 70C60 100 70 128 90 136L112 136C130 126 138 100 132 66z', '#3d251d', 3.4) + s('M88 118C80 130 84 142 94 146C84 154 84 168 94 174C88 184 92 196 100 200C110 196 112 184 108 174C116 168 116 154 108 146C116 140 118 128 110 118z', '#3d251d') + l('M94 146Q101 151 108 146M94 174Q101 179 108 174M92 128Q100 134 110 128', 2, '#6b4534')
    + s('M58 66C54 40 74 24 100 23C126 22 144 38 141 64Q100 80 58 66z', '#27435a', 3.4) + f('M100 23C126 22 144 38 141 64Q132 68 122 70C130 46 118 28 100 23z', '#1b3144') + s('M58 60Q100 76 141 58L141 70Q100 88 58 72z', '#1b3144', 3),
  rook: s('M62 58C56 90 62 124 82 134L122 134C142 122 146 88 140 58z', '#8a5638', 3.4) + s('M62 62C58 92 64 116 80 122Q100 128 122 122C140 112 144 88 140 62z', '#201613', 3) + s('M60 62C52 30 74 10 102 10C132 10 150 32 143 62Q100 78 60 62z', '#5d6a73', 3.4) + f('M102 10C132 10 150 32 143 62Q134 67 124 68C134 42 122 18 102 10z', '#434e56') + s('M60 60Q100 76 143 60L142 78Q100 94 60 78z', '#5b4631', 3) + s('M94 72H110V88H94z', '#c9973f', 2.2),
  juno: s('M88 110V146H114V110z', '#dc9b78', 2.8) + s('M58 80C48 56 58 32 80 26C78 18 90 12 98 18C108 8 124 12 124 22C138 24 148 42 140 60C146 74 142 92 134 104C126 102 124 112 118 122C110 116 106 126 100 128C94 122 88 124 84 118C76 116 70 110 68 100C58 96 54 88 58 80z', '#b23a1c', 3.4) + f('M80 26C78 18 90 12 98 18C108 8 124 12 124 22C110 20 96 26 84 40C78 48 70 50 64 60C62 44 68 32 80 26z', '#dc6231') + l('M84 60Q78 84 84 104M104 50Q102 84 100 114M124 60Q128 84 120 106', 2),
  hessel: s('M62 62C56 96 62 130 84 140L120 140C140 128 146 94 140 62z', '#c3c4c6', 3.4) + l('M80 90Q82 116 88 132M102 90V136M124 90Q122 116 116 132', 1.8, '#8d9096') + s('M56 70C50 36 74 16 102 16C132 16 150 38 145 68Q100 84 56 70z', '#5f7796', 3.4) + f('M102 16C132 16 150 38 145 68Q136 72 126 74C134 46 122 24 102 16z', '#465b78') + l('M78 24Q70 44 72 66M94 18Q88 44 90 70M112 18Q116 44 114 70M130 26Q136 46 134 66', 1.8, '#2f3f57') + s('M54 66Q100 82 147 64L147 80Q100 96 55 82z', '#465b78', 3),
  edda: s('M84 22C78 8 94 0 106 4C120 4 126 16 118 26z', '#c9c4be', 3.2) + s('M82 24Q101 16 122 25L120 33Q101 26 84 32z', '#c4553f', 2.6) + s('M84 118V146H118V118z', '#cb8a66', 2.8) + s('M56 82C50 50 72 28 100 28C130 28 150 50 144 82C142 112 126 132 100 134C76 132 60 112 56 82z', '#c9c4be', 3.4) + f('M100 28C130 28 150 50 144 82C142 112 126 132 100 134C122 116 132 60 100 28z', '#98938f') + l('M84 44Q72 74 80 112M100 38Q96 76 98 120M118 46Q124 76 116 112', 1.8, '#98938f'),
  tam: s('M90 118V146H112V118z', '#dfa27e', 2.6) + s('M54 72C48 100 60 126 80 130Q100 136 122 130C140 122 148 96 142 68z', '#d9a23c', 3.2) + l('M74 88Q72 110 80 124M98 90V128M122 88Q124 108 116 124', 2, '#9c6f22') + s('M42 64C32 34 62 12 98 10C138 10 164 34 154 62Q100 82 42 64z', '#2c4a66', 3.6) + f('M98 10C138 10 164 34 154 62Q142 68 130 70C146 38 128 16 98 10z', '#1d3349') + s('M44 60Q100 80 153 58L150 74Q100 94 48 76z', '#1d3349', 3),
};

/** Tools in the near hand, and what the other hand holds. */
const tools: Record<CrewKind, Part> = {
  mara: { box: [-44, -26, 140, 48], draw: s('M-38 -4L-8 -10L-6 6L-16 8L-34 14z', WOOD, 3) + s('M-10 -12H46V2H-10z', '#4f5d68', 3) + f('M-8 -4H46V2H-8z', '#35404a') + s('M-6 0L4 0L0 16L-9 14z', WOOD, 2.6) + s('M20 -7H74V-2H20z', STEEL, 2) + s('M70 -14L92 -4.500L70 5L75 -4.500z', '#dfe9ec', 2.6) + s('M8 -20H28V-13H8z', BRASS, 2.2) + l('M44 -4Q34 12 18 4', 2.4, '#e9dcb8') },
  rook: { box: [-26, -34, 100, 62], draw: s('M-8 -2L6 -2L2 22L-14 20z', '#5b4631', 2.8) + s('M-20 -20H30V2H-20z', '#d5563a', 3.2) + f('M-18 -6H30V2H-18z', '#a43a24') + s('M30 -16H46V-1H30z', '#5d6a73', 2.8) + s('M46 -13H66V-4H46z', STEEL, 2.6) + s('M-12 -30H16V-20H-12z', BRASS, 2.6) + ring(20, -9, 4, BRASS, 2) + l('M-20 -10Q-24 6 -14 16', 3, '#2a2420') },
  juno: { box: [-16, -14, 76, 28], draw: s('M-12 -5H8V5H-12z', '#3a2a24', 2.6) + s('M7 -10H13V10H7z', BRASS, 2.2) + s('M13 -6Q36 -9 54 3Q34 8 13 6z', '#e6eff1', 2.8) + f('M13 1Q36 1 54 3Q34 8 13 6z', '#9db0b8') },
  hessel: { box: [-32, -156, 64, 236], draw: s('M-4 -98H4V74H-4z', WOOD, 2.8) + f('M1 -98H4V74H1z', '#5f3d22') + ring(0, -126, 25, BRASS, 3) + ring(0, -126, 18.5, '#d8f3f5', 2.4) + f('M-13 -122Q-10 -140 8 -140L-8 -114z', '#fff') + s('M-8 -101H8V-92H-8z', BRASS, 2.2) },
  edda: { box: [-26, -12, 52, 62], draw: l('M-8 4Q0 -10 8 4', 5) + l('M-8 4Q0 -10 8 4', 2, STEEL) + s('M-7 6Q0 0 7 6Q12 26 21 36H-21Q-12 26 -7 6z', '#e0b04a', 3) + f('M3 3Q6 4 7 6Q12 26 21 36H5Q6 18 3 3z', '#a87420') + ring(0, 40, 4.5, '#8a6420', 2.2) },
  tam: { box: [-22, -42, 44, 62], draw: s('M-4 14L-3 -8L-15 -30L-9 -34L0 -16L9 -34L15 -30L3 -8L4 14z', WOOD, 2.8) + l('M-12 -32Q0 -20 12 -32', 3, '#c4553f') },
};
const others: Partial<Record<CrewKind, Part>> = {
  juno: { box: [-12, -38, 24, 50], draw: s('M-4 8V-20H4V8z', '#d5563a', 2.6) + s('M-5 -8H5V-2H-5z', '#f3ead4', 1.8) + s('M0 -36Q9 -26 4 -20H-4Q-9 -26 0 -36z', '#ffd45e', 2.2) },
  edda: { box: [-30, -16, 60, 62], draw: '<ellipse cx="0" cy="14" rx="17" ry="20" fill="none" stroke="#17121a" stroke-width="11"/><ellipse cx="0" cy="14" rx="17" ry="20" fill="none" stroke="#d3b173" stroke-width="7"/>' + l('M-14 4L-20 8M-17 16L-20 22M14 4L20 8M17 16L20 22M-5 32L-7 36M7 32L9 36', 1.6) },
  tam: { box: [-14, -8, 28, 42], draw: l('M0 -2Q6 6 0 12', 2.4, BRASS) + ring(0, 20, 11, BRASS, 2.6) + ring(0, 20, 7, '#fff8e0', 1.6) + l('M0 20V15M0 20L4 22', 1.6) },
};

/** Tools that are only in the hand while they are used. */
export const OWN_TOOLS: Partial<Record<CrewKind, Parts>> = {
  mara: { hook: { box: [-56, -24, 180, 48], draw: s('M-52 -4H78V4H-52z', WOOD, 2.8) + f('M-52 0H78V4H-52z', '#5f3d22') + s('M72 -7H88V7H72z', BRASS, 2.2) + s('M86 -4L116 -3L108 4L98 4Q104 18 90 20Q80 20 78 12L85 10Q90 14 92 10Q94 5 86 4z', STEEL, 2.6) }, anchor: { box: [-14, -46, 172, 92], draw: l('M0 0Q30 14 58 2T100 0', 5, INK) + l('M0 0Q30 14 58 2T100 0', 2.4, '#d8c08a') + s('M98 -5H140V5H98z', STEEL, 2.6) + s('M104 -16H112V16H104z', '#7f6a4a', 2.4) + s('M136 -38Q160 -20 154 0Q160 20 136 38L128 28Q142 14 141 0Q142 -14 128 -28z', STEEL, 2.8) } },
  rook: { arc: { box: [-20, -30, 104, 52], draw: s('M-8 -4L6 -4L3 18L-12 16z', '#5b4631', 2.8) + s('M-12 -12H34L44 -6V2H-12z', '#5b8296', 3) + f('M-10 -4H44V2H-10z', '#41616f') + s('M42 -9H58V-1H42z', BRASS, 2.4) + s('M58 -12L82 -5L58 3Q64 -4 58 -12z', '#dff4ff', 2) + l('M-12 -6Q-20 4 -10 16', 3, '#2a2420') } },
};

/** All pictures of one person. */
export const partsOf = (kind: CrewKind): Parts => {
  const { limb: w, leg, torso, head } = BUILDS[kind];
  const { coat, dark, trousers, trousersDark, boots, skin, cuff = dark } = CLOTHES[kind];
  const x = (n: number): string => (n * w).toFixed(1);
  const y = (n: number): string => (n * leg).toFixed(1);
  const a = (n: number): string => (n * torso).toFixed(1);
  const bust = (draw: string): Part => ({ box: [-62, -106, 124, 158], draw, scale: head, joint: [100, 134] });
  const striped = kind === 'tam' ? f(`M${x(-12)} 6H${x(12)}V15H${x(-12)}zM${x(-11)} 23H${x(11)}V31H${x(-11)}z`, '#3f69a3') : '';
  return {
    still: bust(headOf(kind, 'still')), blink: bust(headOf(kind, 'blink')), talk: bust(headOf(kind, 'talk')), ouch: bust(headOf(kind, 'ouch')), nape: bust(napes[kind]),
    front: { box: [-66, -112, 132, 182], draw: torsos[kind](false) }, back: { box: [-66, -112, 132, 182], draw: torsos[kind](true) },
    upper: { box: [-24, -20, 48, 68], draw: s(`M${x(-12)} -4C${x(-13)} -15 ${x(13)} -15 ${x(12.5)} -3L${x(10.5)} ${a(35)}Q0 ${a(41)} ${x(-10.5)} ${a(35)}z`, coat) + f(`M${x(4)} -11Q${x(12.5)} -10 ${x(12.5)} -3L${x(10.5)} ${a(35)}L${x(3)} ${a(38)}z`, dark) + striped },
    fore: { box: [-24, -16, 48, 72], draw: s(`M${x(-10)} -3Q0 -11 ${x(10)} -3L${x(9.5)} ${a(23)}H${x(-9.5)}z`, coat) + f(`M${x(3)} -7L${x(10)} -3L${x(9.5)} ${a(23)}H${x(3)}z`, dark) + s(`M${x(-8)} ${a(24)}H${x(8)}Q${x(12)} ${a(38)} ${x(3)} ${a(42)}Q${x(-9)} ${a(43)} ${x(-8)} ${a(24)}z`, skin, 2.8) + l(`M${x(-1)} ${a(33)}L${x(-1)} ${a(40)}M${x(4)} ${a(33)}L${x(4)} ${a(39)}`, 1.3) + s(`M${x(-11)} ${a(18)}H${x(11)}V${a(26)}H${x(-11)}z`, cuff, 2.4) },
    thigh: { box: [-28, -16, 56, 68], draw: s(`M${x(-13)} -6Q0 -14 ${x(13)} -6L${x(11)} ${y(38)}Q0 ${y(44)} ${x(-11)} ${y(38)}z`, trousers) + f(`M${x(4)} -10L${x(13)} -6L${x(11)} ${y(38)}L${x(3)} ${y(41)}z`, trousersDark) },
    shin: { box: [-24, -14, 62, 64], draw: s(`M${x(-10.5)} -3Q0 -10 ${x(10.5)} -3L${x(10)} ${y(24)}H${x(-10)}z`, trousers) + f(`M${x(4)} -7L${x(10.5)} -3L${x(10)} ${y(24)}H${x(4)}z`, trousersDark) + s(`M${x(-11)} ${y(15)}H${x(11)}L${x(12)} ${y(27)}Q${x(25)} ${y(28)} ${x(25)} ${y(40)}H${x(-12)}z`, boots, 3) + l(`M${x(-11)} ${y(35)}H${x(24)}`, 1.8, '#8d8a90') },
    tool: tools[kind],
    ...OWN_TOOLS[kind],
    ...(others[kind] ? { other: others[kind] } : {}),
  };
};
