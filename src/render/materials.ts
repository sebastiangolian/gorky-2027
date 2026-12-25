import { BackSide, BufferAttribute, Color, DataTexture, DoubleSide, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, LinearFilter, Mesh, MeshLambertMaterial, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform } from 'three';

/**
 * Lamps, flares and fire are one small picture of the board (see lightField.ts) that every surface
 * looks up. Any number of lamps costs the same, and what looks lit is lit by the rules.
 */
/** One for each person. */
const LANTERNS = 6;
const blank = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat);
blank.magFilter = LinearFilter;

export const shared = {
  uTime: { value: 0 },
  uField: { value: blank as DataTexture },
  /** Left and top edge of the light picture, then 1 / its size, in cells. */
  uFieldAt: { value: new Vector4(0, 0, 1, 1) },
  uTexel: { value: 0.01 },
  uFlicker: { value: 1 },
  /** Lanterns of the crew: place and strength. */
  uLantern: { value: Array.from({ length: LANTERNS }, () => new Vector4()) },
  /** One short flash: a blast, a shot, a welding arc. */
  uFlash: { value: new Vector4(0, 0, 0, 0) },
  uFlashColor: { value: new Color(1, 0.7, 0.4) },
  uMist: { value: 0.55 },
  uMistColor: { value: new Color(0x29505c) },
  uGlow: { value: new Vector3(1.0, 0.62, 0.3) },
  /** Width of the ink line, as a part of the width and height of the picture. */
  uInk: { value: new Vector2(0.006, 0.003) },
};

export const NOISE = /* glsl */ `
float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}`;

export const LIGHT = /* glsl */ `
uniform float uTime, uTexel, uFlicker, uMist;
uniform sampler2D uField;
uniform vec4 uFieldAt, uLantern[${LANTERNS}], uFlash;
uniform vec3 uFlashColor, uMistColor, uGlow;
${NOISE}
vec3 lampLight(vec3 at, vec3 n) {
  vec2 g = (at.xz - uFieldAt.xy) * uFieldAt.zw;
  // The last channel is 0 where something swallows the light.
  vec4 seen = texture2D(uField, g);
  vec3 field = seen.rgb;
  vec2 slope = vec2(
    texture2D(uField, g + vec2(uTexel, 0.0)).r - texture2D(uField, g - vec2(uTexel, 0.0)).r,
    texture2D(uField, g + vec2(0.0, uTexel)).r - texture2D(uField, g - vec2(0.0, uTexel)).r);
  vec3 from = normalize(vec3(slope.x * 3.0, 0.55, slope.y * 3.0));
  vec3 sum = field * uFlicker * (0.42 + 0.75 * max(dot(n, from), 0.0));
  for (int i = 0; i < ${LANTERNS}; i++) {
    vec3 d = uLantern[i].xyz - at;
    float far = length(d);
    float fall = max(0.0, 1.0 - far / 1.95);
    sum += seen.a * uGlow * uLantern[i].w * uFlicker * fall * fall * 2.5 * (0.35 + 0.75 * max(dot(n, d / max(far, 0.001)), 0.0));
  }
  vec3 f = uFlash.xyz - at;
  float reach = max(0.0, 1.0 - length(f) / 5.0);
  sum += uFlashColor * uFlash.w * reach * reach * (0.4 + 0.8 * max(dot(n, normalize(f)), 0.0));
  return sum;
}
vec3 mist(vec3 color, vec3 at, vec3 light) {
  float drift = vnoise(at.xz * 0.55 + vec2(uTime * 0.11, uTime * 0.05)) * 0.65 + vnoise(at.xz * 1.4 - vec2(uTime * 0.08, 0.0)) * 0.35;
  float amount = uMist * smoothstep(0.25, 0.85, drift) * exp(-max(at.y, 0.0) * 1.9) * (1.0 - clamp(dot(light, vec3(0.8)), 0.0, 1.0));
  return mix(color, uMistColor, amount);
}`;

const VERTEX_HEAD = 'varying vec3 vAt; varying vec3 vUp;\n#include <common>';
const VERTEX_BODY = /* glsl */ `#include <project_vertex>
  vec4 placed = vec4(transformed, 1.0);
  vec3 turned = objectNormal;
  #ifdef USE_INSTANCING
    placed = instanceMatrix * placed;
    turned = mat3(instanceMatrix) * turned;
  #endif
  vAt = (modelMatrix * placed).xyz;
  vUp = normalize(mat3(modelMatrix) * turned);`;

export interface SurfaceUniforms {
  /** White flash of something that was just hit. */
  uHit: IUniform<number>;
  /** 1 for a creature in the dark, which has no colours. */
  uCrust: IUniform<number>;
  /** 0 to 1: falls apart into grains. */
  uGone: IUniform<number>;
}

