/**
 * How a mission feels to somebody who uses the previews: a player who does nothing but what the light bulb shows, beside the most careful
 * player of the tests, who walks into more, and beside somebody who asks the light bulb but steps out of every blow, whatever it costs:
 * that is how people play against a great creature that stands still. Wins say little there, so it also counts how much danger is announced and how much of it arrives.
 *   hp-      health the crew loses, whatever comes back later
 *   marked   people a turn who would lose health if it ended as it begins
 *   still    people a turn who do lose health when it ends
 *   idle     share of the turns that end with nobody left on the board who means to strike
 *   blows    blows of creatures that hit somebody
 * The first game is on the board everybody gets, the others have their creatures come up elsewhere.
 * Run: npx vite-node scripts/shown.ts [games] [mission,mission] [calm|steady|grim] [first seed] [careful,shown,wary]
 */
import { Random } from '../src/core/random';
import { meaning } from '../src/game/advice';
import { nightfall, run } from '../src/game/battle';
import { crewFor, type Difficulty } from '../src/game/campaign';
import { ALL_MISSIONS } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import type { Battle, Command, Event } from '../src/game/state';
import type { Heeds } from '../src/game/thinker';
import { obey, playTurn } from '../tests/bot';
import { typical } from '../tests/typical';

const [games = '6', only = '', level = 'steady', from = '0', who = 'careful,shown'] = process.argv.slice(2);

interface Felt { won: number; turns: number; fell: number; lost: number; marked: number; still: number; idle: number; blows: number }

/** People among those who are hurt in these events, and how much they lose. */
const harm = (b: Battle, events: readonly Event[]): Map<number, number> => {
  const crew = new Map<number, number>();
  for (const event of events) if (event.t === 'hurt' && b.units.some(({ id, side }) => id === event.id && side === 'crew')) crew.set(event.id, (crew.get(event.id) ?? 0) + event.amount);
  return crew;
};
const sum = (all: Map<number, number>): number => [...all.values()].reduce((one, two) => one + two, 0);

const feel = (start: Battle, turn: (b: Battle, log: Command[]) => void): Felt => {
  const felt: Felt = { won: 0, turns: 0, fell: 0, lost: 0, marked: 0, still: 0, idle: 0, blows: 0 };
  let b = start;
  while (b.result === 'playing' && b.turn <= 25) {
    felt.turns += 1;
    felt.marked += harm(b, nightfall(b).events).size;
    const log: Command[] = [];
    turn(b, log);
    for (const command of log) {
      const { battle, events } = run(b, command);
      felt.lost += sum(harm(b, events));
      b = battle;
    }
    if (b.result !== 'playing') break;
    if (!b.units.some(({ side, intents }) => side === 'foe' && intents.length > 0)) felt.idle += 1;
    const { battle, events } = run(b, { do: 'end' });
    const hurt = harm(b, events);
    felt.lost += sum(hurt);
    felt.still += hurt.size;
    events.forEach((event, i) => {
      if (event.t !== 'attack') return;
      const next = events.findIndex((other, at) => at > i && ['attack', 'intents', 'phase'].includes(other.t));
      if (harm(b, events.slice(i, next < 0 ? undefined : next)).size > 0) felt.blows += 1;
    });
    b = battle;
  }
  return { ...felt, won: Number(b.result === 'won'), fell: b.fallen.length };
};

/** A blow that can be seen coming is worth walking out of. */
const wary = (heeds: Heeds = () => 0): Heeds => (then, from) => heeds(then, from) - 12 * sum(harm(then, nightfall(then).events));

for (const mission of ALL_MISSIONS) {
  if (only && !only.split(',').includes(mission.id)) continue;
  const line = [mission.id.padEnd(10)];
  for (const name of who.split(',')) {
    const all = Array.from({ length: Number(games) }, (_, i) => i + Number(from)).map((seed) => {
      const random = new Random(seed);
      return feel(createBattle(mission, crewFor(typical(mission, level as Difficulty), mission), seed === 0 ? ALL_MISSIONS.indexOf(mission) * 97 + 11 : seed, level as Difficulty), (b, log) => {
        if (name === 'careful') playTurn(b, { care: 1, random, log });
        else obey(name === 'wary' ? wary(meaning(mission.id)) : meaning(mission.id), log)(b);
      });
    });
    const total = (key: keyof Felt): number => all.reduce((one, felt) => one + felt[key], 0);
    const mean = (key: keyof Felt, over = all.length): string => (total(key) / over).toFixed(2);
    const turns = total('turns');
    line.push(`${name}: won ${total('won')}/${all.length} turns ${mean('turns')} fell ${mean('fell')} hp-${mean('lost')} marked ${mean('marked', turns)} still ${mean('still', turns)} idle ${mean('idle', turns)} blows ${mean('blows')}`);
  }
  console.log(line.join('  |  '));
}
