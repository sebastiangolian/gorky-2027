import { expect, it } from 'vitest';
import { floodIn, run } from '../src/game/battle';
import { together } from '../src/render/view';
import { declare, scene } from './helpers';

const watch = (map: string[], turn: number) => ({ ...scene(map, { goal: { kind: 'watch' }, flood: 11 }), turn });

it('the sea keeps to what the header says, also when somebody falls in that turn', () => {
  const b = watch(['.......', '.......', '.......', '.......', '.....s.', 'M....R.'], 12);
  b.units = b.units.map((one) => (one.kind === 'rook' ? { ...one, hp: 1 } : one));
  declare(b, 'shuck', 'pinch', { dir: 2 });
  expect(floodIn(b)).toBe(2);
  expect(run(b, { do: 'end' }).events.some((event) => event.t === 'terrain' && event.terrain === 'water')).toBe(false);
});

it('the splash of a person is shown in their own chain', () => {
  const b = watch(['.......', '.......', '.......', '.......', '.......', 'M....R.'], 11);
  const { events } = run(b, { do: 'end' });
  const from = events.findIndex(({ t }) => t === 'splash');
  const chains = together(events, from).map((chain) => chain.map((i) => `${events[i]!.t}${(events[i] as { id: number }).id}`));
  expect(chains).toEqual([['splash1', 'push1', 'hurt1'], ['splash2', 'push2', 'hurt2']]);
});
