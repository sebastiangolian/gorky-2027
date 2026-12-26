import { describe, expect, it } from 'vitest';
import type { Event } from '../src/game/state';
import { together, veiled, type Outline } from '../src/render/view';
import { attack, scene } from './helpers';

const names = (events: readonly Event[], from = 0) => together(events, from).map((chain) => chain.map((i) => { const event = events[i]!; return `${event.t}${'id' in event ? event.id : ''}`; }));

describe('what happens at the same moment', () => {
  it('is shown at the same moment: everybody around the anchor', () => {
    const { events, units } = attack(scene(['.......', '..sss..', '..sMs..', '.......', '.......']), 'mara', 'anchor', { x: 3, y: 1 });
    const from = events.findIndex(({ t }) => t === 'hurt');
    const chains = names(events, from);
    expect(chains).toHaveLength(5);
    for (const chain of chains) expect(chain[0]).toMatch(/^hurt/);
    // Everything that is shown, once.
    expect(chains.flat()).toHaveLength(new Set(chains.flat()).size);
    expect(units.length).toBeGreaterThan(0);
  });

  it('keeps a crash in order: first the push, then both are hurt', () => {
    const hurt = (id: number, cause?: 'crash' | 'fire' | 'explosion'): Event => ({ t: 'hurt', id, amount: 1, hp: 1, dark: false, ...(cause ? { cause } : {}) });
    const push = (id: number): Event => ({ t: 'push', id, to: { x: 0, y: 0 }, drag: false });
    const events: Event[] = [hurt(1), push(1), { t: 'bump', id: 1, dir: 0, into: 2 }, hurt(1, 'crash'), hurt(2, 'crash'), hurt(3), { t: 'die', id: 3, drowned: false }, { t: 'boom', at: { x: 0, y: 0 } }, hurt(4, 'explosion'), hurt(5, 'explosion')];
    expect(names(events)).toEqual([['hurt1', 'push1', 'bump1', 'hurt1', 'hurt2'], ['hurt3', 'die3']]);
    expect(names(events, 7)).toEqual([]);
    expect(names(events, 8)).toEqual([['hurt4'], ['hurt5']]);
    // Whoever is hurt again later waits for the first time to be over.
    expect(names([hurt(1), hurt(2), hurt(1, 'fire')])).toEqual([['hurt1', 'hurt1'], ['hurt2']]);
  });
});

describe('somebody behind somebody else', () => {
  const at = (near: number, top: number, wide = 0.35, x = 0): { outline: Outline } => ({ outline: { x, wide, near, foot: -near * 0.85, top: top - near * 0.85 } });

  it('is hidden by whoever stands in front, and not the other way round', () => {
    const [small, great] = [at(1, 0.6), at(2, 2, 0.9)];
    expect(veiled(small.outline, [small, great])).toBe(1);
    expect(veiled(great.outline, [small, great])).toBe(0);
  });

  it('loses only the feet to a person in the next cell, and nothing to one beside', () => {
    const [small, person] = [at(1, 0.6), at(2, 1)];
    expect(veiled(small.outline, [small, person])).toBeGreaterThan(0.1);
    expect(veiled(small.outline, [small, person])).toBeLessThan(0.4);
    expect(veiled(small.outline, [small, at(2, 2, 0.35, 1)])).toBe(0);
  });
});
