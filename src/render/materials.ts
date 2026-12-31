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
  /** So many times higher a figure would have to be, standing upright, to be seen as high as it is drawn. */
  uStretch: { value: 1 },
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

const VERTEX_HEAD = 'attribute vec3 sheet; varying vec3 vAt; varying vec3 vUp; varying vec3 vSheet;\n#include <common>';
const VERTEX_BODY = /* glsl */ `#include <project_vertex>
  vSheet = sheet;
  vec4 placed = vec4(transformed, 1.0);
  vec3 turned = objectNormal;
  #ifdef USE_INSTANCING
    placed = instanceMatrix * placed;
    turned = mat3(instanceMatrix) * turned;
  #endif
  vAt = (modelMatrix * placed).xyz;
  vUp = normalize(mat3(modelMatrix) * turned);`;

/** Boards, bricks and tiles as somebody would draw them: with an unsteady hand, and not all of them. */
const DRAWING = /* glsl */ `
varying vec3 vSheet;
/** Another paint in some places, for a floor of two materials. */
vec3 paint = vec3(1.0);
float stroke(float far, float wide, float soft) { return 1.0 - smoothstep(wide, wide + max(soft, 0.0005) * 1.2, abs(far)); }
/** Works out by itself how soft the edge is, by asking the neighbouring pixels. So it must not stand where some of them do not come by: behind an if or a return that depends on the place. */
float stroke(float far, float wide) { return stroke(far, wide, fwidth(far)); }
/** A crack with one branch, in some of the squares of a grid. */
float cracked(vec2 p, float often) {
  vec2 id = floor(p);
  vec2 q = fract(p) - 0.5;
  float turn = hash21(id + 3.0) * 6.283;
  q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q;
  float bend = (vnoise(vec2(q.x * 11.0, id.x * 3.1 + id.y)) - 0.5) * 0.13;
  float reach = 0.16 + 0.2 * hash21(id + 9.0);
  float main = stroke(q.y - bend, 0.006 * smoothstep(-reach, reach * 0.4, q.x)) * step(abs(q.x), reach);
  float side = stroke(q.y - bend - (q.x - 0.03) * 0.9, 0.003) * step(0.03, q.x) * step(q.x, 0.03 + reach * 0.45);
  return max(main, side) * step(hash21(id), often);
}
/**
 * Floors. They are drawn over the whole board, not cell by cell, so that a floor goes on under the gaps between the cells.
 * Whole numbers are the edges of cells. Lines are thinner and tones closer than on walls: blue and red cells lie on top.
 */
vec2 paved(int kind, vec2 at) {
  vec2 cell = floor(at), c = fract(at) - 0.5;
  float lot = hash21(cell + 3.0);
  // The size of a pixel, for lines that are drawn only in some of the cells.
  vec2 fine = fwidth(at);
  // Large patches of an older and a newer coat of paint.
  float patches = smoothstep(0.5, 0.52, vnoise(at * 0.9 + 9.0)) * 0.3 - 0.15;
  if (kind == 6) {
    // Cobbles in rows. Here and there earth has covered them, and only some stones look out.
    float row = floor(at.y * 5.0);
    float x = at.x / 0.27 + hash21(vec2(row, 5.0));
    x += 0.2 * sin(x * 1.9 + row * 1.7);
    vec2 q = abs(vec2(fract(x) - 0.5, fract(at.y * 5.0) - 0.5) * vec2(0.27, 0.2)) - vec2(0.072, 0.037);
    float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.05;
    float stone = hash21(vec2(floor(x), row));
    float seen = step(0.42 + (stone - 0.5) * 0.35, vnoise(at * 0.8 + 3.0));
    float joint = smoothstep(-0.004, 0.008, edge);
    return vec2(stroke(edge, 0.002) * seen * 0.5, mix(patches, mix((stone - 0.4) * 0.8 + 0.2, -0.7, joint), seen));
  }
  if (kind == 9) {
    // Bricks laid flat, but only some of them are drawn: soot and feet have made the rest one even ground.
    float row = floor(at.y * 6.0);
    float along = at.x * 3.0 + 0.5 * mod(row, 2.0);
    vec2 q = vec2(fract(along), fract(at.y * 6.0));
    float seen = smoothstep(0.6, 0.64, vnoise(at * vec2(0.9, 1.3) + 21.0));
    float joint = max(stroke(min(q.x, 1.0 - q.x) / 3.0, 0.002), stroke(min(q.y, 1.0 - q.y) / 6.0, 0.002));
    float soot = smoothstep(0.7, 0.73, vnoise(at * 0.8 + 57.0));
    return vec2(joint * seen * 0.4, patches * 0.6 + (hash21(vec2(floor(along), row)) - 0.5) * 0.7 * seen - soot * 0.55);
  }
  if (kind == 10) {
    // Rock that was cut with a pick: every cell a step of its own, with short strokes along two of its edges.
    float deep = 0.1 + 0.16 * vnoise(at * 2.6 + 11.0);
    float far = min(0.5 - c.x, 0.5 - c.y);
    float edge = stroke(fract((at.x - at.y) * 8.0) - 0.5, 0.05) * step(far, deep) * step(0.35, vnoise(at * 1.7 + 5.0));
    float marks = stroke(fract((at.x + at.y * 0.45) * 7.0) - 0.5, 0.045) * step(0.7, vnoise(at * vec2(2.4, 3.6) + 40.0));
    float facet = step(0.5, vnoise(floor(at * 3.0 + vec2(vnoise(at * 1.5), vnoise(at * 1.5 + 8.0)) * 3.0) * 0.7));
    return vec2(max(max(edge * 0.5, marks * 0.4), cracked(at, 0.14) * 0.8), facet * 0.5 - 0.25 + patches * 0.5 - step(far, deep * 0.55) * 0.3);
  }
  if (kind == 11) {
    // Planks laid in rings around the lamp, which stands in the middle of the board.
    vec2 way = at - vec2(43.5, 44.5);
    float far = length(way) + 0.12;
    float ring = floor(far * 4.0);
    float many = floor(ring * 1.3 + 3.0);
    float along = (atan(way.y, way.x) / 6.2832 + 0.5) * many + 0.5 * mod(ring, 2.0);
    float end = abs(fract(along) - 0.5) * 6.2832 * far / many;
    // The last plank of a ring is the first one again. Not with mod(): some chips divide a little wrong.
    float number = floor(along + 0.5);
    float plank = hash21(vec2(number > many - 0.5 ? number - many : number, ring));
    float seam = fract(far * 4.0) * 0.25;
    float grain = stroke(seam - 0.125 - 0.02 * sin(along * 9.0 + ring), 0.0015) * step(0.55, vnoise(vec2(along * 3.0, ring * 4.3)));
    float nails = stroke(length(vec2(end - 0.05, abs(seam - 0.125) - 0.06)), 0.007);
    return vec2(max(max(stroke(min(seam, 0.25 - seam), 0.003), stroke(end, 0.002)) * 0.6, max(grain * 0.28, nails * 0.6)), (plank - 0.5) * 0.9);
  }
  if (kind == 12) {
    // Tiles on their corners, light and dark, with a small one where four meet. Feet and the sea have worn some of them bare.
    vec2 turned = vec2(at.x + at.y, at.x - at.y);
    vec2 tile = floor(turned), r = fract(turned);
    vec2 near = min(r, 1.0 - r);
    float small = near.x + near.y - 0.2;
    float worn = smoothstep(0.34, 0.36, vnoise(at * 1.1 + 13.0));
    float line = max(stroke(min(near.x, near.y) * 0.7, 0.002) * step(0.0, small), stroke(small * 0.7, 0.002)) * 0.5;
    // Under some stones of a chapel lies somebody, with a cross and a few words over them.
    if (lot < 0.1) {
      vec2 q = abs(c);
      float border = max(q.x + 0.07, q.y);
      float cross2 = max(stroke(c.x, 0.012, fine.x) * step(abs(c.y + 0.17), 0.15), stroke(c.y + 0.21, 0.012, fine.y) * step(q.x, 0.09));
      float words = stroke(fract(c.y * 11.0) / 11.0 - 0.045, 0.004, fine.y) * step(0.04, c.y) * step(c.y, 0.32) * step(q.x, 0.24) * step(0.3, vnoise(vec2(at.x * 17.0, floor(c.y * 11.0) * 3.7 + lot * 90.0)));
      return vec2(max(max(stroke(border - 0.43, 0.004, max(fine.x, fine.y)), stroke(border - 0.38, 0.002, max(fine.x, fine.y)) * 0.6), max(cross2, words * 0.8)) * 0.7, border < 0.43 ? 0.45 : -0.3);
    }
    return vec2(line * (0.35 + 0.65 * worn), (small < 0.0 ? -0.75 : (mod(tile.x + tile.y, 2.0) - 0.5) * 0.95) * (0.4 + 0.6 * worn) + (hash21(tile) - 0.5) * 0.3);
  }
  if (kind == 13) {
    // Iron plates, bolted down: some with a tread, some a grating, some mended with another plate.
    vec2 q = abs(c);
    float edge = max(q.x, q.y);
    float bolts = stroke(length(q - 0.42), 0.018);
    float rust = smoothstep(0.62, 0.64, vnoise(at * vec2(2.2, 1.2) + 70.0)) * -0.5;
    if (lot < 0.2) {
      float bars = step(0.35, fract(c.x * 10.0)) * step(0.12, fract(c.y * 3.0 + 0.5));
      return edge < 0.33 ? vec2(0.62 * bars, 0.2) : vec2(max(bolts, stroke(edge - 0.33, 0.004, max(fine.x, fine.y))) * 0.7, rust + 0.15);
    }
    if (lot < 0.62) {
      vec2 g = floor(at * 6.0), r = fract(at * 6.0) - 0.5;
      r = mod(g.x + g.y, 2.0) < 0.5 ? vec2(r.x + r.y, r.x - r.y) : vec2(r.x - r.y, r.x + r.y);
      float tread = stroke(length(vec2(max(abs(r.x) - 0.32, 0.0), r.y)), 0.07, 6.0 * (fine.x + fine.y)) * step(edge, 0.38);
      return vec2(max(tread * 0.34, bolts * 0.7), rust);
    }
    float mend = max(abs(c.x - 0.08) - 0.22, abs(c.y + 0.04) - 0.16);
    float has = step(0.84, lot);
    float seam = stroke(c.x + (lot - 0.72), 0.003, fine.x) * (1.0 - has) * 0.5;
    float studs = stroke(length(vec2(abs(c.x - 0.08) - 0.18, abs(c.y + 0.04) - 0.12)), 0.01, max(fine.x, fine.y)) * has;
    return vec2(max(max(bolts, studs), max(stroke(mend, 0.003, max(fine.x, fine.y)) * has, seam)) * 0.7, mend < 0.0 && has > 0.5 ? 0.35 : rust);
  }
  if (kind == 14) {
    // Clay, trodden smooth. The rakes went over it in long bows and left a little salt behind, in some places and without a line of ink.
    float bow = at.y + 0.25 * sin(at.x * 0.8 + 1.0);
    float salt = smoothstep(0.52, 0.55, vnoise(at * vec2(0.55, 0.75) + 21.0));
    return vec2(0.0, patches * 0.7 + salt * (0.4 + 0.8 * smoothstep(0.3, 0.36, abs(fract(bow * 4.0) - 0.5))));
  }
  if (kind == 17) {
    // Earth that feet have trodden bare between the beds in the middle, with a few small stones, and grass towards the fence.
    float turf = (abs(at.x - 43.5) - 1.75) * 0.5 + (vnoise(at * 0.8 + 17.0) - 0.5) * 1.1 + (vnoise(at * 3.3 + 4.0) - 0.5) * 0.22;
    float grown = smoothstep(0.0, 0.02, turf);
    paint = mix(vec3(1.0), vec3(0.62, 0.98, 0.7), grown);
    vec2 g = floor(at * 2.6), r = fract(at * 2.6) - 0.5;
    r = (r - (vec2(hash21(g + 1.0), hash21(g + 2.0)) - 0.5) * 0.5) / 2.6;
    float blades = stroke(min(abs(r.x), abs(abs(r.x) - 0.5 * (0.05 - r.y))), 0.003, max(fine.x, fine.y)) * step(abs(r.y + 0.01), 0.05) * step(hash21(g), 0.34) * grown;
    float stones = stroke(length(r) - 0.024, 0.003, max(fine.x, fine.y)) * step(0.78, hash21(g)) * (1.0 - grown);
    return vec2(max(max(blades, stones) * 0.45, stroke(turf, 0.004) * step(0.4, vnoise(at * 2.3 + 60.0)) * 0.4), patches * 0.6);
  }
  // Grass around the town: patches, and tufts of three blades.
  vec2 g = floor(at * 2.2), r = fract(at * 2.2) - 0.5;
  r = (r - (vec2(hash21(g + 1.0), hash21(g + 2.0)) - 0.5) * 0.5) / 2.2;
  float blades = stroke(min(abs(r.x), abs(abs(r.x) - 0.5 * (0.06 - r.y))), 0.003) * step(abs(r.y + 0.01), 0.06);
  return vec2(blades * step(hash21(g), 0.3) * 0.55, smoothstep(0.5, 0.52, vnoise(at * 0.8 + 9.0)) * 0.5 + smoothstep(0.62, 0.64, vnoise(at * 1.7 + 30.0)) * 0.3 - 0.3);
}
/** Lines and patches: x is how much ink there is, y how much lighter or darker the paint is. */
vec2 drawing() {
  int kind = int(vSheet.z + 0.5);
  if (kind == 0) return vec2(0.0);
  vec2 p = vSheet.xy + 40.0;
  vec2 hand = (vec2(vnoise(p * 7.0), vnoise(p * 7.0 + 31.0)) - 0.5) * 0.022;
  p += hand;
  float there = vnoise(p * 2.7 + 5.0);
  if (kind == 1) {
    float row = floor(p.y / 0.15);
    float y = fract(p.y / 0.15) * 0.15;
    float end = fract(p.x / 0.62 + hash21(vec2(row, 3.0))) * 0.62;
    float grain = stroke(y - 0.075 - 0.02 * sin(p.x * 9.0 + row * 4.0), 0.002) * step(0.6, vnoise(vec2(p.x * 3.1, row * 7.3)));
    return vec2(max(max(stroke(min(y, 0.15 - y), 0.0035), stroke(end, 0.0035)), grain * 0.7), hash21(vec2(row, floor(p.x / 0.62 + hash21(vec2(row, 3.0))))) - 0.5);
  }
  if (kind == 2 || kind == 4) {
    vec2 size = kind == 2 ? vec2(0.2, 0.085) : vec2(0.42, 0.21);
    float row = floor(p.y / size.y);
    float column = floor(p.x / size.x + row * 0.5);
    vec2 in2 = vec2(fract(p.x / size.x + row * 0.5), fract(p.y / size.y)) * size;
    vec2 near = min(in2, size - in2);
    float brick = hash21(vec2(column, row));
    // Plaster covers most of the bricks.
    float seen = kind == 2 ? smoothstep(0.5, 0.56, there) : smoothstep(0.3, 0.4, there);
    return vec2(max(stroke(near.x, 0.003), stroke(near.y, 0.003)) * seen, (brick - 0.5) * 1.3 * seen);
  }
  if (kind == 3) {
    float row = floor(p.y / 0.13);
    vec2 in2 = vec2(fract(p.x / 0.15 + row * 0.5) - 0.5, fract(p.y / 0.13)) * vec2(0.15, 0.13);
    // The lower edge of a tile is round.
    float round2 = in2.y - 0.03 * pow(abs(in2.x) / 0.075, 2.5);
    float side = (0.075 - abs(in2.x)) + step(in2.y, 0.02);
    return vec2(max(stroke(round2, 0.0045), stroke(side, 0.0025) * 0.8), (hash21(vec2(floor(p.x / 0.15 + row * 0.5), row)) - 0.5) * 1.1);
  }
  if (kind == 7) {
    // The grain of a board, and now and then a nail.
    float wave = p.y + 0.018 * sin(p.x * 5.0 + floor(p.x * 0.8) * 3.0);
    return vec2(stroke(fract(wave / 0.075) * 0.075 - 0.037, 0.0022) * smoothstep(0.6, 0.66, vnoise(vec2(p.x * 2.3, floor(wave / 0.075) * 5.1))) * 0.8, 0.0);
  }
  if (kind == 8) {
    // Ripples that the water left. They run on from one cell to the next.
    if (vUp.y < 0.9) return vec2(0.0);
    vec2 at = vAt.xz + 40.0;
    float wave = at.y + 0.09 * sin(at.x * 2.1 + at.y * 0.7) + (vnoise(at * vec2(1.3, 0.8)) - 0.5) * 0.5;
    float row = floor(wave / 0.17);
    float way = fract(wave / 0.17) * 0.17 - 0.085;
    float run = smoothstep(0.62, 0.8, vnoise(vec2(at.x * 1.15 + row * 0.37, row * 0.53)));
    // Below each line lies a lighter ridge.
    float ridge = step(0.0, way) * step(way, 0.045 * run);
    return vec2(stroke(way, 0.007 * run) * step(0.02, run) * 0.75, ridge * 0.7 + smoothstep(0.5, 0.52, vnoise(at * 0.7 + 9.0)) * 0.4 - 0.2);
  }
  if (kind == 16) {
    // The planks of a ship from bow to stern, with sand over them, and bare here and there.
    if (vUp.y < 0.9) return vec2(0.0);
    vec2 at = vAt.xz + 40.5 + hand;
    float board = floor(at.x * 3.0);
    float side = abs(fract(at.x * 3.0) - 0.5);
    float end = abs(fract(at.y * 0.45 + hash21(vec2(board, 4.0))) - 0.5) / 0.45;
    float bare = smoothstep(0.42, 0.45, vnoise(at * vec2(1.7, 0.8) + 11.0) * 0.7 + 0.3 * vnoise(at * vec2(6.0, 3.0)));
    float seam = max(stroke((0.5 - side) / 3.0, 0.008), stroke(end, 0.007));
    float nails = stroke(length(vec2((abs(side - 0.3)) / 3.0, end - 0.07)), 0.012);
    return vec2(max(seam, nails) * bare * 0.75, mix(0.35 + smoothstep(0.5, 0.52, vnoise(at * 0.7 + 9.0)) * 0.5, (hash21(vec2(board, 7.0)) - 0.5) - 1.5, bare));
  }
  if (kind != 5) return vUp.y < 0.9 ? vec2(0.0) : paved(kind, vAt.xz + 40.5 + hand);
  // Rock: a few cracks and short strokes along them.
  float hatch = stroke(fract((p.x + p.y * 0.6) * 9.0) - 0.5, 0.03) * smoothstep(0.62, 0.68, vnoise(p * 3.3 + 17.0));
  return vec2(max(cracked(p * 2.1, 0.7), hatch * 0.55), smoothstep(0.5, 0.52, vnoise(p * 1.9 + 9.0)) * 0.7 - 0.35);
}`;

