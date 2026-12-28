import { describe, expect, it } from 'vitest';
import { same, walk } from '../src/core/grid';
import { Random } from '../src/core/random';
import { foretell } from '../src/foretell';
import { ADVICE, meaning } from '../src/game/advice';
import { allowed, dusk, run } from '../src/game/battle';
import { goalLamps, unitById, wardOf } from '../src/game/board';
import { crewFor } from '../src/game/campaign';
import { DARES } from '../src/game/dares';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind } from '../src/game/kinds';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle, Command, Event } from '../src/game/state';
import { atOnce, goodMove, type Idea } from '../src/game/thinker';
import { saying } from '../src/idea';
import { LESSONS } from '../src/lessons';
import { obey, playBattle, playTurn } from './bot';
import { find, scene } from './helpers';
import { dared, typical } from './typical';

const shown = (b: Battle, heeds?: (b: Battle) => number): Idea | null => atOnce(goodMove(b, heeds));
const nameOf = (b: Battle, id: number): string => {
  const unit = unitById(b, id);
  return unit ? (unit.side === 'crew' ? CREW[unit.kind as CrewKind] : FOES[unit.kind as FoeKind]).name : WARDS[wardOf(b)!.kind].name;
};
const hpOf = (b: Battle, name: string): number => b.units.find((unit) => nameOf(b, unit.id) === name)?.hp ?? (wardOf(b) && WARDS[wardOf(b)!.kind].name === name ? wardOf(b)!.hp : 0);

/** Reads what is said and looks at what then happens: at the rules themselves, not at what the text was made from. Returns what is wrong. */
const lies = (b: Battle, does: readonly Command[]): string[] => {
  const text = saying(b, does);
  const wrong: string[] = [];
  const holds = (about: RegExp, check: (found: RegExpMatchArray) => boolean): void => {
    const found = text.match(about);
    if (found && !check(found)) wrong.push(text);
  };
  const [first, second] = does;
  const end = (now: Battle): { battle: Battle; events: Event[] } => run(now, { do: 'end' });
  if (first!.do === 'end') {
    const { battle: after } = end(b);
    const people = b.units.filter(({ side }) => side === 'crew');
    holds(/mission is won/, () => after.result === 'won');
    holds(/Nobody gets hurt/, () => people.every(({ id, hp }) => (unitById(after, id)?.hp ?? 0) >= hp));
    holds(/the end of: (.*)\./, ([, names]) => people.filter(({ id }) => !unitById(after, id)).every(({ id }) => names!.includes(nameOf(b, id))));
    if (!/End the turn|the end of/.test(text)) wrong.push(`nothing said: ${text}`);
    return wrong;
  }
  const { battle: there, events } = run(b, first!);
  const last = second ? run(there, second).battle : there;
  if (/wins the mission/.test(text) !== (last.result === 'won')) wrong.push(`${text} but it is ${last.result}`);
  if (first!.do !== 'move') {
    if (/walk on/.test(text) !== (second?.do === 'move')) wrong.push(text);
    return wrong;
  }
  const { id, to } = first as Extract<Command, { do: 'move' }>;
  const me = unitById(b, id)!;
  const [now, then] = [b, there].map(end) as [ReturnType<typeof end>, ReturnType<typeof end>];
  const left = (after: Battle, name: string): number => hpOf(after, name);
  const mine = nameOf(b, id);
  const healed = there.units.find((unit) => unit.id === id)!.hp - me.hp;
  holds(/open the chest/, () => there.crates === b.crates + 1);
  holds(/get (\d+) health back/, ([, n]) => healed === Number(n));
  holds(/where we all have to be/, () => b.terrain[to.y * b.w + to.x] === 'exit');
  holds(/Nothing can hurt me/, () => !then.events.some((event) => event.t === 'hurt' && event.id === id));
  holds(/That way I lose (\d+)/, ([, n]) => left(then.battle, mine) - left(now.battle, mine) === Number(n));
  holds(/That costs me (\d+)/, ([, n]) => me.hp - left(then.battle, mine) === Number(n));
  holds(/nothing comes up here/, () => !then.events.some((event) => event.t === 'emerge' && same(event.unit, to)) && b.marks.some((mark) => same(mark, to)));
  holds(/Then (.+) loses (\d+) health less/, ([, name, n]) => left(then.battle, name!) - left(now.battle, name!) === Number(n));
  holds(/costs the creatures (\d+)/, ([, n]) => b.units.filter(({ side }) => side === 'foe').reduce((sum, foe) => sum + (unitById(dusk(b), foe.id)?.hp ?? 0) - (unitById(dusk(there), foe.id)?.hp ?? 0), 0) === Number(n));
  const nearer = (cells: readonly { x: number; y: number }[]): boolean => Math.min(...cells.map((cell) => walk(cell, to))) < Math.min(...cells.map((cell) => walk(cell, me)));
  holds(/closer to the creatures/, () => nearer(b.units.filter(({ side }) => side === 'foe')));
  holds(/closer to a dark lamp/, () => nearer(goalLamps(b).filter(({ lit }) => !lit)));
  holds(/closer to a chest/, () => nearer(b.props.filter(({ kind }) => kind === 'crate')));
  const reached = (cells: readonly { x: number; y: number }[]): boolean => cells.some((cell) => b.units.filter(({ side }) => side === 'crew').every((other) => walk(cell, to) < walk(cell, other)));
  holds(/brings us closer to one of the creatures/, () => reached(b.units.filter(({ side }) => side === 'foe')));
  holds(/brings us closer to one of the dark lamps/, () => reached(goalLamps(b).filter(({ lit }) => !lit)));
  holds(/brings us closer to one of the chests/, () => reached(b.props.filter(({ kind }) => kind === 'crate')));
  holds(/light the lamp/, () => second?.do === 'kindle');
  holds(/work the pump/, () => second?.do === 'pump');
  if (second?.do === 'attack' && !text.includes(`Then ${foretell(there, second).name}: ${foretell(there, second).parts[0]}`)) wrong.push(`${text} but the preview says something else`);
  if (events.length === 0) wrong.push('nothing happens');
  return wrong;
};

