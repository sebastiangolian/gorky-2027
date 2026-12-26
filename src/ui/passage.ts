import { Random } from '../core/random';
import { isOpen, nextMission, type Campaign } from '../game/campaign';
import { WAY_MISSIONS, type Mission } from '../game/missions';
import { at, hill, house, pine, trail, upright, wave } from './island';
import { tug } from './seabed';
import { box, rods, SHADE, shape, strokes } from './sketch';

/** The chart of the third chapter: open water, from Varn Skerry at the bottom to the harbour at the top. */

/** Drawn around a point and then put where it belongs. */
const put = (x: number, y: number, size: number, draw: string): string => upright(x, y, `<g transform="translate(${x} ${y}) scale(${size})">${draw}</g>`);
const crate = (x: number, y: number, lean: number): string => `<g transform="rotate(${lean} ${x} ${y})">${box(x - 2.6, y - 4, 5.2, 4.6, '#9b7448')}<path class="thin" d="M${x - 2.6} ${y - 1.7}h5.200"/></g>`;
const lightship = (lit: boolean): string => shape('M-10-2.500q10 1.600 20-.6l-2.600 6.100h-14.400z', '#c8402f') + '<path class="thin" d="M-9 .6q9 1 17.500 0"/>' + box(-6.500, -5.500, 9, 3.6, '#f0ead8') + [-4.6, -1.6].map((x) => `<rect x="${x}" y="-4.500" width="1.600" height="1.600" class="${lit ? 'lit' : 'dim'}"/>`).join('')
  + rods('steel', 'M-2.600-5.500L-.8-14M2.600-3L.8-14M-2.200-8.500h4.200M-1.700-11h3.300') + `<rect x="-1.800" y="-17.400" width="3.600" height="3.600" class="${lit ? 'lit' : 'dim'}"/>` + shape('M-2.800-17.400h5.600l-2.800-3z', '#c8402f') + '<path class="foam" d="M-13 4.200q4 2 9 .6t13 0"/>';

/** What is still to come at a place, or what is left there. */
const PLACES: Record<string, (x: number, y: number, has: (id: string) => boolean) => string> = {
  // The buoy at the end of the channel.
  castoff: (x, y) => put(x + 14, y + 1, 1.4, shape('M-3.500 0h7l1.200 3.600h-9.400z', '#c0412f') + rods('steel', 'M-2.400 0L-.8-6.500M2.400 0L.8-6.500M-1.700-3h3.400') + '<circle cx="0" cy="-7.800" r="1.600" class="lit"/><path class="foam" d="M-6.500 4.300q3-1.200 6 0t6 0"/>'),
  cargo: (x, y) => put(x + 15, y, 1.4, crate(-2, 3, -12) + crate(5, -1, 16) + shape('M-4.600-3.500q2.400-2 4.800 0v4.600h-4.800z', '#a8483a') + '<path class="foam" d="M-7 4.600q3-1.400 6 0t8-1.600"/>'),
  // She lies in the middle of everything. She drifts from one place to the next, and after her last night her lamp shines from below.
  lightship: (_x, _y, has) => (has('lightship') ? wave(54, 84) + wave(60, 88) : put(60, 90, 1.35, lightship(false))),
  patience: (x, y, has) => (has('patience')
    ? put(x + 17, y, 1.3, '<ellipse cx="0" cy="0" rx="8" ry="3" class="glow"/><ellipse cx="0" cy="0" rx="3" ry="1.200" class="glow"/>' + [[-4, -4], [0, -7], [3, -3]].map(([dx, dy]) => `<circle cx="${dx}" cy="${dy}" r="1" class="bubble"/>`).join(''))
    : has('lightship') ? put(x + 18, y + 3, 1.2, `<g transform="rotate(16)">${lightship(true)}</g>`) : wave(x + 11, y - 2) + wave(x + 15, y + 2)),
  wake: (x, y, has) => put(x - 18, y + 9, 1.2, (has('wake') ? '' : shape('M-1 0q-.5-8 3-12q-5-1-8-5q6-1 10 2q3-4 9-4q-2 5-7 7q-2 5-1.500 12z', '#41407a')) + '<path class="foam" d="M-6 1q3-2 6 0t6 0t5-.6"/>'),
};