/** The one material of the game: vertex colours, moonlight, lamps and mist. */
export const surface = (options: { emissive?: number; transparent?: boolean; opacity?: number } = {}): MeshLambertMaterial => {
  const material = new MeshLambertMaterial({ vertexColors: true, ...options });
  if (options.emissive !== undefined) material.emissive = new Color(options.emissive);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <project_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `varying vec3 vAt; varying vec3 vUp;\n#include <common>\n${LIGHT}`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 lamps = lampLight(vAt, normalize(vUp));
        // Like a painted film cell: a few flat tones with a clear edge between them, no soft shading.
        vec3 fall = outgoingLight / max(diffuseColor.rgb, vec3(0.004)) + lamps;
        float bright = max(fall.r, max(fall.g, fall.b));
        float soft = 0.035;
        float tone = 0.3 + 0.24 * smoothstep(0.3 - soft, 0.3 + soft, bright) + 0.4 * smoothstep(0.62 - soft, 0.62 + soft, bright) + 0.5 * smoothstep(1.15 - soft, 1.15 + soft, bright);
        vec3 hue = fall / max(bright, 0.001);
        // Less of the colour of the light, more of the paint.
        outgoingLight = diffuseColor.rgb * mix(vec3(1.0), hue, 0.62) * tone * 1.25;
        // The ground is a painted background: broad strokes, a little lighter and a little darker.
        if (vUp.y > 0.9) {
          float stroke = vnoise(vAt.xz * vec2(0.9, 3.1) + 7.0) * 0.7 + vnoise(vAt.xz * vec2(2.6, 9.0)) * 0.3;
          outgoingLight *= 0.93 + 0.08 * smoothstep(0.44, 0.5, stroke) + 0.08 * smoothstep(0.62, 0.66, stroke);
        }
        outgoingLight = mist(outgoingLight, vAt, lamps);
        float murk = 1.0 - texture2D(uField, (vAt.xz - uFieldAt.xy) * uFieldAt.zw).a;
        if (murk > 0.01 && vAt.y < 10.0) outgoingLight = mix(outgoingLight, vec3(0.03, 0.03, 0.07) + outgoingLight * 0.3, murk * (0.55 + 0.45 * smoothstep(0.35, 0.6, vnoise(vAt.xz * 2.2 + uTime * vec2(0.3, -0.2)))) * exp(-max(vAt.y, 0.0) * 1.2));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'surface';
  return material;
};

const INK = 0x0b0d14;

/** The line around things: the same shape, a little larger, seen only from behind. Always equally wide on the screen. */
const ink = new ShaderMaterial({
  side: BackSide,
  uniforms: { uInk: shared.uInk, uColor: { value: new Color(INK) } },
  vertexShader: /* glsl */ `
    attribute vec3 ink; uniform vec2 uInk;
    void main() {
      vec4 at = modelMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewMatrix * at;
      vec3 way = normalMatrix * ink;
      vec2 out2 = way.xy / max(length(way.xy), 0.001) * min(1.0, length(way.xy) * 1.8);
      gl_Position.xy += out2 * uInk * gl_Position.w;
      // A little further away, so that the line stays behind its own shape.
      gl_Position.z += 0.0004 * gl_Position.w;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    void main() {
      gl_FragColor = vec4(uColor, 1.0);
      #include <colorspace_fragment>
    }`,
});

/** A line between two points, always equally wide on the screen. Half as wide as the line around things. */
const pen = new ShaderMaterial({
  side: DoubleSide,
  uniforms: { uInk: shared.uInk, uColor: { value: new Color(INK) } },
  vertexShader: /* glsl */ `
    attribute vec3 from, to; uniform vec2 uInk;
    void main() {
      vec4 a = projectionMatrix * modelViewMatrix * vec4(from, 1.0);
      vec4 b = projectionMatrix * modelViewMatrix * vec4(to, 1.0);
      vec2 along = (b.xy / b.w - a.xy / a.w) / uInk;
      float far = length(along);
      along /= max(far, 0.0001);
      // Small things get thin lines, or they would be nothing but ink.
      float thick = 0.34 * smoothstep(0.5, 9.0, far);
      gl_Position = position.x < 0.5 ? a : b;
      // A little longer than it is, so that lines meet in the corners.
      vec2 way = vec2(-along.y, along.x) * position.y + along * (position.x * 2.0 - 1.0) * 0.7;
      gl_Position.xy += way * uInk * thick * gl_Position.w;
      gl_Position.z -= 0.00005 * gl_Position.w;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    void main() {
      gl_FragColor = vec4(uColor, 1.0);
      #include <colorspace_fragment>
    }`,
});

/** Lines from a list of ends, three numbers for each. */
export const penned = (edges: readonly number[]): Mesh => {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const ends = new InstancedInterleavedBuffer(new Float32Array(edges), 6);
  geometry.setAttribute('from', new InterleavedBufferAttribute(ends, 3, 0));
  geometry.setAttribute('to', new InterleavedBufferAttribute(ends, 3, 3));
  geometry.instanceCount = edges.length / 6;
  const mesh = new Mesh(geometry, pen);
  mesh.name = 'ink';
  mesh.frustumCulled = false;
  return mesh;
};

/** Draws an ink line around a mesh. */
export const inked = (mesh: Mesh): Mesh => {
  const line = new Mesh(mesh.geometry, ink);
  line.name = 'ink';
  mesh.add(line);
  return mesh;
};
