import { Random } from '../core/random';
import { isOpen, lampBurns, type Campaign } from '../game/campaign';
import { MISSIONS, missionById, SIDE_MISSIONS, type Mission } from '../game/missions';
import { box, SHADE, shape, strokes } from './sketch';

/** The chart of the island, drawn by hand: 100 wide and 150 high, with every place where its mission is. */

const COAST = 'M50 147C38 148 33 141 24 138 13 134 14 126 10 119 5 110 9 103 5 93 1 82 8 76 5 64 2 52 6 44 10 36 14 27 20 26 25 19 32 9 41 13 50 8 60 2 70 1 80 2 93 3 97 12 95 23 93 33 98 38 95 49 92 59 97 64 93 74 90 83 96 90 91 99 86 108 87 116 80 123 73 129 73 138 64 142 59 145 55 146 50 147z';

/** The chart fills whatever room there is. What stands on it keeps its shape, see --slim. */
export const upright = (x: number, y: number, draw: string): string => `<g class="upright" style="transform-origin:${x}px ${y}px">${draw}</g>`;
const windows = (x: number, y: number, gap: number, lit: string): string => [...lit].map((on, i) => `<rect x="${x + i * gap}" y="${y}" width="1.5" height="1.7" class="${on === '1' ? 'lit' : 'dim'}"/>`).join('');

/** A house from the front. x is its middle, y the ground. */
export const house = (x: number, y: number, w: number, h: number, wall: string, roof: string, lit = '10'): string =>
  box(x - w / 2, y - h, w, h, wall) + shape(`M${x - w / 2 - 1} ${y - h}l${w * 0.22} ${-h * 0.75}h${w * 0.56 + 2 - 0.02}l${w * 0.22} ${h * 0.75}z`, roof) + windows(x - ((lit.length - 1) * 2.6 + 1.5) / 2, y - h * 0.7, 2.6, lit);
export const pine = (x: number, y: number, size = 1): string => upright(x, y, shape(`M${x} ${y - 8 * size}l${2.6 * size} ${6 * size}h${-5.2 * size}z`, '#2f5a48') + shape(`M${x - 0.4 * size} ${y - 2 * size}h${0.8 * size}v${2 * size}h${-0.8 * size}z`, '#5a4330'));
export const hill = (x: number, y: number, w: number, h: number): string => upright(x, y, shape(`M${x - w / 2} ${y}q${w * 0.2} ${-h * 1.5} ${w * 0.5} ${-h}q${w * 0.3} ${-h * 0.5} ${w * 0.5} ${h}z`, '#4c7360') + shape(`M${x - w * 0.12} ${y - h * 0.86}l${w * 0.14} ${-h * 0.16}l${w * 0.12} ${h * 0.2}l${-w * 0.1} ${h * 0.12}z`, '#dfe9e4', 'class="soft"'));
const cross = (x: number, y: number): string => shape(`M${x - 0.45} ${y}v-4.4h.9v4.4zM${x - 1.6} ${y - 3.3}h3.2v.9h-3.2z`, '#a9b1ba');
export const wave = (x: number, y: number): string => `<path class="wave" d="M${x} ${y}q1.6-1.800 3.200 0t3.200 0"/>`;

