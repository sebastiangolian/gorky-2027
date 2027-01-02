import { beforeAll, describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { foretell, halvedInHand } from '../src/foretell';
import { allowed, createFoe, run } from '../src/game/battle';
import { attackOf, isLit, reachable, targets, terrain, unitAt, unitById } from '../src/game/board';
import { crewFor, UPGRADES } from '../src/game/campaign';
import { blowsOn } from '../src/game/falls';
import type { Kind } from '../src/game/kinds';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import type { Battle, Command } from '../src/game/state';
import { hunted, LESSONS } from '../src/lessons';
import { playTurn } from './bot';
import { declare, find, scene } from './helpers';
import { table, type Inside } from './table';
import { BattleView } from '../src/render/view';
import { typical } from './typical';

const END: Command = { do: 'end' };
/** Boards as they come up when somebody plays, at the start of a turn and in the middle of it. */
const boards: Battle[] = [];
beforeAll(() => {
  for (const [i, mission] of ALL_MISSIONS.entries()) {
    const level = i % 2 === 0 ? 'steady' : 'grim';
    let b = createBattle(mission, crewFor(typical(mission, level), mission), i * 7 + 3, level);
    const random = new Random(i + 1);
    for (let turn = 0; turn < 5 && b.result === 'playing'; turn++) {
      boards.push(b);
      const [one] = b.units.filter(({ side }) => side === 'crew');
      const far = reachable(b, one!).filter(({ path }) => path.length > 0).at(-1);
      if (far) boards.push(run(b, { do: 'move', id: one!.id, to: { x: far.x, y: far.y } }).battle);
      b = run(playTurn(b, { care: 0.3, random }), END).battle;
    }
  }
// A busy computer takes longer than the ten seconds that there are for this by default.
}, 60_000);
const crewOf = (b: Battle) => b.units.filter(({ side }) => side === 'crew');
/** Everything somebody could aim at, one for each direction or cell that does something else. */
const blows = (b: Battle): Extract<Command, { do: 'attack' }>[] => crewOf(b).filter(({ acted }) => !acted).flatMap((unit) => unit.attacks.flatMap((attack) =>
  targets(b, unit, attack).filter((cell) => unitAt(b, cell) && unitAt(b, cell) !== unit).map(({ x, y }) => ({ do: 'attack' as const, id: unit.id, attack, at: { x, y } })))).filter((command) => allowed(b, command));

describe('the red cross on a blue cell', () => {
  /** A Gaff that goes after somebody, in a place where it could stand. */
  const chased = (b: Battle, random: Random): Battle | null => {
    const free = b.terrain.map((_, i) => ({ x: i % b.w, y: Math.floor(i / b.w) })).filter((cell) => terrain(b, cell) === 'floor' && !unitAt(b, cell) && !b.props.some(({ x, y }) => x === cell.x && y === cell.y));
    const prey = crewOf(b).filter(({ moved }) => !moved);
    if (free.length === 0 || prey.length === 0) return null;
    const now = structuredClone(b);
    const foe = createFoe(now, 'gaff', random.pick(free));
    foe.intents = [{ attack: 'quill', aim: { who: random.pick(prey).id } }];
    // Some strike before the others and some after them.
    now.units.splice(random.int(0, now.units.length), 0, foe);
    return now;
  };

  it('is there exactly where the creature still hits, whatever else happens before the turn is over, on many boards', () => {
    const random = new Random(5);
    let [crosses, safe, opened] = [0, 0, 0];
    for (const board of boards) {
      const b = chased(board, random);
      if (!b) continue;
      const gaff = b.units.find(({ kind, intents }) => kind === 'gaff' && intents.length > 0)!;
      const { aim } = gaff.intents[0]!;
      const prey = unitById(b, 'who' in aim ? aim.who : -1)!;
      // With two of them one could not tell whose quill it was.
      if (b.units.some((one) => one !== gaff && one.intents.some(({ attack }) => attack === 'quill'))) continue;
      const cells = reachable(b, prey).filter(({ path }) => path.length > 0);
      const marked = hunted(b, prey, cells);
      for (const cell of cells) {
        const { battle: there } = run(b, { do: 'move', id: prey.id, to: { x: cell.x, y: cell.y } });
        const { events } = run(there, END);
        // Of everything that costs them something, what comes from a quill.
        const hit = blowsOn(there, events, prey.id).some(({ with: attack }) => attack === 'quill');
        if (hit) expect(marked, JSON.stringify([cell, there.units])).toContain(cell);
        if (marked.includes(cell)) crosses += 1;
        else {
          safe += 1;
          expect(hit).toBe(false);
        }
        // Somebody stands in the way until the creature strikes, and then no more.
        const still = run({ ...there, units: there.units.map((one) => (one.id === gaff.id || one.side === 'crew' ? one : { ...one, intents: [] })) }, END).events;
        if (hit && !blowsOn(there, still, prey.id).some(({ with: attack }) => attack === 'quill')) opened += 1;
      }
    }
    expect(Math.min(crosses, safe)).toBeGreaterThan(300);
    // That is what went wrong, so it has to be among them.
    expect(opened).toBeGreaterThan(0);
  });

  /** Mission 13 on Grim, turn 6: a Burr beside a Murk that stands between the Gaff and Mara. */
  const sixth = (): Battle => {
    const mission = missionById('ebb')!;
    const b = createBattle(mission, crewFor(typical(mission, 'grim'), mission), 1, 'grim');
    b.props = b.props.filter(({ kind }) => kind !== 'crate');
    const foe = (kind: 'murk' | 'burr' | 'gaff', x: number, y: number) => b.units[b.units.push(createFoe(b, kind, { x, y })) - 1]!;
    b.units = b.units.filter(({ side }) => side === 'crew');
    Object.assign(find(b, 'mara'), { x: 4, y: 8 });
    Object.assign(find(b, 'rook'), { x: 3, y: 0 });
    Object.assign(find(b, 'juno'), { x: 5, y: 0 });
    Object.assign(find(b, 'edda'), { x: 4, y: 0 });
    foe('murk', 4, 7).hp = 3;
    foe('burr', 3, 7);
    foe('gaff', 5, 8);
    declare(b, 'burr', 'burst', { dir: 0 });
    declare(b, 'gaff', 'quill', { who: find(b, 'mara').id });
    return b;
  };

  it('is on the cell where a player trusted that there was none: the blast takes away whoever stood in between', () => {
    const b = sixth();
    const mara = find(b, 'mara');
    const { battle: there } = run(b, { do: 'move', id: mara.id, to: { x: 2, y: 7 } });
    expect(blowsOn(there, run(there, END).events, mara.id).map(({ with: attack }) => attack)).toEqual(['burst', 'quill']);
    expect(hunted(b, mara, [{ x: 2, y: 7 }])).toHaveLength(1);
  });

  it('is explained when it is on the board for the first time, and by a tap on such a cell with somebody who cannot go there', () => {
    const b = sixth();
    const play = table(b, 'rook');
    play.options.learned.push(...LESSONS.map(({ id }) => id).filter((id) => id !== 'cross'));
    play.options.met.push('murk', 'burr', 'gaff');
    play.explain();
    // Nobody sees one yet.
    expect(play.lesson).toBeNull();
    play.point({ x: 2, y: 7 }, null);
    expect(play.shown.hint).toMatchObject({ title: 'Red cross.', text: 'Mara cannot hide here: the Gaff still hits.' });
    play.select(find(b, 'mara').id);
    expect([...(play.marks.hunted ?? [])]).toContain(7 * b.w + 2);
    expect(play.shown.hint!.text).toContain('The red cross on a blue cell');
    expect(play.options.learned).toContain('cross');
    // It is said in the question about a dare as well.
    b.dare = { id: 'x', kind: 'hurt', n: 0, pays: 1, count: 0, state: 'open' };
    expect(play.describe({ do: 'move', id: find(b, 'mara').id, to: { x: 2, y: 7 } }).text).toBe('Mara cannot hide here: the Gaff still hits. Walk there anyway?');
  });
});

describe('what is shown while an attack is aimed, on many boards', () => {
  const aimed = (b: Battle, command: Extract<Command, { do: 'attack' }>): Inside => {
    const play = table(b, unitById(b, command.id)!.kind as Kind) as Inside;
    Object.assign(play, { selected: command.id, attack: command.attack, pending: command });
    play.refresh();
    play.update(0);
    return play;
  };
  /** Every third blow, beginning with this one. */
  const some = (from = 0): { b: Battle; command: Extract<Command, { do: 'attack' }> }[] => boards.filter((_, i) => i % 2 === 0).flatMap((b, i) => blows(b).filter((_, n) => (n + i) % 3 === from).map((command) => ({ b, command })));

  it('a green skull is on every creature that will not live through the end of the turn, and on no other', () => {
    let [stay, finish, rescued] = [0, 0, 0];
    // A creature that an order keeps from dying is rare: four times among these blows.
    for (const { b, command } of some(2)) {
      const { battle: after } = run(b, command);
      if (after.result !== 'playing') continue;
      const { battle: then } = run(after, END);
      const { forecast } = aimed(b, command);
      const before = run(b, END).battle;
      for (const foe of b.units.filter(({ side }) => side === 'foe')) {
        // One that blows itself up is no news.
        if (foe.intents.some(({ attack }) => attackOf(foe, attack).last)) continue;
        const now = forecast.get(foe.id);
        const said = now?.soon === true || now?.leaves === true || (now?.threat === true && now.dies);
        const later = unitById(after, foe.id);
        const falls = later !== undefined && !unitById(then, foe.id);
        expect(said, JSON.stringify([command, foe, now])).toBe(falls);
        if (falls && now!.soon) finish += 1;
        else if (falls) stay += 1;
        else if (later && !unitById(before, foe.id)) rescued += 1;
      }
    }
    expect(stay).toBeGreaterThan(20);
    expect(finish).toBeGreaterThan(5);
    expect(rescued).toBeGreaterThan(0);
  });

  it('the words say it as well of whoever is hit or thrown', () => {
    let burns = 0;
    for (const { b, command } of some()) {
      const { battle: after, events } = run(b, command);
      if (after.result !== 'playing') continue;
      const { battle: then } = run(after, END);
      const doomed = b.units.filter((foe) => foe.side === 'foe' && !foe.intents.some(({ attack }) => attackOf(foe, attack).last) && unitById(after, foe.id) && !unitById(then, foe.id) && !run(after, END).events.some((event) => event.t === 'leave' && event.id === foe.id)
        && events.some((event) => (event.t === 'hurt' || event.t === 'push') && event.id === foe.id));
      const { parts, text } = foretell(b, command);
      // The colour of what hurts the crew is a mark, not a text.
      expect(text).not.toContain('&lt;');
      const said = parts.reduce((sum, part) => sum + (!part.includes('class="harm"') && /(and will|strikes first, then) (burn|drown|fall)/.test(part) ? Number(part.match(/×(\d+)/)?.[1] ?? 1) : 0), 0);
      expect(said, JSON.stringify([command, parts])).toBe(doomed.length);
      burns += parts.filter((part) => /will burn|then burns/.test(part)).length;
    }
    expect(burns).toBeGreaterThan(0);
  });

  it('½ stands on whom the dark really spares half of it, and on nobody else', () => {
    let [half, whole] = [0, 0];
    for (const { b, command } of some()) {
      const bright = structuredClone(b);
      bright.glows = b.terrain.map((_, i) => ({ x: i % b.w, y: Math.floor(i / b.w), turns: 9 }));
      const [dim, lit] = [b, bright].map((one) => run(one, command).battle) as [Battle, Battle];
      // Whoever dies in the light only may take others along.
      if (dim.units.map(({ id }) => id).join() !== lit.units.map(({ id }) => id).join()) continue;
      const { signs } = aimed(b, command);
      for (const { id } of dim.units.filter((one) => one.side === 'foe' && unitById(b, one.id))) {
        const spared = unitById(dim, id)!.hp > (unitById(lit, id)?.hp ?? 0);
        expect(signs.half.has(id), JSON.stringify([command, unitById(b, id)])).toBe(spared);
        if (spared) half += 1;
        else if (unitById(dim, id)!.hp < unitById(b, id)!.hp) whole += 1;
      }
    }
    expect(Math.min(half, whole)).toBeGreaterThan(5);
  });
});

describe('½ on the creature in the dark', () => {
  const night = (): Inside => {
    const b = scene(['.......', '.D....s', '.......', '......s']);
    Object.assign(find(b, 'shuck'), { x: 4 });
    return table(b, 'edda');
  };
  const half = (play: Inside): number => { play.update(0); return play.signs.half.size; };

  it('is not there with a weight in hand, which breaks the crust, nor when it is aimed', () => {
    const play = night();
    const foe = find(play.battle, 'shuck');
    play.choose('weight');
    expect(half(play)).toBe(0);
    play.point(foe, null);
    expect(play.shown.hint!.text).toContain('Shuck −2');
    expect(half(play)).toBe(0);
    // Without an attack in hand it says that it stands in the dark.
    play.settle();
    play.looked = foe.id;
    play.refresh();
    expect(half(play)).toBe(1);
  });

  it('is there for an attack that is halved', () => {
    const b = scene(['.......', '.M....s', '.......']);
    const play = table(b, 'mara');
    play.choose('harpoon');
    expect(half(play)).toBe(find(b, 'shuck').x - find(b, 'mara').x <= 5 ? 1 : 0);
  });
});

describe('a creature of a kind that nobody has told about', () => {
  const night = (): Inside => {
    const play = table(scene(['..s....', '..M....', '.......', '.t..d.s']), 'mara');
    play.options.learned.push(...LESSONS.map(({ id }) => id));
    return play;
  };
  const strange = (play: Inside): string[] => { play.update(0); return play.battle.units.filter(({ id }) => play.signs.strange.has(id)).map(({ kind }) => kind).sort(); };

  it('has a sign until it is introduced or looked at', () => {
    const play = night();
    expect(strange(play)).toEqual(['drudge', 'shuck', 'shuck', 'tender']);
    // One is introduced in a turn. The others keep theirs.
    play.explain();
    expect(strange(play)).toEqual(['drudge', 'tender']);
    play.point(find(play.battle, 'tender'), null);
    expect(strange(play)).toEqual(['drudge']);
  });

  it('is not struck by two quick taps, which may be a wish to know what it is', () => {
    const play = night();
    const foe = find(play.battle, 'shuck');
    play.point(foe, null);
    expect(play.pending).toMatchObject({ do: 'attack' });
    expect(play.shown.more).toBe('new');
    play.point(foe, null);
    expect(play.log).toEqual([]);
    // Everything about it, also in reach. The tap after that aims again, and only the one after strikes.
    play.tell();
    expect(play.shown.hint).toMatchObject({ title: 'Shuck, 3 of 3 health.' });
    expect([play.pending, play.shown.more]).toEqual([null, null]);
    expect(strange(play)).toEqual(['drudge', 'tender']);
    play.point(foe, null);
    expect(play.log).toEqual([]);
    expect(play.shown.more).toBe('known');
    play.point(foe, null);
    expect(play.log).toEqual(['attack']);
  });
});

it('whatever is said, the attack that is aimed has a frame on every creature it can hit, however near', () => {
  const play = table(scene(['.......', '..sRs..', '...s...', '.......', '...s...']), 'rook');
  play.choose('rivet');
  expect([...(play.marks.prey ?? [])].sort((one, two) => one - two)).toEqual([9, 11, 17]);
});

describe('the red cross where two Gaffs are about', () => {
  // One Gaff goes after Rook and the other after Mara, and the cell between that one and Mara has to count for Rook as well.
  const both = () => {
    const b = scene(['.......', 'g.....M', '.......', '....R..', '.......', '......g']);
    const [one, two] = b.units.filter(({ kind }) => kind === 'gaff');
    const [mara, rook] = [find(b, 'mara'), find(b, 'rook')];
    Object.assign(one!, { x: 2, y: 1 });
    b.terrain[4 * 7 + 5] = 'wall';
    one!.intents = [{ attack: 'quill', aim: { who: mara.id } }];
    two!.intents = [{ attack: 'quill', aim: { who: rook.id } }];
    return { b, rook };
  };

  it('is on every cell where a quill of either would hit whoever is hunted', () => {
    const { b, rook } = both();
    const cells = reachable(b, rook).filter(({ path }) => path.length > 0);
    const marked = hunted(b, rook, cells);
    expect(marked.length).toBeGreaterThan(0);
    const hit = cells.filter((cell) => {
      const there = run(b, { do: 'move', id: rook.id, to: { x: cell.x, y: cell.y } }).battle;
      return blowsOn(there, run(there, END).events, rook.id).some(({ with: attack }) => attack === 'quill');
    });
    expect(hit.filter((cell) => !marked.includes(cell)).map(({ x, y }) => `${x},${y}`), 'cells without a cross where a Gaff hits Rook').toEqual([]);
  });

  it('is not there at all for somebody whom nobody hunts', () => {
    const { b, rook } = both();
    for (const unit of b.units) if (unit.kind === 'gaff') unit.intents = unit.intents.filter(({ aim }) => !('who' in aim && aim.who === rook.id));
    expect(hunted(b, rook, reachable(b, rook))).toEqual([]);
  });
});

describe('½ for an attack that is only in hand', () => {
  const upgraded = (b: Battle, who: 'rook' | 'hessel', id: string): Battle => {
    const [attack, change] = UPGRADES.find((one) => one.id === id)!.mod!;
    find(b, who).mods = { [attack]: change };
    return b;
  };

  for (const [who, upgrade, attack, letter] of [['rook', 'rook-rivet', 'rivet', 'R'], ['hessel', 'hessel-oil', 'oil', 'H']] as const) it(`is not there with ${upgrade}, which lights what it hits`, () => {
    const b = upgraded(scene(['.......', `.${letter}..s..`, '.......']), who, upgrade);
    const foe = find(b, 'shuck');
    expect(isLit(b, foe)).toBe(false);
    const { battle: after } = run(b, { do: 'attack', id: find(b, who).id, attack, at: foe });
    expect(foe.hp - (unitById(after, foe.id)?.hp ?? 0)).toBe(attackOf(find(b, who), attack).damage);
    const play = table(b, who);
    play.options.met.push('shuck');
    play.choose(attack);
    play.update(0);
    expect(play.signs.half.size).toBe(0);
  });

  it('is there where fire cannot burn', () => {
    const b = upgraded(scene(['.......', '.R..s..', '.......']), 'rook', 'rook-rivet');
    b.terrain[7 + 4] = 'brine';
    const play = table(b, 'rook');
    play.options.met.push('shuck');
    play.choose('rivet');
    play.update(0);
    expect([...play.signs.half]).toEqual([find(b, 'shuck').id]);
  });

  it('is on just those whom the blow really costs half, on many boards, with everything bought', () => {
    let [right, wrong] = [0, 0];
    for (const before of boards) {
      const b = structuredClone(before);
      for (const unit of crewOf(b)) unit.mods = Object.fromEntries(UPGRADES.flatMap(({ who, mod }) => (who === unit.kind && mod ? [mod] : [])));
      for (const unit of crewOf(b).filter(({ acted }) => !acted)) for (const attack of unit.attacks) {
        if (unit.charges[attack] === 0) continue;
        const cells = targets(b, unit, attack);
        const signs = halvedInHand(b, unit, attack, cells);
        for (const cell of cells) {
          const foe = unitAt(b, cell);
          if (foe?.side !== 'foe' || isLit(b, foe)) continue;
          const first = run(b, { do: 'attack', id: unit.id, attack, at: { x: cell.x, y: cell.y } }).events.find((event) => event.t === 'hurt' && event.id === foe.id);
          const half = first?.t === 'hurt' && first.dark === true;
          if (signs.has(foe.id) && !half) wrong += 1;
          if (signs.has(foe.id)) right += 1;
          // One that fills several cells has the sign only if it is so however it is aimed at.
          if (foe.size === 1) expect(signs.has(foe.id), `${attack} on ${foe.kind}`).toBe(half);
        }
      }
    }
    expect(wrong).toBe(0);
    expect(right).toBeGreaterThan(50);
  });
});

describe('a cell that a creature may hide, on a small screen', () => {
  const CELL = 27;
  /** Is there room for a finger on a cell of which this much is drawn over by a creature? */
  const room = (drawn: (x: number, y: number) => boolean): boolean => BattleView.prototype.fair.call({
    screen: ({ x, y }: { x: number; y: number }) => ({ x: x * CELL, y: y * CELL }),
    stage: { pick: (x: number, y: number) => ({ x: Math.round(x / CELL), y: Math.round(y / CELL) }) },
    drawnAt: (x: number, y: number) => (drawn(x / CELL - 1.5, y / CELL - 1.5) ? { side: 'foe' } : null),
  } as unknown as BattleView, { x: 2, y: 2 });
  /** With a creature over so much of it from the top. */
  const fair = (covered: number): boolean => room((_, y) => y < covered);

  it('is free for a finger when nothing is drawn over it, or only a little', () => {
    expect(fair(0)).toBe(true);
    expect(fair(0.15)).toBe(true);
  });

  it('is hidden when a creature covers most of it', () => {
    expect(fair(0.6)).toBe(false);
    expect(fair(1)).toBe(false);
  });

  it('is hidden when what is left is much, but too thin anywhere for a finger', () => {
    // Three quarters of the ground are free, in strips of six pixels.
    expect(room((x) => Math.floor((x * CELL) / 2) % 4 === 3)).toBe(false);
  });
});
