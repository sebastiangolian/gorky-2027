import { describe, expect, it } from 'vitest';
import { spread } from '../src/core/grid';
import { meaning, pointedAt, ADVICE } from '../src/game/advice';
import { run } from '../src/game/battle';
import { cellOf, distances, terrain, unitAt } from '../src/game/board';
import { crewFor, type Difficulty } from '../src/game/campaign';
import { FOES } from '../src/game/kinds';
import { missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle } from '../src/game/state';
import { readBoard } from '../src/game/whole';
import { obey, playBattle } from './bot';
import { typical } from './typical';

const LEVELS: readonly Difficulty[] = ['calm', 'steady', 'grim'];
const begin = (id: string, level: Difficulty, seed = 1): Battle => createBattle(missionById(id)!, missionById(id)!.crew.map(recruit), seed, level);
/** Some turns in which nobody of the crew does anything, and nobody of them falls. */
const wait = (b: Battle, turns: number): Battle => {
  let now: Battle = { ...b, units: b.units.map((unit) => (unit.side === 'crew' ? { ...unit, hp: 99, maxHp: 99 } : unit)) };
  for (let i = 0; i < turns; i++) now = run(now, { do: 'end' }).battle;
  return now;
};
/** Games of somebody who does what the light bulb shows, and minds this as well. */
const games = (id: string, count: number, heeds = meaning(id)) => Array.from({ length: count }, (_, i) =>
  playBattle(createBattle(missionById(id)!, crewFor(typical(missionById(id)!, 'steady'), missionById(id)!), i + 1, 'steady'), obey(heeds)));
const blooms = (b: Battle) => b.units.filter(({ kind }) => kind === 'bloom');

describe('the Winding Engine: everything small comes out of the Blooms', () => {
  it.each(LEVELS)('on %s they call in turn 3 while there is room, and a ring beside them says who comes', (level) => {
    const b = wait(begin('engine', level), 2);
    // Whoever has been quick: only the Blooms are left.
    const early = run({ ...wait(begin('engine', level), 1), units: wait(begin('engine', level), 1).units.filter(({ kind, side }) => side === 'crew' || kind === 'bloom'), marks: [] }, { do: 'end' }).battle;
    expect(b.turn).toBe(3);
    expect(early.turn).toBe(3);
    expect(early.marks.length).toBeGreaterThan(0);
    for (const mark of early.marks) {
      expect(mark.foe).toBe('shuck');
      expect(blooms(early).some((bloom) => spread(bloom, mark) <= 8)).toBe(true);
    }
    // It comes out of its ring when the turn ends, like everything else, unless somebody stands on it.
    const { events } = run(early, { do: 'end' });
    for (const { x, y } of early.marks) expect(events.some((event) => event.t === 'emerge' && event.unit.x === x && event.unit.y === y)).toBe(true);
    const [mark] = early.marks;
    const kept = { ...early, units: early.units.map((unit) => (unit.kind === 'mara' ? { ...unit, x: mark!.x, y: mark!.y } : unit)) };
    expect(run(kept, { do: 'end' }).events.some((event) => event.t === 'emerge' && event.unit.x === mark!.x && event.unit.y === mark!.y)).toBe(false);
  });

  it('no wave comes in the turns in which they call, so a ring there is always theirs', () => {
    const { waves } = missionById('engine')!;
    for (const turn of Object.keys(waves!)) expect(Number(turn) % FOES.bloom.calls!.every).not.toBe(0);
  });

  it('one that is gone calls nobody', () => {
    const b = wait(begin('engine', 'steady'), 1);
    expect(run({ ...b, units: b.units.filter(({ side }) => side === 'crew').concat(b.units.filter(({ kind }) => kind === 'shuck')), goal: { kind: 'clear' }, marks: [] }, { do: 'end' }).battle.marks).toEqual([]);
  });

  it('a battle that was saved before keeps the old number, and a new one keeps its own', () => {
    const b = begin('engine', 'steady');
    expect(b.calling).toBeGreaterThan(FOES.bloom.calls!.most);
    expect(readBoard(JSON.parse(JSON.stringify(b)))!.calling).toBe(b.calling);
    const { calling: _, ...old } = b;
    expect(readBoard(JSON.parse(JSON.stringify(old)))).not.toHaveProperty('calling');
    // Three Blooms and one more are four: there they are silent.
    const four = (one: Battle): Battle => {
      const later = wait(one, 1);
      const [shuck] = later.units.filter(({ kind }) => kind === 'shuck');
      return run({ ...later, units: later.units.filter((unit) => unit.side === 'crew' || unit.kind === 'bloom' || unit === shuck), marks: [] }, { do: 'end' }).battle;
    };
    expect(four(old).marks).toEqual([]);
    expect(four(b).marks.length).toBeGreaterThan(0);
  });

  it('what is said before turn 6 holds on every level and in an old battle: they call if there is room for more', () => {
    expect(missionById('engine')!.tips![4]).toMatch(/^In turn 6 they call again, if there is room for more\. /);
    for (const level of LEVELS) for (const old of [false, true]) {
      const { calling, ...rest } = wait(begin('engine', level), 4);
      const b: Battle = old ? rest : { ...rest, calling: calling! };
      const most = b.calling ?? FOES.bloom.calls!.most;
      const [shuck] = b.units.filter(({ kind }) => kind === 'shuck');
      const calls = (small: number): number => {
        const units = b.units.filter((unit) => unit.side === 'crew' || unit.kind === 'bloom').concat(Array.from({ length: small }, (_, i) => ({ ...shuck!, id: 900 + i, x: i, y: 1, intents: [] })));
        const after = run({ ...b, units, marks: [] }, { do: 'end' }).battle;
        expect(after.turn).toBe(6);
        return after.marks.length;
      };
      expect(calls(0)).toBeGreaterThan(0);
      expect(calls(most - 3)).toBe(0);
    }
  });

  it('one lamp between the far ones shows them both', () => {
    const b = begin('engine', 'steady');
    const lamp = b.props.find(({ kind, lit }) => kind === 'lamp' && !lit)!;
    const far = blooms(b).filter(({ y }) => y === 0);
    expect(far).toHaveLength(2);
    for (const bloom of far) expect(spread(bloom, lamp)).toBeLessThanOrEqual(5);
  });
});

