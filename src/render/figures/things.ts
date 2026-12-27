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

/** A white tin with a heart on it, as on the skill that bandages, and a roll of bandage that did not fit in. */
const medicine = s('M-54 -4V-58Q0 -66 54 -58V-4Q0 6 -54 -4z', '#f1e8d2', 3.4) + f('M22 -62Q40 -61 54 -58V-4Q38 0 22 1z', '#c9bb9c') + s('M-58 -56V-76Q0 -86 58 -76V-56Q0 -66 -58 -56z', '#5f97a6', 3.2) + f('M24 -80Q44 -79 58 -76V-56Q42 -60 24 -61z', '#3c6876') + s('M-14 -80V-92H14V-80', 'none', 5.4) + l('M-14 -81V-92H14V-81', 2.2, BRASS)
  + s('M0 -10C-20 -22 -24 -32 -22 -40C-19 -50 -5 -50 0 -40C5 -50 19 -50 22 -40C24 -32 20 -22 0 -10z', '#d5452f', 3) + s('M-4 -40H4V-33H11V-25H4V-18H-4V-25H-11V-33H-4z', '#fffdf0', 0)
  + s('M40 -2V-24Q56 -30 70 -24V-2Q56 5 40 -2z', '#fffdf0', 3) + '<ellipse cx="55" cy="-24" rx="15" ry="6" fill="#efe6d2" stroke="#17121a" stroke-width="2.6"/><ellipse cx="55" cy="-24" rx="5" ry="2" fill="#17121a"/>' + l('M70 -6Q78 -2 74 4', 2.4);

/** Bread, bandages and a cloth with squares. */
const basket = s('M-50 -46C-50 -112 50 -112 50 -46', 'none', 13) + l('M-50 -46C-50 -112 50 -112 50 -46', 6.5, '#a9743c')
  + s('M-40 -48C-36 -78 -4 -84 4 -48z', '#d99a4e', 3) + l('M-28 -62L-20 -70M-14 -66L-7 -73', 2.4) + s('M8 -46V-68Q22 -74 36 -68V-46z', '#fffdf0', 3) + '<ellipse cx="22" cy="-68" rx="14" ry="5.500" fill="#efe6d2" stroke="#17121a" stroke-width="2.600"/><ellipse cx="22" cy="-68" rx="4.500" ry="1.800" fill="#17121a"/>'
  + s('M-58 -48H58L46 -4Q0 8 -46 -4z', '#b98448', 3.4) + f('M20 -48H58L46 -4Q34 0 20 1z', '#85592c') + l('M-54 -34Q0 -28 54 -34M-51 -20Q0 -13 51 -20M-30 -46L-24 -1M-6 -46V2M20 -46L17 1M42 -46L35 -2', 2)
  + s('M-62 -52Q0 -44 62 -52L58 -38L44 -30L30 -39L14 -29L0 -38L-16 -29L-30 -39L-46 -30L-58 -38z', '#c8452f', 3) + f('M-46 -48L-34 -47L-32 -40L-44 -33zM-12 -46H2L0 -39L-13 -32zM24 -46L38 -48L40 -34L29 -40z', '#fff3df');

/** Blue enamel, one cup, and steam. */
const teapot = l('M-6 -98Q-16 -108 -6 -118T-6 -138M12 -96Q4 -106 14 -116T12 -130', 3.4, '#f4f1e4')
  + s('M34 -58C70 -66 70 -18 36 -20', 'none', 12) + l('M34 -58C70 -66 70 -18 36 -20', 5.6, '#2f6d8c') + s('M-34 -40L-64 -66L-72 -58L-42 -14z', '#3f86a8', 3.2)
  + s('M-34 -70H34C52 -44 50 -16 36 -4Q0 6 -36 -4C-50 -16 -52 -44 -34 -70z', '#4f9dbf', 3.4) + f('M14 -70H34C52 -44 50 -16 36 -4Q24 0 10 1C26 -22 26 -48 14 -70z', '#2f6d8c') + f('M-30 -60C-42 -40 -42 -24 -36 -12L-28 -9C-34 -26 -32 -44 -22 -61z', '#a9dcec')
  + s('M-36 -68Q0 -88 36 -68Q0 -60 -36 -68z', '#3f86a8', 3.2) + `<circle cx="0" cy="-84" r="7" fill="${BRASS}" stroke="${INK}" stroke-width="3"/>`
  + s('M46 -18H76L72 2Q61 7 50 2z', '#f1e8d2', 3) + f('M62 -18H76L72 2Q68 5 62 5z', '#c9bb9c') + f('M49 -16H73V-13Q61 -9 49 -13z', '#a8622c');

const OAK = '#8a5f36';
const OAK_DARK = '#5f3f22';
const IRON = '#52606a';
const IRON_DARK = '#364149';

