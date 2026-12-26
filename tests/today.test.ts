import { describe, expect, it } from 'vitest';
import { attackOf } from '../src/game/board';
import { run } from '../src/game/battle';
import { newCampaign } from '../src/game/campaign';
import { DAYS } from '../src/game/days';
import { riddleBattle, riddleCrew } from '../src/game/riddles';
import type { Battle, Command } from '../src/game/state';
import { hasToday, riddleOf } from '../src/game/today';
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
});
