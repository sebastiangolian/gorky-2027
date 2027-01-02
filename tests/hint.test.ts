import { describe, expect, it } from 'vitest';
import { walk, type Cell } from '../src/core/grid';
import { Random } from '../src/core/random';
import { ATTACKS } from '../src/game/attacks';
import { nightfall, run } from '../src/game/battle';
import { distances, goalLamps, isLit, reachable, terrain, unitById, wardOf } from '../src/game/board';
import { crewFor } from '../src/game/campaign';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind } from '../src/game/kinds';
import { ALL_MISSIONS } from '../src/game/missions';
import type { Battle, Command, Event, Unit } from '../src/game/state';
import { atOnce, goodMove } from '../src/game/thinker';
import { hintOf, type Hint, type HintKind } from '../src/hint';
import { declare, find, scene } from './helpers';
import { createBattle } from '../src/game/setup';
import { typical } from './typical';

const createBattleOf = (mission: (typeof ALL_MISSIONS)[number], level: 'steady' | 'grim', seed: number): Battle => createBattle(mission, crewFor(typical(mission, level), mission), seed * 7 + 3, level);

const nameOf = ({ side, kind }: Unit): string => (side === 'crew' ? CREW[kind as CrewKind] : FOES[kind as FoeKind]).name;
const hpOf = (b: Battle, id: number): number => unitById(b, id)?.hp ?? b.props.find((prop) => prop.id === id)?.hp ?? 0;

/** All that the rules say of these orders, and of doing nothing. */
const played = (b: Battle, does: readonly Command[]) => {
  let last = b;
  const events: Event[] = [];
  for (const command of does) {
    const step = run(last, command);
    last = step.battle;
    events.push(...step.events);
  }
  const quiet = { battle: last, events: [] as readonly Event[] };
  return { last, events, now: nightfall(b), then: last.result === 'playing' ? nightfall(last) : quiet };
};