/** A hand pump with a long lever: up as long as it waits for somebody, and down when it has been worked. A drop says what it is for. */
const pump = (spent: boolean): string => {
  const lever = spent ? 'M6 -140L-74 -86' : 'M6 -140L-72 -196';
  const grip = spent ? 'M-58 -97L-88 -76' : 'M-56 -185L-86 -206';
  return s('M-62 -14H62V2Q0 9 -62 2z', OAK, 3.2) + f('M26 -14H62V2Q44 6 26 6z', OAK_DARK) + l('M-60 -5Q0 1 60 -5', 2)
    // The hose lies in rings and goes off over the edge.
    + l('M-20 -16C-60 -14 -66 -34 -40 -36C-18 -37 -20 -20 -46 -18C-70 -16 -78 -8 -84 2', 11.5) + l('M-20 -16C-60 -14 -66 -34 -40 -36C-18 -37 -20 -20 -46 -18C-70 -16 -78 -8 -84 2', 5.4, '#c98f4a')
    + s('M14 -96C46 -100 60 -88 60 -62H38C38 -74 32 -78 14 -77z', '#2f7f8f', 3.2) + f('M44 -92C56 -86 60 -78 60 -62H50C50 -78 50 -84 44 -92z', '#1f5866') + s('M33 -68H65V-57H33z', BRASS, 2.8)
    + s('M-24 -16L-20 -118H20L24 -16z', '#3f9fb0', 3.4) + f('M6 -16V-118H20L24 -16z', '#2a6f7e') + f('M-17 -24L-14 -110H-7L-9 -24z', '#9adbe2')
    + s('M-32 -26H32V-13H-32zM-28 -126H28V-113H-28z', BRASS, 2.8) + f('M10 -26H32V-13H10zM10 -126H28V-113H10z', DULL)
    + s('M-12 -126L-8 -150H20L16 -126z', IRON, 3) + s('M0 -92C14 -74 17 -64 15 -56C12 -42 -12 -42 -15 -56C-17 -64 -14 -74 0 -92z', '#f1f7f5', 2.8) + f('M0 -84C9 -72 11 -64 10 -58C8 -49 -8 -49 -10 -58C-11 -64 -9 -72 0 -84z', spent ? '#8fa3a8' : '#3d9fe0')
    + l(lever, 13) + l(lever, 6.4, '#c3ccd0') + l(grip, 19) + l(grip, 11.5, '#d5673a') + `<circle cx="6" cy="-140" r="7" fill="${BRASS}" stroke="${INK}" stroke-width="3"/>`
    + (spent ? s('M44 -50C52 -36 54 -30 52 -25C50 -17 38 -17 36 -25C34 -30 36 -36 44 -50z', '#7fc4ea', 2.6) + '<ellipse cx="48" cy="0" rx="28" ry="6" fill="#7fc4ea" stroke="#17121a" stroke-width="2.6"/>' : '');
};

/** Cracks and splinters over something that has lost half of its health. */
const hurt = (d: string): string => l(d, 4.4) + l(d, 1.6, '#f3e6c8');

/** The small bell of the chapel, in a frame of oak. */
const bell = (state: 'whole' | 'cracked' | 'broken'): string => {
  const hanging = s('M-34 -58C-30 -70 -30 -96 -24 -112C-18 -126 18 -126 24 -112C30 -96 30 -70 34 -58Q0 -46 -34 -58z', BRASS, 3.4) + f('M8 -121Q20 -119 24 -112C30 -96 30 -70 34 -58Q22 -53 10 -52C18 -74 18 -100 8 -121z', DULL) + f('M-22 -72C-20 -88 -20 -98 -16 -110L-9 -113C-13 -98 -14 -86 -14 -70z', '#f6d687')
    + l('M-30 -72Q0 -61 30 -72', 2.4) + s('M-6 -50H6V-42Q0 -36 -6 -42z', IRON, 2.6) + s('M-9 -132H9V-119H-9z', IRON, 2.8);
  const frame = s('M-58 -2L-50 -150H-38L-42 -2zM58 -2L50 -150H38L42 -2z', OAK, 3.2) + f('M50 -2L45 -148H50L58 -2zM-48 -2L-44 -148H-38L-42 -2z', OAK_DARK) + s('M-70 -8H-30V4H-70zM30 -8H70V4H30z', OAK_DARK, 3);
  const beam = s('M-66 -160Q0 -170 66 -160V-144Q0 -154 -66 -144z', OAK, 3.2) + f('M-64 -148Q0 -157 64 -148V-144Q0 -154 -64 -144z', OAK_DARK);
  if (state === 'broken') return frame + s('M-66 -160L-14 -140L-24 -124L-66 -144zM66 -160L20 -146L28 -132L66 -144z', OAK, 3.2) + `<g transform="translate(6 48) rotate(24 0 -50)">${hanging}${hurt('M-4 -124L4 -104L-8 -88L6 -70L-2 -54')}</g>`;
  return frame + beam + hanging + (state === 'cracked' ? hurt('M18 -116L8 -98L18 -84L6 -66M-46 -132L-52 -110L-44 -96') : '');
};

