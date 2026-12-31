import { BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, LessStencilFunc, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, NotEqualStencilFunc, ReplaceStencilOp, ShaderMaterial, SRGBColorSpace, type IUniform } from 'three';
import { INK } from '../../ui/drawn';
import { paint } from '../cels';
import { LIGHT, shared, type SurfaceUniforms } from '../materials';
import { PITCH } from '../stage';
import type { Figure, Mood } from './figure';

/**
 * A figure made of drawings, as in a cut-out film: an arm, a leg, a head are pictures that turn around
 * their joints. On the screen it looks exactly as on paper. For everything that may hide it, it stands
 * upright on the board and is as much taller as it has to be to look like that from above.
 */

/** One picture. Its joint is at 0, 0; y grows downwards, as in every SVG. */
export interface Part {
  /** Left, top, width, height. */
  box: readonly [number, number, number, number];
  draw: string;
  /** Drawings made in another size, such as the heads of the portraits. */
  scale?: number;
  /** Where the joint is in the drawing, before scaling. */
  joint?: readonly [number, number];
  /** Never reaches over the edge of what it lies on, so it needs no line around it. */
  inside?: boolean;
}
export type Parts = Record<string, Part>;

/** Figure units for one cell of the board. */
export const UNITS = 285;
const STRETCH = 1 / Math.cos(PITCH);
/** Pixels of the sheet for one unit. */
const FINE = 1.15;
/** Bosses fill two cells. Fewer pixels for each unit are enough for them. */
export const COARSE = 0.8;
/** How much the line around the whole figure is wider than the lines inside, on each side. */
const CONTOUR = 4.6;
const INNER = 1.4;
const GAP = 2;
/** Room around a drawing for that line. */
const ROOM = 8;
const SHEET = 1024;
const LAYERS = ['line', 'paint'] as const;

const roomy = ({ box: [x, y, w, h] }: Part): Part['box'] => [x - ROOM, y - ROOM, w + 2 * ROOM, h + 2 * ROOM];

type Spot = readonly [u0: number, v0: number, u1: number, v1: number];
interface Sheet {
  texture: CanvasTexture;
  /** Where there is ink or paint, in every fourth pixel both ways. Read when a finger asks for the first time. */
  solid: () => { w: number; h: number; full: Uint8Array } | null;
  paint: Record<string, Spot>;
  line: Record<string, Spot>;
}

/** The same drawing as one dark shape, a little larger: the line around it. */
const shadowOf = (draw: string, scale: number): string =>
  draw.replace(/fill="(?!none)[^"]*"/g, `fill="${INK}"`).replace(/stroke="[^"]*"/g, `stroke="${INK}"`).replace(/(fill-)?opacity="[^"]*"/g, '').replace(/stroke-width="([\d.]+)"/g, (_, w: string) => `stroke-width="${(Number(w) * INNER + (CONTOUR * 2) / scale).toFixed(2)}"`);
const bolder = (draw: string): string => draw.replace(/stroke-width="([\d.]+)"/g, (_, w: string) => `stroke-width="${(Number(w) * INNER).toFixed(2)}"`);

/** Puts all pictures of a figure on one sheet. */
export const layOut = (parts: Parts, fine = FINE): { svg: string; width: number; height: number; paint: Record<string, Spot>; line: Record<string, Spot> } => {
  const cells = Object.entries(parts).flatMap(([name, part]) => LAYERS.filter((layer) => layer === 'paint' || !part.inside).map((layer) => ({ name, part, layer, w: roomy(part)[2] + 2 * GAP, h: roomy(part)[3] + 2 * GAP })));
  cells.sort((a, b) => b.h - a.h);
  const wide = SHEET / fine;
  // From the highest to the lowest: each goes into the first row that still has room for it.
  const rows: { x: number; y: number }[] = [];
  let bottom = 0;
  const placed = cells.map((cell) => {
    let row = rows.find(({ x }) => x + cell.w <= wide);
    if (!row) {
      rows.push(row = { x: 0, y: bottom });
      bottom += cell.h;
    }
    const at = { ...cell, x: row.x, y: row.y };
    row.x += cell.w;
    return at;
  });
  const high = Math.ceil(bottom);
  const spots: Record<'line' | 'paint', Record<string, Spot>> = { line: {}, paint: {} };
  const svg = placed.map(({ name, part, layer, x: cx, y: cy }) => {
    const [bx, by, bw, bh] = roomy(part);
    const { scale = 1, joint: [jx, jy] = [0, 0] } = part;
    spots[layer][name] = [(cx + GAP) / wide, 1 - (cy + GAP) / high, (cx + GAP + bw) / wide, 1 - (cy + GAP + bh) / high];
    return `<svg x="${cx + GAP}" y="${cy + GAP}" width="${bw}" height="${bh}" viewBox="${bx} ${by} ${bw} ${bh}"><g transform="scale(${scale}) translate(${-jx} ${-jy})">${layer === 'line' ? shadowOf(part.draw, scale) : bolder(part.draw)}</g></svg>`;
  });
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET}" height="${Math.round(high * fine)}" viewBox="0 0 ${wide} ${high}" stroke-linecap="round" stroke-linejoin="round">${svg.join('')}</svg>`,
    width: SHEET, height: Math.round(high * fine), ...spots,
  };
};

