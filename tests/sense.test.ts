import { describe, expect, it } from 'vitest';
import { foretell } from '../src/foretell';
import { meaning } from '../src/game/advice';
import { dusk, nightfall, run } from '../src/game/battle';
import { goalLamps, terrain, unitById, wardOf } from '../src/game/board';
import { crewFor } from '../src/game/campaign';
import { missionById } from '../src/game/missions';
import { notebook } from '../src/game/sense';
import { createBattle } from '../src/game/setup';
import type { Battle, Command } from '../src/game/state';
import { atOnce, goodMove, type Idea } from '../src/game/thinker';
import { saying } from '../src/idea';
import { declare, find, scene } from './helpers';
import { typical } from './typical';

const shown = (b: Battle): Idea | null => atOnce(goodMove(b));
const after = (b: Battle, does: readonly Command[]): Battle => does.reduce((now, command) => run(now, command).battle, b);
/** They have nothing left to do. */
const done = (b: Battle, ...kinds: Parameters<typeof find>[1][]): Battle => {
  for (const kind of kinds) Object.assign(find(b, kind), { moved: true, acted: true });
  return b;
};
/** Everything that is shown until nothing better is left, or it is over. */
const all = (b: Battle): { battle: Battle; does: Command[] } => {
  let battle = b;
  const does: Command[] = [];
  for (let idea = shown(b); idea && battle.result === 'playing' && does.length < 20; idea = shown(battle)) {
    battle = after(battle, idea.does);
    does.push(...idea.does);
  }
  return { battle, does };
};

