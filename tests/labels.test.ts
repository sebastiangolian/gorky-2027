import { describe, expect, it } from 'vitest';
import type { Box } from '../src/ui/balloon';
import { arrange, type Stand, type Tag } from '../src/ui/labels';

const CELL = 46;
/** One sign, or how hard a creature hits and what it has left: side by side or one above the other. */
const one = (w = 26, h = 19): Tag => ({ ways: [{ w, h }], way: 0, x: 0, y: 0 });
const two = (): Tag => ({ ways: [{ w: 41, h: 21 }, { w: 22, h: 41 }], way: 0, x: 0, y: 0 });
/** Somebody in a cell of a board, with a face at this height above the feet. */
const stand = (x: number, y: number, tall: number, face: number, tags: Tag[], first = false): Stand => {
  const [cx, cy] = [100 + x * CELL, 100 + y * 40];
  return { x: cx, y: cy, across: CELL / 2, deep: 19, body: { left: cx - 17, right: cx + 17, top: cy + 8 - tall, bottom: cy + 8 }, face: { left: cx - 7, right: cx + 7, top: cy + 2 - face, bottom: cy + 14 - face }, first, tags };
};
const boxOf = ({ x, y }: Stand, tag: Tag): Box => ({ left: x + tag.x, right: x + tag.x + tag.ways[tag.way]!.w, top: y + tag.y, bottom: y + tag.y + tag.ways[tag.way]!.h });
/** A pixel or two at the edge hide nothing. */
const touch = (one: Box, two: Box): boolean => one.left < two.right - 2 && two.left < one.right - 2 && one.top < two.bottom - 2 && two.top < one.bottom - 2;

describe('signs', () => {
  // A small creature with its face near the ground, a tall friend right in front of it, and another creature in front of him.
  const crowd = (): Stand[] => [
    stand(1, 0, 30, 14, [two()]),
    stand(1, 1, 46, 36, [one()], true),
    stand(1, 2, 30, 14, [two(), one(19)]),
    stand(0, 1, 30, 14, [two()]),
  ];

  it('leave every face free, and do not lie on each other', () => {
    const stands = crowd();
    arrange(stands, 390);
    const boxes = stands.flatMap((one) => one.tags.map((each) => boxOf(one, each)));
    for (const [i, box] of boxes.entries()) {
      for (const { face } of stands) expect(touch(box, face!)).toBe(false);
      for (const other of boxes.slice(i + 1)) expect(touch(box, other)).toBe(false);
    }
  });

  it('find room on the smallest phone, also when they are larger for whoever is looked at', () => {
    // Cells of 29 px, and signs that do not shrink as far as those.
    const small = (one: Stand, tags: Tag[]): Stand => {
      const k = 29 / CELL;
      const box = ({ left, right, top, bottom }: Box): Box => ({ left: left * k, right: right * k, top: top * k, bottom: bottom * k });
      return { ...one, x: one.x * k, y: one.y * k, across: one.across * k, deep: one.deep * k, body: box(one.body), face: box(one.face!), tags };
    };
    const [behind, friend, creature, beside] = crowd() as [Stand, Stand, Stand, Stand];
    const pair = (k: number): Tag => ({ ways: [{ w: 41 * k, h: 21 * k }, { w: 22 * k, h: 41 * k }], way: 0, x: 0, y: 0 });
    const stands = [small(behind, [pair(0.74)]), small(friend, [one(19, 14)]), small(creature, [pair(0.9), one(20, 17)]), small(beside, [pair(0.74)])];
    arrange(stands, 320);
    const boxes = stands.flatMap((one) => one.tags.map((each) => boxOf(one, each)));
    for (const [i, box] of boxes.entries()) for (const other of boxes.slice(i + 1)) expect(touch(box, other)).toBe(false);
  });

  it('stay in the cell of whom they are about, or a little over its edge, and beside their body', () => {
    const stands = crowd();
    arrange(stands, 390);
    for (const one of stands) {
      for (const each of one.tags) {
        const { left, right, top, bottom } = boxOf(one, each);
        expect(left).toBeGreaterThanOrEqual(one.x - one.across * 2 - 0.01);
        expect(right).toBeLessThanOrEqual(one.x + one.across * 2 + 0.01);
        expect(top).toBeGreaterThanOrEqual(Math.min(one.body.top, one.y - one.deep) - 20);
        expect(bottom).toBeLessThanOrEqual(one.y + one.deep + 0.01);
      }
    }
  });

  it('stay where they are while somebody else walks past, and make room for whoever walks', () => {
    const stands = crowd();
    arrange(stands, 390);
    const places = (one: Stand) => one.tags.map(({ x, y }) => [x, y]);
    const [, ...others] = stands.map(places);
    // The first one steps to the other side of the crowd, where signs are already.
    const walker = { ...stand(0, 2, 30, 14, []), tags: stands[0]!.tags };
    const now = [walker, ...stands.slice(1)];
    arrange(now, 390, (i) => i > 0);
    expect(now.slice(1).map(places)).toEqual(others);
    const boxes = now.map((one) => one.tags.map((each) => boxOf(one, each)));
    for (const box of boxes[0]!) for (const other of boxes.slice(1).flat()) expect(touch(box, other)).toBe(false);
  });

  it('stay where they are when somebody moves a little', () => {
    const stands = crowd();
    arrange(stands, 390);
    const before = stands.flatMap(({ tags }) => tags.map(({ spot }) => spot));
    arrange(stands.map((one) => ({ ...one, body: { ...one.body, top: one.body.top - 1 }, face: { ...one.face!, top: one.face!.top - 1, bottom: one.face!.bottom - 1 } })), 390);
    expect(stands.flatMap(({ tags }) => tags.map(({ spot }) => spot))).toEqual(before);
  });
});
