import type { Prop } from '../../game/state';
import { f, INK, l, s } from '../../ui/drawn';
import type { Parts } from './puppet';

/** Lamps, barrels and chests, drawn like everything that matters in a battle. They stand on 0, 0. */

const BRASS = '#e0b04a';
const DULL = '#a87420';

const lamp = (lit: boolean): string =>
  s('M-34 -2C-34 -16 -20 -22 0 -22C20 -22 34 -16 34 -2Q0 10 -34 -2z', '#4c5861', 3.2) + f('M8 -22C24 -21 34 -15 34 -2Q20 4 6 5z', '#343d45') + s('M-8 -18L-6 -122H6L8 -18z', '#5d6b75', 3) + f('M1 -18V-122H6L8 -18z', '#3d4851') + s('M-10 -62H10V-52H-10zM-10 -40H10V-32H-10z', BRASS, 2.4)
  + s('M-30 -124H30L22 -108H-22z', BRASS, 3) + f('M8 -124H30L22 -108H8z', DULL)
  + s('M-25 -124L-32 -176H32L25 -124z', lit ? '#ffd45e' : '#2a424c', 3) + (lit ? f('M-15 -126L-19 -174H19L15 -126z', '#ffeb9e') + f('M0 -168C12 -152 13 -138 0 -130C-13 -138 -12 -152 0 -168z', '#fffdf0') : f('M-22 -128L-27 -172H-16L-13 -128z', '#4d6d78') + l('M0 -126V-138', 2.4))
  + l('M-10 -124L-13 -176M10 -124L13 -176', 2.6) + s('M-42 -174Q0 -188 42 -174L18 -204Q0 -214 -18 -204z', BRASS, 3.2) + f('M10 -181Q28 -179 42 -174L18 -204Q12 -209 6 -211z', DULL) + `<circle cx="0" cy="-216" r="8" fill="none" stroke="${INK}" stroke-width="7"/><circle cx="0" cy="-216" r="8" fill="none" stroke="${BRASS}" stroke-width="3"/>`;

const barrel = s('M-46 -8C-58 -50 -58 -88 -46 -128Q0 -142 46 -128C58 -88 58 -50 46 -8Q0 10 -46 -8z', '#d5452f', 3.4) + f('M14 -137Q34 -135 46 -128C58 -88 58 -50 46 -8Q32 -2 16 0C30 -40 30 -96 14 -137z', '#93291d') + f('M-40 -112C-48 -84 -48 -56 -42 -28L-33 -25C-39 -56 -39 -84 -32 -110z', '#f0785c')
  + s('M-52 -104Q0 -88 52 -104L54 -92Q0 -76 -54 -92zM-54 -42Q0 -26 54 -42L51 -29Q0 -12 -51 -29z', '#4b3a34', 2.8) + '<ellipse cx="0" cy="-128" rx="46" ry="13" fill="#e8694f" stroke="#17121a" stroke-width="3.2"/><ellipse cx="14" cy="-129" rx="7" ry="3.500" fill="#17121a"/>'
  // A flame, for what it does.
  + s('M-22 -56C-22 -72 -8 -74 -6 -90C10 -82 24 -72 22 -54C20 -42 8 -37 0 -37C-10 -37 -22 -44 -22 -56z', '#ffd45e', 2.8) + f('M-8 -52C-8 -60 0 -62 2 -70C10 -64 12 -58 10 -51C8 -44 -6 -43 -8 -52z', '#e8572e');

const crate = s('M-64 -4L-68 -56H68L64 -4Q0 6 -64 -4z', '#b98448', 3.4) + f('M20 -56H68L64 -4Q44 0 22 1z', '#85592c') + l('M-66 -32Q0 -26 66 -32', 2.4) + s('M-72 -54C-72 -92 -44 -104 0 -104C44 -104 72 -92 72 -54Q0 -46 -72 -54z', '#5f97a6', 3.4) + f('M20 -103C52 -100 72 -88 72 -54Q48 -51 24 -50C32 -70 30 -90 20 -103z', '#3c6876') + f('M-60 -64C-58 -84 -40 -92 -22 -95L-20 -86C-38 -84 -48 -78 -50 -63z', '#9fd0da')
  + s('M-46 -100L-32 -103L-30 -50L-46 -51zM32 -103L46 -100L46 -51L30 -50z', '#5b4027', 2.8) + s('M-46 -50L-30 -49V1L-44 -1zM30 -49L46 -50L44 -1L30 1z', '#5b4027', 2.8) + s('M-14 -62H14V-36Q0 -24 -14 -36z', BRASS, 3) + f('M4 -62H14V-36Q9 -31 4 -30z', DULL) + `<circle cx="0" cy="-49" r="4" fill="${INK}"/>`;

export const THINGS: Record<Prop['kind'], () => Parts> = {
  lamp: () => ({ lit: { box: [-46, -228, 92, 236], draw: lamp(true) }, out: { box: [-46, -228, 92, 236], draw: lamp(false) } }),
  barrel: () => ({ whole: { box: [-60, -146, 120, 152], draw: barrel } }),
  crate: () => ({ whole: { box: [-76, -108, 152, 114], draw: crate } }),
};
