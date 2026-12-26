import { describe, expect, it } from 'vitest';
import { EFFECTS } from '../src/audio/effects';
import { ALL_MISSIONS } from '../src/game/missions';
import { salted } from '../src/ui/drawn';
import { cloud, film, frame } from '../src/ui/film';
import { townsperson } from '../src/ui/townsfolk';

const FILMS = ALL_MISSIONS.flatMap(({ films }) => [films?.before, films?.after]).filter((id) => id !== undefined);

describe('films', () => {
  it('turns people of the town into salt from hat to sleeve', () => {
    for (let who = 0; who < 7; who++) for (const worn of [undefined, who]) {
      expect(townsperson(who, worn)).not.toMatch(/NaN|undefined/);
      // Only the ink stays dark.
      expect(new Set(salted(townsperson(who, worn)).match(/#[0-9a-f]{6}/g))).toEqual(new Set(['#17121a']));
    }
  });

  it('has more than one cloud', () => {
    const shapes = [[20, 40], [66, 30], [74, 50], [72, 26]].map(([x, y]) => cloud(x!, y!, 1, '#fff').match(/class="puff" d="[^"]*/)![0]);
    expect(new Set(shapes).size).toBe(4);
  });

  it('each belongs to one mission', () => {
    expect(new Set(FILMS).size).toBe(FILMS.length);
    expect(FILMS).toEqual(['opening', 'bell', 'voices', 'dawn', 'ebb', 'home', 'sail', 'harbour']);
  });

  it.each(FILMS)('%s has whole pictures, words, and sounds that exist', (id) => {
    for (const shot of film(id)) {
      expect(shot.text).toMatch(/[.!?]$/);
      if (shot.sound) expect(Object.keys(EFFECTS)).toContain(shot.sound);
      for (const wide of [false, true]) expect(frame(shot, wide)).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});
