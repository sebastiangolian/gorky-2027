import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { EFFECTS } from '../src/audio/effects';
import { MOODS, SCORES } from '../src/audio/music';
import { Sound } from '../src/audio/sound';
import { ATTACKS } from '../src/game/attacks';

it('has a sound for every attack', () => {
  const silent = Object.entries(ATTACKS).filter(([id, { heal }]) => !heal && !EFFECTS[`use-${id}`]).map(([id]) => id);
  expect(silent).toEqual([]);
});

it('knows every sound the game asks for', () => {
  const files = ['app.ts', 'play.ts', 'render/view.ts', 'ui/screens.ts'].map((file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')).join('\n');
  const asked = [...files.matchAll(/(?:sound|audio\.play)\(([^)]*)\)/g)].flatMap(([, inside]) => [...inside!.matchAll(/'([a-z]+)'/g)].map(([, name]) => name!)).filter((name) => !['crew', 'push', 'die', 'crate', 'pump', 'toll', 'choir'].includes(name));
  expect(asked.length).toBeGreaterThan(15);
  expect([...new Set(asked)].filter((name) => !EFFECTS[name])).toEqual([]);
});

it('lets nobody hear the sea where it has gone', () => {
  expect(SCORES[MOODS.ebb]).toMatchObject({ sea: 0 });
  expect(SCORES[MOODS.ebb].wind).toBeGreaterThan(0);
  for (const theme of ['pier', 'town', 'tower', 'chapel'] as const) expect(SCORES[MOODS[theme]].sea).toBeGreaterThan(0);
});

afterEach(() => vi.unstubAllGlobals());

it('comes back with the next touch after a phone call', () => {
  const listeners = new Map<string, () => void>();
  const listen = { addEventListener: (name: string, run: () => void) => void listeners.set(name, run) };
  vi.stubGlobal('window', listen);
  vi.stubGlobal('document', { ...listen, hidden: false });
  const sound = new Sound();
  for (const [state, times] of [['suspended', 1], ['interrupted', 1], ['running', 0], ['closed', 0]] as const) {
    const resume = vi.fn(() => Promise.reject(new Error('not now')));
    Object.assign(sound, { context: { state, resume } });
    listeners.get('pointerup')!();
    expect(resume, state).toHaveBeenCalledTimes(times);
  }
});

it('has something in every sound that the loudspeaker of a phone can play', () => {
  // It plays next to nothing below 450 Hz, but a hiss reaches a little higher than its middle.
  for (const [name, effect] of Object.entries(EFFECTS)) {
    const heard: number[] = [];
    const param = (note = false) => ({ value: 0, setValueAtTime: (x: number) => note && heard.push(x), exponentialRampToValueAtTime: (x: number) => note && heard.push(x) });
    const node = (note: boolean) => ({ connect: (to: unknown) => to, start: () => undefined, stop: () => undefined, frequency: param(note), gain: param(), Q: param() });
    const context = {
      sampleRate: 10, createBuffer: () => ({ sampleRate: 10, getChannelData: () => [] }), // A sawtooth is full of high partials.
      createOscillator: () => Object.defineProperty(node(true), 'type', { set: (kind: string) => void (kind === 'sawtooth' && heard.push(450)) }),
      createBiquadFilter: () => node(true), createGain: () => node(false), createBufferSource: () => node(false),
    };
    effect(context as unknown as AudioContext, {} as AudioNode, 0);
    expect(Math.max(...heard), name).toBeGreaterThanOrEqual(400);
  }
});
