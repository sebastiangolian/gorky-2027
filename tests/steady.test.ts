import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../src/game/campaign';
import { GRIM, run } from '../src/game/battle';
import { reachable } from '../src/game/board';
import { HELPS } from '../src/game/helps';
import { FOES, type FoeKind } from '../src/game/kinds';
import { ALL_MISSIONS, STORY, type Mission } from '../src/game/missions';
import { createBattle, FOE_LETTERS, onLevel, recruit, thicker } from '../src/game/setup';
import type { Battle } from '../src/game/state';

const LEVELS: readonly Difficulty[] = ['calm', 'steady', 'grim'];
/** The missions of the story from the ninth on, and what opens behind them. */
const later = ({ id, opens }: Mission): boolean => STORY.findIndex((one) => one.id === (opens ?? id)) >= 8;
const begin = (mission: Mission, level: Difficulty): Battle => createBattle(mission, mission.crew.map(recruit), 1, level);

/** Everything that stands on a board and that will come, without what the creatures have in mind. */
const board = ({ terrain, props, units, waves, gates, goal, flood, heel, grim }: Battle): unknown =>
  [terrain, props, units.map(({ kind, x, y, hp, maxHp, mods }) => [kind, x, y, hp, maxHp, mods]), waves, gates, goal, flood, heel ?? null, grim];
const print = (mission: Mission, levels: readonly Difficulty[]): string => createHash('sha1').update(JSON.stringify(levels.map((level) => board(begin(mission, level))))).digest('hex').slice(0, 10);

/** The boards from before the middle setting became harder: on Calm and on Grim, and on every setting in the first missions. Twelve have got better boards since: The Salt Road, The Boiler House, The Raking Floors, The Winding Engine, The Cisterns, The Lamp Store, The Harbour Office, The Crystal Gallery, The Long Ebb, The Channel Lights, The Boy Who Counted and The Lightship. */
const BEFORE: Record<string, string> = {
  landfall: '9940009805', road: '37c2adf430', infirmary: '1532f2ff79', boilers: 'f2f1fe021e', toll: '4f88e677d3',
  raking: '230feac93f', engine: '6dac0aab51', cottage: '450d10d469', choir: '28f584ee3b', cisterns: '4eb12ad698',
  causeway: '53124b5f97', lamp: '9b638e0269', store: '03ee2d6d2f', office: 'cdb75d8e59', gallery: 'bcb6881156',
  rope: '2f0021d98c', ebb: '62f65359e7', wrecks: 'c2d6f4ca09', channel: 'a9836155fa', legs: '7b51b9140a',
  tide: '09e507a8c8', nine: 'e107941e6c', boy: 'f44860ef00', constance: 'ee840382f9', shift: 'fbd9959352',
  castoff: 'c20a80ab92', cargo: '0cc8a293fe', lightship: '9b0faf2386', patience: 'b699412c07', wake: '1370172608',
};

