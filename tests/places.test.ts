import { describe, expect, it } from 'vitest';
import { ALL_MISSIONS } from '../src/game/missions';
import { place } from '../src/ui/places';

const THEMES = [...new Set(ALL_MISSIONS.flatMap(({ theme, scene }) => (scene ? [theme, scene] : [theme]))), 'camp' as const];

describe('places behind the pages', () => {
  it.each(THEMES)('draws %s for a standing and a lying phone', (theme) => {
    for (const wide of [false, true]) {
      const picture = place(theme, wide);
      expect(picture).not.toMatch(/NaN|undefined|Infinity/);
      expect(picture.match(/<(path|rect|circle|ellipse)/g)!.length).toBeGreaterThan(20);
    }
  });

  it('shows what has been done there', () => {
    for (const theme of ['channel', 'rock', 'mess'] as const) expect(place(theme, false, { done: true })).not.toBe(place(theme, false));
    // Four lamps are dark until they are lit. The great light burns all the time.
    expect(place('channel', false, { done: true }).match(/#ffd45e/g)?.length).toBe(4);
    expect(place('channel', false)).not.toContain('#ffd45e');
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
    for (const theme of ['tower', 'top', 'rig', 'chapel'] as const) {
      expect(place(theme, false)).not.toContain('class="sun"');
      expect(place(theme, false, { dawn: true, done: true })).toContain('class="sun"');
    }
    // Nothing holds the lens any more.
    expect(place('top', false)).toContain('<image');
    expect(place('top', true, { dawn: true, done: true })).not.toContain('<image');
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
