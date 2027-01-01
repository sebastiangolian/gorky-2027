import { describe, expect, it } from 'vitest';
import { PL } from '../src/lang/pl';
import { TOLD_PL } from '../src/lang/plStory';
import { shortOf, taken, whyLost, dareById } from '../src/game/dares';
import { sumUp } from '../src/lessons';
import { spoiling } from '../src/reach';
import { find, scene } from './helpers';

describe('for somebody in a hurry', () => {
  it('says the same blow twice only once', () => {
    expect(sumUp({ loss: 4, heal: 0, dies: false }, 'Needle 2, Needle 2')).toBe('Would lose 4: Needle 2 ×2.');
    expect(sumUp({ loss: 5, heal: 0, dies: true }, 'Needle 2, Crush 1, Needle 2')).toBe('Will fall: Needle 2 ×2, Crush 1.');
  });

  it('knows that all there is from here would hurt a friend', () => {
    const b = scene(['..s', 'RM.']);
    expect(spoiling(b, find(b, 'mara'), find(b, 'shuck'))).toBe(true);
    const alone = scene(['..s', '.M.']);
    expect(spoiling(alone, find(alone, 'mara'), find(alone, 'shuck'))).toBe(false);
  });

  it('has a reason for every way a dare is lost while the mission goes on', () => {
    const lost = (id: string, fallen: 'rook'[] = []) => whyLost(taken(dareById(id)!), { fallen });
    expect(lost('lightship-swift')).toBe('too late.');
    expect(lost('boy-hurt')).toBe('somebody got hurt.');
    expect(lost('patience-hurt')).toBe('too much health is gone.');
    expect(lost('choir-dark')).toBe('a lamp was lit.');
    expect(lost('boilers-lamps')).toBe('a lamp went out.');
    expect(lost('shift-ward')).toMatch(/was hit\.$/);
    expect(lost('infirmary-last')).toBe('Juno is down.');
    expect(lost('wake-each', ['rook'])).toBe('Rook is down.');
  });

  it('says on the page after the mission what was still missing', () => {
    const drown = { ...taken(dareById('tide-drown')!), count: 1 };
    expect(shortOf(drown, { fallen: [] })).toBe('1 of 4');
    expect(shortOf(taken(dareById('infirmary-last')!), { fallen: [] })).toBe('somebody else struck last');
    // It burned, drowned or fell to its own.
    expect(shortOf({ ...taken(dareById('infirmary-last')!), did: [] }, { fallen: [] })).toBe('nobody struck the last blow');
    expect(shortOf(taken(dareById('boilers-lamps')!), { fallen: [] })).toBe('');
  });

  it('does not sound like a dam or like a price for healing in Polish', () => {
    expect(TOLD_PL['Bring Tam back']).toBe('Przyprowadźcie Tama');
    expect(PL['I get hurt for {n} there.']).toBe('Tam oberwę za {n}.');
  });
});
