import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../src/game/campaign';
import { HELPS } from '../src/game/helps';
import type { FoeKind } from '../src/game/kinds';
import { ALL_MISSIONS, STORY, type Mission } from '../src/game/missions';
import { createBattle, FOE_LETTERS, onLevel, recruit } from '../src/game/setup';
import type { Battle } from '../src/game/state';

const LEVELS: readonly Difficulty[] = ['calm', 'steady', 'grim'];
/** The missions of the story from the ninth on, and what opens behind them. */
const later = ({ id, opens }: Mission): boolean => STORY.findIndex((one) => one.id === (opens ?? id)) >= 8;
const begin = (mission: Mission, level: Difficulty): Battle => createBattle(mission, mission.crew.map(recruit), 1, level);

/** Everything that stands on a board and that will come, without what the creatures have in mind. */
const board = ({ terrain, props, units, waves, gates, goal, flood, heel, grim }: Battle): unknown =>
  [terrain, props, units.map(({ kind, x, y, hp, maxHp, mods }) => [kind, x, y, hp, maxHp, mods]), waves, gates, goal, flood, heel ?? null, grim];
const print = (mission: Mission, levels: readonly Difficulty[]): string => createHash('sha1').update(JSON.stringify(levels.map((level) => board(begin(mission, level))))).digest('hex').slice(0, 10);

/** The boards from before the middle setting became harder: on Calm and on Grim, and on every setting in the first missions. */
const BEFORE: Record<string, string> = {
  landfall: '9940009805', road: '00671ecf26', infirmary: '1532f2ff79', boilers: '69fb2f462c', toll: '4f88e677d3',
  raking: '9a09269145', engine: '502793a920', cottage: '450d10d469', choir: '28f584ee3b', cisterns: '1aa0273ded',
  causeway: '53124b5f97', lamp: '9b638e0269', store: '6023c83be7', office: 'ec2d6911cc', gallery: 'aeac61dba2',
  rope: '2f0021d98c', ebb: '19e7629217', wrecks: 'c2d6f4ca09', channel: '814c8cfba2', legs: '7b51b9140a',
  tide: '09e507a8c8', nine: 'e107941e6c', boy: '120fc061a5', constance: 'ee840382f9', shift: 'fbd9959352',
  castoff: 'c20a80ab92', cargo: '0cc8a293fe', lightship: 'df633fb2fa', patience: 'b699412c07', wake: '1370172608',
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
    expect([steady.terrain, steady.gates, steady.goal, steady.flood, steady.heel]).toEqual([calm.terrain, calm.gates, calm.goal, calm.flood, calm.heel]);
    expect(steady.props.map(({ kind, x, y, lit }) => [kind, x, y, lit])).toEqual(calm.props.map(({ kind, x, y, lit }) => [kind, x, y, lit]));
    for (const [x, y, letter] of cells) {
      const old = mission.map[y]![x]!;
      expect(old === '.' || old in FOE_LETTERS, `${x},${y}`).toBe(true);
      expect(letter === '.' || letter in FOE_LETTERS, `${x},${y}`).toBe(true);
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

  it('nobody has it easier on Grim: more come there', () => {
    // Every wave brings one more Shuck on Grim, beside those that are on the list.
    const all = (battle: Battle): number => battle.units.filter(({ side }) => side === 'foe').length + Object.values(battle.waves).reduce((sum, wave) => sum + wave.length + Number(battle.grim), 0);
    for (const mission of ALL_MISSIONS.filter(later)) expect(all(begin(mission, 'grim')), mission.id).toBeGreaterThan(all(begin(mission, 'steady')));
  });
});
