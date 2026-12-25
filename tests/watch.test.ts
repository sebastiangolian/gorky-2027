import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { CREW_KINDS as EVERYBODY } from '../src/game/kinds';
import { createBattle, recruit } from '../src/game/setup';
import { createWatch, waveFor } from '../src/game/watch';
import { blockAt, distances, terrain } from '../src/game/board';
import { playBattle } from './bot';

/** Four go out at a time. */
const CREW_KINDS = EVERYBODY.slice(0, 4);

describe('the night watch', () => {
  it('always finds a place where people can get everywhere', () => {
    for (let seed = 0; seed < 150; seed++) {
      const battle = createBattle(createWatch(seed, CREW_KINDS), CREW_KINDS.map(recruit), seed);
      expect(battle.units.filter(({ side }) => side === 'crew')).toHaveLength(4);
      const [first] = battle.units;
      const far = distances(battle, first!, [first!]);
      battle.terrain.forEach((kind, i) => {
        const cell = { x: i % battle.w, y: Math.floor(i / battle.w) };
        if (terrain(battle, cell) === 'floor' && !blockAt(battle, cell)) expect(far[i], `seed ${seed}, ${kind} at ${cell.x},${cell.y}`).toBeLessThan(Infinity);
      });
      expect(battle.props.some(({ kind, lit }) => kind === 'lamp' && lit)).toBe(true);
    }
  });

  it('gets harder and has quiet turns', () => {
    const size = (turn: number) => Array.from({ length: 50 }, (_, seed) => waveFor(turn, new Random(seed)).length).reduce((sum, count) => sum + count, 0) / 50;
    expect(size(5)).toBe(0);
    expect(size(1)).toBeLessThan(size(7));
    expect(size(12)).toBeGreaterThan(1.5);
  });

  it('ends, and careful people last longer', () => {
    const last = (care: number) => [1, 2, 3].map((seed) => playBattle(createBattle(createWatch(seed, CREW_KINDS), CREW_KINDS.map(recruit), seed), { care, random: new Random(seed) }, 30).turns);
    const mean = (turns: number[]) => turns.reduce((sum, one) => sum + one, 0) / turns.length;
    // Even a little care is enough. Very careful play lasts longer still, but takes the bot much longer to work out.
    const careful = last(0.3);
    const careless = last(0.05);
    expect(mean(careful)).toBeGreaterThan(mean(careless));
    expect(mean(careless)).toBeGreaterThanOrEqual(4);
  });
});
