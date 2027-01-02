import { DoubleSide, Group, Mesh, MeshBasicMaterial, Path, RingGeometry, Shape, ShapeGeometry } from 'three';
import { cellOf } from '../game/board';
import type { Battle } from '../game/state';
import type { Marks, Pushed } from './board';

interface Look {
  /** Where it begins and ends, from the middle of the first cell and of the last one. */
  start: number;
  end: number;
  thin: number;
  wide: number;
  /** The shaft is a row of dashes: this turns on the way. */
  dashed?: boolean;
  /** The shaft goes up and down like water. */
  wavy?: boolean;
}

/** What an attack does goes from body to body. The arrows of a tilting deck are shorter, so that those in one row stay apart. */
const LOOKS: Record<'thrown' | 'slides' | 'rolls' | 'swept', Look> = {
  thrown: { start: 0.16, end: 0.1, thin: 0.12, wide: 0.33 },
  slides: { start: 0.3, end: -0.08, thin: 0.085, wide: 0.25 },
  rolls: { start: 0.3, end: 0.02, thin: 0.1, wide: 0.34, dashed: true },
  swept: { start: 0.16, end: 0.1, thin: 0.09, wide: 0.33, wavy: true },
};

/** An arrow along x, as wide as it has to be to be seen on both sides of whoever stands on it. */
const outline = (long: number, more: number, { start, end, thin, wide, dashed, wavy }: Look): ShapeGeometry => {
  const from = start - more;
  const neck = Math.max(start + 0.08, long + end - 0.4) - more * 0.6;
  const [half, wing] = [thin + more, wide + more * 1.7];
  const head = new Shape().moveTo(neck, -wing).lineTo(long + end + more * 1.5, 0).lineTo(neck, wing).closePath() as Shape;
  const bar = (a: number, b: number): Shape => new Shape().moveTo(a, -half).lineTo(b, -half).lineTo(b, half).lineTo(a, half).closePath() as Shape;
  const parts = [head];
  if (wavy) {
    // Whole waves, so that it runs straight into the head.
    const [length, steps] = [neck + 0.04 - start, 24];
    const waves = Math.max(1, Math.round(length / 0.42));
    const edge = (side: number): [number, number][] => Array.from({ length: steps + 1 }, (_, i) => [start + (length * i) / steps + (i === 0 ? -more : 0), Math.sin((i / steps) * waves * 2 * Math.PI) * 0.085 + side * half * (i === 0 ? 0.8 : 1)]);
    const [first, ...rest] = [...edge(1), ...edge(-1).reverse()];
    parts.push(rest.reduce<Shape>((shape, [x, y]) => shape.lineTo(x, y) as Shape, new Shape().moveTo(...first!) as Shape).closePath() as Shape);
  } else if (!dashed) parts.push(bar(from, neck));
  else for (let x = neck - 0.08; x > start + 0.1; x -= 0.42) parts.push(bar(Math.max(from, x - 0.24 - more), x + more));
  return new ShapeGeometry(parts).rotateX(-Math.PI / 2);
};
const paint = (color: number, opacity = 1): MeshBasicMaterial => new MeshBasicMaterial({ color, opacity, transparent: true, side: DoubleSide, depthTest: false, toneMapped: false });

/** Drawn arrows on the ground: where an attack will push or drag things, and where a tilting deck takes them. */
export class Arrows {
  readonly root = new Group();
  private readonly skin = paint(0xffc24a);
  private readonly crash = paint(0xff6a4a);
  private readonly deck = paint(0xf3ead2);
  /** The colour of the waves on the row that goes under. */
  private readonly water = paint(0x8fe6ff);
  private readonly ink = paint(0x17121a);
  private readonly pale = [0x17121a, 0xff6a4a, 0xf3ead2, 0xffc24a, 0x8fe6ff].map((color) => paint(color, 0.38));

  set(pushed: readonly Pushed[]): void {
    for (const child of [...this.root.children]) {
      this.root.remove(child);
      (child as Mesh).geometry.dispose();
    }
    for (const { from, to, crash, slides, swept, faint } of pushed) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      // Into something: the arrow ends at its edge.
      const long = Math.hypot(dx, dy) - (crash ? 0.42 : 0);
      const skins = [this.ink, this.crash, this.deck, this.skin, this.water];
      for (const [kind, more] of [[0, 0.045], [swept ? 4 : crash ? 1 : slides ? 2 : 3, 0]] as const) {
        const skin = (faint ? this.pale : skins)[kind]!;
        const arrow = new Mesh(outline(long, more, LOOKS[swept ? 'swept' : slides ?? 'thrown']), skin);
        arrow.position.set(from.x, 0.09, from.y);
        arrow.rotation.y = Math.atan2(-dy, dx);
        // On the marks, under the feet.
        arrow.renderOrder = more ? 1.4 : 1.5;
        this.root.add(arrow);
      }
    }
  }
}

