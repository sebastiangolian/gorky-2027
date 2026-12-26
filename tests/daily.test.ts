import { describe, expect, it } from 'vitest';
import { createDaily, dayOf, keepDaily, streakOn } from '../src/game/daily';
import { createBattle } from '../src/game/setup';
import { boast, boastSea } from '../src/share';
import { readDaily } from '../src/store';

describe('the watch of the day', () => {
  it('is the same for everybody on one day, and another one the day after', () => {
    expect(createDaily('2027-01-31')).toEqual(createDaily('2027-01-31'));
    expect(createDaily('2027-01-31').place.map).not.toEqual(createDaily('2027-02-01').place.map);
  });

  it('gives everybody full health and one upgrade, on every day of a year', () => {
    for (let i = 0; i < 366; i++) {
      const { place, crew, seed, gifts } = createDaily(dayOf(new Date(2027, 0, 1 + i, 12)));
      const battle = createBattle(place, crew, seed);
      expect(battle.units.filter(({ side }) => side === 'crew').map(({ kind }) => kind).sort()).toEqual(['juno', 'mara', 'rook']);
      for (const { hp, maxHp } of crew) expect(hp).toBe(maxHp);
      expect(new Set(gifts.map(({ who }) => who)).size).toBe(3);
    }
  });

  it('hands out the same tools as when the watch was new, whatever is sold in the camp by now', () => {
    const tools = (day: string) => createDaily(day).gifts.map(({ id }) => id);
    expect(tools('2026-12-26')).toEqual(['mara-anchor', 'rook-life', 'juno-flare']);
    expect(tools('2026-12-27')).toEqual(['mara-life', 'rook-rivet', 'juno-fins']);
  });

  it('counts days in a row, over the end of a month and a year', () => {
    let kept = keepDaily(null, '2026-12-31', 5);
    kept = keepDaily(kept, '2027-01-01', 9);
    expect(kept).toEqual({ day: '2027-01-01', best: 9, streak: 2, record: 9 });
    // The same day again keeps the better result and is not another day.
    expect(keepDaily(kept, '2027-01-01', 4)).toEqual(kept);
    expect(streakOn(kept, '2027-01-02')).toBe(2);
    expect(streakOn(kept, '2027-01-03')).toBe(0);
    expect(keepDaily(kept, '2027-01-03', 3)).toEqual({ day: '2027-01-03', best: 3, streak: 1, record: 9 });
  });

  it('keeps the nights in a row when the clock goes back a day', () => {
    const kept = { day: '2027-01-03', best: 6, streak: 3, record: 8 };
    expect(streakOn(kept, '2027-01-02')).toBe(3);
    expect(keepDaily(kept, '2027-01-02', 9)).toEqual({ ...kept, record: 9 });
    expect(keepDaily(keepDaily(kept, '2027-01-02', 9), '2027-01-04', 2)).toMatchObject({ day: '2027-01-04', streak: 4 });
  });

  it('does not trust what was saved', () => {
    const good = { day: '2027-01-01', best: 9, streak: 2, record: 9 };
    expect(readDaily(good)).toEqual(good);
    for (const bad of [null, [], 'x', { ...good, day: 'today' }, { ...good, best: -1 }, { ...good, streak: null }]) expect(readDaily(bad)).toBeNull();
  });
});

describe('what is told to a friend', () => {
  it('says how long it was, of the watch of the day and of any other', () => {
    expect(boast('2026-12-26', 11, 3)).toBe('Saltlight, the watch of 26 December: I held for 11 turns, 3 nights in a row. Can you hold longer?');
    expect(boast('2026-12-26', 1, 1)).toContain('I held for 1 turn. Can');
    expect(boast(null, 23)).toBe('Saltlight: I held a night watch for 23 turns before the sea had the place. Can you hold longer?');
    // Nothing goes under on the ship.
    expect(boastSea(5)).toBe('Saltlight: I held a night watch on the Petrel for 5 turns. Can you hold longer?');
  });
});
