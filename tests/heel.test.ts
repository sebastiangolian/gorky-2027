import { describe, expect, it } from 'vitest';
import { heelIn, rougher, run } from '../src/game/battle';
import type { Battle, Heel } from '../src/game/state';
import { ROUGH } from '../src/game/watch';
import { aboutTilt, LESSONS, roughNews } from '../src/lessons';
import { PL } from '../src/lang/pl';
import { find, has, scene } from './helpers';

const HEEL: Heel = { every: 2, to: 1 };
/** A turn after which the deck tilts to the right. */
const deck = (map: string[], turn = 2): Battle => ({ ...scene(map, { heel: HEEL }), turn });
const end = (b: Battle) => run(b, { do: 'end' });
const where = (b: Battle, kind: Parameters<typeof find>[1]) => { const { x, y } = find(b, kind); return [x, y]; };

describe('a deck that tilts', () => {
  it('does it after every second turn, to one side and then to the other', () => {
    const at = (turn: number) => heelIn({ heel: HEEL, turn });
    expect([1, 2, 3, 4, 5, 6].map(at)).toEqual([{ turns: 1, dir: 1 }, { turns: 0, dir: 1 }, { turns: 1, dir: 3 }, { turns: 0, dir: 3 }, { turns: 1, dir: 1 }, { turns: 0, dir: 1 }]);
    expect(heelIn({ heel: { every: 3, to: 3 }, turn: 3 })).toEqual({ turns: 0, dir: 3 });
    expect(heelIn({ turn: 4 }).turns).toBe(Infinity);
  });

  it('leaves whoever has sea legs where they are, and those behind them too', () => {
    const b = deck(['MR.....', '..J....']);
    find(b, 'rook').grip = true;
    const after = end(b).battle;
    expect(where(after, 'rook')).toEqual([1, 0]);
    expect(where(after, 'mara')).toEqual([0, 0]);
    expect(where(after, 'juno')).toEqual([3, 1]);
  });

  it('moves people one cell, a row together, and nobody who has something solid beside them, and lets barrels roll', () => {
    const b = deck(['MR.....', '.M%....'.replace('M', 'J'), '..o....', '......H']);
    const after = end(b).battle;
    expect(where(after, 'mara')).toEqual([1, 0]);
    expect(where(after, 'rook')).toEqual([2, 0]);
    expect(where(after, 'juno')).toEqual([1, 1]);
    expect(where(after, 'hessel')).toEqual([6, 3]);
    expect(after.props.find(({ kind }) => kind === 'barrel')).toMatchObject({ x: 6, y: 2 });
    for (const kind of ['mara', 'rook', 'juno', 'hessel'] as const) expect(find(after, kind).hp).toBe(find(b, kind).hp);
    // In the other turns nothing moves.
    expect(where(end({ ...b, turn: 1 }).battle, 'mara')).toEqual([0, 0]);
  });

  it('holds only whoever has something on the side it tilts to, and says so', () => {
    const b = deck(['%M.....', '.R%....']);
    const after = end(b).battle;
    expect(where(after, 'mara')).toEqual([2, 0]);
    expect(where(after, 'rook')).toEqual([1, 1]);
    const said = LESSONS.filter(({ id }) => id === 'brace' || id === 'overboard').map(({ text }) => text);
    expect(said).toHaveLength(2);
    for (const text of said) expect(text).toContain('brace against something on the downhill side');
    expect(aboutTilt(b, false).text).toContain('brace against something on that side');
    for (const text of [...said, aboutTilt(b, true).text]) expect((PL as Record<string, string>)[text]).toMatch(/się o co zaprzeć/);
  });

  it('takes creatures over the side, costs people 2, and moves neither the heavy nor the flying', () => {
    const b = deck(['..d~...', '..M~...', '..h~...', '..k~...', '..o~...']);
    b.units.forEach((unit) => { unit.move = 0; });
    const { battle, events } = end(b);
    expect(has(battle, 'drudge')).toBe(false);
    expect(events).toContainEqual({ t: 'die', id: find(b, 'drudge').id, drowned: true });
    expect(find(battle, 'mara').hp).toBe(find(b, 'mara').hp - 2);
    expect(where(battle, 'mara')).toEqual([2, 1]);
    expect(has(battle, 'hullback')).toBe(true);
    expect(has(battle, 'wickeater')).toBe(true);
    expect(battle.props.some(({ kind }) => kind === 'barrel')).toBe(false);
    expect(events.some(({ t }) => t === 'boom')).toBe(false);
  });

  it('rolls a barrel into a fire, and that is that', () => {
    const b = deck(['..o....', '.......']);
    b.fire[3] = 2;
    expect(end(b).events.map(({ t }) => t)).toContain('boom');
  });

  it('comes after the blows, so whoever is about to be hit is still there', () => {
    const b = deck(['sM.....', '.......']);
    find(b, 'shuck').intents = [{ attack: 'pinch', aim: { dir: 1 } }];
    const { events } = end(b);
    expect(events.findIndex(({ t }) => t === 'hurt')).toBeLessThan(events.findIndex(({ t }) => t === 'heel'));
  });

  it('says each time that the sea gets rougher, not only once', () => {
    const news = Array.from({ length: 30 }, (_, i) => i + 1).flatMap((turn) => { const every = rougher({ heel: ROUGH, turn }); return every === null ? [] : [[turn, every]]; });
    expect(news).toEqual([[7, 2], [13, 1]]);
    const at = (turn: number) => roughNews({ ...scene(['M'], { heel: ROUGH }), turn });
    expect([at(6), at(7), at(8), at(13)]).toEqual([null, 'The sea gets rougher. From now on the deck tilts every 2 turns.', null, 'The sea gets rougher. From now on the deck tilts every turn.']);
    expect(rougher({ heel: HEEL, turn: 7 })).toBeNull();
  });

  it('names the side as it is seen, also on a board that lies on its side', () => {
    const title = (turn: number, sideways: boolean) => aboutTilt(deck(['M......'], turn), sideways).title;
    expect([title(1, false), title(2, false), title(3, false)]).toEqual(['In 1 turn the deck tilts to the right.', 'After this turn the deck tilts to the right.', 'In 1 turn the deck tilts to the left.']);
    expect([title(1, true), title(3, true)]).toEqual(['In 1 turn the deck tilts towards the top.', 'In 1 turn the deck tilts towards the bottom.']);
  });
});