describe('what is shown does not work against the mission', () => {
  it('no blow that does nothing, in whole games', () => {
    for (const [id, seed] of [['tide', 100], ['ebb', 101], ['patience', 7000], ['wake', 100], ['boy', 100], ['rope', 101]] as const) {
      const mission = missionById(id)!;
      let b = createBattle(mission, crewFor(typical(mission, 'steady'), mission), seed, 'steady');
      while (b.result === 'playing' && b.turn <= 6) {
        for (let idea = atOnce(goodMove(b, meaning(id))); idea && b.result === 'playing'; idea = atOnce(goodMove(b, meaning(id)))) {
          for (const command of idea.does) {
            if (command.do === 'attack') expect(foretell(b, command).text, `${id} turn ${b.turn}: ${JSON.stringify(idea)}`).not.toContain('nobody is hit');
            b = run(b, command).battle;
          }
        }
        if (b.result === 'playing') b = run(b, { do: 'end' }).battle;
      }
    }
  }, 60_000);

  it('everybody goes when all of them can be on the way out in this turn, whoever stands in the way of another', () => {
    // Rook is there already, on the only cell that Mara can still get to.
    const b = scene(['#R.EE#', '#E##.#', '#E##.#', '#..#J#', '#M.#s#'].map((row) => row.replace('R.', 'EE')), { goal: { kind: 'exit' } });
    const [mara, juno] = [find(b, 'mara'), find(b, 'juno')];
    const { battle, does } = all(b);
    expect(battle.result).toBe('won');
    expect(battle.turn).toBe(1);
    expect(does.every((command) => command.do === 'move')).toBe(true);
    expect(new Set(does.flatMap((command) => ('id' in command ? [command.id] : [])))).toEqual(new Set([mara.id, juno.id]));
    expect(saying(b, shown(b)!.does)).toBe('I go first. All of us can be there this turn.');
  });

  it('nobody leaves the way out to beat a creature that does no harm', () => {
    const b = done(scene(['#EEEE#', '......', 's.....', '......', '......', '......', '......', '.....M', 'R.....'], { goal: { kind: 'exit' }, waves: { 9: ['shuck'] } }), 'mara', 'rook');
    const mara = find(b, 'mara');
    Object.assign(mara, { x: 1, y: 0, moved: false, acted: false });
    const idea = shown(b);
    expect(terrain(after(b, idea?.does ?? []), unitById(after(b, idea?.does ?? []), mara.id)!), JSON.stringify(idea)).toBe('exit');
  });

  it('the last chest on the way is opened, and not passed by', () => {
    const b = scene(['#EE#', '....', '....', '....', '$M..', '....', '..R.', '....'], { goal: { kind: 'exit' }, waves: { 9: ['shuck'] } });
    done(b, 'rook');
    expect(after(b, shown(b)!.does).crates).toBe(1);
  });

  it('nobody is sent into the fire for a creature that can be struck from elsewhere', () => {
    const b = scene(['#EE###', '.....M', '......', '....s.', '......'], { goal: { kind: 'exit' }, waves: { 9: ['shuck'] } });
    const mara = find(b, 'mara');
    // It burns on the way out and beside it, and nowhere else.
    for (const x of [0, 1, 2, 3]) b.fire[b.w + x] = 2;
    const then = all(b).battle;
    const { x, y } = unitById(then, mara.id)!;
    expect(then.fire[y * b.w + x]).toBe(0);
  });

  it('two of them end it together, although each alone would rather do something else', () => {
    // Juno alone finds nothing better for Mara than two shucks at once.
    const b = scene(['....M.', 'L.....', '......', '......', 'Jd.ss.'], { goal: { kind: 'hunt', foe: 'drudge' } });
    find(b, 'drudge').hp = 4;
    const { battle } = all(b);
    expect(battle.result).toBe('won');
    expect(battle.turn).toBe(1);
  });

  it('nobody strikes a friend to end it together a turn earlier', () => {
    const b = scene(['......', '....M.', 'H.J.d.', '......'], { goal: { kind: 'hunt', foe: 'drudge' } });
    find(b, 'drudge').hp = 4;
    const mirror: Command = { do: 'attack', id: find(b, 'hessel').id, attack: 'mirror', at: { x: 1, y: 2 } };
    const hook: Command = { do: 'attack', id: find(b, 'mara').id, attack: 'hook', at: { x: 4, y: 2 } };
    // The premise: the beam goes through Juno, and both together win.
    expect(find(after(b, [mirror]), 'juno').hp).toBeLessThan(find(b, 'juno').hp);
    expect(after(b, [mirror, hook]).result).toBe('won');
    const book = notebook(b);
    for (const blow of [mirror, hook]) book.write({ id: (blow as Extract<Command, { do: 'attack' }>).id, does: [blow], after: after(b, [blow]), score: 0 });
    expect(atOnce(book.finish())).toBeNull();
  });

  it('a barrel that is blown up is what is hit', () => {
    const b = scene(['M.o...', '......']);
    const blow: Command = { do: 'attack', id: find(b, 'mara').id, attack: 'harpoon', at: { x: 2, y: 0 } };
    expect(foretell(b, blow as Extract<Command, { do: 'attack' }>).text).toBe('only the barrel blows up');
  });

  it('the last blow of all does not hit a friend if there is another', () => {
    const mission = missionById('landfall')!;
    let b = createBattle(mission, crewFor(typical(mission, 'steady'), mission), 7002, 'steady');
    const people = b.units.filter(({ side }) => side === 'crew');
    while (b.result === 'playing' && b.turn <= 9) {
      b = all(b).battle;
      if (b.result === 'playing') b = run(b, { do: 'end' }).battle;
    }
    expect(b.result).toBe('won');
    expect(people.map(({ id }) => unitById(b, id)?.hp)).toEqual(people.map(({ hp }) => hp));
  });

  it('a creature that falls anyway is left alone while somebody else is about to be hurt', () => {
    // The shuck beside Rook burns, and it does not strike. The other one is about to pinch Juno, who cannot do anything.
    const b = scene(['s..R..s', '......J'], {});
    const [burning, other] = b.units.filter(({ side }) => side === 'foe');
    burning!.hp = 1;
    b.fire[0] = 2;
    other!.intents = [{ attack: 'pinch', aim: { dir: 2 } }];
    done(b, 'juno');
    find(b, 'rook').moved = true;
    expect(dusk(b).units.some(({ id }) => id === burning!.id)).toBe(false);
    const idea = shown(b)!;
    expect(unitById(after(b, idea.does), burning!.id)?.hp, JSON.stringify(idea)).toBe(1);
  });

  it('what is guarded is saved by two of them where one alone cannot do it', () => {
    const b = declare(scene(['......', '..MhW.', '...J..'], { ward: 'bell' }), 'hullback', 'pinch', { dir: 1 });
    wardOf(b)!.hp = 2;
    // Both of them have to strike before it is gone.
    find(b, 'hullback').hp = 4;
    expect(dusk(b).result).toBe('lost');
    const blows = ([['mara', 'hook'], ['juno', 'knife']] as const).map(([kind, attack]): Command => ({ do: 'attack', id: find(b, kind).id, attack, at: { x: 3, y: 1 } }));
    for (const blow of blows) expect(dusk(after(b, [blow])).result).toBe('lost');
    const book = notebook(b);
    const write = (blow: Command): void => book.write({ id: (blow as Extract<Command, { do: 'attack' }>).id, does: [blow], after: after(b, [blow]), score: 0 });
    write(blows[0]!);
    expect(atOnce(book.finish())).toBeNull();
    write(blows[1]!);
    expect(blows).toContainEqual(atOnce(book.finish())!.does[0]);
    expect(dusk(all(b).battle).result).toBe('playing');
  });

  it('a lamp of our own is not taken for one of those that have to burn', () => {
    const b = scene(['R.....', '......', '......', '.....l', '.s...l'], { goal: { kind: 'lamps' }, waves: { 9: ['shuck'] } });
    const { does } = shown(b)!;
    expect(does.at(-1), JSON.stringify(does)).toMatchObject({ do: 'attack', attack: 'rivet' });
  });
});

