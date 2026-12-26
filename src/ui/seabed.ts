import { isOpen, seaIsOut, type Campaign } from '../game/campaign';
import { EBB_ASIDE, EBB_MISSIONS, missionById, type Mission } from '../game/missions';
import { at, trail, upright, wave } from './island';
import { box, rods, SHADE, shape, strokes } from './sketch';

/** The chart of the second chapter: the bay without its water, from the lighthouse out to the rig. After the story the sea is back. */

const ribs = (x: number, y: number, size: number): string =>
  shape(`M${x} ${y}q${9 * size} ${5 * size} ${20 * size} 0l${-2.5 * size} ${4.5 * size}q${-7 * size} ${2.4 * size} ${-15 * size} 0z`, '#7a5138') +
  rods('rib', [3, 6.5, 10, 13.5, 17].map((dx) => `M${x + dx * size} ${y + 1.6 * size}q${-1.4 * size} ${-3.4 * size} 0 ${-7 * size}`).join(''));
const lamp = (x: number, y: number): string => shape(`M${x - 0.5} ${y}v-6h1v6z`, '#4a5359') + `<circle cx="${x}" cy="${y - 7.200}" r="1.500" class="lit"/>`;
const coral = (x: number, y: number, color: string): string => upright(x, y, rods('twig', `M${x} ${y}v-4M${x} ${y - 1.5}l-2.2-2.600M${x} ${y - 2}l2.200-2.200`, `stroke:${color}`));
const pool = (x: number, y: number, w: number, h: number): string => `<path class="pool" d="M${x - w} ${y}q${w * 0.1} ${-h * 1.1} ${w * 0.8} ${-h * 0.9}t${w * 0.9} ${h * 0.1}q${w * 0.5} ${h * 0.5} ${w * 0.1} ${h * 1.1}q${-w * 0.5} ${h * 0.9} ${-w * 1.1} ${h * 0.5}q${-w * 0.7} ${h * 0.2} ${-w * 0.7} ${-h * 0.8}z"/><path class="glint" d="M${x - w * 0.5} ${y - h * 0.35}q${w * 0.2} ${-h * 0.3} ${w * 0.5} ${-h * 0.2}M${x - w * 0.2} ${y + h * 0.25}q${w * 0.25} ${-h * 0.25} ${w * 0.55} 0"/>`;
export const ripples = (x: number, y: number): string => `<path class="ripple" d="M${x} ${y}q3-1.500 6 0t6 0M${x + 3} ${y + 2.6}q3-1.500 6 0"/>`;

const PLACES: Record<string, string> = {
  boy: '<g transform="translate(-34 12)">' + shape('M82 121q1-7 5-9t6 1 5 8z', '#4d5560') + shape('M88.600 111.500v-4.600h3.200v4.600z', '#e8e0cc') + '<path class="thin" d="M88.600 108.600h3.200M88.600 110.200h3.200"/><circle cx="90.200" cy="105.600" r="1.500" fill="#f0c3a0"/>' + shape('M88.300 104.900q1.900-2.200 3.800 0z', '#22384a') + '</g>',
  constance: shape('M-1 92q9 4 17-1l3-7-22 1z', '#3f7a5a') + shape('M-3 85.300l22-1.300-.7 2-21 1.300z', '#f0e9d8', 'class="soft"') + rods('rib', 'M7 85l3-15M9 74l7 4'),
  shift: box(83.500, 71.500, 14, 7.5, '#b8622f') + box(82.500, 70, 16, 2, '#4a5359') + [85.500, 89, 92.500].map((x) => `<rect x="${x}" y="74" width="2.200" height="2.400" class="lit"/>`).join(''),
  ebb: shape('M12 150l1.200-15h4.600l1.200 15z', '#f0e9d8') + shape('M12.700 141.500h5.600l.35 4h-6.300z', '#c0412f', 'class="soft"') + box(12.700, 131, 5.6, 4, '#2b3942') + '<rect x="13.900" y="131.800" width="3.200" height="2.400" class="lit"/>' + shape('M11.700 131h7.600l-3.800-4.200z', '#c0412f'),
  wrecks: ribs(74, 111, 1) + ribs(80, 97, 0.8) + ribs(48, 113, 0.75),
  channel: lamp(17, 80) + lamp(42, 78) + lamp(16, 96) + lamp(45, 94),
  legs: [73, 79, 85, 91].map((x) => rods('steel', `M${x} 66v-13M${x} 64l6-9`)).join('') + shape('M70 53h25v-3H70z', '#66777f') + shape('M76 50v-5h8v5z', '#b8622f') + '<rect x="78.600" y="46.400" width="2.800" height="2" class="lit"/>',
  tide: rods('steel', 'M20 47V27M26 47V27M20 43h6M20 39h6M20 35h6M20 31h6') + shape('M14 27h18v-3H14z', '#66777f'),
  nine: rods('steel', 'M72 24l5-24 5 24M74 16h6M75.500 9h3M73 20l7-8M81 20l-6-8') + shape('M84 24v-9h10v9z', '#b8622f') + shape('M84 20.500v-3h10v3z', '#e8dcc0', 'class="soft"') + '<circle cx="88.800" cy="18.300" r=".9" fill="none"/><path d="M89.700 18.300v1.600" fill="none"/>' + shape('M66 27h32v-3H66z', '#66777f') + rods('steel', 'M69 27v7M80 27v7M95 27v7') + '<circle cx="77" cy="-1" r="1.400" class="lit"/>',
};