describe('the middle setting is harder from the ninth mission on', () => {
  it.each(ALL_MISSIONS.map((mission) => [mission.id, mission] as const))('%s: every board that was to stay is as it was', (id, mission) => {
    expect(print(mission, later(mission) ? ['calm', 'grim'] : LEVELS)).toBe(BEFORE[id]);
  });

  it('there and nowhere else', () => {
    expect(ALL_MISSIONS.filter(({ steady }) => steady).map(({ id }) => id)).toEqual(ALL_MISSIONS.filter(later).map(({ id }) => id));
    for (const mission of ALL_MISSIONS.filter(later)) expect(board(begin(mission, 'steady')), mission.id).not.toEqual(board(begin({ ...mission, steady: undefined } as unknown as Mission, 'steady')));
  });

  it.each(ALL_MISSIONS.filter(later).map((mission) => [mission.id, mission] as const))('%s: only creatures change, and only to some that have been met', (id, mission) => {
    const { cells = [] } = mission.steady!;
    const [calm, steady] = (['calm', 'steady'] as const).map((level) => begin(mission, level)) as [Battle, Battle];
    // A wall can stand on what is ground on the other settings, and everything can still be reached.
    const walls = cells.filter(([, , letter]) => letter === '#').map(([x, y]) => y * calm.w + x);
    expect(walls.map((i) => [calm.terrain[i], steady.terrain[i]])).toEqual(walls.map(() => ['floor', 'wall']));
    const open = (b: Battle): number => reachable({ ...b, units: [] }, { ...b.units[0]!, move: 99 }).length;
    expect(open(steady)).toBe(open(calm) - walls.length);
    expect([steady.terrain.map((kind, i) => (walls.includes(i) ? calm.terrain[i] : kind)), steady.gates, steady.goal, steady.flood, steady.heel]).toEqual([calm.terrain, calm.gates, calm.goal, calm.flood, calm.heel]);
    expect(steady.props.map(({ kind, x, y, lit }) => [kind, x, y, lit])).toEqual(calm.props.map(({ kind, x, y, lit }) => [kind, x, y, lit]));
    for (const [x, y, letter] of cells) {
      const old = mission.map[y]![x]!;
      expect(old === '.' || old in FOE_LETTERS, `${x},${y}`).toBe(true);
      expect(letter === '.' || (letter === '#' && old === '.') || letter in FOE_LETTERS, `${x},${y}`).toBe(true);
      // What waits there from another mission would take the place of the creature, or the other way round.
      expect(HELPS.some((help) => help.to === id && help.kind !== 'bolt' && help.cells.some((cell) => cell.x === x && cell.y === y)), `${x},${y}`).toBe(false);
    }
    const kinds = (one: Mission): FoeKind[] => [...one.map.flatMap((row) => [...row].flatMap((letter) => FOE_LETTERS[letter] ?? [])), ...Object.values(one.waves ?? {}).flat()];
    const place = STORY.findIndex((one) => one.id === (mission.opens ?? id));
    const met = new Set([...STORY.slice(0, place + (mission.opens ? 1 : 0)), mission].flatMap(kinds));
    for (const kind of kinds(onLevel(mission, 'steady'))) expect(met.has(kind), kind).toBe(true);
    // Nobody who was to be met here stays away.
    for (const kind of kinds(mission)) expect(kinds(onLevel(mission, 'steady')), kind).toContain(kind);
    // A wave of nobody would keep the mission from being over.
    expect(Object.values(steady.waves).every((wave) => wave.length > 0)).toBe(true);
  });

  it('whoever has more health there has it from the first turn on, and shows it', () => {
    for (const mission of ALL_MISSIONS.filter(later)) for (const [x, y, letter, more = 0] of mission.steady!.cells ?? []) {
      if (letter === '.' || letter === '#') continue;
      const kind = FOE_LETTERS[letter]!;
      const one = begin(mission, 'steady').units.find((unit) => unit.x === x && unit.y === y)!;
      expect([one.kind, one.hp, one.maxHp], `${mission.id} ${x},${y}`).toEqual([kind, FOES[kind].hp + more, FOES[kind].hp + more]);
      // What is great has no more than on Grim, and the others no more than one good blow.
      expect(more, `${mission.id} ${x},${y}`).toBeLessThanOrEqual(FOES[kind].boss ? GRIM.boss : 2);
    }
  });

  it('what comes up in some turns has a thicker crust, and only there', () => {
    const map = ['M....', '.....', '....*'];
    const crust = { 2: 1 };
    const up = (level: Difficulty, turns: number): number[] => {
      let b = createBattle({ map, goal: { kind: 'survive', turns: 9 }, waves: { 1: ['shuck'], 2: ['shuck'] }, steady: { crust } }, [{ ...recruit('mara'), hp: 99, maxHp: 99 }], 1, level);
      for (let i = 0; i < turns; i++) b = run(b, { do: 'end' }).battle;
      return b.units.filter(({ kind }) => kind === 'shuck').map(({ maxHp }) => maxHp);
    };
    expect(up('steady', 2)).toEqual([3, 4]);
    expect(up('calm', 2)).toEqual([3, 3]);
  });

  it('no more than eight creatures stand there at first', () => {
    for (const mission of ALL_MISSIONS.filter(later)) expect(begin(mission, 'steady').units.filter(({ side }) => side === 'foe').length, mission.id).toBeLessThanOrEqual(8);
  });

  it('the lights of the lightship do not go out faster than they are lit', () => {
    // With five lamps, and Wick-eaters climbing out until turn 6, somebody in a hurry needed 14 turns, and a player gave up in turn 13.
    const ship = ALL_MISSIONS.find(({ id }) => id === 'lightship')!;
    for (const level of LEVELS) {
      const { props, units, waves, terrain, w, h } = begin(ship, level);
      expect(props.filter(({ kind }) => kind === 'lamp').map(({ lit }) => lit), level).toEqual([false, false, false, false]);
      expect([...units.map(({ kind }) => kind), ...Object.values(waves).flat()].filter((kind) => kind === 'wickeater').length, level).toBeLessThanOrEqual(3);
      expect(Math.max(...Object.keys(waves).map(Number)), level).toBeLessThanOrEqual(4);
      // The way from the lower lamps to the upper ones is as wide as the deck, and the lower ones do not stand beside a gap.
      expect(terrain.slice(5 * w + 1, 6 * w - 1), level).toEqual(Array(w - 2).fill('floor'));
      for (const { x, y } of props.filter(({ kind }) => kind === 'lamp')) for (const row of [y - 1, y + 1]) if (row >= 0 && row < h) expect(terrain[row * w + x], `${level} ${x},${row}`).not.toBe('water');
    }
  });

  it('nobody has it easier on Grim: more come there', () => {
    // Every wave brings one more Shuck on Grim, beside those that are on the list.
    // A ring in the last row that is still dry goes under before anybody comes out of it.
    const dry = ({ gates, h, flood }: Battle, turn: number): boolean => flood === null || turn < flood || gates.some(({ y }) => y < h - 1 - (turn - flood));
    const all = (battle: Battle): number => battle.units.filter(({ side }) => side === 'foe').length + Object.entries(battle.waves).filter(([turn]) => dry(battle, Number(turn))).reduce((sum, [, wave]) => sum + wave.length + Number(battle.grim), 0);
    for (const mission of ALL_MISSIONS.filter(later)) expect(all(begin(mission, 'grim')), mission.id).toBeGreaterThan(all(begin(mission, 'steady')));
  });
});

it('a kind has the health that is said of it: as much as the weakest and the toughest of it on any board', () => {
  const tougher = (level: Difficulty) => (Object.keys(FOES) as FoeKind[]).flatMap((kind) => {
    const more = thicker(ALL_MISSIONS, kind, level);
    return more[1] > 0 ? [[kind, ...more]] : [];
  });
  const steady = tougher('steady');
  expect(steady).toContainEqual(['choir', 2, 2]);
  expect(steady).toContainEqual(['shuck', 0, expect.any(Number)]);
  // Nobody stands on a board of the story with a number that the notebook does not give.
  for (const mission of ALL_MISSIONS) for (const { side, kind, maxHp } of createBattle(mission, mission.crew.map(recruit), 1, 'steady').units.filter((unit) => unit.side === 'foe')) {
    const [least, most] = thicker(ALL_MISSIONS, kind as FoeKind, 'steady');
    expect(side === 'foe' && maxHp >= FOES[kind as FoeKind].hp + least && maxHp <= FOES[kind as FoeKind].hp + most, `${mission.id} ${kind} ${maxHp}`).toBe(true);
  }
  expect([...tougher('calm'), ...tougher('grim')]).toEqual([]);
});
