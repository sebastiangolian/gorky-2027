import { Group } from 'three';
import type { Cell } from '../core/grid';
import { f, s } from '../ui/drawn';
import { Puppet, type Parts } from './figures/puppet';

/** One tongue of fire, from the ground up. */
const tongue = (outer: string, inner: string): string =>
  s('M0 4C-30 4 -40 -18 -30 -42C-24 -58 -10 -64 -8 -92C12 -80 16 -62 18 -52C24 -56 26 -62 26 -70C40 -48 42 -24 32 -8C26 2 14 4 0 4z', outer, 3) + f('M2 0C-14 0 -20 -14 -14 -28C-10 -38 -2 -42 0 -56C12 -46 20 -30 18 -16C16 -4 10 0 2 0z', inner);

const parts = (): Parts => ({
  back: { box: [-44, -100, 90, 108], draw: tongue('#e8552d', '#ff9a3c') },
  front: { box: [-44, -100, 90, 108], draw: tongue('#ff8a32', '#ffe27a') },
});

/** Lying low: how far forward in its cell, and how much of its width and height is left. What is drawn on the ground in the middle of the cell is free then. */
const LOW = { ahead: 0.15, wide: 0.96, high: 0.55 };

interface Fire extends Cell {
  puppet: Puppet;
  /** 0 as it burns, 1 when it lies low. */
  low: number;
}

/** Fire on the board: drawn flames that lick upwards, one group for each burning cell. */
export class Flames {
  readonly root = new Group();
  private readonly burning = new Map<string, Fire>();
  private lows: ReadonlySet<string> = new Set();

  set(cells: readonly Cell[]): void {
    const names = new Set(cells.map(({ x, y }) => `${x} ${y}`));
    for (const [name, { puppet }] of this.burning) {
      if (names.has(name)) continue;
      this.root.remove(puppet.root);
      puppet.dispose();
      this.burning.delete(name);
    }
    for (const { x, y } of cells) {
      if (this.burning.has(`${x} ${y}`)) continue;
      const puppet = new Puppet('fire', parts, 1.12, 0.3, 0.3);
      this.root.add(puppet.root);
      this.burning.set(`${x} ${y}`, { x, y, puppet, low: 0 });
    }
  }

  /** In these cells the ground has something to say that nobody may miss: the fire makes room for it. */
  duck(cells: readonly Cell[]): void {
    this.lows = new Set(cells.map(({ x, y }) => `${x} ${y}`));
  }

  /** `share`: how much of the way down or up it goes now. */
  update(time: number, front: number, share: number): void {
    for (const [name, fire] of this.burning) {
      const { x, y, puppet } = fire;
      fire.low += ((this.lows.has(name) ? 1 : 0) - fire.low) * share;
      const { low } = fire;
      puppet.root.position.set(x + Math.sin(front) * LOW.ahead * low, 0, y + Math.cos(front) * LOW.ahead * low);
      puppet.root.rotation.y = front;
      const [wide, high] = [1 - (1 - LOW.wide) * low, 1 - (1 - LOW.high) * low];
      const lick = (i: number): number => Math.sin(time * (7 + i * 1.7) + x * 2.3 + y * 1.1 + i * 2) * 0.5 + Math.sin(time * (12 - i) + i) * 0.25;
      ([['back', -46, 10, 0.86], ['back', 44, 10, 0.96], ['front', -4, 6, 1.1], ['front', -62, 2, 0.6], ['front', 58, 2, 0.66]] as const).forEach(([part, at, up, size], i) =>
        puppet.put(part, at * wide, up * high, lick(i) * 0.1, 1, (i % 2 ? -1 : 1) * size * wide * (1 - lick(i) * 0.06), size * high * (1 + lick(i) * 0.2)));
      puppet.show();
    }
  }

  dispose(): void {
    this.set([]);
  }
}
