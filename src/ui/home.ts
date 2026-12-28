import type { Thing } from '../game/home';
import type { CrewKind } from '../game/kinds';
import { person } from './film';
import { box, shape } from './sketch';

/** What the crew puts into the boat house, one thing after another, and who comes in for it. */
type Id = Thing['id'];

const line = (d: string): string => `<path class="thin" d="${d}"/>`;
const LANTERNS = [['#e2574a', 12], ['#ffbe5c', 27], ['#5fb3a1', 42], ['#e88fb0', 57], ['#7fb6e6', 72], ['#f3ead4', 87]] as const;

const CHAIR = shape('M27.500 100V80q0-7 8.500-7t8.500 7v20z', '#7c4256');

/** The things themselves. A lying phone shows the room only from 43 down, so what hangs on the wall hangs lower there. */
const DRAWN: Record<Id, (wide: boolean) => string> = {
  rug: () => '<ellipse cx="50" cy="106.500" rx="37" ry="5.600" fill="#8f3f3a"/><ellipse cx="50" cy="106.500" rx="31" ry="4.200" fill="none" stroke="#e0b04a" stroke-width="1"/><ellipse cx="50" cy="106.500" rx="19" ry="2.300" fill="#c4704f" class="thin"/>',
  lanterns: (wide) => {
    const top = wide ? 45 : 17;
    const at = (x: number): number => top + 9 * (x / 100) * (1 - x / 100) * 4;
    return `<path d="M-2 ${top}Q50 ${top + 18} 102 ${top}" fill="none" stroke-width=".700"/>` + LANTERNS.map(([fill, x]) => `<g class="kelp" style="animation-delay:${-x / 11}s"><circle cx="${x}" cy="${at(x) + 4.6}" r="7" class="halo"/>${shape(`M${x - 3.3} ${at(x) + 4.6}q0-3.600 3.300-3.600t3.300 3.600q0 3.600-3.300 3.600t-3.300-3.600z`, fill)}${line(`M${x} ${at(x)}v1M${x - 1.5} ${at(x) + 1.3}q-1.200 3.300 0 6.600M${x + 1.5} ${at(x) + 1.3}q1.200 3.300 0 6.600`)}</g>`).join('');
  },
  photo: (wide) => {
    const y = wide ? 58.5 : 33;
    const heads = [['#2d4d6e', '#d99a72', 21], ['#39424a', '#8a5a3c', 24.2], ['#d9582e', '#eab38f', 27.4], ['#4a6a80', '#e6c2a4', 30.6], ['#cfd6d8', '#e2b698', 33.8]] as const;
    // Between the pipe of the stove and the frame of the window.
    return `<g transform="translate(${wide ? 14 : -1.7} 0)">` + box(17, y, 20.6, 13, '#b98a3c') + box(18.7, y + 1.7, 17.2, 9.6, '#e8dcc0') + `<g stroke-width=".450">${heads.map(([hat, skin, x], i) => `<path d="M${x - 1.7} ${y + 11.3}q0-3.400 1.700-3.400t1.700 3.400z" fill="${['#f0b429', '#2f8a8f', '#d9582e', '#3a5a9a', '#4f8a5a'][i]}"/><circle cx="${x}" cy="${y + 6.6}" r="1.500" fill="${skin}"/><path d="M${x - 1.6} ${y + 6.4}q0-2.200 1.600-2.200t1.600 2.200z" fill="${hat}"/>`).join('')}</g></g>`;
  },
  chair: () => CHAIR + shape('M24 101V90.500q0-3 3-3t3 3V94h12v-3.500q0-3 3-3t3 3V101z', '#a85a6c') + line('M30 94h12') + box(25, 101, 2.6, 2, '#4a3220') + box(44.4, 101, 2.6, 2, '#4a3220'),
  gramophone: () => '<g transform="translate(-12.500 0)">' + box(79.5, 69.5, 12, 6.5, '#8a5a34') + line('M81 73h9') + '<ellipse cx="85.500" cy="69.300" rx="5.200" ry="1.300" fill="#25282c"/>' + shape('M88 69q2-7-3-10.500L74.500 51q-4.500 7-1.500 12.500 5.500 3 12 1.500z', '#e0b04a') + '<ellipse cx="73.300" cy="57.300" rx="2.600" ry="6.900" transform="rotate(-10 73.300 57.300)" fill="#a8752c"/>' + [0, 1, 2].map((i) => `<g class="note" style="animation-delay:${-i * 1.3}s"><path d="M${66 - i * 3} ${50 + i * 2}v-6l3.600-1v6" fill="none" stroke-width=".900"/><circle cx="${65 - i * 3}" cy="${50 + i * 2}" r="1.300" fill="#0b1016"/><circle cx="${68.6 - i * 3}" cy="${49 + i * 2}" r="1.300" fill="#0b1016"/></g>`).join('') + '</g>',
  cat: () => `<g transform="translate(28 45) scale(.580)"><g class="nod">${shape('M49 106q-2.500-7.500 6-8 8.500.200 8.500 5.500 0 2.500-2.800 2.500z', '#d98b3c')}<path d="M62.500 104.500q4.500.500 3.600-3.200-.700-2-2.300-1" fill="none" stroke="#0b1016" stroke-width="2.800"/><path d="M62.500 104.500q4.500.500 3.600-3.200-.700-2-2.300-1" fill="none" stroke="#d98b3c" stroke-width="1.500"/>${shape('M45.600 104.500q-1.400-3.600.1-7.300l2.200 1.700h2.800l2.200-1.700q1.500 3.700.1 7.300-3.700 2.500-7.400 0z', '#e8a04e')}${line('M47.200 102q.800.800 1.600 0M50 102q.800.800 1.600 0M49 103.500h.8M55 99l.8 2.400M58 99.200l.4 2.300M44 102.800l-2.200-.4M54.700 102.800l2.200-.4')}</g></g>`,
};

