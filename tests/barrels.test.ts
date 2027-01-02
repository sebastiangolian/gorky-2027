import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { doomed, laneCells, lotOf, lotText, namesLane, type Lot } from '../src/barrels';
import { FOES } from '../src/game/kinds';
import { PL, TOLD_PL } from '../src/lang/pl';
import { foretell } from '../src/foretell';
import { createFoe, heelIn, puller, run } from '../src/game/battle';
import { blockAt, cellOf, cellsOf, targets, terrain, unitAt, unitById } from '../src/game/board';
import { crewFor } from '../src/game/campaign';
import { missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle, Event } from '../src/game/state';
import { about } from '../src/lessons';
import { playTurn } from './bot';
import { declare, find, scene } from './helpers';
import { typical } from './typical';

const END = { do: 'end' } as const;

/** What the rules make of a barrel in the turn in which the deck tilts. */
const comes = (b: Battle, id: number): { lodged: boolean; early: boolean; boom: boolean; events: readonly Event[] } => {
  const { events } = run(b, END);
  const off = events.findIndex((event, i) => event.t === 'gone' && event.id === id && events[i + 1]?.t === 'boom');
  return { lodged: events.some((event) => event.t === 'lodge' && event.id === id), early: off >= 0 && off < events.findIndex(({ t }) => t === 'heel'), boom: off >= 0, events };
};

describe('the lane of The Wake', () => {
  it('is every cell of deck in the rows it lies in', () => {
    const b = createBattle(missionById('wake')!, missionById('wake')!.crew.map(recruit), 1);
    const rows = new Set(cellsOf(puller(b)!).map(({ y }) => y));
    const lane = laneCells(b).map((i) => cellOf(b, i));
    expect(lane.length).toBeGreaterThan(4);
    for (const cell of lane) expect(rows.has(cell.y) && !['water', 'wall', 'rubble'].includes(terrain(b, cell))).toBe(true);
    expect(laneCells(createBattle(missionById('landfall')!, missionById('landfall')!.crew.map(recruit), 1))).toEqual([]);
  });

  it('is named by every sentence that means it, in both languages, and no rows are', () => {
    const { tips } = missionById('wake')!;
    const lines: Record<string, string> = { ...PL, ...TOLD_PL };
    const english = [FOES.wake.text, ...Object.values(tips!) as string[], lotText({ what: 'struck', by: createFoe(scene(['.....']), 'wake', { x: 0, y: 0 }) }), lotText({ what: 'hits', loss: 8, waits: true })];
    for (const text of english) {
      expect(namesLane(text), text).toBe(true);
      expect(text).not.toMatch(/\brows\b/);
    }
    const polish = [FOES.wake.text, ...Object.values(tips!) as string[], 'The Wake sets it off first. End your turns outside its lane', 'Next turn it costs The Wake {n}, unless you draw a blow into its lane'].map((text) => lines[text]!);
    for (const text of polish) {
      expect(text).toMatch(/(?<!\p{L})(tor|toru|torze|torem)(?!\p{L})/u);
      expect(text).not.toMatch(/rzęd|Nie stawajcie tam/);
    }
    expect(namesLane(about(scene(['M..']), { x: 1, y: 0 })?.text ?? '')).toBe(false);
  });
});

