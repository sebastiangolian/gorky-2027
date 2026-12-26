import type { Box } from './balloon';

/** A bar or a sign. The place is that of its upper left corner, from the middle of the cell. */
export interface Tag {
  w: number;
  h: number;
  /** Health lies across, everything else stands in a corner. */
  readonly bar: boolean;
  x: number;
  y: number;
  /** Which of the places it has. */
  spot?: number;
}

/** Whoever or whatever stands on the board, in pixels: the middle of its cell, and how far the cell goes from there. */
export interface Stand {
  x: number;
  y: number;
  across: number;
  deep: number;
  body: Box;
  face: Box | null;
  /** What the crew is about to lose gets its place before everything else. */
  first: boolean;
  tags: readonly Tag[];
}

const shared = (one: Box, two: Box): number => Math.max(0, Math.min(one.right, two.right) - Math.max(one.left, two.left)) * Math.max(0, Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top));

const area = ({ left, right, top, bottom }: Box): number => (right - left) * (bottom - top);
const onFace = (box: Box, face: Box): number => (shared(box, face) / Math.min(area(box), area(face))) * 5;
const away = ({ left, right, top, bottom }: Box, x: number, y: number): number => Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
/** Whose one would say that something is: of whoever is in front there, or else of the nearest. */
const whose = (stands: readonly Stand[], x: number, y: number): number => {
  let [best, least] = [-1, Infinity];
  for (const [i, { body }] of stands.entries()) {
    const far = away(body, x, y) || -body.bottom;
    if (far < least) [best, least] = [i, far];
  }
  return best;
};

/**
 * Finds a place for every bar and sign within the cell of its owner, so that nobody has to ask whose it is: not on
 * a face, not on another one, and as little as can be on somebody else. Wide is how wide the screen is. Whoever stays
 * keeps the places they have.
 */
export const arrange = (stands: readonly Stand[], wide: number, stays: (i: number) => boolean = () => false): void => {
  const taken: Box[] = [];
  const place = (i: number, tag: Tag): void => {
    const { x, y, across, deep, body, face } = stands[i]!;
    const [low, high] = [y + deep, Math.min(body.top, y - deep)];
    const rows = 9;
    let [least, best] = [Infinity, 0];
    for (let spot = 0; spot < rows * 2; spot++) {
      if (tag.bar && spot % 2) continue;
      const left = tag.bar ? x - tag.w / 2 : spot % 2 ? x + across - tag.w : x - across;
      const up = Math.floor(spot / 2) / (rows - 1);
      const box = { left, right: left + tag.w, top: low - tag.h - up * (low - tag.h - high), bottom: 0 };
      box.bottom = box.top + tag.h;
      const all = area(box);
      let cost = up * 0.35 + (spot % 2) * 0.05 + (shared(box, body) / all) * 0.8 + (face ? onFace(box, face) : 0) + (tag.spot === spot ? -0.25 : 0);
      if (box.left < 0 || box.right > wide) cost += 9;
      if (whose(stands, left + tag.w / 2, box.top + tag.h / 2) !== i) cost += 5;
      for (const [n, other] of stands.entries()) {
        if (n === i) continue;
        cost += (shared(box, other.body) / all) * 1.6 + (other.face ? onFace(box, other.face) : 0);
      }
      for (const other of taken) cost += (shared(box, other) / all) * 8;
      if (cost < least) [least, best] = [cost, spot], Object.assign(tag, { x: box.left - x, y: box.top - y });
    }
    tag.spot = best;
    take(x, y, tag);
  };
  const take = (x: number, y: number, tag: Tag): void => void taken.push({ left: x + tag.x, right: x + tag.x + tag.w, top: y + tag.y, bottom: y + tag.y + tag.h });
  for (const [i, { x, y, tags }] of stands.entries()) if (stays(i)) for (const tag of tags) take(x, y, tag);
  // Bars first: those have fewer places.
  for (const bar of [true, false]) {
    for (const first of [true, false]) for (const [i, one] of stands.entries()) if (one.first === first && !stays(i)) for (const tag of one.tags) if (tag.bar === bar) place(i, tag);
  }
};
