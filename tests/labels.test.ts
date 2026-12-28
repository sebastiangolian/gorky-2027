import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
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

  /** Somebody who is about to fall, with others on every side. */
  const surrounded = (): Stand[] => {
    const others = [[1, 0], [0, 1], [2, 1], [1, 2], [2, 0]].map(([x, y]) => stand(x! + 1, y! + 1, 30, 14, [two()]));
    return [{ ...stand(2, 2, 46, 36, []), pin: { r: 24, tail: 13, x: 0, y: 0, angle: 0 } }, ...others];
  };
  const round = ({ x, y, pin }: Stand): Box => ({ left: x + pin!.x - pin!.r, right: x + pin!.x + pin!.r, top: y + pin!.y - pin!.r, bottom: y + pin!.y + pin!.r });

  it('keep out of the way of the pin of somebody who is about to fall, which touches them and nobody else', () => {
    const stands = surrounded();
    arrange(stands, 390);
    const [one] = stands as [Stand];
    const pin = round(one);
    for (const other of stands.slice(1)) for (const tag of other.tags) expect(touch(boxOf(other, tag), pin)).toBe(false);
    // From its middle to the end of its tip.
    const { r, tail, x, y, angle } = one.pin!;
    const tip = { x: one.x + x + Math.cos(angle) * (r + tail), y: one.y + y + Math.sin(angle) * (r + tail) };
    expect(tip.x).toBeGreaterThan(one.body.left - 6);
    expect(tip.x).toBeLessThan(one.body.right + 6);
    expect(tip.y).toBeGreaterThan(one.body.top - 6);
    expect(tip.y).toBeLessThan(one.body.bottom + 6);
    // It covers nobody's face, and least of all theirs.
    for (const { face } of stands) expect(touch(pin, face!)).toBe(false);
  });

  it('leave the pin where it is while somebody walks past, and in the picture at every edge', () => {
    const stands = surrounded();
    arrange(stands, 390);
    const { x, y } = stands[0]!.pin!;
    arrange([stands[0]!, { ...stand(3, 3, 30, 14, []), tags: stands[1]!.tags }, ...stands.slice(2)], 390, (i) => i !== 1);
    expect(stands[0]!.pin).toMatchObject({ x, y });
    const wide = 330;
    for (const [cx, cy] of [[0, 0], [4, 0], [0, 5], [4, 5]] as const) {
      const one = { ...stand(cx, cy, 46, 36, []), pin: { r: 24, tail: 13, x: 0, y: 0, angle: 0 } };
      arrange([one], wide, undefined, { top: 50, bottom: 330 });
      const { left, right, top, bottom } = round(one);
      expect(Math.min(left, wide - right, top - 50, 330 - bottom), `${cx},${cy}`).toBeGreaterThanOrEqual(0);
    }
  });

  it('hang on a body rather than in the air, over many crowded boards', () => {
    const random = new Random(7);
    let [all, off] = [0, 0];
    for (let board = 0; board < 120; board++) {
      const cells = Array.from({ length: 16 }, (_, i) => ({ x: i % 4, y: Math.floor(i / 4) })).sort(() => random.next() - 0.5).slice(0, 5);
      const stands = cells.map(({ x, y }, i) => (i < 1 ? stand(x, y, 46, 36, [one()], true) : stand(x, y, 30, 14, i < 3 ? [two()] : [one(22, 20)])));
      arrange(stands, 390);
      for (const each of stands) for (const tag of each.tags) {
        const box = boxOf(each, tag);
        const [x, y] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
        all += 1;
        if (x < each.body.left - 4 || x > each.body.right + 4 || y < each.body.top - 4 || y > each.body.bottom + 4) off += 1;
      }
    }
    // The bodies here are small beside their signs. Without a price for the air it is seven in ten.
    expect(off / all).toBeLessThan(0.5);
  });

  it('hang on whoever they are about, all of them together, and point there where they cannot', () => {
    const stands = [...crowd(), stand(4, 1, 30, 14, [two(), one(19)])];
    arrange(stands, 390);
    for (const each of stands) for (const tag of each.tags) {
      const box = boxOf(each, tag);
      const [x, y] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
      const away = Math.hypot(Math.max(each.body.left - x, 0, x - each.body.right), Math.max(each.body.top - y, 0, y - each.body.bottom));
      expect(tag.lead || away < 8, JSON.stringify(box)).toBeTruthy();
    }
    // Alone there is room for all of it in one block.
    const [first, second] = stands.at(-1)!.tags.map((tag) => boxOf(stands.at(-1)!, tag)) as [Box, Box];
    expect(Math.max(first.left - second.right, second.left - first.right, first.top - second.bottom, second.top - first.bottom)).toBeLessThan(6);
    // A wall of faces on all sides: the sign is pushed away from its owner, and says whose it is.
    const lost = { ...stand(2, 2, 30, 14, [one()]), body: { left: 400, right: 430, top: 60, bottom: 90 } };
    arrange([lost], 390);
    expect(lost.tags[0]!.lead).toBeTruthy();
  });

  it('that can be left out are small where they would only add to a heap, and whole where there is room', () => {
    const may = (): Tag => ({ ...one(22, 20), small: { w: 10, h: 9 } });
    // Somebody small, with others that strike on all sides.
    const heap = [[1, 0], [0, 1], [2, 1], [1, 2], [0, 0], [2, 0], [0, 2], [2, 2]].map(([x, y]) => stand(x!, y!, 46, 30, [two(), one()], true));
    const lost = { ...stand(1, 1, 16, 8, [may()]) };
    const stands = [lost, ...heap];
    arrange(stands, 390);
    expect(lost.tags[0]!.out).toBe(true);
    const alone = stand(1, 1, 30, 14, [may()]);
    arrange([alone, stand(3, 1, 30, 14, [two()])], 390);
    expect(alone.tags[0]!.out).toBe(false);
  });
});
