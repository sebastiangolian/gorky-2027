/** Finds the place of a balloon: near whoever speaks, and as far as possible not in front of anybody else. */

interface Point { x: number; y: number }
export interface Box { left: number; top: number; right: number; bottom: number }
/** Somebody on the board. The weight says how much it matters to see them. */
export interface Seen extends Box {
  weight: number;
  /** What is being talked about, or what is about to strike: rather than lie on it the balloon goes away from whoever speaks. */
  must?: boolean;
}

export interface Spot {
  /** The middle of the balloon, and its edge on the side of the tail. */
  x: number;
  y: number;
  /** Where the tail begins, from the left edge. */
  tail: number;
  /** How far the end of the tail is to the side of its beginning, so that it goes past what is being talked about. */
  lean: number;
  /** It hangs under the feet, with the tail up. */
  under: boolean;
  /** How much of the others it hides, by weight. 0 is nothing. */
  hides: number;
  /** How far it is from whoever speaks, beyond its tail. */
  far: number;
}

/** The room that the tail takes. */
const TAIL = 10;

/** So much of what has to be seen may lie under a corner of the balloon. */
const CORNER = 0.12;
/** How far a balloon goes at a time to find a better place, away from whoever speaks. */
const STEP = 24;

export const spot = ({ w, h }: { w: number; h: number }, head: Point, feet: Point, room: Box, others: readonly Seen[]): Spot => {
  const half = w / 2;
  const reach = Math.max(0, half - 20);
  const best = (away: readonly number[]): Spot & { cost: number; hurts: boolean } => {
    let found: (Spot & { cost: number; hurts: boolean }) | undefined;
    for (const far of away) for (const under of [false, true]) {
      const at = under ? feet : head;
      const top = under ? at.y + far + TAIL : at.y - far - TAIL - h;
      for (const share of [0, -0.33, 0.33, -0.66, 0.66, -1, 1]) {
        const x = Math.max(room.left + half, Math.min(room.right - half, at.x + share * reach));
        let [hides, hurts] = [0, 0];
        for (const one of others) {
          const across = Math.min(x + half, one.right) - Math.max(x - half, one.left);
          const down = Math.min(top + h, one.bottom) - Math.max(top, one.top);
          if (across <= 0 || down <= 0) continue;
          const part = (across * down) / ((one.right - one.left) * (one.bottom - one.top));
          hides += one.weight * part;
          if (one.must && part > CORNER) hurts += 1;
        }
        // Off the board it would lie on what there is to read.
        const outside = top < room.top || top + h > room.bottom ? 60 : 0;
        // Above the head and in the middle is where one looks for it.
        const cost = hides + outside + hurts * 6 + Math.abs(share) * 0.1 + (under ? 0.2 : 0) + far * 0.015;
        if (!found || cost < found.cost) found = { x, y: at.y + (under ? far : -far), tail: Math.max(16, Math.min(w - 16, at.x - x + half)), lean: 0, under, hides, far, cost, hurts: hurts > 0 };
      }
    }
    return found!;
  };
  const near = best([0]);
  // It goes away from the speaker only for what has to be seen, and no farther than it must.
  const { cost: _, hurts: __, ...place } = near.hurts ? best(Array.from({ length: Math.ceil((room.bottom - room.top) / STEP) }, (___, i) => i * STEP)) : near;
  // What has to be seen may lie between the balloon and the speaker, and then the tail comes from the side.
  const behind = place.under ? undefined : others.find((one) => one.must && one.left < head.x && one.right > head.x && one.bottom > place.y - TAIL && one.top < head.y);
  if (!behind) return place;
  const [left, right] = [head.x - behind.left, behind.right - head.x].map((far) => far + TAIL) as [number, number];
  const lean = place.tail + right <= w - 16 && (right <= left || place.tail - left < 16) ? -right : place.tail - left >= 16 ? left : 0;
  return { ...place, tail: place.tail - lean, lean };
};
