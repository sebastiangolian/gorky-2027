import { allowed, run } from '../src/game/battle';
import { targets, reachable } from '../src/game/board';
import type { Battle, Command, Unit } from '../src/game/state';

/** Everything that matters for the rest of the turn. Somebody who has acted may stand anywhere. */
const outcome = ({ units, props, fire, glows }: Battle): string =>
  JSON.stringify([units.map((unit) => [unit.id, unit.hp, unit.side === 'foe' || !unit.acted ? [unit.x, unit.y] : 0, unit.acted]), props, fire, glows]);

const actions = (b: Battle, unit: Unit): Command[] => [
  ...unit.attacks.flatMap((attack) => targets(b, unit, attack).map(({ x, y }): Command => ({ do: 'attack', id: unit.id, attack, at: { x, y } }))),
  ...b.props.map((prop): Command => ({ do: 'kindle', id: unit.id, lamp: prop.id })),
].filter((command) => allowed(b, command));

/** Of several ways to the same outcome only the first is followed. After so many tries it gives up and says there is none. */
export const solve = (start: Battle, most = Infinity): { ways: Command[][]; tried: number } => {
  const seen = new Set<string>();
  const ways: Command[][] = [];
  let tried = 0;
  const visit = (b: Battle, path: Command[]): void => {
    if (b.result === 'won') ways.push(path);
    if (b.result !== 'playing' || tried > most) return;
    tried += 1;
    if (run(b, { do: 'end' }).battle.result === 'won') ways.push([...path, { do: 'end' }]);
    for (const unit of b.units.filter(({ side, acted }) => side === 'crew' && !acted)) {
      const places: [Battle, Command[]][] = [[b, path]];
      if (!unit.moved) {
        for (const { x, y } of reachable(b, unit)) {
          const walk: Command = { do: 'move', id: unit.id, to: { x, y } };
          if (allowed(b, walk)) places.push([run(b, walk).battle, [...path, walk]]);
        }
      }
      for (const [there, way] of places) {
        for (const command of actions(there, there.units.find(({ id }) => id === unit.id)!)) {
          const { battle } = run(there, command);
          const key = outcome(battle);
          if (seen.has(key)) continue;
          seen.add(key);
          visit(battle, [...way, command]);
        }
      }
    }
  };
  visit(start, []);
  return { ways: tried > most ? [] : ways, tried };
};

/** The way the solutions are written down in the tests. */
export const written = (b: Battle, way: readonly Command[]): string =>
  way.map((command) => {
    if (command.do === 'end' || command.do === 'gift' || command.do === 'pump') return 'end';
    const { kind } = b.units.find(({ id }) => id === command.id)!;
    if (command.do === 'move') return `${kind} to ${command.to.x},${command.to.y}`;
    if (command.do === 'attack') return `${kind} ${command.attack} ${command.at.x},${command.at.y}`;
    return `${kind} light ${command.lamp}`;
  }).join('; ');
