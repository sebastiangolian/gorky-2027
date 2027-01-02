import { afterEach, describe, expect, it, vi } from 'vitest';
import { same, walk } from '../src/core/grid';
import { Random } from '../src/core/random';
import { foretell } from '../src/foretell';
import { ADVICE, meaning } from '../src/game/advice';
import { allowed, dusk, heelIn, run } from '../src/game/battle';
import { goalLamps, unitById, wardOf } from '../src/game/board';
import { crewFor } from '../src/game/campaign';
import { dareById, DARES, taken } from '../src/game/dares';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind } from '../src/game/kinds';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle, Command, Event } from '../src/game/state';
import { rolls } from '../src/game/sense';
import { atOnce, goodMove, type Heeds, type Idea } from '../src/game/thinker';
import { saying } from '../src/idea';
import { LESSONS } from '../src/lessons';
import { Play } from '../src/play';
import type { Kind } from '../src/game/kinds';
import { obey, playBattle, playTurn } from './bot';
import { declare, find, scene } from './helpers';
import { dared, typical } from './typical';

const shown = (b: Battle, heeds?: Heeds): Idea | null => atOnce(goodMove(b, heeds));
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
    holds(/mission is lost/, () => after.result === 'lost');
    if (!/End the turn|the end of|mission is lost/.test(text)) wrong.push(`nothing said: ${text}`);
    return wrong;
  }
  const { battle: there, events } = run(b, first!);
  const last = second ? run(there, second).battle : there;
  if (/wins the mission|and dare won/.test(text) !== (last.result === 'won')) wrong.push(`${text} but it is ${last.result}`);
  // What it is for, whoever strikes or walks: every health that is said to be saved is there when the turn ends.
  const who = (first as Extract<Command, { do: 'move' }>).id;
  const [idle, done] = [end(b), last.result === 'playing' ? end(last) : { battle: last, events: [] as Event[] }];
  const gains = (name: string): number => hpOf(done.battle, name) - hpOf(idle.battle, name);
  const hurts = (events: readonly Event[], id: number): boolean => events.some((event) => (event.t === 'hurt' && event.id === id) || (event.t === 'prop' && event.prop.id === id));
  const idOf = (name: string): number => b.units.find((unit) => nameOf(b, unit.id) === name)?.id ?? wardOf(b)!.id;
  holds(/It shields (?:the )?(\w+)\b/, ([, name]) => { const full = WARDS[name as 'bell'] ? WARDS[name as 'bell'].name : name!; return gains(full) > 0 && last.props.length > b.props.length && !hurts(done.events, idOf(full)); });
  holds(/(?:^|[.] )([^.]+) loses nothing then/, ([, name]) => gains(name!) > 0 && !hurts(done.events, idOf(name!)));
  holds(/(?:^|[.] )([^.]+) loses (\d+) less health then/, ([, name, n]) => gains(name!) === Number(n));
  holds(/Otherwise (\w+) falls?/, ([, name]) => { const one = name === 'I' ? who : idOf(name!); return !unitById(idle.battle, one) && unitById(done.battle, one) !== undefined; });
  holds(/Nothing comes up here/, () => { const { x, y } = unitById(last, who)!; return b.marks.some((mark) => same(mark, { x, y })) && !done.events.some((event) => event.t === 'emerge' && same(event.unit, { x, y })); });
  holds(/(?:^|[.] )([^.]+) gets hit by its own/, ([, name]) => done.events.some((event, i) => event.t === 'hurt' && nameOf(b, event.id) === name && done.events.slice(0, i).some((one) => one.t === 'attack' && unitById(b, one.id)?.side === 'foe')));
  holds(/Then nothing can hurt me/, () => hurts(idle.events, who) && !hurts(done.events, who));
  holds(/Lamps burning: (\d+) of (\d+)/, ([, n, all]) => goalLamps(last).filter(({ lit }) => lit).length === Number(n) && goalLamps(last).length === Number(all));
  holds(/that costs me (\d+)/i, ([, n]) => hpOf(last, nameOf(b, who)) - hpOf(done.battle, nameOf(b, who)) === Number(n));
  // Two short sentences at most, or one more if somebody falls.
  if (!/ fall/.test(text) && (text.replace(/<[^>]*>/g, '').match(/[.](?= |$)/g) ?? []).length > 2) wrong.push(`too long: ${text}`);
  if (first!.do !== 'move') {
    // What the walk after it is for is left out where a long blow leaves no room for it.
    const { name, text: blow, dark } = first!.do === 'attack' ? foretell(b, first!, true) : { name: '', text: '', dark: '' };
    const says = /Then I (walk on|open|go|get)/.test(text);
    if (says && second?.do !== 'move') wrong.push(text);
    if (!says && second?.do === 'move' && !text && `${name}${blow}${dark}`.replace(/<[^>]*>/g, '').length < 18) wrong.push(`says nothing of the walk: ${text}`);
    holds(/Then I open that chest/, () => last.crates === there.crates + 1);
    holds(/Then I go to where/, () => last.result === 'won' || b.terrain[unitById(last, who)!.y * b.w + unitById(last, who)!.x] === 'exit');
    holds(/Then I get out of the way/, () => hpOf(done.battle, nameOf(b, who)) > hpOf(end(there).battle, nameOf(b, who)));
    return wrong;
  }
  const { id, to } = first as Extract<Command, { do: 'move' }>;
  const me = unitById(b, id)!;
  const [now, then] = [b, there].map(end) as [ReturnType<typeof end>, ReturnType<typeof end>];
  const left = (after: Battle, name: string): number => hpOf(after, name);
  const mine = nameOf(b, id);
  const healed = there.units.find((unit) => unit.id === id)!.hp - me.hp;
  holds(/open that chest/, () => there.crates === b.crates + 1);
  holds(/get (\d+) health back/, ([, n]) => healed === Number(n));
  holds(/where we all have to be/, () => b.terrain[to.y * b.w + to.x] === 'exit');
  holds(/Nothing can hurt me this turn/, () => !then.events.some((event) => event.t === 'hurt' && event.id === id));
  holds(/I lose (\d+) less health here/, ([, n]) => left(then.battle, mine) - left(now.battle, mine) === Number(n));
  holds(/nothing comes up here/, () => !then.events.some((event) => event.t === 'emerge' && same(event.unit, to)) && b.marks.some((mark) => same(mark, to)));
  holds(/^(.+) loses (\d+) less health if/, ([, name, n]) => left(then.battle, name!) - left(now.battle, name!) === Number(n));
  const struck = (events: readonly Event[]): [by: string, whom: string][] => events.flatMap((event, i) => {
    const by = events.slice(0, i).reverse().find((one): one is Extract<Event, { t: 'attack' | 'marks' }> => one.t === 'attack' || one.t === 'marks');
    return event.t === 'hurt' && by?.t === 'attack' && unitById(b, by.id)?.side === 'foe' && unitById(b, event.id)?.side === 'foe' ? [[nameOf(b, by.id), nameOf(b, event.id)]] : [];
  });
  holds(/If I stand here, (.+) hits one of its own/, ([, name]) => struck(then.events).some(([by]) => by === name));
  holds(/If I stand here, (.+) hurts itself/, ([, name]) => struck(then.events).some(([by, whom]) => by === name && whom === name));
  holds(/If I stand here, (.+) will drown/, ([, name]) => then.events.some((event) => event.t === 'die' && event.drowned && nameOf(b, event.id) === name));
  holds(/If I stand here, (.+) gets hurt when/, ([, name]) => then.events.some((event) => event.t === 'hurt' && nameOf(b, event.id) === name));
  holds(/In my light (.+) does not get well/, ([, name]) => now.events.some((event) => event.t === 'heal' && nameOf(b, event.id) === name));
  holds(/All of us can be there this turn/, () => b.goal.kind === 'exit' && b.units.filter(({ side }) => side === 'crew').every((one) => b.terrain[one.y * b.w + one.x] === 'exit' || !one.moved));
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
  const puts = second?.do === 'attack' && last.props.length > there.props.length;
  if (puts !== /I walk over and put (up|down)|A barrel here/.test(text)) wrong.push(text);
  // A blow from The Wake's barrel is promised only where the deck tilts at the end of this turn.
  holds(/It will roll into The Wake: −(\d+)/, ([, n]) => heelIn(last).turns === 0 && rolls(last) - rolls(b) === Number(n));
  holds(/If nothing sets it off, it rolls into The Wake: −(\d+)/, ([, n]) => heelIn(last).turns === 1 && rolls(last) - rolls(b) === Number(n));
  holds(/but not the dare/, () => last.result === 'won' && b.dare?.state === 'open' && last.dare?.state !== 'won');
  holds(/It keeps the ring shut/, () => last.props.filter(({ id }) => !b.props.some((prop) => prop.id === id)).every((prop) => b.marks.some((mark) => same(mark, prop))));
  holds(/: (\w+) ends up in a safe place/, ([, name]) => gains(name!) > 0 && !hurts(done.events, idOf(name!)) && !hurts(run(there, second!).events, idOf(name!)));
  if (second?.do === 'attack' && !puts && !/ends up in a safe place/.test(text) && !text.includes(`then ${foretell(there, second).name}: ${foretell(there, second, true).parts[0]}`)) wrong.push(`${text} but the preview says something else`);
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
  if (count(/(?<!then) (falls|drowns|swims off)/) !== gone) wrong.push(`${gone} are gone, and it says ${said.join(', ')}`);
  return wrong;
};

