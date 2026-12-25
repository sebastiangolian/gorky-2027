import { AdditiveBlending, CanvasTexture, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Sprite, SpriteMaterial, type Material, type Object3D } from 'three';
import { Random } from '../core/random';
import { at, terrain } from '../game/board';
import type { Battle, Prop } from '../game/state';
import { inked, LIGHT, shared, surface } from './materials';
import { floor, rubble, surroundings, wall } from './scenery';
import { Shapes } from './shapes';
import { PALETTES, type Theme } from './themes';

const waterMaterial = (color: number, deep: number): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { ...shared, uColor: { value: new Color(color) }, uDeep: { value: deep } },
    vertexShader: 'varying vec3 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */ `
      varying vec3 vAt; uniform vec3 uColor; uniform float uDeep;
      ${LIGHT}
      float waves(vec2 p) { return vnoise(p * 1.7 + uTime * 0.25) + 0.5 * vnoise(p * 3.9 - uTime * vec2(0.3, 0.42)); }
      void main() {
        vec2 p = vAt.xz;
        float e = 0.06, h = waves(p);
        vec3 n = normalize(vec3(h - waves(p + vec2(e, 0.0)), 0.2, h - waves(p + vec2(0.0, e))));
        vec3 lamps = lampLight(vAt, n);
        // Drawn water: three flat tones, and a thin broken line along the crest of a wave.
        float tone = 0.72 + 0.26 * smoothstep(0.62, 0.65, h) + 0.3 * smoothstep(0.98, 1.01, h);
        float crest = smoothstep(0.022, 0.008, abs(h - 1.0)) * smoothstep(0.52, 0.6, vnoise(p * 0.8 + uTime * 0.06));
        float bright = max(lamps.r, max(lamps.g, lamps.b));
        float lit = 0.5 * smoothstep(0.2, 0.24, bright) + 0.6 * smoothstep(0.55, 0.6, bright);
        vec3 color = uColor * tone * (1.35 + lit * 1.6) + vec3(0.5, 0.72, 0.74) * crest * (0.22 + lit * 0.5);
        color = mist(color, vAt, lamps);
        color *= mix(1.0, smoothstep(17.0, 6.0, length(p - vec2(3.0, 4.5))), uDeep);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

let haloTexture: CanvasTexture | undefined;
const halo = (): CanvasTexture => {
  if (haloTexture) return haloTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext('2d')!;
  const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
  haloTexture = new CanvasTexture(canvas);
  return haloTexture;
};

export const glowSprite = (color: number, size: number, opacity = 0.7): Sprite => {
  const sprite = new Sprite(new SpriteMaterial({ map: halo(), color, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity }));
  sprite.scale.setScalar(size);
  return sprite;
};

export interface PropView {
  root: Group;
  /** Swallowed: it burns, but its light does not get anywhere. */
  set: (lit: boolean, swallowed?: boolean) => void;
}

const lampView = (): PropView => {
  const root = new Group();
  const post = new Shapes(3);
  post.tube(0x3b3f42, 0.05, 0.07, 0.62, 6, { at: [0, 0.31, 0] }).tube(0x2c2f31, 0.16, 0.2, 0.08, 8, { at: [0, 0.04, 0] });
  post.tube(0xb98d42, 0.13, 0.1, 0.05, 8, { at: [0, 0.64, 0] }).cone(0xb98d42, 0.17, 0.14, 8, { at: [0, 1.0, 0] }).ring(0xb98d42, 0.05, 0.012, { at: [0, 1.1, 0] });
  for (let i = 0; i < 4; i++) post.box(0x6d5326, 0.018, 0.28, 0.018, { at: [Math.cos(i * 1.571 + 0.785) * 0.115, 0.8, Math.sin(i * 1.571 + 0.785) * 0.115] });
  const mesh = new Mesh(post.build(), surface());
  mesh.castShadow = true;
  inked(mesh);
  const glass = new Mesh(new Shapes().tube(0xffffff, 0.09, 0.09, 0.24, 8, { at: [0, 0.79, 0], shade: 0 }).build(), new MeshBasicMaterial({ color: 0xffd27a }));
  const glow = glowSprite(0xffa040, 1.9, 0.6);
  glow.position.y = 0.8;
  root.add(mesh, glass, glow);
  return {
    root,
    set: (lit, swallowed = false) => {
      glow.visible = lit;
      glow.scale.setScalar(swallowed ? 0.85 : 1.9);
      glow.material.opacity = swallowed ? 1 : 0.6;
      (glass.material as MeshBasicMaterial).color.set(lit ? 0xffd890 : 0x26363c);
    },
  };
};

const barrelView = (): PropView => {
  const root = new Group();
  const mesh = new Mesh(new Shapes(5)
    .tube(0xb23b28, 0.24, 0.24, 0.6, 10, { at: [0, 0.3, 0] }).tube(0x4b2a22, 0.255, 0.255, 0.05, 10, { at: [0, 0.12, 0] }).tube(0x4b2a22, 0.255, 0.255, 0.05, 10, { at: [0, 0.48, 0] })
    .tube(0xe9c24b, 0.247, 0.247, 0.13, 10, { at: [0, 0.3, 0], shade: 0 }).tube(0x2a1a17, 0.05, 0.05, 0.04, 6, { at: [0.1, 0.62, 0] }).build(), surface());
  mesh.castShadow = true;
  root.add(inked(mesh));
  return { root, set: () => undefined };
};

const crateView = (): PropView => {
  const root = new Group();
  const mesh = new Mesh(new Shapes(6)
    .box(0x9a7443, 0.46, 0.3, 0.36, { at: [0, 0.15, 0] }).box(0x5f7f86, 0.5, 0.05, 0.4, { at: [0, 0.31, 0] })
    .box(0x4d3a22, 0.06, 0.32, 0.38, { at: [-0.14, 0.15, 0] }).box(0x4d3a22, 0.06, 0.32, 0.38, { at: [0.14, 0.15, 0] }).box(0xe3b75a, 0.09, 0.09, 0.03, { at: [0, 0.22, 0.19], shade: 0 }).build(), surface());
  mesh.castShadow = true;
  mesh.rotation.y = 0.35;
  const glow = glowSprite(0xffd98a, 0.9, 0.22);
  glow.position.y = 0.3;
  root.add(inked(mesh), glow);
  return { root, set: () => undefined };
};

/** Frees what the graphics card holds for everything under an object. */
export const release = (root: Object3D): void =>
  root.traverse((child) => {
    // All sprites share one shape that belongs to Three.js.
    if (child instanceof Mesh) child.geometry.dispose();
    if (child instanceof Mesh || child instanceof Sprite) for (const material of [child.material].flat() as Material[]) material.dispose();
  });

export const propView = (prop: Prop): PropView => {
  const view = prop.kind === 'lamp' ? lampView() : prop.kind === 'barrel' ? barrelView() : crateView();
  view.root.position.set(prop.x, 0, prop.y);
  view.set(prop.lit);
  return view;
};

/** The ground, walls and everything around the board. */
export class BoardView {
  readonly root = new Group();
  private readonly solid = new Group();
  private readonly brine: Mesh[] = [];
  private readonly brineSkin = waterMaterial(0x1a5148, 0);
  private readonly sea: Mesh;

  constructor(battle: Battle, private readonly theme: Theme) {
    const palette = PALETTES[theme];
    this.sea = new Mesh(new PlaneGeometry(48, 48).rotateX(-Math.PI / 2), waterMaterial(palette.water, 1));
    this.sea.position.set(battle.w / 2, -0.42, battle.h / 2);
    this.root.add(this.sea, this.solid);
    const ground = new Shapes(battle.w * 31 + battle.h);
    const tall = new Shapes(battle.w * 17 + battle.h);
    surroundings(ground, tall, battle, theme);
    for (const mesh of this.meshes(ground, tall)) this.root.add(mesh);
    this.rebuild(battle);
  }

  /** Builds the ground of the board again, not what lies around it. Needed when the sea takes a row, brine is spilled or rubble breaks. */
  rebuild(battle: Battle): void {
    for (const child of [...this.solid.children]) {
      this.solid.remove(child);
      (child as Mesh).geometry.dispose();
      if ((child as Mesh).material !== this.brineSkin) ((child as Mesh).material as Material).dispose();
    }
    this.brine.length = 0;
    const { theme } = this;
    const palette = PALETTES[theme];
    const ground = new Shapes(battle.w * 31 + battle.h);
    const tall = new Shapes(battle.w * 17 + battle.h);
    for (let y = 0; y < battle.h; y++) {
      for (let x = 0; x < battle.w; x++) {
        const kind = terrain(battle, { x, y });
        const random = Random.for(x, y, theme.length * 77);
        if (kind === 'water') continue;
        floor(ground, theme, x, y, random, kind === 'exit' ? 0xb99a5a : random.pick(palette.floor), kind === 'brine');
        if (kind === 'brine') {
          const pool = new Mesh(new PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2), this.brineSkin);
          pool.position.set(x, 0.012, y);
          this.brine.push(pool);
          this.solid.add(pool);
        }
        if (kind === 'wall') wall(tall, theme, x, y, random, battle);
        if (kind === 'rubble') rubble(tall, theme, x, y, random);
        if (kind === 'spikes') tall.crystals(palette.trim, 7, 0.36, 0.42, [x, -0.02, y]).crystals(0xb9d4d8, 4, 0.2, 0.55, [x, -0.02, y]);
      }
    }
    for (const mesh of this.meshes(ground, tall)) this.solid.add(mesh);
  }

  private meshes(ground: Shapes, tall: Shapes): Mesh[] {
    return [ground, tall].filter((shapes) => !shapes.empty).map((shapes) => {
      const mesh = new Mesh(shapes.build(), surface());
      mesh.castShadow = shapes === tall;
      mesh.receiveShadow = true;
      return inked(mesh);
    });
  }

  dispose(): void {
    release(this.root);
  }
}