const sheets = new Map<string, Sheet>();

/** Drawn once for each kind and kept: everybody of that kind uses it. */
const sheetOf = (name: string, parts: Parts, fine?: number): Sheet => {
  const old = sheets.get(name);
  if (old) return old;
  const { svg, width, height, paint, line } = layOut(parts, fine);
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  const picture = new Image(width, height);
  picture.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  let ready = false;
  void picture.decode().then(() => {
    canvas.getContext('2d')!.drawImage(picture, 0, 0, width, height);
    texture.needsUpdate = true;
    ready = true;
  }, () => undefined);
  let known: ReturnType<Sheet['solid']> = null;
  const solid: Sheet['solid'] = () => {
    if (known || !ready) return known;
    const [w, h] = [Math.floor(width / 4), Math.floor(height / 4)];
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
    return known = { w, h, full: Uint8Array.from({ length: w * h }, (_, i) => (data[((Math.floor(i / w) * 4 + 2) * width + (i % w) * 4 + 2) * 4 + 3]! > 100 ? 1 : 0)) };
  };
  const sheet = { texture, solid, paint, line };
  sheets.set(name, sheet);
  return sheet;
};

interface Paper extends ShaderMaterial {
  own: SurfaceUniforms;
  /** 0 for the figure itself. For what is seen of it through somebody in front: how clearly. */
  peek: IUniform<number>;
}

