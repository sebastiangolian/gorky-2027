import { describe, expect, it } from 'vitest';
import { newCampaign, seaIsOut, UPGRADES, type Campaign } from '../src/game/campaign';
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
    const left = 165 - UPGRADES.reduce((sum, { cost }) => sum + cost, 0);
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

  it('nobody else is in the room while two talk by the fire', () => {
    const things = THINGS.map(({ id }) => id);
    const people = (picture: string): number => picture.match(/<image href/g)?.length ?? 0;
    for (const wide of [false, true]) {
      expect(people(place('camp', wide, { things }))).toBe(5);
      const talk = place('camp', wide, { things, talking: ['mara', 'hessel'] });
      // Only the two who talk, one of them in the armchair.
      expect(people(talk)).toBe(2);
      // The armchair stays, and the picture moves so that the fire is seen beside whoever speaks.
      expect(talk).toContain('#7c4256');
      expect(talk.match(/viewBox="[^"]*"/)![0]).not.toBe(place('camp', wide, { things }).match(/viewBox="[^"]*"/)![0]);
    }
  });

  it('hangs the photo between the stove and the window, and shows what is outside', () => {
    const photo = furniture(['photo'], false);
    const [shift, left, width] = [photo.match(/translate\((-?[\d.]+) 0\)/)![1], 17, 20.6].map(Number) as [number, number, number];
    expect(shift + left).toBeGreaterThan(14);
    expect(shift + left + width).toBeLessThan(37);
    const [sea, sand] = [place('camp', false), place('camp', false, { dry: true })];
    expect(sea).toContain('class="foam"');
    expect(sand).not.toContain('class="foam"');
  });

  it('there is sand around the island from the end of the first chapter until the tide turns', () => {
    const out = (...won: string[]) => seaIsOut({ stars: Object.fromEntries(won.map((id) => [id, 1])) } as Campaign);
    expect([out(), out('causeway'), out('causeway', 'lamp'), out('lamp', 'legs'), out('lamp', 'legs', 'tide'), out('lamp', 'tide', 'nine')]).toEqual([false, false, true, true, false, false]);
  });
});
