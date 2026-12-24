import { expect, it } from 'vitest';
import { Random } from '../src/core/random';

it('repeats itself for the same seed', () => {
  const roll = (seed: number) => Array.from({ length: 5 }, ((random) => () => random.int(1, 100))(new Random(seed)));
  expect(roll(7)).toEqual(roll(7));
  expect(roll(7)).not.toEqual(roll(8));
});
