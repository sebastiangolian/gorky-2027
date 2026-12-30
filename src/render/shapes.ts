import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, Quaternion, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Random } from '../core/random';

/** What a side is made of, for the lines somebody would draw on it. */
const DRAWN = ['plain', 'boards', 'bricks', 'tiles', 'blocks', 'rock', 'cobbles', 'grain', 'sand', 'paved', 'hewn', 'round', 'inlay', 'plate', 'raked', 'grass', 'sunken', 'trodden'] as const;
/** In the order of the numbers in `drawing()` in materials.ts. */
export type Drawn = (typeof DRAWN)[number];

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
  drawn?: Drawn;
  /** Too small or too thin for lines of its own. */
  thin?: boolean;
}

/**
 * Every corner gets one direction outwards, shared by all faces that meet there. The ink line is the
 * same shape a little larger, so without this it would tear open at the corners. Thin things get a
 * shorter direction, which is a thinner line, or they would be nothing but ink.
 */
const outline = (geometry: BufferGeometry, round: boolean, thin: boolean): void => {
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
    const long = (Math.hypot(x, y, z) || 1) * (thin ? 3.5 : 1);
    ink[i * 3] = x / long;
    ink[i * 3 + 1] = y / long;
    ink[i * 3 + 2] = z / long;
  });
  geometry.setAttribute('ink', new BufferAttribute(ink, 3));
  if (round) geometry.setAttribute('normal', new BufferAttribute(ink.slice(), 3));
};

/** Every side gets paper of its own to draw on: how far along it and how far up a point is, and what to draw. */
const paper = (geometry: BufferGeometry, drawn: Drawn, [sx, sy, sz]: readonly [number, number, number], [px, py, pz]: readonly [number, number, number]): void => {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const sheet = new Float32Array(position.count * 3);
  const kind = DRAWN.indexOf(drawn);
  // Two stones side by side do not have the same cracks.
  const [left, low] = [px * 3.7 + pz * 1.9 + py, pz * 2.3 - px * 1.3 + 20];
  const [a, b, c, normal, along, up] = Array.from({ length: 6 }, () => new Vector3()) as [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
  if (kind > 0) {
    for (let face = 0; face < position.count; face += 3) {
      const ends = [a, b, c].map((point, i) => point.fromBufferAttribute(position, face + i).set(point.x * sx, point.y * sy, point.z * sz));
      normal.copy(b).sub(a).cross(up.copy(c).sub(a)).normalize();
      along.set(Math.abs(normal.x) > 0.7 ? 0 : 1, 0, Math.abs(normal.x) > 0.7 ? 1 : 0);
      up.copy(normal).cross(along).normalize();
      if (up.y < -0.01) up.negate();
      ends.forEach((point, i) => sheet.set([point.dot(along) + left, point.dot(up) + low, kind], (face + i) * 3));
    }
  }
  geometry.setAttribute('sheet', new BufferAttribute(sheet, 3));
};

/** Two sides that meet at more than this angle have a line between them. Below it they are one round side. */
const SHARP = Math.cos((50 * Math.PI) / 180);

/** The edges a pen would draw: where two sides meet at a clear angle. Three numbers for each end. */
const creases = (geometry: BufferGeometry, into: number[]): void => {
  const position = geometry.getAttribute('position').array;
  const normal = geometry.getAttribute('normal').array;
  const open = new Map<string, { from: number; to: number; face: number }>();
  const name = (i: number): string => `${Math.round(position[i * 3]! * 2000)},${Math.round(position[i * 3 + 1]! * 2000)},${Math.round(position[i * 3 + 2]! * 2000)}`;
  const names = Array.from({ length: position.length / 3 }, (_, i) => name(i));
  for (let i = 0; i < names.length; i++) {
    const next = i % 3 === 2 ? i - 2 : i + 1;
    const [a, b] = [names[i]!, names[next]!];
    if (a === b) continue;
    // The side on the other side of the edge goes along it the other way.
    const other = open.get(`${b} ${a}`);
    if (!other) {
      open.set(`${a} ${b}`, { from: i, to: next, face: i });
      continue;
    }
    open.delete(`${b} ${a}`);
    const [m, n] = [other.face * 3, i * 3];
    if (normal[m]! * normal[n]! + normal[m + 1]! * normal[n + 1]! + normal[m + 2]! * normal[n + 2]! > SHARP) continue;
    for (const end of [i, next]) into.push(position[end * 3]!, position[end * 3 + 1]!, position[end * 3 + 2]!);
  }
};

/** Shapes that are done. The graphics card never sees them, only what they are put into. */
export interface Piece {
  readonly geometry: BufferGeometry;
  readonly edges: readonly number[];
}

/** Collects simple shapes and turns them into one mesh with coloured, flat faces. */
export class Shapes {
  private readonly parts: BufferGeometry[] = [];
  /** Ends of the lines inside the shapes. */
  readonly edges: number[] = [];
  private readonly random: Random;

  constructor(seed = 1) {
    this.random = new Random(seed);
  }

  add(source: BufferGeometry, color: number, place: Place = {}, round = false): this {
    const { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], shade = 0.35, rough = 0, glow = 1, drawn = 'plain', thin = false } = place;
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
    paper(geometry, drawn, size, at);
    geometry.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...size)));
    geometry.computeVertexNormals();
    if (!round && !thin) creases(geometry, this.edges);
    outline(geometry, round, thin);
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

  /** The hull of a ship: a square stern, a bow that comes to a point and rises, a narrow keel. The bow is where x grows. */
  hull(color: number, long: number, high: number, wide: number, place?: Place): this {
    const geometry = new BoxGeometry(long, high, wide, 12, 1, 1);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const t = x / (long / 2);
      const girth = t < 0 ? 1 - 0.22 * t * t : Math.sqrt(Math.max(0.0004, 1 - t ** 2.6));
      const low = y < 0;
      position.setXYZ(i, low && t > 0 ? x - long * 0.09 * t * t : x, low ? y : y + high * (t > 0 ? 0.42 : 0.16) * t * t, z * girth * (low ? 0.58 : 1));
    }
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
        thin: true,
      });
    }
    return this;
  }

  /** Everything in here as one piece that can be put into other shapes, as often as they are built. */
  piece(): Piece | null {
    return this.empty ? null : { geometry: this.build(), edges: this.edges };
  }

  put(piece: Piece | null): this {
    if (!piece) return this;
    this.parts.push(piece.geometry);
    for (const end of piece.edges) this.edges.push(end);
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
