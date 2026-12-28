import { run } from '../src/game/battle';
import type { Battle, Command } from '../src/game/state';
import { atOnce, goodMove, think, type Mind, type Heeds } from '../src/game/thinker';

/** Plays the way a person with the previews does: for everybody in turn it takes what looks best to the thinker of the game. */
export interface Player extends Mind {
  /** Everything it does is written down here. */
  log?: Command[];
}

/** Whether a dare can be won at all is found out by somebody who also knows where the creatures will walk to next. */
const seer = (b: Battle): Battle => run(b, { do: 'end' }).battle;

export const playTurn = (start: Battle, player: Player): Battle => {
  const mind: Mind = start.dare ? { ...player, ends: seer } : player;
  // Whatever is offered in a quiet hour is better than nothing.
  let b = start;
  if (start.gifts?.length) {
    const gift = { do: 'gift', gift: player.random.pick(start.gifts) } as const;
    player.log?.push(gift);
    b = run(start, gift).battle;
  }
  const waiting = b.units.filter((unit) => unit.side === 'crew').map(({ id }) => id);
  while (waiting.length > 0 && b.result === 'playing') {
    // Whoever has the best idea goes first. A careless player goes in the order of the list.
    const best = atOnce(think(b, player.care >= 0.9 ? waiting : waiting.slice(0, 1), mind));
    if (!best) break;
    b = best.after;
    player.log?.push(...best.does);
    waiting.splice(waiting.indexOf(best.id), 1);
  }
  return b;
};

/** Does nothing but what the button shows, and asks it again after every order. */
export const obey = (heeds?: Heeds, log?: Command[]) => (start: Battle): Battle => {
  let b = start;
  for (let idea = atOnce(goodMove(b, heeds)); idea && b.result === 'playing'; idea = atOnce(goodMove(b, heeds))) {
    for (const command of idea.does) b = run(b, command).battle;
    log?.push(...idea.does);
  }
  return b;
};

export interface Outcome {
  won: boolean;
  turns: number;
  fallen: number;
  lost: number;
  end: Battle;
}

export const playBattle = (start: Battle, player: Player | ((b: Battle) => Battle), most = 25): Outcome => {
  const log = typeof player === 'function' ? undefined : player.log;
  let b = start;
  const health = (battle: Battle): number => battle.units.filter((unit) => unit.side === 'crew').reduce((sum, unit) => sum + unit.hp, 0);
  // A dare that has failed is all there was to find out.
  while (b.result === 'playing' && b.turn <= most && b.dare?.state !== 'failed') {
    b = typeof player === 'function' ? player(b) : playTurn(b, player);
    if (b.result !== 'playing') break;
    log?.push({ do: 'end' });
    b = run(b, { do: 'end' }).battle;
  }
  return { won: b.result === 'won', turns: b.turn, fallen: b.fallen.length, lost: health(start) - health(b), end: b };
};

