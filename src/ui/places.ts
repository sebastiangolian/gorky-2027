import { t } from '../core/lang';
import { Random } from '../core/random';
import type { Weather } from '../render/weather';
import type { Theme } from '../render/themes';
import { undertow } from '../render/figures/beasts';
import { foePicture } from '../render/figures/foes';
import type { Spot } from '../game/missions';
import { salted } from './drawn';
import { cloud, COBBLES, eyes, grit, island, MORNING, NIGHT, person, rig, salt, sheet, sky, smoke, stars, sun, viewOf, waves } from './film';
import { townsperson } from './townsfolk';
import type { CrewKind } from '../game/kinds';
import { furniture } from './home';
import { MEN, shiftMan } from './shift';
import { bend, box, rods, SHADE, shape, strokes } from './sketch';

/**
 * Where people talk before and after a mission: one drawn picture for every kind of place, seen from
 * the side like the scene of an animated film. It is cut to fit the screen in the same way as the films.
 * Whoever talks stands in front, from 80 down, and their words cover everything below 104.
 */

const INK = '#0b1016';
/** Something large. The strokes of the pen that shade small things would be as thick as beams on it, so its shade is a plain shape. */
const big = (d: string, fill: string, shade = ''): string => `<path d="${bend(d).d}" fill="${fill}"/>${shade ? `<path d="${shade}" fill="#0b1024" fill-opacity=".24" class="soft"/>` : ''}`;
/** The glow of a lamp, and the lamp itself on its post. */
const glow = (x: number, y: number, r: number): string => `<circle cx="${x}" cy="${y}" r="${r}" class="halo"/><circle cx="${x}" cy="${y}" r="${r * 0.5}" class="halo"/>`;
const lantern = (x: number, y: number, size = 1, lit = true): string => (lit ? glow(x, y, 9 * size) : '') + `<g transform="translate(${x} ${y}) scale(${size})">${box(-1.8, -2.4, 3.6, 4.8, lit ? '#ffd45e' : '#25353f')}${shape('M-2.600-2.400h5.200L1-5h-2z', '#4c5861')}${box(-2.2, 2.2, 4.4, 1.2, '#4c5861')}<path d="M0-2.400v4.800" class="thin"/></g>`;
const post = (x: number, y: number, high: number): string => box(x - 0.7, y - high, 1.4, high, '#4c5861') + lantern(x, y - high - 3);
const barrel = (x: number, y: number, fill = '#a8483a'): string => shape(`M${x - 3.4} ${y}q-1.600-4.600 0-9.200h6.800q1.600 4.600 0 9.200z`, fill) + `<path class="thin" d="M${x - 4.1} ${y - 2.6}q4.100 1 8.200 0M${x - 4.1} ${y - 6.6}q4.100 1 8.200 0"/>`;
const crate = (x: number, y: number, size: number, fill = '#9b7448'): string => box(x, y - size, size, size, fill) + `<path class="thin" d="M${x} ${y - size * 0.8}h${size}M${x} ${y - size * 0.2}h${size}M${x + size * 0.15} ${y - size * 0.2}L${x + size * 0.85} ${y - size * 0.8}"/>`;
const pile = (x: number, y: number, w: number, h: number, fill: string): string => shape(`M${x - w} ${y}Q${x - w * 0.4} ${y - h * 1.1} ${x} ${y - h}Q${x + w * 0.5} ${y - h * 0.9} ${x + w} ${y}z`, fill);

const house = (x: number, y: number, w: number, h: number, wall: string, roof: string, seed: number): string => {
  const random = Random.for(seed, 5);
  const windows = Array.from({ length: Math.floor(w / 9) }, (_, i) => [x + 3.4 + i * 9, y - h + 6] as const);
  return box(x, y - h, w, h, wall) + strokes([x + 1, y - h + 1, w - 4, h - 2], Math.round((w * h) / 26), [2, 0], 'stroke:#0b1024;stroke-opacity:.3;stroke-width:.4', seed)
    + shape(`M${x - 2} ${y - h + 0.5}L${x + 3} ${y - h - w * 0.38}H${x + w - 3}L${x + w + 2} ${y - h + 0.5}z`, roof) + strokes([x + 1, y - h - w * 0.32, w - 3, w * 0.28], Math.round(w * 1.1), [2.2, 0.1], 'stroke:#0b1024;stroke-opacity:.35;stroke-width:.4', seed + 1)
    + windows.map(([wx, wy]) => `<rect x="${wx - 0.7}" y="${wy - 0.7}" width="5.400" height="7" fill="#e8dcc0"/><rect x="${wx}" y="${wy}" width="4" height="5.600" class="window ${random.chance(0.45) ? 'on' : ''}"/><path class="thin" d="M${wx + 2} ${wy}v5.600M${wx} ${wy + 2.6}h4"/>`).join('');
};

/** White, with a red cross on its roof, seen from its corner. The door stands open. */
const infirmary = (x: number, y: number, k: number): string => `<g transform="translate(${x} ${y}) scale(${k})">${big('M0-41L-11-60L-20-38V-4L0 0z', '#8d94a0')}${strokes([-18, -40, 14, 34], 22, [2, 0.4], 'stroke:#0b1024;stroke-opacity:.3;stroke-width:.5', 5)}${big('M0-42L46-38V-3.500L0 0z', '#d2d1c9')}${strokes([2, -34, 40, 29], 34, [2.4, -0.1], 'stroke:#0b1024;stroke-opacity:.2;stroke-width:.5', 3)}<path d="M0-41L46-37V-33L0-36z" fill="#0b1024" fill-opacity=".24" class="soft"/>`
  + `${big('M-2-40L-11.500-63L37-56L50.500-36z', '#8c98a0')}${strokes([2, -58, 34, 16], 40, [2.6, 0.4], 'stroke:#0b1024;stroke-opacity:.3;stroke-width:.5', 4)}${big('M-2-40L-11.500-63L-23.500-37L-21-35.500L-11.500-55.500L-4.500-38.500z', '#5f6b76')}<path transform="matrix(1 .12 .22 1 20 -48)" d="M-3-7.500H3V-3H8V3H3V7.500H-3V3H-8V-3H-3z" fill="#d23a2e"/>`
  + `<circle cx="-10.500" cy="-45" r="2.600" class="window"/>${[[5, 0.5], [37, 3]].map(([dx, up]) => `<path d="M${dx! - 0.8}-${27.6 - up! * 0.3}l8.200 .6V-${15.4 + up! * 0.5}l-8.200 .4z" fill="#f7f3e6"/><path d="M${dx}-${26.6 - up! * 0.3}l6.600 .5V-${16.4 + up! * 0.5}l-6.600 .3z" class="window ${dx === 5 ? 'on' : ''}"/><path class="thin" d="M${dx! + 3.2}-26.200v9.600M${dx}-21.600h6.600"/>`).join('')}`
  + `${big('M20-1.600V-24q5.500-5.500 11.500-.6V-2.500z', '#ffd98a')}<path class="thin" d="M20-1.600L23-6V-24M23-6H31.500"/>${big('M31.500-24.600L38.500-23.500V.6L31.500-2.500z', '#3f6f78')}<circle cx="36.800" cy="-11" r=".6" fill="#d9a441"/>${shape('M17.500-1.400L33-2.800L34.500 .4L17 2z', '#8a8fa3')}</g>`;

const rain = (weather: Weather): string => (weather === 'calm' ? '' : `<g class="rain">${strokes([-70, -40, 240, 200], weather === 'storm' ? 190 : 110, [-2.6, 9], 'stroke:#cfe6ee;stroke-opacity:.3;stroke-width:.35', 9)}</g>${weather === 'storm' ? '<rect x="-60" y="-20" width="220" height="190" class="flash"/>' : ''}`);

/** Where missions are, and where the crew lives between them. */
export type Place = Theme | Spot | 'graveyard' | 'camp' | 'cover';

/** What a picture may have to show besides the place. */
export interface Look {
  weather?: Weather | undefined;
  /** After a night that was held until morning. */
  dawn?: boolean;
  /** On a lying phone. */
  wide?: boolean;
  /** What there was to do has been done: the lamps burn, the boy has come down. */
  done?: boolean;
  /** On the cover: who stands there. */
  crew?: readonly CrewKind[];
  /** On the cover and in the window of the boat house: the sea has gone. */
  dry?: boolean;
  /** In the camp: it is the cabin of the Petrel, out at sea. */
  sea?: boolean;
  /** In the boat house: what has been put into it. */
  things?: readonly string[];
  /** Who sits by the fire there and talks. */
  talking?: readonly CrewKind[];
}

/** On the Petrel the room has a porthole, and nothing but sea and the moon behind it. */
const PORTHOLE = '<g class="porthole"><circle cx="50" cy="44" r="14" fill="#c9973f" class="ink"/><circle cx="50" cy="44" r="11" fill="#16304a"/><circle cx="45" cy="40" r="2.400" fill="#f3ead4"/><path d="M39.200 46H60.800A11 11 0 0 1 39.200 46z" fill="#17495a"/><path d="M39.200 46q2.700-1.400 5.400 0t5.400 0q2.700-1.400 5.400 0t5.400 0" class="foam"/><path d="M42 50q2-1 4 0M52 51.500q2-1 4 0" class="foam"/>'
  + [[50, 31.5], [62.5, 44], [50, 56.5], [37.5, 44]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".8" fill="#6d4a2c"/>`).join('') + '</g>';

/** The Patience, as one sees her from the Petrel: red and white, with her name on her side and the lantern on her mast. */
const patience = (lit: boolean): string => (lit ? `<circle cx="52" cy="4" r="40" class="halo"/>${glow(52, 4, 22)}` : '')
  + rods('steel', 'M42 58L49 14M62 58L55 14M44 48H60M45.500 38H58.500M47 28H57M44 48L58.500 38M60 48L45.500 38M45.500 38L57 28M58.500 38L47 28', 'stroke:#f0ead8;stroke-width:1.300') + box(43, 11, 18, 2.6, '#c8402f') + box(47.500, -1, 9, 12, lit ? '#ffd45e' : '#25353f') + '<path class="thin" d="M50.500-1v12M53.500-1v12"/>' + shape('M45-1h14L52-8z', '#c8402f')
  + box(14, 46, 26, 13, '#f0ead8') + box(12, 43.500, 30, 3, '#c8402f') + box(66, 48, 22, 11, '#f0ead8') + box(64.500, 45.500, 25, 3, '#c8402f') + [19, 27, 35, 71, 79].map((x) => `<circle cx="${x}" cy="53" r="2.700" fill="#c9973f" class="ink"/><circle cx="${x}" cy="53" r="1.900" class="window ${lit ? 'on' : ''}"/>`).join('')
  + big('M-26 58H128Q126 78 112 90H-8Q-22 78-26 58z', '#c8402f', 'M-17 80H121Q118 85 112 90H-8Q-13 86-17 80z') + strokes([-14, 62, 128, 24], 70, [3, 0], 'stroke:#0b1024;stroke-opacity:.16;stroke-width:.5', 21) + box(-26.500, 57, 155, 2.4, '#f0ead8')
  + `<text x="50" y="77" text-anchor="middle" font-size="${t('PATIENCE').length > 9 ? 12.5 : 15}" font-weight="800" textLength="96" fill="#f0ead8" stroke="${INK}" stroke-width=".7" font-family="Georgia,serif">${t('PATIENCE')}</text>`;
const NIGHT_SEA = (after = 0): string => waves(86 + after, 2, '#17495a', 9) + waves(93 + after, 2.6, '#125062', 7, 1) + waves(102 + after, 3, '#0e4152', 5, 2);

/** What lives out there comes up now and then to have a look. The next wave hides the rest of it. */
const lurking = (x: number, y: number): string => `<image class="lurking" href="data:image/svg+xml,${encodeURIComponent(foePicture('undertow'))}" x="${x}" y="${y - 17}" width="28" height="28"/>`;

/** The cover of the game: the skerry with its light, dark or burning, and the crew in front of it. The menu lies over the left side of a lying phone. */
const cover = (wide: boolean, { dawn = false, crew = ['mara', 'rook'], dry = false }: Look): string => {
  const [middle, feet, step, size] = wide ? [92, 108, crew.length > 3 ? 12.5 : 17, crew.length > 3 ? 1.35 : 1.7] : [50, crew.length > 3 ? 96 : 100, crew.length > 3 ? 13.6 : 19, crew.length > 3 ? 1.3 : 1.75];
  const light = dawn ? 'on' : 'off';
  const sea = dawn ? ['#2f7f8d', '#23707f', '#1a5f70'] : ['#17495a', '#125062', '#0e4152'];
  const far = (wide ? 77 : 70);
  return (dawn ? sky('#1f3d66', '#e8a673') : sky(...NIGHT)) + stars + cloud(24, 40, 1.1, dawn ? '#5c6688' : '#20384c') + cloud(74, 52, 0.9, dawn ? '#a87f7c' : '#1c3346', 80) + cloud(120, 58, 1.2, dawn ? '#8a7580' : '#1c3346', 70)
    + waves(far - 4, 1.2, sea[0]!, 15) + `<g transform="translate(${wide ? 34 : 6} ${far - 92 * (wide ? 0.62 : 0.8)}) scale(${wide ? 0.62 : 0.8})">${island(92, light, light)}</g>`
    + (dry ? shape(`M-60 ${far - 1}q50-3 110-1t110 1v100H-60z`, '#b39b6c') + grit(far + 3) + (wide ? `<ellipse cx="16" cy="${far + 9}" rx="9" ry="1.600" fill="#1d7384"/><ellipse cx="44" cy="${far + 14}" rx="7" ry="1.400" fill="#1d7384"/>` : '') : waves(far, 1.6, sea[1]!, 10, 2) + (dawn ? '' : lurking(wide ? 6 : 58, far + 9)) + waves(far + 9, 2.2, sea[2]!, 7))
    + (dawn ? '' : eyes(22, far + 6, 0.9, 1.4) + eyes(70, far + 12, 1.2, 2.6) + eyes(38, far + 15, 1.4, 4))
    + big(`M-60 ${feet - 9}H160V170H-60z`, dawn ? '#a5794c' : '#7a5634') + `<path class="thin" d="${Array.from({ length: 23 }, (_, i) => { const x = -60 + i * 10; return `M${x} ${feet - 9}L${(x - middle) * 2.2 + middle} 170`; }).join('')}"/>` + strokes([-60, feet - 7, 220, 60], 150, [0.4, 5], 'stroke:#3a2412;stroke-opacity:.45;stroke-width:.4', 4)
    + `<path d="M-60 ${feet - 9}H160V${feet - 7.4}H-60z" fill="#4a3220"/>` + [-34, 6, 94, 134].map((x) => box(x - 1.6, feet - 17, 3.2, 10, '#4a3626') + shape(`M${x - 2.4} ${feet - 17}q2.400-2.400 4.800 0z`, '#dfe8e6')).join('')
    + crew.map((kind, i) => { const x = middle + (i - (crew.length - 1) / 2) * step; return `<ellipse cx="${x - size}" cy="${feet}" rx="${4 * size}" ry="${1.1 * size}" fill="#0b1024" fill-opacity=".35" class="soft"/>${person(kind, x, feet, size)}`; }).join('');
};

/** Around the lens, like a child that holds a sweet. */
const holding = (): string => {
  const limb = (d: string): string => rods('steel', d, 'stroke:#2f6d80;stroke-width:5.600');
  const cups = (places: readonly (readonly [number, number])[]): string => places.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#dfe8e6"/>`).join('');
  return `<g class="nod">${limb('M22 70Q14 50 26 44T46 50M78 70Q88 46 72 38T54 44M30 72Q24 62 36 58T56 57')}${cups([[20, 60], [21, 52], [27, 46.500], [34, 46.500], [80.500, 60], [81, 51], [76, 42.500], [68, 39], [30, 62], [37, 59], [45, 58.500]])}</g>`
    + `<image class="nod" href="data:image/svg+xml,${encodeURIComponent(foePicture('undertow', {}, 1, undertow(true)))}" x="25" y="-17" width="50" height="50"/>`;
};

