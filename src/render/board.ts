import { AdditiveBlending, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, PlaneGeometry, ShaderMaterial, Sprite, SpriteMaterial, type Material, type Object3D } from 'three';
import { DIRS, step, type Cell } from '../core/grid';
import { Random } from '../core/random';
import { at, isAid, shining, terrain } from '../game/board';
import { helpAt } from '../game/helps';
import type { Battle, Prop } from '../game/state';
import { brought } from './brought';
import { Puppet } from './figures/puppet';
import { THINGS } from './figures/things';
import { gate, THRESHOLD, threshold } from './gate';
import { inked, LIGHT, penned, shared, surface } from './materials';
import { lookOf } from './landmarks';
import { floor, frames, rail, rubble, surroundings, track, wall } from './scenery';
import { Shapes, type Piece } from './shapes';
import type { Theme } from './themes';

const waterMaterial = (color: number): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { ...shared, uColor: { value: new Color(color) } },
    vertexShader: 'varying vec3 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */ `
      varying vec3 vAt; uniform vec3 uColor;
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
        color *= smoothstep(17.0, 6.0, length(p - vec2(3.0, 4.5)));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

/**
 * Brine is not water, and has to look like something else also without colours: a thick flat puddle with round corners
 * that lies on the floor, a crust of salt where it ends, and slow bubbles. It has no waves, and one cannot sink in it.
 */
