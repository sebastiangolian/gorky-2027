import { describe, expect, it } from 'vitest';
import { attackOf } from '../src/game/board';
import { run } from '../src/game/battle';
import { newCampaign } from '../src/game/campaign';
import { DAYS } from '../src/game/days';
import { riddleBattle, riddleCrew } from '../src/game/riddles';
import type { Battle, Command } from '../src/game/state';
import { hasToday, isSolved, joinToday, keepToday, riddleOf } from '../src/game/today';
import { loadTries, saveTries } from '../src/store';
import { boastRiddle } from '../src/share';

const play = (b: Battle, way: string): Battle => way.split('; ').reduce((now, step) => {
  if (step === 'end') return run(now, { do: 'end' }).battle;
  const [who, what, where] = step.split(' ') as [string, string, string];
  const [x, y] = where.split(',').map(Number) as [number, number];
  const { id } = now.units.find(({ kind }) => kind === who)!;
  return run(now, (what === 'to' ? { do: 'move', id, to: { x, y } } : { do: 'attack', id, attack: what, at: { x, y } }) as Command).battle;
}, b);

describe('the riddle of the day', () => {
  it('can be solved on every day, and not by doing nothing', () => {
    expect(DAYS).toHaveLength(7);
    const all = DAYS.flat();
    expect(new Set(all).size).toBe(all.length);
    for (const line of all) {
      const [map, way] = line.split('|') as [string, string];
      const b = riddleBattle({ map: map.split('/') });
      expect(run(b, { do: 'end' }).battle.result, line).toBe('lost');
      expect(play(b, way), line).toMatchObject({ result: 'won', fallen: [] });
      // Edda and the creatures of the sea bed have not been met yet by everybody.
      expect(map, line).not.toMatch(/[DBrmtcf]/);
    }
  });

  it('is the same all day, another one tomorrow, and does not come back for months', () => {
    const maps = Array.from({ length: 90 }, (_, i) => riddleOf(new Date(Date.UTC(2026, 11, 20 + i)).toISOString().slice(0, 10)).riddle.map.join('/'));
    expect(new Set(maps).size).toBe(90);
    // The 21st of December 2026 is a Monday.
    expect(DAYS[0]!.some((line) => line.startsWith(maps[1]!))).toBe(true);
    expect(DAYS[6]!.some((line) => line.startsWith(maps[0]!))).toBe(true);
    // A clock that is far off breaks nothing.
    for (const day of ['1970-01-01', '2024-02-29', '2099-12-31']) expect(riddleOf(day).riddle.map).toHaveLength(6);
  });

  it('knows who can begin', () => {
    for (let i = 1; i <= 28; i++) {
      const { riddle, first: [who, attack] } = riddleOf(`2027-01-${String(i).padStart(2, '0')}`);
      expect(riddleCrew(riddle)).toContain(who);
      const unit = riddleBattle(riddle).units.find(({ kind }) => kind === who)!;
      expect(unit.attacks).toContain(attack);
      expect(attackOf(unit, attack).name).toBeTruthy();
    }
  });

  it('opens with the mission after which everybody in it is known', () => {
    expect(hasToday(null)).toBe(false);
    expect(hasToday(newCampaign('steady'))).toBe(false);
    expect(hasToday({ ...newCampaign('steady'), stars: { cottage: 1 } })).toBe(true);
  });

  it('can be told about without giving anything away', () => {
    expect(boastRiddle('2026-12-26', 1)).toBe('Saltlight, the riddle of 26 December: solved at the first try. Can you do it?');
    expect(boastRiddle('2026-12-26', 3)).toContain('after 3 tries');
  });

  it('counts days in a row, whatever the clock does', () => {
    const one = keepToday(null, '2027-01-09', 3);
    expect(one).toMatchObject({ day: '2027-01-09', best: 3, streak: 1 });
    expect(keepToday(one, '2027-01-09', 1)).toBe(one);
    expect(keepToday(one, '2027-01-10', 2)).toMatchObject({ best: 2, streak: 2 });
    expect(keepToday(one, '2027-01-12', 2)).toMatchObject({ streak: 1 });
    // On a flight to the west it is yesterday again, and that one has been solved.
    expect(isSolved(one, '2027-01-08')).toBe(true);
    expect(keepToday(one, '2027-01-08', 1)).toBe(one);
    // A clock that was a year ahead does not close it for a year.
    expect(isSolved(one, '2026-01-09')).toBe(false);
    expect(keepToday(one, '2026-01-09', 1)).toMatchObject({ day: '2026-01-09', best: 1, streak: 1 });
  });

  it('joins the days of two devices', () => {
    const at = (day: number, streak: number, best = 1) => ({ day: `2027-01-${day}`, best, streak, record: best });
    expect(joinToday(null, at(10, 2))).toEqual(at(10, 2));
    expect(joinToday(at(10, 1, 4), at(10, 10, 2))).toEqual(at(10, 10, 4));
    // Yesterday was the tenth in a row there, today was solved here.
    expect(joinToday(at(11, 1), at(10, 10))).toEqual(at(11, 11));
    expect(joinToday(at(10, 10), at(11, 1))).toEqual(at(11, 11));
    expect(joinToday(at(14, 3), at(12, 10))).toEqual(at(14, 12));
    expect(joinToday(at(14, 1), at(12, 10))).toEqual(at(14, 1));
  });

  it('remembers the tries of one day only', () => {
    let text = '';
    saveTries('2027-01-10', 3, { setItem: (_, value) => (text = value) });
    expect(loadTries('2027-01-10', { getItem: () => text })).toBe(3);
    expect(loadTries('2027-01-11', { getItem: () => text })).toBe(0);
    for (const bad of ['', '{', 'null', '{"day":"2027-01-10","failed":"x"}']) expect(loadTries('2027-01-10', { getItem: () => bad })).toBe(0);
  });
});
