/** Finds the place of a balloon: near whoever speaks, and as far as possible not in front of anybody else. */

interface Point { x: number; y: number }
export interface Box { left: number; top: number; right: number; bottom: number }
/** Somebody on the board. The weight says how much it matters to see them. */
export interface Seen extends Box { weight: number }

export interface Spot {
  /** The middle of the balloon, and its edge on the side of the tail. */
  x: number;
  y: number;
  /** Where the tail begins, from the left edge. */
  tail: number;
  /** It hangs under the feet, with the tail up. */
  under: boolean;
  /** How much of the others it hides, by weight. 0 is nothing. */
  hides: number;
}

/** The room that the tail takes. */
const TAIL = 10;

export const spot = ({ w, h }: { w: number; h: number }, head: Point, feet: Point, room: Box, others: readonly Seen[]): Spot => {
  const half = w / 2;
  const reach = Math.max(0, half - 20);
  let best: Spot | undefined;
  let least = Infinity;
  for (const under of [false, true]) {
    const at = under ? feet : head;
    const top = under ? at.y + TAIL : at.y - TAIL - h;
    for (const share of [0, -0.33, 0.33, -0.66, 0.66, -1, 1]) {
      const x = Math.max(room.left + half, Math.min(room.right - half, at.x + share * reach));
      const hides = others.reduce((sum, one) => {
        const across = Math.min(x + half, one.right) - Math.max(x - half, one.left);
        const down = Math.min(top + h, one.bottom) - Math.max(top, one.top);
        return across > 0 && down > 0 ? sum + (one.weight * across * down) / ((one.right - one.left) * (one.bottom - one.top)) : sum;
      }, 0);
      const outside = top < room.top || top + h > room.bottom ? 9 : 0;
      // Above the head and in the middle is where one looks for it.
      const cost = hides + outside + Math.abs(share) * 0.1 + (under ? 0.2 : 0);
      if (cost < least) {
        least = cost;
        best = { x, y: at.y, tail: Math.max(16, Math.min(w - 16, at.x - x + half)), under, hides };
      }
    }
  }
  return best!;
};