describe('the reason, where nobody could see it', () => {
  it('a lamp that takes a shot for somebody', () => {
    const b = declare(scene(['g......', '.......', '.......', '...R..M']), 'gaff', 'quill', { dir: 1 });
    const [gaff, mara, rook] = [find(b, 'gaff'), find(b, 'mara'), find(b, 'rook')];
    Object.assign(gaff, { x: 2, y: 3, intents: [{ attack: 'quill', aim: { who: mara.id } }] });
    Object.assign(rook, { x: 4, y: 2 });
    const does: Command[] = [{ do: 'move', id: rook.id, to: { x: 5, y: 2 } }, { do: 'attack', id: rook.id, attack: 'worklamp', at: { x: 5, y: 3 } }];
    expect(nightfall(b).events.some((event) => event.t === 'hurt' && event.id === mara.id)).toBe(true);
    expect(nightfall(after(b, does)).events.some((event) => event.t === 'hurt' && event.id === mara.id)).toBe(false);
    expect(saying(b, does)).toBe('I walk over and put up a lamp. It shields Mara.');
    // Also at the second step, where the preview has only said that there will be a lamp.
    expect(saying(after(b, does.slice(0, 1)), does.slice(1))).toBe('It shields Mara.');
  });

  it('a lamp is not given the credit for what the walk before it does', () => {
    const b = declare(scene(['g......', '.......', '.......', '...R..M']), 'gaff', 'quill', { dir: 1 });
    const [gaff, mara, rook] = [find(b, 'gaff'), find(b, 'mara'), find(b, 'rook')];
    Object.assign(gaff, { x: 2, y: 3, intents: [{ attack: 'quill', aim: { who: mara.id } }] });
    Object.assign(rook, { x: 4, y: 2 });
    // Rook is in the way of the shot by walking there; the lamp only takes it instead of him.
    const does: Command[] = [{ do: 'move', id: rook.id, to: { x: 4, y: 3 } }, { do: 'attack', id: rook.id, attack: 'worklamp', at: { x: 3, y: 3 } }];
    expect(nightfall(after(b, does.slice(0, 1))).events.some((event) => event.t === 'hurt' && event.id === mara.id)).toBe(false);
    expect(saying(b, does)).toBe('I walk over and put up a lamp. Mara loses nothing then.');
  });

  it('a lamp that keeps a ring shut, one that does nothing of the kind, and how many burn', () => {
    const b = scene(['R.....', '......'], {});
    const rook = find(b, 'rook');
    const does: Command[] = [{ do: 'move', id: rook.id, to: { x: 2, y: 0 } }, { do: 'attack', id: rook.id, attack: 'worklamp', at: { x: 3, y: 0 } }];
    expect(saying(b, does)).toBe('I walk over and put up a lamp. Blows count in full in its light.');
    expect(saying({ ...b, marks: [{ x: 3, y: 0, foe: 'shuck' }] }, does)).toBe('I walk over and put up a lamp. It keeps the ring shut.');
    const dark = scene(['R..l..', '.....l'], { goal: { kind: 'lamps' } });
    expect(saying(dark, [{ do: 'move', id: find(dark, 'rook').id, to: { x: 2, y: 0 } }, { do: 'kindle', id: find(dark, 'rook').id, lamp: goalLamps(dark)[0]!.id }])).toBe('I walk over and light the lamp. Lamps burning: 1 of 2.');
  });

  it('a creature that hits one of its own, drowns or does not heal, and by whose doing', () => {
    // The wall has kept the quill away from Juno. Where she goes, a shuck stands in between.
    const b = scene(['g#.J', '...', 's..', '...'].map((row) => row.padEnd(4, '.')));
    const juno = find(b, 'juno');
    juno.move = 9;
    find(b, 'gaff').intents = [{ attack: 'quill', aim: { who: juno.id } }];
    expect(saying(b, [{ do: 'move', id: juno.id, to: { x: 0, y: 3 } }])).toBe('If I stand here, Gaff hits one of its own.');
    // Mara makes way for a ram that then runs into the sea, although it is not aimed at her any more.
    const sea = declare(scene(['.......', 'h..M..~', '.......', 'J......']), 'hullback', 'ram', { dir: 1 });
    expect(saying(sea, [{ do: 'move', id: find(sea, 'mara').id, to: { x: 3, y: 2 } }])).toBe("I'll stand here. Nothing can hurt me this turn.");
    const dark = scene(['C......', '.......', '.......', '......M'], {});
    Object.assign(find(dark, 'choir'), { hp: 3 });
    find(dark, 'mara').move = 9;
    expect(saying(dark, [{ do: 'move', id: find(dark, 'mara').id, to: { x: 1, y: 1 } }])).toBe('In my light The Choir does not get well again.');
  });

  it('somebody who is pushed out of the way of a blow, and is not struck by a friend', () => {
    const b = declare(scene(['H......', '.......', 'w.J....', '.......', '.......', '.......']), 'wheeze', 'spit', { dir: 1 });
    const [hessel, juno] = [find(b, 'hessel'), find(b, 'juno')];
    const does: Command[] = [{ do: 'move', id: hessel.id, to: { x: 2, y: 1 } }, { do: 'attack', id: hessel.id, attack: 'foghorn', at: { x: 2, y: 2 } }];
    // The premise: she is thrown out of what is coming, and it costs her nothing.
    expect(dusk(b).units.find(({ id }) => id === juno.id)!.hp).toBeLessThan(juno.hp);
    expect(dusk(after(b, does)).units.find(({ id }) => id === juno.id)!.hp).toBe(juno.hp);
    expect(saying(b, does)).toContain('Juno ends up in a safe place');
  });

  it('counts what the blow itself costs a friend, and has an answer when she falls from it', () => {
    const b = scene(['H......', '..sMs..', '.......']);
    const [hessel, mara] = [find(b, 'hessel'), find(b, 'mara')];
    for (const foe of b.units.filter(({ side }) => side === 'foe')) Object.assign(foe, { hp: 1, intents: [{ attack: 'pinch', aim: { dir: foe.x < mara.x ? 1 : 3 } }] });
    const does: Command[] = [{ do: 'move', id: hessel.id, to: { x: 0, y: 1 } }, { do: 'attack', id: hessel.id, attack: 'mirror', at: { x: 1, y: 1 } }];
    const [now, then] = [dusk(b), after(b, does)].map((battle) => unitById(battle, mara.id)!.hp);
    // The premise: the beam hurts her too, but less than the creatures would have.
    expect([now! < then!, then! < mara.hp]).toEqual([true, true]);
    expect(saying(after(b, does.slice(0, 1)), does.slice(1))).not.toContain('loses nothing');
    mara.hp = 2;
    expect(saying(b, does)).toContain('Mara falls');
    expect(saying(b, does)).not.toContain('Mara loses');
  });

  it('is told in two short sentences at most', () => {
    const b = declare(scene(['.......', '.sM....', '.R.....']), 'shuck', 'pinch', { dir: 1 });
    const rook = find(b, 'rook');
    const does: Command[] = [{ do: 'attack', id: rook.id, attack: 'arc', at: { x: 1, y: 1 } }];
    expect(saying(b, does)).toBe('Mara loses nothing then.');
  });
});
