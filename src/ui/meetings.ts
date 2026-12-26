import type { CrewKind, FoeKind } from '../game/kinds';
import { FOES } from '../game/kinds';
import { crewPicture } from '../render/figures/crew';
import { foePicture } from '../render/figures/foes';
import type { Mood } from '../render/figures/figure';
import { sheet, viewOf, waves } from './film';
import { setting, type Look, type Place } from './places';
import { SHADE, shape } from './sketch';

/**
 * The first sight of a great creature: one picture between the talk and the battle, from behind the backs
 * of the crew. It comes up, shows what it can do, and waits.
 */

interface Meeting {
  text: string;
  sound: string;
  /** What it does when it shows itself, and how it is turned all the time. */
  show: Partial<Mood>;
  turn?: number;
}

const MEETINGS: Partial<Record<FoeKind, Meeting>> = {
  toll: { text: 'The bell got up.', sound: 'use-peal', show: { action: 'strike', k: 0.5 } },
  choir: { text: 'They stopped singing. Then all three turned round.', sound: 'use-hymn', show: { action: 'shoot', k: 0.5 } },
  undertow: { text: 'It opened its eyes. It took a while, there were six.', sound: 'use-surge', show: { action: 'strike', k: 0.5 } },
  auger: { text: 'Twenty years without a day off. And now this.', sound: 'rumble', show: { action: 'strike', k: 0.5 }, turn: 0 },
  wake: { text: 'It did not want them. It wanted its steel back.', sound: 'use-surge', show: { action: 'shoot', k: 0.5 } },
};

export const meetingOf = (kind: FoeKind): Meeting | undefined => MEETINGS[kind];

/** Paper around a creature, for claws and arms that are stretched out. */
const ROOM = 1.5;

const image = (kind: FoeKind, mood: Partial<Mood>, x: number, y: number, size: number, name: string): string =>
  `<image class="${name}" href="data:image/svg+xml,${encodeURIComponent(foePicture(kind, mood, ROOM))}" x="${x - (size * ROOM) / 2}" y="${y - (size * (ROOM + 1)) / 2}" width="${size * ROOM}" height="${size * ROOM}"/>`;

/** Two drawings of the same creature take turns: at rest, and what it does. */
const beast = (kind: FoeKind, x: number, y: number, size: number, after = 0, show = MEETINGS[kind]!.show): string => {
  const turned = MEETINGS[kind]!.turn === undefined ? {} : { turn: MEETINGS[kind]!.turn };
  return   `<ellipse cx="${x}" cy="${y - size * 0.1}" rx="${size * 0.4}" ry="${size * 0.05}" fill="#050a14" opacity=".45" class="soft"/><g class="looms" style="animation-delay:${after}s">${image(kind, turned, x, y, size, 'rests')}${image(kind, { ...show, ...turned }, x, y, size, 'shows')}</g>`;
};

const rings = (x: number, y: number): string => [0, 1, 2].map((i) => `<circle class="peal" cx="${x}" cy="${y}" r="16" style="animation-delay:${0.9 + i * 0.28}s"/>`).join('');

/** Whoever goes stands in front, seen from the back and dark against the creature. */
const backs = (crew: readonly CrewKind[], wide: boolean): string => {
  const places = wide ? [-14, 114, 3, 98] : [23, 78, 34, 67];
  return `<g class="backs">${crew.slice(0, 4).map((who, i) => sheet(crewPicture(who, { turn: i % 2 ? -0.5 : 0.5 }, true), places[i]!, (wide ? 111 : 117) - (i > 1 ? 4 : 0), i > 1 ? 1.5 : 1.9)).join('')}</g>`;
};

/** Something to stand on where the creature comes out of the water. */
const QUAY = `${shape('M-60 106H160V170H-60z', '#4a4f5c')}<path class="thin" d="M-60 111H160M-44 106v5M-20 106v5M6 106v5M30 106v5M56 106v5M80 106v5M106 106v5M130 106v5M-34 111l-6 30M-4 111l-4 30M22 111l-2 30M50 111v30M78 111l2 30M104 111l4 30M134 111l6 30"/>`;

export const meeting = (kind: FoeKind, where: Exclude<Place, 'cover'>, look: Look, crew: readonly CrewKind[], wide: boolean): string => {
  const [size, foot] = wide ? [50, 100] : [68, 104];
  // The one in the middle keeps her arms low, or her hands would be in the faces of the others.
  const creature = kind === 'choir'
    ? beast(kind, 50 - size * 0.36, foot - 9, size * 0.72, 0.2) + beast(kind, 50 + size * 0.36, foot - 9, size * 0.72, 0.35) + beast(kind, 50, foot, size * 0.9, 0, { action: 'shoot', k: 0.08 })
    : beast(kind, 50, foot, size);
  return `<svg viewBox="${viewOf(wide)}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${FOES[kind].name}">${SHADE}
    <g transform="translate(50 92) scale(1.3) translate(-50 -92)">${setting(where, look)}</g>
    ${kind === 'toll' || kind === 'choir' ? rings(50, foot - size * 0.5) : ''}${creature}
    ${kind === 'undertow' || kind === 'wake' ? waves(foot - size * 0.12, 2.6, '#122f42', 6, 1) + QUAY : ''}${backs(crew, wide)}</svg>`;
};