describe('the Winding Engine, played', () => {
  it('whoever goes for the source wins sooner than whoever beats the small ones first', () => {
    const weigh = (bloom: boolean, much: number) => ({ units }: Pick<Battle, 'units'>): number =>
      -much * units.reduce((sum, { side, kind, hp }) => sum + (side === 'foe' && (kind === 'bloom') === bloom ? hp * 4 + 7 : 0), 0);
    const [source, small] = [games('engine', 8, weigh(true, 1.2)), games('engine', 8, weigh(false, 3))];
    const turns = (all: typeof source): number => all.reduce((sum, one) => sum + one.turns, 0);
    expect([...source, ...small].every(({ won }) => won)).toBe(true);
    // Not by much any more: the light bulb has learnt to end it together, whichever it goes for.
    expect(turns(source)).toBeLessThanOrEqual(turns(small) - 2);
  }, 120_000);
});

describe('the Salt Road: whoever walks on leaves them behind', () => {
  it.each(LEVELS)('on %s nobody comes up between the crew and the gate', (level) => {
    const b = begin('road', level);
    const exits = b.terrain.flatMap((kind, i) => (kind === 'exit' ? [cellOf(b, i)] : []));
    const mara = b.units.find(({ kind }) => kind === 'mara')!;
    const far = distances({ ...b, units: [] }, mara, exits);
    expect(b.gates.length).toBeGreaterThan(0);
    for (const gate of b.gates) {
      expect(['floor', 'brine']).toContain(terrain(b, gate));
      expect(unitAt(b, gate)).toBeUndefined();
      // One step ahead at most: after the first turn everybody is past them.
      expect(far[gate.y * b.w + gate.x]!).toBeGreaterThan(far[mara.y * b.w + mara.x]! - mara.move);
    }
    // Nobody is there before they have had a turn to walk.
    expect(b.marks).toEqual([]);
  });
  it('the way is won with creatures still about, as Mara says', () => {
    for (const { won, end } of games('road', 8)) {
      expect(won).toBe(true);
      expect(end.units.filter(({ side }) => side === 'crew').every((unit) => terrain(end, unit) === 'exit')).toBe(true);
      expect(end.units.some(({ side }) => side === 'foe')).toBe(true);
    }
  }, 120_000);

  it('the advice points at those ahead, and at nobody behind', () => {
    const b = begin('road', 'steady');
    const [first] = b.units.filter(({ side }) => side === 'foe');
    const left = { units: [...b.units, { ...first!, id: 900, x: 0, y: 9 }] };
    const cells = pointedAt(ADVICE.road!, left);
    expect(cells).toHaveLength(b.units.filter(({ side }) => side === 'foe').length);
    expect(cells.some(({ y }) => y === 9)).toBe(false);
  });
});
