import { describe, expect, it } from 'vitest';
import { atSea, changeLine, crewChange, newCampaign, type Campaign } from '../src/game/campaign';
import { gather, listen, TALKS, waiting } from '../src/game/fireside';
import { STORY, WAY_MISSIONS } from '../src/game/missions';
import { AWAY, awayLong, dayNumber, recapOf, RECAPS } from '../src/game/recap';
import type { Battle } from '../src/game/state';
import { PL } from '../src/lang/pl';
import { readCampaign } from '../src/store';
import { pack, unpack } from '../src/travel';
import { film } from '../src/ui/film';
import { place } from '../src/ui/places';

/** Everything before that mission has been won. */
const before = (id?: string): Campaign => {
  const won = id ? STORY.slice(0, STORY.findIndex((mission) => mission.id === id)) : STORY;
  return { ...newCampaign('steady'), stars: Object.fromEntries(won.map((mission) => [mission.id, 2])) };
};

describe('after mission 18', () => {
  it('the last picture of the film leads over to the voyage', () => {
    expect(film('home').at(-1)!.text).toBe('They took the drill of Number Nine aboard the Petrel, for scrap. It was switched off. It hummed.');
  });
});

describe('on the way home', () => {
  it('the camp is aboard, from mission 19 until the end', () => {
    expect(STORY.filter(({ id }) => atSea(before(id))).map(({ id }) => id)).toEqual(WAY_MISSIONS.map(({ id }) => id));
    expect(atSea(before())).toBe(false);
  });

  it('whoever does not go stays at the wheel, one at a time', () => {
    const lines = WAY_MISSIONS.flatMap(({ id }) => {
      const change = crewChange(before(id));
      return change ? [[id, changeLine(change)]] : [];
    });
    expect(lines).toEqual([
      ['cargo', 'Juno stays at the wheel. Hessel comes with you.'],
      ['lightship', 'Edda stays at the wheel. Juno comes with you.'],
      ['patience', 'Mara stays at the wheel. Edda comes with you.'],
      ['wake', 'Rook stays at the wheel. Mara comes with you.'],
    ]);
    expect(PL['{names} stays at the wheel.']).toBe('{names} zostaje przy sterze.');
  });

  it('has the sea in the window, and no lighthouse', () => {
    expect(place('camp', false, { sea: true })).toContain('porthole');
    expect(place('camp', false, {})).not.toContain('porthole');
  });
});

describe('what happened so far', () => {
  const today = dayNumber(new Date(2026, 11, 29, 23, 30));

  it('counts days by the calendar, as whole numbers', () => {
    expect(Number.isInteger(today)).toBe(true);
    expect(dayNumber(new Date(2027, 0, 12, 0, 10)) - today).toBe(14);
  });

  it('is for whoever has been away for two weeks, and not for a game that never wrote down a day', () => {
    expect(AWAY).toBe(14);
    expect(awayLong({ visited: today - 13 }, today)).toBe(false);
    expect(awayLong({ visited: today - 14 }, today)).toBe(true);
    expect(awayLong({ visited: today + 3 }, today)).toBe(false);
    expect(awayLong({}, today)).toBe(false);
  });

  it('does not say that they are still on their way through the boiler house when that is won', () => {
    const boilers = 'The road to the lighthouse goes through the boiler house. We are on it.';
    expect(recapOf(before('boilers'))).toContain(boilers);
    for (const id of ['toll', 'raking', 'engine', 'cottage']) {
      expect(recapOf(before(id)), id).toContain('We are through the boiler house. The lighthouse is still ahead.');
      expect(recapOf(before(id)), id).not.toContain(boilers);
    }
  });

  it('has its own two lines for every stretch of the story', () => {
    const along = [...STORY.map(({ id }) => recapOf(before(id))), recapOf(before())];
    expect([...new Set(along)]).toEqual(RECAPS);
    for (const lines of RECAPS) expect(lines.length).toBeGreaterThanOrEqual(2);
    for (const lines of RECAPS) expect(lines.length).toBeLessThanOrEqual(3);
  });

  it('reads the day out of a saved game only when it is a whole number, and it travels with the game', () => {
    const campaign = { ...newCampaign('steady'), visited: today };
    expect(readCampaign(campaign)!.visited).toBe(today);
    for (const visited of [undefined, -1, 1.5, 1e9, 'yesterday', null]) expect(readCampaign({ ...campaign, visited })).not.toHaveProperty('visited');
    const found = unpack(pack({ campaign, daily: null, feats: [], riddles: [], today: null }));
    expect(typeof found === 'string' ? found : found.luggage.campaign.visited).toBe(today);
  });
});

describe('the talk after the end', () => {
  const letter = TALKS.find(({ end }) => end)!;

  it('waits for everybody who has seen the story out, also in an old game', () => {
    expect(waiting(before('wake'))).toBeUndefined();
    expect(waiting(before())).toBe(letter);
    const after = listen(before());
    expect(after.fire!.heard).toEqual(['letter']);
    expect(waiting(after)).toBeUndefined();
    expect(readCampaign(after)!.fire!.heard).toEqual(['letter']);
  });

  it('comes first, and what else waits is not lost', () => {
    const campaign = { ...before(), fire: { waits: 'oil', of: 'wake', heard: [], bonds: {} } };
    expect(waiting(campaign)).toBe(letter);
    expect(waiting(listen(campaign))?.id).toBe('oil');
  });

  it('is never chosen for an evening before the end', () => {
    const battle = { units: [{ kind: 'mara' }, { kind: 'edda' }], fallen: [], deeds: { done: [], opened: [], struck: [], hurt: false } } as unknown as Battle;
    const crew = { ...before('wake'), crew: { ...newCampaign('steady').crew, edda: { hp: 5, upgrades: [] } } };
    expect(gather(crew, { id: 'patience' }, battle).fire?.waits).not.toBe('letter');
  });
});
