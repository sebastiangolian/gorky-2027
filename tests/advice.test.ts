import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { ADVICE, adviceOn, heeding, pointedAt } from '../src/game/advice';
import { run } from '../src/game/battle';
import { terrain } from '../src/game/board';
import { App } from '../src/app';
import { crewFor, newCampaign, type Campaign } from '../src/game/campaign';
import { DARES, taken } from '../src/game/dares';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle } from '../src/game/state';
import { about, lampNews, snuffed } from '../src/lessons';
import { loadBattle, saveBattle } from '../src/store';
import { playBattle } from './bot';
import { HASTY } from './heeds';
import { declare, find, scene } from './helpers';
import { typical } from './typical';

const boilers = missionById('boilers')!;
const fresh = (id: string): Battle => createBattle(missionById(id)!, missionById(id)!.crew.map(recruit), 1);

describe('the advice to whoever tries again', () => {
  it('is only for them: not the first time, not on Grim and not with a dare', () => {
    const b = fresh('boilers');
    expect(adviceOn(boilers, b)).toBeNull();
    expect(adviceOn(boilers, { ...b, again: true })).toBe(ADVICE.boilers);
    expect(adviceOn(boilers, { ...b, again: true, grim: true })).toBeNull();
    expect(adviceOn(boilers, { ...b, again: true, dare: taken(DARES.boilers![0]!) })).toBeNull();
    expect(adviceOn({ id: 'landfall' }, { ...b, again: true })).toBeNull();
  });

  it('is not given again to whoever has won the mission and begins it once more', () => {
    const begun = (stars: Record<string, number>): boolean => {
      const app = Object.create(App.prototype) as { campaign: Campaign; enter: (mission: unknown, battle: Battle) => void; start: App['start'] };
      let again = false;
      app.campaign = { ...newCampaign('steady'), stars };
      app.enter = (_, battle) => void (again = battle.again === true);
      app.start(missionById('road')!, undefined, { begin: false, again: true });
      return again;
    };
    expect(begun({ landfall: 3 })).toBe(true);
    expect(begun({ landfall: 3, road: 2 })).toBe(false);
  });

  it('is short, comes from somebody who is there, and speaks of something that is on the board', () => {
    for (const [id, one] of Object.entries(ADVICE)) {
      const mission = ALL_MISSIONS.find((other) => other.id === id)!;
      expect(mission.crew, id).toContain(one.who);
      expect(one.text.length, id).toBeLessThanOrEqual(75);
      const b = fresh(id);
      const places = pointedAt(one, b);
      expect(places.length, id).toBeGreaterThan(0);
      for (const cell of places) expect(terrain(b, cell), id).not.toBe('wall');
    }
  });

  it('is still there when the page was closed before the first order', () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
    const battle: Battle = { ...fresh('boilers'), again: true };
    saveBattle('mission', { mission: 'boilers', theme: 'works', battle, rewinds: 1 }, storage);
    expect(adviceOn(boilers, loadBattle('mission', storage)!.battle)).toBe(ADVICE.boilers);
  });

  it.each(['boilers', 'ebb'] as const)('helps somebody in a hurry: %s', (id) => {
    const mission = missionById(id)!;
    const played = (told: boolean) => Array.from({ length: 12 }, (_, seed) =>
      playBattle(createBattle(mission, crewFor(typical(mission, 'steady'), mission), seed + 1), { ...HASTY, random: new Random(seed), ...(told ? { heeds: heeding(id)! } : {}) }, HASTY.most));
    const [heeds, hurries] = [played(true), played(false)];
    const sum = (all: typeof heeds, what: 'turns' | 'lost'): number => all.reduce((total, one) => total + one[what], 0);
    expect(heeds.filter(({ won }) => won).length).toBe(12);
    expect(sum(heeds, 'turns')).toBeLessThan(sum(hurries, 'turns') - 12);
    expect(sum(heeds, 'lost')).toBeLessThanOrEqual(sum(hurries, 'lost'));
  }, 180_000);
});

describe('a lamp that goes out in the turn of the creatures', () => {
  const after = (b: Battle): string => lampNews(snuffed(b, run(b, { do: 'end' }).events));

  it('is put down to whoever did it', () => {
    const b = declare(scene(['L....', 'k....', '....M']), 'wickeater', 'snuff', { dir: 0 });
    expect(after(b)).toBe('Wick-eater puts out a lamp.');
    // Any other blow does it as well.
    expect(after(declare(scene(['L....', 's....', '....M']), 'shuck', 'pinch', { dir: 0 }))).toBe('Shuck puts out a lamp.');
  });

  it('is told in one line, however many there are', () => {
    const b = scene(['L...L', 'k...k', '..M..']);
    for (const unit of b.units) if (unit.side === 'foe') unit.intents = [{ attack: 'snuff', aim: { dir: 0 } }];
    expect(after(b)).toBe('Wick-eaters put out 2 lamps.');
    const one = declare(scene(['LLL..', '.d...', '....M']), 'drudge', 'slam', { dir: 0 });
    expect(after(one)).toBe('Drudge puts out 3 lamps.');
    const mixed = declare(declare(scene(['L.L..', 'k.s..', '....M']), 'wickeater', 'snuff', { dir: 0 }), 'shuck', 'pinch', { dir: 0 });
    expect(after(mixed)).toBe('2 lamps go out: Wick-eater and Shuck.');
  });

  it('is told from an explosion, and from somebody who is thrown against it', () => {
    expect(after(declare(scene(['Lo...', '.s...', '.....', '....M']), 'shuck', 'pinch', { dir: 0 }))).toBe('An explosion puts out a lamp.');
    const thrown = declare(scene(['h.r.L', '.....', 'M....']), 'hullback', 'ram', { dir: 1 });
    expect(after(thrown)).toBe('A blow puts out a lamp.');
  });

  it('is gone when the sea has taken it, and one that was dark is nothing new', () => {
    const b = scene(['M....', '.....', 'L.l..'], { flood: 1 });
    expect(after(b)).toBe('The sea takes a lamp.');
    expect(after(scene(['M....', 'l....']))).toBe('');
  });

  it('says so a turn before, when the lamp is tapped', () => {
    const b = declare(scene(['L...L', 'k....', '....M']), 'wickeater', 'snuff', { dir: 0 });
    expect(about(b, { x: 0, y: 0 })!.text).toBe('It goes out when the turn ends, unless you stop the creature that aims at it: Wick-eater.');
    expect(about(b, { x: 4, y: 0 })!.text).toMatch(/^Creatures in its light take full damage\./);
    expect(about(scene(['M....', '.....', 'L....'], { flood: 1 }), { x: 0, y: 2 })!.text).toMatch(/^It goes out when the turn ends\./);
  });

  it('names the creature everybody has seen, not where it stood', () => {
    const b = declare(scene(['L....', 'k....', '....M']), 'wickeater', 'snuff', { dir: 0 });
    expect(snuffed(b, run(b, { do: 'end' }).events)[0]).toMatchObject({ what: 'creature', by: { id: find(b, 'wickeater').id } });
  });
});
