import { expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { allowed, run } from '../src/game/battle';
import { blockAt, cellsOf, flies, inside, lampsBy, pumpBy, reachable, swims, targets, terrain } from '../src/game/board';
import { helped, HELPS } from '../src/game/helps';
import { follow } from '../src/game/moment';
import { ALL_MISSIONS } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle, Command } from '../src/game/state';
import { CREW, CREW_KINDS } from '../src/game/kinds';
import { createWatch } from '../src/game/watch';

/** What must be true whatever anybody does. */
const problem = (b: Battle): string | null => {
  const taken = new Set<string>();
  for (const unit of b.units) {
    if (unit.hp <= 0 || unit.hp > unit.maxHp) return `${unit.kind} has ${unit.hp} of ${unit.maxHp} health`;
    if (Object.values(unit.charges).some((left) => left < 0)) return `${unit.kind} used more than it had`;
    for (const cell of cellsOf(unit)) {
      const key = `${cell.x},${cell.y}`;
      if (taken.has(key)) return `two on ${key}`;
      taken.add(key);
      const kind = terrain(b, cell);
      if (!inside(b, cell) || kind === 'wall' || kind === 'rubble') return `${unit.kind} inside a wall at ${key}`;
      if (kind === 'water' && !flies(unit) && !swims(unit) && unit.kind !== 'undertow') return `${unit.kind} walks on water at ${key}`;
      if (kind === 'raft' && unit.side === 'foe' && !flies(unit) && !swims(unit)) return `${unit.kind} stands on a raft`;
      if (blockAt(b, cell)) return `${unit.kind} stands on a ${blockAt(b, cell)!.kind}`;
    }
  }
  return null;
};

const anything = (b: Battle, random: Random): Command => {
  const crew = b.units.filter((unit) => unit.side === 'crew');
  if (crew.length === 0 || random.chance(0.18)) return { do: 'end' };
  const unit = random.pick(crew);
  if (random.chance(0.45)) return { do: 'move', id: unit.id, to: random.pick(reachable(b, unit)) };
  const lamp = lampsBy(b, unit)[0];
  if (lamp && random.chance(0.4)) return { do: 'kindle', id: unit.id, lamp: lamp.id };
  const pump = pumpBy(b, unit);
  if (pump && allowed(b, { do: 'pump', id: unit.id, pump: pump.id }) && random.chance(0.4)) return { do: 'pump', id: unit.id, pump: pump.id };
  const attack = random.pick(unit.attacks);
  const at = targets(b, unit, attack);
  return at.length > 0 ? { do: 'attack', id: unit.id, attack, at: random.pick(at) } : { do: 'end' };
};

/** What one sees of a battle. */
const seen = ({ units, props, terrain: ground, fire, marks }: Battle): string => {
  const inOrder = <T extends { id: number }>(all: readonly T[]): T[] => [...all].sort((one, two) => one.id - two.id);
  return JSON.stringify([inOrder(units).map(({ id, x, y, hp }) => [id, x, y, hp]), inOrder(props).map(({ id, x, y, lit, hp }) => [id, x, y, lit, hp]), ground, fire, marks]);
};

const veterans = () => CREW_KINDS.map((kind) => ({ ...recruit(kind), hp: 30, maxHp: 30, attacks: [...CREW[kind].attacks] }));

it.each([...ALL_MISSIONS.map((mission) => [mission.name, () => mission] as const), ...ALL_MISSIONS.filter(({ id }) => HELPS.some(({ to }) => to === id)).map((mission) => [`${mission.name}, with everything from elsewhere,`, () => helped(mission, HELPS.filter(({ to }) => to === mission.id))] as const), ['The night watch', (seed: number) => createWatch(seed, CREW_KINDS)] as const])('%s stays possible whatever people do', (_, place) => {
  for (let seed = 1; seed <= 6; seed++) {
    const random = new Random(seed);
    let b = createBattle(place(seed), veterans(), seed, seed % 2 === 0 ? 'grim' : 'steady');
    for (let i = 0; i < 260 && b.result === 'playing'; i++) {
      const command = anything(b, random);
      const before = JSON.stringify(b);
      const { battle, events } = run(b, command);
      const told = `seed ${seed}, step ${i}, ${JSON.stringify(command)}`;
      // The rules must not touch the battle they were given: undo depends on it.
      if (i % 9 === 0) expect(JSON.stringify(b), told).toBe(before);
      expect(problem(battle), told).toBeNull();
      // Everything that is hurt is also said, so the picture and the numbers cannot drift apart.
      for (const event of events) if (event.t === 'hurt') expect(event.amount, told).toBeGreaterThan(0);
      // The last blow can be shown again from the middle of a turn, so the events say everything.
      expect(seen(follow(b, events)), told).toBe(seen(battle));
      b = battle;
    }
  }
});
