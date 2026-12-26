import { expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { ALL_MISSIONS } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import { gate } from '../src/render/gate';
import { viewFor } from '../src/render/landmarks';
import { Shapes } from '../src/render/shapes';
import { PALETTES, type Theme } from '../src/render/themes';

it.each(Object.keys(PALETTES) as Theme[])('missions in the same kind of place (%s) look different', (theme) => {
  const views = ALL_MISSIONS.filter((mission) => mission.theme === theme).map((mission) => viewFor(theme, createBattle(mission, [], 1)));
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

it('there is a gate wherever everybody has to go, and it hides nobody', () => {
  const ways = ALL_MISSIONS.filter(({ goal }) => goal.kind === 'exit');
  expect(ways.length).toBeGreaterThan(4);
  for (const mission of ways) {
    const battle = createBattle(mission, [], 1);
    const shapes = new Shapes();
    gate(shapes, battle, mission.theme);
    const position = shapes.build().getAttribute('position');
    const up = battle.terrain.indexOf('exit') < battle.w;
    const exits = battle.terrain.flatMap((kind, i) => (kind === 'exit' && Math.floor(i / battle.w) === (up ? 0 : battle.h - 1) ? [i % battle.w] : []));
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      expect(Number.isFinite(x + y + z), mission.id).toBe(true);
      // Behind the first row, or in front of the last one and there no higher than a knee.
      if (up) expect(z, mission.id).toBeLessThan(-0.3);
      else {
        expect(z, mission.id).toBeGreaterThan(battle.h - 0.6);
        if (x > Math.min(...exits) - 0.35 && x < Math.max(...exits) + 0.35) expect(y, mission.id).toBeLessThan(0.45);
      }
    }
  }
  const other = new Shapes();
  gate(other, createBattle(ALL_MISSIONS.find(({ goal }) => goal.kind === 'clear')!, [], 1), 'pier');
  expect(other.empty).toBe(true);
});
