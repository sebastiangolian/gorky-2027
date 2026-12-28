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
  /** It may be left out where it would only add to a heap: then something this small says that there is more. */
  small?: { w: number; h: number };
  out?: boolean;
  /** Where a small pointer leads to, from the middle of the signs: only where they hardly touch whoever they are about, or could be those of a neighbour. */
  lead?: { x: number; y: number } | null;
}

/** A round sign with a tip that touches whoever it is about. It lies on top of everything, and all other signs keep out of its way. */
export interface Pin {
  /** How large it is from its middle to its edge, and how far the tip stands out. */
  r: number;
  tail: number;
  /** Its middle, from the middle of the cell, and which way the tip points: 0 is to the right, and a quarter turn is down. */
  x: number;
  y: number;
  angle: number;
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
  pin?: Pin;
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

const sizes = ({ ways, small, out }: Tag): Tag['ways'] => (out && small ? [small] : ways);
const boxOf = ({ x, y }: { x: number; y: number }, tag: Tag): Box => {
  const { w, h } = sizes(tag)[tag.way] ?? sizes(tag)[0]!;
  return { left: x + tag.x, right: x + tag.x + w, top: y + tag.y, bottom: y + tag.y + h };
};
/** The middle of somebody, a little below the face: this is what one looks at. */
const middle = ({ left, right, top, bottom }: Box): { x: number; y: number } => ({ x: (left + right) / 2, y: top + (bottom - top) * 0.55 });
/** Could signs at this place be about somebody else? They could if another one is about as near, or if they hang in the air between two. */
export const unclear = (stands: readonly Stand[], one: Stand, x: number, y: number): boolean => {
  const far = ({ body }: Stand): number => Math.hypot(x - middle(body).x, y - middle(body).y);
  const own = far(one);
  return stands.some((other) => other !== one && far(other) < own * 1.35 + 2) && (away(one.body, x, y) > 0 || stands.some((other) => other !== one && far(other) < own * 1.15 + 1));
};

/** What a sign may cost that can be left out: more than this, and it lies on somebody else, or nobody could say whose it is. */
const ENOUGH = 1.3;

/** From above first, then from the sides, and from below. */
const ANGLES = [90, 65, 115, 40, 140, 270, 295, 245, 15, 165, 320, 220].map((degrees) => (degrees * Math.PI) / 180);

/** The steps from the feet to the head, with a few more above it. */
const [ROWS, HEAD] = [13, 8];
/** From the left edge of the cell to the right one, and how far a sign stands over the edge, in half cells: where a face needs the room. */
const COLUMNS = [[0.5, 0], [0, 0], [1, 0], [0.25, 0], [0.75, 0], [0, -0.2], [1, 0.2], [0, -0.45], [1, 0.45], [0, -0.8], [1, 0.8]] as const;

/**
 * Finds a place for all signs in the cell of their owner, and rather on their body than beside it, so that nobody has to ask whose
 * they are: not on a face, not on other signs, and as little as can be on somebody else. Wide is how wide the screen is. Whoever
 * stays keeps the places they have.
 */
export const arrange = (stands: readonly Stand[], wide: number, stays: (i: number) => boolean = () => false, { top: ceiling, bottom: ground }: { top: number; bottom: number } = { top: -Infinity, bottom: Infinity }): void => {
  const taken: Box[] = [];
  /** Beside whoever it is about, where it hides least of the others. */
  const stick = (one: Stand, pin: Pin): void => {
    const { x, y, body } = one;
    const heart = middle(body);
    const [half, tall] = [(body.right - body.left) / 2, (body.bottom - body.top) / 2];
    let [least, best] = [Infinity, 0];
    for (const [spot, angle] of ANGLES.entries()) {
      const [ax, ay] = [-Math.cos(angle), -Math.sin(angle)];
      // The tip lies a little inside the outline.
      const reach = Math.min(half / Math.max(0.01, Math.abs(ax)), tall / Math.max(0.01, Math.abs(ay))) * 0.86 + pin.tail + pin.r;
      const [px, py] = [(body.left + body.right) / 2 + ax * reach, (body.top + body.bottom) / 2 + ay * reach];
      const box = { left: px - pin.r, right: px + pin.r, top: py - pin.r, bottom: py + pin.r };
      let cost = spot * 0.045 + (pin.spot === spot ? -0.25 : 0);
      if (box.left < 0 || box.right > wide || box.top < ceiling || box.bottom > ground) cost += 9;
      if (one.face) cost += onFace(box, one.face) / 10;
      for (const other of stands) if (other !== one) cost += (shared(box, other.body) / area(box)) * 1.6 + (other.face ? (shared(box, other.face) / area(other.face)) * 0.8 : 0);
      for (const other of taken) cost += (shared(box, other) / area(box)) * 30;
      if (cost < least) [least, best] = [cost, spot], Object.assign(pin, { x: px - x, y: py - y, angle: Math.atan2(heart.y - py, heart.x - px) });
    }
    pin.spot = best;
  };
  // At the upper right there is a skull on its edge.
  const hold = ({ x, y }: Stand, { r, x: px, y: py }: Pin): void => void taken.push({ left: x + px - r * 1.1, right: x + px + r * 1.25, top: y + py - r * 1.25, bottom: y + py + r * 1.1 });
  for (const kept of [true, false]) for (const [i, one] of stands.entries()) {
    if (!one.pin || (stays(i) && one.pin.spot !== undefined) !== kept) continue;
    if (!kept) stick(one, one.pin);
    hold(one, one.pin);
  }
  const place = (i: number, tag: Tag): number => {
    const { x, y, across, deep, body, face, tags } = stands[i]!;
    // Everything about one creature hangs together.
    const [near] = tags[0] === tag ? [] : [boxOf(stands[i]!, tags[0]!)];
    const [low, high] = [y + deep, Math.min(body.top, y - deep)];
    // Whoever is farther away than this has nothing to do with it.
    const by = stands.filter((other) => Math.abs(other.x - x) < (across + other.across) * 3 && Math.abs(other.y - y) < (deep + other.deep) * 4);
    const mine = by.indexOf(stands[i]!);
    const signs = taken.filter((other) => other.right > x - across * 5 && other.left < x + across * 5 && other.bottom > y - across * 7 && other.top < y + across * 5);
    let [least, best] = [Infinity, 0];
    for (const [way, { w, h }] of sizes(tag).entries()) for (let row = 0; row < ROWS; row++) for (const [column, [part, over]] of COLUMNS.entries()) {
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
      // In the air beside somebody it could be about anybody.
      const [cx, cy] = [left + w / 2, box.top + h / 2];
      const off = away(body, cx, cy);
      if (off > 0) cost += 0.4 + Math.min(1, off / across) * 1.5;
      if (near) cost += Math.min(1, Math.hypot(Math.max(near.left - box.right, box.left - near.right, 0), Math.max(near.top - box.bottom, box.top - near.bottom, 0)) / across) * 0.8;
      if (box.left < 0 || box.right > wide) cost += 9;
      if (cost >= least) continue;
      for (const [n, other] of by.entries()) if (n !== mine) cost += (shared(box, other.body) / all) * 1.6 + (other.face ? onFace(box, other.face) : 0);
      for (const other of signs) cost += (shared(box, other) / all) * 30;
      if (cost < least && whose(by, cx, cy) !== mine) cost += 5;
      if (cost < least && unclear(by, stands[i]!, cx, cy)) cost += 0.6;
      if (cost < least) [least, best] = [cost, spot], Object.assign(tag, { way, x: box.left - x, y: box.top - y });
    }
    tag.spot = best;
    return least;
  };
  /** Where it covers least, but on the body of its owner in any case: it is too small for a pointer. */
  const dot = (one: Stand, tag: Tag): void => {
    const { x, y, body, face } = one;
    const { w, h } = tag.small!;
    let least = Infinity;
    for (const down of [0.85, 0.6, 0.35]) for (const across of [0.5, 0.25, 0.75]) {
      const [left, top] = [body.left + (body.right - body.left) * across - w / 2, body.top + (body.bottom - body.top) * down - h / 2];
      const box = { left, right: left + w, top, bottom: top + h };
      const cost = taken.reduce((sum, other) => sum + shared(box, other), face ? shared(box, face) : 0) + (1 - down) * 0.1;
      if (cost < least) least = cost, Object.assign(tag, { out: true, way: 0, x: left - x, y: top - y });
    }
    delete tag.spot;
  };
  const take = (one: Stand, tag: Tag): void => void taken.push(boxOf(one, tag));
  for (const [i, one] of stands.entries()) if (stays(i)) for (const tag of one.tags) take(one, tag);
  for (const first of [true, false]) for (const [i, one] of stands.entries()) if (one.first === first && !stays(i)) for (const tag of one.tags) {
    if (tag.small) continue;
    place(i, tag);
    take(one, tag);
  }
  // Last those that can be left out, when it is known how much room there is.
  for (const [i, one] of stands.entries()) if (!stays(i)) for (const tag of one.tags) {
    if (!tag.small) continue;
    tag.out = false;
    const dear = place(i, tag) > ENOUGH;
    const { left, right, top, bottom } = boxOf(one, tag);
    if (dear || unclear(stands, one, (left + right) / 2, (top + bottom) / 2)) dot(one, tag);
    take(one, tag);
  }
  for (const one of stands) for (const tag of one.tags) {
    if (tag.out) {
      tag.lead = null;
      continue;
    }
    const box = boxOf(one, tag);
    const { left, right, top, bottom } = box;
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    const to = middle(one.body);
    const [dx, dy] = [to.x - x, to.y - y];
    const far = Math.hypot(dx, dy) || 1;
    // It stands out from under them far enough to be seen, and ends before the face.
    const edge = Math.min((right - left) / 2 / Math.max(0.01, Math.abs(dx / far)), (bottom - top) / 2 / Math.max(0.01, Math.abs(dy / far)));
    const long = edge + Math.min(16, Math.max(8, (far - edge) * 0.6));
    tag.lead = shared(box, one.body) < area(box) * 0.15 || unclear(stands, one, x, y) ? { x: (dx / far) * long, y: (dy / far) * long } : null;
  }
};
