import { describe, expect, it } from 'vitest';
import { CREW, FOES, type CrewKind, type FoeKind } from '../src/game/kinds';
import { BEASTS } from '../src/render/figures/beasts';
import { FACES, type Action } from '../src/render/figures/figure';
import { crewPicture } from '../src/render/figures/crew';
import { foePicture } from '../src/render/figures/foes';
import { THINGS } from '../src/render/figures/things';
import { partsOf } from '../src/render/figures/people';
import { COARSE, layOut, Puppet, type Parts } from '../src/render/figures/puppet';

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

  it.each(creatures)('%s shows when it is hit, from every side from which one sees its face', (kind) => {
    for (const turn of [0, 1.4]) {
      const [still, mean, hurt] = FACES.map((face) => foePicture(kind, { face, turn }));
      for (const picture of [still, mean, hurt]) expect(picture).not.toMatch(/NaN|undefined/);
      expect(hurt).not.toBe(still);
      expect(hurt).not.toBe(mean);
      // Pictures for the notebook and for stories do not ask for a face, whatever the creature does in them.
      expect(foePicture(kind, { turn })).toBe(still);
      expect(foePicture(kind, { turn, action: 'strike', k: 0.5, tense: 1 })).toBe(foePicture(kind, { turn, action: 'strike', k: 0.5, tense: 1, face: 'still' }));
    }
  });

  it('stops the drill of the Auger when something is stuck in it', () => {
    const drills = (stuck: boolean): number => new Set([1, 1.07, 1.14, 1.21].map((time) => foePicture('auger', { time, stuck, tense: 1 }).match(/<g/g)!.length + foePicture('auger', { time, stuck, tense: 1 }).split('#c3d0d4')[1]!.slice(0, 600))).size;
    expect(drills(true)).toBe(1);
    expect(drills(false)).toBeGreaterThan(1);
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

describe('a finger on a figure that has not been posed yet', () => {
  // Three.js draws "everything" until it is told how much: a count without an end, which was walked through for ever.
  it('gets no answer, instead of a game that stands still', () => {
    let asked = 0;
    const attribute = { getX: () => { if (++asked > 1000) throw new Error('endless'); return 0; }, getY: () => 0 };
    const figure = { sheet: { solid: () => ({ w: 1, h: 1, full: new Uint8Array(1) }) }, geometry: { drawRange: { count: Infinity } }, place: attribute, spot: attribute };
    expect(Puppet.prototype.on.call(figure as unknown as Puppet, 0, 0.3)).toBeNull();
  });
});
