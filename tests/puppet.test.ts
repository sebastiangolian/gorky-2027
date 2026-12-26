import { describe, expect, it } from 'vitest';
import { CREW, FOES, type CrewKind, type FoeKind } from '../src/game/kinds';
import { BEASTS } from '../src/render/figures/beasts';
import type { Action } from '../src/render/figures/figure';
import { crewPicture } from '../src/render/figures/crew';
import { foePicture } from '../src/render/figures/foes';
import { THINGS } from '../src/render/figures/things';
import { partsOf } from '../src/render/figures/people';
import { COARSE, layOut, type Parts } from '../src/render/figures/puppet';

const people = Object.keys(CREW) as CrewKind[];
const creatures = Object.keys(FOES) as FoeKind[];
const everybody: [string, Parts, number | undefined][] = [...people.map((kind): [string, Parts, undefined] => [kind, partsOf(kind), undefined]), ...creatures.map((kind): [string, Parts, number | undefined] => [kind, BEASTS[kind](), FOES[kind].size === 2 ? COARSE : undefined]), ...Object.entries(THINGS).map(([kind, parts]): [string, Parts, undefined] => [kind, parts(), undefined])];

describe('drawn figures', () => {
  it.each(everybody)('%s has a sheet where no two pictures overlap', (_, parts, fine) => {
    const { paint, line, width, height, svg } = layOut(parts, fine);
    expect(width).toBeLessThanOrEqual(1024);
    // Only a boss may take more, there is never more than one kind of them.
    expect(height).toBeLessThanOrEqual(fine ? 1400 : 1024);
    const spots = [...Object.values(paint), ...Object.values(line)];
    for (const [i, [left, top, right, bottom]] of spots.entries()) {
      expect(Math.min(left, bottom)).toBeGreaterThanOrEqual(0);
      expect(Math.max(right, top)).toBeLessThanOrEqual(1);
      for (const other of spots.slice(i + 1)) expect(left < other[2] && other[0] < right && bottom < other[1] && other[3] < top).toBe(false);
    }
    expect(svg).not.toMatch(/NaN|undefined/);
  });

  it.each(creatures)('%s has a picture for everything it does', (kind) => {
    for (const action of ['idle', 'strike', 'shoot', 'throw', 'raise', 'hurt', 'burst'] as Action[]) {
      for (const k of [0, 0.2, 0.5, 1]) expect(foePicture(kind, { action, k, walk: k, stride: k, tense: 1, time: k * 7 })).not.toMatch(/NaN|undefined/);
    }
  });

  it.each(people)('%s has a picture for everything they do, from both sides', (kind) => {
    for (const back of [false, true]) {
      for (const action of ['idle', 'strike', 'shoot', 'throw', 'raise', 'hurt', 'spin'] as Action[]) {
        for (const k of [0, 0.2, 0.5, 1]) expect(crewPicture(kind, { action, k, walk: k, stride: k, turn: k * 3, time: k * 7 }, back)).not.toMatch(/NaN|undefined/);
      }
    }
  });

  it('draws the line around a person with one colour only', () => {
    const { svg } = layOut({ hat: { box: [0, 0, 10, 10], draw: '<path d="M0 0H9V9z" fill="#ff0000" stroke="#00ff00" stroke-width="2" opacity=".5"/>' } });
    const [line, paint] = [svg.indexOf('stroke-width="12.00"'), svg.indexOf('fill="#ff0000"')];
    expect(line).toBeGreaterThan(0);
    expect(paint).toBeGreaterThan(0);
    expect(svg.match(/#ff0000/g)).toHaveLength(1);
    expect(svg.match(/opacity/g)).toHaveLength(1);
  });
});
