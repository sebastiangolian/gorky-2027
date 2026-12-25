import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { CREW_KINDS as EVERYBODY } from '../src/game/kinds';
import { createBattle, recruit } from '../src/game/setup';
import { floodIn, floodRow, run } from '../src/game/battle';
import { createWatch, TIDE, waveFor } from '../src/game/watch';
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

  it('begins at once, with nothing hidden behind the crew', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const b = createBattle(createWatch(seed, CREW_KINDS), CREW_KINDS.map(recruit), seed);
      expect(b.units.filter(({ side }) => side === 'foe'), `${seed}`).toHaveLength(2);
      for (const one of b.units.filter(({ side }) => side === 'crew')) expect(b.props.some(({ x, y }) => x === one.x && y === one.y - 1), `${seed}`).toBe(false);
    }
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

  it('brings what lives further down once the night gets on', () => {
    const seen = (turn: number) => new Set(Array.from({ length: 200 }, (_, seed) => waveFor(turn, new Random(seed))).flat());
    for (const foe of ['murk', 'brood', 'tender'] as const) {
      expect(seen(4).has(foe)).toBe(false);
      expect(seen(9).has(foe)).toBe(true);
    }
    for (let seed = 0; seed < 200; seed++) expect(waveFor(12, new Random(seed)).filter((foe) => foe === 'tender').length).toBeLessThan(2);
  });

  it('gives the board to the sea, a row every few turns, and stops at the last one', () => {
    let b = createBattle(createWatch(3, CREW_KINDS), CREW_KINDS.map(recruit), 3);
    const rows: (number | null)[] = [];
    for (let turn = 1; turn < 45; turn++) {
      // Nobody can fall here: only the sea is looked at.
      b = { ...b, units: b.units.filter(({ side }) => side === 'crew').map((unit) => ({ ...unit, hp: 90, maxHp: 90 })), marks: [] };
      const [row, due] = [floodRow(b), floodIn(b) === 0];
      b = run(b, { do: 'end' }).battle;
      if (floodRow(b) !== row) {
        expect(due).toBe(true);
        rows.push(b.turn - 1);
      }
    }
    expect(rows).toEqual(Array.from({ length: b.h - 1 }, (_, i) => TIDE.from + i * TIDE.every));
    expect(floodRow(b)).toBeNull();
    expect(b.units).toHaveLength(4);
    expect(b.result).toBe('playing');
  });
});
