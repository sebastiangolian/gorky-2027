import { same, walk, type Cell } from './core/grid';
import { listed, t } from './core/lang';
import { foretell } from './foretell';
import { dusk, floodIn, floodRow, run } from './game/battle';
import { attackOf, distances, goalLamps, terrain, unitById, wardOf } from './game/board';
import { CREW, WARDS, type CrewKind } from './game/kinds';
import type { Battle, Command, Unit } from './game/state';

/**
 * What somebody says who shows a good move. All of it is worked out from the board as it will be after the order, so nobody promises
 * what does not happen. What an attack does is said by its own preview.
 */

type Move = Extract<Command, { do: 'move' }>;

const nameOf = (unit: Unit): string => CREW[unit.kind as CrewKind].name;
const lost = (one: { id: number; hp?: number }, after: Battle): number => (one.hp ?? 0) - ((unitById(after, one.id) ?? after.props.find(({ id }) => id === one.id))?.hp ?? 0);

/** What it costs to do all of this and then end the turn, if that is more than ending it now. */
const cost = (b: Battle, does: readonly Command[]): string => {
  const { id } = does[0] as Move;
  const last = does.reduce((now, command) => run(now, command).battle, b);
  const there = unitById(last, id);
  if (!there || last.result === 'won') return '';
  const after = lost(there, dusk(last));
  return after > lost(unitById(b, id)!, dusk(b)) ? ` ${t('That costs me {n} health.', { n: after })}` : '';
};

/** What a walk alone is good for. The first of these that is true is said. */
const reason = (b: Battle, move: Move): string => {
  const { id, to } = move;
  const costs = cost(b, [move]);
  const { battle: there, events } = run(b, { do: 'move', id, to });
  const one = unitById(b, id)!;
  const [here, then] = [dusk(b), dusk(there)];
  if (events.some((event) => event.t === 'pickup')) return `${t('I go here and open the chest.')}${costs}`;
  const healed = events.reduce((sum, event) => sum + (event.t === 'heal' && event.id === id ? event.amount : 0), 0);
  if (healed > 0) return `${t('I go here and get {n} health back.', { n: healed })}${costs}`;
  if (there.result === 'won') return t('I go here.');
  if (b.goal.kind === 'exit' && terrain(b, to) === 'exit' && terrain(b, one) !== 'exit') return `${t('I go here. This is where we all have to be.')}${costs}`;
  const [before, after] = [lost(one, here), lost(unitById(there, id)!, then)];
  const stays = unitById(then, id);
  if (b.marks.some((mark) => same(mark, to)) && stays && same(stays, to)) return `${t('I stand on the ring, so nothing comes up here.')}${costs}`;
  if (after < before) return after === 0 ? t('I go here. Nothing can hurt me there this turn.') : t('I go here. That way I lose {n} health less.', { n: before - after });
  if (floodIn(b) <= 1 && floodRow(b) === one.y && to.y !== one.y) return `${t('I go here, off the row that the sea takes next.')}${costs}`;
  // Whoever stands in the way of a blow, or draws it away.
  const ward = wardOf(b);
  const others = [...b.units.filter((other) => other.side === 'crew' && other.id !== id).map((other) => ({ id: other.id, hp: other.hp, name: nameOf(other) })), ...(ward ? [{ id: ward.id, hp: ward.hp, name: WARDS[ward.kind].name }] : [])];
  const [spared] = others.map((other) => ({ ...other, n: lost(other, here) - lost(other, then) })).sort((first, second) => second.n - first.n);
  if (spared && spared.n > 0) return `${t('I go here. Then {name} loses {n} health less.', { name: spared.name, n: spared.n })}${costs}`;
  const foes = b.units.filter(({ side }) => side === 'foe');
  const more = foes.reduce((sum, foe) => sum + lost(foe, then) - lost(foe, here), 0);
  if (more > 0) return `${t('I go here. That costs the creatures {n} more health when the turn ends.', { n: more })}${costs}`;
  const nearer = (cells: readonly Cell[]): boolean => cells.length > 0 && Math.min(...cells.map((cell) => walk(cell, to))) < Math.min(...cells.map((cell) => walk(cell, one)));
  const { goal, props } = b;
  if (goal.kind === 'exit') {
    const far = distances(b, one, b.terrain.flatMap((kind, i): Cell[] => (kind === 'exit' ? [{ x: i % b.w, y: Math.floor(i / b.w) }] : [])));
    if (far[to.y * b.w + to.x]! < far[one.y * b.w + one.x]!) return `${t('I go here. That is closer to the way out.')}${costs}`;
  }
  if (goal.kind === 'lamps' && nearer(goalLamps(b).filter(({ lit }) => !lit))) return `${t('I go here. That is closer to a dark lamp.')}${costs}`;
  if (goal.kind === 'gather' && nearer(props.filter(({ kind }) => kind === 'crate'))) return `${t('I go here. That is closer to a chest.')}${costs}`;
  if (nearer(foes)) return `${t('I go here. That is closer to the creatures.')}${costs}`;
  // Not nearer for whoever walks, but nearer than any of us is now to one of them. That is most of what else counts to the thinker.
  const people = b.units.filter(({ side }) => side === 'crew');
  const reached = (cells: readonly Cell[]): boolean => cells.some((cell) => walk(cell, to) < Math.min(...people.map((other) => walk(cell, other))));
  if (goal.kind === 'lamps' && reached(goalLamps(b).filter(({ lit }) => !lit))) return `${t('I go here. That brings us closer to one of the dark lamps.')}${costs}`;
  if (goal.kind === 'gather' && reached(props.filter(({ kind }) => kind === 'crate'))) return `${t('I go here. That brings us closer to one of the chests.')}${costs}`;
  if (reached(foes)) return `${t('I go here. That brings us closer to one of the creatures.')}${costs}`;
  return `${t('I go here. That is a better place.')}${costs}`;
};

