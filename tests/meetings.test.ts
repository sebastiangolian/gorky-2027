import { describe, expect, it } from 'vitest';
import { FOES, type FoeKind } from '../src/game/kinds';
import { ALL_MISSIONS } from '../src/game/missions';
import { foePicture } from '../src/render/figures/foes';
import { meeting, meetingOf } from '../src/ui/meetings';

const HUNTS = ALL_MISSIONS.flatMap(({ goal, theme, scene, weather, crew }) => (goal.kind === 'hunt' && FOES[goal.foe].boss ? [{ foe: goal.foe as FoeKind, where: scene ?? theme, weather, crew }] : []));

describe('the first sight of a great creature', () => {
  it('there is one for each of the four, and for nobody else', () => {
    expect(HUNTS.map(({ foe }) => foe)).toEqual(['toll', 'choir', 'undertow', 'auger']);
    for (const kind of Object.keys(FOES) as FoeKind[]) expect(Boolean(meetingOf(kind)), kind).toBe(Boolean(FOES[kind].boss));
  });

  it.each(HUNTS)('draws $foe at its place, with the crew in front of it', ({ foe, where, weather, crew }) => {
    for (const wide of [false, true]) {
      const picture = meeting(foe, where, { weather }, crew, wide);
      expect(picture).not.toMatch(/NaN|undefined|Infinity/);
      // Everybody who goes, and two drawings of each creature.
      expect(picture.match(/<image /g)).toHaveLength(crew.length + (foe === 'choir' ? 6 : 2));
      expect(picture).toContain(`aria-label="${FOES[foe].name}"`);
    }
  });
});

it('gives what a creature stretches out more paper, without making it bigger', () => {
  const sizes = (picture: string) => /viewBox="(\S+) (\S+) (\S+) (\S+)"/.exec(picture)!.slice(1).map(Number);
  const [x, y, w, h] = sizes(foePicture('auger')) as [number, number, number, number];
  const [left, top, wide, high] = sizes(foePicture('auger', {}, 1.5)) as [number, number, number, number];
  expect([wide, high]).toEqual([w * 1.5, h * 1.5]);
  // The middle stays where it was.
  expect(left + wide / 2).toBeCloseTo(x + w / 2);
  expect(top + high / 2).toBeCloseTo(y + h / 2);
});
