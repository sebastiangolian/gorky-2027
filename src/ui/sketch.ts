import { Random } from '../core/random';

/** The hand that draws the charts and the films: no line is quite straight, and every shape has a side in the shade. */

const COUNT: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, Q: 4, T: 2, C: 6, S: 4, A: 7, Z: 0 };

/** Draws the straight lines of a path as a hand would, and measures how large the shape is. */
export const bend = (d: string): { d: string; w: number; h: number } => {
  const random = Random.for(d.length, d.charCodeAt(1) + d.charCodeAt(d.length - 2) * 3, 11);
  let [x, y, startX, startY] = [0, 0, 0, 0];
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  const out: string[] = [];
  const see = (): void => {
    [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
  };
  const line = (toX: number, toY: number): void => {
    const far = Math.hypot(toX - x, toY - y);
    const off = far < 1.2 ? 0 : random.range(-1, 1) * Math.min(0.28, far * 0.045);
    const [midX, midY] = [(x + toX) / 2 - (far ? ((toY - y) / far) * off : 0), (y + toY) / 2 + (far ? ((toX - x) / far) * off : 0)];
    out.push(off === 0 ? `L${+toX.toFixed(2)} ${+toY.toFixed(2)}` : `Q${+midX.toFixed(2)} ${+midY.toFixed(2)} ${+toX.toFixed(2)} ${+toY.toFixed(2)}`);
  };
  for (const [, letter, rest] of d.matchAll(/([a-z])([^a-z]*)/gi)) {
    const kind = letter!.toUpperCase();
    const own = letter !== kind;
    const numbers = (rest!.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (kind === 'Z') {
      if (Math.hypot(startX - x, startY - y) > 0.01) line(startX, startY);
      [x, y] = [startX, startY];
      out.push('Z');
      continue;
    }
    for (let i = 0; i < numbers.length; i += COUNT[kind]!) {
      const part = numbers.slice(i, i + COUNT[kind]!);
      const [endX, endY] = kind === 'H' ? [part[0]! + (own ? x : 0), y] : kind === 'V' ? [x, part[0]! + (own ? y : 0)] : [part.at(-2)! + (own ? x : 0), part.at(-1)! + (own ? y : 0)];
      // More pairs after a move are lines.
      if (kind === 'M' && i === 0) {
        [startX, startY] = [endX, endY];
        out.push(`M${+endX.toFixed(2)} ${+endY.toFixed(2)}`);
      } else if ('MLHV'.includes(kind)) line(endX, endY);
      else out.push(`${letter}${part.join(' ')}`);
      [x, y] = [endX, endY];
      see();
    }
  }
  return { d: out.join(''), w: right - left, h: bottom - top };
};

/** A side in the shade, with the strokes of the pen that lead into it, and a light edge on the other. Goes once into every picture. */
export const SHADE = '<defs><pattern id="shade" width="1" height="1" patternContentUnits="objectBoundingBox"><path d="M.68 0Q.74.5.64 1H1V0z" fill="#0b1024" fill-opacity=".24" style="stroke:none"/><path d="M.7.2L.52.3M.71.38L.5.5M.7.56L.49.69M.68.74L.5.85" style="fill:none;stroke:#0b1024;stroke-opacity:.5;stroke-width:.022;vector-effect:none"/><path d="M.07.12Q.1.5.06.86" style="fill:none;stroke:#fff;stroke-opacity:.34;stroke-width:.05;vector-effect:none"/></pattern></defs>';

/** A shape with an outline. Whatever is large enough to have a side gets its shade. */
export const shape = (d: string, fill: string, more = ''): string => {
  const drawn = bend(d);
  const shaded = fill !== 'none' && Math.min(drawn.w, drawn.h) > 1.8 && drawn.w < 45;
  return `<path d="${drawn.d}" fill="${fill}" ${more}/>${shaded ? `<path d="${drawn.d}" fill="url(#shade)" class="soft"/>` : ''}`;
};
export const box = (x: number, y: number, w: number, h: number, fill: string, more = ''): string => shape(`M${x} ${y}h${w}v${h}h${-w}z`, fill, more);

/** Loose strokes of a pen or a brush over a part of the picture, all in one path. */
export const strokes = ([x, y, w, h]: readonly [number, number, number, number], count: number, [dx, dy]: readonly [number, number], look: string, seed = 1): string => {
  const random = Random.for(seed, count, 7);
  const d = Array.from({ length: count }, () => {
    const size = random.range(0.5, 1.2);
    return `M${random.range(x, x + w).toFixed(1)} ${random.range(y, y + h).toFixed(1)}q${(dx * size * 0.5 - dy * 0.08).toFixed(2)} ${(dy * size * 0.5 + dx * 0.08).toFixed(2)} ${(dx * size).toFixed(2)} ${(dy * size).toFixed(2)}`;
  }).join('');
  return `<path class="grain" d="${d}" style="${look}"/>`;
};

/** Poles, ribs and branches: a coloured stroke in a line of ink, which is all drawn first, so that crossings stay clean. Thick ones get a wider line, or their own colour would cover it. */
export const rods = (kind: string, d: string, look = ''): string => {
  const wide = Number(/stroke-width:([\d.]+)/.exec(look)?.[1] ?? 0);
  const ink = wide > 1.6 || kind === 'wood' ? ` style="fill:none;stroke-width:${(wide + (wide > 5 ? 1.6 : 0.9)).toFixed(2)}"` : '';
  return `<path class="${kind} inked" d="${d}"${ink}/><path class="${kind}" d="${d}" ${look ? `style="${look}${kind === 'wood' ? ';fill:none' : ''}"` : ''}/>`;
};
