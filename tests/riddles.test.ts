import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { ALL_MISSIONS, STORY } from '../src/game/missions';
import { isKnown, RIDDLES, riddleBattle, riddleCrew } from '../src/game/riddles';
import type { Battle, Command } from '../src/game/state';
import { newCampaign } from '../src/game/campaign';
import { readRiddles } from '../src/store';

/** One way for each, as `npx vite-node scripts/riddles.ts` finds them, and how many there are among how many tries. */
const WAYS: Record<string, string> = {
  sea: 'rook rivet 2,3; mara to 3,2; mara hook 3,1', // 1 of 78
  shoulder: 'mara to 1,1; mara hook 2,1; rook rivet 3,1', // 1 of 102
  bath: 'mara to 1,2; mara hook 1,1; rook to 3,2; rook arc 3,1', // 1 of 115
  powder: 'rook to 2,2; rook arc 3,2; mara to 4,3; mara hook 4,2; end', // 1 of 215
  corner: 'rook to 5,3; rook arc 4,3; mara to 1,3; mara hook 1,2', // 1 of 50
  fuse: 'juno to 4,2; juno knife 3,2; mara to 0,2; mara hook 0,1', // 1 of 803
  company: 'juno to 4,3; juno flare 2,1; mara to 1,2; mara harpoon 2,2; end', // 2 of 704
  edge: 'mara to 0,4; mara harpoon 1,4; juno to 2,2; juno knife 3,2', // 1 of 658
  fog: 'hessel to 2,4; hessel foghorn 1,3; mara to 1,2; mara hook 2,2', // 1 of 281
  mirror: 'hessel to 0,1; hessel mirror 1,1; mara to 1,3; mara hook 2,3', // 4 of 790
  oil: 'rook to 0,2; rook arc 0,1; hessel oil 3,3; end', // 1 of 1226
  five: 'rook to 3,2; rook arc 2,2; mara to 2,3; mara harpoon 1,3; hessel oil 4,3; end', // 3 of 9950
  chain: 'hessel to 4,4; hessel oil 1,4; rook to 2,1; rook arc 2,0; end', // 1 of 1841
  line: 'rook to 5,3; rook rivet 4,3; mara to 3,3; mara hook 3,2; edda to 1,0; edda rope 1,1', // 2 of 1154
  tide: 'mara to 1,3; mara harpoon 1,2; rook to 2,4; rook arc 2,3; edda to 3,4; edda rope 3,3', // 1 of 763
  glass: 'edda to 5,2; edda keg 4,2; juno to 1,3; juno flare 4,2', // 1 of 1011
  hands: 'rook to 5,1; rook arc 5,2; mara to 0,1; mara harpoon 1,1; edda to 1,4; edda rope 1,3', // 1 of 1728
  friend: 'mara to 4,4; mara hook 5,4; rook to 3,3; rook arc 3,2; edda to 6,1; edda rope 5,1', // 1 of 2144
  lean: 'mara to 4,2; mara hook 5,2; rook to 5,2; rook arc 6,2; end', // 1 of 123
  fireworks: 'juno to 2,2; juno knife 2,3; mara to 4,4; mara harpoon 4,3; end', // 6 of 743
  rail: 'mara to 3,2; mara harpoon 4,2; rook to 3,0; rook arc 2,0; end', // 1 of 199
  downhill: 'edda to 2,3; edda weight 4,2; rook rivet 3,4; end', // 1 of 68
  swimmer: 'hessel to 2,1; hessel oil 5,1; mara to 1,4; mara harpoon 1,3; end', // 1 of 1087
  overboard: 'juno flare 4,3; edda to 4,4; edda rope 4,3; end', // 1 of 655
};

const command = (b: Battle, step: string): Command => {
  if (step === 'end') return { do: 'end' };
  const [who, what, where] = step.split(' ') as [string, string, string];
  const [x, y] = where.split(',').map(Number) as [number, number];
  const { id } = b.units.find(({ kind }) => kind === who)!;
  return what === 'to' ? { do: 'move', id, to: { x, y } } : { do: 'attack', id, attack: what as never, at: { x, y } };
};

describe('riddles', () => {
  it.each(RIDDLES.map((riddle) => [riddle.id, riddle] as const))('%s can be solved, but not by doing nothing', (id, riddle) => {
    let b = riddleBattle(riddle);
    expect(b.units.filter(({ side }) => side === 'crew').map(({ kind }) => kind).sort()).toEqual([...riddleCrew(riddle)].sort());
    expect(run(b, { do: 'end' }).battle.result).toBe('lost');
    const steps = WAYS[id]!.split('; ');
    steps.forEach((step, i) => {
      const { battle, events } = run(b, command(b, step));
      expect(events.length, step).toBeGreaterThan(0);
      b = battle;
      expect(b.result, step).toBe(i === steps.length - 1 ? 'won' : 'playing');
    });
    expect(b.fallen).toEqual([]);
  });

  it('needs the tilt wherever the deck tilts', () => {
    for (const riddle of RIDDLES.filter(({ heel }) => heel)) {
      const { heel: _, ...flat } = riddleBattle(riddle);
      let b: Battle = flat;
      for (const step of WAYS[riddle.id]!.split('; ')) b = run(b, command(b, step)).battle;
      expect(b.result, riddle.id).toBe('lost');
    }
  });

  it('is lost when somebody falls, even if nothing is left standing', () => {
    const b = riddleBattle(RIDDLES[0]!);
    const alone = { ...b, units: b.units.filter(({ kind }) => kind !== 'shuck').map((unit) => (unit.kind === 'rook' || unit.kind === 'wheeze' ? { ...unit, hp: 1 } : unit)) };
    expect(run(alone, { do: 'end' }).battle).toMatchObject({ result: 'lost', fallen: ['rook'] });
  });

  it('opens as the story goes on, in the order of the list', () => {
    const at = (id: string): number => STORY.findIndex((mission) => mission.id === id);
    const opens = RIDDLES.map(({ after }) => at(after));
    expect(opens).not.toContain(-1);
    expect([...opens].sort((one, two) => one - two)).toEqual(opens);
    expect(isKnown(newCampaign('steady'), RIDDLES[0]!)).toBe(false);
    expect(isKnown({ ...newCampaign('steady'), stars: { road: 1 } }, RIDDLES[0]!)).toBe(true);
  });

  it('has nothing in it that the player has not met', () => {
    for (const riddle of RIDDLES) {
      const before = ALL_MISSIONS.filter(({ id, opens }) => STORY.slice(0, STORY.findIndex((one) => one.id === riddle.after) + 1).some((one) => one.id === id || one.id === opens));
      const met = new Set(before.flatMap(({ map, waves = {}, crew }) => [...map.join(''), ...Object.values(waves).flat(), ...crew] as string[]));
      const letters = { s: 'shuck', w: 'wheeze', d: 'drudge', b: 'burr', r: 'brood', e: 'eel', q: 'ballast' } as Record<string, string>;
      for (const letter of new Set(riddle.map.join(''))) if (letters[letter]) expect(met.has(letter) || met.has(letters[letter]!), `${riddle.id}: ${letters[letter]}`).toBe(true);
      for (const kind of riddleCrew(riddle)) expect(met.has(kind), `${riddle.id}: ${kind}`).toBe(true);
    }
  });

  it('what was saved is read with care', () => {
    expect(readRiddles(['bath', 'sea', 'bath', 'nonsense', 4])).toEqual(['sea', 'bath']);
    expect(readRiddles(null)).toEqual([]);
  });
});
