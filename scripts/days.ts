import { appendFileSync } from 'node:fs';
import { Random } from '../src/core/random';
import { run } from '../src/game/battle';
import { riddleBattle } from '../src/game/riddles';
import type { Battle, Command } from '../src/game/state';
import { solve, written } from './solver';

/**
 * Looks for boards for the riddle of the day and adds them to a file, one in a line:
 * `npx vite-node scripts/days.ts <seed> <seconds> <file>`. Random boards are solved, and only those are
 * kept that have at most three ways, need everybody, and need more than plain blows. The first number in a
 * line says how hard it is: the easy ones belong to Mondays in `src/game/days.ts`.
 */

const KINDS: readonly (readonly [crew: string, foes: string, count: number, things: string])[] = [
  ['MR', 'sswdb', 4, '~~oo,%^#'], ['MJ', 'sswdb', 4, '~~~oo%^#'], ['RJ', 'sswdb', 4, '~oo,,%^#'], ['MH', 'sswdb', 4, '~~oo%^#'], ['RH', 'sswdb', 4, ',,oo%^#'],
  ['JH', 'sswdg', 4, '~~oo%^#'], ['MJ', 'sswd', 3, '~~~^^%o'], ['MH', 'sswdb', 3, '~~~^^%o'], ['MR', 'sswd', 3, '~~~~^^%o'],
];
const [W, H] = [7, 6];

const draw = (random: Random): string[] => {
  const [crew, foes, count, things] = random.pick(KINDS);
  const cells = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  const put = (letter: string, from = 0, to = H - 1): void => {
    for (let tries = 0; tries < 30; tries++) {
      const [x, y] = [random.int(0, W - 1), random.int(from, to)];
      if (cells[y]![x] !== '.') continue;
      cells[y]![x] = letter;
      return;
    }
  };
  for (let i = random.int(4, 9); i > 0; i--) put(random.pick([...things]));
  put(random.pick(['L', 'l']));
  for (const letter of crew) put(letter, H - 3);
  for (let i = 0; i < count; i++) put(random.pick([...foes]), 0, H - 2);
  return cells.map((row) => row.join(''));
};

/** What happens on the way that is more than a blow. */
const tricks = (start: Battle, way: readonly Command[]): Set<string> => {
  const seen = new Set<string>();
  let b = start;
  for (const command of way) {
    const { battle, events } = run(b, command);
    let foe = false;
    for (const event of events) {
      if (event.t === 'attack') foe = b.units.find(({ id }) => id === event.id)?.side === 'foe';
      if (event.t === 'boom' || event.t === 'bump') seen.add(event.t);
      if (event.t === 'die' && event.drowned) seen.add('water');
      if (event.t === 'hurt') {
        if (event.cause && event.cause !== 'crash' && event.cause !== 'explosion') seen.add(event.cause);
        if (foe && !event.cause && b.units.find(({ id }) => id === event.id)?.side === 'foe') seen.add('friend');
      }
    }
    b = battle;
  }
  return seen;
};

const [, , seed = '1', seconds = '60', file = 'days.txt'] = process.argv;
const random = new Random(Number(seed));
const end = Date.now() + Number(seconds) * 1000;
while (Date.now() < end) {
  const map = draw(random);
  const start = riddleBattle({ map });
  const { ways, tried } = solve(start, 4000);
  const [way] = ways.sort((one, two) => one.length - two.length);
  if (!way || ways.length > 3 || way.some((command) => command.do === 'kindle')) continue;
  const busy = new Set(way.flatMap((command) => ('id' in command ? [command.id] : [])));
  const found = tricks(start, way);
  if (busy.size < start.units.filter(({ side }) => side === 'crew').length || (found.size < 2 && !found.has('water') && !found.has('friend') && !found.has('spikes'))) continue;
  const hard = Math.log(tried / ways.length) + (found.has('friend') ? 0.5 : 0) + (found.has('water') ? 0.3 : 0);
  appendFileSync(file, `${hard.toFixed(2)} ${map.join('/')}|${written(start, way)}\n`);
}
