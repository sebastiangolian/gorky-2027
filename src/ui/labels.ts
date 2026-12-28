import type { Box } from './balloon';

/** Signs that stay together, in a row or one above the other. The place is that of the upper left corner, from the middle of the cell. */
export interface Tag {
  /** Side by side, and as a column. */
  ways: readonly { w: number; h: number }[];
  /** Which of the two it is. */
  way: number;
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
const onFace = (box: Box, face: Box): number => (shared(box, face) / Math.min(area(box), area(face))) * 40;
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

/** The steps from the feet to the head, with a few more above it. */
const [ROWS, HEAD] = [13, 8];
/** From the left edge of the cell to the right one, and how far a sign stands over the edge, in half cells: where a face needs the room. */
const COLUMNS = [[0.5, 0], [0, 0], [1, 0], [0.25, 0], [0.75, 0], [0, -0.2], [1, 0.2], [0, -0.45], [1, 0.45], [0, -0.8], [1, 0.8]] as const;

/**
 * Finds a place for all signs in the cell of their owner, and rather on their body than beside it, so that nobody has to ask whose
 * they are: not on a face, not on other signs, and as little as can be on somebody else. Wide is how wide the screen is. Whoever
 * stays keeps the places they have.
 */
export const arrange = (stands: readonly Stand[], wide: number, stays: (i: number) => boolean = () => false): void => {
  const taken: Box[] = [];
  const place = (i: number, tag: Tag): void => {
    const { x, y, across, deep, body, face } = stands[i]!;
    const [low, high] = [y + deep, Math.min(body.top, y - deep)];
    // Whoever is farther away than this has nothing to do with it.
    const by = stands.filter((other) => Math.abs(other.x - x) < (across + other.across) * 3 && Math.abs(other.y - y) < (deep + other.deep) * 4);
    const mine = by.indexOf(stands[i]!);
    const signs = taken.filter((other) => other.right > x - across * 5 && other.left < x + across * 5 && other.bottom > y - across * 7 && other.top < y + across * 5);
    let [least, best] = [Infinity, 0];
    for (const [way, { w, h }] of tag.ways.entries()) for (let row = 0; row < ROWS; row++) for (const [column, [part, over]] of COLUMNS.entries()) {
      const spot = (way * ROWS + row) * COLUMNS.length + column;
      const up = row / HEAD;
      let cost = up * 0.35 + way * 0.1 + Math.abs(over) * 0.8 + (tag.spot === spot ? -0.25 : 0);
      // Everything below only makes it worse.
      if (cost >= least) continue;
      const left = x - across + part * (across * 2 - w) + over * across;
      const box = { left, right: left + w, top: low - h - up * (low - h - high), bottom: 0 };
      box.bottom = box.top + h;
      const all = area(box);
      cost += (1 - shared(box, body) / all) * 0.3 + (face ? onFace(box, face) : 0);
      if (box.left < 0 || box.right > wide) cost += 9;
      if (cost >= least) continue;
      for (const [n, other] of by.entries()) if (n !== mine) cost += (shared(box, other.body) / all) * 1.6 + (other.face ? onFace(box, other.face) : 0);
      for (const other of signs) cost += (shared(box, other) / all) * 30;
      if (cost < least && whose(by, left + w / 2, box.top + h / 2) !== mine) cost += 5;
      if (cost < least) [least, best] = [cost, spot], Object.assign(tag, { way, x: box.left - x, y: box.top - y });
    }
    tag.spot = best;
    take(x, y, tag);
  };
  const take = (x: number, y: number, tag: Tag): void => {
    const { w, h } = tag.ways[tag.way]!;
    taken.push({ left: x + tag.x, right: x + tag.x + w, top: y + tag.y, bottom: y + tag.y + h });
  };
  for (const [i, { x, y, tags }] of stands.entries()) if (stays(i)) for (const tag of tags) take(x, y, tag);
  for (const first of [true, false]) for (const [i, one] of stands.entries()) if (one.first === first && !stays(i)) for (const tag of one.tags) place(i, tag);
};