/** Where whoever came in for it stands. One of them sits. */
const PLACE: Partial<Record<Id, readonly [Parameters<typeof person>[0], number, number]>> = { photo: ['mara', 22, 103], lanterns: ['juno', 67, 101], gramophone: ['rook', 78, 103], cat: ['edda', 56, 102.5] };
const SIZE = 1.6;

/** Where the two who talk stand: beside the fire, in the part of the room that a narrow phone shows. In the armchair only Hessel sits. */
export const TALKERS: readonly (readonly [number, number])[] = [[30, 105], [52, 105]];

/** While two of them talk, they are the people in the room. */
export const furniture = (things: readonly string[], wide: boolean, talking: readonly CrewKind[] = []): string => {
  const has = (id: Id): boolean => things.includes(id);
  const draw = (ids: readonly Id[]): string => ids.filter(has).map((id) => DRAWN[id](wide)).join('');
  const sits = has('chair') && (talking.length === 0 || talking.includes('hessel'));
  const chair = has('chair') ? CHAIR + (sits ? person('hessel', 36, 104.5, SIZE) : '') + DRAWN.chair(wide).slice(CHAIR.length) : '';
  const people = talking.length > 0
    // Whoever has the armchair needs no other place.
    ? talking.filter((who) => !(sits && who === 'hessel')).map((who, i) => person(who, ...TALKERS[sits ? 1 : i]!, SIZE)).join('')
    : (Object.keys(PLACE) as Id[]).filter(has).map((id) => person(...PLACE[id]!, SIZE)).join('');
  return draw(['lanterns', 'photo', 'gramophone', 'rug']) + chair + people + draw(['cat']);
};

const TIN = shape('M43 98h22v8.500H43z', '#c4553f') + shape('M42 94.500h24v4H42z', '#e0b04a') + line('M47 102.500h14') + '<circle cx="54" cy="93.500" r="1.300" fill="#e0b04a"/>';

/** One thing by itself, for the list. Nobody is told what comes with the biscuits. */
export const thing = (id: Id, has: boolean): string => {
  const views: Record<Id, string> = { rug: '10 92 80 29', lanterns: '6 14 42 24', photo: '12 30 27 19', chair: '20 72 32 33', gramophone: '53 47 28 31', cat: '51 99 17 9' };
  if (id === 'cat' && !has) return `<svg class="thing" viewBox="38 90 32 18" stroke="#0b1016" stroke-width="1.100" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${TIN}</svg>`;
  return `<svg class="thing" viewBox="${views[id]}" stroke="#0b1016" stroke-width="1.100" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${DRAWN[id](false).replace(/<circle[^>]*class="halo"\/>/g, '').replace(/<g class="note".*?<\/g>/g, '')}</svg>`;
};