/** Marks on the ground: where one can go, what an attack covers, what is about to be hit. */
export interface Marks {
  walk?: Iterable<number>;
  aim?: Iterable<number>;
  chosen?: Iterable<number>;
  danger?: Iterable<number>;
  rise?: Iterable<number>;
  exit?: Iterable<number>;
  flood?: Iterable<number>;
  /** Pale line of a shot that flies over a cell. */
  path?: Iterable<number>;
  /** Where a creature could go. */
  reach?: Iterable<number>;
  /** The cell chosen with the keyboard. */
  cursor?: Iterable<number>;
  /** Drawn as arrows, not on cells. */
  pushed?: readonly Pushed[];
}

export interface Pushed {
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** Stopped by something in that cell. */
  crash: boolean;
}

const LAYERS = ['walk', 'aim', 'chosen', 'danger', 'rise', 'exit', 'flood', 'path', 'reach', 'cursor'] as const;

export class Overlay {
  readonly mesh: Mesh;
  private readonly cells: Float32Array;
  private readonly skin: ShaderMaterial;

  constructor(private readonly w: number, private readonly h: number) {
    this.cells = new Float32Array(128);
    this.skin = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uTime: shared.uTime, uCells: { value: this.cells }, uW: { value: w } },
      vertexShader: 'varying vec2 vG; void main() { vG = position.xz + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vG; uniform float uTime, uW; uniform float uCells[128];
        bool has(float bits, float bit) { return mod(floor(bits / bit), 2.0) > 0.5; }
        void main() {
          vec2 cell = floor(vG), p = fract(vG) - 0.5;
          float bits = uCells[int(cell.y * uW + cell.x + 0.5)];
          if (bits < 0.5) discard;
          vec2 q = abs(p);
          float edge = max(q.x, q.y);
          float inside = 1.0 - smoothstep(0.44, 0.46, edge);
          float frame = inside * smoothstep(0.385, 0.405, edge);
          float corner = frame * step(0.22, min(q.x, q.y));
          float beat = 0.5 + 0.5 * sin(uTime * 4.0);
          vec4 c = vec4(0.0);
          if (has(bits, 32.0)) c = mix(c, vec4(0.55, 1.0, 0.6, 1.0), max(corner, inside * 0.12));
          if (has(bits, 64.0)) c = mix(c, vec4(0.25, 0.65, 0.95, 1.0), inside * (0.24 + (0.16 + 0.14 * beat) * step(0.5, fract((vG.y + sin(vG.x * 6.0) * 0.08) * 3.0 - uTime * 0.5))));
          if (has(bits, 16.0)) { float r = length(p); c = mix(c, vec4(0.75, 0.45, 1.0, 1.0), inside * max(smoothstep(0.05, 0.0, abs(r - 0.36 * fract(uTime * 0.6))) * 0.9, 0.24)); }
          if (has(bits, 1.0)) c = mix(c, vec4(0.22, 0.68, 1.0, 1.0), max(inside * 0.26, frame * 0.85));
          if (has(bits, 256.0)) c = mix(c, vec4(0.95, 0.92, 0.78, 1.0), inside * step(edge, 0.3) * step(0.25, edge) * step(0.12, min(q.x, q.y)) * 0.9);
          if (has(bits, 128.0)) c = mix(c, vec4(1.0, 0.5, 0.36, 1.0), inside * 0.3 * step(edge, 0.12 + 0.05 * beat));
          if (has(bits, 8.0)) {
            float stripe = smoothstep(0.42, 0.5, abs(fract((vG.x + vG.y) * 2.5 - uTime * 0.35) - 0.5) + 0.22);
            c = mix(c, vec4(1.0, 0.24, 0.16, 1.0), max(frame * 0.95, inside * (0.2 + 0.32 * stripe)));
          }
          // Red, but still a place to walk to: the blue frame stays.
          if (has(bits, 1.0) && has(bits, 8.0)) c = mix(c, vec4(0.4, 0.8, 1.0, 1.0), frame);
          if (has(bits, 2.0)) c = mix(c, vec4(1.0, 0.76, 0.3, 1.0), max(frame * 0.8, inside * 0.2));
          if (has(bits, 4.0)) c = mix(c, vec4(1.0, 0.95, 0.75, 1.0), has(bits, 8.0) && !has(bits, 2.0) ? corner : max(frame, inside * (0.22 + 0.16 * beat)));
          if (has(bits, 512.0)) c = mix(c, vec4(1.0), inside * step(0.3, edge) * step(0.2, min(q.x, q.y)));
          gl_FragColor = c;
          #include <colorspace_fragment>
        }`,
    });
    const plane = new PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(w / 2 - 0.5, 0.035, h / 2 - 0.5);
    this.mesh = new Mesh(plane, this.skin);
    this.mesh.renderOrder = 1;
  }

  set(marks: Marks): void {
    this.cells.fill(0);
    LAYERS.forEach((layer, bit) => {
      for (const i of new Set(marks[layer] ?? [])) if (i >= 0 && i < this.w * this.h) this.cells[i]! += 2 ** bit;
    });
  }
}

export const indexes = (b: Battle, cells: Iterable<{ x: number; y: number }>): number[] => [...cells].map((cell) => at(b, cell));
