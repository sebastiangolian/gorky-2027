import { isOpen, nextMission, type Campaign } from '../game/campaign';
import { WAY_MISSIONS, type Mission } from '../game/missions';
import { at, house, trail, upright, wave } from './island';
import { tug } from './seabed';
import { box, rods, SHADE, shape } from './sketch';

/** The chart of the third chapter: open water, from Varn Skerry at the bottom to the harbour at the top. */

const crate = (x: number, y: number, lean: number): string => `<g transform="rotate(${lean} ${x} ${y})">${box(x - 2.6, y - 4, 5.2, 4.6, '#9b7448')}<path class="thin" d="M${x - 2.6} ${y - 1.7}h5.200"/></g>`;
const lightship = (x: number, y: number, lit: boolean): string => shape(`M${x - 9} ${y - 2}h18l-2.600 5h-13z`, '#c8402f') + box(x - 4.4, y - 5, 8.8, 3, '#f0ead8') + rods('steel', `M${x - 1.6} ${y - 5}l1-7M${x + 1.6} ${y - 5}l-1-7`) + `<rect x="${x - 1.5}" y="${y - 15.400}" width="3" height="3.400" class="${lit ? 'lit' : 'dim'}"/>` + shape(`M${x - 2.4} ${y - 15.400}h4.800l-2.400-2.600z`, '#c8402f');

/** What is still to come at a place, or what is left there. */
const PLACES: Record<string, (x: number, y: number, has: (id: string) => boolean) => string> = {
  // The buoy at the end of the channel.
  castoff: (x, y) => shape(`M${x + 7.5} ${y - 1}h6l1 3.600h-8z`, '#c0412f') + rods('steel', `M${x + 8.6} ${y - 1}l1.500-6M${x + 12.4} ${y - 1}l-1.500-6`) + `<circle cx="${x + 10.5}" cy="${y - 8.200}" r="1.500" class="lit"/>`,
  cargo: (x, y) => crate(x + 11, y + 2, -12) + crate(x + 17.5, y - 2.5, 16) + shape(`M${x + 9} ${y - 6}q2.400-2 4.800 0v4h-4.800z`, '#a8483a'),
  // She drifts from one place to the next, and after her last night her lamp shines from below.
  lightship: (x, y, has) => (has('lightship') ? wave(x - 18, y - 2) + wave(x - 14, y + 2) : lightship(x - 15, y, false)),
  patience: (x, y, has) => (has('patience')
    ? `<ellipse cx="${x + 15}" cy="${y}" rx="8" ry="3" class="glow"/><ellipse cx="${x + 15}" cy="${y}" rx="3" ry="1.200" class="glow"/>` + [[11, -4], [15, -7], [18, -3]].map(([dx, dy]) => `<circle cx="${x + dx!}" cy="${y + dy!}" r="1" class="bubble"/>`).join('')
    : has('lightship') ? `<g transform="rotate(16 ${x + 15} ${y})">${lightship(x + 15, y, true)}</g>` : wave(x + 11, y - 2) + wave(x + 15, y + 2)),
  wake: (x, y, has) => (has('wake') ? '' : shape(`M${x - 18} ${y + 3}q-.5-8 3-12q-5-1-8-5q6-1 10 2q3-4 9-4q-2 5-7 7q-2 5-1.500 12z`, '#41407a')) + `<path class="foam" d="M${x - 23} ${y + 4}q3-2 6 0t6 0t5-.6"/>`,
};

export const passage = (campaign: Campaign): string => {
  const next = nextMission(campaign);
  const over = !next;
  const open = WAY_MISSIONS.filter((mission) => isOpen(campaign, mission));
  const has = (id: string): boolean => campaign.stars[id] !== undefined;
  const place = (mission: Mission): string => `<g class="place ${isOpen(campaign, mission) ? '' : 'far'}">${upright(...at(mission), PLACES[mission.id]!(...at(mission), has))}</g>`;
  const boat = next && WAY_MISSIONS.includes(next) ? at(next) : null;
  return `<svg viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true" class="${over ? 'over' : ''}">${SHADE}
    <path class="main" d="M-3-4H103V154H-3z"/>
    <path class="depth" d="M-3 40q22 10 46 2t60 6M-3 66q30-8 52 4t54-6M-3 98q18 8 44 0t62 4M-3 122q26-6 50 3t56-3"/>
    ${[[6, 50], [46, 60], [84, 88], [10, 104], [44, 92], [50, 136], [88, 44], [12, 72], [66, 74], [36, 120], [58, 44]].map(([x, y]) => wave(x!, y!)).join('')}
    <path class="beach" d="M-3-4H103V13q-10 4-21 2t-23 4-22-2-20 3-20-3-3 1z"/><path class="grass" d="M-3-4H103V7q-12 4-24 2t-24 3-22-1-20 2-16-2z"/>
    ${upright(20, 14, house(20, 14, 8, 5, '#b9724f', '#3f6f78'))}${upright(78, 11, house(78, 11, 8, 5, '#c8a97b', '#9c4a3a', '01'))}${upright(90, 9, house(90, 9, 7, 4.6, '#8ba39f', '#7a5a78', '1'))}
    ${upright(44, 16, shape('M42 16l1-10h3l1 10z', '#f0e9d8') + box(42.6, 3, 3.8, 3, '#2b3942') + '<rect x="43.500" y="3.600" width="2" height="1.800" class="lit"/>' + shape('M42 3h5l-2.500-2.800z', '#c0412f'))}
    ${shape('M60 16h5v11h-5z', '#9a7146')}<path class="thin" d="M60 19h5M60 22h5M60 25h5"/>
    ${upright(12, 148, shape('M-2 152q2-9 8-9 4-5 9-3 8 0 11 12z', '#47705a') + shape('M13 141l.8-9h2.400l.8 9z', '#f0e9d8') + '<rect x="13.800" y="129.500" width="2.400" height="2.500" class="lit"/>' + shape('M13 129.500h4l-2-2.500z', '#c0412f'))}
    ${upright(88, 119, '<circle cx="88" cy="119" r="7" class="rose"/>' + shape('M88 110l1.800 7.200L97 119l-7.200 1.800L88 128l-1.800-7.200L79 119l7.200-1.800z', '#e8dcc0') + '<path class="thin" d="M88 110v18M79 119h18"/>')}
    <path class="way far" d="${trail(WAY_MISSIONS.map(at))}"/><path class="way" d="${trail(open.map(at))}"/>
    ${[...WAY_MISSIONS].reverse().map(place).join('')}
    ${over ? tug(72, 24) : boat ? tug(boat[0] + (boat[0] > 50 ? -20 : 25), boat[1] + 9) : ''}
  </svg>`;
};
