import { describe, expect, it } from 'vitest';
import { remark } from '../src/barks';
import { run } from '../src/game/battle';
import type { Battle, Command } from '../src/game/state';
import { loadSaid, saveSaid } from '../src/store';
import { declare, find, scene } from './helpers';

const after = (b: Battle, command: Command, said = new Set<string>(), grave = false) => {
  const { battle, events } = run(b, command);
  // Always the first line that fits.
  return remark(b, command, events, battle, said, { grave, chance: () => 0 });
};

describe('what people say in a battle', () => {
  it('fits what they have just done', () => {
    const b = scene(['.Ms~...', '.......', '....s..']);
    const shove = { do: 'attack' as const, id: find(b, 'mara').id, attack: 'hook' as const, at: { x: 2, y: 0 } };
    expect(after(b, shove)).toMatchObject({ id: find(b, 'mara').id, text: 'Back where you came from.' });
  });

  it('does not come back before everything else has been heard, and one silence', () => {
    const b = scene(['.Ms~...', '.......', '....s..']);
    const shove = { do: 'attack' as const, id: find(b, 'mara').id, attack: 'hook' as const, at: { x: 2, y: 0 } };
    const said = new Set(['Now we can see them.']);
    const heard = Array.from({ length: 4 }, () => after(b, shove, said)?.text ?? null);
    expect(heard).toEqual(['Back where you came from.', 'Man overboard. Not ours.', null, 'Back where you came from.']);
    // Other subjects are not forgotten.
    expect(said.has('Now we can see them.')).toBe(true);
  });

  it('is nothing after a walk or a plain blow', () => {
    const b = scene(['.M.s...', '.......']);
    expect(after(b, { do: 'move', id: find(b, 'mara').id, to: { x: 2, y: 0 } })).toBeNull();
    const close = scene(['.Ms....', '.......']);
    expect(after(close, { do: 'attack', id: find(close, 'mara').id, attack: 'hook', at: { x: 2, y: 0 } })).toBeNull();
  });

  it('comes from whoever was hit hard, or from a friend of whoever fell, at the moment it happens', () => {
    const b = declare(scene(['h..M..J', '.......']), 'hullback', 'ram', { dir: 1 });
    const mara = find(b, 'mara');
    const hit = after(b, { do: 'end' })!;
    expect(hit).toMatchObject({ id: mara.id, text: 'I have had worse from a winch.' });
    expect(run(b, { do: 'end' }).events[hit.at]).toMatchObject({ t: 'hurt', id: mara.id });
    mara.hp = 1;
    const fell = after(b, { do: 'end' })!;
    expect(fell).toMatchObject({ id: find(b, 'juno').id, text: 'Get up. Please get up.' });
    expect(run(b, { do: 'end' }).events[fell.at]).toMatchObject({ t: 'die', id: mara.id });
  });

  it('is no joke while somebody is about to fall', () => {
    const b = declare(scene(['h..M..J', '.......']), 'hullback', 'ram', { dir: 1 });
    expect(after(b, { do: 'end' }, new Set(), true)).toBeNull();
    find(b, 'mara').hp = 1;
    expect(after(b, { do: 'end' }, new Set(), true)).toMatchObject({ text: 'Get up. Please get up.' });
  });

  it('is never a joke about a friend, whoever did it, and there are always words', () => {
    const b = scene(['.......', '..sMs..', '...J...', '.R.....']);
    for (const unit of b.units) if (unit.kind === 'shuck' || unit.kind === 'juno') unit.hp = 1;
    const said = new Set<string>();
    const swing = { do: 'attack' as const, id: find(b, 'mara').id, attack: 'anchor' as const, at: { x: 3, y: 0 } };
    const heard = Array.from({ length: 9 }, () => after(b, swing, said)?.text);
    expect(heard).not.toContain(undefined);
    expect(new Set(heard).size).toBe(6);
    for (const text of heard) expect(['We carry everybody home. Everybody.', 'Nobody stays out here. Nobody.', 'I have you. Hold on.', 'No. No, no, no.', 'I can mend this. I mend things.', 'Hold on. I am coming.']).toContain(text);
  });

  it('is said about every other chest', () => {
    const b = scene(['.M.....', '.......', '....s..']);
    b.props = [{ id: 90, kind: 'crate', x: 2, y: 0, lit: false }];
    const open = { do: 'move' as const, id: find(b, 'mara').id, to: { x: 2, y: 0 } };
    const { battle, events } = run(b, open);
    expect(events).toContainEqual(expect.objectContaining({ t: 'pickup' }));
    expect([0, 0.7].map((luck) => remark(b, open, events, battle, new Set(), { chance: () => luck })?.text)).toEqual(['Salvage. That is the job.', undefined]);
  });

  it('thanks no creature for what the fire, the sea or it itself has done', () => {
    const fire = scene(['...s...', '.......', '.M..J..']);
    find(fire, 'shuck').hp = 1;
    fire.fire[3] = 2;
    expect(run(fire, { do: 'end' }).events).toContainEqual(expect.objectContaining({ t: 'die' }));
    expect(after(fire, { do: 'end' })).toBeNull();
    const burr = declare(scene(['.......', '...b...', '...J...', '.M.....']), 'burr', 'burst', { dir: 2 });
    expect(after(burr, { do: 'end' })).toBeNull();
    const tide = scene(['.M..J..', '.......', '...s...'], { flood: 1 });
    expect(run(tide, { do: 'end' }).events).toContainEqual(expect.objectContaining({ t: 'die', drowned: true }));
    expect(after(tide, { do: 'end' })).toBeNull();
  });

  it('is said by anybody when creatures hurt each other', () => {
    const b = declare(scene(['h..s...', 'M.....J']), 'hullback', 'ram', { dir: 1 });
    find(b, 'shuck').hp = 1;
    const { battle, events } = run(b, { do: 'end' });
    const who = [0, 0.99].map((chance) => remark(b, { do: 'end' }, events, battle, new Set(), { chance: () => chance })?.id);
    expect(who).toEqual([find(b, 'mara').id, find(b, 'juno').id]);
  });
});

it('what was said is remembered from one evening to the next', () => {
  const kept = new Map<string, string>();
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  expect(loadSaid(storage).size).toBe(0);
  saveSaid(new Set(['Mind the edge.']), storage);
  expect([...loadSaid(storage)]).toEqual(['Mind the edge.']);
  for (const key of kept.keys()) kept.set(key, '{"no": 1}');
  expect(loadSaid(storage).size).toBe(0);
});
