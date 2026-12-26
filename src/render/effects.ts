import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, NormalBlending, Points, ShaderMaterial, Vector3 } from 'three';
import { INK } from '../ui/drawn';
import { Cels, celSkin, paint } from './cels';
import { shared } from './materials';
import { Strip, type Band } from './shots';

const COUNT = 700;

interface Burst {
  at: Vector3;
  color: number;
  count: number;
  speed?: number;
  up?: number;
  size?: number;
  life?: number;
  gravity?: number;
  spread?: number;
}

/** One pool of points. The graphics card moves them; the processor only writes new ones. */
class Grains {
  readonly points: Points;
  private next = 0;
  private readonly from = new BufferAttribute(new Float32Array(COUNT * 3), 3);
  private readonly speed = new BufferAttribute(new Float32Array(COUNT * 4), 4);
  private readonly look = new BufferAttribute(new Float32Array(COUNT * 4), 4);
  private readonly born = new BufferAttribute(new Float32Array(COUNT * 2).fill(-99), 2);

  constructor(glow: boolean, private readonly now: { value: number }) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.from);
    geometry.setAttribute('speed', this.speed);
    geometry.setAttribute('look', this.look);
    geometry.setAttribute('born', this.born);
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: glow ? AdditiveBlending : NormalBlending,
      uniforms: { uNow: now, uScale: Grains.scale },
      vertexShader: /* glsl */ `
        attribute vec4 speed, look; attribute vec2 born; uniform float uNow, uScale; varying vec4 vC; varying float vTurn;
        void main() {
          float age = uNow - born.x, k = age / born.y;
          vec3 p = position + speed.xyz * age * (1.0 - 0.35 * k) + vec3(0.0, -0.5 * speed.w * age * age, 0.0);
          p.y = max(p.y, 0.03 * step(0.001, speed.w) + p.y * step(speed.w, 0.001));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float on = step(0.0, k) * step(k, 1.0);
          vTurn = position.x * 40.0 + age * speed.x * 5.0;
          vC = vec4(look.rgb, on * (1.0 - k * k));
          gl_Position = projectionMatrix * mv;
          gl_PointSize = on * look.a * uScale * ${glow ? '(1.0 - 0.5 * k)' : '1.3 * (1.0 - 0.4 * k)'} / -mv.z;
        }`,
      fragmentShader: glow
        ? /* glsl */ `varying vec4 vC; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vC.rgb, vC.a * (1.0 - d * 2.0)); }`
        : /* glsl */ `
        varying vec4 vC; varying float vTurn;
        void main() {
          // A crumb with corners and a line around it, each turned another way.
          vec2 p = mat2(cos(vTurn), sin(vTurn), -sin(vTurn), cos(vTurn)) * (gl_PointCoord - 0.5);
          float d = max(abs(p.x) * 0.9 + abs(p.y) * 0.62, abs(p.y) * 1.15) - 0.4, soft = fwidth(d);
          if (d > 0.0 || vC.a < 0.02) discard;
          vec3 color = p.x + p.y > 0.08 ? vC.rgb * 0.6 : vC.rgb;
          gl_FragColor = vec4(mix(color, ${paint(INK)}, smoothstep(-0.1 - soft, -0.1, d)), min(1.0, vC.a * 4.0) * smoothstep(0.0, -soft, d));
          #include <colorspace_fragment>
        }`,
    });
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  static readonly scale = { value: 900 };

  add({ at, color, count, speed = 1.6, up = 1.6, size = 0.09, life = 0.7, gravity = 6, spread = 0.1 }: Burst): void {
    const tint = new Color(color);
    for (let i = 0; i < count; i++) {
      const n = this.next;
      this.next = (this.next + 1) % COUNT;
      const angle = Math.random() * Math.PI * 2;
      const fast = speed * (0.35 + Math.random() * 0.65);
      const vary = 0.8 + Math.random() * 0.35;
      this.from.setXYZ(n, at.x + (Math.random() - 0.5) * spread * 2, at.y + (Math.random() - 0.5) * spread, at.z + (Math.random() - 0.5) * spread * 2);
      this.speed.setXYZW(n, Math.cos(angle) * fast, up * (0.3 + Math.random() * 0.7), Math.sin(angle) * fast, gravity);
      this.look.setXYZW(n, tint.r * vary, tint.g * vary, tint.b * vary, size * (0.6 + Math.random() * 0.8));
      this.born.setXY(n, this.now.value, life * (0.6 + Math.random() * 0.4));
    }
    for (const one of [this.from, this.speed, this.look, this.born]) one.needsUpdate = true;
  }
}

interface Timed {
  strip: Strip;
  age: number;
  life: number;
}

