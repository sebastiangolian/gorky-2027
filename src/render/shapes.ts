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
  /** Above 1: shines by itself, like a window with a lamp behind it. */
  glow?: number;
}

/**
 * Every corner gets one direction outwards, shared by all faces that meet there. The ink line is the
 * same shape a little larger, so without this it would tear open at the corners.
 */
const outline = (geometry: BufferGeometry, round: boolean): void => {
  const position = geometry.getAttribute('position').array;
  const normal = geometry.getAttribute('normal').array;
  const count = position.length / 3;
  const ink = new Float32Array(position.length);
  /** For every corner: the sum of its directions, and the directions themselves. */
  const corners = new Map<number, { x: number; y: number; z: number; seen: number[] }>();
  const own: { x: number; y: number; z: number; seen: number[] }[] = [];
  const whole = (value: number): number => Math.min(131071, Math.max(0, Math.round(value * 2000) + 65536));
  for (let i = 0; i < count; i++) {
    const at = i * 3;
    // One number for three rounded coordinates. Text would do too, and take ten times as long.
    const key = (whole(position[at]!) * 131072 + whole(position[at + 1]!)) * 131072 + whole(position[at + 2]!);
    let corner = corners.get(key);
    if (!corner) corners.set(key, (corner = { x: 0, y: 0, z: 0, seen: [] }));
    own.push(corner);
    const [x, y, z] = [normal[at]!, normal[at + 1]!, normal[at + 2]!];
    // Two triangles of one flat side count once.
    const { seen } = corner;
    let known = false;
    for (let k = 0; k < seen.length && !known; k += 3) known = seen[k]! * x + seen[k + 1]! * y + seen[k + 2]! * z > 0.9995;
    if (known) continue;
    seen.push(x, y, z);
    corner.x += x;
    corner.y += y;
    corner.z += z;
  }
  own.forEach(({ x, y, z }, i) => {
    const long = Math.hypot(x, y, z) || 1;
    ink[i * 3] = x / long;
    ink[i * 3 + 1] = y / long;
    ink[i * 3 + 2] = z / long;
  });
  geometry.setAttribute('ink', new BufferAttribute(ink, 3));
  if (round) geometry.setAttribute('normal', new BufferAttribute(ink.slice(), 3));
};

/** Collects simple shapes and turns them into one mesh with coloured, flat faces. */
export class Shapes {
  private readonly parts: BufferGeometry[] = [];
  private readonly random: Random;

  constructor(seed = 1) {
    this.random = new Random(seed);
  }

  add(source: BufferGeometry, color: number, place: Place = {}, round = false): this {
    const { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], shade = 0.35, rough = 0, glow = 1 } = place;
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
    const tint = new Color(color).multiplyScalar(glow);
    const colors = new Float32Array(position.count * 3);
    for (let face = 0; face < position.count; face += 3) {
      // Round things are one colour, as if painted with one stroke.
      const vary = round ? 1 : 1 + this.random.range(-0.03, 0.03);
      for (let i = face; i < face + 3; i++) {
        const up = (position.getY(i) - min.y) / Math.max(max.y - min.y, 1e-4);
        const value = vary * (1 - shade * (1 - up));
        colors[i * 3] = tint.r * value;
        colors[i * 3 + 1] = tint.g * value;
        colors[i * 3 + 2] = tint.b * value;
      }
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...size)));
    geometry.computeVertexNormals();
    outline(geometry, round);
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

  /** A roof with its ridge along x. */
  roof(color: number, w: number, h: number, d: number, place?: Place): this {
    const geometry = new BoxGeometry(w, h, d);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) if (position.getY(i) > 0) position.setZ(i, position.getZ(i) * 0.08);
    return this.add(geometry, color, place);
  }

  tube(color: number, top: number, bottom: number, height: number, sides = 8, place?: Place): this {
    return this.add(new CylinderGeometry(top, bottom, height, sides), color, place);
  }

  cone(color: number, radius: number, height: number, sides = 6, place?: Place): this {
    return this.add(new ConeGeometry(radius, height, sides), color, place);
  }

  ball(color: number, radius: number, detail = 1, place?: Place): this {
    return this.add(new IcosahedronGeometry(radius, radius > 0.07 ? Math.max(detail, 2) : detail), color, place, true);
  }

  ring(color: number, radius: number, thick: number, place?: Place): this {
    return this.add(new TorusGeometry(radius, thick, 6, 16), color, place, true);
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
