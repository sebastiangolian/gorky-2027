import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { dusk, run } from '../src/game/battle';
import { at, attackOf, covered, reachable, unitById } from '../src/game/board';
import { crewFor } from '../src/game/campaign';
import { FOES, type FoeKind } from '../src/game/kinds';
import { missionById } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import type { Battle, Unit } from '../src/game/state';
import { find, has, scene } from './helpers';
import { playTurn } from './bot';
import { typical } from './typical';

const GREAT = [['lamp', 'undertow', 3], ['nine', 'auger', 2], ['wake', 'wake', 2]] as const;
const begin = (id: string, level: 'calm' | 'steady' | 'grim', seed: number): Battle => createBattle(missionById(id)!, crewFor(typical(missionById(id)!, level), missionById(id)!), seed, level);

/** Boards from the second half of the fight, as a careful crew gets to see them at the start of a turn. */
const second = (id: string, kind: FoeKind, level: 'calm' | 'steady' | 'grim'): Battle[] => {
  const boards: Battle[] = [];
  for (let seed = 1; seed <= 8; seed++) {
    let b = begin(id, level, seed);
    find(b, kind).hp = Math.floor(find(b, kind).maxHp / 2);
    const random = new Random(seed);
    for (let i = 0; i < 6 && b.result === 'playing' && has(b, kind); i++) {
      b = run(b, { do: 'end' }).battle;
      if (b.result !== 'playing') break;
      if (has(b, kind) && find(b, kind).intents.length > 0) boards.push(b);
      b = playTurn(b, { care: 0.5, random });
      if (has(b, kind)) find(b, kind).hp = Math.max(1, find(b, kind).hp);
    }
  }
  return boards;
};
/** Is there a place for all of these at the same time where the turn costs them nothing, as the preview would show it? */
const safe = (b: Battle, walkers: readonly Unit[]): boolean => {
  const foes = b.units.filter(({ side }) => side === 'foe');
  const ends = (crew: readonly Unit[]): boolean => {
    const after = dusk({ ...b, units: [...crew, ...foes] });
    return crew.every(({ id, hp }) => (unitById(after, id)?.hp ?? 0) >= hp);
  };
  const ways = walkers.map((one) => reachable(b, one).map(({ x, y }) => ({ ...one, x, y })).filter((there) => ends([there]))).sort((one, two) => one.length - two.length);
  let tries = 0;
  const seat = (crew: readonly Unit[]): boolean => {
    if (crew.length === ways.length) return (tries += 1) < 500 && ends(crew);
    return ways[crew.length]!.some((there) => !crew.some(({ x, y }) => x === there.x && y === there.y) && seat([...crew, there]));
  };
  return seat([]);
};

describe('the great creatures in their second half on the middle setting', () => {
  it.each(GREAT)('%s: once more than elsewhere, and only from half health down', (id, kind, usual) => {
    for (const level of ['calm', 'grim'] as const) for (const b of second(id, kind, level)) expect(find(b, kind).intents.length).toBeLessThanOrEqual(usual);
    const boards = second(id, kind, 'steady');
    const more = boards.filter((b) => find(b, kind).intents.length > usual);
    expect(more.length).toBeGreaterThan(boards.length / 5);
    expect(more.every(({ turn }) => turn % 2 === 0)).toBe(true);
    for (const b of boards) expect(find(b, kind).intents.length).toBeLessThanOrEqual(usual + 1);
    const whole = begin(id, 'steady', 1);
    expect(find(run(whole, { do: 'end' }).battle, kind).intents.length).toBeLessThanOrEqual(FOES[kind].strikes ?? 1);
  });

  it.each(GREAT)('%s: whoever can walk has somewhere to go, and no barrel is taken', (id, kind, usual) => {
    let looked = 0;
    for (const b of second(id, kind, 'steady')) {
      const great = find(b, kind);
      if (great.intents.length <= usual) continue;
      const [first] = great.intents;
      expect(first!.attack).toBe(FOES[kind].encore);
      const cells = covered(b, great, attackOf(great, first!.attack), first!.aim).map((cell) => at(b, cell));
      expect(b.props.some((prop) => prop.kind === 'barrel' && cells.includes(at(b, prop)))).toBe(false);
      const walkers = b.units.filter(({ side, held }) => side === 'crew' && !held);
      if (walkers.length === 0) continue;
      expect(safe(b, walkers), `${id} turn ${b.turn}`).toBe(true);
      looked += 1;
    }
    expect(looked).toBeGreaterThan(4);
  });

  it('it does not come where it would leave somebody nowhere to go', () => {
    // In a corner between two walls with the crusher in front: whatever falls there takes the last cell.
    const b = scene(['U.#', '..M', '###']);
    Object.assign(find(b, 'undertow'), { fierce: true, hp: 10 });
    const after = run(b, { do: 'end' }).battle;
    expect(find(after, 'undertow').intents.length).toBeLessThanOrEqual(3);
  });

  it('a battle that was begun before goes on as it was', () => {
    const b = begin('lamp', 'steady', 1);
    for (const unit of b.units) delete unit.fierce;
    Object.assign(find(b, 'undertow'), { hp: 10 });
    expect(find(run(b, { do: 'end' }).battle, 'undertow').intents.length).toBeLessThanOrEqual(3);
  });
});
