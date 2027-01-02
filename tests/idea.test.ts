import { afterEach, describe, expect, it, vi } from 'vitest';
import { same, walk } from '../src/core/grid';
import { Random } from '../src/core/random';
import { foretell } from '../src/foretell';
import { ADVICE, meaning } from '../src/game/advice';
import { allowed, dusk, heelIn, run } from '../src/game/battle';
import { distances, goalLamps, reachable, targets, unitById, wardOf } from '../src/game/board';
import { crewFor } from '../src/game/campaign';
import { dareById, DARES, taken } from '../src/game/dares';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind } from '../src/game/kinds';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle, Command, Event } from '../src/game/state';
import { beyond, rolls, sense } from '../src/game/sense';
import { atOnce, goodMove, type Heeds, type Idea } from '../src/game/thinker';
import { saying, striking } from '../src/idea';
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

/** How far it is for the nearest of us to the nearest chest, or to the nearest dark lamp where those are the goal. */
const steps = (b: Battle): number => {
  const crew = b.units.filter(({ side }) => side === 'crew');
  const things = b.goal.kind === 'lamps' ? goalLamps(b).filter(({ lit }) => !lit) : b.props.filter(({ kind }) => kind === 'crate');
  return Math.min(...things.map((thing) => distances(b, crew[0]!, [thing])).flatMap((far) => crew.map(({ x, y }) => far[y * b.w + x]!)));
};

/** All that the panel says: what an attack does stands before what is said of it. */
const read = (b: Battle, does: readonly Command[]): string => {
  const [first] = does;
  return `${first!.do === 'attack' ? `${foretell(b, first!).name}: ${striking(b, does)} ` : ''}${saying(b, does)}`.replace(/<[^>]*>/g, '').replaceAll('\u00a0', ' ');
};

/** Who of ours has less when the turn ends than without these orders, or is hurt in the place they have walked to, without a word about it. Nothing else than the rules is asked. */
const unnamed = (b: Battle, does: readonly Command[], last: Battle, idle: Battle, done: Battle): string | null => {
  if (last.result !== 'playing') return null;
  const text = read(b, does);
  // Then all of them stand where they have to, and the turn never ends.
  if (/^I go first/.test(text)) return null;
  const who = (does[0] as Extract<Command, { do: 'move' }>).id;
  const ward = wardOf(b);
  for (const { id, hp } of [...b.units.filter(({ side }) => side === 'crew'), ...(ward ? [{ id: ward.id, hp: ward.hp! }] : [])]) {
    const name = nameOf(b, id);
    const worse = Math.min(hp, hpOf(done, name)) < Math.min(hp, hpOf(idle, name));
    const named = new RegExp(`${name}[^.]*(−\\d|falls|will fall|gets hurt for \\d+ (?:more )?then|loses \\d+ more when)|${name}[^.:]* will fall`).test(text);
    const placed = /I get hurt for|but I lose|It costs us: me|Then I fall|I lose \d+ less health here/.test(text);
    if (id !== who ? worse && !named : does.some((one) => one.do === 'move') && hpOf(done, name) < hpOf(last, name) ? !placed : worse && !named && !placed) return name;
  }
  return null;
};