/** How fast drops and splinters fall. */
const PULL = 10;
const some = (from: number, to: number): number => from + Math.random() * (to - from);

export class Effects {
  readonly root = new Group();
  private readonly skin = celSkin();
  /** The clock of everything here. It starts with the battle: the one for waves and rain begins again in between. */
  private readonly clock = this.skin.uniforms.uNow as { value: number };
  private readonly dust = new Grains(false, this.clock);
  private readonly sparks = new Grains(true, this.clock);
  /** Behind people and creatures: smoke, the far side of a splash, rings on the ground. Nobody is hidden by it. */
  private readonly behind = new Cels(this.skin, 1.7);
  private readonly front = new Cels(this.skin, 4.5);
  private readonly timed: Timed[] = [];
  private flash = 0;
  private flashFade = 6;
  shake = 0;
  private smoke = 0;
  private air = 0;

  constructor() {
    this.root.add(this.dust.points, this.sparks.points, this.behind.mesh, this.front.mesh);
  }

  /** To the right on the screen. Where the board lies on its side, that is another way on the board. */
  private readonly right = new Vector3(1, 0, 0);
  set turned(front: number) {
    this.right.set(Math.cos(front), 0, -Math.sin(front));
  }

  set scale(value: number) {
    Grains.scale.value = value;
  }

  light(at: Vector3, color: number, strength: number, fade = 6): void {
    shared.uFlash.value.set(at.x, at.y, at.z, strength);
    shared.uFlashColor.value.set(color);
    this.flash = strength;
    this.flashFade = fade;
  }

  spray(burst: Burst): void {
    this.dust.add(burst);
  }

  spark(burst: Burst): void {
    this.sparks.add(burst);
  }

  salt(at: Vector3, count = 14): void {
    this.dust.add({ at, color: 0xe8f1ef, count, size: 0.1 });
    this.dust.add({ at, color: 0x6fa39d, count: Math.ceil(count / 3), size: 0.12, speed: 1 });
  }

  /** The star of a cartoon where something is hit. */
  pow(at: Vector3, color: number, size: number): void {
    this.front.add('star', { at, size: size * 0.52, life: 0.32, color, extra: 9 });
  }

  private aside(far: number, up: number): [number, number, number] {
    return [this.right.x * far, up, this.right.z * far];
  }

