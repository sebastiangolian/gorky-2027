import { Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { InterleavedBufferAttribute } from 'three';
import { celSkin } from '../src/render/cels';
import { Effects } from '../src/render/effects';

const at = new Vector3(2, 0, 3);
const all: Record<string, (effects: Effects) => void> = {
  boom: (effects) => effects.boom(at),
  burst: (effects) => effects.burst(at),
  splash: (effects) => effects.splash(at, 0.5, 0.1),
  drip: (effects) => effects.drip(at),
  pow: (effects) => effects.pow(at, 0xff0000, 1),
  stars: (effects) => effects.stars(at, 6),
  puff: (effects) => effects.puff(at, 5),
  bubble: (effects) => effects.bubble(at),
  shards: (effects) => effects.shards(at, 6, 0.3),
  ring: (effects) => effects.ring(at, 0xffffff, 2),
};
const sheets = (effects: Effects): Mesh[] => effects.root.children.filter((child): child is Mesh => child instanceof Mesh);

// A number that is missing would not break anything: the graphics card would draw nothing, and nobody would be told.
it.each(Object.entries(all))('%s is drawn, and is over after a moment', (_, show) => {
  const effects = new Effects();
  effects.update(1);
  expect(sheets(effects).map(({ visible }) => visible)).toEqual([false, false]);
  show(effects);
  effects.update(0.01);
  expect(sheets(effects).some(({ visible }) => visible)).toBe(true);
  for (const { geometry } of sheets(effects)) {
    const { array } = (geometry.getAttribute('look') as InterleavedBufferAttribute).data;
    expect(array.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < array.length; i += 16) {
      expect(array[i + 7], 'life').toBeGreaterThan(0);
      expect(array[i + 9], 'kind').toBeGreaterThanOrEqual(0);
      expect([array[i + 9]! % 1, array[i + 10]! % 1], 'kind and seed are whole numbers').toEqual([0, 0]);
    }
  }
  for (let i = 0; i < 30; i++) effects.update(0.1);
  expect(sheets(effects).some(({ visible }) => visible)).toBe(false);
  effects.dispose();
});

// The two halves of a drawing get the same number with another last digit on some graphics chips. In a seed that is another drawing, and the star is torn.
it('rounds the kind, the seed and the points of a star before they are used', () => {
  const { fragmentShader } = celSkin();
  const uses = fragmentShader.match(/.{6}(vLook\.[yz]|vTint\.a)/g)!;
  expect(uses).toHaveLength(3);
  for (const use of uses) expect(use).toMatch(/^whole\(/);
});
