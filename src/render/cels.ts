import { BufferAttribute, Color, DoubleSide, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, ShaderMaterial, type Vector3 } from 'three';
import { INK } from '../ui/drawn';

/**
 * Fire, smoke and water as an animator draws them: an ink line, two or three flat tones, and shapes that
 * break up instead of fading. The graphics card draws every one from its age, so a chain of barrels
 * costs two draw calls, and lines stay sharp at any size.
 */
const KINDS = ['star', 'ball', 'cloud', 'rim', 'crown', 'drop', 'ripple', 'bubble', 'shard', 'spike'] as const;
export type Cel = (typeof KINDS)[number];

export interface Drawn {
  at: Vector3;
  /** Half of its width, in cells. */
  size: number;
  /** In seconds, after the wait. */
  life: number;
  wait?: number;
  color?: number;
  /** With gravity the speed in cells a second, without it how far it drifts in its whole life. */
  go?: readonly [x: number, y: number, z: number];
  gravity?: number;
  /** Stars: how many points. Clouds: 1 begins as fire. Balls: 1 has the colour it is given, not that of fire. Shards: the height of the ground they come to rest on. */
  extra?: number;
}

const COUNT = 192;
const FIELDS = 16;
/** How many different drawings there are of one kind. */
const LUCKS = 1024;

/** A color of the palette, as the shader wants it. */
export const paint = (hex: number | string): string => `vec3(${new Color(hex).toArray().map((n) => n.toFixed(4)).join(', ')})`;

/** The kinds by name, for the shader. */
const NAMES = KINDS.map((kind, i) => `#define ${kind.toUpperCase()} ${i}\n`).join('');

