import { RIDDLES, riddleBattle } from '../src/game/riddles';
import { solve, written } from './solver';

/**
 * Finds every way to solve the riddles: `npx vite-node scripts/riddles.ts [id]`.
 * A good one has a few ways among hundreds. After a change of the rules this says which riddles are broken.
 */
const [, , wanted] = process.argv;
for (const riddle of RIDDLES.filter(({ id }) => wanted === undefined || wanted === id)) {
  const start = riddleBattle(riddle);
  const { ways, tried } = solve(start);
  console.log(`${riddle.id}: ${ways.length} of ${tried}`);
  for (const way of ways.sort((one, two) => one.length - two.length).slice(0, 3)) console.log(`  ${written(start, way)}`);
}
