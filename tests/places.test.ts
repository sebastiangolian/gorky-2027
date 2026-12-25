import { describe, expect, it } from 'vitest';
import { ALL_MISSIONS } from '../src/game/missions';
import { place } from '../src/ui/places';

const THEMES = [...new Set(ALL_MISSIONS.map(({ theme }) => theme)), 'camp' as const];

describe('places behind the pages', () => {
  it.each(THEMES)('draws %s for a standing and a lying phone', (theme) => {
    for (const wide of [false, true]) {
      const picture = place(theme, wide);
      expect(picture).not.toMatch(/NaN|undefined|Infinity/);
      expect(picture.match(/<(path|rect|circle|ellipse)/g)!.length).toBeGreaterThan(20);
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