const brineMaterial = (): ShaderMaterial =>
  new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: shared,
    // Ends: on which sides of a cell the puddle ends, in the order of the directions.
    vertexShader: 'attribute vec4 ends; varying vec3 vAt; varying vec4 vEnds; void main() { vAt = (modelMatrix * vec4(position, 1.0)).xyz; vEnds = ends; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vAt; varying vec4 vEnds;
      ${LIGHT}
      void main() {
        vec2 p = vAt.xz, cell = floor(p + 0.5), c = p - cell;
        vec4 gap = vec4(0.5 + c.y, 0.5 - c.x, 0.5 - c.y, 0.5 + c.x) + (1.0 - vEnds) * 9.0;
        vec2 q = min(gap.xy, gap.zw);
        // How far inside the puddle, with round corners and an edge that nobody drew with a ruler.
        float r = 0.3, far = q.x < r && q.y < r ? r - length(r - q) : min(q.x, q.y);
        far += (vnoise(p * 4.3 + 3.0) - 0.5) * 0.09 - 0.03;
        float fine = fwidth(p.x) + 0.002;
        float solid = smoothstep(0.0, fine, far);
        // Paint in two flat tones, the thicker one in the middle.
        float deep = step(0.24, far + (vnoise(p * 2.3) - 0.5) * 0.16);
        vec3 color = mix(vec3(0.16, 0.225, 0.03), vec3(0.085, 0.145, 0.02), deep);
        // Bubbles that come up here and there, stay for a while and are gone.
        vec2 g = floor(p * 2.7), b = fract(p * 2.7) - 0.5;
        float luck = hash21(g + 5.0), life = fract(uTime * 0.13 + luck * 7.0);
        float size = (0.13 + 0.17 * luck) * smoothstep(0.0, 0.35, life) * step(life, 0.88) * step(0.45, luck) * step(0.16, far);
        float round2 = length(b - (vec2(hash21(g), hash21(g + 9.0)) - 0.5) * 0.3) - size;
        float ink = size > 0.02 ? 1.0 - smoothstep(0.028, 0.028 + fine * 2.7, abs(round2)) : 0.0;
        color = mix(color, vec3(0.27, 0.35, 0.08), size > 0.02 && round2 < 0.0 ? 1.0 : 0.0);
        // The crust: lumps of salt along the edge, with a line of ink on their inner side.
        float crust = 0.05 + 0.06 * vnoise(p * 9.0 + 31.0);
        color = mix(color, vec3(0.6, 0.64, 0.46), 1.0 - smoothstep(crust - fine, crust, far));
        ink = max(ink, 1.0 - smoothstep(0.011, 0.011 + fine, abs(far - crust)));
        ink = max(ink, 1.0 - smoothstep(0.016, 0.016 + fine, far));
        vec3 lamps = lampLight(vAt, vec3(0.0, 1.0, 0.0));
        float bright = max(lamps.r, max(lamps.g, lamps.b));
        color *= 0.72 + 0.3 * smoothstep(0.2, 0.24, bright) + 0.4 * smoothstep(0.55, 0.6, bright);
        color = mix(color, vec3(0.004, 0.005, 0.01), ink * 0.85);
        gl_FragColor = vec4(mist(color, vAt, lamps + 0.35), solid);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

/** All brine of the board as one flat shape. */
const puddles = (battle: Battle, cells: readonly Cell[]): BufferGeometry => {
  const position: number[] = [];
  const ends: number[] = [];
  for (const cell of cells) {
    const open = DIRS.map((dir) => (terrain(battle, step(cell, dir)) === 'brine' ? 0 : 1));
    for (const [dx, dy] of [[-0.5, -0.5], [-0.5, 0.5], [0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) {
      position.push(cell.x + dx, 0.012, cell.y + dy);
      ends.push(...open);
    }
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(position, 3)).setAttribute('ends', new Float32BufferAttribute(ends, 4));
};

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
  set: (prop: Prop, swallowed?: boolean) => void;
  /** It was hit. */
  shake: () => void;
  update: (dt: number) => void;
}

/** From the ground to the top of a lamp, as tall as it has to be to look right from above. */
export const LAMP_HEIGHT = 1.55;

/** Frees what the graphics card holds for everything under an object. */
export const release = (root: Object3D): void =>
  root.traverse((child) => {
    // All sprites share one shape that belongs to Three.js.
    if (child instanceof Mesh) child.geometry.dispose();
    if (child instanceof Mesh || child instanceof Sprite) for (const material of [child.material].flat() as Material[]) material.dispose();
  });

export const propView = (prop: Prop): PropView => {
  const { kind } = prop;
  // Creatures walk over chests, so a chest is always behind them.
  const puppet = new Puppet(kind, THINGS[kind], prop.hp === undefined ? 1 : 1.35, kind === 'lamp' ? 0.2 : prop.hp === undefined ? 0.27 : 0.36, 0.16, undefined, kind === 'crate' || isAid(prop) ? 1.9 : 2);
  const glow = kind === 'barrel' || (prop.hp !== undefined && kind !== 'stove') ? null : glowSprite(kind === 'lamp' || kind === 'stove' ? 0xffa040 : 0xffd98a, 1, 0.2);
  if (glow) {
    glow.position.set(0, kind === 'lamp' ? 1 : 0.4, 0.16);
    puppet.root.add(glow);
  }
  puppet.root.position.set(prop.x, 0, prop.y);
  let shaken = 0;
  const view: PropView = {
    root: puppet.root,
    shake: () => { shaken = 0.4; },
    update: (dt) => {
      if (shaken <= 0) return;
      shaken = Math.max(0, shaken - dt);
      puppet.root.position.x = prop.x + Math.sin(shaken * 50) * shaken * 0.16;
    },
    set: ({ lit, hp, worked }, swallowed = false) => {
      puppet.put(kind === 'lamp' ? (lit ? 'lit' : 'out') : kind === 'pump' ? (worked === undefined ? 'ready' : 'spent') : hp === 0 ? 'broken' : hp !== undefined && hp * 2 <= (prop.maxHp ?? 0) ? 'cracked' : 'whole', 0, 3);
      if (glow && kind === 'stove') glow.visible = hp !== 0;
      puppet.show();
      if (kind !== 'lamp' || !glow) return;
      glow.visible = lit;
      glow.scale.setScalar(swallowed ? 0.85 : 1.9);
      glow.material.opacity = swallowed ? 1 : 0.6;
    },
  };
  view.set(prop);
  return view;
};

/** The ground, walls and everything around the board. */
export class BoardView {
  readonly root = new Group();
  private readonly solid = new Group();
  private readonly brineSkin = brineMaterial();
  private readonly sea: Mesh;
  /** Crystals by cell, dark and shining. */
  private readonly crystals = new Map<number, readonly [Mesh, Mesh]>();
  /** What has been drawn already, by cell, and for what. */
  private readonly cells = new Map<number, { key: string; ground: Piece | null; tall: Piece | null }>();

  constructor(battle: Battle, private readonly theme: Theme) {
    const palette = lookOf(theme, battle);
    this.sea = new Mesh(new PlaneGeometry(48, 48).rotateX(-Math.PI / 2), waterMaterial(palette.water));
    this.sea.position.set(battle.w / 2, -0.42, battle.h / 2);
    this.root.add(this.sea, this.solid);
    const ground = new Shapes(battle.w * 31 + battle.h);
    const tall = new Shapes(battle.w * 17 + battle.h);
    surroundings(ground, tall, battle, theme);
    gate(tall, battle, theme);
    for (const mesh of this.meshes(ground, tall)) this.root.add(mesh);
    this.rebuild(battle);
  }

  /** Builds the ground of the board again, not what lies around it. Needed when the sea takes a row, brine is spilled or rubble breaks. */
  rebuild(battle: Battle): void {
    this.crystals.clear();
    for (const child of [...this.solid.children]) {
      this.solid.remove(child);
      (child as Mesh).geometry.dispose();
      if ((child as Mesh).material !== this.brineSkin) ((child as Mesh).material as Material).dispose();
    }
    const [ground, tall] = [new Shapes(), new Shapes()];
    const brine: Cell[] = [];
    for (let y = 0; y < battle.h; y++) {
      for (let x = 0; x < battle.w; x++) {
        const kind = terrain(battle, { x, y });
        if (kind === 'water') continue;
        if (kind === 'brine') brine.push({ x, y });
        if (kind === 'crystal') this.crystal(battle, x, y);
        const cell = this.cell(battle, x, y);
        ground.put(cell.ground);
        tall.put(cell.tall);
      }
    }
    if (brine.length > 0) {
      const pools = new Mesh(puddles(battle, brine), this.brineSkin);
      // Under the shadows of people and the marks on the cells.
      pools.renderOrder = -1;
      this.solid.add(pools);
    }
    for (const mesh of this.meshes(ground, tall)) this.solid.add(mesh);
    this.shine(shining(battle));
  }

  /** What stands on one cell. Drawing a whole board takes a slow phone the sixth part of a second, which nobody has when the sea takes a row, so what has not changed is kept. */
  private cell(battle: Battle, x: number, y: number): { ground: Piece | null; tall: Piece | null } {
    const { theme } = this;
    const kind = terrain(battle, { x, y });
    const own = helpAt(battle, { x, y })?.kind;
    // Walls are what no battle changes. Everything else looks at its own cell only, except for the frames of a sunken ship, which end at the water.
    const key = [kind, own, terrain(battle, { x, y: y - 1 }) === 'water'].join();
    const place = at(battle, { x, y });
    const known = this.cells.get(place);
    if (known?.key === key) return known;
    const palette = lookOf(theme, battle);
    const ground = new Shapes(place * 31 + 1);
    const tall = new Shapes(place * 17 + 1);
    const random = Random.for(x, y, theme.length * 77);
    // It swims, and no rail goes around it.
    if (kind === 'raft') brought('raft', ground, tall, x, y);
    else {
      // What one sees between the stones: shade, not the sea.
      ground.box(theme === 'pier' ? 0x2b1d14 : 0x191d24, 1, 0.08, 1, { at: [x, -0.17, y], shade: 0 });
      floor(ground, theme, x, y, random, kind === 'exit' ? THRESHOLD : random.pick(palette.floor), kind === 'brine', palette.drawn);
      if (kind === 'exit') threshold(ground, battle, x, y);
      if (theme === 'mine') track(ground, battle, x, y, random);
      if (palette.drawn === 'sunken') frames(ground, battle, x, y);
      if (own === 'line') brought(own, ground, tall, x, y);
      else rail(tall, battle, theme, x, y);
      if (kind === 'wall') wall(tall, theme, x, y, random, battle);
      if (kind === 'rubble' && own) brought(own, ground, tall, x, y);
      else if (kind === 'rubble') rubble(tall, theme, x, y, random);
      if (kind === 'spikes') tall.crystals(palette.trim, 7, 0.36, 0.42, [x, -0.02, y]).crystals(0xb9d4d8, 4, 0.2, 0.55, [x, -0.02, y]);
    }
    const cell = { key, ground: ground.piece(), tall: tall.piece() };
    this.cells.set(place, cell);
    return cell;
  }

  private crystal(battle: Battle, x: number, y: number): void {
    const [dark, lit] = [false, true].map((on) => {
      const shapes = new Shapes(x * 13 + y * 7);
      shapes.crystals(on ? 0x4fb4f2 : 0x4a70aa, 6, 0.36, 0.8, [x, -0.02, y]).crystals(on ? 0xa8e2ff : 0x7299cf, 3, 0.18, 1.05, [x, -0.02, y]);
      const mesh = new Mesh(shapes.build(), surface(on ? { emissive: 0x174a78 } : {}));
      mesh.castShadow = !on;
      inked(mesh);
      this.solid.add(mesh);
      return mesh;
    });
    this.crystals.set(at(battle, { x, y }), [dark!, lit!]);
  }

  /** Which crystals shine now. */
  shine(cells: readonly number[]): void {
    for (const [i, [dark, lit]] of this.crystals) {
      lit.visible = cells.includes(i);
      dark.visible = !lit.visible;
    }
  }

  private meshes(ground: Shapes, tall: Shapes): Mesh[] {
    return [ground, tall].filter((shapes) => !shapes.empty).map((shapes) => {
      const mesh = new Mesh(shapes.build(), surface());
      mesh.castShadow = shapes === tall;
      mesh.receiveShadow = true;
      inked(mesh);
      // The ground has gaps between its stones, which are lines enough.
      if (shapes === tall) mesh.add(penned(shapes.edges));
      return mesh;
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
  /** Gets light from what is being aimed. */
  lit?: Iterable<number>;
  /** Whoever walks there is still hit by a creature that goes after them. */
  hunted?: Iterable<number>;
  /** Red, but not about whoever is chosen, and nowhere they could go: it steps back a little. */
  faint?: Iterable<number>;
  /** A ring on the open sea. */
  wet?: Iterable<number>;
  /** The cell chosen with the keyboard. */
  cursor?: Iterable<number>;
  /** Where a creature stands that the attack in hand can hit. Its feet hide most of the frame, so it has a stronger one. */
  prey?: Iterable<number>;
  /** What is being talked about. Its frame is seen through whatever stands there. */
  here?: Iterable<number>;
  /** Beside a lamp or a pump that was tapped: it works from here. Two soles. */
  stand?: Iterable<number>;
  /** What barrels roll along to get to what tilts the ship, while that is talked about. */
  lane?: Iterable<number>;
  /** What a hint is about: rings of lamp light around it, as wide as it is, and not on cells. */
  glow?: readonly { x: number; y: number; size: number }[];
  /** Drawn as arrows, not on cells. */
  pushed?: readonly Pushed[];
}

export interface Pushed {
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** Stopped by something in that cell. */
  crash: boolean;
  /** The deck does this, not an attack: one cell, or a long way for what is round. */
  slides?: 'slides' | 'rolls';
  /** The rising sea does it, and nobody's blow. */
  swept?: boolean;
  /** Known already, and about somebody else than the one who is being thought about. */
  faint?: boolean;
}

const LAYERS = ['walk', 'aim', 'chosen', 'danger', 'rise', 'exit', 'flood', 'path', 'reach', 'cursor', 'lit', 'hunted', 'faint', 'wet', 'stand', 'lane'] as const;

export class Overlay {
  readonly mesh: Mesh;
  private readonly cells: Float32Array;
  private readonly skin: ShaderMaterial;

  /** On a blue floor the blue of the cells has to be another one. */
  constructor(private readonly w: number, private readonly h: number, blue: boolean) {
    this.cells = new Float32Array(128);
    this.skin = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uTime: shared.uTime, uCells: { value: this.cells }, uW: { value: w }, uWalk: { value: new Color(...(blue ? [0.44, 0.88, 1] : [0.22, 0.68, 1]) as [number, number, number]) }, uEdge: { value: blue ? 1 : 0 } },
      vertexShader: 'varying vec2 vG; void main() { vG = position.xz + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vG; uniform float uTime, uW, uEdge; uniform vec3 uWalk; uniform float uCells[128];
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
          // The lane of what tilts the ship. Pink, which nothing else here is: a wash under the other marks, and rails on top of them.
          if (has(bits, 32768.0)) c = vec4(1.0, 0.42, 0.78, inside * 0.3);
          if (has(bits, 1024.0)) c = mix(c, vec4(1.0, 0.84, 0.42, 1.0), max(inside * 0.55, corner * 0.9));
          if (has(bits, 32.0)) c = mix(c, vec4(0.55, 1.0, 0.6, 1.0), max(corner, inside * 0.12));
          if (has(bits, 64.0)) c = mix(c, vec4(0.25, 0.65, 0.95, 1.0), inside * (0.36 + (0.3 + 0.2 * beat) * step(0.5, fract((vG.y + sin(vG.x * 6.0) * 0.08) * 3.0 - uTime * 0.5))));
          // On the open sea there is no stone to glow: the water goes dark over what is below, and waves run away from it.
          if (has(bits, 8192.0)) {
            float turn = atan(p.y, p.x), r = length(p) + 0.012 * sin(turn * 5.0 + uTime * 1.6);
            float wave = 0.2 + 0.26 * fract(uTime * 0.35);
            c = mix(c, vec4(0.02, 0.05, 0.12, 1.0), smoothstep(0.42, 0.3, r) * 0.6);
            c = mix(c, vec4(0.72, 0.93, 0.95, 1.0), smoothstep(0.022, 0.01, abs(r - wave)) * smoothstep(0.47, 0.34, wave) * step(-0.35, sin(turn * 3.0 + 1.0)) * 0.85);
          }
          if (has(bits, 16.0)) { float r = length(p); c = mix(c, vec4(0.75, 0.45, 1.0, 1.0), inside * max(max(smoothstep(0.05, 0.0, abs(r - 0.36 * fract(uTime * 0.6))) * 0.9, smoothstep(0.035, 0.015, abs(r - 0.4)) * 0.85), has(bits, 8192.0) ? 0.0 : 0.24)); }
          if (has(bits, 1.0)) {
            c = mix(c, vec4(uWalk, 1.0), max(inside * 0.26, frame * (0.85 + 0.12 * uEdge)));
            // There it also has a line of ink along the inner side, as everything that is drawn has.
            c = mix(c, vec4(0.03, 0.05, 0.1, 1.0), uEdge * 0.8 * smoothstep(0.35, 0.36, edge) * (1.0 - smoothstep(0.385, 0.4, edge)));
          }
          // The blue frame of a place to walk to, with a red cross: no shelter there.
          if (has(bits, 2048.0)) c = mix(c, vec4(1.0, 0.36, 0.26, 1.0), inside * step(edge, 0.2) * step(abs(q.x - q.y), 0.055) * 0.95);
          if (has(bits, 256.0)) c = mix(c, vec4(0.95, 0.92, 0.78, 1.0), inside * step(edge, 0.3) * step(0.25, edge) * step(0.12, min(q.x, q.y)) * 0.9);
          if (has(bits, 128.0)) c = mix(c, vec4(1.0, 0.5, 0.36, 1.0), inside * 0.3 * step(edge, 0.12 + 0.05 * beat));
          if (has(bits, 8.0)) {
            // On the green of a way out it takes more red.
            float far = has(bits, 4096.0) ? 0.62 : 1.0;
            float stripe = smoothstep(0.42, 0.5, abs(fract((vG.x + vG.y) * 2.5 - uTime * 0.35) - 0.5) + 0.22);
            c = mix(c, vec4(1.0, 0.24, 0.16, 1.0), max(frame * 0.95, inside * ((has(bits, 32.0) ? 0.5 : 0.2) + 0.32 * stripe)) * far);
            // Hatched with ink as well: not everybody sees red, but everybody sees dark lines.
            float slope = abs(fract((vG.x + vG.y) * 2.5 - uTime * 0.35) - 0.5);
            float ink = max(1.0 - smoothstep(0.05, 0.09, slope), smoothstep(0.355, 0.37, edge) * (1.0 - smoothstep(0.385, 0.4, edge)));
            c = mix(c, vec4(0.09, 0.03, 0.05, 1.0), inside * (1.0 - frame) * ink * 0.72 * far);
          }
          // Red, but still a place to walk to: the blue frame stays, and within it there is a red one as strong as that, with a line of ink between them.
          if (has(bits, 1.0) && has(bits, 8.0)) {
            c = mix(c, vec4(1.0, 0.2, 0.13, 1.0), inside * 0.3);
            c = mix(c, vec4(1.0, 0.27, 0.18, 1.0), smoothstep(0.29, 0.3, edge) * (1.0 - smoothstep(0.37, 0.38, edge)));
            c = mix(c, vec4(0.05, 0.03, 0.07, 1.0), smoothstep(0.37, 0.38, edge) * (1.0 - smoothstep(0.395, 0.405, edge)));
            c = mix(c, vec4(max(uWalk, vec3(0.4, 0.8, 1.0)), 1.0), inside * smoothstep(0.395, 0.405, edge));
          }
          if (has(bits, 2.0)) c = mix(c, vec4(1.0, 0.76, 0.3, 1.0), max(frame * 0.8, inside * 0.2));
          if (has(bits, 4.0)) c = mix(c, vec4(1.0, 0.95, 0.75, 1.0), has(bits, 8.0) && !has(bits, 2.0) ? corner : max(frame, inside * (0.22 + 0.16 * beat)));
          if (has(bits, 512.0)) c = mix(c, vec4(1.0), inside * step(0.3, edge) * step(0.2, min(q.x, q.y)));
          // Where to stand: the soles of two boots in ink and lamp yellow. No frame, so that it is neither a walk nor an aim.
          if (has(bits, 16384.0)) {
            vec2 foot = vec2(q.x - 0.14, p.y + sign(p.x) * 0.05);
            float sole = min((length((foot - vec2(0.0, -0.07)) / vec2(0.095, 0.15)) - 1.0) * 0.095, length(foot - vec2(0.0, 0.16)) - 0.07);
            c = mix(c, vec4(0.07, 0.04, 0.09, 1.0), 1.0 - smoothstep(0.045, 0.055, sole));
            c = mix(c, vec4(1.0, 0.85, 0.25, 1.0), 1.0 - smoothstep(-0.005, 0.005, sole));
          }
          if (has(bits, 32768.0)) {
            float dash = step(0.3, fract(vG.x * 2.0 + 0.15)), rail = abs(q.y - 0.325);
            c = mix(c, vec4(0.08, 0.03, 0.09, 1.0), dash * (1.0 - smoothstep(0.052, 0.062, rail)));
            c = mix(c, vec4(1.0, 0.45, 0.8, 1.0), dash * (1.0 - smoothstep(0.03, 0.04, rail)));
          }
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