/** With `own` it is a second look at the same figure. */
const paper = (sheet: Sheet, own: SurfaceUniforms = { uHit: { value: 0 }, uCrust: { value: 0 }, uGone: { value: 0 }, uSunk: { value: 0 }, uOurs: { value: 0 }, uRim: { value: 0 } }): Paper => {
  const peek = { value: 0 };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { ...shared, ...own, uPeek: peek, uSheet: { value: sheet.texture } },
    vertexShader: /* glsl */ `
      attribute float tint; uniform float uStretch; varying vec2 vSpot; varying float vTint, vLine; varying vec3 vAt, vFoot; varying float vHigh;
      void main() {
        vSpot = uv; vTint = abs(tint); vLine = step(tint, 0.0); vHigh = position.y * uStretch;
        vec4 foot = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec2 size = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
        vFoot = foot.xyz;
        vAt = (modelMatrix * vec4(position.x, vHigh, 0.0, 1.0)).xyz;
        // Flat on the screen, or people near the edge would lean. Behind and in front of things as if it stood upright.
        vec4 seen = viewMatrix * foot;
        seen.xy += position.xy * size;
        gl_Position = projectionMatrix * seen;
        vec4 stands = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
        // The last part puts it in front of the ground it stands on.
        gl_Position.z = (stands.z / stands.w - 0.0012) * gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSheet; uniform float uHit, uCrust, uGone, uSunk, uOurs, uRim, uPeek; varying vec2 vSpot; varying float vTint, vLine, vHigh; varying vec3 vAt, vFoot;
      ${LIGHT}
      void main() {
        vec4 paint = texture2D(uSheet, vSpot);
        // The line of the water is not quite straight.
        if (paint.a < 0.02 || (uSunk > 0.5 && vHigh < 0.05 + 0.03 * sin(vAt.x * 14.0 + uTime * 5.0))) discard;
        // One light for the whole drawing, or its lines would drown in shadows.
        vec3 lamps = lampLight(vFoot + vec3(0.0, 0.45, 0.0), vec3(0.0, 0.8, 0.6));
        float bright = max(lamps.r, max(lamps.g, lamps.b));
        float tone = 0.84 + 0.12 * smoothstep(0.06, 0.3, bright) + 0.12 * smoothstep(0.55, 1.0, bright);
        vec3 hue = mix(vec3(0.8, 0.95, 1.08), lamps / max(bright, 0.001) * vec3(1.0, 1.12, 1.3), smoothstep(0.04, 0.5, bright));
        vec3 color = paint.rgb * vTint * tone * mix(vec3(1.0), hue, 0.35);
        // In the dark a creature loses its colours, but not its lines.
        float grey = dot(color, vec3(0.3, 0.5, 0.2));
        color = mix(color, grey * vec3(0.5, 0.72, 0.86) + vec3(0.0, 0.004, 0.01), uCrust * 0.55);
        float murk = 1.0 - texture2D(uField, (vFoot.xz - uFieldAt.xy) * uFieldAt.zw).a;
        color = mix(color, grey * vec3(0.42, 0.44, 0.85), murk * (0.6 - 0.45 * uOurs));
        color = mix(color, uMistColor, uMist * 0.32 * exp(-max(vHigh, 0.0) * 4.0) * (1.0 - clamp(bright, 0.0, 1.0)));
        color = mix(color, vec3(0.42, 0.45, 0.68), uRim * vLine);
        color = mix(color, vec3(1.0, 0.95, 0.86), uHit);
        float solid = paint.a * (1.0 - uGone);
        if (uPeek > 0.0) {
          // Through somebody in front: a chalk line around it, and the paint thin. Every pixel is drawn once, so soft edges would leave holes.
          if (paint.a < 0.5) discard;
          color = mix(color, ${paint('#fff3da')}, vLine);
          solid *= uPeek * mix(0.62, 0.95, vLine);
        }
        gl_FragColor = vec4(color, solid);
        #include <colorspace_fragment>
      }`,
  }) as Paper;
  // Everybody leaves a number behind, larger the further in front they are. So it is known where somebody is covered.
  material.stencilWrite = true;
  material.stencilZPass = ReplaceStencilOp;
  return Object.assign(material, { own, peek });
};

/** Where the line around a figure in front of others is drawn: the figure itself, moved a little to all sides. */
const AROUND = new InstancedBufferAttribute(new Float32Array(Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]).flat()), 2);

/**
 * A pale edge around a figure, only where somebody stands behind it. Two dark creatures one behind the other look like one
 * long one without it. An illustrator leaves the paper blank there.
 */
const edging = (sheet: Sheet): ShaderMaterial => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide,
  // Where a figure has been drawn before, see paper.
  stencilWrite: true, stencilFunc: NotEqualStencilFunc, stencilRef: 0,
  uniforms: { uInk: shared.uInk, uStretch: shared.uStretch, uSheet: { value: sheet.texture } },
  vertexShader: /* glsl */ `
    attribute vec2 nudge; uniform vec2 uInk; uniform float uStretch; varying vec2 vSpot;
    void main() {
      vSpot = uv;
      vec4 foot = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      vec4 seen = viewMatrix * foot;
      seen.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
      gl_Position = projectionMatrix * seen;
      vec4 stands = projectionMatrix * viewMatrix * vec4((modelMatrix * vec4(position.x, position.y * uStretch, 0.0, 1.0)).xyz, 1.0);
      gl_Position.z = (stands.z / stands.w - 0.0012) * gl_Position.w;
      gl_Position.xy += nudge * uInk * 0.95 * gl_Position.w;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uSheet; varying vec2 vSpot;
    void main() {
      if (texture2D(uSheet, vSpot).a < 0.5) discard;
      gl_FragColor = vec4(${paint('#d9d3c2')}, 1.0);
      #include <colorspace_fragment>
    }`,
});

