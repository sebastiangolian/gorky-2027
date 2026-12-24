import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, Quaternion, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Random } from '../core/random';

export interface Place {
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  size?: readonly [number, number, number];
  /** How much darker the bottom is. */
  shade?: number;
  /** Uneven corners, for things that nobody made. */
  rough?: number;
}

/** Collects simple shapes and turns them into one mesh with coloured, flat faces. */
export class Shapes {
  private readonly parts: BufferGeometry[] = [];
  private readonly random: Random;

  constructor(seed = 1) {
    this.random = new Random(seed);
  }

  add(source: BufferGeometry, color: number, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], shade = 0.35, rough = 0 }: Place = {}): this {
    const geometry = source.index ? source.toNonIndexed() : source;
    for (const name of Object.keys(geometry.attributes)) if (name !== 'position') geometry.deleteAttribute(name);
    const position = geometry.getAttribute('position') as BufferAttribute;
    if (rough > 0) {
      // Corners that share a place must move together, or the shape tears.
      const moved = new Map<string, [number, number, number]>();
      for (let i = 0; i < position.count; i++) {
        const key = [position.getX(i), position.getY(i), position.getZ(i)].map((value) => value.toFixed(3)).join();
        const by = moved.get(key) ?? [this.random.range(-rough, rough), this.random.range(-rough, rough), this.random.range(-rough, rough)];
        moved.set(key, by);
        position.setXYZ(i, position.getX(i) + by[0], position.getY(i) + by[1], position.getZ(i) + by[2]);
      }
    }
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const tint = new Color(color);
    const colors = new Float32Array(position.count * 3);
    for (let face = 0; face < position.count; face += 3) {
      const vary = 1 + this.random.range(-0.05, 0.05);
      for (let i = face; i < face + 3; i++) {
        const up = (position.getY(i) - min.y) / Math.max(max.y - min.y, 1e-4);
        const value = vary * (1 - shade * (1 - up));
        colors.set([tint.r * value, tint.g * value, tint.b * value], i * 3);
      }
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...size)));
    geometry.computeVertexNormals();
    this.parts.push(geometry);
    return this;
  }

  box(color: number, w: number, h: number, d: number, place?: Place): this {
    return this.add(new BoxGeometry(w, h, d), color, place);
  }

  /** A box that is narrower at the top. */
  taper(color: number, w: number, h: number, d: number, top: number, place?: Place): this {
    const geometry = new BoxGeometry(w, h, d);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) if (position.getY(i) > 0) position.setXYZ(i, position.getX(i) * top, position.getY(i), position.getZ(i) * top);
    return this.add(geometry, color, place);
  }

  tube(color: number, top: number, bottom: number, height: number, sides = 8, place?: Place): this {
    return this.add(new CylinderGeometry(top, bottom, height, sides), color, place);
  }

  cone(color: number, radius: number, height: number, sides = 6, place?: Place): this {
    return this.add(new ConeGeometry(radius, height, sides), color, place);
  }

  ball(color: number, radius: number, detail = 1, place?: Place): this {
    return this.add(new IcosahedronGeometry(radius, detail), color, place);
  }

  ring(color: number, radius: number, thick: number, place?: Place): this {
    return this.add(new TorusGeometry(radius, thick, 5, 12), color, place);
  }

  /** A cluster of salt crystals. */
  crystals(color: number, count: number, radius: number, height: number, [x, y, z]: readonly [number, number, number] = [0, 0, 0]): this {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + this.random.range(-0.4, 0.4);
      const far = i === 0 ? 0 : radius * this.random.range(0.35, 1);
      const tall = height * this.random.range(0.45, 1) * (i === 0 ? 1.15 : 1);
      this.tube(color, 0.012, tall * 0.2, tall, 5, {
        at: [x + Math.cos(angle) * far, y + tall * 0.42, z + Math.sin(angle) * far],
        turn: [Math.sin(angle) * far * 1.6, angle, -Math.cos(angle) * far * 1.6],
        shade: 0.45,
      });
    }
    return this;
  }

  get empty(): boolean {
    return this.parts.length === 0;
  }

  build(): BufferGeometry {
    const geometry = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    geometry.computeBoundingSphere();
    return geometry;
  }
}