/** The same for an attack: who falls, who loses how much, who is moved. */
const misses = (b: Battle, command: Extract<Command, { do: 'attack' }>): string[] => {
  const said = foretell(b, command).parts.map((part) => part.replace(/<[^>]*>/g, ''));
  const { battle: after, events } = run(b, command);
  const wrong: string[] = [];
  for (const unit of b.units) {
    const name = nameOf(b, unit.id);
    const later = unitById(after, unit.id);
    const heal = events.reduce((sum, event) => sum + (event.t === 'heal' && event.id === unit.id ? event.amount : 0), 0);
    const loss = unit.hp + heal - (later?.hp ?? 0);
    const about = said.filter((part) => part.startsWith(name));
    if (!later && !about.some((part) => /falls|drowns|swims off/.test(part))) wrong.push(`${name} is gone, and it says ${said.join(', ')}`);
    if (later && loss > 0 && !about.some((part) => part.includes(`−${loss}`))) wrong.push(`${name} loses ${loss}, and it says ${said.join(', ')}`);
    if (later && loss === 0 && heal === 0 && !same(later, unit) && !about.some((part) => /pushed|dragged/.test(part))) wrong.push(`${name} is moved, and it says ${said.join(', ')}`);
  }
  // And nobody falls who does not.
  const count = (what: RegExp): number => said.filter((part) => what.test(part)).reduce((sum, part) => sum + Number(part.match(/×(\d+)/)?.[1] ?? 1), 0);
  const gone = b.units.filter(({ id }) => !unitById(after, id)).length;
  if (count(/ falls| drowns| swims off/) !== gone) wrong.push(`${gone} are gone, and it says ${said.join(', ')}`);
  return wrong;
};

