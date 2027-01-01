import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { crewFor } from '../src/game/campaign';
import { floodRow, run } from '../src/game/battle';
import { terrain } from '../src/game/board';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { createBattle, onLevel } from '../src/game/setup';
import type { Battle } from '../src/game/state';
import { obey, playBattle } from './bot';
import { typical } from './typical';

/** The missions in which the sea comes after the crew. Whoever runs has to be better off there than whoever stays until nobody is left. */
const CLIMBS = ['cisterns', 'tide', 'patience'] as const;

describe('where the sea comes after the crew', () => {
  it.each(CLIMBS)('%s: the last ones come one at a time', (id) => {
    const { waves = {} } = onLevel(missionById(id)!, 'steady');
    const last = Math.max(...Object.keys(waves).map(Number));
    expect(last).toBeGreaterThanOrEqual(6);
    // Nobody waits for them for nothing: there is somebody in every turn.
    for (let turn = 1; turn <= last; turn++) expect(waves[turn]?.length, `turn ${turn}`).toBeGreaterThan(0);
    for (let turn = 5; turn <= last; turn++) expect(waves[turn], `turn ${turn}`).toHaveLength(1);
  });

  it.each(CLIMBS)('%s: somebody says in time that nobody has to beat them all, and more do come after that, on every level', (id) => {
    const mission = missionById(id)!;
    expect(mission.tips![3]).toContain('Nobody has to beat them all');
    for (const level of ['calm', 'steady', 'grim'] as const) expect(Object.keys(onLevel(mission, level).waves ?? {}).some((turn) => Number(turn) > 3), level).toBe(true);
  });

  it.each(['tide', 'patience'] as const)('%s: whoever does what the light bulb shows gets out instead of clearing the board', (id) => {
    const mission = missionById(id)!;
    let [quiet, out] = [0, 0];
    for (let game = 0; game < 5; game++) {
      // The first one is the board everybody gets.
      let b: Battle = createBattle(mission, crewFor(typical(mission, 'steady'), mission), game || ALL_MISSIONS.indexOf(mission) * 97 + 11, 'steady');
      const turn = obey();
      while (b.result === 'playing' && b.turn <= 12) {
        b = turn(b);
        if (b.result === 'playing') b = run(b, { do: 'end' }).battle;
      }
      expect(b.result).toBe('won');
      const crew = b.units.filter(({ side }) => side === 'crew');
      const up = crew.filter((unit) => terrain(b, unit) === 'exit').length;
      // It was over although somebody was still on the way: nobody was left on the board.
      quiet += Number(up < crew.length);
      out += up;
    }
    expect(quiet).toBeLessThanOrEqual(1);
    expect(out / 5).toBeGreaterThanOrEqual(3);
  }, 120_000);

  it('the last ring of The Tide Turns goes under before anybody can come out of it', () => {
    const mission = missionById('tide')!;
    const start = createBattle(mission, [], 1, 'steady');
    // Nobody is there to win or to lose, only the sea and the rings.
    let b: Battle = { ...start, units: [], goal: { kind: 'survive', turns: 99 } };
    const keep = { ...find(mission), hp: 99, maxHp: 99, x: 3, y: 0 };
    b.units.push(keep);
    while (b.turn < 8) b = { ...run(b, { do: 'end' }).battle, units: [keep] };
    expect(b.marks.map(({ foe, y }) => [foe, y])).toEqual([['shuck', floodRow(b)]]);
    expect(run(b, { do: 'end' }).battle.units).toHaveLength(1);
  });
});

const find = (mission: (typeof ALL_MISSIONS)[number]): Battle['units'][number] => createBattle(mission, crewFor(typical(mission, 'steady'), mission), 1).units.find(({ side }) => side === 'crew')!;

it('where everything has to be beaten, the slow ones come first and the last one is quick', () => {
  const slow = new Set(['drudge', 'gaff', 'angler', 'wheeze', 'brood', 'tender']);
  for (const id of ['causeway', 'legs']) {
    const { waves = {} } = onLevel(missionById(id)!, 'steady');
    const last = Math.max(...Object.keys(waves).map(Number));
    expect(waves[last]!.some((kind) => slow.has(kind)), id).toBe(false);
    expect(Number(Object.keys(waves).find((turn) => waves[Number(turn)]!.includes('drudge'))), id).toBeLessThanOrEqual(2);
  }
});

describe('The Long Ebb on the middle setting', () => {
  const mission = missionById('ebb')!;

  it('brings somebody else every turn and nobody twice, and then nobody at all: what is left is the way out', () => {
    const { waves = {} } = onLevel(mission, 'steady');
    const all = Object.values(waves).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(Object.keys(waves).map(Number)).toEqual([1, 2, 3, 4]);
    for (const wave of Object.values(waves)) expect(wave.some((kind) => kind !== 'shuck')).toBe(true);
  });

  it.each(['calm', 'steady', 'grim'] as const)('has more cells on the way out than people, and some of them a row nearer, for whoever comes last (%s)', (level) => {
    const { map } = onLevel(mission, level);
    const exits = map.map((row) => row.match(/E/g)?.length ?? 0);
    expect(exits.slice(0, 2)).toEqual([4, 3]);
    expect(exits.reduce((sum, one) => sum + one, 0)).toBeGreaterThan(mission.crew.length);
  });

  it('is over in six turns for somebody who is careful, and nobody is locked in', () => {
    const games = Array.from({ length: 8 }, (_, seed) => playBattle(createBattle(mission, crewFor(typical(mission, 'steady'), mission), seed + 900, 'steady'), { care: 1, random: new Random(seed + 900) }));
    expect(games.every(({ won }) => won)).toBe(true);
    expect(games.reduce((sum, { turns }) => sum + turns, 0) / games.length).toBeLessThanOrEqual(6);
  }, 60_000);
});
