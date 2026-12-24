import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, NormalBlending, Points, RingGeometry, ShaderMaterial, CylinderGeometry, Vector3, DoubleSide } from 'three';
import { release } from './board';
import { shared } from './materials';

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

  constructor(glow: boolean) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.from);
    geometry.setAttribute('speed', this.speed);
    geometry.setAttribute('look', this.look);
    geometry.setAttribute('born', this.born);
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: glow ? AdditiveBlending : NormalBlending,
      uniforms: { uTime: shared.uTime, uScale: Grains.scale },
      vertexShader: /* glsl */ `
        attribute vec4 speed, look; attribute vec2 born; uniform float uTime, uScale; varying vec4 vC;
        void main() {
          float age = uTime - born.x, k = age / born.y;
          vec3 p = position + speed.xyz * age * (1.0 - 0.35 * k) + vec3(0.0, -0.5 * speed.w * age * age, 0.0);
          p.y = max(p.y, 0.03 * step(0.001, speed.w) + p.y * step(speed.w, 0.001));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float on = step(0.0, k) * step(k, 1.0);
          vC = vec4(look.rgb, on * (1.0 - k * k));
          gl_Position = projectionMatrix * mv;
          gl_PointSize = on * look.a * uScale * (1.0 - 0.5 * k) / -mv.z;
        }`,
      fragmentShader: /* glsl */ `varying vec4 vC; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vC.rgb, vC.a * ${glow ? '(1.0 - d * 2.0)' : '1.0'}); }`,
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
      this.born.setXY(n, shared.uTime.value, life * (0.6 + Math.random() * 0.4));
    }
    for (const one of [this.from, this.speed, this.look, this.born]) one.needsUpdate = true;
  }
}

interface Timed {
  mesh: Mesh;
  age: number;
  life: number;
  step: (k: number) => void;
}

export class Effects {
  readonly root = new Group();
  private readonly dust = new Grains(false);
  private readonly sparks = new Grains(true);
  private readonly timed: Timed[] = [];
  private flash = 0;
  private flashFade = 6;
  shake = 0;
  private smoke = 0;
  private air = 0;

  constructor() {
    this.root.add(this.dust.points, this.sparks.points);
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

  private add(mesh: Mesh, life: number, step: (k: number) => void): void {
    mesh.renderOrder = 4;
    this.root.add(mesh);
    this.timed.push({ mesh, age: 0, life, step });
    step(0);
  }

  ring(at: Vector3, color: number, from: number, to: number, life = 0.45): void {
    const material = new MeshBasicMaterial({ color, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
    const mesh = new Mesh(new RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), material);
    mesh.position.copy(at);
    this.add(mesh, life, (k) => {
      mesh.scale.setScalar(from + (to - from) * (1 - (1 - k) ** 2));
      material.opacity = (1 - k) * 0.9;
    });
  }

  /** A straight beam or the track of a shot. */
  beam(from: Vector3, to: Vector3, color: number, thick: number, life = 0.35): void {
    const long = from.distanceTo(to);
    if (long < 0.01) return;
    const material = new MeshBasicMaterial({ color, transparent: true, blending: AdditiveBlending, depthWrite: false });
    const mesh = new Mesh(new CylinderGeometry(1, 1, long, 8, 1, true).rotateX(Math.PI / 2), material);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    this.add(mesh, life, (k) => {
      mesh.scale.set(thick * (1 - k * 0.7), thick * (1 - k * 0.7), 1);
      material.opacity = 1 - k * k;
    });
  }

  boom(at: Vector3): void {
    this.light(at.clone().setY(0.8), 0xffa050, 3.2, 3.5);
    this.shake = Math.max(this.shake, 0.32);
    this.ring(at.clone().setY(0.15), 0xffb060, 0.2, 2, 0.5);
    this.sparks.add({ at: at.clone().setY(0.4), color: 0xffb347, count: 40, speed: 3.6, up: 4, size: 0.24, life: 0.8, gravity: 5, spread: 0.3 });
    this.sparks.add({ at: at.clone().setY(0.4), color: 0xff5a1f, count: 26, speed: 1.6, up: 2.4, size: 0.62, life: 0.6, gravity: 0, spread: 0.5 });
    this.dust.add({ at: at.clone().setY(0.4), color: 0x2a2624, count: 22, speed: 2.6, up: 4, size: 0.14, life: 1.1 });
  }

  splash(at: Vector3): void {
    this.ring(at.clone().setY(-0.25), 0x9fe0e6, 0.15, 1.1, 0.7);
    this.dust.add({ at: at.clone().setY(-0.2), color: 0xbfe9ee, count: 30, speed: 1.3, up: 3.6, size: 0.1, life: 0.9, spread: 0.3 });
  }

  /** Flames on burning cells. Called every frame. */
  burn(cells: readonly { x: number; y: number }[], dt: number): void {
    this.smoke += dt * cells.length * 16;
    while (this.smoke > 1 && cells.length > 0) {
      this.smoke -= 1;
      const cell = cells[Math.floor(Math.random() * cells.length)]!;
      const at = new Vector3(cell.x, 0.06, cell.y);
      this.sparks.add({ at, color: Math.random() < 0.4 ? 0xffc04a : 0xff6a22, count: 1, speed: 0.12, up: 1.5, size: 0.42, life: 0.65, gravity: -0.3, spread: 0.38 });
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
    for (const one of [...this.timed]) {
      one.age += dt;
      if (one.age >= one.life) {
        this.root.remove(one.mesh);
        one.mesh.geometry.dispose();
        (one.mesh.material as MeshBasicMaterial).dispose();
        this.timed.splice(this.timed.indexOf(one), 1);
      } else one.step(one.age / one.life);
    }
  }

  dispose(): void {
    for (const { mesh } of this.timed) release(mesh);
    for (const { points } of [this.dust, this.sparks]) {
      points.geometry.dispose();
      (points.material as ShaderMaterial).dispose();
    }
  }
}