/** What is wrong with this hint for this good order, or nothing. Only the rules are asked. */
const untrue = (b: Battle, does: readonly Command[], { kind, text, who }: Hint): string | null => {
  const { last, events, now, then } = played(b, does);
  const [idle, night] = [now.battle, then.battle];
  const all = [...events, ...then.events];
  const actor = does[0]!.do === 'end' ? undefined : unitById(b, (does[0] as Extract<Command, { do: 'move' }>).id)!;
  if (who !== null && who !== actor?.id) return 'somebody else does it';
  if (who !== null && !text.includes(nameOf(actor!))) return 'does not say who';
  const strike = does.at(-1)!;
  const foes = b.units.filter(({ side }) => side === 'foe');
  /** The creatures whose name comes first. There may be several of a kind. */
  const named = foes.filter((foe) => text.startsWith(nameOf(foe)));
  const [subject] = [...b.units.filter(({ side }) => side === 'crew'), ...[wardOf(b) ?? []].flat()].filter((one) => text.startsWith('side' in one ? nameOf(one) : WARDS[wardOf(b)!.kind].name));
  const less = (id: number): boolean => hpOf(night, id) > hpOf(idle, id);
  const happens = (what: (event: Event) => boolean, ids = named): boolean => ids.some(({ id }) => all.some((event) => 'id' in event && event.id === id && what(event)));
  const hurt = (...causes: string[]) => (event: Event): boolean => event.t === 'hurt' && causes.includes(event.cause ?? '');
  const beside = (from: Battle, cells: readonly Cell[]): number => Math.min(...cells.map((cell) => distances(b, actor!, [cell])).flatMap((far) => from.units.filter(({ side }) => side === 'crew').map(({ x, y }) => far[y * b.w + x]!)));
  const chests = (from: Battle) => from.props.filter((prop) => prop.kind === 'crate');
  const checks: Record<HintKind, () => boolean> = {
    end: () => strike.do === 'end' && (!text.startsWith('Nobody is in danger') || b.units.every(({ side, id, hp }) => side === 'foe' || hpOf(idle, id) >= hp)),
    wins: () => last.result === 'won' && text.includes({ attack: 'blow', kindle: 'lamp', move: chests(b).length > chests(last).length ? 'chest' : 'step', pump: 'step', gift: 'step', end: '-' }[strike.do]) && (text.includes('without the dare') === (b.dare?.state === 'open' && last.dare?.state !== 'won')),
    home: () => b.goal.kind === 'exit' && terrain(last, unitById(last, who!)!) === 'exit',
    ward: () => hpOf(idle, wardOf(b)!.id) === 0 && (text.includes('can begin') || hpOf(night, wardOf(b)!.id) > 0),
    falls: () => !unitById(idle, subject!.id) && (text.includes('can begin') ? foes.some(({ id, hp }) => hpOf(last, id) < hp) || happens(({ t }) => t === 'push', foes) : unitById(night, subject!.id) !== undefined) && (!/somebody will fall|Somebody else/.test(text) || b.units.some(({ side, id }) => side === 'crew' && !unitById(night, id))),
    dare: () => b.dare?.state === 'open' && last.result === 'playing' && night.dare?.state !== 'failed',
    goalLamp: () => b.props.some(({ id, lit }) => lit && !idle.props.some((prop) => prop.id === id && prop.lit) && night.props.some((prop) => prop.id === id && prop.lit)),
    chest: () => last.crates > b.crates,
    lamp: () => strike.do === 'kindle', pump: () => strike.do === 'pump',
    health: () => hpOf(last, who!) > actor!.hp,
    hurt: () => hpOf(idle, subject!.id) < hpOf(b, subject!.id) && less(subject!.id),
    toChest: () => beside(last, chests(b)) < beside(b, chests(b)) && (!text.startsWith('One') || chests(b).length === 1) && (!text.includes('nearest') || beside({ ...b, units: [actor!] }, chests(b)) <= beside(b, chests(b))),
    toLamp: () => { const dark = goalLamps(b).filter(({ lit }) => !lit); return beside(last, dark) < beside(b, dark) && (!text.startsWith('One') || dark.length === 1) && (!text.includes('nearest') || beside({ ...b, units: [actor!] }, dark) <= beside(b, dark)); },
    water: () => happens((event) => event.t === 'splash' || (event.t === 'die' && event.drowned)),
    own: () => then.events.some((event, i) => event.t === 'hurt' && event.cause === undefined && named.some(({ id }) => id === event.id) && foes.some(({ id }) => { const by = then.events.slice(0, i).reverse().find(({ t }) => t === 'attack'); return by?.t === 'attack' && by.id === id && id !== event.id; })),
    barrel: () => events.some(({ t }) => t === 'boom') && foes.some(({ id, hp }) => hpOf(last, id) < hp),
    fire: () => happens(hurt('fire')), sharp: () => happens(hurt('spikes')), stuck: () => happens(({ t }) => t === 'stuck'),
    several: () => foes.filter(({ id, hp }) => hpOf(last, id) < hp).length > 1,
    crash: () => happens(hurt('crash')),
    light: () => named.some((foe) => { const later = unitById(last, foe.id); return !isLit(b, foe) && later !== undefined && isLit(last, later); }),
    fells: () => named.some(({ id }) => !unitById(night, id) && unitById(idle, id)) || named.some(({ id }) => !unitById(last, id)),
    reach: () => named.some(({ id, hp }) => hpOf(last, id) < hp),
    keg: () => last.props.filter((prop) => prop.kind === 'barrel').length > b.props.filter((prop) => prop.kind === 'barrel').length,
    help: () => hpOf(last, subject!.id) > hpOf(b, subject!.id) || (unitById(b, subject!.id)?.held?.length ?? 0) > (unitById(last, subject!.id)?.held?.length ?? 0),
    ring: () => then.events.filter(({ t }) => t === 'emerge').length < now.events.filter(({ t }) => t === 'emerge').length,
    sea: () => unitById(last, who!)!.y !== actor!.y,
    self: () => hpOf(idle, who!) < actor!.hp && less(who!) && (!text.includes('can still get out of it') || hpOf(night, who!) >= actor!.hp),
    exit: () => { const gate = b.terrain.flatMap((ground, i): Cell[] => (ground === 'exit' ? [{ x: i % b.w, y: Math.floor(i / b.w) }] : [])); return beside({ ...last, units: [unitById(last, who!)!] }, gate) < beside({ ...b, units: [actor!] }, gate); },
    closer: () => { const least = (from: Cell): number => Math.min(...foes.map((foe) => walk(foe, from))); return least(actor!) > 2 && least(unitById(last, who!)!) < least(actor!); },
    place: () => unitById(last, who!) !== undefined,
  };
  return checks[kind]() ? null : 'not true';
};