/** Where the Petrel waits before each of them. */
const BOAT: Record<string, readonly [number, number]> = { castoff: [56, 139], cargo: [57, 137], lightship: [13, 72], patience: [44, 66], wake: [68, 43] };

/** The edge of the sheet, torn by hand. */
const torn = (gap: number, rough: number, seed: number): string => {
  const random = Random.for(seed, 3);
  const [left, top, right, bottom] = [0.6 + gap, 0.6 + gap, 99.4 - gap, 149.4 - gap];
  const side = (x: number, y: number, toX: number, toY: number, count: number): string => Array.from({ length: count }, (_, i) => `${(x + ((toX - x) * i) / count + random.range(-rough, rough)).toFixed(1)} ${(y + ((toY - y) * i) / count + random.range(-rough, rough)).toFixed(1)}`).join('L');
  return `M${[side(left, top, right, top, 17), side(right, top, right, bottom, 26), side(right, bottom, left, bottom, 17), side(left, bottom, left, top, 26)].join('L')}z`;
};

/** How deep it is, in fathoms. The missions have numbers as well, so none of these may look like one of theirs. */
const DEPTHS = [[50, 32, 7], [82, 40, 9], [64, 45, 44], [12, 59, 48], [37, 52, 51], [94, 53, 56], [36, 104, 71], [88, 98, 64], [49, 128, 42], [70, 128, 46], [34, 142, 5]] as const;
const ROSE = [88, 121] as const;
const gull = (x: number, y: number): string => `<path class="foam" style="stroke-width:1.6" d="M${x} ${y}q1.500-2 3 0q1.500-2 3 0"/>`;

