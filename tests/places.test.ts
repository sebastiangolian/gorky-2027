import { describe, expect, it } from 'vitest';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { createWatch } from '../src/game/watch';
import { foePicture } from '../src/render/figures/foes';
import { place } from '../src/ui/places';
import { whereOf } from '../src/ui/screens';

const THEMES = [...new Set(ALL_MISSIONS.flatMap((mission) => [mission.theme, whereOf(mission).theme])), 'camp' as const].filter((theme) => theme !== 'cover');

describe('places behind the pages', () => {
  it.each(THEMES)('draws %s for a standing and a lying phone', (theme) => {
    for (const wide of [false, true]) {
      const picture = place(theme, wide);
      expect(picture).not.toMatch(/NaN|undefined|Infinity/);
      expect(picture.match(/<(path|rect|circle|ellipse)/g)!.length).toBeGreaterThan(20);
    }
  });

  it('has no drill on the deck any more once Mara has cut the ropes', () => {
    const steel = (look: { dawn?: boolean }) => place('deck', false, look).includes('rotate(-8)');
    expect(steel({})).toBe(true);
    expect(steel({ dawn: true })).toBe(false);
  });

  it('shows what has been done there', () => {
    for (const theme of ['channel', 'rock', 'mess', 'gallery', 'belfry', 'office', 'causeway', 'lightship', 'sinking', 'works'] as const) for (const wide of [false, true]) expect(place(theme, wide, { done: true })).not.toBe(place(theme, wide));
    // Four lamps are dark until they are lit. The great light burns all the time.
    expect(place('channel', false, { done: true }).match(/#ffd45e/g)?.length).toBe(4);
    expect(place('channel', false)).not.toContain('#ffd45e');
  });

  it('lights the candles of the children, and brings the eleven to the bell', () => {
    const flames = (picture: string) => picture.match(/#ffd45e/g)?.length ?? 0;
    expect(flames(place('gallery', false, { done: true })) - flames(place('gallery', false))).toBeGreaterThanOrEqual(4);
    expect(place('belfry', false, { done: true }).match(/class="nod"/g)?.length).toBe(11);
    expect(place('belfry', false)).not.toContain('class="nod"');
    // Above the words there is less room on a lying phone: the ceiling and the bell come down.
    for (const theme of ['gallery', 'belfry'] as const) expect(place(theme, true)).not.toBe(place(theme, false));
  });

  it('lets the creature around the lens sleep until the story says that it opens its eyes', () => {
    // The black of an open eye is a filled ellipse.
    const eyes = (picture: string) => decodeURIComponent(picture.match(/<image class="nod" href="[^"]*/)![0]).match(/<ellipse/g)?.length ?? 0;
    const awake = foePicture('undertow').match(/<ellipse/g)?.length ?? 0;
    expect(awake).toBeGreaterThanOrEqual(6);
    expect(eyes(place('top', false))).toBeLessThanOrEqual(awake - 6);
  });

  it('puts on the cover whoever is there, and the light only when it burns', () => {
    const people = (picture: string) => picture.match(/<image href/g)?.length ?? 0;
    expect(people(place('cover', false))).toBe(2);
    // Something else is out there as long as it is dark.
    expect(place('cover', false)).toContain('class="lurking"');
    const lit = place('cover', false, { dawn: true, crew: ['rook', 'mara', 'edda', 'juno', 'hessel'] });
    expect(people(lit)).toBe(5);
    for (const wide of [false, true]) for (const look of [{}, { dawn: true }, { dawn: true, dry: true }]) expect(place('cover', wide, look)).not.toMatch(/NaN|undefined|Infinity/);
    expect(lit).toContain('class="beam on"');
    expect(lit).not.toContain('class="lurking"');
    expect(place('cover', false)).not.toContain('class="beam');
    expect(place('cover', false, { dawn: true, dry: true })).not.toBe(place('cover', false, { dawn: true }));
  });

  it('is morning after the nights that end with one', () => {
    for (const theme of ['tower', 'top', 'rig', 'chapel', 'pans'] as const) {
      expect(place(theme, false)).not.toContain('class="sun"');
      expect(place(theme, false, { dawn: true, done: true })).toContain('class="sun"');
    }
    // Nothing holds the lens any more.
    expect(place('top', false)).toContain('<image');
    expect(place('top', true, { dawn: true, done: true })).not.toContain('<image');
  });

  it('shows the salt pans under the sky, not the boiler house', () => {
    const after = whereOf(missionById('raking')!);
    expect(after.theme).toBe('pans');
    // A watch is held out there as well, never between the boilers.
    const watches = Array.from({ length: 60 }, (_, seed) => createWatch(seed, ['mara', 'rook']).theme);
    expect(watches).toContain('pans');
    expect(watches).not.toContain('works');
    expect(place('pans', false)).toContain('class="star"');
    expect(place('works', false)).not.toContain('class="star"');
  });

  it('has a picture of its own for each of the first missions on the sea bed, and no moon in the rain', () => {
    expect(new Set(['ebb', 'wrecks', 'channel'].map((id) => whereOf(missionById(id)!).theme)).size).toBe(3);
    for (const theme of ['deck', 'chapel'] as const) {
      expect(place(theme, false)).toContain('class="moon"');
      for (const weather of ['rain', 'storm'] as const) expect(place(theme, false, { weather })).not.toMatch(/class="(moon|star)"/);
    }
  });

  it('gives every kind of place its own picture', () => {
    expect(new Set(THEMES.map((theme) => place(theme, false))).size).toBe(THEMES.length);
  });

  it('rains when it rains in the mission, but not on the morning after', () => {
    expect(place('town', false)).not.toContain('class="rain"');
    expect(place('town', false, { weather: 'rain' })).toContain('class="rain"');
    expect(place('town', false, { weather: 'storm' })).toContain('class="flash"');
    const morning = place('town', false, { weather: 'storm', dawn: true });
    expect(morning).toContain('class="morning"');
    expect(morning).not.toContain('class="rain"');
  });
});