  /** Small stars that jump up on both sides of a head, and leave the face alone. */
  stars(at: Vector3, count: number): void {
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      this.front.add('star', { at: at.clone().addScaledVector(this.right, side * 0.34), size: some(0.1, 0.15), life: some(0.8, 1.1), color: [0xffd45e, 0xfff3da, 0xffb347][i % 3]!, go: this.aside(side * some(0.4, 0.75), some(1.3, 2.1)), gravity: 3, extra: 5 });
    }
  }

  /** Little clouds of dust that roll away. */
  puff(at: Vector3, count: number, size = 0.42, color = 0xcfd6d2): void {
    const turn = Math.random() * 6;
    for (let i = 0; i < count; i++) {
      const way = turn + (i / count) * Math.PI * 2;
      const [x, z] = [Math.cos(way), Math.sin(way)];
      // What is on the far side stays behind whoever stands in it.
      const near = z * this.right.x - x * this.right.z > -0.2;
      (near ? this.front : this.behind).add('cloud', { at: new Vector3(at.x + x * 0.14, at.y + 0.12, at.z + z * 0.14), size: size * some(0.38, 0.62), life: some(0.45, 0.62), color, go: [x * 0.42, 0.22, z * 0.42] });
    }
  }

  /** One bubble that rises and bursts. */
  bubble(at: Vector3): void {
    this.front.add('bubble', { at, size: some(0.07, 0.13), life: some(0.6, 0.9), color: 0xc9f1f4, go: [some(-0.05, 0.05), 0.5, 0] });
  }

  /** Pieces that fly up, tumble and drop to the ground. */
  shards(at: Vector3, count: number, size: number, far = 1, colors: readonly number[] = [0xeef3ea, 0xb3c6c8, 0xd8e4e0], from = 0): void {
    for (let i = 0; i < count; i++) {
      const way = (i / count) * Math.PI * 2 + Math.random() * 0.7;
      const fast = far * some(0.6, 1.3);
      this.front.add('shard', { at: new Vector3(at.x + Math.cos(way) * from, at.y, at.z + Math.sin(way) * from), size: size * some(0.4, 0.7), life: some(0.75, 1), wait: from * 0.15, color: colors[i % colors.length]!, go: [Math.cos(way) * fast, some(1.7, 3), Math.sin(way) * fast * 0.7], gravity: PULL, extra: 0.08 });
    }
  }

  /** A ring that runs over the ground and breaks up. */
  ring(at: Vector3, color: number, size: number, life = 0.45): void {
    this.behind.add('ripple', { at, size, life, color });
  }

  /** A band between two points that gets thinner until it is gone. */
  strip(band: Band, from: Vector3, to: Vector3, color: number, wide: number, life = 0.35): void {
    if (from.distanceTo(to) < 0.01) return;
    const strip = new Strip(band, color, wide).place(from, to);
    strip.thin(0.5);
    this.root.add(strip.mesh);
    this.timed.push({ strip, age: 0, life });
  }

  /** A flash, a ball of fire, and smoke that rises from it and breaks up. */
  boom(at: Vector3): void {
    this.light(at.clone().setY(0.8), 0xffa050, 3.2, 3.5);
    this.shake = Math.max(this.shake, 0.32);
    const [ground, heart] = [at.clone().setY(0.04), at.clone().setY(0.42)];
    this.behind.add('ripple', { at: ground, size: 1.7, life: 0.42, wait: 0.04, color: 0xffe9b0 });
    const turn = Math.random() * 6;
    for (let i = 0; i < 5; i++) {
      const way = turn + (i / 5) * Math.PI * 2;
      const [x, z] = [Math.cos(way), Math.sin(way)];
      this.behind.add('cloud', { at: new Vector3(at.x + x * 0.3, 0.4, at.z + z * 0.3), size: some(0.36, 0.52), life: some(0.7, 0.95), wait: 0.12 + i * 0.035, color: 0xa59da0, go: [x * 0.8, some(0.7, 1.1), z * 0.8], extra: 1 });
    }
    this.front.add('ball', { at: heart, size: 1.05, life: 0.4, wait: 0.05, go: [0, 0.2, 0] });
    // Two small ones in front come late and not together, or the ball would have eyes.
    for (const [side, late] of [[-1, 0.36], [0.8, 0.46]] as const) this.front.add('cloud', { at: at.clone().setY(0.1 + late * 0.3).addScaledVector(this.right, side * 0.34), size: 0.5 - late * 0.5, life: some(0.4, 0.55), wait: late, color: 0xa59da0, go: this.aside(side * 0.4, 0.3), extra: 1 });
    for (let i = 0; i < 7; i++) {
      const way = turn + (i / 7) * Math.PI * 2;
      const fast = some(1.5, 2.8);
      // They come out of the ball, they do not lie on it.
      this.front.add('drop', { at: new Vector3(at.x + Math.cos(way) * 0.5, 0.5, at.z + Math.sin(way) * 0.4), size: some(0.07, 0.12), life: some(0.5, 0.75), wait: 0.08, color: i % 2 ? 0xffb43c : 0xff7a32, go: [Math.cos(way) * fast, some(2.6, 4), Math.sin(way) * fast], gravity: PULL });
    }
    this.shards(heart, 5, 0.26, 2, [0x9a4a30, 0x6a4a34], 0.45);
    this.front.add('star', { at: heart, size: 1.25, life: 0.12, color: 0xffd45e, extra: 11 });
  }

  /** A creature that blows itself up: the blast of a barrel, half as large and in its own red, and its thorns fly in all directions. */
  burst(at: Vector3): void {
    this.light(at.clone().setY(0.6), 0xff6a4a, 2.2, 4.5);
    this.shake = Math.max(this.shake, 0.2);
    const heart = at.clone().setY(0.36);
    this.behind.add('ripple', { at: at.clone().setY(0.04), size: 1.45, life: 0.42, wait: 0.03, color: 0xff9a86 });
    const turn = Math.random() * 6;
    for (let i = 0; i < 4; i++) {
      const way = turn + (i / 4) * Math.PI * 2;
      const [x, z] = [Math.cos(way), Math.sin(way)];
      this.behind.add('cloud', { at: new Vector3(at.x + x * 0.2, 0.3, at.z + z * 0.2), size: some(0.22, 0.32), life: some(0.55, 0.75), wait: 0.1 + i * 0.03, color: 0xb9756e, go: [x * 0.6, some(0.4, 0.7), z * 0.6] });
    }
    this.front.add('ball', { at: heart, size: 0.66, life: 0.36, wait: 0.05, color: 0xe5483a, go: [0, 0.12, 0], extra: 1 });
    for (let i = 0; i < 12; i++) {
      const way = turn + (i / 12) * Math.PI * 2;
      const fast = some(2.4, 3.4);
      this.front.add('spike', { at: new Vector3(at.x + Math.cos(way) * 0.34, 0.42, at.z + Math.sin(way) * 0.3), size: some(0.17, 0.25), life: some(0.42, 0.58), wait: 0.06, color: i % 3 ? 0xf08a4c : 0xeef3ea, go: [Math.cos(way) * fast, some(1.2, 2.8), Math.sin(way) * fast], gravity: PULL });
    }
    this.front.add('star', { at: heart, size: 0.85, life: 0.12, color: 0xff8a5c, extra: 11 });
  }

  /** A crown of water around whatever falls in, drops, and rings that run over the surface. The place says how high the water stands. */
  splash(at: Vector3, size = 1, wait = 0): void {
    for (const [i, wide] of [0.8, 1.15].entries()) this.behind.add('ripple', { at, size: wide * size, life: 0.75, wait: wait + 0.05 + i * 0.17, color: 0xbfe9ee });
    this.behind.add('rim', { at, size: 0.72 * size, life: 0.46, wait });
    this.front.add('crown', { at, size: 0.72 * size, life: 0.46, wait });
    const turn = Math.random() * 6;
    for (let i = 0; i < 7; i++) {
      const way = turn + (i / 7) * Math.PI * 2;
      const [x, z] = [Math.cos(way) * some(0.5, 1.2) * size, Math.sin(way) * some(0.4, 0.9) * size];
      const up = some(2.6, 4) * Math.sqrt(size);
      const life = (2 * up) / PULL;
      this.front.add('drop', { at: new Vector3(at.x + x * 0.3, at.y, at.z + z * 0.3), size: some(0.06, 0.12) * size, life, wait: wait + i * 0.015, color: 0xbfe9ee, go: [x, up, z], gravity: PULL });
      if (i % 2) this.behind.add('ripple', { at: new Vector3(at.x + x * (life + 0.3), at.y, at.z + z * (life + 0.3)), size: 0.24, life: 0.4, wait: wait + i * 0.015 + life, color: 0xbfe9ee });
    }
  }

  /** Somebody wet has come out of the water. */
  drip(at: Vector3): void {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      this.front.add('drop', { at: at.clone().setY(0.75 - i * 0.07).addScaledVector(this.right, side * 0.2), size: some(0.05, 0.08), life: some(0.32, 0.42), wait: i * 0.06, color: 0xbfe9ee, go: this.aside(side * some(0.3, 0.9), some(0.3, 1.1)), gravity: PULL });
    }
    this.behind.add('ripple', { at: at.clone().setY(0.04), size: 0.42, life: 0.6, wait: 0.25, color: 0x8fd0da });
  }

  /** Sparks over burning cells. The flames are drawn, see fire.ts. */
  burn(cells: readonly { x: number; y: number }[], dt: number): void {
    this.smoke += dt * cells.length * 3;
    while (this.smoke > 1 && cells.length > 0) {
      this.smoke -= 1;
      const cell = cells[Math.floor(Math.random() * cells.length)]!;
      const at = new Vector3(cell.x, 0.06, cell.y);
      this.sparks.add({ at, color: Math.random() < 0.4 ? 0xffc04a : 0xff6a22, count: 1, speed: 0.2, up: 1.6, size: 0.11, life: 0.9, gravity: -0.2, spread: 0.34 });
    }
  }

  /** Grains of salt in the air. */
  drift(w: number, h: number, dt: number): void {
    this.air += dt * 5;
    while (this.air > 1) {
      this.air -= 1;
      this.sparks.add({ at: new Vector3(Math.random() * (w + 2) - 1, 0.3 + Math.random() * 1.6, Math.random() * (h + 2) - 1), color: 0x9fc4cc, count: 1, speed: 0.22, up: 0.12, size: 0.07, life: 4.5, gravity: 0.03, spread: 0 });
    }
  }

  update(dt: number): void {
    this.flash = Math.max(0, this.flash - dt * this.flashFade);
    shared.uFlash.value.w = this.flash;
    this.shake = Math.max(0, this.shake - dt * 0.9);
    const now = (this.clock.value += dt);
    this.behind.update(now);
    this.front.update(now);
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const one = this.timed[i]!;
      one.age += dt;
      const k = one.age / one.life;
      if (k < 1) one.strip.thin(k < 0.12 ? 0.5 + k * 4 : 1 - ((k - 0.12) / 0.88) ** 2);
      else {
        this.root.remove(one.strip.mesh);
        one.strip.dispose();
        this.timed.splice(i, 1);
      }
    }
  }

  dispose(): void {
    for (const { strip } of this.timed) strip.dispose();
    this.behind.dispose();
    this.front.dispose();
    this.skin.dispose();
    for (const { points } of [this.dust, this.sparks]) {
      points.geometry.dispose();
      (points.material as ShaderMaterial).dispose();
    }
  }
}