/** One of the eleven at the long table, in salt until the night is over. */
const sitter = (i: number, x: number, y: number, awake: boolean, back = false): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-62 -164 140 168" stroke-linecap="round" stroke-linejoin="round">${shiftMan(MEN[i % MEN.length]!, back ? 'back' : awake ? 'awake' : 'asleep')}</svg>`;
  return `<image href="data:image/svg+xml,${encodeURIComponent(awake ? svg : salted(svg))}" x="${x - 8.4}" y="${y - 22}" width="19" height="22.800"/>`;
};
/** Crystals that hang from above, dark until somebody holds a light under them. */
const crystal = (x: number, y: number, w: number, h: number, lean: number, lit: boolean, near: 0 | 1 | 2): string => {
  const [fill, side] = lit ? ['#cdeeff', '#7fc4ee'] : ([['#2b4570', '#223659'], ['#38598a', '#2a4469'], ['#4a72a8', '#345682']] as const)[near];
  return `<path d="M${x - w} ${y}L${x + w} ${y}L${x + w * 0.8 + lean * 0.7} ${y + h * 0.7}L${x + lean} ${y + h}L${x - w * 0.7 + lean * 0.7} ${y + h * 0.66}z" fill="${fill}"/><path d="M${x + w * 0.2} ${y}L${x + w} ${y}L${x + w * 0.8 + lean * 0.7} ${y + h * 0.7}L${x + lean} ${y + h}z" fill="${side}" class="soft"/><path class="thin" d="M${x + w * 0.2} ${y}L${x + w * 0.1 + lean * 0.7} ${y + h * 0.68}L${x + lean} ${y + h}" ${lit ? 'style="stroke:#4f8fbd"' : ''}/>${lit || near < 2 ? '' : `<path class="edge" style="stroke:#a9d0f5;stroke-opacity:.6" d="M${x - w * 0.8} ${y}L${x - w * 0.52 + lean * 0.7} ${y + h * 0.64}L${x + lean * 0.96} ${y + h * 0.95}"/>`}`;
};
const CEILING = [[-50, 5, 30, -3], [-37, 4, 22, 2], [-24, 6, 40, 3], [-10, 4, 26, -2], [2, 6, 44, 3], [14, 4, 30, -1], [25, 7, 52, 2], [38, 4.500, 34, 3], [50, 8, 60, -1], [63, 4.500, 36, -3], [75, 7, 50, -2], [87, 4, 28, 1], [98, 6, 42, -3], [111, 4, 24, 2], [124, 6, 38, -2], [138, 5, 28, 1], [150, 5, 34, -2]] as const;

/** A spar or a rope: a coloured stroke with ink on both sides, as thick as one wants. */
const spar = (d: string, color: string, wide: number, ink = 1): string => `<path d="${d}" style="fill:none;stroke-width:${(wide + ink).toFixed(2)}"/><path d="${d}" style="fill:none;stroke:${color};stroke-width:${wide}"/>`;
/** Water that stayed behind on the flat and has the last light in it. */
const pool = (x: number, y: number, w: number): string => {
  const tongues = (grow: number): string => [[-0.45, 0, 0.55], [0.15, 0.09, 0.7], [0.6, -0.07, 0.42]].map(([dx, dy, k]) => `<ellipse cx="${(x + dx! * w).toFixed(1)}" cy="${(y + dy! * w).toFixed(1)}" rx="${(k! * w + grow).toFixed(1)}" ry="${(k! * w * 0.17 + grow * 0.6).toFixed(1)}"/>`).join('');
  return `<g fill="#6e4a48">${tongues(0.7)}</g><g fill="#a88bb0" class="soft">${tongues(0)}</g><path d="M${x - 0.6 * w} ${y - 0.02 * w}h${0.6 * w}M${x - 0.1 * w} ${y + 0.09 * w}h${0.7 * w}M${x + 0.4 * w} ${y - 0.06 * w}h${0.3 * w}" style="fill:none;stroke:#ffd9a4;stroke-width:${(0.035 * w).toFixed(2)}"/>`;
};
/** Something to steer by: red and square on one side of the channel, green and pointed on the other. */
const mark = (x: number, y: number, k: number, red: boolean): string => {
  const paint = red ? '#c4402e' : '#2f8a60';
  return `<g transform="translate(${x} ${y}) scale(${k})">${[0, 1, 2, 3].map((i) => box(-0.9, -4.6 - i * 4.4, 1.8, 4.6, i % 2 ? '#f0e6d0' : paint)).join('')}${red ? box(-3.6, -25, 7.2, 7, paint) : shape('M-4.200-18H4.200L0-26.500z', paint)}</g>`;
};
/** A can that marked the channel. In the water it stands, on dry ground it lies as the sea left it. */
const buoy = (x: number, y: number, k: number, lean: number): string => `<g transform="translate(${x} ${y}) rotate(${lean}) scale(${k})">${shape('M-4.500 0L-3.200-8H3.200L4.500 0z', '#c4402e')}${shape('M-4.100-2.600L-3.600-5.600H3.600L4.100-2.600z', '#f0e6d0')}${box(-0.8, -11, 1.6, 3, '#4c5861')}</g>`;
/** The deep channel between its walls of stone, from far away until in front of our feet. */
const CHANNEL = (() => {
  const rows = Array.from({ length: 27 }, (_, i) => 67 + (i / 26) ** 1.7 * 103);
  const side = (out: number): [number, number][] => rows.map((y) => {
    const near = (y - 65) / 105;
    return [57 + 22 * near + Math.sin((y - 67) / 6.2) * 7 * Math.min(1, near * 5) * Math.exp(-near * 1.2) + out * (1.6 + 40 * near), y];
  });
  const line = (points: readonly (readonly [number, number])[]): string => points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
  const [left, right, outLeft, outRight] = [side(-1), side(1), side(-1.32), side(1.32)];
  const stones = (from: typeof left, to: typeof left): string => from.flatMap(([x, y], i) => (i % 2 ? [`M${x.toFixed(1)} ${y.toFixed(1)}L${to[i]![0].toFixed(1)} ${y.toFixed(1)}`] : [])).join('');
  return `<path d="M${line(outLeft)}L${line([...outRight].reverse())}z" fill="#9a94a2"/><path class="thin" d="${stones(outLeft, left)}${stones(right, outRight)}"/><path d="M${line(left)}L${line([...right].reverse())}z" fill="#1f5f96"/><path d="M${line(left)}L${line([...side(-0.72)].reverse())}z" fill="#0b1024" fill-opacity=".3" class="soft"/>`;
})();