export const celSkin = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide,
  uniforms: { uNow: { value: 0 } },
  vertexShader: /* glsl */ `
    ${NAMES}
    attribute vec4 start, way, look, tint; uniform float uNow;
    varying vec2 vP; varying vec4 vLook; varying vec4 vTint;
    void main() {
      float age = uNow - start.w, k = age / way.w;
      if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float size = look.x, seed = look.z / ${LUCKS}.0, fall = look.w; int kind = int(look.y);
      vP = position.xy * 1.3; vLook = vec4(size, look.yz, k); vTint = tint;
      vec3 at = start.xyz + (fall > 0.0 ? way.xyz * age - vec3(0.0, 0.5 * fall * age * age, 0.0) : way.xyz * (1.0 - (1.0 - k) * (1.0 - k)));
      float turn = 0.0;
      if (kind == SHARD) {
        // It tumbles until it lies on the ground.
        float lands = (way.y + sqrt(max(0.0, way.y * way.y + 2.0 * fall * (start.y - tint.a)))) / fall;
        turn = seed * 6.0 + (seed - 0.5) * 16.0 * min(age, lands);
        at.xz -= way.xz * max(0.0, age - lands);
        at.y = age < lands ? at.y : tint.a;
        size *= min(1.0, (1.0 - k) * 5.0);
      }
      if (kind == STAR) turn = seed * 6.0 + k * (seed - 0.5);
      vec4 seen = viewMatrix * modelMatrix * vec4(at, 1.0);
      if (kind == DROP || kind == SPIKE) {
        // A drop points where it flies.
        vec2 to = (viewMatrix * vec4(way.xyz - vec3(0.0, fall * age, 0.0), 0.0)).xy;
        turn = atan(to.y, to.x);
      }
      if (kind == RIPPLE) seen = viewMatrix * modelMatrix * vec4(at + vec3(vP.x, 0.0, vP.y) * size, 1.0);
      else {
        vec2 c = vP;
        // Water stands on its foot, everything else is drawn around its middle.
        if (kind == RIM || kind == CROWN) { c.y += 0.8; vP.y = c.y; }
        seen.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * c * size;
      }
      gl_Position = projectionMatrix * seen;
      // A little nearer than it is, or the ground would cut it.
      vec4 near = projectionMatrix * (seen + vec4(0.0, 0.0, kind == RIPPLE ? 0.03 : 0.5 * max(1.0, size), 0.0));
      gl_Position.z = near.z / near.w * gl_Position.w;
    }`,
  fragmentShader: /* glsl */ `
    ${NAMES}
    varying vec2 vP; varying vec4 vLook; varying vec4 vTint;
    // What is the same at all four corners still arrives a little different from pixel to pixel on some graphics chips, and the
    // smallest difference in the seed is another drawing. So the kind, the seed and the points of a star are sent as whole numbers
    // and rounded here. (Not flat: on Metal the browser would have to write the list of corners anew for that.)
    float whole(float n) { return floor(n + 0.5); }
    float seed;
    float luck(float n) { return fract(sin(n * 91.7 + seed * 437.3) * 4375.5); }
    float smin(float a, float b, float r) { float h = max(r - abs(a - b), 0.0) / r; return min(a, b) - h * h * r * 0.25; }
    /** Holes that open in a shape and leave rings and crescents of it. */
    float eaten(vec2 p, float d, float open) {
      if (open <= 0.0) return d;
      // A large one low on the shady side, and two that bite into the edge.
      d = max(d, open * 0.95 - length(p - vec2(0.14 + 0.2 * luck(41.0), -0.24)));
      for (int i = 0; i < 2; i++) {
        float n = float(i), turn = (n + luck(n + 42.0) * 0.5) * 2.6 - 0.6;
        d = max(d, open * (0.4 + 0.3 * luck(n + 50.0)) - length(p - vec2(cos(turn), sin(turn)) * 0.72));
      }
      return d;
    }
    /** Round lobes, one in front of the other. x is the way to the edge, y how deep in the light the nearest lobe is. */
    vec2 lobes(vec2 p, float spread, float swell) {
      vec2 best = vec2(length(p) - 0.6 * swell, 0.0);
      float lit = length(p - vec2(-0.12, 0.14)) - 0.5 * swell;
      for (int i = 0; i < 8; i++) {
        float n = float(i), turn = n * 0.785 + luck(1.0) * 6.0 + (luck(n + 10.0) - 0.5) * 0.5;
        float r = (0.27 + 0.13 * luck(n + 20.0)) * swell;
        vec2 q = p - vec2(cos(turn), sin(turn)) * spread * (0.56 + 0.12 * luck(n + 30.0));
        float d = length(q) - r;
        if (d < 0.0) lit = length(q - vec2(-0.3, 0.34) * r) - r * 0.82;
        best.x = min(best.x, d);
      }
      return vec2(best.x, lit);
    }
    /** One tongue of water from a foot, leaning, with a round head. */
    float tongue(vec2 p, float foot, float lean, float high, float wide) {
      vec2 a = vec2(foot, 0.0), along = vec2(sin(lean), cos(lean)) * high;
      // It bends outwards on its way up.
      float t = clamp(dot(p - a, along) / max(dot(along, along), 0.0001), 0.0, 1.0);
      vec2 mid = a + along * t - vec2(sin(lean) * 0.22 * sin(t * 3.14) * high, 0.0);
      return min(length(p - mid) - mix(wide, wide * 0.26, t), length(p - a - along) - wide * 0.44);
    }
    float water(vec2 p, float high, float back) {
      float d = 9.0;
      for (int i = 0; i < 5; i++) {
        float n = float(i), at = (n - 2.0) * 0.5;
        if (back > 0.5) at = (n - 1.5) * 0.52;
        if (back > 0.5 && i == 4) break;
        float tall = high * (back > 0.5 ? 0.72 + 0.2 * abs(at) : 0.6 + 0.3 * abs(at)) * (0.75 + 0.45 * luck(n + back * 7.0));
        d = smin(d, tongue(p - vec2(0.0, back * 0.16 - 0.24 * (1.0 - back) * (1.0 - at * at)), at * 0.66, at * 0.62, tall, 0.19), 0.2);
      }
      return d;
    }
    void main() {
      vec2 p = vP; float size = vLook.x, k = vLook.w, extra = whole(vTint.a); int kind = int(whole(vLook.y));
      seed = whole(vLook.z) / ${LUCKS}.0;
      float px = max(length(vec2(dFdx(p.x), dFdy(p.x))), 0.0001);
      // The line is as wide as the one around people, and thinner around small things.
      float line = max(mix(0.02, 0.05, smoothstep(0.05, 0.5, size)) / size, 1.3 * px);
      float d = 9.0; vec3 color = vTint.rgb;
      if (kind == STAR) {
        float grow = k < 0.25 ? 0.45 + k * 2.2 : 1.0;
        float part = 6.2832 / extra, a = atan(p.y, p.x), id = floor(a / part + 0.5);
        a = abs(a - id * part);
        vec2 q = length(p) * vec2(cos(a), sin(a));
        // Both sides of the cut on the left belong to the same point.
        if (id < 0.0) id += extra;
        vec2 tip = vec2((extra < 6.0 ? 0.92 : 0.7 + 0.3 * luck(id)) * grow, 0.0);
        vec2 dent = vec2(cos(part * 0.5), sin(part * 0.5)) * 0.44 * grow;
        vec2 side = normalize(dent - tip);
        d = dot(q - tip, vec2(side.y, -side.x));
        d = extra < 6.0 ? d : max(d, length(p) - 1.05);
        if (d < -0.09) color = mix(color, vec3(1.0), 0.75);
        // Then it bursts from the middle.
        d = max(d, (k - 0.7) * 3.4 - length(p));
        line *= min(1.0, (1.0 - k) * 6.0);
      } else if (kind == BALL) {
        float grow = 1.0 - pow(1.0 - min(1.0, k * 2.2), 3.0);
        vec2 l = lobes(p, 0.35 + 0.65 * grow, 0.55 + 0.45 * grow);
        d = eaten(p, l.x, (k - 0.6) * 2.2);
        float heat = length(p - vec2(-0.05, -0.06));
        color = extra > 0.5 ? color * (l.y < 0.0 ? 1.0 : 0.45) : l.y < 0.0 ? ${paint('#ff9a3c')} : ${paint('#e8552d')};
        if (heat < 0.62 - k * 0.5 && l.y < 0.0) color = ${paint('#ffe27a')};
        if (heat < 0.42 - k * 0.8) color = ${paint('#fff8df')};
        line *= min(1.0, (1.0 - k) * 6.0);
      } else if (kind == CLOUD) {
        float grow = 0.55 + 0.45 * (1.0 - pow(1.0 - k, 3.0));
        vec2 l = lobes(p / grow, 1.0, 1.0) * grow;
        d = eaten(p / grow, l.x, (k - 0.42) * 1.9);
        bool lit = l.y < 0.0;
        if (!lit) color *= extra > 0.5 ? vec3(0.42, 0.4, 0.5) : vec3(0.6, 0.62, 0.68);
        // Fresh from the fire it still glows from below.
        if (extra > 0.5 && p.y < 0.5 - k * 5.0) color = lit ? ${paint('#ff9a3c')} : ${paint('#e8552d')};
        line *= min(1.0, (1.0 - k) * 4.0);
      } else if (kind == RIM || kind == CROWN) {
        float back = kind == RIM ? 1.0 : 0.0;
        float high = k < 0.22 ? sin(k / 0.22 * 1.571) : 1.0 - pow((k - 0.22) / 0.78, 1.7) * 1.05;
        float wide = 0.72 + 0.32 * k;
        p.x /= wide;
        d = water(p, high, back);
        color = back > 0.5 || water(p + vec2(0.09, 0.03), high, back) > -0.015 ? ${paint('#5fb7c4')} : ${paint('#bfe9ee')};
        if (back < 0.5 && d < -0.05 && water(p + vec2(-0.075, 0.0), high, back) > -0.02) color = vec3(1.0);
        // The foot of it is the water itself.
        d = max(d, -p.y - (back > 0.5 ? 0.0 : 0.3 - 0.34 * p.x * p.x));
        line *= min(1.0, (1.0 - k) * 6.0);
      } else if (kind == DROP) {
        float x = clamp((0.35 - p.x) / 1.3, 0.0, 1.0);
        d = length(p - vec2(0.35 - x * 1.3, 0.0)) - 0.5 * (1.0 - x);
        color *= p.y < -0.12 ? 0.42 : 1.0;
      } else if (kind == RIPPLE) {
        float r = 0.25 + 0.75 * (1.0 - (1.0 - k) * (1.0 - k));
        float a = atan(p.y, p.x);
        float thin = min(0.062, 0.12 / size) * (1.0 - k * 0.6) * smoothstep(k * 1.5 - 0.75, k * 1.5 - 0.35, 0.5 + 0.5 * sin(a * 3.0 + seed * 6.0));
        d = abs(length(p) - r) - thin;
        px = max(fwidth(length(p)), 0.0001);
        line = max(0.026 / size, 1.2 * px) * step(0.002, thin);
        if (thin < 0.002) d = 9.0;
      } else if (kind == BUBBLE) {
        float r = 0.62 + 0.3 * k;
        d = length(p) - r;
        color = d > -0.17 && dot(p, vec2(1.0, -1.0)) > 0.0 ? vTint.rgb * 0.45 : vTint.rgb;
        if (length(p - vec2(-0.26, 0.28)) < 0.15) color = vec3(1.0);
        // It bursts: three pieces of its skin fly apart.
        if (k > 0.84) { r = 0.9 + (k - 0.84) * 1.6; d = max(abs(length(p) - r) - 0.03, 0.35 - abs(sin(atan(p.y, p.x) * 1.5 + 1.0))); }
      } else if (kind == SPIKE) {
        d = max(-p.x - 0.8, dot(vec2(p.x - 1.05, abs(p.y)), vec2(0.196, 0.981)));
        if (p.y < -0.02) color *= 0.55;
        line *= min(1.0, (1.0 - k) * 6.0);
      } else {
        d = -9.0;
        for (int i = 0; i < 5; i++) {
          float n = float(i), a = n * 1.2566 + luck(n) * 0.8;
          d = max(d, dot(p, vec2(cos(a), sin(a))) - 0.42 - 0.36 * luck(n + 5.0));
        }
        if (p.x * 0.6 + p.y < -0.05) color *= 0.45;
      }
      if (d > line || line <= 0.0) discard;
      color = mix(color, ${paint(INK)}, smoothstep(-px, 0.0, d));
      gl_FragColor = vec4(color, 1.0 - smoothstep(line - px, line, d));
      #include <colorspace_fragment>
    }`,
});