export const passage = (campaign: Campaign): string => {
  const next = nextMission(campaign);
  const over = !next;
  const open = WAY_MISSIONS.filter((mission) => isOpen(campaign, mission));
  const has = (id: string): boolean => campaign.stars[id] !== undefined;
  const place = (mission: Mission): string => `<g class="place ${isOpen(campaign, mission) ? '' : 'far'}">${PLACES[mission.id]!(...at(mission), has)}</g>`;
  const boat = next && BOAT[next.id];
  const [rx, ry] = ROSE;
  return `<svg viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true" class="${over ? 'over' : ''}">${SHADE}
    <path class="torn" d="${torn(0, 0.7, 1)}"/><clipPath id="sheet"><path d="${torn(1.8, 0.5, 2)}"/></clipPath>
    <g clip-path="url(#sheet)"><path class="main" d="M-3-6H103V154H-3z"/>
    <path class="current" d="M-3 46C20 34 36 52 58 47S90 36 103 42V54C86 50 74 60 56 60S20 50-3 60zM-3 104C18 96 30 112 52 108S84 94 103 102V112C82 106 70 120 50 121S16 110-3 117z"/>
    <path class="flow" d="M4 51q12-5 24-1M34 52q12 4 24 0M70 49q10-5 22-3M6 107q10-2 20 3M38 114q12 2 24-3M72 106q12-5 22-1M14 55q10-2 18 2M48 57q10 1 18-3M22 113q10 5 20 4"/>
    <path class="rhumb" d="${Array.from({ length: 16 }, (_, i) => `M${rx} ${ry}l${(Math.cos((i * Math.PI) / 8) * 200).toFixed(0)} ${(Math.sin((i * Math.PI) / 8) * 200).toFixed(0)}`).join('')}"/>
    <path class="shoal" d="M-3-4H103V21q-12 5-22 2t-22 5-24-3-18 4-14-2-6 1z"/><path class="shoal" d="M-3 132q14-6 26 0t10 14l-2 10H-3z"/>
    ${[[84, 90], [10, 88], [40, 72], [50, 136], [72, 74], [36, 130], [90, 30]].map(([x, y]) => wave(x!, y!)).join('')}
    <path class="beach" d="M-3-6H103V13q-10 5-21 3t-23 4-22-2-20 3-20-3-3 1z"/><path class="grass" d="M-3-6H103V7q-12 5-24 3t-24 3-22-1-20 2-16-2z"/>
    ${strokes([0, -3, 100, 12], 40, [2.6, -1.4], 'stroke:#16302a;stroke-opacity:.4;stroke-width:1.2')}
    ${hill(9, 11, 17, 6)}${hill(62, 10, 16, 5)}${[[32, 11, 0.9], [36, 13, 0.7], [53, 13, 0.8], [71, 12, 0.8]].map(([x, y, size]) => pine(x!, y!, size)).join('')}
    ${upright(20, 15, house(20, 15, 10, 6, '#b9724f', '#3f6f78'))}${upright(81, 15, house(81, 15, 10, 6, '#c8a97b', '#9c4a3a', '01'))}${upright(92.5, 13, house(92.5, 13, 7.6, 5.4, '#8ba39f', '#7a5a78', '1'))}
    ${put(44, 20, 1.1, shape('M-2.600 0l1-10h3.200l1 10z', '#f0e9d8') + shape('M-2.150-4.500h4.300l.25 2.500h-4.800z', '#c0412f', 'class="soft"') + box(-1.900, -13, 3.8, 3, '#2b3942') + '<rect x="-1" y="-12.400" width="2" height="1.800" class="lit"/>' + shape('M-2.500-13h5l-2.500-2.800z', '#c0412f'))}
    ${shape('M64 15h6v14h-6z', '#9a7146')}<path class="thin" d="M64 18.500h6M64 22h6M64 25.500h6"/>${gull(53, 25)}${gull(74, 24)}${gull(79, 28)}
    ${put(10, 150, 1.3, shape('M-9 2q1-8 7-9 4-5 9-3 8 0 9 12z', '#47705a') + shape('M-1.500-9l1.100-10h2.800l1.100 10z', '#f0e9d8') + shape('M-1-13.500h4l.3 2.500h-4.600z', '#c0412f', 'class="soft"') + '<rect x="-.4" y="-21.800" width="2.800" height="2.800" class="lit"/>' + shape('M-1.400-21.800h4.800l-2.400-2.800z', '#c0412f') + '<path class="foam" d="M-12 1.500q3-1.600 5 .6M15-2q2-1.600 4 0"/>')}
    ${put(88, 82, 1.1, shape('M-9 1Q-7-5.500 0-5.500T9 1z', '#4d6f86') + '<path class="thin" d="M-3-1.600q1.600 1.200 3 0"/><path class="foam" d="M-12 1.600q4-1.600 8 0t8 0 7-.4M1-6.500q-.4-3-3.200-3.400M1-6.500q.4-3 3.200-3.400"/>')}
    ${put(11, 93, 0.95, '<path d="M-3 8Q-9 10-10 5Q-15 3-11.500-1.500Q-14-7-8.500-7.500Q-8-12.500-3-10.500Q1-14 5-9L2 6z" fill="#a9c6cf"/><path d="M-4 7.500Q-8 2-6-3Q-5-9 1-9Q6.500-9 7-3.700Q6.800-2.500 8.500-1Q9 .2 7.500 .5Q10 1.500 9 3Q9.500 5.500 6 7.500Q1 10-4 7.500z" fill="#dbe3da"/><circle cx="2.600" cy="3.400" r="2.700" fill="#e8a58c" class="soft"/><path class="thin" d="M1.800-3.200q2 1.700 3.900 0M1.400-6.200q2.200-1.500 4.200 0M-9-4q2.600-1 3 1.500M-9.500 2.500q2-1.500 3.200 .5"/><path class="foam" d="M13 1q5-2.600 10-1M13 3.400q7-.6 12 1.400M12.500 5.800q4 1 8 3.400"/>')}
    ${DEPTHS.map(([x, y, deep]) => upright(x, y, `<text x="${x}" y="${y}">${deep}</text>`)).join('')}
    ${put(rx, ry, 1.1, '<circle cx="0" cy="0" r="7" class="rose"/><path class="thin" d="M-5-5L5 5M5-5L-5 5"/>' + shape('M0-10l1.800 8.200L10 0L1.800 1.800L0 10L-1.800 1.800L-10 0L-1.800-1.800z', '#e8dcc0') + shape('M0-10l1.800 8.200L0 0z', '#c0412f', 'class="soft"') + '<path class="thin" d="M0-10v20M-10 0h20"/>')}
    </g>
    <path class="way far" d="${trail(WAY_MISSIONS.map(at))}"/><path class="way" d="${trail(open.map(at))}"/>
    ${[...WAY_MISSIONS].reverse().map(place).join('')}
    ${over ? tug(80, 27) : boat ? tug(...boat) : ''}
  </svg>`;
};
