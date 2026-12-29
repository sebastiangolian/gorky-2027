import '../film.css';
import type { CrewKind } from '../game/kinds';
import { crewPicture } from '../render/figures/crew';
import { BEASTS } from '../render/figures/beasts';
import { salted } from './drawn';
import { box, rods, SHADE, shape, strokes } from './sketch';
import { townsperson } from './townsfolk';

/**
 * Short drawn films between the chapters: a few pictures that move, one tap each. A picture is cut to
 * fit the screen: whatever matters lies between 18 and 82 across and between 44 and 100 down, and the
 * scenery goes on from -60 to 160 for a phone on its side.
 */

export type FilmId = 'opening' | 'bell' | 'voices' | 'dawn' | 'ebb' | 'home' | 'sail' | 'harbour';

interface Shot {
  picture: () => string;
  text: string;
  sound?: string;
}

export const sky = (top: string, low: string): string => `<defs><linearGradient id="sky" x2="0" y2="1"><stop offset=".2" stop-color="${top}"/><stop offset=".62" stop-color="${low}"/></linearGradient></defs><rect x="-60" y="-20" width="220" height="190" fill="url(#sky)" class="soft"/>${strokes([-60, 0, 200, 78], 70, [13, -3.4], 'stroke:#fff;stroke-opacity:.05;stroke-width:1.1')}${strokes([-60, 0, 200, 60], 46, [9, -2.4], 'stroke:#040a16;stroke-opacity:.1;stroke-width:.7', 2)}`;
export const stars = [[20, 30], [34, 44], [48, 22], [61, 38], [77, 28], [88, 52], [12, 58], [28, 62], [70, 58], [55, 12], [40, 6], [84, 10], [5, 20], [95, 34], [24, 14]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${0.35 + (i % 3) * 0.16}" class="star" style="animation-delay:${-i * 0.7}s"/>`).join('');
/** Four clouds around their middle, above the line they float on: long and low, towering, torn by the wind, and two behind each other. Each has its outline, its dark belly and the edge that the light catches. */
const CLOUDS = [
  ['M-20 .5Q-24-2.500-19-4.200Q-17-7.500-12-6Q-9-10.500-3-8.500Q1-12 6-8.200Q10-9.500 12-6Q18-7 19-3.500Q24-2 21 .8Q12 2.400 3 1Q-9 2.600-20 .5z', 'M-20 .5Q-22-.8-21-2.200Q-17-3.600-14-1.400Q-10-4.200-6-1.800Q-2-4 2-1.500Q6-3.800 10-1.300Q14-3.200 17-1.200Q20-2.200 22-1Q22.500 .3 21 .8Q12 2.400 3 1Q-9 2.600-20 .5z', 'M-2.600-7.400Q1-10.800 5.600-7.200Q9.500-8.400 11.400-5.200Q16.800-6 18-3'],
  ['M-11 .5Q-16-2-12-5.500Q-14-10-8.500-11Q-9-16.500-3.500-17Q-1-21.500 4-19Q9.500-19 9-13.500Q14-12 12.500-7.500Q17-4 13 .5Q7 2 1 .8Q-5 2.200-11 .5z', 'M-11 .5Q-14.500-1.200-13.400-3.600Q-9-6.500-6-3.500Q-2.500-7 1.500-4Q5-7.500 9-4.600Q11.500-6.400 14-5Q15.400-2 13 .5Q7 2 1 .8Q-5 2.200-11 .5z', 'M-2.900-15.900Q-.6-20.200 3.700-17.900Q8.300-17.900 7.900-12.700Q12.700-11.300 11.300-7.200'],
  ['M-15-1.500Q-19-5-13-6.500Q-11-11-5-8.800Q0-14 6-9.500Q12-11 13-6.500Q18-7.500 25-9.500Q21-4.500 14-3.800Q18-1.500 26-2Q19 1.600 9 .2Q1 2-5 .4Q-11 1-15-1.500zM-26-3.500Q-22-6-18-4Q-22-2-26-3.500z', 'M-15-1.500Q-17-3-16-4.200Q-12-5.200-9-3Q-5-5.800-1-3.200Q3-5.400 7-2.600Q11-4.200 14-2.600Q19-1 26-2Q19 1.600 9 .2Q1 2-5 .4Q-11 1-15-1.500z', 'M-4.500-7.700Q0-12.600 5.600-8.300Q11.200-9.700 12.200-5.500Q17-6 21.500-7.700'],
  ['M-6-3Q-5-10 1-10.500Q4-15.500 10-12Q16-13.500 17-8Q23-7 21.500-3Q12 1-6-3zM-17 .8Q-21-1.500-16.500-4Q-14-8.500-8.500-6.500Q-4-9.500 .5-5.500Q5-6.500 7-3Q12-2.500 9 .5Q-4 2.400-17 .8z', 'M7.500-4Q11-6 14-4Q18-6.500 22-4.500Q22-3.200 21.500-3Q16-.6 11.500-.6Q11-2.700 7-3zM-17 .8Q-19.500-.6-18.300-2.200Q-14-3.800-11-1.600Q-7-4-3.500-1.500Q1-3.500 4-1.300Q8-2.600 10-1Q10 .3 9 .5Q-4 2.400-17 .8z', 'M4.500-12.200Q7-13.300 9.700-10.900Q15.200-12.200 15.900-7Q20-6.600 20.700-4.500M-8-5.400Q-4-8.200 .2-4.300'],
] as const;
/** The place says which cloud it is, and its light edge looks to the middle, where the moon or the sun is. */
export const cloud = (x: number, y: number, size: number, fill: string, slow = 60): string => {
  const [d, belly, edge] = CLOUDS[((8 * x + 7 * y) >> 2) & 3]!;
  return `<g class="cloud" style="animation-duration:${slow}s"><g transform="translate(${x + 6 * size} ${y}) scale(${x > 50 ? -size : size} ${size})">${d.split('z', 2).map((part) => part && `<path class="puff" d="${part}z" fill="${fill}"/>`).join('')}<path d="${belly}" fill="#0b1024" fill-opacity=".22" class="soft"/><path class="edge" d="${edge}"/></g></g>`;
};

/** One row of waves that never ends. */
export const waves = (y: number, high: number, fill: string, seconds: number, phase = 0): string =>
  `<g class="waves" style="animation-duration:${seconds}s;animation-delay:${-phase}s"><path d="M-80 ${y}${`q5 ${-high} 10 0t10 0`.repeat(13)}V170H-80z" fill="${fill}"/><path class="foam" d="M-76 ${y + 2.6}${'q3-1.200 6 0m14 0'.repeat(13)}"/><path class="swell" d="M-78 ${y + 5}${'q2.500-.9 5 0m5 2.400q1.500-.6 3 0m7-2.400'.repeat(11)}"/></g>`;

const lighthouse = (x: number, y: number, lit: 'on' | 'off' | 'dies' | 'wakes'): string => `
  <g transform="translate(${x} ${y})">
    ${lit === 'off' ? '' : `<g class="beam ${lit}"><defs><linearGradient id="far"><stop stop-color="#ffe6a4"/><stop offset="1" stop-color="#ffe6a4" stop-opacity="0"/></linearGradient><linearGradient id="near" href="#far" x1="1" x2="0"/></defs><g class="sweep"><path d="M0 -29L130 -52V-6z" fill="url(#far)"/></g><g class="sweep other"><path d="M0 -29L-130 -52V-6z" fill="url(#near)"/></g></g>`}
    ${shape('M-5 0L-3.400-24h6.800L5 0z', '#f0e9d8')}${shape('M-4.500-7h9l.45 6h-9.900zM-3.850-17h7.700l.4 6h-8.500z', '#c0412f', 'class="soft"')}${box(-1.200, -4.600, 2.4, 4.6, '#4a3226')}
    ${box(-4.600, -25.500, 9.2, 1.8, '#2b3942')}${box(-3, -32, 6, 6.5, '#2b3942')}<rect x="-2" y="-31" width="4" height="4.500" class="lens ${lit}"/>${shape('M-4-32h8L0-37.500z', '#c0412f')}
    ${lit === 'off' ? '' : `<circle cx="0" cy="-28.700" r="9" class="halo ${lit}"/>`}
  </g>`;

const house = (x: number, y: number, wall: string, roof: string, lit: string): string =>
  box(x, y - 5, 8, 5, wall) + shape(`M${x - 1} ${y - 5}l2-4h6l2 4z`, roof) + `<rect x="${x + 1.4}" y="${y - 3.8}" width="1.800" height="2" class="window ${lit}"/><rect x="${x + 4.8}" y="${y - 3.8}" width="1.800" height="2" class="window ${lit}"/>`;
export const island = (y: number, light: Parameters<typeof lighthouse>[2], windows: string): string =>
  shape(`M8 ${y}q6-9 16-8q6-7 16-7l8-3h12l6 5q12 0 16 6q8 1 12 7z`, '#2f4f49') + shape(`M20 ${y - 5}q8-5 16-4M62 ${y - 8}q10 0 14 5`, 'none', 'class="thin"') + strokes([22, y - 7, 60, 6], 34, [1.6, -1.5], 'stroke:#0f2723;stroke-opacity:.6;stroke-width:.35', 3) + strokes([24, y - 8, 52, 5], 18, [2, -0.8], 'stroke:#a9d0a4;stroke-opacity:.35;stroke-width:.45', 4) + lighthouse(54, y - 16, light) + house(27, y - 8, '#b06a4c', '#3f6f78', windows) + house(38, y - 13, '#c7a678', '#9c4a3a', windows) + house(68, y - 6, '#7f9a98', '#7a5a78', windows);
export const eyes = (x: number, y: number, size: number, after: number): string => `<g class="eyes" style="animation-delay:${after}s"><ellipse cx="${x}" cy="${y}" rx="${1.1 * size}" ry="${0.8 * size}"/><ellipse cx="${x + 3.6 * size}" cy="${y}" rx="${1.1 * size}" ry="${0.8 * size}"/><circle cx="${x + 0.2}" cy="${y}" r="${0.35 * size}" fill="#1a1220"/><circle cx="${x + 3.6 * size - 0.2}" cy="${y}" r="${0.35 * size}" fill="#1a1220"/></g>`;

export const sheet = (svg: string, x: number, y: number, size: number): string => {
  const [w, h] = [11 * size, 17.6 * size];
  return `<image href="data:image/svg+xml,${encodeURIComponent(svg)}" x="${(x - w / 2).toFixed(2)}" y="${(y - h + 0.55 * size).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}"/>`;
};
/** Somebody of the crew, the same drawing as on the board. */
export const person = (who: CrewKind, x: number, y: number, size = 1, mood: Parameters<typeof crewPicture>[1] = {}): string => `<g class="nod" style="animation-delay:${-x / 9}s">${sheet(crewPicture(who, { time: 1 + x, ...mood }), x, y, size)}</g>`;
/** A puff, as one draws it: a small cloud, not a ball. */
export const smoke = (x: number, y: number, size: number, after = 0): string => `<g class="smoke" style="animation-delay:${after}s"><path d="M${x - 2.6 * size} ${y + 1.4 * size}q${-1.8 * size}-.4 ${-1.2 * size} ${-2 * size}q.3-1.500 ${1.8 * size} ${-1.2 * size}q${0.5 * size} ${-2 * size} ${2.4 * size} ${-1.2 * size}q${2.2 * size} ${-0.7 * size} ${2.3 * size} ${1.3 * size}q${1.7 * size} ${1 * size} ${0.1 * size} ${2.4 * size}q${-2.4 * size} ${1.3 * size} ${-5.4 * size} ${0.7 * size}z"/></g>`;
const tug = (x: number, y: number, size: number, crew: string): string => `
  <g transform="translate(${x} ${y}) scale(${size})"><g class="rock">
    ${[0, 1, 2, 3].map((i) => `${smoke(-7, -21, 1, -i * 1.1)}`).join('')}
    ${crew}
    ${box(-9, -20, 4.4, 11, '#d9772e')}${box(-9.400, -21, 5.2, 2.6, '#343b40')}
    ${box(-3, -15, 12, 8, '#f0e8d6')}${box(-4, -16.500, 14, 2, '#2f6b74')}${[-1.4, 2, 5.4].map((dx) => `<rect x="${dx}" y="-13" width="2.400" height="2.600" class="window on"/>`).join('')}
    ${shape('M-19-8h38q3-1 5-3l-3 9q-1 3-4 3h-30q-4 0-5-3z', '#8f2f2a')}${shape('M-19-8h38q3-1 5-3l-.6 2q-2 2.200-4.400 2.400H-18.500z', '#e9dfc8')}
    ${[-13, -5, 3, 11].map((dx) => `<circle cx="${dx}" cy="-3" r="1.700" fill="#25282c"/><circle cx="${dx}" cy="-3" r=".7" fill="#8f2f2a"/>`).join('')}
  </g></g>`;

/** What they took from Number Nine, tied down with ropes. It shakes when it hums. */
const DRILL = (x: number, y: number, hums = false): string => `<g transform="translate(${x} ${y}) scale(.8)"><g class="${hums ? 'hums' : ''}">${box(-9, -8, 4, 8, '#4f5f68')}${shape('M-5-8.500L10-4L-5 .5z', '#aab6bb')}<path class="thin" d="M-2-7.500q2 3.500 0 7M2-6.400q1.500 2.400 0 4.800M5.500-5.300q1 1.300 0 2.600"/></g><path d="M-7-9v9M-1-8.500v8" stroke="#e3d6b4" stroke-width="1" fill="none"/></g>`;
const PIER = `${shape('M-60 100H64V104H-60z', '#9a7146')}<path class="thin" d="M-50 100v4M-36 100v4M-22 100v4M-8 100v4M6 100v4M20 100v4M34 100v4M48 100v4"/>${[-44, -14, 16, 46, 60].map((x) => box(x, 104, 3, 40, '#6d4a2c')).join('')}`;
const arm = (x: number, y: number, side: 1 | -1, after: number): string => `<g class="arm" style="animation-delay:${after}s">${shape(`M${x} ${y}q${6 * side}-14 ${2 * side}-26q${-1 * side}-6 ${5 * side}-7q${-9 * side}-1 ${-10 * side} 8q${1 * side} 12 ${-6 * side} 25z`, '#274653')}${[8, 14, 20].map((up) => `<circle cx="${x + 0.6 * side}" cy="${y - up}" r=".9" fill="#dfe8e6"/>`).join('')}</g>`;

export const rig = (x: number, y: number, state: string): string => `<g transform="translate(${x} ${y}) scale(.82)" class="rig ${state}">
  ${rods('steel', [-14, -5, 5, 14].map((dx) => `M${dx} 0v26M${dx} 2l${dx < 0 ? 8 : -8} 16`).join(''))}
  ${rods('steel', 'M-10 -2l5-27 5 27M-8.500 -9h7M-7.200 -16h4.400M-9-6l6-7M-1-6l-6-7')}<g class="drill">${box(-5.600, -26, 1.2, 40, '#aab6bb')}</g>
  ${box(3, -10, 10, 8, '#b8622f')}${box(3, -7.500, 10, 3, '#e8dcc0')}${box(-17, -2, 34, 3, '#66777f')}<circle cx="-5" cy="-30" r="1.500" class="signal"/></g>`;

const gull = (x: number, y: number, after: number): string => `<path class="gull" style="animation-delay:${-after}s" d="M${x} ${y}q2-2.400 4 0q2-2.400 4 0"/>`;
export const sun = '<circle cx="50" cy="72" r="13" class="sun"/>';
const statue = (who: number, x: number, y: number, size: number, after: number): string => `<g class="nod" style="animation-delay:${-x / 9}s">${sheet(townsperson(who), x, y, size)}<g class="crust" style="animation-delay:${after}s">${sheet(salted(townsperson(who)), x, y, size)}</g></g>${[0, 1, 2, 3, 4].map((i) => `<rect class="flake" x="${x - 3 + i * 1.5}" y="${y - 8 * size}" width="1.300" height="1.300" fill="#f2f6f3" style="animation-delay:${after + i * 0.13}s"/>`).join('')}`;

export const NIGHT = ['#0a1424', '#1f4152'] as const;
export const MORNING = ['#3b5a7a', '#f0b27a'] as const;

/** Sand and paving under the feet, from a height down. */
export const grit = (y: number): string => strokes([-58, y, 212, 40], 120, [3.4, 0.5], 'stroke:#6e5a34;stroke-opacity:.5;stroke-width:.4', 5) + strokes([-58, y, 212, 40], 60, [2.6, -0.3], 'stroke:#fff3cf;stroke-opacity:.35;stroke-width:.5', 6);
export const COBBLES = `<path class="thin" style="opacity:.45" d="${[101, 104.5, 108.5, 113].flatMap((y, row) => Array.from({ length: 26 }, (_, i) => `M${(-56 + i * 8 + (row % 2) * 4).toFixed(1)} ${y}q3-1.900 6 0`)).join('')}"/>`;

/** Salt that has grown where nobody wiped it off. */
export const salt = (x: number, y: number, size: number, fill = '#dfe8e6'): string => shape(`M${x - 4 * size} ${y}l${1.4 * size}-${4 * size} ${1.6 * size} ${1.8 * size} ${1.4 * size}-${6.4 * size} ${1.8 * size} ${5 * size} ${1.6 * size}-${2.4 * size} ${1.2 * size} ${6 * size}z`, fill);

/** Inside what the sea has left of the chapel: arches, the moon through one of them, and a floor under a hand of water. */
const chapel = (): string => sky('#171638', '#5a5488') + stars + '<circle cx="50" cy="40" r="9" class="moon"/>' + waves(80, 1, '#2a3f6a', 15)
  + `<path d="M-60-20H160V84H-60z${[-34, 1, 36, 71, 106].map((x) => `M${x} 84V44Q${x} 22 ${x + 14} 17Q${x + 28} 22 ${x + 28} 44V84z`).join('')}" fill="#4b4874" fill-rule="evenodd"/>` + strokes([-60, -10, 220, 26], 60, [6, 0.3], 'stroke:#0b1024;stroke-opacity:.35;stroke-width:.5', 4)
  + [-34, 1, 36, 71, 106].map((x) => shape(`M${x - 7} 86V40h7v46z`, '#7d7aa0') + box(x - 8.500, 37, 10, 3.4, '#8f8cb4') + box(x - 8.500, 84, 10, 3.6, '#8f8cb4')).join('') + shape('M-60 87H160V170H-60z', '#34345c') + '<path class="foam" d="M-40 92q8-2 16 0m20 4q10-2 20 0m22-3q8-2 16 0m18 5q10-2 22 0m20-5q8-2 16 0M20 104q9-2 18 0m24 3q9-2 18 0"/>';
/** The bell without whoever lived in it, as it is drawn on the board. */
const BELL = ((): string => { const { box: [x, y, w, h], draw } = BEASTS.toll().bell!; return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" stroke-linecap="round" stroke-linejoin="round">${draw}</svg>`)}`; });
const bell = (x: number, y: number, name: string): string => `<g class="${name}"><image href="${BELL()}" x="${x - 22}" y="${y - 36}" width="44" height="39"/></g>`;
const crab = '<g class="scuttle"><g class="bob">' + rods('claws', 'M44 101l-3 2.400M45 102.500l-2 3M52 101l3 2.400M51 102.500l2 3M43.500 99l-3.400-2.600M52.500 99l3.400-2.600', 'stroke:#a0527a;stroke-width:.900') + shape('M43 100q0-4 5-4t5 4q-1 3.400-5 3.400t-5-3.400z', '#c47aa6') + shape('M38.400 96.500q-.8-3 1.400-3.400l.4 1.400 1.200-1q1 2-1 3.200zM57.600 96.500q.8-3-1.400-3.400l-.4 1.400-1.200-1q-1 2 1 3.200z', '#c47aa6') + '<path class="thin" d="M46.500 96v-2M49.500 96v-2"/><circle cx="46.500" cy="93.600" r=".9" fill="#ffd45e"/><circle cx="49.500" cy="93.600" r=".9" fill="#ffd45e"/></g></g>';
/** A small light that goes up and does not hurry. */
const soul = (x: number, y: number, after: number): string => `<g class="soul" style="animation-delay:${after}s"><circle cx="${x}" cy="${y}" r="6" class="halo"/><circle cx="${x}" cy="${y}" r="1.500" fill="#fff6d0" class="soft"/></g>`;

const FILMS: Record<FilmId, readonly Shot[]> = {
  bell: [
    { text: 'It went over slowly, and rang once, quite softly, like any other bell.', sound: 'use-peal', picture: () => chapel() + '<ellipse cx="50" cy="97" rx="28" ry="3.600" fill="#0b1024" fill-opacity=".4" class="soft"/>' + bell(42, 97, 'topples') + salt(20, 97, 0.9) + salt(84, 101, 1.2) },
    { text: 'Then something very small climbed out, looked at them, and went home.', sound: 'scuttle', picture: () => chapel() + '<ellipse cx="54" cy="97" rx="26" ry="3.600" fill="#0b1024" fill-opacity=".4" class="soft"/>' + bell(46, 97, 'lies') + `<g transform="translate(-18 -2)">${crab}</g>` + salt(84, 101, 1.2) },
  ],
  voices: [
    { text: 'The salt came off them like a robe. For a moment three people stood there, and they looked rested.', sound: 'shatter', picture: () => chapel() + statue(5, 50, 99, 2.4, 2.1) + statue(3, 37.5, 97, 2.4, 0.9) + statue(4, 62.5, 97, 2.4, 1.5) },
    { text: 'Then there was only the moon, and the tune. Hessel hummed the rest of it.', sound: 'use-hymn', picture: () => chapel() + soul(38, 84, 0) + soul(50, 90, 0.7) + soul(62, 84, 0.35) + person('hessel', 50, 100, 1.9) },
  ],
  opening: [
    { text: 'For ninety years the light on Varn Skerry has turned every eleven seconds.', picture: () => sky(...NIGHT) + stars + cloud(20, 40, 1, '#20384c') + cloud(66, 30, 1.2, '#1c3346', 80) + waves(86, 1.6, '#17495a', 14) + island(92, 'on', 'on') + waves(93, 2, '#125062', 10, 2) + waves(101, 2.6, '#0e4152', 7) + waves(112, 3, '#0a3140', 5, 1) },
    { text: 'Four nights ago it stopped.', sound: 'snuffed', picture: () => sky(...NIGHT) + stars + cloud(20, 40, 1, '#20384c') + cloud(66, 30, 1.2, '#1c3346', 80) + waves(86, 1.6, '#17495a', 14) + island(92, 'dies', 'dies') + waves(93, 2, '#125062', 10, 2) + waves(101, 2.6, '#0e4152', 7) + waves(112, 3, '#0a3140', 5, 1) + '<rect x="-60" y="-20" width="220" height="190" class="night soft"/>' + eyes(22, 95, 1, 2.2) + eyes(66, 94, 1.1, 2.9) + eyes(41, 99, 1.5, 3.5) + eyes(73, 102, 1.3, 4) },
    { text: 'On the fifth, the salvage tug Petrel went to have a look.', picture: () => sky(...NIGHT) + stars + cloud(72, 46, 1.1, '#20384c') + `<g transform="translate(48 34) scale(.42)">${island(92, 'off', 'off')}</g>` + waves(76, 1.2, '#17495a', 15) + waves(84, 1.8, '#125062', 10, 2) + tug(47, 95, 1.05, person('mara', 14, -8, 0.95) + person('rook', -14, -8, 1)) + waves(96, 2.6, '#0e4152', 6) + waves(108, 3, '#0a3140', 4.5, 1) },
  ],
  dawn: [
    { text: 'Clean oil, a clean flame. The lens turned once, slowly, and then as if it had never stopped.', sound: 'lamp', picture: () => sky(...NIGHT) + stars + waves(86, 1.6, '#17495a', 14) + arm(36, 82, -1, 1.4) + arm(66, 84, 1, 1.9) + island(92, 'wakes', 'wakes') + arm(46, 92, -1, 2.3) + waves(93, 2, '#125062', 10, 2) + waves(101, 2.6, '#0e4152', 7) + waves(112, 3, '#0a3140', 5, 1) },
    { text: 'And in the streets of the town, somebody sneezed.', sound: 'shatter', picture: () => sky(...MORNING) + sun + cloud(24, 52, 1, '#c98a72') + waves(76, 1.2, '#4b8a94', 14) + shape('M-60 88q50-6 110-2t110 2v90H-60z', '#8d9a8c') + house(14, 88, '#c7a678', '#9c4a3a', 'on') + house(76, 88, '#7f9a98', '#3f6f78', 'on') + shape('M-60 98q60-4 220 0v80H-60z', '#707a77') + COBBLES + statue(6, 30, 100, 2, 0.9) + statue(1, 49, 103, 2, 1.5) + statue(2, 69, 100, 2, 2.1) },
  ],
  ebb: [
    { text: 'Three nights after the lamp was lit, the sea went out.', sound: 'flood', picture: () => sky('#24405c', '#8a7f86') + cloud(30, 40, 1.2, '#5d6680') + cloud(74, 50, 0.9, '#6b6f84', 70) + waves(82, 1.6, '#1f6a7a', 12) + waves(88, 2.2, '#1a5c6c', 8, 1) + waves(100, 2.6, '#175464', 6, 2) + `<g class="leaving">${shape('M-60 96q50-7 110-3t110 0v110H-60z', '#a38c63')}${shape('M-60 104q60-4 220 2v110H-60z', '#b39b6c')}${grit(107)}</g>` + '<path class="ripple left" d="M20 112q4-2 8 0t8 0M52 108q4-2 8 0t8 0M66 118q4-2 8 0t8 0M30 122q4-2 8 0t8 0"/>' + `<g transform="translate(64 106) rotate(-14)">${shape('M-12-4h24l-4 7H-8z', '#3f7a80')}<path class="thin" d="M-9-1.500h18"/></g>` + lighthouse(28, 98, 'on') + '<g class="flap"><path d="M38 112q3-2.500 6 0q-3 2.500-6 0zM44 112l2.400-1.600v3.200z" fill="#d98a6a"/></g>' },
    { text: 'In the morning it had still not come back. And out there, on iron legs, something was running.', sound: 'rumble', picture: () => sky('#4b5f7a', '#d8b48c') + cloud(26, 42, 1, '#98899a') + waves(70, 1, '#3d7f8c', 16) + shape('M-60 74q50-4 110-2t110 0v100H-60z', '#b39b6c') + grit(77) + '<path class="ripple" d="M20 92q4-2 8 0t8 0M62 98q4-2 8 0t8 0M36 104q4-2 8 0t8 0"/><ellipse cx="30" cy="84" rx="8" ry="1.800" fill="#1d7384"/><ellipse cx="74" cy="90" rx="6" ry="1.500" fill="#1d7384"/>' + rig(53, 74, 'runs') },
  ],
  home: [
    { text: 'The drill stopped. For the first time in twenty years nobody on Varn Skerry could hear it, and everybody noticed.', sound: 'undo', picture: () => sky('#2b4766', '#9aa3a8') + cloud(28, 44, 1.1, '#6d7c90') + shape('M-60 86q50-4 110-2t110 0v100H-60z', '#a08a5e') + grit(89) + '<ellipse cx="24" cy="92" rx="7" ry="1.500" fill="#1d7384"/><ellipse cx="82" cy="96" rx="9" ry="1.700" fill="#1d7384"/>' + rig(53, 74, 'stops') + `<g class="rising">${waves(88, 1.8, '#2f8a96', 10)}${waves(95, 2.4, '#26798a', 7, 1)}${waves(104, 3, '#1d6678', 5)}</g>` },
    { text: 'The sea came home, and it was only water.', sound: 'splash', picture: () => sky(...MORNING) + sun + cloud(70, 48, 1, '#d99a7c') + gull(26, 60, 0) + gull(70, 66, 2) + gull(58, 54, 4) + waves(80, 1.4, '#4b9aa4', 14) + `<g transform="translate(48 38) scale(.42)">${island(100, 'on', 'on')}</g>` + waves(85, 1.8, '#3b8b98', 10, 2) + tug(47, 95, 1.05, person('mara', 15, -8, 0.95) + person('juno', 10, -8, 0.9) + person('rook', -13, -8, 1) + person('edda', -17.5, -7.6, 0.92) + person('hessel', 3, -16, 0.9)) + waves(97, 2.4, '#2c7a89', 6) + '<g class="leap"><path d="M72 104q4-3.500 8 0q-4 3.500-8 0zM80 104l3-2v4z" fill="#d98a6a"/></g>' + waves(108, 3, '#1f6677', 4.5, 1) },
    // Leads over to the way home.
    { text: 'They took the drill of Number Nine aboard the Petrel, for scrap. It was switched off. It hummed.', sound: 'rumble', picture: () => sky('#2b3a66', '#d99a7c') + cloud(24, 44, 1.1, '#6d5f80') + '<circle cx="74" cy="42" r="6" class="moon"/>' + waves(82, 1.6, '#2f6f80', 12) + tug(46, 98, 1.35, person('rook', -15.5, -8, 1) + person('mara', -10.5, -8, 0.95) + DRILL(17, -8, true)
      // What one hears of it, drawn: rings over the steel.
      + '<g class="hums"><path d="M15.500-15q3-2.600 6 0M14-18q4.500-4 9 0M12.500-21q6-5.400 12 0" style="fill:none;stroke:#ffe9a0;stroke-width:.700"/></g>') + waves(99, 2.6, '#1f5a6a', 7, 1) + waves(110, 3, '#17495a', 5, 2) },
  ],
  sail: [
    { text: 'A week later the Petrel cast off. Half of Varn Skerry stood on the pier, and nobody there was made of salt.', sound: 'use-foghorn', picture: () => sky(...MORNING) + sun + cloud(24, 46, 1.1, '#d99a7c') + gull(70, 56, 1) + gull(60, 50, 3) + waves(80, 1.4, '#4b9aa4', 14) + `<g transform="translate(-6 30) scale(.5)">${island(100, 'on', 'on')}</g>` + tug(66, 88, 0.8, person('juno', 14, -8, 0.9, { action: 'raise', k: 0.5 }) + person('rook', -14, -8, 1)) + waves(90, 2, '#2f8593', 9, 1) + PIER + [[18, 100, 0], [30, 101, 1, 0], [42, 100, 2], [54, 101, 3, 1]].map(([x, y, who, does]) => `<g class="nod" style="animation-delay:${-x! / 9}s">${sheet(townsperson(who!, who === 3 ? 4 : undefined, does), x!, y!, 1.5)}</g>`).join('') },
    { text: 'At her bow, under three ropes, lay the drill of Number Nine. Good steel. Somebody would pay for it.', picture: () => sky('#33507a', '#c98a72') + cloud(70, 40, 1.3, '#7a6f8a') + waves(82, 1.6, '#2f6f80', 12) + tug(44, 98, 1.45, person('edda', 12, -8, 0.85) + DRILL(17, -8)) + waves(99, 2.6, '#1f5a6a', 7, 1) + waves(110, 3, '#17495a', 5, 2) },
    { text: 'The first night out, it hummed louder.', sound: 'rumble', picture: () => sky(...NIGHT) + stars + '<circle cx="26" cy="50" r="8" class="moon"/>' + waves(82, 1.6, '#17495a', 12) + eyes(12, 87, 1, 1.6) + eyes(24, 90, 1.3, 2.4) + eyes(6, 95, 1.5, 3.1) + tug(48, 98, 1.3, DRILL(17, -8, true)) + waves(99, 2.6, '#0e4152', 7, 1) + eyes(28, 103, 1.6, 3.8) + waves(110, 3, '#0a3140', 5, 2) },
  ],
  harbour: [
    { text: 'Mara cut the last rope herself. The drill went over the bow, and the thing went after it, like a dog after a stick.', sound: 'splash', picture: () => sky(...NIGHT) + cloud(30, 40, 1.4, '#22344a') + cloud(76, 30, 1.2, '#1c3346', 70) + waves(82, 2, '#17495a', 10) + `<g>${shape('M74 100q-3-16 3-26q-9-2-14-10q11-2 18 5q5-9 17-9q-3 10-13 15q-4 10-1 25z', '#41407a')}</g>` + tug(37, 98, 1.05, person('mara', 14, -8, 0.95, { action: 'strike', k: 0.5 }) + person('edda', -14, -8, 0.95)) + `<g transform="translate(70 92) rotate(58) scale(1.2)">${DRILL(0, 0)}</g>` + waves(99, 2.8, '#0e4152', 6, 1) + waves(110, 3, '#0a3140', 5, 2) },
    { text: 'The humming stopped. Behind the Petrel there was only a wake, and it was her own.', sound: 'undo', picture: () => sky('#1d3352', '#7a7f96') + stars + '<circle cx="70" cy="46" r="8" class="moon"/>' + waves(80, 1.2, '#2b5a70', 14) + '<path class="foam" d="M50 88q-6 8-20 16t-40 14M52 88q4 8 16 16t38 14" style="stroke-width:1.400"/>' + tug(50, 86, 0.75, '') },
    { text: 'Nobody at home had kept them any supper. But everybody wanted to know where they had been.', sound: 'won', picture: () => sky(...MORNING) + sun + cloud(76, 48, 1, '#d99a7c') + gull(26, 54, 0) + gull(34, 60, 2) + gull(68, 58, 1) + waves(80, 1.2, '#4b9aa4', 14) + shape('M-60 84q40-10 76-6t60-4 84 4v20H-60z', '#4c7360') + house(20, 82, '#c7a678', '#9c4a3a', 'on') + house(32, 80, '#b06a4c', '#3f6f78', 'on') + house(66, 80, '#7f9a98', '#7a5a78', 'on') + house(78, 82, '#c8a97b', '#3f6f78', 'on') + waves(90, 1.8, '#3b8b98', 10, 2) + tug(50, 99, 1.15, person('mara', 15, -8, 0.95) + person('juno', 10, -8, 0.9, { action: 'raise', k: 0.5 }) + person('rook', -13, -8, 1) + person('edda', -17.5, -7.6, 0.92) + person('hessel', -9.5, -8, 0.95)) + waves(100, 2.4, '#2f7f8c', 7) + waves(111, 3, '#246d7a', 5, 1) },
  ],
};

export const film = (id: FilmId): readonly Shot[] => FILMS[id];

/** A lying phone sees less of the height and more of the sides. */
export const viewOf = (wide: boolean): string => (wide ? '-30 43 160 72' : '0 0 100 150');

export const frame = ({ picture }: Shot, wide: boolean): string => `<svg viewBox="${viewOf(wide)}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SHADE}${picture()}</svg>`;
