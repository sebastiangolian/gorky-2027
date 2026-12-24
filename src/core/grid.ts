export interface Cell {
  x: number;
  y: number;
}

/** 0 up, 1 right, 2 down, 3 left. */
export type Dir = 0 | 1 | 2 | 3;

export const DIRS: readonly Dir[] = [0, 1, 2, 3];
const STEP: readonly Cell[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export const step = (cell: Cell, dir: Dir, times = 1): Cell => ({ x: cell.x + STEP[dir]!.x * times, y: cell.y + STEP[dir]!.y * times });
export const opposite = (dir: Dir): Dir => ((dir + 2) % 4) as Dir;
export const same = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;
export const walk = (a: Cell, b: Cell): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const spread = (a: Cell, b: Cell): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/** The main direction from one cell to another. */
export const towards = (from: Cell, to: Cell): Dir => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3;
  return dy > 0 ? 2 : 0;
};

/** The cells strictly between two cells, on the straight line that joins their centres. */
export const between = (a: Cell, b: Cell): Cell[] => {
  const steps = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 2;
  const cells: Cell[] = [];
  for (let i = 1; i < steps; i++) {
    const cell = { x: Math.round(a.x + ((b.x - a.x) * i) / steps), y: Math.round(a.y + ((b.y - a.y) * i) / steps) };
    if (!same(cell, a) && !same(cell, b) && !cells.some((seen) => same(seen, cell))) cells.push(cell);
  }
  return cells;
};