describe('what is said about a barrel in the last battle', () => {
  it.each(['calm', 'steady', 'grim'] as const)('is what the rules make of it, over many boards (%s)', (level) => {
    const mission = missionById('wake')!;
    const found = new Map<string, number>();
    for (let seed = 0; seed < 8; seed++) {
      const random = new Random(seed);
      let b = createBattle(mission, crewFor(typical(mission, level), mission), seed + 1, level);
      while (b.result === 'playing' && b.turn < 16) {
        // The board at the start of the turn and after the orders, with what is there already and with one more wherever Edda could put it.
        const after = playTurn(b, { care: seed % 2 === 0 ? 0.3 : 0.7, random });
        for (const now of [b, after]) {
          if (now.result !== 'playing') continue;
          const edda = now.units.find(({ kind }) => kind === 'edda');
          const boards = [now, ...(edda ? targets(now, { ...edda, attacks: ['keg'] }, 'keg').map(({ x, y }): Battle => ({ ...now, nextId: now.nextId + 1, props: [...now.props, { id: now.nextId, kind: 'barrel', x, y, lit: false }] })) : [])];
          for (const board of boards) for (const { id, kind, y } of board === now ? board.props : board.props.slice(-1)) {
            if (kind !== 'barrel') continue;
            const lot = lotOf(board, id);
            found.set(lot?.what ?? 'none', (found.get(lot?.what ?? 'none') ?? 0) + 1);
            const { turns } = heelIn(board);
            const wake = puller(board)!;
            if (turns > 0) {
              if (lot?.what !== 'hits') continue;
              expect(lot.waits).toBe(true);
              const next = run(board, END).battle;
              if (next.result !== 'playing' || !next.props.some((prop) => prop.id === id)) throw new Error('It is gone before the turn in which the deck tilts');
              // It says: if no blow hits it first. And the Wake strikes there only when somebody stands in its rows, or right beside it.
              const near = next.units.some((one) => one.side === 'crew' && one.y >= wake.y - 1 && one.y <= wake.y + 2);
              const then = comes(next, id);
              const fate = lotOf(next, id);
              if (!near && fate?.what === 'struck') expect(fate.by.kind).not.toBe('wake');
              // Somebody may have walked into its way by then.
              if (!then.boom) expect(then.lodged || fate?.what === 'stopped').toBe(true);
              continue;
            }
            const { lodged, early, boom, events } = comes(board, id);
            const mine = cellsOf(wake).some((cell) => cell.y === y);
            const told = JSON.stringify([level, seed, board.turn, lot]);
            expect(lot?.what === 'struck', told).toBe(early);
            expect(lot?.what === 'hits', told).toBe(lodged);
            // Nothing is kept back about one in its rows that does not get there.
            if (mine && !lodged && !early) expect(boom ? ['burns', 'blast'] : ['stopped'], told).toContain(lot?.what);
            if (lot?.what === 'hits') {
              const without = run({ ...board, props: board.props.filter((prop) => prop.id !== id) }, END).battle;
              const loss = (unitById(without, wake.id)?.hp ?? 0) - (unitById(run(board, END).battle, wake.id)?.hp ?? 0);
              if (loss > 0) expect(lot.loss, told).toBe(loss);
            }
            if (lot?.what === 'struck') expect(events.some((event) => event.t === 'attack' && event.id === lot.by.id), told).toBe(true);
          }
        }
        if (after.result !== 'playing') break;
        b = run(after, END).battle;
      }
    }
    for (const what of ['hits', 'struck', 'stopped']) expect(found.get(what) ?? 0, what).toBeGreaterThan(0);
  }, 120_000);

  const deck = (map: string[], turn = 2): Battle => ({ ...scene(map, { heel: { every: 2, to: 1 } }), turn });
  /** The Wake hangs on the left side, and the barrel lies in its upper row. */
  const lot = (row: string, change: (b: Battle) => void = () => {}, turn = 2): Lot | null => {
    const b = deck(['.......', `K~${row}`, '~~.....', '......J'], turn);
    change(b);
    return lotOf(b, b.props.filter(({ kind }) => kind === 'barrel').at(-1)!.id);
  };
  const says = (...all: Parameters<typeof lot>): string => lotText(lot(...all)!);

  /** The turn before the deck tilts. A Burr with 1 health stands in a fire beside a barrel in the rows of the Wake. */
  const burning = (): Battle => {
    const b = deck(['.......', 'K~...o.', '~~...b.', 'Ms.....', '.......'], 1);
    Object.assign(find(b, 'burr'), { hp: 1 });
    b.fire[2 * 7 + 5] = 2;
    return b;
  };

  it('blames nobody for what a dying Burr takes along, whether somebody else strikes or nobody does', () => {
    for (const b of [burning(), declare(burning(), 'shuck', 'pinch', { dir: 3 })]) {
      const { id } = b.props.find(({ kind }) => kind === 'barrel')!;
      expect(run(b, END).battle.props.some((prop) => prop.id === id)).toBe(false);
      expect(lotText(lotOf(b, id)!)).toBe('An explosion sets it off before the deck tilts');
    }
  });

  it('names what stands in its way', () => {
    expect(says('M.o..')).toBe('In its way to The Wake: Mara');
    expect(says('s.o..')).toBe('In its way to The Wake: Shuck');
    expect(says('$.o..')).toBe('In its way to The Wake: A chest');
    expect(says('L.o..')).toBe('In its way to The Wake: A lamp');
    expect(says('%.o..')).toBe('In its way to The Wake: Cargo');
    // Of two in one row the second one is told what holds the first.
    expect(says('Mo.o.')).toBe('In its way to The Wake: Mara');
    expect(says('..o..')).toBe('When this turn ends, it rolls into The Wake: −8');
  });

  it('says that a fire is on the way, and not when it has burned down by then', () => {
    const burning = (turns: number) => (b: Battle): void => void (b.fire[7 + 3] = turns);
    expect(says('...o.', burning(1))).toContain('Fire burns on its way');
    expect(says('...o.', burning(2), 1)).toContain('Fire burns on its way');
    expect(says('...o.', burning(1), 1)).toContain('Next turn it costs The Wake 8, unless you draw a blow into its lane');
  });

  it('says whose blow comes first, and how to keep it away', () => {
    expect(says('..o..', (b) => void declare(b, 'wake', 'surge', { dir: 1 }))).toBe('The Wake sets it off first. End your turns outside its lane');
    expect(says('.so..', (b) => void declare(b, 'shuck', 'pinch', { dir: 1 }))).toBe('Shuck sets it off first. Stop that blow');
  });

  it('counts what it really costs, also on wet ground, where nothing burns and the Wake stays in the dark', () => {
    const wet = lot('..o..', (b) => { for (const row of [0, 1, 2]) b.terrain[7 * row + 2] = 'brine'; });
    expect(wet).toEqual({ what: 'hits', loss: 7, waits: false });
  });

  it('is said of one that stands there already as well, when it is tapped, and before it is put down', () => {
    const b = deck(['.......', 'K~.M.o.', '~~.....', '.......']);
    expect(about(b, { x: 5, y: 1 })!.text).toBe('Blows up when it is hit: 2 damage all around, and fire. In its way to The Wake: Mara. It stops shots.');
    expect(about(b, { x: 5, y: 1 })!.title).toBe('Barrel.');
    const edda = deck(['.......', 'K~....D', '~~.....', '.......']);
    expect(foretell(edda, { do: 'attack', id: find(edda, 'edda').id, attack: 'keg', at: { x: 5, y: 1 } }).text).toBe('when this turn ends, it rolls into The Wake: −8');
  });

  it('is not that a creature sets it off when it is the sea that takes it', () => {
    const b = { ...scene(['.....', 'M....', '..o..'], { heel: { every: 3, to: 1 }, flood: 1 }), turn: 1 };
    const { events } = run(b, END);
    expect(events.some(({ t }) => t === 'gone')).toBe(true);
    expect(doomed(b, events).size).toBe(0);
  });

  it('is nothing on land', () => {
    const b = scene(['M.o']);
    b.units.push({ ...createFoe(b, 'shuck', { x: 1, y: 0 }), intents: [{ attack: 'pinch', aim: { dir: 1 } }] });
    expect(lotOf(b, b.props[0]!.id)).toBeNull();
  });
});