export interface SurfaceUniforms {
  /** White flash of something that was just hit. */
  uHit: IUniform<number>;
  /** 1 for a creature in the dark, which has no colours. */
  uCrust: IUniform<number>;
  /** 0 to 1: fades out. */
  uGone: IUniform<number>;
  /** 1 for people: they carry a light, and keep their colours where a Murk takes those of all others. */
  uOurs: IUniform<number>;
  /** 1 with a pale line around it instead of a dark one: for what is dark on dark ground. */
  uRim: IUniform<number>;
  /** 1 in the water: nothing shows below its line. */
  uSunk: IUniform<number>;
}

/** The one material of the game: vertex colours, moonlight, lamps and mist. */
export const surface = (options: { emissive?: number; transparent?: boolean; opacity?: number } = {}): MeshLambertMaterial => {
  const material = new MeshLambertMaterial({ vertexColors: true, ...options });
  if (options.emissive !== undefined) material.emissive = new Color(options.emissive);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <project_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `varying vec3 vAt; varying vec3 vUp;\n#include <common>\n${LIGHT}\n${DRAWING}`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 lamps = lampLight(vAt, normalize(vUp));
        // Like a painted film cell: a few flat tones with a clear edge between them, no soft shading.
        vec3 fall = outgoingLight / max(diffuseColor.rgb, vec3(0.004)) + lamps;
        float bright = max(fall.r, max(fall.g, fall.b));
        float soft = 0.035;
        float tone = 0.36 + 0.24 * smoothstep(0.3 - soft, 0.3 + soft, bright) + 0.4 * smoothstep(0.62 - soft, 0.62 + soft, bright) + 0.5 * smoothstep(1.15 - soft, 1.15 + soft, bright);
        vec3 hue = fall / max(bright, 0.001);
        // Less of the colour of the light, more of the paint.
        outgoingLight = diffuseColor.rgb * mix(vec3(1.0), hue, 0.4) * tone * 1.3;
        // A painter mixes shadows with blue and light with yellow, and leaves the paint its colour.
        outgoingLight = mix(vec3(dot(outgoingLight, vec3(0.3, 0.59, 0.11))), outgoingLight, 1.2);
        outgoingLight *= mix(vec3(0.86, 0.97, 1.16), vec3(1.12, 1.02, 0.84), smoothstep(0.5, 1.2, tone));
        // The ground is a painted background: broad strokes, a little lighter and a little darker.
        if (vUp.y > 0.9) {
          float stroke = vnoise(vAt.xz * vec2(0.9, 3.1) + 7.0) * 0.7 + vnoise(vAt.xz * vec2(2.6, 9.0)) * 0.3;
          outgoingLight *= 0.93 + 0.08 * smoothstep(0.44, 0.5, stroke) + 0.08 * smoothstep(0.62, 0.66, stroke);
        }
        vec2 lines = drawing();
        outgoingLight *= paint * (1.0 + lines.y * 0.2);
        outgoingLight = mix(outgoingLight, vec3(0.004, 0.005, 0.01) + outgoingLight * 0.16, lines.x);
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
      gl_Position.z += 0.00002 * gl_Position.w;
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