/** One sheet of such drawings. Later ones lie in front of earlier ones. */
export class Cels {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly data = new InstancedInterleavedBuffer(new Float32Array(COUNT * FIELDS), FIELDS);
  private next = 0;
  /** When the last one is over. The first moment is always drawn, so that the graphics card is ready for the first blast. */
  private until = 0.2;
  private now = 0;
  private readonly tint = new Color();

  constructor(skin: ShaderMaterial, order: number) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)).setIndex([0, 1, 2, 2, 1, 3]);
    this.data.setUsage(DynamicDrawUsage);
    ['start', 'way', 'look', 'tint'].forEach((name, i) => geometry.setAttribute(name, new InterleavedBufferAttribute(this.data, 4, i * 4)));
    geometry.instanceCount = COUNT;
    for (let i = 0; i < COUNT; i++) this.data.array.set([0, 0, 0, -99, 0, 0, 0, 1], i * FIELDS);
    this.mesh = new Mesh(geometry, skin);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  add(kind: Cel, { at, size, life, wait = 0, color = 0xffffff, go = [0, 0, 0], gravity = 0, extra = 0 }: Drawn): void {
    // From the start again whenever nothing is left, so that new ones are nearly always in front.
    if (this.now >= this.until) this.next = 0;
    const { r, g, b } = this.tint.set(color);
    this.data.array.set([at.x, at.y, at.z, this.now + wait, ...go, life, size, KINDS.indexOf(kind), Math.floor(Math.random() * LUCKS), gravity, r, g, b, extra], this.next * FIELDS);
    this.next = (this.next + 1) % COUNT;
    this.data.needsUpdate = true;
    this.until = Math.max(this.until, this.now + wait + life);
  }

  update(now: number): void {
    this.now = now;
    this.mesh.visible = now < this.until;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