const pool = new CircleGeometry(1, 20).rotateX(-Math.PI / 2);
const dark = new MeshBasicMaterial({ color: 0x04070b, transparent: true, opacity: 0.42, depthWrite: false });

/** What a pose needs to put a figure together, on the board or in a small picture. */
export interface Pen {
  /** 1 looks right, -1 looks left: for signs that must not be mirrored. */
  readonly side: number;
  /** Adds a picture in front of the ones before it. Here y grows upwards, and a positive angle lifts what points forwards. */
  put(name: string, x: number, y: number, angle?: number, tint?: number, wide?: number, high?: number): void;
  /** Adds a picture on the one just before it, with the same joint and size, such as a face on a head. They stay together whatever happens. */
  over(name: string, angle?: number): void;
  /** Moves, turns and scales everything that is put after it. */
  base(x: number, y: number, angle?: number, scale?: number): void;
  /** From here on forwards means where the figure is turned to: across the screen, up or down. Effort is how much it leans that way. */
  aim(turn: number, effort: number): void;
}
/** One picture in its place, as a matrix. Its y still grows downwards. */
interface Placed {
  name: string;
  tint: number;
  matrix: readonly [a: number, b: number, c: number, d: number, e: number, f: number];
  /** How many before it the one is that it lies on. */
  up: 0 | 1;
}

class Hand implements Pen {
  readonly list: Placed[] = [];
  side = 1;
  private at = { x: 0, y: 0, cos: 1, sin: 0 };
  private way = { across: 1, up: 0, lean: 0 };

  base(x: number, y: number, angle = 0, scale = 1): void {
    const { across, up, lean } = this.way;
    this.at = { x: x * across, y: y + x * up * 0.8, cos: Math.cos(angle + lean) * scale, sin: Math.sin(angle + lean) * scale };
  }

  aim(turn: number, effort: number): void {
    const up = -Math.cos(turn);
    this.way = { across: Math.abs(Math.sin(turn)), up, lean: up * effort * 0.3 };
  }

  put(name: string, x: number, y: number, angle = 0, tint = 1, wide = 1, high = Math.abs(wide)): void {
    const { at } = this;
    const [c, d] = [Math.cos(angle), Math.sin(angle)];
    const [cos, sin] = [at.cos * c - at.sin * d, at.cos * d + at.sin * c];
    this.list.push({ name, tint, matrix: [cos * wide, sin * wide, sin * high, -cos * high, at.x + x * at.cos - y * at.sin, at.y + x * at.sin + y * at.cos], up: 0 });
  }

  over(name: string, angle = 0): void {
    const { tint, matrix: [a, b, c, d, e, g] } = this.list.at(-1)!;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    this.list.push({ name, tint, matrix: [a * cos - c * sin, b * cos - d * sin, c * cos + a * sin, d * cos + b * sin, e, g], up: 1 });
  }
}

