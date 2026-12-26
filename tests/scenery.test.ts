import { expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { ALL_MISSIONS, WAY_MISSIONS } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import { viewFor } from '../src/render/landmarks';
import { PALETTES, type Theme } from '../src/render/themes';

it.each(Object.keys(PALETTES) as Theme[])('missions in the same kind of place (%s) look different', (theme) => {
  const views = [...ALL_MISSIONS, ...WAY_MISSIONS].filter((mission) => mission.theme === theme).map((mission) => viewFor(theme, createBattle(mission, [], 1)));
  // Another salt in landmarks.ts, or one more view, helps when a new mission breaks this.
  expect(new Set(views).size).toBe(views.length);
});

it('a place keeps its view while the sea rises', () => {
  const mission = ALL_MISSIONS.find(({ flood }) => flood)!;
  let battle = createBattle(mission, [], 1);
  const first = viewFor(mission.theme, battle);
  for (let turn = 0; turn < 4; turn++) battle = run({ ...battle, result: 'playing' }, { do: 'end' }).battle;
  expect(battle.terrain).not.toEqual(createBattle(mission, [], 1).terrain);
  expect(viewFor(mission.theme, battle)).toBe(first);
});

it('the green ship lies where her chests are looked for', () => {
  const view = (id: string) => viewFor('ebb', createBattle(ALL_MISSIONS.find((mission) => mission.id === id)!, [], 1));
  expect(view('constance')).toBe(4);
  for (const { id, theme } of ALL_MISSIONS) if (theme === 'ebb' && id !== 'constance') expect(view(id)).not.toBe(4);
});
