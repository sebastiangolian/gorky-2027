import { describe, expect, it } from 'vitest';
import { foretell } from '../src/foretell';
import { at } from '../src/game/board';
import { HELPS } from '../src/game/helps';
import { FOE_KINDS } from '../src/game/kinds';
import type { Battle } from '../src/game/state';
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

describe('an attack all around that is marked', () => {
  const swung = () => {
    const b = scene(['.......', '.sM....', '.......']);
    const play = table(b, 'mara');
    play.choose('anchor');
    return play;
  };

  it.each([['the own cell', { x: 2, y: 1 }], ['an empty cell of it', { x: 3, y: 2 }]])('takes a tap on %s as a tap on the attack', (_, cell) => {
    const play = swung();
    play.point(cell, null);
    expect(play.log).toEqual([]);
    expect(play.pending).toMatchObject({ do: 'attack', attack: 'anchor' });
    play.point(cell, null);
    expect(play.log).toEqual(['attack']);
  });

  it('takes a tap on the body of whoever swings it the same way', () => {
    const play = swung();
    const mara = find(play.battle, 'mara');
    play.point({ x: 2, y: 0 }, mara);
    play.point({ x: 2, y: 0 }, mara);
    expect(play.log).toEqual(['attack']);
  });

  it('is put away by a tap outside of it', () => {
    const play = swung();
    play.point({ x: 6, y: 0 }, null);
    expect(play.pending?.do).not.toBe('attack');
  });
});

describe('a strike that is held back', () => {
  it('says so in the colour of harm, with the sound of a refusal', () => {
    const play = table(scene(['.......', '.sMR...', '.......']), 'mara');
    const heard: string[] = [];
    Object.assign(play.options, { sound: (name: string) => heard.push(name) });
    play.choose('anchor');
    play.point({ x: 2, y: 1 }, null);
    expect(play.shown.hint?.text).not.toContain('Held back');
    play.point({ x: 2, y: 1 }, null);
    expect(play.log).toEqual(['refused: harm']);
    expect(heard.at(-1)).toBe('bump');
    expect(play.shown.hint?.text).toContain('<i class="harm">Held back: it would hurt friends too.</i>');
    play.cancel();
    expect(play.shown.hint?.text).not.toContain('Held back');
  });

  it('is told apart, in the question at the end of the turn, from one that was not ordered', () => {
    const b = declare(scene(['.......', 'sM.....', '.......']), 'shuck', 'pinch', { dir: 1 });
    Object.assign(find(b, 'mara'), { hp: 1 });
    const play = table(b, 'mara');
    const title = () => play.describe({ do: 'end' }) as unknown as { title: string };
    expect(title().title).toBe('Mara has not struck yet, and will fall.');
    find(b, 'mara').acted = true;
    expect(title().title).toBe('Mara will fall.');
  });
});