/** Why there is nothing better than to end the turn. */
const enough = (b: Battle): string => {
  const after = dusk(b);
  if (after.result === 'won') return t('End the turn, and the mission is won.');
  const people = b.units.filter(({ side }) => side === 'crew');
  const falling = people.filter(({ id }) => !unitById(after, id));
  const ward = wardOf(b);
  const name = ward && wardOf(after)?.hp === 0 ? WARDS[ward.kind].name : null;
  if (falling.length > 0) return `${t('I see no way out. This turn will be the end of: {names}.', { names: listed(falling.map(nameOf)) })}${name ? ` ${t('{name} will break, and the mission is lost.', { name })}` : ''}`;
  if (name) return t('I see no way to stop it: {name} will break, and the mission is lost.', { name });
  return people.every((one) => lost(one, after) <= 0) && !(lost(wardOf(b) ?? { id: -1 }, after) > 0) ? t('Nobody gets hurt where we stand now. End the turn.') : t('I see nothing better to do now. End the turn.');
};

/** The next step of what is shown, in the words of whoever does it. An attack that is next has a preview, so of it only what follows is said. */
export const saying = (b: Battle, [first, second]: readonly Command[]): string => {
  if (!first || first.do === 'end') return enough(b);
  const { battle: there } = run(b, first);
  const last = second ? run(there, second).battle : there;
  const wins = last.result === 'won' ? ` ${t('That wins the mission.')}` : '';
  if (first.do !== 'move') return `${second ? `${t('Then I walk on.')}${cost(b, [first, second])}` : ''}${wins}`.trim();
  if (second?.do === 'kindle') return `${t('I go here. Then I light the lamp.')}${cost(b, [first, second])}${wins}`;
  if (second?.do === 'pump') return `${t('I go here. Then I work the pump.')}${cost(b, [first, second])}${wins}`;
  if (second?.do !== 'attack') return `${reason(b, first)}${wins}`;
  return `${t('I go here. Then {attack}: {what}.', { attack: attackOf(unitById(there, second.id)!, second.attack).name, what: foretell(there, second).parts.slice(0, 2).join(', ') })}${cost(b, [first, second])}${wins}`;
};
