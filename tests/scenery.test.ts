import { Mesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { run } from '../src/game/battle';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { RIDDLES, riddleBattle } from '../src/game/riddles';
import { createBattle } from '../src/game/setup';
import type { Battle } from '../src/game/state';
import { Random } from '../src/core/random';
import { BoardView } from '../src/render/board';
import { plant, pond } from '../src/render/garden';
import { gate } from '../src/render/gate';
import { landmarks, lookOf, viewFor } from '../src/render/landmarks';
import { floor, rubble, wall } from '../src/render/scenery';
import { Shapes } from '../src/render/shapes';
import { PITCH } from '../src/render/stage';
import { PALETTES, type Theme } from '../src/render/themes';
import { setting } from '../src/ui/places';
import { pictured, whereOf } from '../src/ui/screens';

it.each(Object.keys(PALETTES) as Theme[])('missions in the same kind of place (%s) look different', (theme) => {
  const views = ALL_MISSIONS.filter((mission) => mission.theme === theme).map((mission) => viewFor(theme, createBattle(mission, [], 1)));
  // A wall that stands only on one setting does not make it another place.
  for (const mission of ALL_MISSIONS) if (mission.theme === theme) expect(viewFor(theme, createBattle(mission, [], 1, 'calm')), mission.id).toBe(viewFor(theme, createBattle(mission, [], 1)));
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

it('a battle of no mission has the picture of its own view of the sea bed', () => {
  for (const mission of ALL_MISSIONS.filter(({ theme }) => theme === 'ebb')) expect(pictured('ebb', createBattle(mission, [], 1)).theme, mission.id).toBe(whereOf(mission).theme);
  // Nobody waits on the rock in a riddle.
  const riddle = RIDDLES.find(({ theme }) => theme === 'ebb')!;
  expect(pictured('ebb', riddleBattle(riddle))).toEqual({ theme: 'rock', done: true });
  expect(pictured('mine', createBattle(missionById('engine')!, [], 1))).toEqual({ theme: 'mine' });
});

it('where it rains nobody sees the moon', () => {
  for (const mission of ALL_MISSIONS.filter(({ weather }) => weather)) {
    const { theme, ...look } = whereOf(mission);
    if (theme !== 'cover') expect(setting(theme, look), mission.id).not.toContain('class="moon"');
  }
});

/** Nothing large around the board stands on it or reaches over a cell, as the camera sees it. */
const leavesClear = (theme: Theme, battle: Battle): void => {
  const shapes = new Shapes();
  landmarks(shapes, theme, battle);
  const position = shapes.build().getAttribute('position');
  const { w, h } = battle;
  // How far something reaches over what is behind it.
  const over = 1 / Math.tan(PITCH);
  for (let i = 0; i < position.count; i++) {
    const [x, high, y] = [position.getX(i), position.getY(i), position.getZ(i)];
    expect(Number.isFinite(x + high + y)).toBe(true);
    const [across, along] = [x > -0.45 && x < w - 0.55, y > -0.45 && y < h - 0.55];
    if (across && along) expect(high).toBeLessThan(0.1);
    if (across && y >= h - 0.55) expect(y - high * over).toBeGreaterThan(h - 0.7);
    if (along && x <= -0.45) expect(x + high * over).toBeLessThan(-0.3);
  }
};

describe('on the sea bed', () => {
  const places = ALL_MISSIONS.filter(({ theme }) => theme === 'ebb').map((mission) => [mission.id, createBattle(mission, [], 1)] as const);

  it('the first three missions have an hour, a ground and stones of their own', () => {
    const looks = ['ebb', 'wrecks', 'channel'].map((id) => lookOf('ebb', places.find(([one]) => one === id)![1]));
    for (const what of [looks.map(({ hour }) => `${hour!.moon}`), looks.map(({ floor }) => `${floor}`), looks.map(({ stands }) => `${stands}`)]) expect(new Set(what).size).toBe(3);
  });

  it.each(places)('nothing large (%s) stands on the board or hides a cell, also when the board lies on its side', (_, battle) => leavesClear('ebb', battle));
});

it('the garden has its cottage, its fence and its ponds, and none of them hides a cell or a mark', () => {
  const { theme } = missionById('cottage')!;
  const battle = createBattle(missionById('cottage')!, [], 1);
  expect(theme).toBe('garden');
  leavesClear(theme, battle);
  const stones = new Shapes();
  pond(stones, battle, new Random(1));
  // The marks on the cells lie at 0.035.
  expect(Math.max(...Array.from(stones.build().getAttribute('position').array).filter((_, i) => i % 3 === 1))).toBeLessThan(0.035);
  // It is not told apart from the market by its ground only: each of the beds in the middle is another one.
  const beds = [[2, 2], [4, 2], [2, 4], [4, 4]].map(([x, y]) => {
    const shapes = new Shapes();
    plant(shapes, x!, y!, 0.5, false, new Random(1));
    return shapes.build().getAttribute('position').count;
  });
  expect(new Set(beds).size).toBe(4);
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

it.each(Object.keys(PALETTES) as Theme[])('nothing on the board (%s) hides whoever stands behind it', (theme) => {
  const map = ['.......', '.#...#.', '.......', '..##...', '....#..', '...#...', '#......', '.......', '#..M..#'];
  const battle = createBattle({ map, goal: { kind: 'clear' }, waves: {} }, [], 1);
  const top = (draw: (s: Shapes, x: number, y: number, random: Random) => void, x: number, y: number): number => {
    const shapes = new Shapes();
    draw(shapes, x, y, Random.for(x, y, 1));
    if (shapes.empty) return 0;
    const { array } = shapes.build().getAttribute('position');
    expect(Array.from(array).every(Number.isFinite)).toBe(true);
    return Math.max(...Array.from(array).filter((_, i) => i % 3 === 1));
  };
  map.forEach((row, y) => [...row].forEach((letter, x) => {
    if (letter === '#') expect(top((s, ...at) => wall(s, theme, ...at, battle), x, y)).toBeLessThan(y > 5 ? 0.85 : 1.15);
    expect(top((s, ...at) => rubble(s, theme, ...at), x, y)).toBeLessThan(0.75);
    // The marks on the cells lie at 0.035. Only small things may look out of them.
    expect(top((s, ...at) => floor(s, theme, ...at, 0xffffff, false), x, y)).toBeLessThan(0.2);
  }));
});

it('salt and the white creatures stand out on the floors where salt is made', () => {
  for (const theme of ['works', 'pans'] as const) for (const color of PALETTES[theme].floor) {
    const [r, g, b] = [color >> 16, (color >> 8) & 255, color & 255] as [number, number, number];
    // Warm, as wood is, and far from white. Moonlight takes much of the warmth away.
    expect(r - b, theme).toBeGreaterThan(55);
    expect(0.3 * r + 0.59 * g + 0.11 * b, theme).toBeLessThan(165);
  }
  // Two places, not one.
  expect(PALETTES.works.floor).not.toEqual(PALETTES.pans.floor);
});

describe('the board when the ground changes', () => {
  const numbers = (view: BoardView): number[][] => {
    const all: number[][] = [];
    view.root.traverse((one) => {
      if (!(one instanceof Mesh) || one.name === 'ink') return;
      const { array, count } = one.geometry.getAttribute('position');
      all.push([count, ...Array.from({ length: Math.floor(array.length / 97) }, (_, i) => array[i * 97]!)]);
    });
    return all;
  };
  const flooded = (b: Battle): Battle => ({ ...b, terrain: b.terrain.map((kind, i) => (kind !== 'wall' && i >= b.w * (b.h - 2) ? 'water' : kind)) });

  it.each(['cisterns', 'tide', 'patience', 'wrecks', 'causeway'])('%s: looks as if it had been drawn anew', (id) => {
    const { theme } = missionById(id)!;
    const start = createBattle(missionById(id)!, [], 1);
    const spilled: Battle = { ...start, terrain: start.terrain.map((kind, i) => (kind === 'rubble' ? 'floor' : kind === 'floor' && i % 5 === 0 ? 'brine' : kind)) };
    for (const after of [flooded(start), spilled, flooded(spilled)]) {
      const view = new BoardView(start, theme);
      const before = numbers(view);
      view.rebuild(after);
      expect(numbers(view)).toEqual(numbers(new BoardView(after, theme)));
      // And back again, as after the clock.
      view.rebuild(start);
      expect(numbers(view)).toEqual(before);
    }
  });

  it.each(['cisterns', 'tide', 'patience', 'legs'])('%s: only what is new is drawn when the sea takes a row, because a slow phone needs long for all of it', (id) => {
    const start = createBattle(missionById(id)!, [], 1);
    const view = new BoardView(start, missionById(id)!.theme);
    const add = vi.spyOn(Shapes.prototype, 'add');
    view.rebuild(flooded(start));
    expect(add.mock.calls.length).toBeLessThan(60);
    add.mockRestore();
  });
});
