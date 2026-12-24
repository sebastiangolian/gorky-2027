import { DoubleSide, Group, Mesh, MeshBasicMaterial, Shape, ShapeGeometry } from 'three';
import type { Pushed } from './board';

/** Thick arrows on the ground: where an attack will push or drag things. */
export class Arrows {
  readonly root = new Group();
  private readonly skin = new MeshBasicMaterial({ color: 0xffc24a, transparent: true, opacity: 0.95, side: DoubleSide, depthTest: false });
  private readonly crash = new MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0.95, side: DoubleSide, depthTest: false });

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
      const shape = new Shape();
      const start = 0.12;
      const neck = Math.max(start + 0.05, long - 0.24);
      shape.moveTo(start, -0.07).lineTo(neck, -0.07).lineTo(neck, -0.2).lineTo(long + 0.06, 0).lineTo(neck, 0.2).lineTo(neck, 0.07).lineTo(start, 0.07).closePath();
      const arrow = new Mesh(new ShapeGeometry(shape).rotateX(-Math.PI / 2), crash ? this.crash : this.skin);
      arrow.position.set(from.x, 0.09, from.y);
      arrow.rotation.y = Math.atan2(-dy, dx);
      arrow.renderOrder = 3;
      this.root.add(arrow);
    }
  }
}
