import { DoubleSide, Group, Mesh, MeshBasicMaterial, Shape, ShapeGeometry } from 'three';
import type { Pushed } from './board';

interface Look {
  /** Where it begins and ends, from the middle of the first cell and of the last one. */
  start: number;
  end: number;
  thin: number;
  wide: number;
  /** The shaft is a row of dashes: this turns on the way. */
  dashed?: boolean;
}

/** What an attack does goes from body to body. The arrows of a tilting deck are shorter, so that those in one row stay apart. */
const LOOKS: Record<'thrown' | 'slides' | 'rolls', Look> = {
  thrown: { start: 0.16, end: 0.1, thin: 0.12, wide: 0.33 },
  slides: { start: 0.3, end: -0.08, thin: 0.085, wide: 0.25 },
  rolls: { start: 0.3, end: 0.02, thin: 0.1, wide: 0.34, dashed: true },
};

/** An arrow along x, as wide as it has to be to be seen on both sides of whoever stands on it. */
const outline = (long: number, more: number, { start, end, thin, wide, dashed }: Look): ShapeGeometry => {
  const from = start - more;
  const neck = Math.max(start + 0.08, long + end - 0.4) - more * 0.6;
  const [half, wing] = [thin + more, wide + more * 1.7];
  const head = new Shape().moveTo(neck, -wing).lineTo(long + end + more * 1.5, 0).lineTo(neck, wing).closePath() as Shape;
  const bar = (a: number, b: number): Shape => new Shape().moveTo(a, -half).lineTo(b, -half).lineTo(b, half).lineTo(a, half).closePath() as Shape;
  const parts = [head];
  if (!dashed) parts.push(bar(from, neck));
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
  private readonly ink = paint(0x17121a);
  private readonly pale = [0x17121a, 0xff6a4a, 0xf3ead2, 0xffc24a].map((color) => paint(color, 0.38));

  set(pushed: readonly Pushed[]): void {
    for (const child of [...this.root.children]) {
      this.root.remove(child);
      (child as Mesh).geometry.dispose();
    }
    for (const { from, to, crash, slides, faint } of pushed) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      // Into something: the arrow ends at its edge.
      const long = Math.hypot(dx, dy) - (crash ? 0.42 : 0);
      const skins = [this.ink, this.crash, this.deck, this.skin];
      for (const [kind, more] of [[0, 0.045], [crash ? 1 : slides ? 2 : 3, 0]] as const) {
        const skin = (faint ? this.pale : skins)[kind]!;
        const arrow = new Mesh(outline(long, more, LOOKS[slides ?? 'thrown']), skin);
        arrow.position.set(from.x, 0.09, from.y);
        arrow.rotation.y = Math.atan2(-dy, dx);
        // On the marks, under the feet.
        arrow.renderOrder = more ? 1.4 : 1.5;
        this.root.add(arrow);
      }
    }
  }
}
