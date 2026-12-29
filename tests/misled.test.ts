import { describe, expect, it } from 'vitest';
import { foretell } from '../src/foretell';
import { at } from '../src/game/board';
import { about, LESSONS } from '../src/lessons';
import { Play } from '../src/play';
import { declare, find, scene } from './helpers';
import { table, type Inside } from './table';

/** Places where the game misled somebody who played it for the first time. */

describe('a creature that is done for', () => {
  /** A Shuck in the fire, which Rook can rivet from below. */
  const burning = (victim: boolean) => {
    const b = scene(['.......', victim ? 'sM.....' : 's......', '.......', 'R......']);
    declare(b, 'shuck', 'pinch', { dir: 1 });
    Object.assign(find(b, 'shuck'), { hp: 3 });
    b.fire[at(b, { x: 0, y: 1 })] = 2;
    return foretell(b, { do: 'attack', id: find(b, 'rook').id, attack: 'rivet', at: { x: 0, y: 1 } }).text;
  };

  it('is said to strike before it burns, if that still hurts somebody', () => {
    expect(burning(true)).toBe('Shuck −2, strikes first, then burns');
    expect(burning(false)).toBe('Shuck −2 and will burn');
  });
});

describe('while a blow is aimed', () => {
  it('one sees who is still to be hurt when the turn ends', () => {
    const b = scene(['sM.....', '.......', '.R.....', '.s.....']);
    declare(b, 'shuck', 'pinch', { dir: 1 });
    const play = table(b, 'rook');
    play.choose('rivet');
    play.point({ x: 1, y: 3 }, null);
    expect(play.forecast.get(find(b, 'mara').id)).toMatchObject({ loss: 2, threat: true });
  });

  it('and after what the order itself does, on the same person', () => {
    const b = scene(['sR.....', '.J.....']);
    declare(b, 'shuck', 'pinch', { dir: 1 });
    Object.assign(find(b, 'rook'), { hp: 3 });
    const play = table(b, 'juno');
    play.choose('patch');
    play.point({ x: 1, y: 0 }, null);
    expect(play.forecast.get(find(b, 'rook').id)).toMatchObject({ heal: 3, threat: false, then: 2 });
  });
});

describe('an attack all around', () => {
  it('is only looked at with the first tap on a creature, and the second one strikes', () => {
    const play = table(scene(['.......', '..sH...']), 'hessel');
    play.choose('foghorn');
    play.point({ x: 2, y: 1 }, null);
    expect(play.log).toEqual([]);
    expect(play.pending).toMatchObject({ do: 'attack', attack: 'foghorn' });
    play.point({ x: 2, y: 1 }, null);
    expect(play.log).toEqual(['attack']);
  });
});

describe('a bandage that does not get there', () => {
  it('says so at the first tap on the friend, and chooses them at the second', () => {
    const b = scene(['J..R...']);
    const play = table(b, 'juno');
    play.choose('patch');
    play.point({ x: 3, y: 0 }, null);
    expect(play.selected).toBe(find(b, 'juno').id);
    expect(play.shown.hint).toMatchObject({ title: 'Rook.', text: 'Too far for the bandage.' });
    play.point({ x: 3, y: 0 }, null);
    expect(play.selected).toBe(find(b, 'rook').id);
  });
});

describe('a walk that puts a blow on somebody else', () => {
  /** A Wheeze spits along the row: Mara is in front of Rook. */
  const row = () => {
    const b = scene(['.......', 'wM.R...', '.......']);
    declare(b, 'wheeze', 'spit', { dir: 1 });
    const play = table(b, 'mara');
    Object.assign(play, {
      send: (Play.prototype as unknown as Inside).send, turns: [b], quiet: 99, later: null,
      options: { ...play.options, learned: LESSONS.map(({ id }) => id), met: ['wheeze'], said: new Set(), onChange: () => {}, onPlayed: () => [] },
      view: { mark: () => {}, show: () => {}, wait: async () => {}, play: async () => {} },
    });
    Object.assign(play.hud, { hush: () => {}, announce: () => {}, tell: () => {} });
    return play;
  };
  const walk = (play: Inside, who: 'mara' | 'rook', x: number, y: number): Promise<void> => play.send({ do: 'move', id: find(play.battle, who).id, to: { x, y } });

  it('is said in the hint line, and taken back with the walk', async () => {
    const play = row();
    await walk(play, 'mara', 1, 0);
    expect(play.shown.hint?.text).toBe('Now the blow hits Rook.');
    play.undo();
    expect(play.shown.hint?.text).not.toContain('Now the blow');
  });

  it('is not said of whoever walked into it themselves', async () => {
    const play = row();
    await walk(play, 'rook', 3, 2);
    expect(play.shown.hint?.text).not.toContain('Now the blow');
  });
});

describe('what looks like cover', () => {
  const tapped = (letter: string) => about(scene([`${letter}......`]), { x: 0, y: 0 })!.text;

  it('says whether shots get past it', () => {
    expect(tapped('%')).toContain('Shots go over it.');
    expect(tapped('L')).toContain('It stops shots.');
    expect(tapped('o')).toContain('It stops shots.');
    expect(tapped('#')).not.toContain('Shots go over it.');
  });
});
