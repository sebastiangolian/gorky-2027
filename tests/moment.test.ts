import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { unitById } from '../src/game/board';
import { taken, type Dare } from '../src/game/dares';
import { momentOf, type Moment } from '../src/game/moment';
import type { Battle, Command } from '../src/game/state';
import { lasts, tempo } from '../src/reel';
import { find, scene } from './helpers';

const won = (b: Battle, command: Command, first = true, dare?: Pick<Dare, 'kind' | 'n' | 'who'>): Moment | null => {
  if (dare) b = { ...b, dare: taken({ id: 'here', pays: 1, ...dare }) };
  const { battle, events } = run(b, command);
  expect(battle.result).toBe('won');
  return momentOf(b, command, events, first, battle.dare);
};
const hook = (b: Battle, x: number, y: number): Command => ({ do: 'attack', id: find(b, 'mara').id, attack: 'hook', at: { x, y } });
const barrels = (): [Battle, Command] => {
  const b = scene(['..s.s..', 'R..o...', '..s.os.', 'M......'], { goal: { kind: 'clear' } });
  for (const unit of b.units) if (unit.side === 'foe') unit.hp = 1;
  return [b, { do: 'attack', id: find(b, 'rook').id, attack: 'rivet', at: { x: 3, y: 1 } }];
};

describe('the last blow is shown once more', () => {
  it('when a creature falls to it, from the board before it', () => {
    const b = scene(['.....', '.Ms~.', '.....'], { goal: { kind: 'clear' } });
    const moment = won(b, hook(b, 2, 1))!;
    expect(moment.start.units).toEqual(b.units);
    expect(moment).toMatchObject({ last: { kind: 'shuck' }, drowned: true });
    // Mara, and where it goes under.
    expect(moment.cells).toEqual([{ x: 1, y: 1 }, { x: 3, y: 1 }]);
  });

  it('but not when it was a walk, the morning, or when nobody was left to fight', () => {
    const gate = scene(['M.E', '...'], { goal: { kind: 'exit' } });
    gate.units = gate.units.filter(({ kind }) => kind === 'mara');
    expect(won(gate, { do: 'move', id: find(gate, 'mara').id, to: { x: 2, y: 0 } })).toBeNull();
    const morning = scene(['M....', '....s'], { goal: { kind: 'survive', turns: 1 } });
    expect(won(morning, { do: 'end' })).toBeNull();
    const alone = scene(['Ms~..', '....E'], { goal: { kind: 'exit' } });
    expect(won(alone, hook(alone, 1, 0))).toBeNull();
  });

  it('nor when a friend falls with it', () => {
    const b = scene(['Mb...', '.R...'], { goal: { kind: 'clear' } });
    find(b, 'rook').hp = 1;
    expect(won(b, hook(b, 1, 0))).toBeNull();
  });

  it('of the creatures\' turn only the part that decided it', () => {
    const b = scene(['M.....s', '.......', 'ss.s.s.'], { goal: { kind: 'clear' } });
    b.units = b.units.filter(({ side, kind }) => side === 'foe' || kind === 'mara');
    const [far, one, two, three, four] = b.units.filter(({ side }) => side === 'foe') as [Battle['units'][number], ...Battle['units']];
    // One finishes its neighbour, and then both that are left burn.
    b.units = b.units.filter((unit) => ![three!.id, four!.id].includes(unit.id));
    far.intents = [{ attack: 'pinch', aim: { dir: 0 } }];
    one!.intents = [{ attack: 'pinch', aim: { dir: 1 } }];
    two!.hp = 1;
    far.hp = one!.hp = 1;
    b.fire[6] = b.fire[14] = 1;
    const { start, events, last } = won(b, { do: 'end' })!;
    // The pinch is over: only the fires are shown.
    expect(events.some(({ t }) => t === 'attack')).toBe(false);
    expect(start.units.map(({ id }) => id)).not.toContain(two!.id);
    expect([far.id, one!.id]).toContain(last.id);
    expect(events.filter(({ t }) => t === 'die')).toHaveLength(2);
    expect(unitById(b, two!.id)).toBeDefined();
  });

  it('again in a mission that was won before only if it is a chain or a crowd', () => {
    const plain = scene(['.Ms~.'], { goal: { kind: 'clear' } });
    expect(won(plain, hook(plain, 2, 0), false)).toBeNull();
    const [b, command] = barrels();
    expect(won(b, command, false)?.events.filter(({ t }) => t === 'boom').length).toBeGreaterThan(1);
  });

  it('and whenever a dare was won with it', () => {
    const plain = scene(['.Ms~.'], { goal: { kind: 'clear' } });
    expect(won(plain, hook(plain, 2, 0), false, { kind: 'last', n: 0, who: 'mara' })).not.toBeNull();
    // Not when it was lost.
    expect(won(plain, hook(plain, 2, 0), false, { kind: 'last', n: 0, who: 'rook' })).toBeNull();
  });

  it('but where one holds out until dawn, a death in the last minute has decided nothing', () => {
    const b = scene(['M.....s', '.......', 'ss.....'], { goal: { kind: 'survive', turns: 1 } });
    const [far, one, two] = b.units.filter(({ side }) => side === 'foe');
    one!.intents = [{ attack: 'pinch', aim: { dir: 1 } }];
    two!.hp = far!.hp = 1;
    b.fire[6] = 1;
    expect(won(b, { do: 'end' })).toBeNull();
    // Unless a dare still hung on it.
    expect(won(b, { do: 'end' }, false, { kind: 'own', n: 1 })).not.toBeNull();
    expect(won(b, { do: 'end' }, false, { kind: 'hurt', n: 99 })).toBeNull();
  });

  it('slowly, but nobody waits long, whatever there is to see', () => {
    const plain = scene(['.Ms..'], { goal: { kind: 'clear' } });
    find(plain, 'shuck').hp = 1;
    expect(tempo(won(plain, hook(plain, 2, 0))!).blow).toBeCloseTo(1 / 3);
    const [b, command] = barrels();
    const moment = won(b, command)!;
    const { blow, rest } = tempo(moment);
    expect(blow).toBeLessThan(0.75);
    expect(lasts(moment.events) / blow + rest).toBeLessThan(5);
    // A great creature falls slowly by itself.
    const chapel = scene(['.T...', '.....', '.M...'], { goal: { kind: 'hunt', foe: 'toll' } });
    find(chapel, 'toll').hp = 1;
    expect(tempo(won(chapel, hook(chapel, 1, 1))!).fall).toBeGreaterThan(0.9);
  });
});