describe('one good move', () => {
  it.each(ALL_MISSIONS.map((mission, i) => [mission.name, mission, i] as const))('%s: what is shown can be done, and what is said comes true', (_, mission, i) => {
    for (let seed = 1; seed <= 3; seed++) {
      const dare = seed === 2 ? DARES[mission.id]?.[0] : undefined;
      let b = dare ? dared(mission, dare) : createBattle(mission, crewFor(typical(mission, seed === 1 ? 'calm' : 'steady'), mission), seed * 31 + i);
      const random = new Random(seed);
      for (let turn = 0; turn < 7 && b.result === 'playing'; turn++) {
        // Somebody plays badly, and asks at the start, in the middle and at the end of a turn.
        for (let asked = 0; asked < 3 && b.result === 'playing'; asked++) {
          const before = JSON.stringify(b);
          const idea = shown(b, dare ? undefined : meaning(mission.id));
          expect(JSON.stringify(b)).toBe(before);
          const told = `${mission.id} seed ${seed} turn ${turn}: ${JSON.stringify(idea)}`;
          if (!idea) {
            expect(lies(b, [{ do: 'end' }]), told).toEqual([]);
            break;
          }
          let now = b;
          expect(idea.does.length, told).toBeLessThanOrEqual(2);
          idea.does.forEach((command, at) => {
            expect('id' in command && command.id === idea.id && allowed(now, command), told).toBe(true);
            expect(lies(now, idea.does.slice(at)), told).toEqual([]);
            if (command.do === 'attack') expect(misses(now, command), told).toEqual([]);
            now = run(now, command).battle;
          });
          // A dare is not thrown away while it can be kept by doing nothing.
          if (b.dare?.state === 'open' && dusk(b).dare!.state === 'open') expect(now.dare!.state, told).not.toBe('failed');
          b = asked === 1 ? playTurn(b, { care: 0.3, random }) : now;
        }
        if (b.result === 'playing') b = run(b, { do: 'end' }).battle;
      }
    }
  }, 60_000);

  it('says whom a walk brings nearer, also when whoever walks is no nearer to the creatures than before', () => {
    // Mara stands next to one creature and walks towards the other, away from the first.
    const b = scene(['s......', 'M......', '.......', '.......', '......s'], {});
    const mara = find(b, 'mara');
    const does: Command[] = [{ do: 'move', id: mara.id, to: { x: 2, y: 2 } }];
    expect(saying(b, does)).toBe('I go here. That brings us closer to one of the creatures.');
    expect(lies(b, does)).toEqual([]);
  });

  it('takes the last lamp, and says that this wins', () => {
    const b = scene(['l....', '.....', '..M..'], { goal: { kind: 'lamps' } });
    const idea = shown(b)!;
    expect(idea.does.map((command) => command.do)).toEqual(['move', 'kindle']);
    expect(saying(b, idea.does)).toBe('I go here. Then I light the lamp. That wins the mission.');
  });

  it('is nothing when nothing is left that helps', () => {
    const b = scene(['M....']);
    expect(shown(b)).toBeNull();
    expect(saying(b, [{ do: 'end' }])).toBe('Nobody gets hurt where we stand now. End the turn.');
    // Whoever is done cannot do any more.
    const near = scene(['Ms...']);
    Object.assign(find(near, 'mara'), { moved: true, acted: true });
    expect(shown(near)).toBeNull();
    expect(shown({ ...near, units: near.units.map((unit) => ({ ...unit, acted: false })) })!.does[0]!.do).toBe('attack');
  });

  it('goes on for the mission when the dare is lost', () => {
    const mission = missionById('raking')!;
    const b = dared(mission, DARES.raking![0]!);
    const lost: Battle = { ...b, dare: { ...b.dare!, state: 'failed' } };
    const { dare: _, ...without } = b;
    expect(shown(lost)).toEqual(shown(without));
    expect(shown(without)).not.toBeNull();
  });

  it('knows nothing that the board does not show: where creatures go next and what comes up later makes no difference', () => {
    for (const id of ['road', 'boilers', 'cisterns', 'cargo']) {
      const mission = missionById(id)!;
      const b = createBattle(mission, mission.crew.map(recruit), 3);
      expect(shown({ ...b, random: b.random + 12345, waves: { 2: ['drudge', 'drudge'] } }), id).toEqual(shown(b));
    }
  });

  it('does what the crew has just said', () => {
    for (const [id, { foe }] of Object.entries(ADVICE)) {
      if (!foe || missionById(id)!.goal.kind !== 'lamps') continue;
      const mission = missionById(id)!;
      for (let seed = 1; seed <= 4; seed++) {
        let b = createBattle(mission, crewFor(typical(mission, 'steady'), mission), seed);
        for (let i = 0; i < 40 && b.result === 'playing'; i++) {
          const idea = shown(b, meaning(id));
          // No lamp is lit while those that put them out are still about, unless that is the last one.
          if (idea?.does.some((command) => command.do === 'kindle') && b.units.some(({ kind }) => kind === foe)) {
            const after = idea.does.reduce((now, command) => run(now, command).battle, b);
            expect(after.result, `${id} ${seed}`).toBe('won');
          }
          b = idea ? idea.does.reduce((now, command) => run(now, command).battle, b) : run(b, { do: 'end' }).battle;
        }
      }
    }
  }, 60_000);

  it('gets somebody who does nothing else through the first missions of the story, on the boards of the game', () => {
    for (const mission of ALL_MISSIONS.slice(0, 7)) {
      const b = createBattle(mission, crewFor(typical(mission, 'steady'), mission), ALL_MISSIONS.indexOf(mission) * 97 + 11);
      expect(playBattle(b, obey(meaning(mission.id))).won, mission.id).toBe(true);
    }
  }, 60_000);

  it('is explained once, to somebody who may need it, and only where the button is', () => {
    const { when } = LESSONS.find(({ id }) => id === 'idea')!;
    const b = scene(['M...s']);
    expect(when(b, { threatened: false, canRewind: false, helps: true })).toBe(true);
    expect(when(b, { threatened: false, canRewind: false })).toBe(false);
  });
});
