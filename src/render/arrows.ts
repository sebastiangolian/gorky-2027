import { DoubleSide, Group, Mesh, MeshBasicMaterial, Shape, ShapeGeometry } from 'three';
import type { Pushed } from './board';

/** An arrow along x, as wide as it has to be to be seen on both sides of whoever stands on it. */
const outline = (long: number, more: number): ShapeGeometry => {
  const start = 0.16 - more;
  const neck = Math.max(0.24, long - 0.3) - more * 0.6;
  const [thin, wide] = [0.12 + more, 0.33 + more * 1.7];
  const shape = new Shape();
  shape.moveTo(start, -thin).lineTo(neck, -thin).lineTo(neck, -wide).lineTo(long + 0.1 + more * 1.5, 0).lineTo(neck, wide).lineTo(neck, thin).lineTo(start, thin).closePath();
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2);
};
const paint = (color: number): MeshBasicMaterial => new MeshBasicMaterial({ color, transparent: true, side: DoubleSide, depthTest: false, toneMapped: false });

/** Drawn arrows on the ground: where an attack will push or drag things. */
export class Arrows {
  readonly root = new Group();
  private readonly skin = paint(0xffc24a);
  private readonly crash = paint(0xff6a4a);
  private readonly ink = paint(0x17121a);

  set(pushed: readonly Pushed[]): void {
    for (const child of [...this.root.children]) {
      this.root.remove(child);
      (child as Mesh).geometry.dispose();
    }
    for (const { from, to, crash } of pushed) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      // Into something: the arrow ends at its edge.
      const long = Math.hypot(dx, dy) - (crash ? 0.42 : 0);
      for (const [skin, more] of [[this.ink, 0.045], [crash ? this.crash : this.skin, 0]] as const) {
        const arrow = new Mesh(outline(long, more), skin);
        arrow.position.set(from.x, 0.09, from.y);
        arrow.rotation.y = Math.atan2(-dy, dx);
        // On the marks, under the feet.
        arrow.renderOrder = more ? 1.4 : 1.5;
        this.root.add(arrow);
      }
    }
  }
}
