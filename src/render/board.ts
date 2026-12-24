import { AdditiveBlending, CanvasTexture, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Sprite, SpriteMaterial, type Material, type Object3D } from 'three';
import { Random } from '../core/random';
import { at, terrain } from '../game/board';
import type { Battle, Prop } from '../game/state';
import { inked, LIGHT, shared, surface } from './materials';
import { Shapes } from './shapes';

export type Theme = 'pier' | 'town' | 'works' | 'chapel' | 'mine' | 'tower';

interface Palette {
  floor: readonly number[];
  wall: number;
  trim: number;
  rubble: number;
  /** What lies around the board. */
  around: 'sea' | 'land';
  ground: number;
  water: number;
}

export const PALETTES: Record<Theme, Palette> = {
  pier: { floor: [0x8a6644, 0x956f4a, 0x7c5a3b], wall: 0x96582f, trim: 0xc9a25a, rubble: 0x5b4a3a, around: 'sea', ground: 0x3b4a4c, water: 0x0d3440 },
  town: { floor: [0x7b8580, 0x858f88, 0x707a77], wall: 0xa0533f, trim: 0xa9b8b2, rubble: 0x6b6d6a, around: 'land', ground: 0x566064, water: 0x0f3a42 },
  works: { floor: [0x93a3a0, 0x9dada8, 0x879694], wall: 0x85502f, trim: 0xb86a32, rubble: 0x9c8258, around: 'land', ground: 0x7e8b8e, water: 0x13444c },
  chapel: { floor: [0x686a86, 0x737595, 0x5d5f79], wall: 0x858aa0, trim: 0xc4cbc9, rubble: 0x6a5240, around: 'sea', ground: 0x434b55, water: 0x0c2f3e },
  mine: { floor: [0x4f5c74, 0x586780, 0x475369], wall: 0x5d6c86, trim: 0xcfe0e2, rubble: 0x6a5842, around: 'land', ground: 0x333a45, water: 0x0a2c3b },
  tower: { floor: [0x8f8468, 0x9b9073, 0x81775e], wall: 0xb0412f, trim: 0xe6e3d8, rubble: 0x6f665c, around: 'sea', ground: 0x4a4b4c, water: 0x0b3040 },
};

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
  set: (lit: boolean) => void;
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
    set: (lit) => {
      glow.visible = lit;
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
    this.rebuild(battle);
  }

  /** Builds the ground again. Needed only when the sea takes a row or brine is spilled. */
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
        this.floor(ground, theme, x, y, random, kind === 'exit' ? 0xb99a5a : random.pick(palette.floor), kind === 'brine');
        if (kind === 'brine') {
          const pool = new Mesh(new PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2), this.brineSkin);
          pool.position.set(x, 0.012, y);
          this.brine.push(pool);
          this.solid.add(pool);
        }
        if (kind === 'wall') this.wall(tall, theme, x, y, random, battle);
        if (kind === 'rubble') this.rubble(tall, theme, x, y, random);
        if (kind === 'spikes') tall.crystals(palette.trim, 7, 0.36, 0.42, [x, -0.02, y]).crystals(0xb9d4d8, 4, 0.2, 0.55, [x, -0.02, y]);
      }
    }
    this.surroundings(ground, tall, battle);
    const floorMesh = new Mesh(ground.build(), surface());
    floorMesh.receiveShadow = true;
    this.solid.add(inked(floorMesh));
    if (!tall.empty) {
      const mesh = new Mesh(tall.build(), surface());
      mesh.castShadow = mesh.receiveShadow = true;
      this.solid.add(inked(mesh));
    }
  }

  private floor(s: Shapes, theme: Theme, x: number, y: number, random: Random, color: number, sunk: boolean): void {
    const top = sunk ? -0.05 : 0;
    if (theme === 'pier') {
      for (let i = 0; i < 4; i++) s.box(color, 0.98, 0.09, 0.225, { at: [x + random.range(-0.012, 0.012), top - 0.045 + random.range(-0.012, 0), y - 0.375 + i * 0.25], shade: 0.5 });
      s.box(0x3a2d23, 0.12, 0.7, 0.12, { at: [x - 0.36, -0.42, y] });
      return;
    }
    if (theme === 'town' || theme === 'chapel') {
      const split = random.range(-0.15, 0.15);
      s.box(color, 0.47 + split, 0.4, 0.96, { at: [x - 0.245 + split / 2, top - 0.2 + random.range(-0.02, 0), y], shade: 0.6 });
      s.box(color, 0.47 - split, 0.4, 0.96, { at: [x + 0.245 + split / 2, top - 0.2 + random.range(-0.02, 0), y], shade: 0.6 });
      return;
    }
    s.taper(color, 0.985, 0.4, 0.985, 0.97, { at: [x, top - 0.2 + random.range(-0.018, 0), y], shade: 0.6 });
    if (theme !== 'tower' && !sunk && random.chance(0.3)) s.crystals(PALETTES[theme].trim, 3, 0.08, 0.1, [x + random.range(-0.35, 0.35), -0.02, y + random.range(-0.35, 0.35)]);
  }

  private wall(s: Shapes, theme: Theme, x: number, y: number, random: Random, battle: Battle): void {
    const { wall, trim } = PALETTES[theme];
    // Walls in the front rows are lower, so that nobody disappears behind them.
    const front = y >= battle.h - 3 && y < battle.h;
    const open = (dx: number, dy: number): boolean => terrain(battle, { x: x + dx, y: y + dy }) !== 'wall';
    // The same goes for a wall with a cell behind it that somebody can stand on.
    const hides = y > 0 && open(0, -1);
    const h = front ? 0.3 : (hides ? 0.44 : 0.72) + random.range(0, hides ? 0.06 : 0.12);
    if (theme === 'pier') {
      // Stacked cargo.
      s.box(wall, 0.84, 0.46, 0.84, { at: [x, 0.23, y], turn: [0, random.range(-0.06, 0.06), 0] });
      for (const z of [-0.3, 0.3]) s.box(trim, 0.87, 0.07, 0.07, { at: [x, 0.36, y + z] }).box(trim, 0.87, 0.07, 0.07, { at: [x, 0.09, y + z] });
      if (front) return;
      if (random.chance(0.6)) s.box(0x4e6d72, 0.52, 0.32, 0.5, { at: [x + random.range(-0.1, 0.1), 0.62, y], turn: [0, random.range(-0.5, 0.5), 0] });
      else s.tube(trim, 0.2, 0.24, 0.14, 8, { at: [x, 0.53, y] });
      return;
    }
    if (theme === 'mine') {
      const high = h + (hides && !front ? 0.1 : 0.25);
      s.taper(wall, 1.02, high, 1.02, front ? 0.85 : 0.72, { at: [x, high / 2, y], rough: 0.09, shade: 0.55 });
      if (random.chance(0.55)) s.crystals(trim, 5, 0.22, 0.4, [x + random.range(-0.15, 0.15), h + 0.1, y]);
      return;
    }
    s.box(wall, 1, h, 1, { at: [x, h / 2, y], shade: 0.55 });
    if (theme === 'works') {
      s.box(trim, 1.02, 0.07, 1.02, { at: [x, h * 0.35, y] }).tube(trim, 0.1, 0.1, 1.0, 7, { at: [x, h + 0.09, y + 0.2], turn: [0, 0, Math.PI / 2] });
      if (random.chance(0.4)) s.tube(0x3f474a, 0.16, 0.16, 0.12, 8, { at: [x, h + 0.06, y - 0.2] });
      return;
    }
    s.box(trim, 1.06, 0.09, 1.06, { at: [x, h + 0.03, y] });
    if (open(0, 1) && !front) for (let i = 0; i < 3; i++) s.box(theme === 'town' ? 0x8f6254 : 0x868c96, 0.26, 0.11, 0.04, { at: [x - 0.3 + i * 0.3 + random.range(-0.03, 0.03), 0.18 + (i % 2) * 0.22, y + 0.5], shade: 0.1 });
    if (theme === 'tower' && open(0, 1) && !front) s.box(trim, 1.01, 0.22, 0.04, { at: [x, h * 0.55, y + 0.5] });
    if (theme === 'chapel' && random.chance(0.3)) s.crystals(0xdfe8e6, 5, 0.25, 0.35, [x, h, y]);
  }

  private rubble(s: Shapes, theme: Theme, x: number, y: number, random: Random): void {
    const { rubble, trim } = PALETTES[theme];
    if (theme === 'works') {
      // Sacks of salt that nobody came for. Heaps looked too much like spikes.
      for (const [dx, high, dy, turn] of [[-0.21, 0.13, -0.16, 0.15], [0.22, 0.13, -0.1, -0.2], [-0.02, 0.13, 0.22, 1.5], [0.02, 0.36, -0.02, 0.6]] as const) {
        s.box(rubble, 0.4, 0.24, 0.52, { at: [x + dx, high, y + dy], turn: [0, turn, 0], rough: 0.03 }).box(0x5d4630, 0.42, 0.03, 0.06, { at: [x + dx, high + 0.12, y + dy], turn: [0, turn, 0] });
      }
      return;
    }
    if (theme === 'pier') {
      s.ring(0xa58a5c, 0.24, 0.07, { at: [x, 0.07, y], turn: [Math.PI / 2, 0, 0] }).ring(0x94794c, 0.22, 0.07, { at: [x, 0.17, y], turn: [Math.PI / 2, 0, 0] }).box(rubble, 0.2, 0.4, 0.2, { at: [x, 0.2, y] });
      return;
    }
    if (theme === 'chapel') {
      s.box(rubble, 0.92, 0.07, 0.26, { at: [x, 0.24, y + 0.06] }).box(rubble, 0.92, 0.34, 0.06, { at: [x, 0.36, y - 0.14] }).box(rubble, 0.07, 0.26, 0.3, { at: [x - 0.38, 0.13, y] }).box(rubble, 0.07, 0.26, 0.3, { at: [x + 0.38, 0.13, y] });
      return;
    }
    for (let i = 0; i < 5; i++) s.box(i === 4 ? trim : rubble, random.range(0.18, 0.4), random.range(0.14, 0.3), random.range(0.18, 0.36), { at: [x + random.range(-0.26, 0.26), 0.1 + (i > 2 ? 0.14 : 0), y + random.range(-0.26, 0.26)], turn: [random.range(-0.3, 0.3), random.range(0, 3), random.range(-0.3, 0.3)], rough: 0.02 });
  }

  /** Beyond the edge: posts and rocks in the sea, or dark ground with whatever the place is known for. */
  private surroundings(ground: Shapes, tall: Shapes, battle: Battle): void {
    const palette = PALETTES[this.theme];
    const random = Random.for(battle.w, battle.h, 5);
    const outside = (x: number, y: number): boolean => x < 0 || y < 0 || x >= battle.w || y >= battle.h;
    for (let y = -5; y < battle.h + 4; y++) {
      for (let x = -5; x < battle.w + 5; x++) {
        if (!outside(x, y)) continue;
        const gap = Math.max(-x, x - battle.w + 1, -y, y - battle.h + 1);
        if (palette.around === 'land') {
          ground.taper(palette.ground, 1.04, 0.5, 1.04, 0.94, { at: [x, -0.3 - gap * 0.03 + random.range(-0.05, 0.03), y], rough: 0.03, shade: 0.5 });
          if (random.chance(0.16)) tall.crystals(palette.trim, 4, 0.2, 0.4, [x, -0.08, y]);
          // Nothing tall in front of the board, or it would cover the first row.
          else if (gap > 1 && y < battle.h && random.chance(0.22)) this.wall(tall, this.theme, x, y, random, battle);
        } else if (gap > 1 && random.chance(0.13)) {
          tall.ball(0x39464a, 0.42, 1, { at: [x, -0.4, y], size: [1.1, 0.7, 1], rough: 0.08 });
          if (random.chance(0.5)) tall.crystals(0xb9cfd0, 4, 0.2, 0.4, [x, -0.2, y]);
        } else if (gap === 1 && y > -2 && y < battle.h && (x === -1 || x === battle.w) && y % 3 === 1) {
          tall.tube(0x4a3a2c, 0.09, 0.1, 0.95, 7, { at: [x + (x < 0 ? 0.35 : -0.35), -0.1, y] }).tube(0xdfe8e6, 0.1, 0.1, 0.06, 7, { at: [x + (x < 0 ? 0.35 : -0.35), 0.38, y] });
        }
      }
    }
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