describe('one good move', () => {
  it.each(ALL_MISSIONS.map((mission, i) => [mission.name, mission, i] as const))('%s: what is shown can be done, and what is said comes true', (_, mission, i) => {
    for (let seed = 1; seed <= 3; seed++) {
      const dare = seed === 2 ? DARES[mission.id]?.[0] : undefined;
      let b = dare ? dared(mission, dare) : createBattle(mission, crewFor(typical(mission, seed === 1 ? 'calm' : 'steady'), mission), seed * 31 + i, seed === 1 ? 'calm' : 'steady');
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
          // A dare is not thrown away while it can be kept by doing nothing, unless that costs somebody.
          if (b.dare?.state === 'open' && dusk(b).dare!.state === 'open' && dusk(b).fallen.length === b.fallen.length) expect(now.dare!.state, told).not.toBe('failed');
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
    expect(saying(b, does)).toBe('That brings us closer to one of the creatures.');
    expect(lies(b, does)).toEqual([]);
  });

  it('takes the last lamp, and says that this wins', () => {
    const b = scene(['l....', '.....', '..M..'], { goal: { kind: 'lamps' } });
    const idea = shown(b)!;
    expect(idea.does.map((command) => command.do)).toEqual(['move', 'kindle']);
    expect(saying(b, idea.does)).toBe('I walk over and light the lamp. That wins the mission.');
  });

  it('says that the dare is lost with the blow that wins', () => {
    const b = { ...scene(['.sM..'], { goal: { kind: 'clear' } }), dare: taken(dareById('infirmary-last')!) };
    find(b, 'shuck').hp = 1;
    const does: Command[] = [{ do: 'attack', id: find(b, 'mara').id, attack: 'hook', at: { x: 1, y: 0 } }];
    expect(saying(b, does)).toBe('That wins the mission, but not the dare.');
    expect(lies(b, does)).toEqual([]);
    expect(saying({ ...b, dare: undefined }, does)).toBe('That wins the mission.');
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
          // No lamp is lit while those that put them out are still about, unless that is the last one. Rook's own is not one of those.
          if (idea?.does.some((command) => command.do === 'kindle' && goalLamps(b).some((lamp) => lamp.id === command.lamp)) && b.units.some(({ kind }) => kind === foe)) {
            // Or unless that and what is shown next are the last ones.
            let after = idea.does.reduce((now, command) => run(now, command).battle, b);
            for (let next = shown(after, meaning(id)); next && after.result === 'playing'; next = shown(after, meaning(id))) after = next.does.reduce((now, command) => run(now, command).battle, after);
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

describe('the light bulb where the lamps come last', () => {
  const burning = (b: Battle): number => goalLamps(b).filter(({ lit }) => lit).length;

  it('does not put out a lamp that already burns', () => {
    // Rook has walked. The only thing his gun reaches is a barrel, and all that barrel does is put out the lamp beside it. The Wick-eater is far away.
    const b = scene(['Lo..R..', '.......', '.......', '.......', '.......', '.......', 'k.....l'], { goal: { kind: 'lamps' } });
    find(b, 'rook').moved = true;
    expect(burning(b)).toBe(1);
    const idea = shown(b, meaning('boilers'));
    const after = (idea?.does ?? []).reduce((now, command) => run(now, command).battle, b);
    expect(burning(after), JSON.stringify(idea)).toBe(1);
  });

  it('still counts against a lamp that is lit too early, and not against one that burned before', () => {
    const b = scene(['L.l', '...', 'M.k'], { goal: { kind: 'lamps' } });
    const lit: Battle = { ...b, props: b.props.map((prop) => (prop.kind === 'lamp' ? { ...prop, lit: true } : prop)) };
    const heeds = meaning('boilers')!;
    expect(heeds(lit, lit) - heeds(lit, b)).toBe(40);
  });
});

describe('what a shown walk costs is said, whatever it is for', () => {
  it('a chest on a red cell', () => {
    const b = declare(scene(['M$s']), 'shuck', 'pinch', { dir: 3 });
    const mara = find(b, 'mara');
    const walk: Command = { do: 'move', id: mara.id, to: { x: 1, y: 0 } };
    // The premise: nothing would happen to her where she is, and 2 health are gone where she goes.
    expect(unitById(dusk(b), mara.id)!.hp).toBe(mara.hp);
    expect(unitById(dusk(run(b, walk).battle), mara.id)!.hp).toBe(mara.hp - 2);
    expect(saying(b, [walk])).toContain('I get hurt for 2 there.');
  });

  it('a lamp that is lit from a red cell', () => {
    const b = declare(scene(['M.l', '.s.']), 'shuck', 'pinch', { dir: 0 });
    const mara = find(b, 'mara');
    const does: Command[] = [{ do: 'move', id: mara.id, to: { x: 1, y: 0 } }, { do: 'kindle', id: mara.id, lamp: goalLamps(b)[0]!.id }];
    expect(unitById(dusk(does.reduce((now, command) => run(now, command).battle, b)), mara.id)!.hp).toBe(mara.hp - 2);
    expect(saying(b, does)).toContain('I get hurt for 2 there.');
  });
});

describe('a shown move that is the end of whoever makes it', () => {
  /** Mara has struck and has one health left: all she can do is stand in the way of what is aimed at the bell. */
  const sacrifice = (bell: number): Battle => {
    const b = declare(scene(['w.W', '.M.', '...', '..R'], { ward: 'bell' }), 'wheeze', 'spit', { dir: 1 });
    wardOf(b)!.hp = bell;
    Object.assign(find(b, 'mara'), { hp: 1, acted: true });
    Object.assign(find(b, 'rook'), { moved: true, acted: true });
    return b;
  };

  it('is shown where the mission is lost otherwise, says so first, and marks who walks', () => {
    const b = sacrifice(1);
    const { id } = find(b, 'mara');
    const idea = shown(b)!;
    // The premises: this is what is shown, it saves the bell, and she falls.
    expect(idea.does).toEqual([{ do: 'move', id, to: { x: 1, y: 0 } }]);
    const after = dusk(run(b, idea.does[0]!).battle);
    expect(after.result).toBe('playing');
    expect(unitById(after, id)).toBeUndefined();
    expect(saying(b, idea.does)).toBe('Then I fall, but the bell holds.');
    const play = table(b, 'mara') as Inside & { shown: { falls: ReadonlySet<number> } };
    Object.assign(play, { does: idea.does, pending: idea.does[0] });
    play.refresh();
    expect([...play.shown.falls]).toEqual([id]);
  });

  it('is not shown where the mission goes on without it, whatever else speaks for it', () => {
    const b = sacrifice(4);
    const { id } = find(b, 'mara');
    expect(dusk(b).result).toBe('playing');
    // An advice of a mission, say, that would have her exactly there.
    const idea = shown(b, (then) => (unitById(then, id) && same(unitById(then, id)!, { x: 1, y: 0 }) ? 500 : 0));
    const after = dusk((idea?.does ?? []).reduce((now, command) => run(now, command).battle, b));
    expect(unitById(after, id), JSON.stringify(idea)).toBeDefined();
  });
});

describe('an order that itself fells one of us', () => {
  /** Hessel can only strike what the mission is about through Juno. She is about to fall anyway. */
  const through = (health: number): Battle => {
    const b = declare(scene(['HJw.', '.s..'], { goal: { kind: 'hunt', foe: 'wheeze' } }), 'shuck', 'pinch', { dir: 0 });
    for (const kind of ['hessel', 'juno', 'wheeze'] as const) Object.assign(find(b, kind), { hp: kind === 'juno' ? health : 1, moved: true, acted: kind === 'juno' });
    find(b, 'hessel').attacks = ['mirror'];
    return b;
  };

  it('is not shown, even if she falls without it and it wins the mission', () => {
    const b = through(1);
    const { battle } = run(b, { do: 'attack', id: find(b, 'hessel').id, attack: 'mirror', at: { x: 1, y: 0 } });
    expect([battle.result, battle.fallen, dusk(b).fallen]).toEqual(['won', ['juno'], ['juno']]);
    expect(shown(b)).toBeNull();
    expect(saying(b, [{ do: 'end' }])).toContain('I see no way out.');
  });

  it('is still shown where it only hurts', () => {
    expect(shown(through(5))?.does).toMatchObject([{ do: 'attack', attack: 'mirror' }]);
  });
});

describe('when there is nothing left but to end the turn', () => {
  const doomedBell = (map: string[]): Battle => {
    const b = declare(scene(map, { ward: 'bell' }), 'shuck', 'pinch', { dir: 0 });
    wardOf(b)!.hp = 2;
    return b;
  };

  it('says that what is guarded will break, and that this loses the mission', () => {
    const b = doomedBell(['.W.', '.s.', 'M..']);
    expect(dusk(b).result).toBe('lost');
    expect(saying(b, [{ do: 'end' }])).toBe('I see no way to stop it: The bell will break, and the mission is lost.');
  });

  it('says it also when somebody falls as well', () => {
    const b = doomedBell(['.W.', '.s.', '..M']);
    declare(b, 'shuck', 'pinch', { dir: 0 });
    const mara = find(b, 'mara');
    mara.x = 0;
    mara.y = 1;
    mara.hp = 1;
    find(b, 'shuck').intents.push({ attack: 'pinch', aim: { dir: 3 } });
    expect(saying(b, [{ do: 'end' }])).toBe('I see no way out. This turn will be the end of: Mara. The bell will break, and the mission is lost.');
  });
});

interface Inside {
  battle: Battle; undos: Battle[]; thought: unknown; does: readonly Command[]; pending: Command | null; posed: { at: number }; log: string[];
  shown: { idea: string | null; hint: { title: string; text: string } | null };
  readonly asks: boolean; undo: () => void; ask: () => void; key: (key: string) => void; restore: (battle: Battle) => void; refresh: () => void;
  confirm: () => Promise<void>; cancel: () => void; explain: () => void; send: (command: Command) => Promise<void>;
}

/** The half of the game that thinks, without a screen: much as in preview.test.ts, with a light bulb, and orders are carried out. */
const table = (battle: Battle, who: Kind): Inside => {
  const play = Object.create(Play.prototype) as Inside;
  const log: string[] = [];
  Object.assign(play, {
    log, battle, options: { sound: () => {}, met: [], learned: [], said: new Set(), riddle: undefined, shows: { soon: false }, onChange: () => {}, onPlayed: () => [] }, selected: find(battle, who).id,
    busy: false, over: false, attack: null, pending: null, looked: null, fresh: null, cursor: null, asking: false, read: null, lesson: null, tip: null, news: [], put: [], recalls: null, recalled: new Set(), counsel: null, aside: false, reading: { text: '', since: 0 }, beheld: new Map(), burning: null, praise: [], more: false, unread: false, swapped: null, undos: [], turns: [battle], rewinds: 1, posed: { what: null, at: 0 }, warned: -Infinity, quiet: 99, later: null,
    stage: { sideways: false }, picked: false, does: [], thought: null, owed: false, taught: 0, fates: [], swept: new Set(), wet: new Set(), thrown: [], ahead: [], forecast: new Map(), lit: new Set(),
    fitted: { w: 0, h: 0, top: 0, bottom: 0, rows: 0 },
    view: { mark: () => {}, update: () => {}, show: () => {}, wait: async () => {}, play: async () => {}, units: new Map() },
    hud: { draw: (state: Inside['shown']) => { play.shown = state; }, free: () => ({ top: 0, bottom: 0 }), nudge: () => {}, label: () => {}, hush: () => {}, announce: () => {}, tell: () => {}, toast: () => {}, praised: null },
  });
  return play;
};

/** Mara walks a step and then strikes, as kept with the board. */
const twoSteps = (): Battle => {
  const b = scene(['M....', '.....', '..s..']);
  const { id } = find(b, 'mara');
  b.shown = { turn: 1, idea: { id, does: [{ do: 'move', id, to: { x: 2, y: 0 } }, { do: 'attack', id, attack: 'hook', at: { x: 2, y: 2 } }] } };
  return b;
};

describe('the button of the light bulb', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it('is there once a turn, also when it was used in an earlier turn and a step is taken back', () => {
    // Turn 4. In turn 3 somebody has asked: send() carries { turn: 3 } over to the new board.
    const start: Battle = { ...scene(['M....', '.....', '....s']), turn: 4, shown: { turn: 3 } };
    const mara = find(start, 'mara');
    const walked = run(start, { do: 'move', id: mara.id, to: { x: 0, y: 1 } }).battle;
    // After the first step they ask again, and are shown something.
    walked.shown = { turn: 4, idea: { id: mara.id, does: [{ do: 'end' }] } };
    const play = table(walked, 'mara');
    play.undos = [start];
    play.restore = (battle) => { play.battle = battle; };
    play.undo();
    expect(play.battle).toBe(start);
    expect(play.asks).toBe(false);
  });

  it('stays when it has been used, and says when the next one comes', () => {
    const b = scene(['M....', '.....', '....s']);
    b.shown = { turn: 1 };
    const play = table(b, 'mara');
    play.refresh();
    expect(play.shown.idea).toBe('used');
    play.ask();
    expect(play.thought).toBeNull();
    expect(play.shown.hint).toEqual({ title: '', text: 'The hint for this turn is used. The next one comes next turn.' });
    expect(play.shown.idea).toBe('used');
  });

  it('does not end the turn when Enter is pressed while somebody is still thinking', () => {
    const b = scene(['M....', '.....', '....s']);
    // Not the first order of the turn, so "End turn" asks nothing.
    find(b, 'mara').moved = true;
    const play = table(b, 'mara');
    play.send = async (command) => void play.log.push(command.do);
    play.thought = { steps: goodMove(b), since: 0, told: true };
    play.key('Enter');
    expect(play.log).not.toContain('end');
  });

  it('thinks again if only the second step of what was kept cannot be done any more', () => {
    vi.stubGlobal('window', { setTimeout: () => 0 });
    const b = scene(['M....', '.....', '....s']);
    const { id } = find(b, 'mara');
    // As after an update that has changed what the hook reaches: the walk is still allowed, the blow after it is not.
    b.shown = { turn: 1, idea: { id, does: [{ do: 'move', id, to: { x: 1, y: 0 } }, { do: 'attack', id, attack: 'hook', at: { x: 4, y: 2 } }] } };
    const play = table(b, 'mara');
    expect(() => play.ask()).not.toThrow();
  });

  it('says of the second step that it is the second, and lets what has waited come after a no to it', async () => {
    const play = table(twoSteps(), 'mara');
    play.ask();
    expect(play.shown.hint!.title).toBe('1/2 · Mara:');
    play.posed.at -= 1000;
    await play.confirm();
    expect(play.pending).toMatchObject({ do: 'attack' });
    expect(play.shown.hint!.title).toMatch(/^2\/2 · /);
    let explained = 0;
    play.explain = () => void explained++;
    play.cancel();
    expect(play.pending).toBeNull();
    expect(explained).toBe(1);
  });

  it('is pressed by H, and a step is taken back by U, also with Caps Lock on', () => {
    const play = table(scene(['M....', '.....', '....s']), 'mara');
    let asked = 0;
    let undone = 0;
    play.ask = () => void asked++;
    play.undo = () => void undone++;
    play.key('H');
    play.key('U');
    expect([asked, undone]).toEqual([1, 1]);
  });
});