const SCENES: Record<Exclude<Place, 'cover'>, (look: Look) => string> = {
  // The boat house: a stove, a bench with tools, and somewhere to sleep.
  camp: ({ things = [], wide = false, dry = false, sea = false, talking }) => box(-60, -20, 220, 118, '#5c4434', 'class="soft"') + `<path class="thin" style="opacity:.55" d="${Array.from({ length: 28 }, (_, i) => `M${-58 + i * 8} -20V98`).join('')}"/>` + strokes([-60, -10, 220, 104], 150, [0.3, 7], 'stroke:#2a1a12;stroke-opacity:.4;stroke-width:.4', 3)
    + box(-60, 12, 220, 5, '#7a5a3c') + [-30, 24, 78, 130].map((x) => big(`M${x} 12L${x + 14} -8H${x + 20}L${x + 5} 17z`, '#6b4c32')).join('')
    + (sea ? PORTHOLE : `<g>${box(37, 30, 26, 26, '#e8dcc0')}<rect x="39" y="32" width="22" height="22" fill="#16304a"/>${dry ? '<path d="M39 46.500q6-1.300 11-.7t11 .2v8h-22z" fill="#8c7a56"/><ellipse cx="45.500" cy="50.600" rx="3.400" ry=".9" fill="#1d6272" class="thin"/><path class="thin" d="M51 49.500q2-.8 4 0M54 52.300q2-.8 4 0"/>' : '<path d="M39 46h22v8h-22z" fill="#17495a" class="soft"/><path d="M39 46h22" class="foam"/>'}${shape('M53 46l1-8h2.400l1 8z', '#f0e9d8')}<rect x="53.800" y="35.600" width="2.800" height="2.600" fill="#ffd45e"/>${glow(55.2, 37, 5)}<path class="thin" d="M50 32v22M39 43h22"/></g>`)
    + rods('steel', 'M12 58V-20M12 58q0 6 0 8', 'stroke:#3b444c;stroke-width:4') + shape('M1 70q0-6 11-6t11 6l1 24H0z', '#454f58') + glow(12, 82, 15) + box(5, 74, 14, 11, '#1b1f24') + shape('M7 84.500q-1-6 3-7.500q1-3 3-1q4 3 4 8.500z', '#ff9a35') + shape('M10 84.500q0-4 2.200-5q2.400 2 2 5z', '#ffd45e') + box(1, 94, 3, 5, '#2b3239') + box(20, 94, 3, 5, '#2b3239') + shape('M14 64q-1-5 4-5t5 5z', '#8a9aa2') + '<path class="thin" d="M23 61l3-2M15 59q3-4 6 0"/>'
    + rods('steel', 'M62 20Q84 56 108 20', 'stroke:#d8c69c;stroke-width:1') + shape('M68 29Q84 52 102 29Q98 58 84 56Q71 56 68 29z', '#8a9f7c') + strokes([74, 40, 20, 12], 14, [4, 1], 'stroke:#0b1024;stroke-opacity:.35;stroke-width:.4', 5)
    + box(58, 76, 46, 4, '#9b7448') + box(61, 80, 4, 19, '#6d4a2c') + box(97, 80, 4, 19, '#6d4a2c') + (things.includes('gramophone') ? '' : box(66, 68, 14, 8, '#a8483a') + '<path class="thin" d="M70 68q3-4 6 0M66 72h14"/>') + (things.includes('gramophone') ? '' : rods('steel', 'M84 75l9-5M93 70l2 2.400', 'stroke:#aab6bb;stroke-width:1.300'))
    + '<path class="thin" d="M50 17v6"/>' + lantern(50, 28, 1) + shape('M-60 96H160V176H-60z', '#4a3a30') + `<path class="thin" style="opacity:.5" d="M-60 102H160M-60 110H160M-60 122H160M-30 96l-8 74M10 96l-4 74M50 96v74M90 96l4 74M130 96l8 74"/>`
    + (things.includes('chair') ? '' : crate(30, 101, 11)) + barrel(-18, 100, '#5b86ab') + `<g>${[0, 1, 2].map((i) => `<ellipse cx="${112 + i * 0.6}" cy="${100 - i * 2.2}" rx="7" ry="2.200" fill="#b98a57"/>`).join('')}</g>` + furniture(things, wide, talking),
  // A pier that runs out to sea, away from us.
  pier: () => sky(...NIGHT) + stars + cloud(18, 34, 1.3, '#20384c') + cloud(74, 26, 1.1, '#1c3346', 80) + waves(66, 1, '#17495a', 16) + shape('M-60 66q30-9 58-4q16-9 30 1q20 1 24 6h-112z', '#1c3b40') + waves(72, 1.6, '#125062', 11, 2) + waves(82, 2.2, '#0e4152', 8)
    + shape('M22 150L43 70H59L84 150z', '#8a6238') + `<path class="thin" d="${Array.from({ length: 13 }, (_, i) => { const y = 71.5 + i * i * 0.5; const k = (y - 70) / 80; return `M${(43 - 21 * k).toFixed(1)} ${y.toFixed(1)}L${(59 + 25 * k).toFixed(1)} ${y.toFixed(1)}`; }).join('')}"/>` + '<path d="M43 70H59L63.500 82q-4 3-7 1t-6 2-6 .5-5 1.500l-.2-3zM36.500 92q5-3 9 0t8 1 6-2 9 2l3.600 13q-5 3-10 1t-9 2-8-2-13 2z" fill="#e6eeec" fill-opacity=".86" class="soft"/>' + strokes([38, 74, 26, 30], 40, [4, 0.1], 'stroke:#4a3018;stroke-opacity:.6;stroke-width:.4', 3)
    + [[42.4, 72, 5], [59.8, 72, 5], [38.6, 84, 8], [65, 84, 8], [32, 104, 13], [73, 104, 13]].map(([x, y, h]) => box(x! - h! * 0.11, y! - h!, h! * 0.24, h! * 1.3, '#4a3626') + shape(`M${x! - h! * 0.2} ${y! - h!}q${h! * 0.2}-${h! * 0.2} ${h! * 0.42} 0z`, '#dfe8e6')).join('')
    + `<path class="thin" d="M42.500 68q-1 7-3.600 9M38.600 78q-2 9-6.300 15M59.900 68q1 7 4.900 9M65.200 78q2 9 7.500 15"/>` + post(66, 92, 27) + crate(70, 98, 11) + crate(73, 87, 8, '#b58a58') + salt(28, 101, 1.1) + salt(50, 84, 0.5),
  // A street that climbs from the harbour, and nobody at the windows.
  town: () => sky('#101a30', '#3b4a63') + stars + cloud(50, 24, 1.2, '#2a3850') + shape('M-60 74q60-14 110-9t110 9v80H-60z', '#2c3a48') + house(38, 74, 11, 13, '#5d6a78', '#39465a', 4) + infirmary(50, 74, 0.42) + '<g class="far-smoke">' + [0, 1, 2].map((i) => smoke(60, 56, 0.9, -i * 1.4)).join('') + '</g>'
    + house(-52, 96, 38, 46, '#4c6470', '#33424f', 1) + house(-6, 90, 32, 36, '#7a5a48', '#54342e', 2) + house(66, 92, 30, 38, '#5a7a74', '#2f5058', 3) + house(99, 98, 40, 48, '#6a5a78', '#453a58', 7)
    + shape('M-60 96Q20 88 38 74H54Q66 88 160 98V170H-60z', '#5e6b70') + COBBLES + `<path class="thin" style="opacity:.4" d="M36 79q3-1.200 6 0m2 0q3-1.200 6 0m-18 5q3-1.400 7 0m2 0q3-1.400 7 0m2 0q3-1.400 7 0M26 91q4-1.700 8 0m3 0q4-1.700 8 0m3 0q4-1.700 8 0m3 0q4-1.700 8 0"/>`
    + box(3, 76, 8, 14, '#3a2a22') + `<circle cx="9.500" cy="84" r=".6" fill="#d9a441"/>` + rods('steel', 'M26 62h9', 'stroke:#5d6b75') + shape('M29 63h8v7h-8z', '#c9973f') + `<path class="thin" d="M31 66.500h4M33 64.800v3.600"/>` + post(62, 95, 26) + barrel(76, 97, '#5b86ab') + salt(20, 93, 0.9) + salt(84, 96, 1.2) + salt(-2, 92, 0.8),
  // The boiler house. Its doors stand open as soon as there is pressure on the line.
  works: ({ done = false }) => box(-60, -20, 220, 118, '#4a3a3c', 'class="soft"') + `<path class="thin" style="opacity:.5" d="${Array.from({ length: 22 }, (_, row) => `M-60 ${-16 + row * 5}H160${Array.from({ length: 24 }, (__, i) => `M${-58 + i * 9.4 + (row % 2) * 4.7} ${-16 + row * 5}v5`).join('')}`).join('')}"/>`
    + (done
      ? `<path d="M37 97V40q12-14 24 0V97z" fill="#1c2f4c"/><g class="soft"><path d="M37 78q12-5 24-1V97H37z" fill="#3a4a4c" class="soft"/><path d="M47 79V66h2V60l2.500-6 2.500 6v6h2v13z" fill="#4b4874" class="soft"/></g><circle cx="43" cy="46" r="2.600" class="moon"/><path d="M46 97L50.500 79H52L58 97z" fill="#8a8fa3" fill-opacity=".45" class="soft"/>` + big('M37 40L29 35.500V101L37 97z', '#4c5861', 'M33 37.700L29 35.500V101L33 99z') + big('M61 40L69 35.500V101L61 97z', '#4c5861', 'M65 37.700L69 35.500V101L65 99z') + '<path class="thin" d="M31 52L35.500 53M31 74h4.500M31 92L35.500 90M67 52L62.500 53M67 74h-4.500M67 92L62.500 90"/>'
      : big('M37 97V40q12-14 24 0V97z', '#4c5861') + '<path class="thin" d="M49 33.500V97M37 52H61M37 74H61M40 97V38M58 97V38"/>' + [42.500, 45.800, 52.200, 55.500].map((x) => [47, 56, 70, 78, 92].map((y) => `<circle cx="${x}" cy="${y}" r=".550" fill="#0b1016"/>`).join('')).join('') + rods('steel', 'M44 63H54', 'stroke:#c9973f;stroke-width:1.600'))
    + rods('steel', 'M-60 14H12Q18 14 18 20V52M160 20H88Q80 20 80 28V50M12 6H160', 'stroke:#8a6a4c;stroke-width:3') + `<path class="thin" d="M-20 12v4M30 4v4M96 18v4M120 4v4" style="stroke-width:2.400"/>`
    + big('M4 96V58q0-10 14-10t14 10v38z', '#b8653a', 'M25 49.600Q32 51 32 58V96H24Q28 72 25 49.600z') + strokes([6, 60, 14, 34], 12, [2.4, 0.2], 'stroke:#ffd9a0;stroke-opacity:.35;stroke-width:.5', 8) + `<path class="thin" d="M4 64q14 5 28 0M4 88q14 5 28 0"/>` + glow(18, 80, 13) + box(11, 74, 14, 11, '#2b2f36') + shape('M13 84q-1-6 3-7q1-3 3-1q4 2 4 8z', '#ff9a35') + shape('M12.500 66.500a5 5 0 1 0 11 0a5 5 0 1 0-11 0z', '#f0e8d6') + '<path class="thin" d="M18 66.500l3-2.600"/>'
    + big('M66 96V56q0-9 13-9t13 9v40z', '#4d8586', 'M85.500 48Q92 50 92 56V96H84Q88 70 85.500 48z') + strokes([68, 58, 13, 36], 12, [2.4, 0.2], 'stroke:#c9f5e4;stroke-opacity:.35;stroke-width:.5', 9) + `<path class="thin" d="M66 62q13 5 26 0M66 87q13 5 26 0"/>` + (done ? glow(79, 80, 11) : '') + box(73, 74, 12, 10, '#23282e') + (done ? shape('M75 83.500q-.8-5.500 2.600-6.500q1-2.600 2.800-.9q3.600 2 3.400 7.400z', '#ff9a35') : '') + shape('M74 64a5 5 0 1 0 10 0a5 5 0 1 0-10 0z', '#f0e8d6') + '<path class="thin" d="M79 64l-2.600-3"/>' + `<g class="puffs">${[0, 1, 2].map((i) => smoke(92, 50, 1, -i * 1.5)).join('')}</g>`
    + shape('M-60 96H160V170H-60z', '#3d4147') + strokes([-60, 98, 220, 60], 90, [5, 0.1], 'stroke:#0b1024;stroke-opacity:.4;stroke-width:.5', 4) + pile(77, 102, 11, 9, '#23262c') + `<path class="thin" d="M83 95l8-14M90 79l3 1.500" style="stroke-width:1.200"/>` + barrel(-10, 100) + barrel(104, 100, '#5b86ab') + salt(34, 101, 0.8),
  // Shallow basins in the open air. The sea was let into them, and the sun did the rest.
  pans: ({ dawn = false }) => {
    const [water, crust, clay, white] = dawn ? ['#e2a98a', '#fff3e0', '#a87a52', '#f7efe2'] : ['#3f6377', '#c6d3d2', '#74583f', '#cfdad8'];
    /** One basin, seen from its edge: the rim of planks, the water in it, and the salt that is left along the sides. */
    const basin = (y: number, high: number, from: number, to: number): string => {
      const [near, far] = [1 + (y + high - 72) / 60, 1 + (y - 72) / 60];
      const at = (x: number, k: number): string => (50 + (x - 50) * k).toFixed(1);
      return big(`M${at(from, far)} ${y}H${at(to, far)}L${at(to, near)} ${y + high}H${at(from, near)}z`, water) + `<path d="M${at(from + 1, near)} ${y + high - 0.7}H${at(to - 1, near)}L${at(to - 5, near)} ${(y + high * 0.72).toFixed(1)}Q${at((from + to) / 2, near)} ${(y + high * 0.95).toFixed(1)} ${at(from + 8, near)} ${(y + high * 0.76).toFixed(1)}z" fill="${crust}" class="soft"/>`
        + `<path class="foam" d="M${at(from + 6, far)} ${(y + high * 0.35).toFixed(1)}h7m5 ${(high * 0.16).toFixed(1)}h5"/>`;
    };
    return (dawn ? sky(...MORNING) + sun + cloud(18, 24, 1.2, '#c98a72') + cloud(86, 34, 1, '#d99a7c') : sky(...NIGHT) + stars + '<circle cx="66" cy="22" r="6" class="moon"/>' + cloud(20, 26, 1.4, '#20384c', 70) + cloud(92, 40, 1, '#1c3346'))
      + waves(65, 0.8, dawn ? '#4b9aa4' : '#1b4a5c', 15) + big('M-60 71Q-30 66-4 70T60 69T160 70V170H-60z', clay)
      // The tower for the brine, with the chute to the store.
      + rods('wood', 'M80 72L83 40M96 72L93 40M81 62H95M82 51H94M81 62L94 51M95 62L82 51', 'stroke:#7a5634;stroke-width:1.600') + big('M79 41V24H97V41z', '#4d8586', 'M92 24H97V41H92z') + '<path class="thin" d="M79 29H97M79 36H97"/>' + shape('M77 24L88 16L99 24z', '#8f4a2c') + rods('wood', 'M80 38L56 66', 'stroke:#9b7448;stroke-width:2')
      // Drying racks far off, and heaps in a row.
      + rods('wood', 'M8 71V60M20 71V60M6 60H22M6 65H22', 'stroke:#7a5634;stroke-width:1.100') + [[-44, 72, 8, 8], [-26, 73, 7, 7], [-8, 72, 6, 6], [30, 72, 6, 6], [42, 73, 8, 8], [54, 72, 7, 8], [118, 73, 8, 8], [138, 74, 9, 9]].map(([x, y, w, h]) => pile(x!, y!, w!, h!, white)).join('')
      + [-46, -14, 18, 50, 82, 114].map((x) => basin(75, 6, x + 1, x + 31)).join('') + [-46, -14, 18, 50, 82].map((x) => basin(84, 9, x + 1, x + 31)).join('') + [-14, 18, 50].map((x) => basin(97, 15, x + 1, x + 31)).join('')
      // A rake that somebody has left there.
      + rods('wood', 'M20 101L35 77', 'stroke:#9b7448;stroke-width:1.300') + box(31, 74.500, 9, 2.200, '#6d4a2c') + pile(78, 97, 11, 9, white) + (dawn ? '' : post(66, 96, 16)) + pile(-4, 98, 12, 10, white);
  },
  // Under the roof that is no longer there.
  chapel: ({ dawn = false, weather = 'calm' }) => (dawn ? sky(...MORNING) + sun : sky('#171638', '#4a4270')) + (weather === 'calm' ? stars + '<circle cx="36" cy="8" r="7" class="moon"/>' : cloud(26, 9, 1.5, '#37355c', 50) + cloud(80, 4, 1.3, '#403d68', 60)) + '<path d="M-60 24L-10 24L6 34L20 22L34 28L48 16L60 26L80 20L100 32L160 24V98H-60z" fill="#57527a" class="soft"/>' + shape('M-60 20L-10 20L6 30L20 18L34 24L48 12L60 22L80 16L100 28L160 20V26L100 34L80 22L60 28L48 18L34 30L20 24L6 36L-10 26H-60z', '#8a8fb0')
    + `<path class="thin" style="opacity:.35" d="${Array.from({ length: 11 }, (_, row) => `M-60 ${38 + row * 5.4}H160${Array.from({ length: 16 }, (__, i) => `M${-56 + i * 14 + (row % 2) * 7} ${38 + row * 5.4}v5.400`).join('')}`).join('')}"/>`
    + [-34, 8, 50, 92].map((x, i) => `${big(`M${x - 2} 78V50Q${x - 2} 36 ${x + 8} 32Q${x + 18} 36 ${x + 18} 50V78z`, '#3b3860')}<g>${[['#e06a4a', 0, 0], ['#5fc4a6', 1, 0], ['#ffd45e', 0, 1], ['#5b86ab', 1, 1], ['#b06ac0', 0, 2], ['#e0b04a', 1, 2]].map(([fill, col, row]) => (i === 2 && row === 0 ? '' : `<rect x="${x + 1 + Number(col) * 7.4}" y="${46 + Number(row) * 10}" width="6.600" height="9.200" fill="${fill}" fill-opacity=".85"/>`)).join('')}</g><path d="M${x + 1} 44Q${x + 1} 38 ${x + 8} 35Q${x + 15} 38 ${x + 15} 44z" fill="#ffd45e" fill-opacity=".85"/>`).join('')
    // The sea stands around it and inside, and only the aisle is still dry.
    + waves(82, 1, dawn ? '#3f8f9c' : '#1b4a5c', 14) + waves(89, 1.4, dawn ? '#35838f' : '#174354', 11, 2)
    + [-14, 28, 70, 114].map((x, i) => box(x - 3.4, 26, 6.8, 60, '#7d7aa0') + box(x - 5, 24, 10, 4, '#8f8cb4') + shape(`M${x - 5} ${86 + (i % 2)}V81h10v${5 + (i % 2)}q-5 1.600-10 0z`, '#8f8cb4') + `<path class="foam" d="M${x - 8} ${86.5 + (i % 2)}q3-1.300 5.500 0m5 .3q3-1.300 5.500 0M${x - 4} 90.500q4 1.200 8 0"/>`).join('')
    + big('M40 78H58L92 170H6z', '#77709c') + `<path class="thin" style="opacity:.6" d="M49 78V170M44.500 78L28 170M53.500 78L70 170${[80.5, 84, 88.5, 94, 101, 110, 122].map((y) => `M${(40 - (y - 78) * 0.37).toFixed(1)} ${y}H${(58 + (y - 78) * 0.37).toFixed(1)}`).join('')}"/>` + '<path d="M44.500 84L49 84V88.500H43.700zM49 94H55.200L56.600 101H49zM49 80.500H53.900L54.500 84H49zM42.700 94H36.500L34 101H41.500zM41.500 101H49V110H39.800z" fill="#a49dc8" fill-opacity=".5" class="soft"/>' + '<path d="M58 78L64 78L52 116H22z" class="ray"/>'
    + '<path class="foam" d="M39 82q-1.500 3-3.300 6t-3.400 8M59.500 82q1.600 3 3 6t3.600 8"/>' + `<g>${box(4, 87, 20, 3, '#6d4a2c')}${box(5, 79, 18, 2.4, '#7a5634')}${box(5.4, 81, 2, 9, '#5f3f22')}${box(20.600, 81, 2, 9, '#5f3f22')}<path class="foam" d="M1 90.500q6-1.600 12 0t13 0"/></g>` + (dawn ? '' : lantern(60, 88, 1)) + salt(80, 88, 1) + salt(38, 86, 0.6) + salt(20, 96, 0.9),
  // Props, rails, and the end of the light.
  mine: () => box(-60, -20, 220, 190, '#1a2440', 'class="soft"') + shape('M-60-20H160V170H-60zM20 100Q14 40 50 30Q86 40 80 100z', '#33456c', 'fill-rule="evenodd"') + strokes([-60, -10, 78, 104], 60, [5, 3], 'stroke:#0b1024;stroke-opacity:.45;stroke-width:.6', 2) + strokes([84, -10, 76, 104], 60, [-5, 3], 'stroke:#0b1024;stroke-opacity:.45;stroke-width:.6', 3) + strokes([-60, -10, 220, 40], 50, [6, 1], 'stroke:#8fb0e0;stroke-opacity:.2;stroke-width:.7', 5)
    + big('M30 96Q28 54 50 47Q72 54 70 96z', '#22304f') + big('M39 90Q38 66 50 61Q62 66 61 90z', '#141c30')
    + [[14, 86, 24, 100, 5], [28, 72, 38, 92, 3.4], [38, 62, 53, 87, 2.2]].map(([l, r, top, foot, w]) => box(l!, top!, w!, foot! - top!, '#8a6238') + box(r! - w!, top!, w!, foot! - top!, '#7a5634') + box(l! - 2, top! - w!, r! - l! + 4, w!, '#9b7448')).join('')
    + shape('M-60 100Q20 94 40 87H60Q80 94 160 100V170H-60z', '#2c3a5c') + rods('steel', 'M47 87L24 150M53 87L76 150', 'stroke:#aab6bb;stroke-width:1.600') + `<path class="thin" style="stroke:${INK};stroke-width:1.600" d="M45 90h10M43 94h14M40 100h20M36 108h28"/>` + '<path class="thin" d="M50 24v10"/>' + lantern(50, 38, 1.2)
    + salt(20, 101, 1.6, '#a9dcff') + salt(84, 100, 1.3, '#c9e8ff') + salt(-14, 99, 1.8, '#a9dcff') + salt(108, 100, 1.9, '#a9dcff') + shape('M70 24l3 9l2-6l3 8l2-12z', '#a9dcff') + shape('M26 22l2 7l2-4l2 9l3-13z', '#c9e8ff') + `<g>${shape('M66 84h15l-2 9h-11z', '#5d6a73')}${pile(73.5, 84, 7, 4, '#dfe8e6')}<circle cx="70" cy="95" r="2" fill="#2b2f36"/><circle cx="77" cy="95" r="2" fill="#2b2f36"/></g>`,
  // Where the children came with their candles: the whole ceiling answers a light.
  gallery: ({ done = false, wide = false }) => box(-60, -20, 220, 190, done ? '#274f7e' : '#141d38', 'class="soft"') + big('M-60 96V60Q-20 30 50 34T160 58V96z', done ? '#3f78ab' : '#20305a') + `<path d="M-60 96V62L-40 52L-20 66L2 56L18 70L34 58L50 72L62 60L82 68L96 54L118 66L136 56L160 64V96z" fill="${done ? '#3a71a4' : '#273b6b'}" class="soft"/><path d="M34 58L50 72V96H42zM62 60L82 68V96H72zM-40 52L-20 66V96H-30zM2 56L18 70V96H10zM96 54L118 66V96H106z" fill="#0b1024" fill-opacity=".16" class="soft"/>` + strokes([-60, 40, 220, 50], 90, [5, 1.4], done ? 'stroke:#d8f3ff;stroke-opacity:.4;stroke-width:.6' : 'stroke:#6f95c9;stroke-opacity:.2;stroke-width:.6', 4)
    + `<g ${wide ? 'transform="translate(0 -13)"' : ''}>` + (done ? '<path d="M50 92L-34-20H8z" class="ray"/><path d="M50 92L26-20H46z" class="ray"/><path d="M50 92L58-20H80z" class="ray"/><path d="M50 92L98-20H136z" class="ray"/>' : '') + '</g>'
    // Three rows, the farthest and shortest first. On a lying phone the ceiling is lower and the floor higher.
    + `<g ${wide ? 'transform="translate(13.600 50.500) scale(.727 .38)"' : ''}>`
    + Array.from({ length: 23 }, (_, i) => crystal(-56 + i * 9.4, 22 + ((i * 7) % 5), 3.4, 17 + ((i * 5) % 9), ((i * 3) % 5) - 2, done, 0)).join('') + shape('M-60-20H160V22Q130 30 104 24T50 27T-4 24T-60 26z', done ? '#5b9ccc' : '#263d66')
    + CEILING.map(([x, w, h, lean], i) => crystal(x + 6.5, 4 + (i % 3) * 3, w * 0.85, h * 0.72, -lean, done, 1)).join('') + shape('M-60-20H160V6Q120 13 90 7T30 9T-60 8z', done ? '#6fb0dc' : '#325080') + CEILING.map(([x, w, h, lean]) => crystal(x, -20, w * 1.15, h * 1.08, lean, done, 2)).join('') + '</g>'
    + (done ? [[24, 36], [50, 45], [76, 36], [4, 30], [98, 28], [38, 24], [63, 26], [18, 55], [84, 56], [44, 62]].map(([x, y], i) => `<path class="star" style="animation-delay:${-i * 0.6}s" d="M${x} ${y! - 3.4}l.8 2.600 2.600.8-2.600.8-.8 2.600-.8-2.600-2.600-.8 2.600-.8z"/>`).join('') : '')
    + `<g ${wide ? 'transform="translate(0 -13)"' : ''}>` + shape('M-60 90Q-20 82 20 88T100 86T160 90V190H-60z', done ? '#436a98' : '#3f578c')
    + [[-30, 94, 1.8], [10, 97, 1.3], [90, 96, 1.5], [112, 94, 2], [136, 97, 1.4], [22, 91, 1.2], [80, 89, 1], [70, 88, 0.6]].map(([x, y, size]) => salt(x!, y!, size!, done ? '#cdeeff' : '#5a82b8')).join('')
    + (done ? '' : '<ellipse cx="72" cy="97" rx="40" ry="8" fill="#ffe0a0" fill-opacity=".13" class="soft"/><ellipse cx="74" cy="97" rx="22" ry="5" fill="#ffe0a0" fill-opacity=".28" class="soft"/>')
    // What the children left: stumps of candles on a flat stone.
    + shape('M32 95q18-5 36 0l-3 7H35z', done ? '#7da3c4' : '#566a92') + [[38, 6], [44, 9], [50, 7], [56, 10], [62, 5]].map(([x, h]) => (done ? glow(x!, 91 - h!, 6) : '') + box(x! - 1.3, 94 - h!, 2.6, h!, '#f0e8d6') + (done ? shape(`M${x} ${94 - h! - 5.4}q2.300 3 0 5q-2.300-2 0-5z`, '#ffd45e') : `<path class="thin" d="M${x} ${94 - h!}v-1.400"/>`)).join('') + (done ? '' : lantern(76, 95, 1)) + '</g>',
  // The small bell under the roof, and whoever it calls.
  belfry: ({ dawn = false, done = false, wide = false }) => (dawn ? sky(...MORNING) : sky('#171638', '#4a4270')) + stars + `<g ${wide ? 'transform="translate(25 37) scale(.5)"' : ''}>` + `<circle cx="50" ${dawn ? 'cy="46" r="11" class="sun"' : 'cy="40" r="7" class="moon"'}/>`
    + `<path d="M-130-20H230V90H-130zM26 90V34Q26 8 50 2Q74 8 74 34V90z" fill="#6a6590" fill-rule="evenodd"/>` + `<path class="thin" style="opacity:.35" d="${Array.from({ length: 20 }, (_, row) => `M-130 ${-14 + row * 5.4}H25.500M74.500 ${-14 + row * 5.4}H230${[-122, -108, -94, -80, -66, -52, -38, -24, -10, 4, 18, 80, 94, 108, 122, 136, 150, 164, 178, 192, 206, 220].map((x) => `M${x + (row % 2) * 5} ${-14 + row * 5.4}v5.400`).join('')}`).join('')}"/>`
    + shape('M22 90V34Q22 4 50-3Q78 4 78 34V90H74V34Q74 8 50 2Q26 8 26 34V90z', '#8f8cb4') + box(20, 15, 60, 4.4, '#7a5634') + `<g class="${dawn ? '' : 'swings'}">${rods('steel', 'M50 19v4', 'stroke:#4c5861;stroke-width:1.600')}${shape('M42 40q3-3 3-9q0-8 5-8t5 8q0 6 3 9z', '#dba63c')}<path class="thin" d="M44.500 34h11M43 38h14"/><circle cx="50" cy="42" r="1.800" fill="#8a6420"/><path class="thin" d="M50 43Q47 58 50 74" style="stroke:#e9e2cf;stroke-width:1.300"/></g>`
    + shape('M-130 88H230V270H-130z', '#3b3a5c') + (done ? [[-2, 94], [12, 92], [26, 93], [40, 91], [54, 92], [68, 91], [82, 93], [5, 102], [33, 102], [61, 102], [89, 102]].map(([x, y], i) => `<g class="nod" style="animation-delay:${-i * 0.37}s">${sheet(townsperson([3, 2, 4, 0, 3, 4, 1, 1, 5, 2, 5][i]!, i), x!, y!, 1.5)}</g>`).join('') : `<path class="foam" d="M-40 96q8-2 16 0m30 3q10-2 20 0m34-3q8-2 16 0"/>` + lantern(66, 90, 1.1) + salt(20, 95, 1.2) + salt(84, 96, 0.9)) + '</g>',
  // The harbour office: a desk, a book, and a window from which he could see the boats.
  office: ({ done = false }) => box(-60, -20, 220, 118, '#4c5f62', 'class="soft"') + `<path class="thin" style="opacity:.5" d="${Array.from({ length: 16 }, (_, i) => `M-60 ${-14 + i * 7}H160`).join('')}"/>` + strokes([-60, -10, 220, 104], 120, [6, 0.2], 'stroke:#0b1024;stroke-opacity:.3;stroke-width:.4', 3)
    + `<g>${box(34, 18, 34, 30, '#e8dcc0')}<rect x="36.500" y="20.500" width="29" height="25" fill="#12263a"/><path d="M36.500 38H65.500V45.500H36.500z" fill="#17495a" class="soft"/><path d="M36.500 38H65.500" class="foam"/>${shape('M42 45.500L48 38.500H51L54 45.500z', '#9b7448')}${rods('steel', 'M60 45V30', 'stroke:#4c5861;stroke-width:.900')}${glow(60, 29, 5)}<circle cx="60" cy="29" r="1.300" fill="#ffd45e"/>${strokes([37, 21, 27, 23], 26, [-1.4, 4.6], 'stroke:#cfe6ee;stroke-opacity:.5;stroke-width:.35', 6)}<path class="thin" d="M51 20.500v25M36.500 33H65.500" style="stroke-width:1"/></g>`
    + `<g>${box(4, 16, 22, 30, '#e8d9ae')}${shape('M9 38q-1-12 5-15q8-1 8 8q0 7-6 9z', '#6d9468')}<path class="thin" d="M12 34l3-5l3 3"/><circle cx="17" cy="24.500" r=".9" fill="#c0412f"/></g>` + `<circle cx="80" cy="26" r="7" fill="#f0e8d6"/><path class="thin" d="M80 26v-4.500M80 26l3 2M80 20.500v1M80 30.500v1M74.500 26h1M84.500 26h1"/>`
    + box(76, 44, 34, 3, '#7a5634') + [[78, '#a8483a'], [82, '#5b86ab'], [86, '#c9973f'], [90, '#6d9468'], [96, '#7a5a48'], [100, '#a8483a']].map(([x, fill]) => box(Number(x), 34, 3.4, 10, String(fill))).join('') + [-44, -24].map((x) => box(x, 24, 16, 60, '#7a5a3c') + [0, 1, 2, 3].map((i) => box(x + 1.5, 27 + i * 14, 13, 11, '#5c4434') + `<circle cx="${x + 8}" cy="${32.5 + i * 14}" r=".9" fill="#d9a441"/>`).join('')).join('')
    + shape('M-60 96H160V170H-60z', '#4a3a30') + `<path class="thin" style="opacity:.5" d="M-60 104H160M-60 114H160M10 96l-6 74M50 96v74M90 96l6 74"/>` + box(14, 72, 68, 5, '#9b7448') + box(18, 77, 18, 22, '#8a6238') + box(62, 77, 16, 22, '#7a5634') + [82, 90].map((y) => `<circle cx="27" cy="${y}" r=".9" fill="#d9a441"/>`).join('') + '<path class="thin" d="M18 86H36"/>'
    + lantern(70, 68.500, 1.2) + (done ? '<path d="M40 70.500H58V72H40z" fill="#0b1024" fill-opacity=".3" class="soft"/>' : shape('M38 71q5-4.500 11-2q6-2.500 11 2l-1-9q-5-3-10-.6q-5-2.400-10 .6z', '#fdf3d6') + '<path class="thin" d="M49 60.500V69M41 64q3-1.500 6-.5M41 66.500q3-1.500 6-.5M51 63.500q3-1 6 .5M51 66q3-1 6 .5" style="stroke-width:.400"/>' + rods('steel', 'M62 71l4-6', 'stroke:#e9e2cf;stroke-width:.700'))
    + salt(8, 98, 1) + salt(92, 98, 1.3),
  // At the top of it, where the lens is: held by something in the night, and free again in the morning.
  top: ({ dawn = false, done = false, wide = false }) => (dawn ? sky(...MORNING) + '<circle cx="82" cy="62" r="11" class="sun"/>' + cloud(14, 40, 1.2, '#c98a72') + cloud(104, 30, 1.1, '#d99a7c') + waves(78, 1, '#4b9aa4', 15) + waves(86, 1.4, '#3b8b98', 10, 2) : sky('#0b1020', '#33405c') + cloud(12, 24, 1.8, '#1a2238', 40) + cloud(86, 14, 2, '#222c46', 50) + cloud(100, 44, 1.4, '#1a2238', 46) + waves(78, 1.8, '#17384c', 9) + waves(86, 2.4, '#122f42', 6, 2))
    // On a lying phone there is less height above the words, so it is seen from farther away.
    + `<g ${wide ? 'transform="translate(27.500 47) scale(.45)"' : ''}>` + shape('M30 78H70L76 170H24z', '#f0e9d8') + shape('M28.600 100H71.400L74 140H26z', '#c0412f') + '<path d="M60 78H70L76 170H62z" fill="#0b1024" fill-opacity=".24" class="soft"/>'
    + (done ? '<path d="M50 46L-170-18V110z" class="ray"/><path d="M50 46L270-18V110z" class="ray"/>' : '') + `<rect x="33" y="27" width="34" height="41" fill="${done ? '#ffe9a8' : '#12263a'}"/>` + (done ? glow(50, 47, 22) : '')
    + shape('M43 66V62H57V66z', '#8a6420') + shape('M41 47Q41 32 50 32Q59 32 59 47Q59 62 50 62Q41 62 41 47z', done ? '#fff6d0' : '#7fa3ad') + `<path class="thin" d="M43 39Q50 42 57 39M41.300 44.500Q50 47 58.700 44.500M41.300 50Q50 52.500 58.700 50M43 56Q50 58.500 57 56"/>` + (done ? '<circle cx="50" cy="47" r="4" fill="#ffd45e"/>' : '')
    + rods('steel', 'M33 27V68M44.300 27V68M55.700 27V68M67 27V68M33 47H67', 'stroke:#4c5861;stroke-width:1.100') + shape('M28 28Q30 10 50 7Q70 10 72 28z', '#c0412f') + '<path d="M58 8Q70 12 72 28H62z" fill="#0b1024" fill-opacity=".24" class="soft"/>' + box(48.500, 0, 3, 8, '#4c5861') + '<circle cx="50" cy="-1" r="2.200" fill="#dba63c"/>'
    + (done ? '' : holding()) + box(20, 68, 60, 5, '#4c5861') + rods('steel', `M20 60H80${Array.from({ length: 9 }, (_, i) => `M${21 + i * 7.25} 60V68`).join('')}`, 'stroke:#8a9aa2;stroke-width:.900') + shape('M24 73H76L70 80H30z', '#3a444c') + '</g>',
  // At the foot of the lighthouse.
  tower: ({ dawn = false }) => (dawn ? sky(...MORNING) + sun + cloud(16, 22, 1.2, '#c98a72') + cloud(88, 34, 1, '#d99a7c') + waves(74, 1.2, '#4b8a94', 14) + waves(82, 1.6, '#3b7f8c', 10, 2) : sky('#0b1020', '#33405c') + cloud(16, 22, 1.8, '#1a2238', 40) + cloud(64, 14, 2, '#222c46', 50) + cloud(88, 34, 1.5, '#1a2238', 46) + waves(74, 2.4, '#17384c', 9) + waves(82, 3, '#122f42', 6, 2)) + shape('M-20 100Q0 78 26 80Q50 70 78 80Q104 80 124 102L160 104V170H-60V104z', '#4a4f5c') + strokes([-10, 84, 124, 18], 60, [4, 1.6], 'stroke:#0b1024;stroke-opacity:.5;stroke-width:.6', 4)
    + big('M34 84L40-24H66L72 84z', '#f0e9d8') + big('M35.200 62L37 30H69L70.800 62z', '#c0412f') + big('M38.700 0L40-24H66L67.300 0z', '#c0412f') + '<path d="M60-24H66L72 84H62Q66 30 60-24z" fill="#0b1024" fill-opacity=".24" class="soft"/>' + strokes([38, 0, 20, 82], 26, [3, 0.2], 'stroke:#0b1024;stroke-opacity:.25;stroke-width:.5', 6)
    + shape('M47 84V68q6-7 12 0V84z', '#4a3226') + '<path class="thin" d="M51 66v18M55 66v18"/><circle cx="57" cy="76" r=".7" fill="#d9a441"/>' + [44, 12].map((y) => `<rect x="50" y="${y}" width="6" height="8" fill="#e8dcc0"/><rect x="50.800" y="${y + 0.8}" width="4.400" height="6.400" class="window"/>`).join('')
    + [[44, 84, 18], [41, 88, 24], [37, 92.500, 32]].map(([x, y, w]) => box(x!, y!, w!, 4.6, '#8a8fa3')).join('') + rods('steel', 'M80 98V84M92 101V88M104 104V92M80 86Q92 90 116 95', 'stroke:#5d6b75') + rods('steel', 'M62.500 66H67.500V68.500', 'stroke:#5d6b75;stroke-width:.900') + lantern(67.500, 73.500) + salt(28, 96, 1.4) + salt(80, 99, 1.1),
  // Where the sea was, on the first evening: the sun goes down behind a wreck.
  ebb: () => sky('#3a2b50', '#ff9a5e') + cloud(22, 26, 1.3, '#7e4d6c') + cloud(82, 18, 1, '#93566c', 70) + '<circle cx="40" cy="59" r="9.500" class="sun"/>' + waves(65, 0.6, '#8f6687', 18) + '<path d="M26 66.500h22M30 68h15" style="fill:none;stroke:#ffd9a4;stroke-width:.700"/>'
    + `<g transform="translate(53 34) scale(.36)">${island(92, 'on', 'on')}</g>` + shape('M-60 69q50-3 110-1t110 1v101H-60z', '#b57a58') + grit(71) + pool(80, 75, 11) + pool(-30, 77, 16) + pool(124, 80, 14)
    // The wreck, open from above, with the stump of her mast and what is left of the sail.
    + '<g transform="translate(9 9.500) scale(.86)">' + spar('M31 74L23 36M16 45L36 41', '#6b4230', 2) + big('M17 45.500L34 42Q31 50 35 58Q30 55 27.500 60Q24 54 20 57Q21 50 17 45.500z', '#d9b48e', 'M27 43.500L34 42Q31 50 35 58Q30 55 28.500 58Q30 50 27 43.500z') + '<path class="thin" d="M23 37L2 68M23 37L58 70"/>'
    + spar([4, 11, 18, 25, 41, 48, 55, 62].map((x, i) => `M${x} ${70 + i * 0.4}Q${x - 1.5} 64 ${x - 2.5 + i * 0.7} ${59 + ((i * 5) % 4)}`).join(''), '#6b4230', 1.7)
    + big('M-4 66Q30 74 72 64Q70 80 56 86H16Q0 82-4 66z', '#54302e', 'M-1.500 74Q30 81 70 73Q66 82 56 86H16Q3 83-1.500 74z') + '<path d="M1 77.500Q30 84 67 77Q63 83.500 56 86H16Q6 84 1 77.500z" fill="#8a3528"/>' + `<path class="thin" d="M-3 70Q30 78 71 68.500M-1.500 74Q30 81 70 73M14 72v4M30 74v4M22 77v4M52 72.500v4M60 75v4"/>` + spar('M-5 65.500Q30 74 73 63.500', '#7e4c36', 1.7)
    // The way aboard, with the pennants of whoever was here first.
    + big('M40 72L48 71.500L56 92H41z', '#a56a3c') + '<path class="thin" d="M40.500 76L49.500 75.500M40.500 80.500L51.500 80M41 85.500L53.500 85"/>' + [[36, 90], [62, 90]].map(([x, y]) => box(x! - 0.8, y! - 15, 1.6, 15, '#5a3828') + `<circle cx="${x}" cy="${y! - 15.6}" r="1.300" fill="#f0c25a"/>`).join('') + '<path class="thin" d="M36 76Q49 82 62 76"/>' + [[39, 77.3, '#c4402e'], [43.4, 78.6, '#f0e6d0'], [47.8, 79.1, '#4d8fa8'], [52.2, 78.8, '#e0b045'], [56.6, 77.8, '#c4402e']].map(([x, y, fill]) => `<path d="M${x} ${y}h3l-1.500 3.400z" fill="${fill}"/>`).join('') + '</g>'
    // Stones with coral on them, and more of the water that forgot to leave.
    + pool(76, 99, 12) + pool(14, 106, 17) + shape('M8 98q-3-9 6-12q4-6 10-2q8 0 8 8q3 4-1 7z', '#40364a') + rods('steel', 'M15 86v-8M15 82l-4-4M15 81l4-5M24 85l2-8M25 81l4-3', 'stroke:#f08a3c;stroke-width:1.500') + shape('M70 90l2.500-5l2 3.600l4.400-.6l-2.800 3.400l1.400 4.200l-4-1.600l-3.600 2.400l.4-4.400z', '#d9604a') + salt(92, 92, 1, '#f0cfae'),
  // One of the eleven ships, from the inside. The moon looks in through her ribs.
  graveyard: () => {
    const WOOD = ['#8f7a55', '#84704f', '#77654a'];
    /** Pairs of ribs, the farthest first: how large each one is. */
    const ribs = [0.2, 0.28, 0.39, 0.55, 0.78, 1.12];
    /** The side of the ship at a height between the floor and the rail. */
    const at = (k: number, side: number, up: number): [number, number] => [50 + side * k * (30 + 26 * Math.sqrt(up) + 6 * up), 60 + k * 36 - up * k * 78];
    const dot = ([x, y]: readonly [number, number]): string => `${x.toFixed(1)} ${y.toFixed(1)}`;
    const random = Random.for(14, 3);
    const wreck = (x: number, y: number, k: number, fill: string): string => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-20 0Q-16 8 0 8T22-2L18 2Q0 5-20 0z" fill="${fill}"/><path d="${[-14, -8, -2, 4, 10, 16].map((dx) => `M${dx} 5Q${dx - 5}-10 ${dx + 1}-20`).join('')}" style="fill:none;stroke:${fill};stroke-width:2"/></g>`;
    return sky('#0b2622', '#6fae9c') + stars + '<circle cx="63" cy="19" r="12" fill="#d8f5e4" fill-opacity=".3" class="soft" style="filter:blur(3px)"/><circle cx="63" cy="19" r="7" fill="#e6f8ea"/><path d="M60 15q2-1.500 4 0M65.500 21q1.500-1 2.500.5" class="thin" style="stroke:#9fcdb8"/>' + cloud(24, 24, 1.1, '#28544c') + cloud(88, 34, 0.9, '#39685e', 70)
      + `<g class="soft">${wreck(33, 53, 0.55, '#467d70')}${wreck(70, 52, 0.7, '#467d70')}${wreck(-8, 54, 1, '#35665b')}${wreck(108, 52, 1.1, '#35665b')}</g>` + shape('M-60 60H160V172H-60z', '#4f6f5c') + strokes([-58, 62, 212, 44], 90, [3.4, 0.5], 'stroke:#16302a;stroke-opacity:.5;stroke-width:.4', 5)
      // Her floor, with the sand that came in, and the keel along the middle.
      + `<path d="M${dot(at(0.2, -1, 0))}L${dot(at(0.2, 1, 0))}L${dot(at(3.1, 1, 0))}L${dot(at(3.1, -1, 0))}z" fill="#83845f"/>` + `<path class="thin" style="opacity:.75" d="${[-24, -17, -10, 10, 17, 24].map((x) => `M${(50 + x * 0.2).toFixed(1)} 67.200L${50 + x * 3.1} 171.600`).join('')}"/>` + strokes([-40, 72, 180, 50], 70, [4, 0.3], 'stroke:#22392f;stroke-opacity:.4;stroke-width:.5', 4)
      + '<path d="M34 76q9-3 13 1t-3 5t-14 1t4-7zM58 82q9-4 18-1t1 6t-16 3t-3-8zM16 92q9-6 20-2t-2 9t-22 2t4-9z" fill="#a9a077" class="soft"/>' + big('M48.900 67L51.100 67L68 171H32z', '#54422f', 'M50.500 67L51.100 67L68 171H56z')
      + ribs.slice(0, 5).map((k) => `<path d="M${dot(at(k, -1, 0))}L${dot(at(k, 1, 0))}v${(4.4 * k).toFixed(1)}L${50 - 31 * k} ${(60 + 40.4 * k).toFixed(1)}z" fill="#4e4030"/>`).join('')
      // The bow, where her two sides meet, and its post.
      + big(`M${dot(at(0.2, -1, 0))}L${dot(at(0.2, -1, 0.9))}Q46 53 50 51Q54 53 ${dot(at(0.2, 1, 0.9))}L${dot(at(0.2, 1, 0))}z`, '#5c5a42') + '<path class="thin" d="M40.500 57Q50 60 59.500 57M41.500 61Q50 64 58.500 61"/>' + big('M48.300 68L48.600 44Q49 36 53 32L55 34Q52 38 51.600 44L51.700 68z', '#6a5640')
      + ribs.flatMap((k, i) => [-1, 1].map((side) => {
        const next = ribs[i + 1];
        const planks = next === undefined ? '' : [0.02, 0.19, 0.36, 0.53, 0.7].map((up) => (random.chance(0.1 + up * 0.75) ? '' : `<path d="${bend(`M${dot(at(k, side, up))}L${dot(at(next, side, up))}L${dot(at(next, side, up + 0.145))}L${dot(at(k, side, up + 0.145))}z`).d}" fill="${side > 0 ? '#4c4a38' : random.pick(['#6d6a4c', '#646247', '#747050'])}"/>`)).join('');
        // Some of them have broken off.
        const high = random.chance(0.25) ? 0.62 : 1;
        const steps = [0, 0.04, 0.12, 0.25, 0.45, 0.7, 1].map((up) => at(k, side, up * high));
        const wide = 6.6 * k;
        return `${planks}<path d="M${steps.map(dot).join('L')}L${[...steps].reverse().map(([x, y], n) => dot([x - side * wide * (n === 0 ? 0.55 : 1), y - (n === 0 ? wide * 0.4 : 0)])).join('L')}z" fill="${side > 0 ? '#6b5a42' : WOOD[i % 3]}"/>${side < 0 ? '' : `<path d="M${steps.map(dot).join('L')}L${[...steps].reverse().map(([x, y]) => dot([x - side * wide * 0.45, y])).join('L')}z" fill="#0b1024" fill-opacity=".3" class="soft"/>`}`;
      })).join('')
      + '<path d="M58 24L70 24L66 172H2z" fill="#d8f5e4" fill-opacity=".13" class="soft"/>'
      // The mast went over the side and took a rag of the sail along.
      + big('M26 83L27 79.500L71 61L72.500 64z', '#8a7350') + big('M47 72.500L62 66Q66 74 63 82Q59 78 56 83Q50 80 47 72.500z', '#cfd3b8', 'M56 69L62 66Q66 74 63 82Q61 80 59.500 80.500Q60 74 56 69z')
      + '<path d="M22 97q8-4 15 0t-5 5t-13-1t3-4zM68 92q8-3 13 0t-4 5t-13-1t4-4z" fill="#2f97a4"/><path class="foam" d="M24 98.500q4-1.500 7 0M70 93.500q3-1.200 6 0"/>' + post(59, 93, 11) + barrel(80, 90, '#7a5638') + salt(33, 92, 0.8, '#d3e8da');
  },
  // The old way in, deep and blue between its walls: four lamps, the marks of the channel, the great light behind them, and iron legs far out.
  channel: ({ done = false }) => sky('#15143a', '#a186b4') + stars + cloud(26, 26, 1.1, '#38365f') + cloud(84, 40, 0.9, '#5a5080', 70) + waves(64, 0.8, '#3a5f92', 18)
    + `<g transform="translate(46 30) scale(.4)">${island(92, 'on', 'on')}</g><g transform="translate(25 56) scale(.42)">${rig(0, 0, 'runs')}</g>` + shape('M-60 67q50-3 110-1t110 1v104H-60z', done ? '#8b7f90' : '#746c80') + strokes([-58, 70, 212, 44], 120, [3.4, 0.5], 'stroke:#332c48;stroke-opacity:.5;stroke-width:.4', 5) + strokes([-58, 70, 212, 44], 60, [2.6, -0.3], 'stroke:#d9cfe8;stroke-opacity:.3;stroke-width:.5', 6)
    + CHANNEL + '<path class="foam" d="M57 74q2-.900 4 0M62 82q3-1.200 6 0M58 91q4-1.600 8 0M70 98q5-1.800 10 0M62 108q6-2 12 0"/>'
    // Somebody's boat, and a can that still swims.
    + `<g class="nod" transform="translate(-3 2)">${shape('M60 91.500Q67 94.500 76 90.500Q75 96 71 97H64.500Q61 95.500 60 91.500z', '#b7663a')}${box(65.500, 91.800, 1.4, 3, '#6d4a2c')}</g><g class="nod" style="animation-delay:-2s">${buoy(64, 80, 0.5, 6)}</g>`
    + mark(71.500, 71.500, 0.3, true) + mark(51.500, 74.500, 0.42, false) + mark(75, 85, 0.6, true) + mark(47, 90, 0.8, false)
    + ([[43, 74, 0.42], [66, 72, 0.4], [32, 84, 0.72], [82, 93, 1]] as const).map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})">${shape('M-5 1Q0-5 5 1z', '#5f5f70')}${box(-0.8, -26, 1.6, 25, '#4c5861')}${lantern(0, -29, 1.25, done)}</g>`).join('')
    // Others lie where the sea left them, on their chains.
    + spar('M30 95.500q5 3 9 0t8-1.500', '#5f6472', 0.7, 0.9) + '<path d="M30 95.500q5 3 9 0t8-1.500" style="fill:none;stroke-width:.700;stroke-linecap:butt;stroke-dasharray:.6 1.1"/>' + buoy(26, 97, 1.25, -62) + buoy(-12, 92, 1.2, 50) + buoy(112, 88, 1, -40) + salt(17, 82, 0.7, '#d4cfe4') + salt(100, 98, 1, '#d4cfe4'),
  // A rock in the middle of the bay, and somebody on it who counts.
  rock: ({ done = false }) => sky('#0f1f33', '#4f6b70') + stars + '<circle cx="33" cy="15" r="6" class="moon"/>' + cloud(22, 34, 1.2, '#2c4354') + cloud(80, 24, 1, '#385262', 70) + waves(64, 0.8, '#22606f', 18) + shape('M-60 67q50-4 110-2t110 2v104H-60z', '#8a8058') + grit(70)
    // The ribs of a ship far off, and the water that stands in long strips behind and before the rock.
    + spar('M16 72Q30 74 40 71M18 72Q14 64 17 57M23 73Q19 63 22.500 55M28 73Q25 64 28.500 56M33 72.500Q31 65 34 59', '#4f4038', 1.4, 0.8) + shape('M60 75h42l5 4.500H63z', '#1d7384') + '<path class="foam" d="M70 77q3-1 6 0m8 .5q3-1 6 0"/>'
    + `<g>${shape('M-60 62h34l3 5 8 1v7H-60z', '#7d8488')}<path class="thin" d="M-60 67h34M-50 62v5M-38 62v5M-44 67v6M-30 67v6"/></g>`
    + shape('M22 95Q24 84 33 79Q32 68 42 64Q48 57 57 60Q66 60 67 70Q77 74 77 84Q84 88 84 95Q54 102 22 95z', '#5d6675') + strokes([34, 66, 38, 26], 26, [1.4, 3], 'stroke:#0b1024;stroke-opacity:.4;stroke-width:.5', 6) + shape('M42 64Q48 57 57 60Q66 60 67 70Q60 66 54 67Q48 65 42 64z', '#7f8a97') + rods('steel', 'M30 90q-3-3-2-7M31 89q1-4 4-6M74 92q3-3 2-8', 'stroke:#e06a4a;stroke-width:1.300')
    + (done ? '' : person('tam', 55, 63, 0.95)) + shape('M-8 98H30L25 105H-16z', '#1d7384') + '<path class="foam" d="M2 101q4-1.400 8 0"/>' + post(82, 97, 15) + `<path class="thin" style="opacity:.5" d="${Array.from({ length: 9 }, (_, i) => `M${-20 + i * 5} ${78 + i * 2.1}q1-.9 2 0`).join('')}"/>`
    + shape('M84 101l2.500-5l2 3.600l4.400-.6l-2.800 3.400l1.400 4.200l-4-1.600l-3.600 2.400l.4-4.400z', '#e09a4e') + salt(26, 98, 0.9),
  // Green, with a white rail.
  wreck: () => sky('#1b2f4a', '#8a7f8c') + stars + cloud(70, 24, 1.2, '#42526c') + waves(64, 0.8, '#3d7f8c', 18) + shape('M-60 67q50-4 110-2t110 2v104H-60z', '#a48a5a') + grit(70)
    + `<g transform="rotate(-8 50 84)">${box(56, 26, 1.8, 36, '#6d4a2c')}${rods('steel', 'M57 28L24 62M57 28L84 60', 'stroke:#2b2f36;stroke-width:.500')}${box(30, 42, 22, 20, '#e9e2cf')}${box(28, 39.500, 26, 3, '#2f6b52')}${[32.5, 39, 45.5].map((x) => `<rect x="${x}" y="46" width="4.400" height="5" class="window"/>`).join('')}${box(63, 45, 7, 17, '#c9973f')}${box(62.500, 45, 8, 3.4, '#23282e')}`
    + `${big('M8 62H90Q93 78 78 94H26Q12 84 8 62z', '#2f7a58', 'M12 74Q50 84 88 76Q84 88 78 94H26Q15 86 12 74z')}<path d="M8.300 64.600H89.800" fill="none" style="stroke:#f0ead8;stroke-width:2.200"/><path class="thin" d="M8 62H90M8.600 66.200H89.600"/>${rods('steel', 'M10 61V55M22 61V55M70 61V55M80 61V55M88 61V55M10 55H28M70 55H88', 'stroke:#f0ead8;stroke-width:.900')}${strokes([16, 68, 66, 20], 34, [3, 0.4], 'stroke:#0b1024;stroke-opacity:.35;stroke-width:.5', 7)}`
    + `${shape('M44 84q4-7 10-4q6-1 7 6q-3 5-9 5q-7-1-8-7z', '#14202a')}${[18, 78].map((x) => `<circle cx="${x}" cy="72" r="2.200" fill="#16242e"/>`).join('')}<path d="M24 72l3 6M27 70.500l2.400 5" class="thin"/></g>` + shape('M-60 95Q20 88 50 94T160 92V170H-60z', '#b0935e') + grit(97) + salt(24, 96, 1.2) + salt(82, 97, 1.5) + salt(66, 95, 0.6),
  // Where the night shift sat down to supper.
  mess: ({ dawn = false, done = false }) => box(-60, -20, 220, 118, '#46525c', 'class="soft"') + `<path class="thin" style="opacity:.55" d="M-60 14H160M-60 58H160M-40-20V98M-8-20V98M24-20V98M76-20V98M108-20V98M140-20V98"/>` + `<g fill="#2b343c">${Array.from({ length: 26 }, (_, i) => `<circle cx="${-56 + i * 8}" cy="17" r=".6"/><circle cx="${-56 + i * 8}" cy="61" r=".6"/>`).join('')}</g>`
    + rods('steel', 'M-60 6H160M-60 1H160', 'stroke:#8a6a4c;stroke-width:2') + [34, 66].map((x) => `<circle cx="${x}" cy="36" r="8.500" fill="#c9973f"/><circle cx="${x}" cy="36" r="6" fill="${dawn ? '#e8a673' : '#16304a'}"/><path class="foam" d="M${x - 5} 38q2.500-1 5 0t5 0"/>`).join('')
    + rods('steel', 'M96 66V-20', 'stroke:#3b444c;stroke-width:4') + shape('M85 78q0-6 11-6t11 6l1 20H84z', '#454f58') + glow(96, 86, 14) + box(90, 80, 12, 9, '#1b1f24') + shape('M92 88.500q-1-6 3-7.500q1-3 3-1q4 3 4 8.500z', '#ff9a35')
    + [-5, 9, 23, 37, 51, 65].map((x, i) => sitter(i, x, 84, done)).join('') + shape('M-60 96H160V170H-60z', '#333d45') + `<path class="thin" style="opacity:.6" d="M-60 104H160M-60 114H160M0 96l-8 74M50 96v74M100 96l8 74"/>`
    + box(-12, 82, 90, 4, '#9b7448') + [-8, 72].map((x) => box(x, 86, 4, 16, '#6d4a2c')).join('') + [4, 19, 37, 55, 70].map((x) => box(x, 78.6, 3, 3.4, '#e8dcc0') + rods('steel', `M${x + 3.4} 79.400q1.600.8 0 2`, 'stroke:#e8dcc0;stroke-width:.500')).join('') + box(-10, 100, 86, 3.4, '#7a5634') + [-6, 70].map((x) => box(x, 103, 3.4, 10, '#5f3f22')).join('') + [2, 16, 30, 44, 58].map((x, i) => sitter(i + 6, x, 101, done, true)).join('') + '<path class="thin" d="M46-10V22"/>' + lantern(46, 27, 1.1),
  // Behind the infirmary: washing in front of us, light out of the door, and a fire in a drum.
  yard: () => sky('#101a30', '#3b4a63') + stars + cloud(74, 16, 1.2, '#2a3850') + big('M-60 86V62L-50 54L-40 62V58H-26L-20 50L-8 60V64H4L12 56L20 64V86zM88 86V60L100 50L112 60V54H128L136 46L146 56V62H160V86z', '#1c2a3f') + [[-46, 68], [-22, 66], [9, 70], [118, 62], [139, 64]].map(([x, y]) => `<rect x="${x}" y="${y}" width="2.600" height="3.600" class="window"/>`).join('')
    + shape('M-60 82H160V170H-60z', '#4c5a66') + shape('M90 88V74L160 70V92z', '#5f6b78') + strokes([92, 74, 64, 12], 26, [4, 0], 'stroke:#0b1024;stroke-opacity:.4;stroke-width:.5', 8) + infirmary(39, 88, 1.02)
    + '<path d="M59.500 86.500L72 85.500L94 126H30z" fill="#ffd890" fill-opacity=".46" class="soft"/>' + `<path class="thin" style="opacity:.5" d="${[89.5, 92.4, 95.8, 99.8, 104.5].flatMap((y, row) => Array.from({ length: 40 - row * 5 }, (_, i) => `M${(50 + (i - 20 + row * 2.5 + (row % 2) / 2) * (4 + row)).toFixed(1)} ${y}q${(1.5 + row * 0.4).toFixed(1)}-${(1 + row * 0.3).toFixed(1)} ${3 + row * 0.8} 0`)).join('')}"/>` + COBBLES
    + salt(12, 90, 0.9) + salt(52, 99, 0.7)
    // The drum: holes in its side, and the flames come out of it.
    + glow(82, 84, 13) + `<g class="puffs">${[0, 1, 2].map((i) => smoke(84, 64, 0.9, -i * 1.4)).join('')}</g>` + '<ellipse cx="82" cy="87" rx="6" ry="1.800" fill="#2b2f36"/>' + shape('M77 87.500q-3-7 1.500-11q0 3.500 2 3.800q-.6-7 3.500-10.300q-.4 5.500 2.600 8q3 4 .4 9.500z', '#ff9a35') + shape('M79.500 87.800q-1-4.500 2.800-7.300q3.300 2.800 2.200 7.300z', '#ffd45e') + shape('M76 87q6 3.600 12 0l-.7 14.500q-5.300 2.400-10.600 0z', '#5d6a73') + '<path class="thin" d="M76.300 92q5.700 2.800 11.400 0"/>' + [[79, 96], [82.4, 97], [85.6, 95.6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" fill="#ffb347"/>`).join('')
    // Cut by the frame and against the light: a stretcher at the wall, and sheets on a line.
    + big('M9.500 97L16 61.500Q22 65 29.500 63L24.500 98.500Q17 101 9.500 97z', '#6f8077', 'M23 64.200L29.500 63L24.500 98.500L18 99.200z') + rods('steel', 'M7 106L17.500 53M23 108L31 54.500', 'stroke:#6d4a2c;stroke-width:1.700') + '<path d="M19.300 72l3 .3-.5 3.500 3.500.4-.4 3-3.500-.4-.5 3.500-3-.4 .5-3.500-3.500-.4 .4-3 3.500.4z" fill="#b5382f"/>'
    + rods('steel', 'M-60 8Q-8 26 52-12M-24 104V8', 'stroke:#7a6a58;stroke-width:1') + `<g class="kelp">${big('M-20 16.500L4 13L6 58Q-1 62-7 58T-19 61z', '#33475f', 'M-3 14.200L4 13L6 58Q2 60.500-3 59.600Q2 36-3 14.200z')}<path class="thin" d="M-13 20Q-10 40-14 56M-6 22Q-5 32-7 42"/></g><g class="kelp">${big('M8 12L27 3L30 36Q25 40 20 37T10 41z', '#3c526c', 'M20 6.500L27 3L30 36Q26 39.400 22 38Q25 22 20 6.500z')}<path class="thin" d="M13 14Q16 26 13.500 36"/></g>` + [[-19, 15.5], [3, 12], [9, 10], [26, 2.6]].map(([x, y]) => box(x!, y!, 1.1, 3, '#c9b48a')).join(''),
  // The keeper's cottage: one lit window, ivy, and his beans, which stand higher than he does.
  garden: ({ weather = 'calm' }) => sky('#121c30', '#3f4d62') + (weather === 'calm' ? stars + '<circle cx="22" cy="17" r="6" class="moon"/>' : cloud(8, 20, 1.5, '#2a3850') + cloud(96, 24, 1.3, '#32425b', 70)) + cloud(66, 12, 1.2, '#2a3850') + waves(70, 0.8, '#1b3a4c', 16) + `<g fill="#1a2436">${big('M-14 72L-12 48H-7L-5 72zM-13 48V42H-6V48zM-14 42L-9.500 37L-5 42z', '#1a2436')}</g>` + shape('M-60 74q30-6 60-3t50-6 60 2 50-4v110H-60z', '#2d4a3f') + strokes([-60, 74, 220, 30], 130, [0.6, -2.4], 'stroke:#7fb07a;stroke-opacity:.35;stroke-width:.5', 5)
    + `<g>${big('M62 46L74 24L86 49V83L62 88z', '#938a7c')}${strokes([64, 44, 18, 38], 26, [2, -0.4], 'stroke:#0b1024;stroke-opacity:.32;stroke-width:.4', 6)}${big('M62 47V88L16 82.500V52z', '#d8cdb4')}${strokes([18, 56, 42, 26], 36, [2, 0.2], 'stroke:#0b1024;stroke-opacity:.25;stroke-width:.4', 2)}<path d="M62 49L16 54V57L62 53z" fill="#0b1024" fill-opacity=".26" class="soft"/>`
    + `${smoke(40, 11, 1)}${smoke(40, 11, 1, -2.2)}${big('M38 34L35.500 15L42.500 13.500L47 32z', '#7a5a48', 'M40.500 14L42.500 13.500L47 32L44 33z')}<path class="thin" d="M36.500 21.500l8-1.600M37.500 27.500l8.500-1.700"/>${box(34.300, 12.400, 9.400, 2.400, '#8f6f5a')}`
    + `${big('M65.500 50.500L75 21.500L28 29.500L10.500 55z', '#8f3f34')}<path class="thin" style="opacity:.6" d="M23.500 36Q48 30 72.600 28.500M19 42.500Q44 37 70.500 35.500M14.700 49Q40 44 68 43M34 28.500l-4 6.500M46 26.500l-3 6M58 24.500l-2 5.500M39 33l-4.500 7M52 30.500l-3 7M64 29l-2 7M31 41l-5 7M44 38l-4 7.500M57 36.500l-2.600 7"/>${big('M65.500 50.500L75 21.500L90 52L87.300 53.500L75 30L68.300 51.300z', '#6a2f28')}`
    + `<circle cx="74" cy="42" r="2.800" class="window"/><path class="thin" d="M74 39.200v5.600M71.200 42h5.600"/>${big('M24 83.500V65q4.500-5 9.500-.5V84.700z', '#2f5a6b')}<path class="thin" d="M28.500 63.500V84"/><circle cx="32" cy="74.500" r=".7" fill="#d9a441"/>${shape('M21 83.600l15.500 1.900v2.600L20 86.200z', '#8a8fa3')}`
    + `${glow(50, 65, 11)}${big('M42 57.500L58 55.500V74L42 72.800z', '#f0ead8')}<path d="M43.500 59L56.500 57.400V72.300L43.500 71.400z" class="window on"/><path class="thin" d="M50 58.200V71.900M43.500 65L56.500 64.600"/>${big('M41 73L59 74.300V78L41 76.300z', '#7a5a3c')}${rods('steel', 'M43 73q-1.500-2-.5-3.500M47 73.400q0-2.500 1-3.400M52 73.700q-1-2 0-3.500M56 74q1.500-1.800 1-3.600', 'stroke:#5a9a54;stroke-width:1')}${[[42.4, 69], [48.2, 69.6], [52, 69.8], [57, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.100" fill="#d9604a"/>`).join('')}`
    + `${shape('M61 88.500Q57 82 61.500 77Q58 71 62 66Q59.500 60 62 55.500Q59 58.500 57 55Q53.500 56 53.500 52.800Q56.500 48.500 61 50.500Q66 46.500 70 51.500Q73.500 55 70 60Q75.500 64 72 69.500Q78 74 75 80Q78 83 75.500 86z', '#35603f')}${strokes([62, 53, 9, 32], 26, [1.6, 1.2], 'stroke:#8fc487;stroke-opacity:.55;stroke-width:.6', 7)}</g>`
    + big('M20 86.500L36 88.300Q42 98 76 112V170H-6Q24 104 20 86.500z', '#8a8467') + '<path d="M42 90L60 91.300L86 112H40z" fill="#ffd890" fill-opacity=".32" class="soft"/>'
    + rods('steel', `M52 101H160M52 95H160${Array.from({ length: 14 }, (_, i) => `M${55 + i * 8} 107V91`).join('')}`, 'stroke:#cfc9bb;stroke-width:1.700') + rods('steel', 'M-60 98H4M-60 92H4M-54 104V88M-44 104V88M-34 104V88M-24 104V88M-14 104V88M-4 104V88M4 104V86', 'stroke:#cfc9bb;stroke-width:1.700')
    // Beans on their poles, the nearest cut by the frame.
    + ([[70, 94, 0.42], [97, 92, 0.5], [110, 96, 0.66], [81, 108, 1], [-14, 104, 0.7]] as const).map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><g class="kelp">${rods('steel', 'M-6 0L4-52M7 0L-3-52', 'stroke:#6d4a2c;stroke-width:1.500')}${rods('steel', 'M-5 0Q-10-8-3-14T0-28T-2-44M6 0Q9-10 3-18T3-34T2-48', 'stroke:#2f5f3a;stroke-width:1.600')}${[[-7, -7, 0], [-3, -15, 1], [4, -13, 0], [7, -5, 1], [-4, -25, 0], [4, -23, 1], [-3, -36, 1], [4, -33, 0], [0, -43, 0]].map(([dx, dy, turn]) => shape(`M${dx} ${dy}q${turn ? 5 : -5}-5 ${turn ? 7 : -7} 1q${turn ? -3 : 3} 5 ${turn ? -7 : 7}-1z`, turn ? '#3a6e44' : '#2f5f3a')).join('')}${[[-6, -19], [6, -28], [-4, -40], [5, -9]].map(([dx, dy]) => `<circle cx="${dx}" cy="${dy}" r="1.500" fill="#d9604a"/>`).join('')}</g></g>`).join(''),
  // Under the town, where the water is not supposed to rise.
  cistern: () => box(-60, -20, 220, 190, '#16203a', 'class="soft"') + [[50, 0.55, '#0f1730'], [50, 1, '#263760']].map(([x, k, fill]) => `<path d="M${Number(x) - 30 * Number(k)} 100V${72 - 34 * Number(k)}Q${x} ${72 - 74 * Number(k)} ${Number(x) + 30 * Number(k)} ${72 - 34 * Number(k)}V100z" fill="${fill}"/>`).reverse().join('')
    + `<path class="thin" style="opacity:.45" d="${Array.from({ length: 23 }, (_, row) => `M-60 ${-16 + row * 5.4}H160${Array.from({ length: 23 }, (__, i) => `M${-58 + i * 10 + (row % 2) * 5} ${-16 + row * 5.4}v5.400`).join('')}`).join('')}"/>`
    + [-34, 12, 80, 126].map((x) => box(x, 24, 8, 76, '#4f6390') + shape(`M${x - 3} 24h14l-2-6H${x - 1}z`, '#6479a8') + strokes([x + 1, 28, 5, 60], 12, [1.6, 0.2], 'stroke:#0b1024;stroke-opacity:.4;stroke-width:.5', x + 60)).join('') + shape('M-60 18Q-34-8-7 18H-60zM19 18Q50-16 81 18Q50-6 19 18zM107 18Q134-8 160 18z', '#3b4d7a')
    + [0, 1, 2, 3, 4, 5].map((i) => box(38 + i * 7, 86 - i * 6, 42 - i * 7, 6, i % 2 ? '#64789f' : '#7489b2')).join('') + '<path class="thin" d="M50 6v14"/>' + lantern(50, 25, 1.2) 
    // The rock comes through where the wall gave way, blue as in the rest of the mine.
    + [[14, 92, 1.1], [27, 91, 0.7], [90, 92, 1.3], [-20, 92, 1.5], [112, 92, 1.2]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})">${shape('M-9 0Q-11-7-5-9Q-4-15 2-14Q8-13 8-7Q12-4 9 0z', '#4a689c')}<path class="thin" d="M-5-9Q0-9 2-5M8-7Q5-6 5-3"/></g>`).join('') + waves(88, 1.6, '#1d5f70', 9) + waves(96, 2.2, '#174f60', 6, 2) + '<g class="flap"><path d="M34 92l6-1.500v3z" fill="#dfe8e6"/></g>' + salt(18, 90, 0.7),
  // A road of planks with the sea on both sides, and at its end the light that does not burn.
  causeway: ({ done = false }) => sky('#0b1020', '#33405c') + cloud(18, 20, 1.8, '#1a2238', 40) + cloud(72, 26, 1.6, '#222c46', 50) + waves(66, 1.6, '#1b4256', 12) + `<g transform="${done ? 'translate(-25 -73) scale(1.5)' : 'translate(23 18) scale(.52)'}">${island(92, 'off', 'off')}</g>` + waves(68, 2.2, '#17384c', 9)
    + big('M12 170L45 68H55L88 170z', '#7a5a3a', 'M53 68H55L88 170H70z') + `<path class="thin" d="${Array.from({ length: 14 }, (_, i) => { const y = 69.5 + i * i * 0.52; const k = (y - 68) / 102; return `M${(45 - 33 * k).toFixed(1)} ${y.toFixed(1)}L${(55 + 33 * k).toFixed(1)} ${y.toFixed(1)}`; }).join('')}"/>`
    + [[43.6, 74, 5], [57.4, 74, 5], [40, 86, 8], [61, 86, 8], [33, 105, 13], [68, 105, 13]].map(([x, y, h]) => box(x! - h! * 0.1, y! - h!, h! * 0.22, h! * 1.2, '#4a3626')).join('') + '<path class="thin" d="M43.600 70Q42 80 40 79M40 79Q38 93 33 93M57.400 70Q59 80 61 79M61 79Q63 93 68 93" style="stroke-width:.800"/>'
    + shape('M-8 96q8-16 20-12q-8 2-7 9q7-3 12 3z', '#2c6472') + shape('M106 98q-6-18-20-14q8 2 6 10q-7-3-10 4z', '#2c6472') + salt(46, 82, 0.5) + salt(60, 98, 0.8),
  // Shelves up to the ceiling, and dust on all of it.
  shelves: () => box(-60, -20, 220, 118, '#54433a', 'class="soft"') + `<path class="thin" style="opacity:.5" d="${Array.from({ length: 28 }, (_, i) => `M${-58 + i * 8} -20V98`).join('')}"/>`
    + [[-46, 44], [6, 34], [60, 34], [102, 44]].map(([x, w], col) => box(x!, 4, w!, 92, '#6d4a2c') + [8, 30, 52, 74].map((y, row) => `<rect x="${x! + 2}" y="${y}" width="${w! - 4}" height="19" fill="#2c211c"/>` + Array.from({ length: Math.floor(w! / 9) }, (_, i) => { const at = x! + 7 + i * 9; const foot = y + 19; return [
      () => lantern(at, foot - 3.6, 0.95, (col + row + i) % 7 === 0), () => barrel(at, foot, '#5b86ab'), () => box(at - 2.4, foot - 7, 4.8, 7, '#8fb8a8') + box(at - 1.6, foot - 9, 3.2, 2, '#c9973f'), () => crate(at - 3.6, foot, 7.2), () => shape(`M${at - 2} ${foot}v-5q0-2 1-3v-3h2v3q1 1 1 3v5z`, '#7fae72')][(col * 2 + row * 3 + i) % 5]!(); }).join('')).join('')).join('')
    + rods('steel', `M42 100L52 2M54 100L60 2${Array.from({ length: 9 }, (_, i) => `M${43.2 + i * 1.02} ${88 - i * 10}L${54.8 + i * 0.6} ${88 - i * 10}`).join('')}`, 'stroke:#9b7448;stroke-width:1.500') + shape('M-60 96H160V170H-60z', '#43362e') + `<path class="thin" style="opacity:.5" d="M-60 104H160M-60 113H160M20 96l-8 74M50 96v74M80 96l8 74"/>` + '<path class="thin" d="M50-20V10"/>' + lantern(50, 15, 1.2) + crate(70, 103, 12, '#5b86ab') + salt(30, 100, 1),
  // On the deck, high over the water.
  rig: ({ dawn = false }) => (dawn ? sky(...MORNING) + sun + cloud(20, 30, 1.1, '#c98a72') + waves(76, 1.2, '#4b9aa4', 14) + waves(84, 1.5, '#3b8b98', 10, 1) : sky('#14202e', '#4a5a66') + cloud(20, 30, 1.6, '#2a3946', 46) + cloud(80, 22, 1.3, '#33434f', 60) + waves(76, 1.6, '#1b4653', 10) + waves(84, 2, '#163c49', 7, 1))
    + rods('steel', 'M34 92L47 6L60 92M37.500 70H56.500M40.300 50H53.700M43 32H51M37.500 70L53.700 50M56.500 70L40.300 50M40.300 50L51 32M53.700 50L43 32M36 82L56.500 70M58 82L37.500 70', 'stroke:#b0603a;stroke-width:1.700') + box(43, 1, 8, 6, '#2b3942') + '<circle cx="47" cy="-2" r="1.500" class="signal"/>' + `<g class="drill">${box(46, 8, 2, 78, '#aab6bb')}</g>`
    + big('M68 90V58h22v32z', '#b8622f', 'M84 58H90V90H83z') + box(68, 66, 22, 7, '#e8dcc0') + '<rect x="72" y="76" width="5" height="6" class="window on"/><rect x="81" y="76" width="5" height="6" class="window"/>' + box(66, 54, 26, 4, '#3a2a22') + shape('M-14 92V64q14-6 28 0V92z', '#66777f') + '<path class="thin" d="M-14 72q14 4 28 0M-14 84q14 4 28 0"/>' + shape('M106 92V60q15-6 30 0V92z', '#4d8586')
    + shape('M-60 90H160V170H-60z', '#566770') + `<path class="thin" d="M-60 97H160M-60 106H160M-40 90v80M-12 90l-6 80M18 90l-3 80M50 90v80M82 90l3 80M112 90l6 80M140 90v80" style="opacity:.6"/>` + rods('steel', 'M-60 79H30M72 82H160M-46 91V79M-22 91V79M2 91V79M24 91V79M98 91V82M122 91V82M146 91V82M-60 85H30', 'stroke:#e0b045;stroke-width:1.300') + barrel(24, 98) + barrel(32, 100, '#5b86ab') + `<g>${[0, 1, 2].map((i) => `<ellipse cx="${72 + i * 0.6}" cy="${98 - i * 2.2}" rx="7" ry="2.200" fill="#b98a57"/>`).join('')}</g>` + lantern(59, 97.500),
  // A lightship on her bank, dark until somebody lights her.
  lightship: ({ done = false, wide = false }) => sky('#0c1424', '#2a4256') + cloud(18, 22, 1.5, '#1b2c40', 40) + cloud(84, 14, 1.3, '#1f3246', 55) + waves(72, 1.4, '#1b4a5c', 13) + `<g transform="translate(50 ${wide ? 83 : 88}) scale(${wide ? 0.42 : 0.62}) translate(-50 -88)">${patience(done)}</g>` + NIGHT_SEA(),
  // She goes down with her lamp burning.
  sinking: ({ done = false, wide = false }) => sky('#0b1020', '#2c3c50') + cloud(18, 20, 1.8, '#1a2238', 40) + cloud(76, 26, 1.6, '#222c46', 50) + waves(70, 1.6, '#1b4256', 12)
    + (done ? `${NIGHT_SEA(-8)}<g transform="translate(0 ${wide ? -13 : 0})"><ellipse cx="54" cy="91" rx="30" ry="9" class="halo"/><ellipse cx="54" cy="91" rx="15" ry="5" class="halo"/><ellipse cx="54" cy="91" rx="5" ry="2" fill="#ffe9a0" class="soft"/>${[[42, 84], [58, 80], [66, 86], [50, 78]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.400" fill="none" stroke="#cfe6ee" stroke-width=".600"/>`).join('')}</g>` : `<g transform="translate(50 ${wide ? 88 : 96}) rotate(11) scale(${wide ? 0.44 : 0.66}) translate(-50 -88)">${patience(true)}</g>${NIGHT_SEA(-3)}`),
  // On board of the Petrel. What they took from Number Nine lies under ropes at the bow, until Mara cuts them.
  deck: ({ dawn = false, weather = 'calm' }) => (dawn ? sky(...MORNING) + sun + cloud(20, 26, 1.2, '#c98a72') + waves(70, 1.4, '#4b9aa4', 14) + waves(78, 1.8, '#3b8b98', 10, 1)
    // Where it rains there is no moon, and the sea is higher.
    : weather !== 'calm' ? sky('#0b1020', '#33485a') + cloud(24, 16, 1.7, '#1a2a3c', 40) + cloud(84, 8, 1.5, '#223346', 50) + cloud(46, 40, 1.4, '#2a3e50', 46) + waves(68, 2.4, '#1b4a5c', 9) + waves(77, 3, '#153f50', 6, 1) + '<path class="foam" d="M18 66q2-2 5-1M38 67.500q3-2 6 0M52 65.500q2-1.500 4 0M-20 66q3-2 6 0"/>'
    : sky(...NIGHT) + stars + '<circle cx="22" cy="20" r="6" class="moon"/>' + cloud(44, 30, 1.3, '#20384c', 70) + waves(70, 1.6, '#17495a', 12) + waves(78, 2, '#123a49', 8, 1))
    + rods('wood', 'M14 92V-20', 'stroke:#7a5634;stroke-width:2.600') + rods('steel', 'M14 2L-24 88M14 2L46 88M14 22L-8 88M14 22L34 88', 'stroke:#cbb88e;stroke-width:.700') + '<circle cx="14" cy="-2" r="1.600" class="signal"/>'
    + big('M112 60V22h15V60z', '#d9772e', 'M122 22H127V60H122z') + box(112, 28, 15, 5, '#f0e6d0') + box(111, 17, 17, 6, '#2b2a30') + `<g>${cloud(124, 8, 0.8, '#3a4654', 26)}</g>`
    + box(64, 58, 82, 36, '#ece2cb') + strokes([65, 59, 78, 32], 90, [2.2, 0], 'stroke:#0b1024;stroke-opacity:.18;stroke-width:.45', 6) + box(62, 55, 86, 4.5, '#2f6b74') + box(64, 84, 82, 5, '#b23a2c') + box(72, 36, 48, 20, '#ece2cb') + box(69, 32.5, 54, 4.5, '#2f6b74')
    + [75, 86.500, 98, 109.500].map((x) => `<rect x="${x}" y="40" width="9" height="10" class="window on"/><path class="thin" d="M${x + 4.5} 40v10"/>`).join('') + [74, 88, 118, 134].map((x) => `<circle cx="${x}" cy="70" r="4.600" fill="#c9973f" class="ink"/><circle cx="${x}" cy="70" r="3.300" class="window on"/>`).join('') + box(98, 64, 11, 26, '#6d4a2c') + '<circle cx="107" cy="78" r=".900" fill="#ffd45e"/>'
    + shape('M-60 92H160V170H-60z', '#a97f50') + `<path class="thin" d="M${[-52, -38, -24, -10, 4, 18, 32, 46, 60, 74, 88, 102, 116, 130, 144].map((x) => `${50 + (x - 50) * 0.8} 92L${50 + (x - 50) * 1.7} 170`).join('M')}" style="opacity:.55"/>`
    + rods('steel', 'M-60 78H64M-60 85H64' + [-52, -30, -8, 14, 36, 58].map((x) => `M${x} 92V77`).join(''), 'stroke:#ece2cb;stroke-width:1.500') + rods('steel', 'M-60 77H64', 'stroke:#b23a2c;stroke-width:2')
    + (dawn ? box(20, 88, 3, 7, '#6d4a2c') + box(43, 88, 3, 7, '#6d4a2c') + box(17.500, 86.500, 8, 2.4, '#8a6238') + box(40.500, 86.500, 8, 2.4, '#8a6238') + rods('steel', 'M22 96q3-5 7-2t6 3M41 96q-2-5-6-4M43 97q4-3 7 0t6-1', 'stroke:#e3d6b4;stroke-width:1.100')
      : `<g transform="translate(34 90) rotate(-8)">${big('M-13-7L16-1.500L-13 7z', '#aab6bb', 'M-13 1L16-1.500L-13 7z')}<path class="thin" d="M-7-5.500q3 5 0 11M0-4q2.500 4 0 8M6-3q1.800 3 0 5" style="stroke-width:1.100"/>${box(-18, -8, 6, 16, '#4f5f68')}</g>` + rods('steel', 'M22 95L27 80L31 96M39 95L41 84L45 96', 'stroke:#e3d6b4;stroke-width:.900')) + barrel(-2, 98) + lantern(58, 72),
  // On the landing stage, between the legs of the rig.
  stage: () => sky('#0f1c2c', '#4a6470') + stars + cloud(30, 40, 1.1, '#2a4050') + cloud(66, 26, 1, '#34505e', 70) + waves(66, 0.8, '#22606f', 18) + shape('M-60 68q50-3 110-2t110 2v102H-60z', '#7d7250') + grit(70)
    // The other legs, far out on the sand.
    + [[33, 12], [64, 10]].map(([x, w]) => spar(`M${x} 74V5M${x! + w! * 0.4} 74V5${Array.from({ length: 11 }, (_, row) => `M${x} ${73 - row * 6}l${w! * 0.4}-6m0 6l${-w! * 0.4}-6`).join('')}`, '#5c4640', 0.7, 0.6)).join('')
    // Plates of iron, as on all the decks of the company.
    + shape('M-60 88L-16 80H116L160 88V170H-60z', '#5f7683') + `<path class="thin" style="opacity:.7" d="M-60 88.500H160M-60 97H160M-60 110H160${[-2.6, -1.6, -0.6, 0.6, 1.6, 2.6].map((k) => `M${50 + k * 24} 80L${50 + k * 62} 170`).join('')}"/>` + big('M38 90H60L62 96H36z', '#3a4b57') + `<path class="thin" d="${[0, 1, 2, 3, 4, 5, 6].map((i) => `M${40.5 + i * 3} 90L${39 + i * 3.4} 96`).join('')}"/>` + `<g fill="#26323c">${[-34, -8, 18, 44, 70, 96, 122].map((x) => `<circle cx="${x}" cy="99.500" r=".7"/><circle cx="${x + 13}" cy="107.500" r=".7"/>`).join('')}</g>`
    + [[-22, 30], [14, 24], [76, 24], [112, 30]].map(([x, w], i) => rods('steel', `M${x} 88V-20M${x! + w! * 0.36} 88V-20`, 'stroke:#8f4a2c;stroke-width:3') + rods('steel', Array.from({ length: 7 }, (_, row) => `M${x} ${84 - row * 17}L${x! + w! * 0.36} ${67 - row * 17}M${x! + w! * 0.36} ${84 - row * 17}L${x} ${67 - row * 17}`).join(''), 'stroke:#a85a36;stroke-width:1.200') + box(x! - 3, 86, w! * 0.36 + 6, 4.5, '#4c5861') + salt(x! + 5, 91, 0.9 + (i % 2) * 0.3)).join('')
    + box(-60, -4, 220, 9, '#4c5861') + '<path class="thin" d="M-60 1H160" style="stroke-width:1"/>' + rods('steel', 'M45 88V5M54 88V5' + Array.from({ length: 11 }, (_, i) => `M45 ${84 - i * 8}h9`).join(''), 'stroke:#aab6bb;stroke-width:1.300') + `<g class="kelp">${rods('steel', 'M34 5q3 14-1 26M37 5q-2 10 1 18M66 5q-3 12 1 22', 'stroke:#4f8a4c;stroke-width:1.500')}</g>`
    // A pump and the bottles for the divers.
    + big('M58 88V76q0-6 8-6t8 6V88z', '#3f8790', 'M69 70.500Q74 71.500 74 76V88H69z') + '<path class="thin" d="M58 78q8 3 16 0"/>' + shape('M63 82a3 3 0 1 0 6 0a3 3 0 1 0-6 0z', '#f0e8d6') + '<path class="thin" d="M66 82l1.500-1.600"/>' + spar('M66 70V64H76', '#8a6a4c', 1.6) + [28.5, 33, 37.5].map((x, i) => shape(`M${x - 2} 88V77q0-2.500 2-3q2 .5 2 3v11z`, i % 2 ? '#d9c9a0' : '#5b86ab') + box(x - 0.7, 72.500, 1.4, 1.8, '#4c5861')).join('') + lantern(80, 93.500),
};

/** What is drawn of a place, for other pictures to stand in front of. After a night that was held until morning it is already light. */
export const setting = (theme: Exclude<Place, 'cover'>, look: Look = {}): string => {
  const { weather = 'calm', dawn = false } = look;
  return `${SCENES[theme](look)}${rain(dawn ? 'calm' : weather)}${dawn ? '<rect x="-60" y="-20" width="220" height="190" class="morning"/>' : ''}`;
};

export const place = (theme: Place, wide: boolean, look: Look = {}): string => {
  const picture = theme === 'cover' ? cover(wide, look) : setting(theme, { ...look, wide });
  // By the fire one wants to see the fire. It burns at the left side of the room, which a narrow phone would cut off, and low enough for a face to hide it, also that of whoever listens.
  const [view, side] = !look.talking ? [viewOf(wide), 'xMid'] : wide ? ['-30 57 160 72', 'xMid'] : ['-3 24 100 150', 'xMin'];
  return `<svg viewBox="${view}" preserveAspectRatio="${side}YMid slice" aria-hidden="true">${SHADE}${picture}</svg>`;
};
