import { describe, expect, it } from 'vitest';
import { CREW, type CrewKind } from '../src/game/kinds';
import { partsOf } from '../src/render/figures/people';
import { layOut } from '../src/render/figures/puppet';

const people = Object.keys(CREW) as CrewKind[];

describe('drawn figures', () => {
  it.each(people)('%s has a sheet where no two pictures overlap', (kind) => {
    const { paint, line, width, height, svg } = layOut(partsOf(kind));
    expect(width).toBeLessThanOrEqual(1024);
    expect(height).toBeLessThanOrEqual(1024);
    const spots = [...Object.values(paint), ...Object.values(line)];
    for (const [i, [left, top, right, bottom]] of spots.entries()) {
      expect(Math.min(left, bottom)).toBeGreaterThanOrEqual(0);
      expect(Math.max(right, top)).toBeLessThanOrEqual(1);
      for (const other of spots.slice(i + 1)) expect(left < other[2] && other[0] < right && bottom < other[1] && other[3] < top).toBe(false);
    }
    expect(svg).not.toMatch(/NaN|undefined/);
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