describe('what is said about a barrel where Number Nine drills', () => {
  /** What the rules make of the end of this turn: is the drill jammed, what is left of it, and when does this barrel go off? */
  const ends = (b: Battle, id?: number) => {
    const nine = find(b, 'auger');
    const { battle, events } = run(b, END);
    const left = unitById(battle, nine.id)?.hp ?? 0;
    const runs = events.findIndex((event) => event.t === 'attack' && event.id === nine.id && event.attack === 'bore');
    const off = events.findIndex((event, i) => event.t === 'gone' && event.id === id && events[i + 1]?.t === 'boom');
    return { left, runs, off, events, jammed: events.some((event) => event.t === 'stuck' && event.id === nine.id) };
  };
  const without = (b: Battle, id: number): Battle => ({ ...b, props: b.props.filter((prop) => prop.id !== id) });

  it.each(['calm', 'steady', 'grim'] as const)('is what the rules make of it, over many boards (%s)', (level) => {
    const mission = missionById('nine')!;
    const found = new Map<string, number>();
    let boards = 0;
    for (let seed = 0; seed < 8; seed++) {
      const random = new Random(seed);
      let b = createBattle(mission, crewFor(typical(mission, level), mission), seed + 1, level);
      while (b.result === 'playing' && b.turn < 14) {
        const after = playTurn(b, { care: seed % 2 === 0 ? 0.3 : 0.7, random });
        for (const now of [b, after]) {
          if (now.result !== 'playing') continue;
          // Those that lie there, and one more in some places where one could be: beside Edda, and anywhere else.
          const edda = now.units.find(({ kind }) => kind === 'edda');
          const free = now.terrain.map((_, i) => cellOf(now, i)).filter((cell) => ['floor', 'brine'].includes(terrain(now, cell)) && !unitAt(now, cell) && !blockAt(now, cell));
          const places = [...(edda ? targets(now, { ...edda, attacks: ['keg'] }, 'keg') : []), ...[0, 1, 2, 3].map(() => random.pick(free))];
          for (const board of [now, ...places.map(({ x, y }): Battle => ({ ...now, nextId: now.nextId + 1, props: [...now.props, { id: now.nextId, kind: 'barrel', x, y, lit: false }] }))]) {
            boards += 1;
            for (const { id, kind } of board === now ? board.props : board.props.slice(-1)) {
              if (kind !== 'barrel') continue;
              const lot = lotOf(board, id)!;
              const said = lot.what === 'jams' && lot.spare ? 'spare' : lot.what;
              found.set(said, (found.get(said) ?? 0) + 1);
              const told = JSON.stringify([level, seed, board.turn, lot, board.props.find((prop) => prop.id === id), ends(board, id), ends(without(board, id))]);
              const [real, other] = [ends(board, id), ends(without(board, id))];
              const early = real.off >= 0 && real.off < real.runs;
              // Without this one the drill would have gone on: then it is said, with what it costs.
              if (real.jammed && !other.jammed && !early) expect(said, told).toBe('jams');
              // One with next to no health left dies of it instead.
              if (said === 'jams') expect((real.jammed || real.left === 0) && real.off > real.runs && real.runs >= 0, told).toBe(true);
              // It is never kept back that the explosion is the end of it. A fire it leaves behind for a walk that ends there is another matter.
              const last = real.events.filter((event) => event.t === 'hurt' && event.id === find(board, 'auger').id).at(-1);
              if (real.left === 0 && other.left > 0 && real.off >= 0 && last?.t === 'hurt' && last.cause === 'explosion') expect(['jams', 'spare', 'near'], told).toContain(said);
              if (said === 'aside') expect(real.jammed && !other.jammed, told).toBe(false);
              if (said === 'spare') expect(real.jammed && other.jammed, told).toBe(true);
              if ((lot.what === 'jams' || lot.what === 'near') && other.left > real.left) expect(lot.loss, told).toBe(other.left - real.left);
              if (lot.what === 'struck' || lot.what === 'drowned') {
                expect(early, told).toBe(true);
                const by = lot.what === 'struck' ? lot.by.id : find(board, 'auger').id;
                expect(real.events.slice(0, real.off).filter((event) => event.t === 'attack').at(-1), told).toMatchObject({ id: by });
              }
              if (early) expect(['struck', 'drowned', 'near', 'aside'], told).toContain(said);
            }
          }
        }
        if (after.result !== 'playing') break;
        b = run(after, END).battle;
      }
    }
    expect(boards).toBeGreaterThan(300);
    for (const what of ['jams', 'near', 'aside', 'drowned']) expect(found.get(what) ?? 0, what).toBeGreaterThan(0);
  }, 120_000);

  /** It stands at the top and drills down. */
  const rig = (row: string, change: (b: Battle) => void = () => {}): Battle => {
    const b = declare(scene(['.......', '..A....', '.......', '.......', row, '.......', 'M.....J']), 'auger', 'bore', { dir: 2 });
    change(b);
    return b;
  };
  const says = (b: Battle): string => lotText(lotOf(b, b.props.filter(({ kind }) => kind === 'barrel').at(-1)!.id)!);

  it('says that the drill jams on it, and what that costs', () => {
    const b = rig('..o....');
    expect(says(b)).toBe(`When this turn ends, the drill jams on it: −${44 - find(run(b, END).battle, 'auger').hp}`);
    expect(find(run(b, END).battle, 'auger').stuck).toBe(2);
    // The second one goes off as well, but it is not what jams it.
    expect(says(rig('..oo...'))).toMatch(/^The drill jams without it as well\. This one adds −\d$/);
  });

  it('names whose blow comes first, and only where the drill would get to it otherwise', () => {
    const pinched = (row: string) => rig(row, (b) => { declare(b, 'shuck', 'pinch', { dir: 3 }); b.units.sort((one) => (one.kind === 'shuck' ? -1 : 1)); });
    expect(says(pinched('..os...'))).toBe('Shuck sets it off first. Stop that blow');
    expect(says(pinched('....os.'))).toBe('The drill does not get to it this turn');
    const own = rig('..o....', (b) => { find(b, 'auger').intents.unshift({ attack: 'spoil', aim: { dx: 0, dy: 3 } }); });
    expect(says(own)).toBe('Number Nine sets it off first, with its brine');
  });

  it('says that it is not in the way: beside the lane, behind somebody, or when nothing drills this turn', () => {
    for (const b of [rig('.....o.'), rig('..o....', (one) => { find(one, 'mara').x = 2; find(one, 'mara').y = 3; }), rig('..o....', (one) => { find(one, 'auger').intents = []; })]) expect(says(b)).toBe('The drill does not get to it this turn');
  });

  it('is said before it is put down, and when one that stands there is tapped', () => {
    const b = rig('...D...');
    const preview = foretell(b, { do: 'attack', id: find(b, 'edda').id, attack: 'keg', at: { x: 4, y: 4 } });
    expect(preview.text).toBe('the drill does not get to it this turn');
    const there = rig('..o....');
    expect(about(there, { x: 2, y: 4 })!.text).toMatch(/^Blows up when it is hit: 2 damage all around, and fire\. When this turn ends, the drill jams on it: −\d\. It stops shots\.$/);
  });

  it('is nothing where it is not on the board', () => {
    expect(lotOf(scene(['M.o', '..s']), 1)).toBeNull();
    const b = rig('..o....');
    b.units = b.units.filter(({ kind }) => kind !== 'auger');
    expect(about(b, { x: 2, y: 4 })!.text).toBe('Blows up when it is hit: 2 damage all around, and fire. It stops shots.');
  });
});