/** What lies on the ground is under water again, and what stands on legs is not. */
const SUNK = ['wrecks', 'boy', 'constance'];
const fish = (x: number, y: number, after: number): string => `<g class="fish" style="animation-delay:${-after}s">${upright(x, y, `<path d="M${x} ${y}q3-2.600 6 0l2-1.600v3.200l-2-1.600q-3 2.600-6 0z" fill="#e09a4e"/>`)}</g>`;
export const tug = (x: number, y: number): string => `<g class="bob">${upright(x, y, shape(`M${x - 8} ${y - 3}h14q1.600 0 3-1.600l-1.600 5.400q-.6 1.600-2 1.600h-11.400q-1.600 0-2-2z`, '#8f2f2a') + box(x - 3, y - 8, 6, 5, '#f0e8d6') + box(x - 3.6, y - 9, 7.2, 1.2, '#2f6b74') + box(x - 6.4, y - 9.5, 2, 6.5, '#d9772e') + `<rect x="${x - 1.6}" y="${y - 6.6}" width="3" height="1.800" class="lit"/>`)}<path class="foam" d="M${x - 11} ${y + 3}q4 2 9 .6t11 .2"/></g>`;

/** How far down the chart the sea has come, by the number of missions of the story that have been won while it was out: first a line far away, in the end under the legs of the rig. The first step is the biggest, or nobody would see that it has moved at all. */
const FRONTS = [1, 13, 18, 23, 28] as const;
/** The sea that stands out there like a wall, with foam along its foot. Where it was before, the sand is still dark. */
const front = (y: number): string => `<path class="wall" d="M-3 ${y + 1}V-4q8 5 16 0t16 0 16 0 16 0 16 0 16 0 13 0V${y}q-12 4-26 1t-26 2-28-2-26 0z"/>
  <path class="foam" d="M-1 ${y - 3.5}q12 4.500 25 .5t27 2 26-2 24 1"/>${y > 10 ? [[12, 5], [46, 4], [30, y - 7], [70, y - 9], [88, 5]].map(([x, up]) => wave(x!, up!)).join('') : ''}`;

export const seabed = (campaign: Campaign): string => {
  const over = campaign.stars.nine !== undefined;
  // It comes home one mission before the end.
  const back = !seaIsOut(campaign);
  const near = FRONTS[Math.min(FRONTS.length - 1, EBB_MISSIONS.filter(({ id }) => campaign.stars[id] !== undefined).length)]!;
  const open = EBB_MISSIONS.filter((mission) => isOpen(campaign, mission));
  const aside = EBB_ASIDE.filter((mission) => isOpen(campaign, mission));
  const all = [...EBB_MISSIONS, ...EBB_ASIDE].sort((one, two) => one.spot[1] - two.spot[1]);
  const place = (mission: Mission): string => `<g class="place ${isOpen(campaign, mission) ? '' : 'far'}">${upright(...at(mission), PLACES[mission.id] ?? '')}</g>`;
  return `<svg viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true" class="${over ? 'over' : ''}">${SHADE}
    <path class="sand" d="M-3 -4H103V146q-14 5-30 3t-30 1-26-1-20 0z"/>
    ${strokes([0, 18, 96, 124], 130, [4.4, 0.7], 'stroke:#6e5a34;stroke-opacity:.4;stroke-width:1.2')}${strokes([0, 18, 96, 124], 80, [3.6, -0.4], 'stroke:#fff3cf;stroke-opacity:.26;stroke-width:1.5', 2)}
    ${[[4, 118], [40, 128], [66, 134], [50, 70], [6, 60], [48, 52], [80, 76], [38, 20], [6, 36], [54, 90]].map(([x, y]) => ripples(x!, y!)).join('')}
    ${back ? '' : pool(58, 124, 8, 3) + pool(22, 113, 6, 2.6) + pool(56, 79, 7, 2.6) + pool(52, 40, 8, 3) + pool(88, 122, 6, 2.4) + pool(8, 72, 5, 2)}
    ${[[62, 119, '#d9705a'], [26, 104, '#e09a4e'], [92, 86, '#b65a86'], [47, 61, '#d9705a'], [10, 52, '#b65a86'], [90, 136, '#e09a4e']].map(([x, y, color]) => coral(x as number, y as number, color as string)).join('')}
    ${back
      ? `${all.filter(({ id }) => SUNK.includes(id)).map(place).join('')}<path class="shallow" d="M-3-4H103V128q-16 6-32 2t-32 1-24-2-18 1z"/><path class="foam" d="M-3 130q8 1.500 18-1t24 2 32-1 32-2"/>${[[8, 14], [40, 8], [60, 46], [4, 48], [34, 60], [58, 66], [4, 66], [30, 104], [62, 122], [2, 118]].map(([x, y]) => wave(x!, y!)).join('')}${fish(34, 90, 0)}${fish(60, 58, 2)}${fish(84, 112, 4)}${over ? tug(47, 118) : ''}`
      : front(near)}
    ${all.filter(({ id }) => !back || !SUNK.includes(id)).map(place).join('')}
    <path class="way far" d="${trail(EBB_MISSIONS.map(at))}"/><path class="way" d="${trail(open.map(at))}"/>
    <path class="way aside" d="${aside.map((mission) => trail([at(missionById(mission.opens!)!), at(mission)])).join('')}"/>
  </svg>`;
};
