import '../film.css';

/**
 * Short drawn films between the chapters: a few pictures that move, one tap each. A picture is cut to
 * fit the screen: whatever matters lies between 18 and 82 across and between 44 and 100 down, and the
 * scenery goes on from -60 to 160 for a phone on its side.
 */

export type FilmId = 'opening' | 'dawn' | 'ebb' | 'home';

interface Shot {
  picture: () => string;
  text: string;
  sound?: string;
}

const shape = (d: string, fill: string, more = ''): string => `<path d="${d}" fill="${fill}" ${more}/>`;
const box = (x: number, y: number, w: number, h: number, fill: string, more = ''): string => shape(`M${x} ${y}h${w}v${h}h${-w}z`, fill, more);

const sky = (top: string, low: string): string => `<defs><linearGradient id="sky" x2="0" y2="1"><stop offset=".2" stop-color="${top}"/><stop offset=".62" stop-color="${low}"/></linearGradient></defs><rect x="-60" y="-20" width="220" height="190" fill="url(#sky)" class="soft"/>`;
const stars = [[20, 30], [34, 44], [48, 22], [61, 38], [77, 28], [88, 52], [12, 58], [28, 62], [70, 58], [55, 12], [40, 6], [84, 10], [5, 20], [95, 34], [24, 14]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${0.35 + (i % 3) * 0.16}" class="star" style="animation-delay:${-i * 0.7}s"/>`).join('');
const cloud = (x: number, y: number, size: number, fill: string, slow = 60): string => `<g class="cloud" style="animation-duration:${slow}s">${`<g transform="translate(${x} ${y}) scale(${size})">${shape('M0 0q-7-1-4-5q1-5 6-3q2-6 8-3q7-2 6 4q5 3 0 7z', fill)}</g>`}</g>`;

/** One row of waves that never ends. */
const waves = (y: number, high: number, fill: string, seconds: number, phase = 0): string =>
  `<g class="waves" style="animation-duration:${seconds}s;animation-delay:${-phase}s"><path d="M-80 ${y}${`q5 ${-high} 10 0t10 0`.repeat(13)}V170H-80z" fill="${fill}"/><path class="foam" d="M-76 ${y + 2.6}${'q3-1.200 6 0m14 0'.repeat(13)}"/></g>`;

const lighthouse = (x: number, y: number, lit: 'on' | 'off' | 'dies' | 'wakes'): string => `
  <g transform="translate(${x} ${y})">
    ${lit === 'off' ? '' : `<g class="beam ${lit}"><defs><linearGradient id="far"><stop stop-color="#ffe6a4"/><stop offset="1" stop-color="#ffe6a4" stop-opacity="0"/></linearGradient><linearGradient id="near" href="#far" x1="1" x2="0"/></defs><g class="sweep"><path d="M0 -29L130 -52V-6z" fill="url(#far)"/></g><g class="sweep other"><path d="M0 -29L-130 -52V-6z" fill="url(#near)"/></g></g>`}
    ${shape('M-5 0L-3.400-24h6.800L5 0z', '#f0e9d8')}${shape('M-4.500-7h9l.45 6h-9.900zM-3.850-17h7.700l.4 6h-8.500z', '#c0412f', 'class="soft"')}${box(-1.200, -4.600, 2.4, 4.6, '#4a3226')}
    ${box(-4.600, -25.500, 9.2, 1.8, '#2b3942')}${box(-3, -32, 6, 6.5, '#2b3942')}<rect x="-2" y="-31" width="4" height="4.500" class="lens ${lit}"/>${shape('M-4-32h8L0-37.500z', '#c0412f')}
    ${lit === 'off' ? '' : `<circle cx="0" cy="-28.700" r="9" class="halo ${lit}"/>`}
  </g>`;

const house = (x: number, y: number, wall: string, roof: string, lit: string): string =>
  box(x, y - 5, 8, 5, wall) + shape(`M${x - 1} ${y - 5}l2-4h6l2 4z`, roof) + `<rect x="${x + 1.4}" y="${y - 3.8}" width="1.800" height="2" class="window ${lit}"/><rect x="${x + 4.8}" y="${y - 3.8}" width="1.800" height="2" class="window ${lit}"/>`;
const island = (y: number, light: Parameters<typeof lighthouse>[2], windows: string): string =>
  shape(`M8 ${y}q6-9 16-8q6-7 16-7l8-3h12l6 5q12 0 16 6q8 1 12 7z`, '#2f4f49') + shape(`M20 ${y - 5}q8-5 16-4M62 ${y - 8}q10 0 14 5`, 'none', 'class="thin"') + lighthouse(54, y - 16, light) + house(27, y - 8, '#b06a4c', '#3f6f78', windows) + house(38, y - 13, '#c7a678', '#9c4a3a', windows) + house(68, y - 6, '#7f9a98', '#7a5a78', windows);
const eyes = (x: number, y: number, size: number, after: number): string => `<g class="eyes" style="animation-delay:${after}s"><ellipse cx="${x}" cy="${y}" rx="${1.1 * size}" ry="${0.8 * size}"/><ellipse cx="${x + 3.6 * size}" cy="${y}" rx="${1.1 * size}" ry="${0.8 * size}"/><circle cx="${x + 0.2}" cy="${y}" r="${0.35 * size}" fill="#1a1220"/><circle cx="${x + 3.6 * size - 0.2}" cy="${y}" r="${0.35 * size}" fill="#1a1220"/></g>`;

type Who = 'mara' | 'rook' | 'juno' | 'hessel' | 'edda';
const LOOKS: Record<Who, { coat: string; skin: string; hat: string }> = {
  mara: { coat: '#f2b52a', skin: '#d49a70', hat: shape('M-3.200-13.200q.2-2.600 3.200-2.600t3.200 2.600z', '#22384a') + box(-3.500, -13.500, 7.6, 0.9, '#182833') + shape('M-2.900-12.600q-1.400 3 .2 5', '#3a231b') },
  rook: { coat: '#2f959c', skin: '#7a4c33', hat: shape('M-3-13q0-3.500 3-3.500t3 3.500z', '#4a5359') + shape('M-2.900-10.600q.4 3.600 2.900 3.600t2.900-3.600q-2.900 1.400-5.800 0z', '#17110e') },
  juno: { coat: '#e05a2f', skin: '#f0c09c', hat: shape('M-3.200-10.800q-.8-5 3.200-5t3.200 5q-1-2-2.600-2.200q-2 .8-3.800 2.200z', '#9c3018') },
  hessel: { coat: '#3d5590', skin: '#dcae8c', hat: shape('M-3-12.800q.3-3 3-3t3 3z', '#55657a') + shape('M-2.800-10.400q-.4 5 2.800 5.400q3.200-.4 2.800-5.400q-2.800 1.300-5.600 0z', '#e9e6dc') },
  edda: { coat: '#3f8a56', skin: '#e2ab88', hat: shape('M-3.300-10.400q-.6-5 3.300-5t3.300 5q-1.600-2.600-3.300-2.600t-3.300 2.600z', '#a9a4a0') + '<circle cx="0" cy="-16.200" r="1.500" fill="#a9a4a0"/>' },
};
/** Somebody of the crew, seen from the front. */
const person = (who: Who, x: number, y: number, size = 1, more = ''): string => {
  const { coat, skin, hat } = LOOKS[who];
  return `<g transform="translate(${x} ${y}) scale(${size})"><g class="nod" ${more}>${shape('M-2.800 0L-2.400-7h4.800L2.800 0z', coat)}<circle cx="0" cy="-10.400" r="3.100" fill="${skin}"/><g class="soft" fill="#15131a"><circle cx="-1.100" cy="-10.700" r=".45"/><circle cx="1.100" cy="-10.700" r=".45"/></g><path class="thin" d="M-.9-9.200q.9.700 1.800 0M-1.800-11.900l1.200-.2M.6-12.100l1.200.2"/>${hat}</g></g>`;
};

const tug = (x: number, y: number, size: number, crew: string): string => `
  <g transform="translate(${x} ${y}) scale(${size})"><g class="rock">
    ${[0, 1, 2, 3].map((i) => `<circle class="smoke" cx="-7" cy="-21" r="2.400" style="animation-delay:${-i * 1.1}s"/>`).join('')}
    ${crew}
    ${box(-9, -20, 4.4, 11, '#d9772e')}${box(-9.400, -21, 5.2, 2.6, '#343b40')}
    ${box(-3, -15, 12, 8, '#f0e8d6')}${box(-4, -16.500, 14, 2, '#2f6b74')}${[-1.4, 2, 5.4].map((dx) => `<rect x="${dx}" y="-13" width="2.400" height="2.600" class="window on"/>`).join('')}
    ${shape('M-19-8h38q3-1 5-3l-3 9q-1 3-4 3h-30q-4 0-5-3z', '#8f2f2a')}${shape('M-19-8h38q3-1 5-3l-.6 2q-2 2.200-4.400 2.400H-18.500z', '#e9dfc8')}
    ${[-13, -5, 3, 11].map((dx) => `<circle cx="${dx}" cy="-3" r="1.700" fill="#25282c"/><circle cx="${dx}" cy="-3" r=".7" fill="#8f2f2a"/>`).join('')}
  </g></g>`;

const arm = (x: number, y: number, side: 1 | -1, after: number): string => `<g class="arm" style="animation-delay:${after}s">${shape(`M${x} ${y}q${6 * side}-14 ${2 * side}-26q${-1 * side}-6 ${5 * side}-7q${-9 * side}-1 ${-10 * side} 8q${1 * side} 12 ${-6 * side} 25z`, '#274653')}${[8, 14, 20].map((up) => `<circle cx="${x + 0.6 * side}" cy="${y - up}" r=".9" fill="#dfe8e6"/>`).join('')}</g>`;

const rig = (x: number, y: number, state: string): string => `<g transform="translate(${x} ${y})" class="rig ${state}">
  ${[-14, -5, 5, 14].map((dx) => `<path class="steel" d="M${dx} 0v26M${dx} 2l${dx < 0 ? 8 : -8} 16"/>`).join('')}
  <path class="steel" d="M-10 -2l5-27 5 27M-8.500 -9h7M-7.200 -16h4.400M-9-6l6-7M-1-6l-6-7"/><g class="drill">${box(-5.600, -26, 1.2, 40, '#aab6bb')}</g>
  ${box(3, -10, 10, 8, '#b8622f')}${box(3, -7.500, 10, 3, '#e8dcc0')}${box(-17, -2, 34, 3, '#66777f')}<circle cx="-5" cy="-30" r="1.500" class="signal"/></g>`;

const gull = (x: number, y: number, after: number): string => `<path class="gull" style="animation-delay:${-after}s" d="M${x} ${y}q2-2.400 4 0q2-2.400 4 0"/>`;
const sun = '<circle cx="50" cy="72" r="13" class="sun"/>';
const statue = (who: Who, x: number, y: number, size: number, after: number): string => `${person(who, x, y, size)}<g transform="translate(${x} ${y}) scale(${size})" class="crust" style="animation-delay:${after}s">${shape('M-3.200 .3L-2.800-7l-1.200-3q.4-5.500 4-5.800t4 5.800L2.800-7 3.200.3z', '#e8eeea')}<path class="thin" d="M-1-15l1.500 3-2 3 2 4M2.800-9l-1.800 2"/></g>${[0, 1, 2, 3, 4].map((i) => `<rect class="flake" x="${x - 3 + i * 1.5}" y="${y - 8 * size}" width="1.300" height="1.300" fill="#f2f6f3" style="animation-delay:${after + i * 0.13}s"/>`).join('')}`;

const NIGHT = ['#0a1424', '#1f4152'] as const;
const MORNING = ['#3b5a7a', '#f0b27a'] as const;

const FILMS: Record<FilmId, readonly Shot[]> = {
  opening: [
    { text: 'For ninety years the light on Varn Skerry has turned every eleven seconds.', picture: () => sky(...NIGHT) + stars + cloud(20, 40, 1, '#20384c') + cloud(66, 30, 1.2, '#1c3346', 80) + waves(86, 1.6, '#17495a', 14) + island(92, 'on', 'on') + waves(93, 2, '#125062', 10, 2) + waves(101, 2.6, '#0e4152', 7) + waves(112, 3, '#0a3140', 5, 1) },
    { text: 'Four nights ago it stopped.', sound: 'snuffed', picture: () => sky(...NIGHT) + stars + cloud(20, 40, 1, '#20384c') + cloud(66, 30, 1.2, '#1c3346', 80) + waves(86, 1.6, '#17495a', 14) + island(92, 'dies', 'dies') + waves(93, 2, '#125062', 10, 2) + waves(101, 2.6, '#0e4152', 7) + waves(112, 3, '#0a3140', 5, 1) + '<rect x="-60" y="-20" width="220" height="190" class="night soft"/>' + eyes(22, 95, 1, 2.2) + eyes(66, 94, 1.1, 2.9) + eyes(41, 99, 1.5, 3.5) + eyes(73, 102, 1.3, 4) },
    { text: 'On the fifth, the salvage tug Petrel went to have a look.', picture: () => sky(...NIGHT) + stars + cloud(72, 46, 1.1, '#20384c') + `<g transform="translate(48 34) scale(.42)">${island(92, 'off', 'off')}</g>` + waves(76, 1.2, '#17495a', 15) + waves(84, 1.8, '#125062', 10, 2) + tug(47, 95, 1.05, person('mara', 14, -8, 0.95) + person('rook', -14, -8, 1)) + waves(96, 2.6, '#0e4152', 6) + waves(108, 3, '#0a3140', 4.5, 1) },
  ],
  dawn: [
    { text: 'Clean oil, a clean flame. The lens turned once, slowly, and then as if it had never stopped.', sound: 'lamp', picture: () => sky(...NIGHT) + stars + waves(86, 1.6, '#17495a', 14) + arm(36, 82, -1, 1.4) + arm(66, 84, 1, 1.9) + island(92, 'wakes', 'wakes') + arm(46, 92, -1, 2.3) + waves(93, 2, '#125062', 10, 2) + waves(101, 2.6, '#0e4152', 7) + waves(112, 3, '#0a3140', 5, 1) },
    { text: 'And in the streets of the town, somebody sneezed.', sound: 'shatter', picture: () => sky(...MORNING) + sun + cloud(24, 52, 1, '#c98a72') + waves(76, 1.2, '#4b8a94', 14) + shape('M-60 88q50-6 110-2t110 2v90H-60z', '#8d9a8c') + house(14, 88, '#c7a678', '#9c4a3a', 'on') + house(76, 88, '#7f9a98', '#3f6f78', 'on') + shape('M-60 98q60-4 220 0v80H-60z', '#707a77') + statue('edda', 33, 100, 1.5, 0.9) + statue('juno', 50, 103, 1.45, 1.5) + statue('hessel', 67, 100, 1.5, 2.1) },
  ],
  ebb: [
    { text: 'Three nights after the lamp was lit, the sea went out.', sound: 'flood', picture: () => sky('#24405c', '#8a7f86') + cloud(30, 40, 1.2, '#5d6680') + cloud(74, 50, 0.9, '#6b6f84', 70) + waves(82, 1.6, '#1f6a7a', 12) + waves(88, 2.2, '#1a5c6c', 8, 1) + waves(100, 2.6, '#175464', 6, 2) + `<g class="leaving">${shape('M-60 96q50-7 110-3t110 0v110H-60z', '#a38c63')}${shape('M-60 104q60-4 220 2v110H-60z', '#b39b6c')}</g>` + '<path class="ripple left" d="M20 112q4-2 8 0t8 0M52 108q4-2 8 0t8 0M66 118q4-2 8 0t8 0M30 122q4-2 8 0t8 0"/>' + `<g transform="translate(64 106) rotate(-14)">${shape('M-12-4h24l-4 7H-8z', '#3f7a80')}<path class="thin" d="M-9-1.500h18"/></g>` + lighthouse(28, 98, 'on') + '<g class="flap"><path d="M38 112q3-2.500 6 0q-3 2.500-6 0zM44 112l2.400-1.600v3.200z" fill="#d98a6a"/></g>' },
    { text: 'In the morning it had still not come back. And out there, on iron legs, something was running.', sound: 'rumble', picture: () => sky('#4b5f7a', '#d8b48c') + cloud(26, 42, 1, '#98899a') + waves(70, 1, '#3d7f8c', 16) + shape('M-60 74q50-4 110-2t110 0v100H-60z', '#b39b6c') + '<path class="ripple" d="M20 92q4-2 8 0t8 0M62 98q4-2 8 0t8 0M36 104q4-2 8 0t8 0"/><ellipse cx="30" cy="84" rx="8" ry="1.800" fill="#1d7384"/><ellipse cx="74" cy="90" rx="6" ry="1.500" fill="#1d7384"/>' + rig(53, 66, 'runs') },
  ],
  home: [
    { text: 'The drill stopped. For the first time in twenty years nobody on Varn Skerry could hear it, and everybody noticed.', sound: 'undo', picture: () => sky('#2b4766', '#9aa3a8') + cloud(28, 44, 1.1, '#6d7c90') + rig(53, 66, 'stops') + `<g class="rising">${waves(88, 1.8, '#2f8a96', 10)}${waves(95, 2.4, '#26798a', 7, 1)}${waves(104, 3, '#1d6678', 5)}</g>` },
    { text: 'The sea came home, and it was only water.', sound: 'splash', picture: () => sky(...MORNING) + sun + cloud(70, 48, 1, '#d99a7c') + gull(26, 60, 0) + gull(70, 66, 2) + gull(58, 54, 4) + waves(80, 1.4, '#4b9aa4', 14) + `<g transform="translate(48 38) scale(.42)">${island(100, 'on', 'on')}</g>` + waves(85, 1.8, '#3b8b98', 10, 2) + tug(47, 95, 1.05, person('mara', 15, -8, 0.95) + person('juno', 10, -8, 0.9) + person('rook', -13, -8, 1) + person('edda', -17.5, -7.6, 0.92) + person('hessel', 3, -16, 0.9)) + waves(97, 2.4, '#2c7a89', 6) + '<g class="leap"><path d="M72 104q4-3.500 8 0q-4 3.500-8 0zM80 104l3-2v4z" fill="#d98a6a"/></g>' + waves(108, 3, '#1f6677', 4.5, 1) },
  ],
};

export const film = (id: FilmId): readonly Shot[] => FILMS[id];

/** A lying phone sees less of the height and more of the sides. */
export const viewOf = (wide: boolean): string => (wide ? '-30 43 160 72' : '0 0 100 150');

export const frame = ({ picture }: Shot, wide: boolean): string => `<svg viewBox="${viewOf(wide)}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${picture()}</svg>`;