/** A figure on paper, without the board: for buttons and the notebook. The box is left, top, width and height, with y upwards. */
export const onPaper = (parts: Parts, pose: (pen: Pen) => void, [x, y, w, h]: readonly [number, number, number, number]): string => {
  const hand = new Hand();
  pose(hand);
  const layer = (draw: (part: Part) => string): string => hand.list.map(({ name, matrix: [a, b, c, d, e, g] }) => {
    const part = parts[name]!;
    const { scale = 1, joint: [jx, jy] = [0, 0] } = part;
    return `<g transform="matrix(${[a, -b, c, -d, e, -g].map((n) => n.toFixed(3)).join(' ')}) scale(${scale}) translate(${-jx} ${-jy})">${draw(part)}</g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w)}" height="${Math.round(h)}" viewBox="${x} ${-y} ${w} ${h}" stroke-linecap="round" stroke-linejoin="round">${layer((part) => (part.inside ? '' : shadowOf(part.draw, part.scale ?? 1)))}${layer((part) => bolder(part.draw))}</svg>`;
};

/** The heads of people have their faces drawn on them, creatures have a picture for each: from the brow to the chin, around the neck. */
const BUSTS: ReadonlySet<string> = new Set(['still', 'blink', 'talk', 'ouch']);
const BUST = [-34, -72, 68, 66] as const;
const QUADS = 64;
/** How many figures have been drawn in this picture. They are drawn from the back to the front. */
const drawn = { picture: -1, count: 0 };
const corners = [0, 1, 2, 2, 1, 3];

export class Puppet extends Hand {
  readonly root = new Group();
  readonly skin;
  private readonly sheet: Sheet;
  private readonly geometry = new BufferGeometry();
  private readonly place = new BufferAttribute(new Float32Array(QUADS * 12), 3).setUsage(DynamicDrawUsage);
  private readonly spot = new BufferAttribute(new Float32Array(QUADS * 8), 2).setUsage(DynamicDrawUsage);
  private readonly tint = new BufferAttribute(new Float32Array(QUADS * 4), 1).setUsage(DynamicDrawUsage);
  private readonly parts: Parts;
  private readonly shade = new Mesh(pool, dark);
  private goal = 1;
  private last = 0;
  private view = 1;
  /** 1 right after a turn, then down to 0. */
  private squeeze = 0;
  private below = 0;
  /** Seen from behind. */
  back = false;
  /** Where the face is, in cells from the feet as one sees it. Without a width there is none. */
  readonly gaze = { x: 0, y: 0, w: 0, h: 0 };
  /** The same figure once more, over whoever stands in front of it. Most never need it. */
  private ghost: Mesh<BufferGeometry, Paper> | null = null;
  private rim: Mesh<InstancedBufferGeometry, ShaderMaterial> | null = null;
  /** How many of the pictures are lines. They come first. */
  private lined = 0;

  /** Width is half of its shadow, near how far in front of the middle it stands, both in cells. */
  constructor(name: string, parts: () => Parts, private readonly size: number, private readonly width: number, private readonly near = 0.2, fine?: number, private readonly order = 2) {
    super();
    this.parts = parts();
    this.sheet = sheetOf(name, this.parts, fine);
    this.skin = paper(this.sheet);
    const index = Array.from({ length: QUADS }, (_, i) => corners.map((c) => c + i * 4)).flat();
    this.geometry.setIndex(index).setAttribute('position', this.place).setAttribute('uv', this.spot).setAttribute('tint', this.tint);
    const mesh = new Mesh(this.geometry, this.skin);
    mesh.frustumCulled = false;
    // Above the marks on the ground, below arrows, blasts and sparks.
    mesh.renderOrder = order;
    // The feet are a little nearer than the middle of the cell, so that the head does not cover the cell behind.
    mesh.position.set(0, 0.02, near);
    mesh.onBeforeRender = ({ info }) => {
      if (drawn.picture !== info.render.frame) Object.assign(drawn, { picture: info.render.frame, count: 0 });
      this.skin.stencilRef = ++drawn.count;
      if (this.ghost) this.ghost.material.stencilRef = drawn.count;
    };
    this.shade.position.set(0, 0.03, near - width * 0.12);
    this.shade.scale.set(width, 1, width * 0.5);
    this.shade.renderOrder = 0;
    this.root.add(this.shade, mesh);
  }

  /** How clearly it is seen through whoever stands in front of it, 0 to 1. */
  peek(clear: number): void {
    if (clear <= 0.01) {
      if (this.ghost) this.ghost.visible = false;
      return;
    }
    if (!this.ghost) {
      const skin = paper(this.sheet, this.skin.own);
      // Only where somebody in front has been drawn, and there only once: the picture on top comes first.
      skin.stencilFunc = LessStencilFunc;
      const geometry = new BufferGeometry();
      geometry.setIndex(Array.from({ length: QUADS }, (_, i) => corners.map((c) => c + (QUADS - 1 - i) * 4)).flat());
      for (const [name, data] of [['position', this.place], ['uv', this.spot], ['tint', this.tint]] as const) geometry.setAttribute(name, data);
      this.ghost = new Mesh(geometry, skin);
      this.ghost.frustumCulled = false;
      this.ghost.renderOrder = 2.5;
      this.ghost.position.set(0, 0.02, this.near);
      this.root.add(this.ghost);
      this.aside();
    }
    this.ghost.visible = true;
    this.ghost.material.peek.value = clear;
  }

  /** With a pale edge or without, see edging. */
  edge(on: boolean): void {
    if (this.rim) this.rim.visible = on;
    if (this.rim || !on) return;
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(this.geometry.getIndex()).setAttribute('position', this.place).setAttribute('uv', this.spot).setAttribute('nudge', AROUND);
    geometry.instanceCount = AROUND.count;
    // What is further away is drawn first, measured from the middle of the shape. So both have to have the same.
    if (!this.geometry.boundingSphere) this.geometry.computeBoundingSphere();
    geometry.boundingSphere = this.geometry.boundingSphere;
    this.rim = new Mesh(geometry, edging(this.sheet));
    this.rim.frustumCulled = false;
    this.rim.renderOrder = this.order;
    // Just behind the figure, so that it is drawn before it.
    this.rim.position.set(0, 0.02, this.near - 0.01);
    this.root.add(this.rim);
    this.aside();
  }

  /** The same pictures as in the figure itself, from the last one to the first. Its edge needs only the lines. */
  private aside(): void {
    const { start, count } = this.geometry.drawRange;
    this.ghost?.geometry.setDrawRange(QUADS * 6 - start - count, count);
    this.rim?.geometry.setDrawRange(0, this.lined * 6);
  }

  /** Decides which way the figure looks. The turn is 0 when it faces the player and grows to the right. */
  face({ turn = 0, time }: Mood): void {
    const across = Math.sin(turn);
    const away = -Math.cos(turn);
    if (Math.abs(across) > 0.25) this.goal = Math.sign(across);
    this.back = away > (this.back ? 0.45 : 0.6);
    const passed = Math.min(0.1, Math.abs(time - this.last));
    this.last = time;
    this.squeeze = Math.max(0, this.squeeze - passed * 6);
    // Turning is another drawing, not a sheet of paper that turns. A squeeze for a moment is what an animator would draw.
    const view = this.back ? 2 : 1;
    if (passed > 0 && (this.side !== this.goal || view !== this.view)) this.squeeze = 1;
    this.side = this.goal;
    this.view = view;
  }

  /** Sinks below its own feet. The part under water is cut off, see uSunk. */
  sink(units: number): void {
    this.below = units;
    this.shade.visible = units <= 0;
  }

  /** Writes what was put into the picture. Lie is 0 to 1: how far the figure lies on its back. Apart is 0 to 1: how far it has gone to pieces. */
  show(lie = 0, apart = 0): void {
    // All lines first: one line goes around the whole figure, not around each of its parts.
    let lined = 0;
    for (const { name } of this.list) if (!this.parts[name]!.inside) lined += 1;
    let [line, paint] = [0, lined];
    const unit = this.size / UNITS;
    const [fc, fs] = [Math.cos(lie * 1.5), Math.sin(lie * 1.5)];
    // Lying in the middle of its place, not across the next one.
    const [mx, my] = [lie * 120, lie * 26 - this.below];
    const { side, squeeze } = this;
    const wide = unit * side * (1 - 0.24 * squeeze + 0.3 * squeeze * (1 - squeeze));
    const high = unit * (1 + 0.1 * squeeze - 0.24 * squeeze * (1 - squeeze));
    const { gaze } = this;
    gaze.w = 0;
    this.list.forEach((item, i) => {
      const [bx, by, bw, bh] = roomy(this.parts[item.name]!);
      const [ma, mb, mc, md, me, mf] = item.matrix;
      // Every drawing flies off on its own, falls and stays on the ground until it is gone. A face goes with its head.
      const whole = i - item.up;
      const [hx, hy, hw, hh] = roomy(this.parts[this.list[whole]!.name]!);
      const [cx, cy] = [me + (hx + hw / 2) * ma + (hy + hh / 2) * mc, mf + (hx + hw / 2) * mb + (hy + hh / 2) * md];
      const luck = ((whole * 7919) % 13) / 13 - 0.5;
      const spin = (luck * 4 - cx * 0.006) * Math.min(1, apart * 1.6);
      const [sc, ss] = [Math.cos(spin), Math.sin(spin)];
      const small = apart > 0.7 ? 1 - (apart - 0.7) * 2.4 : 1;
      const dx = (cx * 1.5 + luck * 170) * apart;
      const dy = Math.max(26 - cy, (270 + luck * 180) * apart - 700 * apart * apart) * (apart > 0 ? 1 : 0);
      const face = item.up ? this.parts[item.name]!.box : BUSTS.has(item.name) ? BUST : null;
      if (face) {
        const [fx, fy, fw, fh] = face;
        gaze.x = (me + (fx + fw / 2) * ma + (fy + fh / 2) * mc) * wide;
        gaze.y = (mf + (fx + fw / 2) * mb + (fy + fh / 2) * md) * high;
        gaze.w = (Math.abs(fw * ma) + Math.abs(fh * mc)) * unit;
        gaze.h = (Math.abs(fw * mb) + Math.abs(fh * md)) * unit;
      }
      for (const layer of LAYERS) {
        const spot = this.sheet[layer][item.name];
        if (!spot) continue;
        const at = layer === 'line' ? line++ : paint++;
        for (let c = 0; c < 4; c++) {
          const px = bx + (c & 1 ? bw : 0);
          const py = by + (c & 2 ? bh : 0);
          let x = px * ma + py * mc + me;
          let y = px * mb + py * md + mf;
          if (apart > 0) [x, y] = [cx + dx + ((x - cx) * sc - (y - cy) * ss) * small, cy + dy + ((x - cx) * ss + (y - cy) * sc) * small];
          this.place.setXYZ(at * 4 + c, (x * fc - y * fs + mx) * wide, (x * fs + y * fc + my) * high, 0);
          this.spot.setXY(at * 4 + c, spot[c & 1 ? 2 : 0], spot[c & 2 ? 3 : 1]);
          this.tint.setX(at * 4 + c, layer === 'line' ? -item.tint : item.tint);
        }
      }
    });
    this.lined = lined;
    this.geometry.setDrawRange(0, paint * 6);
    this.aside();
    for (const data of [this.place, this.spot, this.tint]) data.needsUpdate = true;
    this.list.length = 0;
    this.base(0, 0);
  }

  /** Is a picture drawn there, that far from the feet? Every picture is a square that was turned and moved, so one goes back to its place on the sheet. */
  on(x: number, y: number): boolean | null {
    const solid = this.sheet.solid();
    // Before its first pose nothing is drawn, and the count of what is drawn has no end.
    if (!solid || this.geometry.drawRange.count === Infinity) return null;
    const { place, spot } = this;
    for (let i = this.geometry.drawRange.count / 6 - 1; i >= 0; i--) {
      const [ax, ay] = [place.getX(i * 4), place.getY(i * 4)];
      const [bx, by, cx, cy] = [place.getX(i * 4 + 1) - ax, place.getY(i * 4 + 1) - ay, place.getX(i * 4 + 2) - ax, place.getY(i * 4 + 2) - ay];
      const whole = bx * cy - by * cx;
      if (whole === 0) continue;
      const [across, down] = [((x - ax) * cy - (y - ay) * cx) / whole, ((y - ay) * bx - (x - ax) * by) / whole];
      if (across < 0 || across >= 1 || down < 0 || down >= 1) continue;
      const u = spot.getX(i * 4) + (spot.getX(i * 4 + 1) - spot.getX(i * 4)) * across;
      const v = spot.getY(i * 4) + (spot.getY(i * 4 + 2) - spot.getY(i * 4)) * down;
      if (solid.full[Math.min(solid.h - 1, Math.floor((1 - v) * solid.h)) * solid.w + Math.min(solid.w - 1, Math.floor(u * solid.w))]) return true;
    }
    return false;
  }

  dispose(): void {
    this.geometry.dispose();
    this.skin.dispose();
  }

  /** Height and top in units of the drawing. */
  done(height: number, top: number, pose: (mood: Mood) => void): Figure {
    const up = (this.size / UNITS) * STRETCH;
    return { root: this.root, skin: this.skin, height: height * up, top: top * up, pose, near: this.near, wide: this.width, gaze: this.gaze, on: (x, y) => this.on(x, y), peek: (clear) => this.peek(clear), edge: (on) => this.edge(on), hand: () => (this.back ? this.goal : 0), free: () => { this.geometry.dispose(); this.ghost?.geometry.dispose(); this.ghost?.material.dispose(); this.rim?.geometry.dispose(); this.rim?.material.dispose(); } };
  }
}
