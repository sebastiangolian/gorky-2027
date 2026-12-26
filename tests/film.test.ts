import { describe, expect, it } from 'vitest';
import { EFFECTS } from '../src/audio/effects';
import { ALL_MISSIONS } from '../src/game/missions';
import { film, frame } from '../src/ui/film';

const FILMS = ALL_MISSIONS.flatMap(({ films }) => [films?.before, films?.after]).filter((id) => id !== undefined);

describe('films', () => {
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