/** What starts the winding engine: a drum with a cable and a big wheel. */
const engine = (state: 'whole' | 'cracked' | 'broken'): string => {
  const spokes = Array.from({ length: 6 }, (_, i) => `M0 0L${(Math.cos((i * Math.PI) / 3) * 34).toFixed(1)} ${(Math.sin((i * Math.PI) / 3) * 34).toFixed(1)}`).join('');
  const wheel = `<g transform="translate(-26 -64)${state === 'broken' ? ' translate(-10 22) rotate(20)' : ''}"><circle r="42" fill="none" stroke="${INK}" stroke-width="15"/><circle r="42" fill="none" stroke="#c8452f" stroke-width="9"/><path d="${spokes}" stroke="${INK}" stroke-width="10"/><path d="${spokes}" stroke="#c8452f" stroke-width="4.500"/><circle r="10" fill="${BRASS}" stroke="${INK}" stroke-width="3"/></g>`;
  const body = s('M-68 -18H68V2Q0 8 -68 2z', IRON_DARK, 3.2) + s('M-6 -96H58V-18H-6z', IRON, 3.4) + f('M36 -96H58V-18H36z', IRON_DARK) + s('M2 -84H50V-34H2z', '#a98a52', 2.8) + l('M10 -84V-34M18 -84V-34M26 -84V-34M34 -84V-34M42 -84V-34', 2)
    + s('M16 -132H36V-96H16z', IRON, 3) + f('M28 -132H36V-96H28z', IRON_DARK) + s('M10 -140H42V-129H10z', BRASS, 2.8);
  return body + wheel + (state === 'whole' ? '' : hurt('M52 -92L40 -78L50 -62L38 -46')) + (state === 'broken' ? s('M58 -40L80 -34L74 -4L56 -10z', IRON, 3) + hurt('M8 -92L16 -72L4 -58') : '');
};

/** The stove of the night shift, with a fire behind the door. */
const stove = (state: 'whole' | 'cracked' | 'broken'): string =>
  (state === 'broken' ? s('M-10 -112L-40 -168L-24 -178L10 -112z', IRON_DARK, 3.2) : s('M-10 -112V-196H10V-112z', IRON_DARK, 3.2) + f('M-6 -114V-194H-2V-114z', IRON) + s('M-14 -152H14V-143H-14z', IRON, 2.6))
  + s('M-40 -8L-48 6H-36L-28 -6zM40 -8L48 6H36L28 -6z', IRON_DARK, 3) + s('M-44 -10C-56 -46 -54 -82 -40 -104H40C54 -82 56 -46 44 -10Q0 4 -44 -10z', IRON, 3.4) + f('M20 -104H40C54 -82 56 -46 44 -10Q32 -5 18 -3C32 -40 32 -74 20 -104z', IRON_DARK) + f('M-40 -92C-48 -68 -47 -44 -42 -24L-35 -22C-40 -46 -39 -70 -32 -94z', '#7b8b95')
  + s('M-48 -116H48V-102Q0 -96 -48 -102z', IRON, 3.2) + s('M-26 -78H26V-32H-26z', state === 'broken' ? '#1b2126' : '#ff9a35', 3.2) + (state === 'broken' ? '' : f('M-18 -34C-20 -50 -8 -54 -8 -70C4 -62 6 -54 8 -58C18 -48 18 -40 16 -34z', '#ffe08a')) + l('M-9 -78V-32M9 -78V-32M-26 -55H26', 3) + s('M26 -60H36V-50H26z', BRASS, 2.4)
  + (state === 'whole' ? '' : hurt('M34 -98L24 -86L36 -72M-34 -30L-24 -20L-32 -8')) + (state === 'broken' ? hurt('M-44 -70L-32 -58L-42 -44') : '');

const guarded = (draw: (state: 'whole' | 'cracked' | 'broken') => string, box: [number, number, number, number]) => (): Parts => ({ whole: { box, draw: draw('whole') }, cracked: { box, draw: draw('cracked') }, broken: { box, draw: draw('broken') } });

export const THINGS: Record<Prop['kind'], () => Parts> = {
  lamp: () => ({ lit: { box: [-46, -228, 92, 236], draw: lamp(true) }, out: { box: [-46, -228, 92, 236], draw: lamp(false) } }),
  barrel: () => ({ whole: { box: [-60, -146, 120, 152], draw: barrel } }),
  bell: guarded(bell, [-76, -174, 152, 184]),
  engine: guarded(engine, [-94, -146, 180, 156]),
  stove: guarded(stove, [-62, -202, 124, 214]),
  medicine: () => ({ whole: { box: [-62, -96, 146, 104], draw: medicine } }),
  basket: () => ({ whole: { box: [-66, -104, 132, 112], draw: basket } }),
  teapot: () => ({ whole: { box: [-76, -142, 156, 150], draw: teapot } }),
  pump: () => ({ ready: { box: [-98, -216, 180, 226], draw: pump(false) }, spent: { box: [-98, -216, 180, 226], draw: pump(true) } }),
  crate: () => ({ whole: { box: [-76, -108, 152, 114], draw: crate } }),
};