/** What stands at each place, next to its number. */
const PLACES: Record<string, string> = {
  landfall: shape('M52 139h6v11h-6z', '#9a7146') + '<path class="thin" d="M52 142h6M52 145h6M52 148h6"/>' + shape('M61 146h13l-2.200 4h-9z', '#a13a30') + box(65, 142, 5, 4, '#efe6d2') + box(63.2, 140.6, 1.8, 5.4, '#dd7d33'),
  road: house(47, 124, 8, 5, '#b9724f', '#3f6f78') + house(29, 126, 7, 4.6, '#c8a97b', '#9c4a3a', '01') + house(38, 113, 6.4, 4.6, '#8ba39f', '#7a5a78', '1'),
  infirmary: house(16, 100, 11, 6.5, '#e3ddcb', '#8c4337', '101') + shape('M15.200 91.500h1.6v-1.6h1.6v1.6H20v1.6h-1.600v1.6h-1.6v-1.6h-1.600z', '#d9402f', 'class="soft"') + pine(28, 97, 0.8),
  boilers: box(44.5, 73, 2.8, 14, '#9b5040') + box(44.3, 72.4, 3.2, 1.6, '#e2d8c6') + box(49.5, 76, 2.6, 11, '#9b5040') + box(49.3, 75.4, 3, 1.6, '#e2d8c6') + house(36.5, 87, 11, 6.5, '#a65f45', '#55707a', '110'),
  toll: shape('M57 78c1-4 4-4 8-4s8 0 9 4z', '#1d5a6a', 'class="soft"') + box(62.5, 65, 5, 11, '#9299b0') + shape('M61.500 65h7L65 57z', '#4e5f80') + shape('M64 69.500a1.200 1.500 0 0 1 2.400 0v2.500H64z', '#e0b45a', 'class="soft"') + cross(72.5, 78.5) + cross(58.5, 78),
  raking: house(89, 70, 7, 4.4, '#a65f45', '#55707a', '1') + [86.5, 91].map((x) => shape(`M${x - 2.4} 76.500q${0.6} -4.500 2.400-4.500t2.400 4.500z`, '#eef4ef')).join(''),
  engine: '<path class="beam" d="M49.500 52l4-14 4 14M51 47h5"/>' + '<circle cx="53.500" cy="37.500" r="2.800" fill="#b98d42"/><circle cx="53.500" cy="37.500" r=".8" fill="#2a2f35"/>' + box(43.5, 46.5, 5.6, 5.5, '#a65f45') + shape('M42.500 46.500h7.600l-1.600-3h-4.400z', '#55707a'),
  cottage: house(28.5, 74, 9, 5.5, '#e8dfca', '#3f6f78', '11') + pine(21.5, 77, 0.9) + pine(43, 76, 0.8),
  choir: box(11, 34, 12, 9, '#858aa3') + shape('M9.800 34h14.400L17 26.500z', '#4e5f80') + shape('M15.500 43v-4a1.500 2 0 0 1 3 0v4z', '#2a2c3a') + '<circle cx="17" cy="32" r="1.200" class="lit"/>' + cross(27, 44.5),
  cisterns: shape('M24 33a7 3 0 0 1 9 -3v5a7 3 0 0 1 -9 1z', '#6f7f88') + '<ellipse cx="28.500" cy="31.500" rx="4.800" ry="1.900" fill="#1d6a78"/>' + '<ellipse cx="42.500" cy="29.500" rx="4.200" ry="1.700" fill="#1d6a78"/>' + hill(47, 41, 13, 6),
  causeway: '<path class="plank" d="M61 23L72 15"/>' + '<path class="thin" d="M63 24.500v-4M66.500 22v-4M70 19.500v-4"/>' + shape('M50 17.500h8l-1.600 2.600h-5z', '#7a4a32'),
  lamp: shape('M83.500 21l1.400-19h5.200l1.400 19z', '#f0e9d8') + shape('M84.700 5.500h5.600l.35 4h-6.300zM84 14h7l.35 4h-7.650z', '#c0412f', 'class="soft"') + box(85, -2.5, 5, 4.5, '#2b3942') + '<rect x="86" y="-1.800" width="3" height="3" class="lens"/>' + shape('M84 -2.500h7L87.500 -6.500z', '#c0412f'),
  store: house(70, 112, 9.5, 5.6, '#8a6a4a', '#5c6f52', '01') + box(76, 109, 2.6, 3, '#b23b28'),
  office: house(80, 105, 8, 5.4, '#7f9a98', '#9c4a3a', '10') + '<path class="thin" d="M85.500 105v-10"/>' + shape('M85.500 95l4 1.500-4 1.500z', '#e6c15a'),
  gallery: [[84, 41, 7], [87.5, 42, 10], [90.5, 42, 6]].map(([x, y, h]) => shape(`M${x! - 1.6} ${y}l.6${-h! * 0.7}l1.300${-h! * 0.3}l1.300 ${h! * 0.35}l.2 ${h! * 0.65}z`, '#cfe6e6')).join(''),
  rope: box(8, 58, 4.6, 12, '#9299b0') + shape('M7 58h6.600l-3.300-5.500z', '#4e5f80') + '<path d="M9 63.500h2.600l.5 2.500H8.500z" fill="#d9b04a"/>',
};

/** A soft line through all points. */
export const trail = (points: readonly (readonly [number, number])[]): string =>
  points.map(([x, y], i) => {
    if (i === 0) return `M${x} ${y}`;
    const [px, py] = points[i - 1]!;
    const bend = i % 2 ? 4 : -4;
    const far = Math.hypot(x - px, y - py) || 1;
    return `Q${((px + x) / 2 - ((y - py) / far) * bend).toFixed(1)} ${((py + y) / 2 + ((x - px) / far) * bend).toFixed(1)} ${x} ${y}`;
  }).join('');

export const at = ({ spot: [x, y] }: Mission): [number, number] => [x, y * 1.5];