/** So often a ring of lamp light swells, and each time takes so long. */
const [PULSES, PULSE] = [2, 0.7];
const band = (from: number, to: number): RingGeometry => new RingGeometry(from, to, 48).rotateX(-Math.PI / 2);

/**
 * Rings of lamp light around whoever a hint is about. Round and wider than a cell, so that they are neither a place to walk to nor an aim. They
 * swell twice, and then they only shine.
 */
export class Halos {
  readonly root = new Group();
  private readonly shapes = [band(0.3, 0.78), band(0.53, 0.69), band(0.565, 0.655)] as const;
  private readonly skins = [paint(0xffd27a, 0.34), paint(0x17121a, 0.9), paint(0xffe39a)] as const;
  private since = Infinity;

  set(spots: Marks['glow'] = []): void {
    const was = this.root.children.map(({ position: { x, z }, scale }) => [x, z, scale.x].join()).join(' ');
    this.root.clear();
    for (const { x, y, size } of spots) {
      const one = new Group();
      one.position.set(x + (size - 1) / 2, 0.06, y + (size - 1) / 2);
      // A great creature fills its cells, and needs less around it.
      one.userData.size = size === 1 ? 1 : size * 0.86;
      this.shapes.forEach((shape, n) => {
        const ring = new Mesh(shape, this.skins[n]);
        ring.renderOrder = 1.6 + n * 0.1;
        one.add(ring);
      });
      this.root.add(one);
    }
    this.pose(1);
    const now = this.root.children.map(({ position: { x, z }, scale }) => [x, z, scale.x].join()).join(' ');
    if (now !== was) this.since = 0;
  }

  /** `still`: for whoever wants no motion. */
  update(dt: number, still: boolean): void {
    if (this.root.children.length === 0) return;
    const before = this.since;
    this.since += dt;
    if (before < PULSES * PULSE || !Number.isFinite(before)) this.pose(still || this.since >= PULSES * PULSE ? 1 : 1 + 0.22 * Math.sin((this.since / PULSE) * Math.PI) ** 2);
  }

  private pose(k: number): void {
    for (const one of this.root.children) one.scale.setScalar((one.userData.size as number) * k);
  }

  dispose(): void {
    for (const one of [...this.shapes, ...this.skins]) one.dispose();
  }
}

/** A frame around a cell: two of them, one in ink and a narrower one in amber on it. */
const frame = (out: number, wide: number): ShapeGeometry => {
  const square = <P extends Path>(path: P, half: number): P => path.moveTo(-half, -half).lineTo(half, -half).lineTo(half, half).lineTo(-half, half).closePath() as P;
  const shape = square(new Shape(), out);
  shape.holes.push(square(new Path(), out - wide));
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2);
};

/** What is being talked about on the board. A heap of sandbags would hide a mark on the ground, so these lie on top of everything but people and things that are drawn. */
export class Frames {
  readonly root = new Group();
  private readonly shapes = [frame(0.53, 0.17), frame(0.49, 0.09)] as const;
  private readonly skins = [paint(0x17121a, 0.85), paint(0xffc24a)] as const;
  /** The blue frame of a place to walk to, as wide as the one on the ground, seen through the creature in front of it. */
  private readonly through = { shape: frame(0.45, 0.055), skin: paint(0x6cc8ff, 0.8) };

  set(battle: Pick<Battle, 'w'>, cells: Iterable<number>, hidden: Iterable<number> = []): void {
    this.root.clear();
    for (const i of hidden) {
      const { x, y } = cellOf(battle as Battle, i);
      const one = new Mesh(this.through.shape, this.through.skin);
      one.position.set(x, 0.04, y);
      one.renderOrder = 3;
      one.name = 'through';
      this.root.add(one);
    }
    for (const i of cells) {
      const { x, y } = cellOf(battle as Battle, i);
      this.shapes.forEach((shape, n) => {
        const one = new Mesh(shape, this.skins[n]);
        one.position.set(x, 0.05, y);
        one.renderOrder = 1.2 + n * 0.1;
        this.root.add(one);
      });
    }
  }

  dispose(): void {
    for (const one of [...this.shapes, ...this.skins, this.through.shape, this.through.skin]) one.dispose();
  }
}
