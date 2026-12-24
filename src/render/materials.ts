import { Color, DataTexture, LinearFilter, MeshLambertMaterial, RGBAFormat, Vector3, Vector4, type IUniform } from 'three';

/**
 * Lamps, flares and fire are one small picture of the board (see lightField.ts) that every surface
 * looks up. Any number of lamps costs the same, and what looks lit is lit by the rules.
 */
const blank = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat);
blank.magFilter = LinearFilter;

export const shared = {
  uTime: { value: 0 },
  uField: { value: blank as DataTexture },
  /** Left and top edge of the light picture, then 1 / its size, in cells. */
  uFieldAt: { value: new Vector4(0, 0, 1, 1) },
  uTexel: { value: 0.01 },
  uFlicker: { value: 1 },
  /** Lanterns of the crew: place and strength. */
  uLantern: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
  /** One short flash: a blast, a shot, a welding arc. */
  uFlash: { value: new Vector4(0, 0, 0, 0) },
  uFlashColor: { value: new Color(1, 0.7, 0.4) },
  uMist: { value: 0.55 },
  uMistColor: { value: new Color(0x29505c) },
  uGlow: { value: new Vector3(1.0, 0.62, 0.3) },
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
uniform vec4 uFieldAt, uLantern[4], uFlash;
uniform vec3 uFlashColor, uMistColor, uGlow;
${NOISE}
vec3 lampLight(vec3 at, vec3 n) {
  vec2 g = (at.xz - uFieldAt.xy) * uFieldAt.zw;
  vec3 field = texture2D(uField, g).rgb;
  vec2 slope = vec2(
    texture2D(uField, g + vec2(uTexel, 0.0)).r - texture2D(uField, g - vec2(uTexel, 0.0)).r,
    texture2D(uField, g + vec2(0.0, uTexel)).r - texture2D(uField, g - vec2(0.0, uTexel)).r);
  vec3 from = normalize(vec3(slope.x * 3.0, 0.55, slope.y * 3.0));
  vec3 sum = field * uFlicker * (0.42 + 0.75 * max(dot(n, from), 0.0));
  for (int i = 0; i < 4; i++) {
    vec3 d = uLantern[i].xyz - at;
    float far = length(d);
    float fall = max(0.0, 1.0 - far / 1.95);
    sum += uGlow * uLantern[i].w * uFlicker * fall * fall * 2.5 * (0.35 + 0.75 * max(dot(n, d / max(far, 0.001)), 0.0));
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
  /** 1 for a creature in the dark, covered by a hard crust. */
  uCrust: IUniform<number>;
  /** 0 to 1: falls apart into grains. */
  uGone: IUniform<number>;
}

export type Surface = MeshLambertMaterial & { own: SurfaceUniforms };

/** The one material of the game: vertex colours, moonlight, lamps and mist. */
export const surface = (options: { emissive?: number; transparent?: boolean; opacity?: number } = {}): Surface => {
  const material = new MeshLambertMaterial({ vertexColors: true, ...options }) as Surface;
  if (options.emissive !== undefined) material.emissive = new Color(options.emissive);
  material.own = { uHit: { value: 0 }, uCrust: { value: 0 }, uGone: { value: 0 } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, material.own);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <project_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `varying vec3 vAt; varying vec3 vUp; uniform float uHit, uCrust, uGone;\n#include <common>\n${LIGHT}`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        float grain = vnoise(vAt.xy * 13.0 + vAt.z * 9.0);
        if (uGone > 0.0 && grain < uGone * 1.05) discard;
        vec3 lamps = lampLight(vAt, normalize(vUp));
        outgoingLight += diffuseColor.rgb * lamps;
        float frost = uCrust * smoothstep(0.2, 0.9, grain) * 0.42;
        outgoingLight = mix(outgoingLight, vec3(0.42, 0.62, 0.7) * (0.35 + 0.4 * max(vUp.y, 0.0)), frost);
        outgoingLight = mist(outgoingLight, vAt, lamps);
        outgoingLight = mix(outgoingLight, vec3(1.0, 0.95, 0.86), uHit);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'surface';
  return material;
};
