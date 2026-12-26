import { CanvasTexture, Color, DoubleSide, BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three';
import { INK } from '../ui/drawn';
import { shared } from './materials';

/** What flies through the air, drawn like everything else: with a line around it. */

type Stroke = readonly [d: string, fill: string, line?: number];
/** Each on a sheet 100 wide and high, the middle at 0, 0, pointing to the right. */
const ITEMS = {
  harpoon: [['M-46 -3H20V3H-46z', '#8a5a34', 5], ['M14 -5H26V5H14z', '#d9a441', 4], ['M22 -4L22 -17L48 0L22 17L22 4z', '#dfe9ec', 5], ['M24 2H44L24 14z', '#9db0b8']],
  hook: [['M-20 -4H8V4H-20z', '#5d6a73', 4], ['M6 -5C30 -20 44 -4 34 12L24 8C30 0 22 -6 8 5z', '#dfe9ec', 5]],
  lure: [['M0 -20A20 20 0 1 0 .1 -20z', '#fff0b0', 5], ['M-8 -8A8 8 0 1 0 -7.900 -8z', '#ffffff']],
  weight: [['M-12 -30C-12 -46 12 -46 12 -30L6 -30C6 -38 -6 -38 -6 -30z', '#5d6a73', 4], ['M-14 -30H14L30 28Q0 36 -30 28z', '#e0b04a', 5], ['M6 -30H14L30 28Q22 31 12 32z', '#a87420'], ['M-13 2H13V9H-13z', '#7a5518']],
  quill: [['M-44 0Q-20 -16 14 -10L48 0L14 10Q-20 16 -44 0z', '#eef3ea', 5], ['M-44 0Q-20 16 14 10L48 0z', '#b3c6c8'], ['M-34 -1.500H30V1.500H-34z', '#17121a'], ['M20 -8L48 0L20 8z', '#e06a4a', 3]],
  stone: [['M-22 -8L-8 -22L14 -20L24 -2L16 18L-10 20L-24 8z', '#a5a08c', 5], ['M14 -20L24 -2L16 18L4 19L10 0z', '#77735f']],
  brine: [['M-40 0Q-22 -8 -8 -20C14 -30 34 -16 34 2C34 22 12 30 -8 18Q-24 6 -40 0z', '#5fc4a6', 5], ['M2 18C18 20 32 14 34 2C34 22 12 30 -8 18z', '#398a76'], ['M6 -16C16 -20 26 -10 24 -4Q14 -10 4 -8z', '#c9f5e4']],
  water: [['M-40 4Q-24 -10 -8 -24C16 -34 40 -18 40 4C40 28 14 36 -10 24Q-28 12 -40 4z', '#3f9fb8', 5], ['M4 24C24 24 38 18 40 4C40 28 14 36 -10 24z', '#23687e'], ['M4 -20C18 -26 32 -14 30 -6Q16 -12 2 -10z', '#dff6fa']],
  flare: [['M-44 -6L-12 -7V7L-44 6z', '#d5563a', 5], ['M-20 -7H-12V7H-20z', '#f3ead4', 3], ['M-10 -12L4 -10L10 -26L18 -9L40 -16L30 0L44 14L20 9L10 26L4 10L-10 12z', '#ffb43c', 5], ['M-6 -6L10 -8L14 0L10 8L-6 6z', '#fff3c4']],
  oil: [['M-6 -34H6V-18H-6z', '#c98f2e', 4], ['M-8 -20H8Q24 -8 22 12Q20 30 0 30Q-20 30 -22 12Q-24 -8 -8 -20z', '#7a5a38', 5], ['M-18 6Q0 0 19 6Q21 28 0 28Q-20 28 -18 6z', '#ffb43c'], ['M-3 -52Q12 -42 3 -32H-6Q-14 -42 -3 -52z', '#ff8a3c', 4]],
} satisfies Record<string, readonly Stroke[]>;
export type Item = keyof typeof ITEMS;

const pictures = new Map<Item, CanvasTexture>();
const picture = (item: Item): CanvasTexture => {
  let texture = pictures.get(item);
  if (!texture) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const pen = canvas.getContext('2d')!;
    pen.translate(64, 64);
    pen.scale(1.16, 1.16);
    pen.lineJoin = pen.lineCap = 'round';
    // All lines first, so that one line goes around the whole thing.
    const strokes: readonly Stroke[] = ITEMS[item];
    pen.strokeStyle = INK;
    for (const [d, , line = 0] of strokes) {
      pen.lineWidth = line * 2 + 2;
      if (line) pen.stroke(new Path2D(d));
    }
    for (const [d, fill, line = 0] of strokes) {
      const path = new Path2D(d);
      pen.fillStyle = fill;
      pen.fill(path);
      pen.lineWidth = 2.4;
      if (line) pen.stroke(path);
    }
    texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    pictures.set(item, texture);
  }
  return texture;
};