/** Reads what is said and looks at what then happens: at the rules themselves, not at what the text was made from. Returns what is wrong. */
const lies = (b: Battle, does: readonly Command[]): string[] => {
  const [said, text] = [saying(b, does), read(b, does)];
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
  // All that whoever does it loses from now on: on the way as well, and not what the words of the blow have said already.
  const pays = (): number => hpOf(last, nameOf(b, who)) - hpOf(done.battle, nameOf(b, who)) + (first!.do === 'move' ? Math.max(0, hpOf(b, nameOf(b, who)) - hpOf(there, nameOf(b, who))) : 0);
  holds(/but I lose (\d+) health/, ([, n]) => pays() === Number(n));
  holds(/I get hurt for (\d+) there/, ([, n]) => pays() === Number(n));
  // What the others pay when the turn ends, beside what the blow itself does to them.
  const later = (name: string, now: Battle, night: Battle): number => hpOf(now, name) - hpOf(night, name);
  const dearer = (name: string, n: number): boolean => Math.min(hpOf(b, name), hpOf(idle.battle, name)) - hpOf(done.battle, name) - Math.max(0, hpOf(b, name) - hpOf(last, name)) === n;
  holds(/(?:^|[.] )([^.]+) gets hurt for (\d+) then/, ([, name, n]) => dearer(name!, Number(n)) && hpOf(idle.battle, name!) >= hpOf(b, name!));
  holds(/(?:^|[.] )([^.]+) gets hurt for (\d+) more then/, ([, name, n]) => dearer(name!, Number(n)) && hpOf(idle.battle, name!) < hpOf(b, name!));
  holds(/It costs us: ([^.]+)/, ([, all]) => all!.split(', ').length > 1 && all!.split(', ').every((one) => { const [, name, n] = one.match(/^(.+) −(\d+)$/)!; return name === 'me' ? pays() === Number(n) : dearer(name!, Number(n)); }));
  // The great creature: what it loses when the turn ends, or when the deck tilts next, and more than without this.
  holds(/more rolls into The Wake, −(\d+)/, ([, n]) => heelIn(last).turns === 0 && rolls(last) === Number(n) && rolls(last) > rolls(b));
  holds(/more may roll into The Wake, −(\d+)/, ([, n]) => heelIn(last).turns === 1 && rolls(last) === Number(n) && rolls(last) > rolls(b));
  holds(/(?:Then |: |, )([^.:,]+) loses (\d+) when the turn ends/, ([, name, n]) => later(name!, last, done.battle) === Number(n) && Number(n) > later(name!, b, idle.battle) && b.units.some((one) => nameOf(b, one.id) === name && FOES[one.kind as FoeKind]?.boss));
  // Nearer to what the mission is about, in steps on the map, and nobody could be there in this turn.
  holds(/(?:Closer|Then I walk closer) to a (?:chest|dark lamp)/, () => steps(last) < steps(b));
  const dear = unnamed(b, does, last, idle.battle, done.battle);
  if (dear) wrong.push(`${dear} pays, and nobody says so: ${text}`);
  // Two short sentences at most, or one more if somebody falls.
  if (!/ fall|hurt for \d+ (?:more )?then/.test(text) && (said.replace(/<[^>]*>/g, '').match(/[.](?= |$)/g) ?? []).length > 2) wrong.push(`too long: ${text}`);
  if (first!.do !== 'move') {
    // What the walk after it is for is left out where a long blow leaves no room for it.
    const { name, text: blow, dark } = first!.do === 'attack' ? foretell(b, first!) : { name: '', text: '', dark: '' };
    const says = /Then I (walk on|open|go|get)/.test(text);
    if (says && second?.do !== 'move') wrong.push(text);
    if (!says && second?.do === 'move' && !said && `${name}${blow}${dark}`.replace(/<[^>]*>/g, '').length < 18) wrong.push(`says nothing of the walk: ${text}`);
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
  holds(/I lose (\d+) less health here/, ([, n]) => left((second ? done : then).battle, mine) - left(now.battle, mine) === Number(n));
  holds(/nothing comes up here/, () => !then.events.some((event) => event.t === 'emerge' && same(event.unit, to)) && b.marks.some((mark) => same(mark, to)));
  holds(/(?:^|[.] )([^.]+) loses (\d+) less health if/, ([, name, n]) => left(then.battle, name!) - left(now.battle, name!) === Number(n));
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
  holds(/A little closer to a dark lamp/, () => steps(there) < steps(b) || nearer(goalLamps(b).filter(({ lit }) => !lit)));
  holds(/A little closer to a chest/, () => steps(there) < steps(b) || nearer(b.props.filter(({ kind }) => kind === 'crate')));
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
  if (second?.do === 'attack' && !puts && !/ends up in a safe place|Closer to a (?:chest|dark lamp), then [^.:]+\.|: more (?:may roll|rolls) into The Wake|: [^.:,]+ loses \d+ when the turn ends/.test(text) && !said.includes(`then ${foretell(there, second).name}: ${foretell(there, second, true).parts[0]}`)) wrong.push(`${text} but the preview says something else`);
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
  it('on many boards of all missions, and of any order, not only of good ones', () => {
    const wrong: string[] = [];
    let [paid, others, asked] = [0, 0, 0];
    for (const [i, mission] of ALL_MISSIONS.entries()) {
      const level = i % 2 === 0 ? 'steady' : 'grim';
      const random = new Random(i * 2 + 5);
      let b = createBattle(mission, crewFor(typical(mission, level), mission), i * 13 + 3, level);
      for (let turn = 0; turn < 4 && b.result === 'playing'; turn++) {
        for (const unit of b.units.filter(({ side }) => side === 'crew')) {
          const cells = reachable(b, unit).filter(({ path }) => path.length > 0);
          for (let n = 0; n < 2 && cells.length > 0; n++) {
            const { x, y } = random.pick(cells);
            const move: Command = { do: 'move', id: unit.id, to: { x, y } };
            const strikes = (now: Battle): Command[] => { const one = unitById(now, unit.id); return !one || now.result !== 'playing' ? [] : one.attacks.flatMap((attack) => targets(now, one, attack).map((at): Command => ({ do: 'attack', id: unit.id, attack, at: { x: at.x, y: at.y } }))); };
            const then = strikes(run(b, move).battle);
            const now = strikes(b);
            const first = now.length > 0 ? random.pick(now) : null;
            const does: Command[][] = [[move], ...(then.length > 0 ? [[move, random.pick(then)]] : []), ...(first ? [[first], ...(allowed(run(b, first).battle, move) ? [[first, move]] : [])] : [])];
            for (const order of allowed(b, move) ? does : []) {
              const last = order.reduce((then, command) => run(then, command).battle, b);
              // Nobody is shown an order that itself fells one of ours.
              if (last.result !== 'playing' || last.fallen.length > b.fallen.length || (wardOf(b)?.hp && !wardOf(last)?.hp)) continue;
              asked++;
              const text = read(b, order);
              paid += Number(/I get hurt for|but I lose|me −/.test(text));
              others += Number(/hurt for \d+ (?:more )?then|It costs us/.test(text));
              wrong.push(...lies(b, order).map((one) => `${mission.id} ${level} turn ${b.turn} ${JSON.stringify(order)}: ${one}`));
            }
          }
        }
        b = run(playTurn(b, { care: 0.4, random }), { do: 'end' }).battle;
      }
    }
    expect(wrong).toEqual([]);
    expect(Math.min(paid, others), `${paid} ${others} of ${asked}`).toBeGreaterThan(50);
  }, 120_000);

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

describe('what is said of the place, of the others and of the great creature', () => {
  it('a barrel from a place that costs health, also where staying would cost more', () => {
    // The turn that was played: where she stands she would lose more than where she goes.
    const deck = { ...scene(['.......', '.......', 'K~.....', '~~.....', '.......'], { heel: { every: 2, to: 1 } }), turn: 2 };
    const b = { ...deck, units: [...deck.units, ...scene(['.......', '.....s.', '....sD.', '.......', '.....s.']).units.map((one, i) => ({ ...one, id: 50 + i }))] };
    const edda = find(b, 'edda');
    const [above, left, below] = b.units.filter(({ kind }) => kind === 'shuck');
    above!.intents = [{ attack: 'pinch', aim: { dir: 2 } }];
    below!.intents = [{ attack: 'pinch', aim: { dir: 0 } }];
    left!.intents = [{ attack: 'pinch', aim: { dir: 1 } }];
    const does: Command[] = [{ do: 'move', id: edda.id, to: { x: 5, y: 3 } }, { do: 'attack', id: edda.id, attack: 'keg', at: { x: 4, y: 3 } }];
    const last = does.reduce((now, command) => run(now, command).battle, b);
    const loses = (now: Battle): number => unitById(now, edda.id)!.hp - unitById(dusk(now), edda.id)!.hp;
    expect(loses(b)).toBeGreaterThan(loses(last));
    expect(loses(last)).toBeGreaterThan(0);
    expect(saying(b, does)).toBe(`I walk over and put down a barrel. It will roll into The Wake: −8, but I lose ${loses(last)} health.`);
    expect(lies(b, does)).toEqual([]);
  });

  it('a friend who pays for it when the turn ends', () => {
    const b = declare(scene(['...R.', '.....', '.Ms..']), 'shuck', 'pinch', { dir: 0 });
    Object.assign(find(b, 'rook'), { x: 3, y: 1 });
    const mara = find(b, 'mara');
    Object.assign(mara, { x: 0, y: 2 });
    const hook: Command = { do: 'attack', id: mara.id, attack: 'hook', at: { x: 2, y: 2 } };
    const does: Command[] = [{ do: 'move', id: mara.id, to: { x: 1, y: 2 } }, hook];
    expect(saying(b, does)).toContain('Rook gets hurt for 2 then.');
    expect(lies(b, does)).toEqual([]);
    // And of the second step the words of the blow say it, with the reason, as the red button does.
    const there = run(b, does[0]!).battle;
    const play = table(there, 'mara') as Inside & { shown: { harm: string | null } };
    Object.assign(play, { does: [hook], pending: hook });
    play.refresh();
    expect(play.shown.harm).toBe('Rook −2');
    expect(play.shown.hint!.text.replaceAll('\u00a0', ' ')).toContain('Rook −2 when the turn ends (pinch)');
  });

  it('a blow after which more rolls into The Wake', () => {
    // The Shuck is about to set off the barrel. Without it both roll.
    const b = { ...scene(['.......', 'K~.o...', '~~.s..M', '.....o.', '.......'], { heel: { every: 2, to: 1 } }), turn: 2 };
    declare(b, 'shuck', 'pinch', { dir: 0 });
    find(b, 'shuck').hp = 1;
    const mara = find(b, 'mara');
    const blow: Command = { do: 'attack', id: mara.id, attack: 'harpoon', at: { x: 3, y: 2 } };
    const last = run(b, blow).battle;
    expect(rolls(last)).toBeGreaterThan(rolls(b));
    expect(read(b, [blow])).toContain(`ore rolls into The Wake, −${rolls(last)}.`);
    expect(lies(b, [blow])).toEqual([]);
    const play = table(b, 'mara');
    Object.assign(play, { does: [blow], pending: blow });
    play.refresh();
    expect(play.shown.hint!.text.replaceAll('\u00a0', ' ')).toContain(`ore rolls into The Wake, −${rolls(last)}.`);
    // With a turn to go that is only a maybe.
    const sooner = { ...b, turn: 1 };
    expect(rolls(run(sooner, blow).battle)).toBeGreaterThan(rolls(sooner));
    expect(read(sooner, [blow])).toContain('more may roll into The Wake');
  });
});

describe('when nobody gets to a chest or to a dark lamp in this turn', () => {
  /** With no creature left the chests are theirs, so there are two. */
  const far = (thing: '$' | 'l', goal: 'gather' | 'lamps'): Battle =>
    scene([`${thing}......`, '.......', '.......', '.......', '.......', '.......', '.......', '.......', '.s...sM'], { goal: { kind: goal } });
  const end = (b: Battle): Battle => shown(b)!.does.reduce((now, command) => run(now, command).battle, b);

  it.each([['$', 'gather', 'a chest'], ['l', 'lamps', 'a dark lamp']] as const)('somebody goes nearer, and says so: %s', (thing, goal, name) => {
    const b = far(thing, goal);
    const { does } = shown(b)!;
    expect(steps(end(b)), JSON.stringify(does)).toBeLessThan(steps(b));
    expect(read(b, does)).toMatch(new RegExp(`closer to ${name}`, 'i'));
    expect(lies(b, does)).toEqual([]);
    // Once somebody has gone, nobody runs after them.
    expect(beyond({ ...b, units: b.units.map((one) => ({ ...one, moved: one.side === 'crew' })) })).toBeNull();
  });

  it('also where there is a creature to fell the other way', () => {
    const b = scene(['$......', '.......', '.......', '.......', '.......', '.......', '......M', '.......', '......s', '.s.....'], { goal: { kind: 'gather' } });
    Object.assign(find(b, 'mara'), { attacks: ['hook'] });
    find(b, 'shuck').hp = 1;
    const { does } = shown(b)!;
    expect(steps(end(b)), JSON.stringify(does)).toBeLessThan(steps(b));
    expect(saying(b, does)).toBe('A little closer to a chest.');
  });

  it('but not into harm', () => {
    const b = far('$', 'gather');
    const { id } = find(b, 'mara');
    const worth = sense(b);
    const walked = run(b, { do: 'move', id, to: { x: 6, y: 6 } }).battle;
    const safe = dusk(walked);
    const hurt = { ...safe, units: safe.units.map((one) => (one.id === id ? { ...one, hp: one.hp - 1 } : one)) };
    expect(worth(walked, safe) - worth(walked, hurt)).toBeGreaterThan(15);
  });

  it('and it is no matter while one of them can be had', () => {
    const b = scene(['$......', '.......', '.....$M'], { goal: { kind: 'gather' } });
    expect(beyond(b)).toBeNull();
    expect(beyond(far('$', 'gather'))).not.toBeNull();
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
  shown: { idea: string | null; hint: { title: string; text: string; moves?: boolean } | null };
  readonly asks: boolean; marked: { glow?: unknown }; options: { shows: { soon: boolean; moves?: boolean } }; unveil: () => void; undo: () => void; ask: () => void; key: (key: string) => void; restore: (battle: Battle) => void; refresh: () => void;
  confirm: () => Promise<void>; cancel: () => void; explain: () => void; send: (command: Command) => Promise<void>;
}

/** The half of the game that thinks, without a screen: much as in preview.test.ts, with a light bulb, and orders are carried out. */
const table = (battle: Battle, who: Kind): Inside => {
  const play = Object.create(Play.prototype) as Inside;
  const log: string[] = [];
  Object.assign(play, {
    log, battle, options: { sound: () => {}, met: [], learned: [], said: new Set(), riddle: undefined, shows: { soon: false, moves: true }, onChange: () => {}, onPlayed: () => [] }, selected: find(battle, who).id,
    busy: false, over: false, attack: null, pending: null, looked: null, fresh: null, cursor: null, asking: false, read: null, lesson: null, tip: null, news: [], put: [], recalls: null, recalled: new Set(), counsel: null, aside: false, reading: { text: '', since: 0 }, beheld: new Map(), burning: null, praise: [], more: false, unread: false, swapped: null, undos: [], turns: [battle], rewinds: 1, posed: { what: null, at: 0 }, warned: -Infinity, quiet: 99, later: null,
    stage: { sideways: false }, picked: false, does: [], thought: null, owed: false, taught: 0, fates: [], swept: new Set(), wet: new Set(), thrown: [], ahead: [], forecast: new Map(), lit: new Set(),
    fitted: { w: 0, h: 0, top: 0, bottom: 0, rows: 0 },
    view: { mark: (marks: Inside['marked']) => { play.marked = marks; }, update: () => {}, show: () => {}, wait: async () => {}, play: async () => {}, units: new Map() },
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

describe('the light bulb on the panel', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it('shows the whole order once a turn, also when it was shown in an earlier turn and a step is taken back', () => {
    // Turn 4. In turn 3 somebody has asked for one: send() carries it over to the new board.
    const start: Battle = { ...scene(['M....', '.....', '....s']), turn: 4, shown: { turn: 3, move: 'gone' } };
    const mara = find(start, 'mara');
    const walked = run(start, { do: 'move', id: mara.id, to: { x: 0, y: 1 } }).battle;
    const idea = { id: mara.id, does: [{ do: 'move', id: mara.id, to: { x: 1, y: 1 } }] as const };
    walked.shown = { turn: 4, idea: { ...idea, does: [{ do: 'attack', id: mara.id, attack: 'hook', at: { x: 0, y: 0 } }] }, move: 'here' };
    const play = table(walked, 'mara');
    play.undos = [start];
    play.restore = (battle) => { play.battle = battle; };
    play.undo();
    expect(play.battle).toBe(start);
    expect(start.shown).toEqual({ turn: 4, move: 'gone' });
    // The hint is there all the same.
    start.shown = { ...start.shown!, idea };
    expect(play.asks).toBe(true);
    play.ask();
    expect(play.shown.hint).toMatchObject({ text: expect.stringContaining('Mara') as string, moves: false });
    play.unveil();
    expect(play.pending).toBeNull();
  });

  it('says the same of the same board, as often as one asks, and shows the whole order only on Calm', () => {
    for (const moves of [false, true]) {
      const play = table(twoSteps(), 'mara');
      play.options.shows = { soon: false, moves };
      play.ask();
      const { hint } = play.shown;
      expect(hint).toMatchObject({ title: '', text: 'Shuck may be knocked into something. Let Mara try.', moves });
      expect(play.marked.glow).toEqual([{ x: 0, y: 0, size: 1 }, { x: 2, y: 2, size: 1 }]);
      expect(play.pending).toBeNull();
      expect(play.shown.idea).toBe('waits');
      // No yes and no key gets an order out of it on Steady.
      play.key(moves ? 'x' : 'h');
      expect(play.shown.hint).toEqual(hint);
      play.unveil();
      expect(play.pending !== null).toBe(moves);
      play.cancel();
      expect(play.marked.glow).toBeUndefined();
      play.ask();
      expect(play.shown.hint).toEqual(hint);
    }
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
    play.unveil();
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