/** It gives away neither the attack nor a number, and it points at nothing but who and what it is about. */
const tells = ({ kind, text, lit, who }: Hint, b: Battle): string | null => {
  if (kind === 'end') return lit.length === 0 ? null : 'lights up something';
  const [attack] = Object.values(ATTACKS).filter(({ name }) => new RegExp(`\\b${name}\\b`, 'i').test(text));
  if (attack) return `names ${attack.name}`;
  if (/\d|−|undefined|\{/.test(text)) return 'has a number';
  if ((text.match(/[.?](?= |$)/g) ?? []).length > 3) return 'is too long';
  if (who !== null && !lit.some(({ x, y }) => x === unitById(b, who)!.x && y === unitById(b, who)!.y)) return 'does not light up who';
  // An empty cell would be where to go.
  const empty = lit.find((cell) => ![...b.units, ...b.props, ...b.marks].some((one) => one.x === cell.x && one.y === cell.y) && terrain(b, cell) !== 'exit');
  return empty ? 'lights up an empty cell' : null;
};

describe('what the light bulb says', () => {
  it('is true on many boards of all missions, and gives no attack, no cell and no number away', () => {
    const wrong: string[] = [];
    const kinds = new Map<HintKind, number>();
    let boards = 0;
    for (const [m, mission] of ALL_MISSIONS.entries()) {
      for (const level of ['steady', 'grim'] as const) {
        const random = new Random(m * 31 + level.length);
        let b = createBattleOf(mission, level, m);
        for (let n = 0; n < 9 && b.result === 'playing'; n++) {
          const does = atOnce(goodMove(b))?.does ?? [{ do: 'end' } as const];
          const before = JSON.stringify(b);
          const hint = hintOf(b, does);
          boards++;
          kinds.set(hint.kind, (kinds.get(hint.kind) ?? 0) + 1);
          const fault = untrue(b, does, hint) ?? tells(hint, b) ?? (JSON.stringify(b) === before ? null : 'changes the board') ?? (JSON.stringify(hintOf(b, does)) === JSON.stringify(hint) ? null : 'is another one the next time');
          if (fault) wrong.push(`${mission.id} ${level} turn ${b.turn}: ${hint.kind} "${hint.text}" ${fault}: ${JSON.stringify(does)}`);
          // Sometimes somebody walks anywhere, so that people get into trouble.
          const free = b.units.filter(({ side, moved }) => side === 'crew' && !moved);
          const cells = free[0] && random.int(0, 2) === 0 ? reachable(b, free[0]).filter(({ path }) => path.length > 0) : [];
          b = run(b, cells.length > 0 ? { do: 'move', id: free[0]!.id, to: (({ x, y }) => ({ x, y }))(random.pick(cells)) } : random.int(0, 3) === 0 ? { do: 'end' } : does[0]!).battle;
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(boards).toBeGreaterThan(300);
    expect(kinds.size).toBeGreaterThan(14);
  }, 180_000);

  const said = (b: Battle): Hint => hintOf(b, atOnce(goodMove(b))?.does ?? [{ do: 'end' }]);

  it('puts whoever falls first, and lights up the two whom it is about', () => {
    const b = declare(scene(['M....', '.s...', 'J...H']), 'shuck', 'pinch', { dir: 2 });
    Object.assign(find(b, 'juno'), { x: 1, y: 2, hp: 1, moved: true, acted: true });
    find(b, 'shuck').hp = 1;
    Object.assign(find(b, 'hessel'), { moved: true, acted: true });
    expect(said(b)).toEqual({ kind: 'falls', text: 'Juno will fall if nothing is done. Mara can prevent it.', who: find(b, 'mara').id, lit: [{ x: 0, y: 0, size: 1 }, { x: 1, y: 2, size: 1 }] });
  });

  it('asks who it is when one blow wins, and lights up only the creature', () => {
    const b = scene(['M...', '.s..'], { goal: { kind: 'clear' } });
    find(b, 'shuck').hp = 1;
    b.waves = {};
    expect(said(b)).toEqual({ kind: 'wins', text: 'One blow wins this mission. Who strikes it?', who: null, lit: [{ x: 1, y: 1, size: 1 }] });
  });

  it('says that the turn can end where nobody is in danger, and that there is no way out where there is none', () => {
    const b = scene(['M....', '.....', '....s']);
    expect(hintOf(b, [{ do: 'end' }])).toEqual({ kind: 'end', text: 'Nobody is in danger here. You can end the turn.', who: null, lit: [] });
    Object.assign(declare(b, 'shuck', 'pinch', { dir: 3 }).units.find(({ kind }) => kind === 'mara')!, { x: 3, y: 2, hp: 1 });
    expect(hintOf(b, [{ do: 'end' }]).text).toBe('I see no way out. This turn will be the end of: Mara.');
  });
});