describe('a lamp whose head lies on the cell behind it', () => {
  /** A finger on the drawing of the lamp, in the middle of a blue cell. */
  const tapped = (drawn: boolean) => {
    const play = table(scene(['.......', '..Ml...']), 'mara');
    Object.assign(play, { awaits: 0, hud: { ...play.hud, opening: false }, stage: { sideways: false, pick: () => ({ x: 3, y: 0 }) } });
    Object.assign(play.view, { inside: () => true, drawnAt: () => null, fair: () => true, outlined: () => null, unitUnder: () => null, onLamp: () => drawn });
    const walked: unknown[] = [];
    Object.assign(play, { stroll: (command: unknown) => walked.push(command) });
    play.tap(0, 0);
    return { play, walked };
  };

  it('means the lamp on its drawing, and the cell beside the drawing', () => {
    expect(tapped(true).walked).toEqual([]);
    expect(tapped(true).play.pending).toMatchObject({ do: 'kindle' });
    expect(tapped(false).walked).toHaveLength(1);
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

/** The same table, but orders are carried out. */
const walking = (b: Battle): Inside => {
  const play = table(b, 'mara');
  Object.assign(play, {
    send: (Play.prototype as unknown as Inside).send, turns: [b], quiet: 99, later: null,
    options: { ...play.options, learned: LESSONS.map(({ id }) => id), met: FOE_KINDS, said: new Set(), onChange: () => {}, onPlayed: () => [] },
    view: { mark: () => {}, show: () => {}, wait: async () => {}, play: async () => {} },
  });
  Object.assign(play.hud, { hush: () => {}, announce: () => {}, tell: () => {} });
  return play;
};
const walk = (play: Inside, who: 'mara' | 'rook', x: number, y: number): Promise<void> => play.send({ do: 'move', id: find(play.battle, who).id, to: { x, y } });

describe('a walk that puts a blow on somebody else', () => {
  /** A Wheeze spits along the row: Mara is in front of Rook. */
  const row = () => walking(declare(scene(['.......', 'wM.R...', '.......']), 'wheeze', 'spit', { dir: 1 }));

  it('is said in the hint line, and taken back with the walk', async () => {
    const play = row();
    await walk(play, 'mara', 1, 0);
    expect([...(play.shown as unknown as { struck: Set<number> }).struck]).toEqual([find(play.battle, 'rook').id]);
    expect(play.shown.hint?.text).toBe('<i class="harm">Now the blow hits Rook.</i>');
    play.undo();
    expect(play.shown.hint?.text).not.toContain('Now the blow');
  });

  it('is not hidden by what was being explained', async () => {
    const play = row();
    Object.assign(play, { lesson: 'Something to learn.' });
    await walk(play, 'mara', 1, 0);
    expect(play.shown.hint?.text).toContain('Now the blow hits Rook.');
  });

  it('is not said of whoever walked into it themselves', async () => {
    const play = row();
    await walk(play, 'rook', 3, 2);
    expect(play.shown.hint?.text).not.toContain('Now the blow');
  });
});

describe('a walk onto a pot of tea', () => {
  const [{ cells: [place], text }] = HELPS.filter(({ kind }) => kind === 'teapot') as [(typeof HELPS)[number]];
  const tea = (hurt: boolean): Inside => {
    const { x, y } = place!;
    const row = '.'.repeat(7);
    const b = scene([...Array<string>(y).fill(row), [...row].map((_, i) => (i === x ? 'z' : i === x - 1 ? 'M' : '.')).join(''), `s${row.slice(1)}`]);
    b.helps = HELPS.filter(({ kind }) => kind === 'teapot').map(({ id }) => id);
    if (hurt) find(b, 'mara').hp -= 1;
    return walking(b);
  };

  it('says to whoever is well that it is only for those who are hurt', async () => {
    const play = tea(false);
    await walk(play, 'mara', place!.x, place!.y);
    expect(play.shown.hint).toMatchObject({ title: 'A pot of tea.', text });
    expect(text).toContain('Whoever is well leaves it for the others.');
    play.undo();
    expect(play.shown.hint?.text).not.toBe(text);
  });

  it('says nothing to whoever drinks it', async () => {
    const play = tea(true);
    await walk(play, 'mara', place!.x, place!.y);
    expect(find(play.battle, 'mara').hp).toBe(find(play.battle, 'mara').maxHp);
    expect(play.shown.hint?.text).not.toBe(text);
  });
});

describe('a creature that stands in the same brine as a cell beside Rook', () => {
  const pool = (map = ['R...s..', '.......']): Battle => {
    const b = scene(map);
    b.terrain = b.terrain.map((kind, i) => (i > 0 && i < 5 ? 'brine' : kind));
    return b;
  };
  const aimed = { do: 'attack', attack: 'arc', at: { x: 1, y: 0 } };

  it('is hit by the welder in hand: one tap looks, the next one strikes', () => {
    const b = pool();
    const play = table(b, 'rook');
    play.choose('arc');
    expect(play.marks.prey).toEqual([4]);
    play.point({ x: 4, y: 0 }, find(b, 'shuck'));
    expect(play.pending).toMatchObject(aimed);
    expect(play.forecast.get(find(b, 'shuck').id)?.loss).toBeGreaterThan(0);
    expect(play.shown.hint?.title).toBe('Arc welder:');
    expect(play.shown.hint?.text).toContain('Shuck');
    // The panel is about the creature, so there is more to read about it.
    expect(play.shown.more).not.toBeNull();
    expect(play.log).toEqual([]);
    play.posed.at = -9999;
    play.point({ x: 4, y: 0 }, find(b, 'shuck'));
    expect(play.log).toEqual(['attack']);
  });

  it('is hit without anything in hand as well, if that is the best there is', () => {
    const b = pool();
    find(b, 'rook').attacks = ['arc'];
    const play = table(b, 'rook');
    play.point({ x: 4, y: 0 }, find(b, 'shuck'));
    expect(play.pending).toMatchObject(aimed);
    play.posed.at = -9999;
    play.point({ x: 4, y: 0 }, find(b, 'shuck'));
    expect(play.log).toEqual(['attack']);
  });

  it('is only hit with the button where a friend stands in the pool', () => {
    const b = pool(['R.M.s..', '.......']);
    const play = table(b, 'rook');
    play.choose('arc');
    play.point({ x: 4, y: 0 }, find(b, 'shuck'));
    expect(play.shown.hint?.text).toContain('Mara');
    play.posed.at = -9999;
    play.point({ x: 4, y: 0 }, find(b, 'shuck'));
    expect(play.log).toEqual(['refused: harm']);
  });

  it('is out of reach where the brine ends between them', () => {
    const b = pool();
    b.terrain[2] = 'floor';
    const play = table(b, 'rook');
    play.choose('arc');
    play.point({ x: 4, y: 0 }, find(b, 'shuck'));
    // The rivet gun takes its place.
    expect(play.pending).toMatchObject({ attack: 'rivet' });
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