export const itemSprite = (item: Item, size: number): Sprite => {
  const sprite = new Sprite(new SpriteMaterial({ map: picture(item), transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  sprite.scale.setScalar(size);
  sprite.renderOrder = 5;
  return sprite;
};

const BANDS = { rope: 0, beam: 1, bolt: 2, streak: 3 } as const;
export type Band = keyof typeof BANDS;

/** A band between two points that always shows its flat side: a rope, a beam of light, a lightning. */
export class Strip {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor(band: Band, color: number, wide: number) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3)).setIndex([0, 1, 2, 2, 1, 3]);
    this.mesh = new Mesh(geometry, new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: DoubleSide,
      uniforms: { uTime: shared.uTime, uFrom: { value: new Vector3() }, uTo: { value: new Vector3() }, uWide: { value: wide }, uThin: { value: 1 }, uColor: { value: new Color(color) }, uInkColor: { value: new Color(INK) } },
      vertexShader: /* glsl */ `
        uniform vec3 uFrom, uTo; uniform float uWide; varying vec2 vAt; varying float vLong;
        void main() {
          vec4 a = viewMatrix * vec4(uFrom, 1.0), b = viewMatrix * vec4(uTo, 1.0);
          vec2 along = b.xy - a.xy;
          vLong = max(length(along), 0.001);
          along /= vLong;
          vec4 at = mix(a, b, position.x);
          // Room for round ends.
          at.xy += vec2(-along.y, along.x) * position.y * uWide + along * (position.x * 2.0 - 1.0) * uWide;
          vAt = vec2(position.x * (vLong + 2.0 * uWide) - uWide, position.y * uWide);
          gl_Position = projectionMatrix * at;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uWide, uThin; uniform vec3 uColor, uInkColor; varying vec2 vAt; varying float vLong;
        float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
        // Only for small numbers: added to a large one, a place along the band would lose its digits. So the time starts again every 64 seconds.
        float jag(float x) { return mix(hash(floor(x)), hash(floor(x) + 1.0), fract(x)); }
        void main() {
          // How far from the middle line, with round ends.
          float over = max(max(-vAt.x, vAt.x - vLong), 0.0);
          float far = length(vec2(over, vAt.y));
          float line = min(0.035, uWide * 0.3);
          float half2 = (uWide - line) * uThin;
          vec3 color = uColor;
          ${[
    `far -= 0.0; if (fract(vAt.x * 7.0 + vAt.y * 9.0) < 0.28) color *= 0.62;`,
    `float shape = 0.66 + 0.34 * jag(vAt.x * 6.0 - mod(uTime, 64.0) * 26.0 + step(0.0, vAt.y) * 37.0); half2 *= shape; if (far < half2 * 0.5) color = mix(color, vec3(1.0), 0.8);`,
    `float beat = floor(mod(uTime, 64.0) * 24.0) * 13.0; float ends = smoothstep(0.0, 0.12, vAt.x) * smoothstep(0.0, 0.12, vLong - vAt.x);
     far = max(over, abs(vAt.y - (jag(vAt.x * 7.0 + beat) - 0.5) * 1.3 * uWide * ends)); half2 *= 0.3; if (far < half2 * 0.5) color = vec3(1.0);`,
    `half2 *= smoothstep(0.0, vLong, vAt.x); if (far < half2 * 0.5) color = mix(color, vec3(1.0), 0.7);`,
  ].map((code, i) => (i === BANDS[band] ? code : '')).join('')}
          // Before anything is thrown away: next to a pixel that is gone the width would be unknown.
          float soft = max(fwidth(far), 0.0005);
          if (half2 < 0.004 || far > half2 + line) discard;
          color = mix(color, uInkColor, smoothstep(half2 - soft, half2, far));
          gl_FragColor = vec4(color, 1.0 - smoothstep(half2 + line - soft, half2 + line, far));
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  place(from: Vector3, to: Vector3): this {
    const { uniforms } = this.mesh.material;
    (uniforms.uFrom!.value as Vector3).copy(from);
    (uniforms.uTo!.value as Vector3).copy(to);
    return this;
  }

  /** 1 as wide as it was made, 0 gone. */
  thin(k: number): void {
    this.mesh.material.uniforms.uThin!.value = k;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