/** The brine lies wherever nobody has won yet, with a rim of salt. It draws back mission by mission. */
const brine = (missions: readonly Mission[]): string => {
  const pools = missions.map((mission, i) => {
    const random = Random.for(i, mission.id.length, 5);
    const [x, y] = at(mission);
    const rim = Array.from({ length: 9 }, (_, k): readonly [number, number] => {
      const [turn, far] = [(k / 9) * Math.PI * 2, random.range(0.84, 1.12)];
      return [x + Math.cos(turn) * 18 * far, y + Math.sin(turn) * 18 * far];
    });
    const half = (k: number): string => { const [one, two] = [rim[k % 9]!, rim[(k + 1) % 9]!]; return `${((one[0] + two[0]) / 2).toFixed(1)} ${((one[1] + two[1]) / 2).toFixed(1)}`; };
    return `M${half(8)}${rim.map(([px, py], k) => `Q${px.toFixed(1)} ${py.toFixed(1)} ${half(k)}`).join('')}z`;
  }).join('');
  // All rims first and then all pools, so that those that touch become one.
  return pools ? `<g clip-path="url(#land)" class="seep"><path class="rim" d="${pools}"/><path class="bed" d="${pools}"/></g>` : '';
};

export const island = (campaign: Campaign): string => {
  const over = lampBurns(campaign);
  const open = MISSIONS.filter((mission) => isOpen(campaign, mission));
  // Behind the windows of a place somebody lights a lamp again when it is safe.
  // The beam of the lighthouse starts at its lens, so that is what stays in place.
  const place = (mission: Mission): string => `<g class="place ${isOpen(campaign, mission) ? '' : 'far'}">${upright(mission.id === 'lamp' ? 87.5 : at(mission)[0], at(mission)[1], (PLACES[mission.id] ?? '').replace(/class="(?:lit|dim)"/g, campaign.stars[mission.id] === undefined ? 'class="dim"' : 'class="lit"'))}</g>`;
  // From the back to the front, so that nearer things cover farther ones.
  const all = [...MISSIONS, ...SIDE_MISSIONS].sort((one, two) => one.spot[1] - two.spot[1]);
  const aside = SIDE_MISSIONS.filter((mission) => isOpen(campaign, mission));
  return `<svg viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true" class="${over ? 'over' : ''}">${SHADE}
    <path class="deep" d="${COAST}" transform="translate(50 75) scale(1.16 1.09) translate(-50 -75)"/><path class="shoal" d="${COAST}" transform="translate(50 75) scale(1.07 1.045) translate(-50 -75)"/>
    <path class="beach" d="${COAST}"/><path class="grass" d="${COAST}" transform="translate(50 75) scale(.93 .955) translate(-50 -75)"/>
    <path class="field" d="M20 84q14-9 30 1t32-4l-2 12q-18 8-30 0T20 97zM30 20q16-8 34-6l-4 9q-16-2-28 6zM60 128q10-6 18-6l-6 10q-6 4-14 4z"/>
    <clipPath id="land"><path d="${COAST}" transform="translate(50 75) scale(.92 .945) translate(-50 -75)"/></clipPath><g clip-path="url(#land)">${strokes([4, 4, 92, 140], 150, [2.6, -1.9], 'stroke:#16302a;stroke-opacity:.34;stroke-width:1.2')}${strokes([4, 4, 92, 140], 90, [3.4, -0.7], 'stroke:#dff0c8;stroke-opacity:.16;stroke-width:1.6', 2)}</g>
    ${brine(MISSIONS.filter(({ id }) => campaign.stars[id] === undefined))}
    ${[[1, 30], [96, 112], [2, 140], [88, 137], [-4, 82], [98, 58]].map(([x, y]) => wave(x!, y!)).join('')}
    ${hill(24, 88, 15, 7)}${hill(74, 97, 12, 5)}${hill(68, 40, 15, 7)}${hill(48, 137, 14, 5)}${hill(30, 56, 13, 6)}
    ${[[12, 112, 0.9], [17, 116, 1], [58, 95, 0.9], [54, 98, 0.7], [72, 118, 0.9], [25, 134, 0.8], [47, 62, 0.8], [51, 65, 1], [86, 57, 0.8], [66, 27, 0.7], [11, 86, 0.8], [66, 132, 0.8]].map(([x, y, size]) => pine(x!, y!, size)).join('')}
    ${over ? '<defs><linearGradient id="ray"><stop offset=".25" stop-color="#ffe9a8" stop-opacity="0"/><stop offset="1" stop-color="#ffe9a8" stop-opacity=".5"/></linearGradient></defs><path class="ray" d="M87.500 -.3L4 -9V30z"/>' : ''}
    ${all.map(place).join('')}
    <path class="way far" d="${trail(MISSIONS.map(at))}"/><path class="way" d="${trail(open.map(at))}"/>
    <path class="way aside" d="${aside.map((mission) => trail([at(missionById(mission.opens!)!), at(mission)])).join('')}"/>
  </svg>`;
};
