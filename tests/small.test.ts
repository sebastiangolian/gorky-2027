import { describe, expect, it } from 'vitest';
import { at } from '../src/game/board';
import { PL } from '../src/lang/pl';
import { TOLD_PL } from '../src/lang/plStory';
import type { HudState } from '../src/ui/hud';
import { declare, find, scene } from './helpers';
import { table, type Inside } from './table';

type Seen = Inside & { shown: HudState; sneak: () => void };
const cells = (play: Inside): number[] => [...(play.marks.stand ?? [])].sort((one, two) => one - two);

describe('a lamp that is tapped from too far', () => {
  // The lamp is on a diagonal of nobody: Mara is two columns away.
  const dark = () => scene(['.......', '...l...', '.......', '.M.....', '......s'], { goal: { kind: 'lamps' } });

  it('shows the cells from which it is lit, and offers to walk to one', () => {
    const b = dark();
    const play = table(b, 'mara') as Seen;
    expect(cells(play)).toEqual([]);
    play.point({ x: 3, y: 1 }, null);
    expect(cells(play)).toEqual([{ x: 3, y: 0 }, { x: 2, y: 1 }, { x: 4, y: 1 }, { x: 3, y: 2 }].map((cell) => at(b, cell)).sort((one, two) => one - two));
    expect(play.shown.behind).toBe('beside');
    const sent: unknown[] = [];
    Object.assign(play, { send: (command: unknown) => void sent.push(command), loses: () => false });
    play.sneak();
    expect(sent).toEqual([{ do: 'move', id: find(b, 'mara').id, to: expect.anything() }]);
  });

  it('only shows the cells to whoever cannot get there now, and takes them away with the card', () => {
    const b = dark();
    find(b, 'mara').moved = true;
    const play = table(b, 'mara') as Seen;
    play.point({ x: 3, y: 1 }, null);
    expect(cells(play)).toHaveLength(4);
    expect(play.shown.behind).toBeNull();
    play.cancel();
    expect(cells(play)).toEqual([]);
  });
});

describe('the card of somebody who has acted and will lose health', () => {
  it('still says why', () => {
    const b = declare(scene(['.......', 'M......', 's......', '......R']), 'shuck', 'pinch', { dir: 0 });
    find(b, 'mara').acted = true;
    const play = table(b, 'mara') as Seen;
    expect(play.shown.hint?.text).toMatch(/^Would lose 2: /);
  });
});

describe('Polish lines', () => {
  it('say it as people do', () => {
    expect(PL['+{n} salvage']).toBe('złom +{n}');
    expect(PL['creatures: {left}, at most {n} more']).toBe('stwory: {left}, przyjdzie do {n}');
    expect(Object.values(TOLD_PL).join(' ')).not.toContain('zadaje temu');
  });
});
