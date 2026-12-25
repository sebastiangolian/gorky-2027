import { describe, expect, it } from 'vitest';
import { remark } from '../src/barks';
import { run } from '../src/game/battle';
import type { Battle, Command } from '../src/game/state';
import { declare, find, scene } from './helpers';

const after = (b: Battle, command: Command, said: ReadonlySet<string> = new Set()) => {
  const { battle, events } = run(b, command);
  return remark(b, command, events, battle, said);
};

describe('what people say in a battle', () => {
  it('fits what they have just done', () => {
    const b = scene(['.Ms~...', '.......', '....s..']);
    const shove = { do: 'attack' as const, id: find(b, 'mara').id, attack: 'hook' as const, at: { x: 2, y: 0 } };
    const words = after(b, shove)!;
    expect(words).toEqual({ id: find(b, 'mara').id, text: 'Back where you came from.' });
    // The same thing is not said twice, and there is not always something else to say.
    expect(after(b, shove, new Set([words.text]))!.text).not.toBe(words.text);
    expect(after(b, shove, new Set([words.text, 'Man overboard. Not ours.']))).toBeNull();
  });

  it('is nothing after a walk or a plain blow', () => {
    const b = scene(['.M.s...', '.......']);
    expect(after(b, { do: 'move', id: find(b, 'mara').id, to: { x: 2, y: 0 } })).toBeNull();
    const close = scene(['.Ms....', '.......']);
    expect(after(close, { do: 'attack', id: find(close, 'mara').id, attack: 'hook', at: { x: 2, y: 0 } })).toBeNull();
  });

  it('comes from whoever was hit hard, or from a friend of whoever fell', () => {
    const b = declare(scene(['h..M..J', '.......']), 'hullback', 'ram', { dir: 1 });
    expect(after(b, { do: 'end' })).toMatchObject({ id: find(b, 'mara').id, text: 'I have had worse from a winch.' });
    find(b, 'mara').hp = 1;
    expect(after(b, { do: 'end' })).toMatchObject({ id: find(b, 'juno').id, text: 'Get up. Please get up.' });
  });
});
