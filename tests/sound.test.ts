import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { EFFECTS } from '../src/audio/effects';
import { ATTACKS } from '../src/game/attacks';

it('has a sound for every attack', () => {
  const silent = Object.entries(ATTACKS).filter(([id, { heal }]) => !heal && !EFFECTS[`use-${id}`]).map(([id]) => id);
  expect(silent).toEqual([]);
});

it('knows every sound the game asks for', () => {
  const files = ['app.ts', 'play.ts', 'render/view.ts', 'ui/screens.ts'].map((file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')).join('\n');
  const asked = [...files.matchAll(/(?:sound|audio\.play)\(([^)]*)\)/g)].flatMap(([, inside]) => [...inside!.matchAll(/'([a-z]+)'/g)].map(([, name]) => name!)).filter((name) => !['crew', 'push', 'die', 'crate', 'toll', 'choir'].includes(name));
  expect(asked.length).toBeGreaterThan(15);
  expect([...new Set(asked)].filter((name) => !EFFECTS[name])).toEqual([]);
});
