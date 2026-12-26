import { describe, expect, it } from 'vitest';
import { newCampaign, UPGRADES } from '../src/game/campaign';
import { furnish, hasHome, THINGS } from '../src/game/home';
import { readCampaign } from '../src/store';
import { furniture } from '../src/ui/home';
import { place } from '../src/ui/places';

const late = { ...newCampaign('steady'), salvage: 20, stars: { lamp: 1 } };

describe('the boat house', () => {
  it('waits for the end of the first chapter', () => {
    const early = { ...late, stars: { landfall: 3 } };
    expect(hasHome(early)).toBe(false);
    expect(furnish(early, 'rug')).toBe(early);
  });

  it('takes salvage once for each thing, and never more than there is', () => {
    const once = furnish(late, 'cat');
    expect(once).toMatchObject({ salvage: 11, home: ['cat'] });
    expect(furnish(once, 'cat')).toBe(once);
    expect(furnish({ ...late, salvage: 3 }, 'rug').home).toEqual([]);
    expect(furnish(late, 'throne')).toBe(late);
    expect(late.home).toEqual([]);
  });

  it('is kept, and a game from before has an empty one', () => {
    expect(readCampaign(JSON.parse(JSON.stringify(furnish(late, 'photo'))))?.home).toEqual(['photo']);
    const { home: _, ...old } = late;
    expect(readCampaign(old)?.home).toEqual([]);
    expect(readCampaign({ ...late, home: ['cat', 'throne', 7, 'cat'] })?.home).toEqual(['cat']);
  });

  it('can be paid with what is left when every upgrade has been bought', () => {
    const left = 145 - UPGRADES.reduce((sum, { cost }) => sum + cost, 0);
    expect(THINGS.reduce((sum, { cost }) => sum + cost, 0)).toBeLessThanOrEqual(left);
  });

  it('shows every thing in both rooms', () => {
    for (const wide of [false, true]) {
      const pictures = THINGS.map(({ id }) => furniture([id], wide));
      expect(new Set(pictures).size).toBe(THINGS.length);
      for (const picture of pictures) expect(picture).not.toMatch(/NaN|undefined/);
      expect(place('camp', wide, { things: THINGS.map(({ id }) => id) }).match(/class="nod"/g)?.length).toBe(6);
    }
  });
});
