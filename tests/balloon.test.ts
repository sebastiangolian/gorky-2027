import { describe, expect, it } from 'vitest';
import { spot, type Seen } from '../src/ui/balloon';

const ROOM = { left: 6, top: 100, right: 384, bottom: 600 };
const SIZE = { w: 160, h: 50 };
const at = (x: number, y: number) => [{ x, y }, { x, y: y + 50 }] as const;
const somebody = (x: number, y: number, weight = 2): Seen => ({ left: x - 20, right: x + 20, top: y, bottom: y + 50, weight });

describe('where a balloon hangs', () => {
  it('is right above the head if nobody is in the way', () => {
    expect(spot(SIZE, ...at(200, 300), ROOM, [somebody(200, 450)])).toEqual({ x: 200, y: 300, tail: 80, under: false, hides: 0 });
  });

  it('goes aside for somebody, with the tail still at the speaker', () => {
    const { x, tail, under, hides } = spot(SIZE, ...at(200, 300), ROOM, [somebody(255, 240)]);
    expect(hides).toBe(0);
    expect(under).toBe(false);
    expect(x + 80).toBeLessThanOrEqual(235);
    expect(x - 80 + tail).toBeCloseTo(200);
  });

  it('hangs under the feet if there is no room above, or a creature on both sides', () => {
    expect(spot(SIZE, ...at(200, 300), ROOM, [somebody(200, 235)]).under).toBe(true);
    expect(spot(SIZE, ...at(200, 130), ROOM, [])).toMatchObject({ under: true, y: 180 });
  });

  it('rather hides a friend than whoever is about to strike', () => {
    const crowd = [somebody(200, 235, 4), somebody(200, 365, 2)];
    expect(spot(SIZE, ...at(200, 300), ROOM, crowd).under).toBe(true);
    expect(spot(SIZE, ...at(200, 300), ROOM, crowd).hides).toBeGreaterThan(0.6);
  });

  it('stays on the screen', () => {
    for (const x of [10, 380]) {
      const place = spot(SIZE, ...at(x, 300), ROOM, []);
      expect(place.x - 80).toBeGreaterThanOrEqual(6);
      expect(place.x + 80).toBeLessThanOrEqual(384);
      expect(place.tail).toBeGreaterThanOrEqual(16);
      expect(place.tail).toBeLessThanOrEqual(144);
    }
  });
});
