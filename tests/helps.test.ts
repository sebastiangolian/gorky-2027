import { describe, expect, it } from 'vitest';
import { allowed, createFoe, floodIn, open, run } from '../src/game/battle';
import { AIDS, at, distances, isAid, pumpBy, reachable, shining, targets, terrain, wardOf } from '../src/game/board';
import { finish, isCharted, isOpen, lose, newCampaign, unlose, wayTo, type Campaign } from '../src/game/campaign';
import { dareById, DARES } from '../src/game/dares';
import { readDeeds, witness, type Deed } from '../src/game/deeds';
import type { Harm } from '../src/game/falls';
import { away, BOLT, helpAt, helped, HELPS, helpsIn, helpsThere, HINDERS, tipsAfter } from '../src/game/helps';
import { endingOf, HINDSIGHT, hindsight, seaWon } from '../src/game/hindsight';
import { ALL_MISSIONS, missionById, STORY, type Mission } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle } from '../src/game/state';
import { about } from '../src/lessons';
import { why } from '../src/reach';
import { readCampaign, loadBattle, saveBattle } from '../src/store';
import { declare, find, has, play, scene } from './helpers';

const won = (...ids: string[]): Campaign => ({ ...newCampaign('steady'), stars: Object.fromEntries(ids.map((id) => [id, 2])) });
const begin = (mission: Mission, campaign: Campaign, grim = false): Battle => createBattle(helped(mission, helpsIn(campaign, mission)), mission.crew.map(recruit), 7, grim ? 'grim' : 'steady');
const place = (id: string): number => { const { opens } = missionById(id)!; return opens ? STORY.findIndex((one) => one.id === opens) + 0.5 : STORY.findIndex((one) => one.id === id); };

describe('one mission helps another', () => {
  it.each(HELPS.map((help) => [help.id, help] as const))('%s: can be had before it is needed, lies where there is room, and somebody is there to say so', (_, { from, to, kind, cells, who }) => {
    const mission = missionById(to)!;
    expect(missionById(from)).toBeDefined();
    expect(place(from)).toBeLessThan(place(to));
    // On its way there everybody can have been in the first one.
    if (missionById(from)!.opens) expect(isOpen(won(...STORY.slice(0, place(to)).map(({ id }) => id)), missionById(from)!)).toBe(true);
    const old = cells.map(({ x, y }) => mission.map[y]![x]!);
    const fits: Partial<Record<typeof kind, string>> = { raft: '%', line: '~', crystals: '%', bolt: '.A', lamp: '.l' };
    for (const letter of old) expect(fits[kind] ?? '.').toContain(letter);
    expect(mission.crew).toContain(who);
    // These are found by what they are, not by where they lie (`spots`): one that the mission had of its own would be taken for the gift.
    if (kind === 'pump' || Object.hasOwn(AIDS, kind)) for (const level of ['calm', 'steady', 'grim'] as const) expect(createBattle(mission, [], 7, level).props.some((prop) => prop.kind === kind), level).toBe(false);
    // Whoever stays in the camp for a dare cannot point at anything.
    expect(DARES[to]?.some((dare) => dare.kind === 'few' && dare.who === who)).toBeFalsy();
  });

  it('changes nothing for whoever has not been there, and nothing at all where nothing helps', () => {
    for (const mission of ALL_MISSIONS) {
      expect(helped(mission, helpsIn(newCampaign('steady'), mission))).toBe(mission);
      const all = won(...ALL_MISSIONS.map(({ id }) => id));
      if (!HELPS.some(({ to }) => to === mission.id)) expect(begin(mission, all)).toEqual(begin(mission, newCampaign('steady')));
    }
  });

  it('only helps: every way, chest, lamp and creature of the mission is still there', () => {
    for (const id of new Set(HELPS.map(({ to }) => to))) {
      const mission = missionById(id)!;
      const [before, after] = [newCampaign('steady'), won(...ALL_MISSIONS.map((one) => one.id))].map((campaign) => begin(mission, campaign)) as [Battle, Battle];
      const many = (b: Battle, kind: string): number => b.props.filter((prop) => prop.kind === kind).length;
      expect(many(after, 'crate')).toBe(many(before, 'crate'));
      expect(many(after, 'barrel')).toBe(many(before, 'barrel'));
      expect(after.waves).toEqual(before.waves);
      expect(after.units.map(({ kind, x, y }) => [kind, x, y])).toEqual(before.units.map(({ kind, x, y }) => [kind, x, y]));
      expect(after.gates).toEqual(before.gates);
      // Whatever could be reached before still can be.
      const cells = (b: Battle): number => { const far = distances({ ...b, units: [] }, b.units[0]!, [b.units[0]!]); return b.props.filter(({ kind }) => kind === 'crate').filter(({ x, y }) => far[y * b.w + x]! < 99).length + b.terrain.filter((kind, i) => kind === 'exit' && far[i]! < 99).length; };
      expect(cells(after), id).toBe(cells(before));
      // And it can be asked about, for as long as it is there.
      for (const one of helpsIn(won(...ALL_MISSIONS.map((other) => other.id)), mission)) for (const cell of one.cells) {
        // Crystals that a lamp of the mission lights from the start say what has to happen first.
        const lit = one.kind === 'crystals' && shining(after).includes(at(after, cell));
        expect(about(after, cell)?.text ?? one.text).toContain(lit ? 'They shine now. When they go dark' : one.text);
      }
    }
  });

  it('stays away from a dare that it would make harder, and only from that one', () => {
    for (const [id, helps] of Object.entries(HINDERS)) {
      const dare = dareById(id)!;
      const [mission] = ALL_MISSIONS.filter((one) => DARES[one.id]?.includes(dare));
      const all = won(...ALL_MISSIONS.map((one) => one.id));
      expect(helps.every((one) => HELPS.some((help) => help.id === one && help.to === mission!.id)), id).toBe(true);
      expect(away(all, mission!, dare).map((one) => one.id)).toEqual(helps);
      expect(helpsIn(all, mission!, dare).some((one) => helps.includes(one.id))).toBe(false);
      expect(away(all, mission!)).toEqual([]);
      expect(helpsIn(all, mission!).filter((one) => helps.includes(one.id))).toHaveLength(helps.length);
      expect(wayTo(won(...STORY.slice(0, place(mission!.id)).map((one) => one.id)), mission!, dare)).toBeUndefined();
    }
  });

  it('holds the water back for the turn in which somebody works the pump, once, and at the price of the action', () => {
    const start = scene(['...', '.p.', '.M.', '...', '..R', '...'], { flood: 1, goal: { kind: 'exit' } });
    const pump = start.props[0]!;
    const work = { do: 'pump', id: find(start, 'mara').id, pump: pump.id } as const;
    const wet = (b: Battle): number => b.terrain.filter((kind) => kind === 'water').length;
    expect(allowed(start, { ...work, id: find(start, 'rook').id })).toBe(false);
    const worked = play(start, work);
    expect([find(worked, 'mara').acted, find(worked, 'mara').moved, floodIn(worked)]).toEqual([true, false, 1]);
    // Not a second time, and nobody else either.
    expect(pumpBy(worked, find(worked, 'mara'))).toBeUndefined();
    let b: Battle = worked;
    const rows = [1, 2, 3].map(() => { b = play(b, { do: 'end' }); return wet(b); });
    expect(rows).toEqual([0, 3, 6]);
    // Without it: a row in every turn.
    expect(wet(play(start, { do: 'end' }))).toBe(3);
    // Where no row would go under there is nothing to hold back.
    expect(allowed({ ...start, flood: 3 }, work)).toBe(false);
    expect(allowed({ ...start, flood: null }, work)).toBe(false);
  });

  it('takes a creature down with the raft, however heavy it is, and carries people', () => {
    const start = scene(['.......', 'h...=..', '.......', '....M..']);
    const ram = declare(start, 'hullback', 'ram', { dir: 1 });
    const after = play(ram, { do: 'end' });
    expect(has(after, 'hullback')).toBe(false);
    expect(after.events).toContainEqual({ t: 'die', id: find(start, 'hullback').id, drowned: true });
    expect(terrain(after, { x: 4, y: 1 })).toBe('water');
    // Somebody on it stops the charge in front of it.
    const bait = declare(scene(['.......', 'h...M..', '.......']), 'hullback', 'ram', { dir: 1 });
    bait.terrain[1 * 7 + 4] = 'raft';
    const hit = play(bait, { do: 'end' });
    expect(hit.events.find(({ t }) => t === 'move')).toMatchObject({ path: [{ x: 1 }, { x: 2 }, { x: 3 }] });
    expect([find(hit, 'mara').x, terrain(hit, { x: 4, y: 1 })]).toEqual([6, 'raft']);
    // Nobody but people walks onto it.
    expect(reachable(start, find(start, 'mara')).some(({ x, y }) => x === 4 && y === 1)).toBe(true);
    expect(reachable(start, find(start, 'hullback'), 9).some(({ x, y }) => x === 4 && y === 1)).toBe(false);
    // A push does the same, but what flies does not touch it.
    const shove = (foe: string) => play(scene(['.......', `.M${foe}=...`, '.......']), { do: 'attack', id: 1, attack: 'hook', at: { x: 2, y: 1 } });
    expect([has(shove('d'), 'drudge'), terrain(shove('d'), { x: 3, y: 1 })]).toEqual([false, 'water']);
    expect(terrain(shove('k'), { x: 3, y: 1 })).toBe('raft');
  });

  it('says what the water does when it does it, also in a battle from before the pump had to be worked', () => {
    const mission = missionById('cisterns')!;
    const now = begin(mission, won('rope'));
    expect(tipsAfter(mission.tips!, begin(mission, won()))).toBe(mission.tips);
    expect(tipsAfter(mission.tips!, now)).toBe(mission.tips);
    const old = { ...now, flood: 2, props: now.props.filter(({ kind }) => kind !== 'pump') };
    expect(Object.keys(tipsAfter(mission.tips!, old))).toEqual(['2', '4']);
    expect(Object.keys(tipsAfter(mission.tips!, old, [old, old]))).toEqual(['2', '4']);
  });

  it('says it in the same turn when the page is opened again after the sea has taken the pump, worked or not', () => {
    const mission = missionById('cisterns')!;
    const rested = (b: Battle): Battle => ({ ...b, units: b.units.map((unit) => (unit.side === 'crew' ? { ...unit, hp: 99, maxHp: 99 } : unit)) });
    const start = rested(begin(mission, won('rope')));
    const pump = start.props.find(({ kind }) => kind === 'pump')!;
    const beside: Battle = { ...start, units: start.units.map((unit) => (unit.kind === 'mara' ? { ...unit, x: pump.x + 1, y: pump.y } : unit)) };
    for (const first of [start, play(beside, { do: 'pump', id: find(beside, 'mara').id, pump: pump.id })]) {
      let b: Battle = first;
      const turns = [start];
      while (b.props.some(({ kind }) => kind === 'pump')) turns.push((b = rested(play(b, { do: 'end' }))));
      expect(b.turn).toBeLessThan(5);
      expect(tipsAfter(mission.tips!, b, turns)).toBe(mission.tips);
    }
    // A code brings no turns.
    const gone = rested(play(rested(play(start, { do: 'end' })), { do: 'end' }));
    expect([gone.turn, gone.props.some(({ kind }) => kind === 'pump'), tipsAfter(mission.tips!, gone)[3]]).toEqual([3, false, mission.tips![3]]);
  });

  it('says how many gaps the mooring line closes, and how many there are', () => {
    const mission = missionById('patience')!;
    const gaps = (b: Battle): number => b.terrain.filter((kind, i) => kind === 'water' && [0, b.w - 1].includes(i % b.w)).length;
    expect([won(), won('constance')].map((campaign) => gaps(begin(mission, campaign)))).toEqual([6, 2]);
    expect(HELPS.find(({ kind }) => kind === 'line')!.text).toBe('It closes four of the six gaps in the rail.');
  });

  it('leaves Number Nine with less health than she could have, on every level', () => {
    for (const grim of [false, true]) {
      const nine = begin(missionById('nine')!, won('shift'), grim).units.find(({ kind }) => kind === 'auger')!;
      expect(nine.maxHp - nine.hp).toBe(BOLT);
    }
  });

  it('gives health back once, and only to whoever has lost some', () => {
    const start = scene(['.M.R.', '.....']);
    const tin = { id: 900, kind: 'medicine' as const, x: 1, y: 1, lit: false };
    const b: Battle = { ...start, props: [tin] };
    const walk = (now: Battle, kind: 'mara' | 'rook') => run(now, { do: 'move', id: find(now, kind).id, to: { x: 1, y: 1 } });
    expect(walk(b, 'mara').battle.props).toHaveLength(1);
    find(b, 'mara').hp = 2;
    const { battle, events } = walk(b, 'mara');
    expect(find(battle, 'mara').hp).toBe(5);
    expect(battle.props).toEqual([]);
    expect(events.map(({ t }) => t)).toEqual(expect.arrayContaining(['gone', 'heal']));
    expect(battle.crates).toBe(0);
    expect(isAid(tin)).toBe(true);
  });

  it('a pump from before it was moved can still be asked about where it stands', () => {
    const now = begin(missionById('cisterns')!, won('rope'));
    const old = { ...now, props: now.props.map((prop) => (prop.kind === 'pump' ? { ...prop, x: 4, y: 2 } : prop)) };
    expect([helpAt(old, { x: 4, y: 2 })?.kind, helpAt(old, { x: 5, y: 9 }), helpsThere(old).map(({ kind }) => kind)]).toEqual(['pump', undefined, ['pump']]);
    expect(about(old, { x: 4, y: 2 })?.text).toContain('the sea takes no row');
  });

  it('puts the basket where The Undertow does not reach it with Crush or Surge', () => {
    const b = begin(missionById('lamp')!, won('rope'));
    const [{ cells: [cell], says }] = HELPS.filter(({ id }) => id === 'rope-lamp') as [(typeof HELPS)[number]];
    const boss = find(b, 'undertow');
    const under = (['crush', 'surge'] as const).flatMap((id) => targets(b, boss, id));
    expect(under.length).toBeGreaterThan(20);
    expect(under.some(({ x, y }) => x === cell!.x && y === cell!.y)).toBe(false);
    // A phone held sideways turns the board: left and right mean nothing there.
    expect(says).not.toMatch(/left|right/);
  });

  it('a basket from before it was moved can still be asked about where it lies', () => {
    const now = begin(missionById('lamp')!, won('rope'));
    const old = { ...now, props: now.props.map((prop) => (prop.kind === 'basket' ? { ...prop, x: 3, y: 6 } : prop)) };
    expect([helpAt(old, { x: 3, y: 6 })?.kind, helpAt(old, { x: 5, y: 4 }), helpsThere(old).map(({ kind }) => kind)]).toEqual(['basket', undefined, ['basket']]);
    expect(about(old, { x: 3, y: 6 })?.text).toContain('3 health');
    expect(helpsThere({ ...now, props: now.props.filter(({ kind }) => kind !== 'basket') })).toEqual([]);
  });

  it('is not talked about any more when the sea has taken it', () => {
    let b = begin(missionById('cisterns')!, won('rope'));
    const cell = { x: 5, y: 9 };
    expect(helpAt(b, cell)?.kind).toBe('pump');
    b = { ...b, units: b.units.filter(({ side }) => side === 'crew').map((unit) => ({ ...unit, y: 0 })), waves: {}, marks: [], goal: { kind: 'survive', turns: 99 } };
    for (let i = 0; i < 9; i++) b = play(b, { do: 'end' });
    expect(terrain(b, cell)).toBe('water');
    expect(helpAt(b, cell)).toBeUndefined();
  });

  it('is kept with a battle, and a battle from before knows nothing of it', () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
    const save = (battle: Battle): Battle => { saveBattle('mission', { mission: 'toll', theme: 'chapel', battle, rewinds: 1 }, storage); return loadBattle('mission', storage)!.battle; };
    expect(save(begin(missionById('toll')!, won('store'))).helps).toEqual(['store-toll']);
    expect(save({ ...begin(missionById('toll')!, won('store')), helps: ['nobody', 'store-toll'] }).helps).toEqual(['store-toll']);
    expect(save(begin(missionById('toll')!, won()))).not.toHaveProperty('helps');
  });
});

describe('a defeat opens a way', () => {
  it('to one that can be had right now, one at a time and never twice', () => {
    const raking = missionById('raking')!;
    const lost = won('landfall', 'road', 'infirmary', 'boilers', 'toll');
    expect(wayTo(lost, raking)?.id).toBe('office-raking');
    // Its place has to be open.
    expect(wayTo(won('landfall', 'road', 'infirmary', 'boilers'), raking)).toBeUndefined();
    expect(wayTo({ ...lost, ways: ['office-raking'] }, raking)).toBeUndefined();
    expect(wayTo({ ...lost, stars: { ...lost.stars, office: 1 } }, raking)).toBeUndefined();
    const lamp = missionById('lamp')!;
    const late = won(...STORY.slice(0, 11).map(({ id }) => id));
    expect(wayTo(late, lamp)?.from).toBe('gallery');
    expect(wayTo({ ...late, ways: ['gallery-lamp'] }, lamp)?.from).toBe('rope');
    expect(wayTo(lost, missionById('engine')!)).toBeUndefined();
  });

  it('for everything that can be missing, and the way is on a chart that is there', () => {
    for (const { from, to, way } of HELPS) {
      const mission = missionById(from)!;
      expect(way !== undefined, from).toBe(mission.opens !== undefined);
      const then = won(...STORY.slice(0, place(to)).map(({ id }) => id));
      if (mission.opens) expect([isOpen(then, mission), isCharted(then, mission)], from).toEqual([true, true]);
    }
  });

  it('is kept, and forgotten with the defeat that was taken back', () => {
    const before = won('landfall');
    const after: Campaign = { ...lose(before, missionById('raking')!, 'ward'), ways: ['office-raking'] };
    expect(readCampaign(JSON.parse(JSON.stringify(after)))?.ways).toEqual(['office-raking']);
    expect(readCampaign({ ...after, ways: ['nowhere', 7] })).not.toHaveProperty('ways');
    expect(unlose(after, before).ways).toBeUndefined();
    expect(unlose({ ...after, ways: ['store-toll', 'office-raking'] }, { ...before, ways: ['store-toll'] }).ways).toEqual(['store-toll']);
  });

  it('and whoever wins there is told once what they have now', () => {
    const office = missionById('office')!;
    const battle: Battle = { ...begin(office, won()), result: 'won' };
    expect(finish(won('toll'), office, battle).reward.helps.map(({ to }) => to)).toEqual(['raking', 'causeway']);
    expect(finish(won('toll', 'office'), office, battle).reward.helps).toEqual([]);
  });
});

describe('what is said of the helps', () => {
  it('the raft goes down with whatever is thrown onto it, but not with what flies, and says so', () => {
    const start = begin(missionById('causeway')!, won('office'));
    const mara = { ...find(start, 'mara'), x: 3, y: 6 };
    const stays = (kind: 'shuck' | 'wickeater'): boolean => {
      const foe = { ...createFoe(start, kind, { x: 4, y: 6 }), hp: 9, maxHp: 9 };
      const { battle, events } = run({ ...start, units: [mara, foe] }, { do: 'attack', id: mara.id, attack: 'hook', at: { x: 4, y: 6 } });
      expect(events.some((event) => event.t === 'push' && event.to.x === 5 && event.to.y === 6)).toBe(true);
      return battle.units.some((unit) => unit.kind === kind);
    };
    expect([stays('shuck'), stays('wickeater')]).toEqual([false, true]);
    expect(HELPS.find(({ id }) => id === 'office-causeway')!.text).toMatch(/goes down with it, unless it flies\.$/);
  });

  it('a creature behind the pump is out of reach because the pump is in the way', () => {
    const start = begin(missionById('cisterns')!, won('rope'));
    const mara = { ...find(start, 'mara'), x: 4, y: 9 };
    const b: Battle = { ...start, units: [mara] };
    const foe = createFoe(b, 'shuck', { x: 6, y: 9 });
    b.units.push(foe);
    expect(why(b, mara, 'harpoon', foe)).toBe('The pump is in the way.');
  });
});

describe('after a defeat', () => {
  const beaten = (rest: Partial<Battle>): Battle => ({ ...open(scene(['M.R'])), result: 'lost', ...rest });

  /** Lost, after all of this happened to the crew. */
  const after = (harm: Harm, rest: Partial<Battle> = {}, done: Deed[] = []): Battle => beaten({ deeds: { done, opened: [], struck: [], hurt: true, harm }, ...rest });

  it('the crew knows what took most of the health in the whole battle, and says nothing when nothing did', () => {
    expect(endingOf(after({ pinch: 6, sea: 9, slam: 3 }))).toBe('sea');
    expect(endingOf(after({ explosion: 3, burst: 4, pinch: 6 }))).toBe('blast');
    expect(endingOf(after({ deck: 5, pinch: 2 }))).toBe('deck');
    // One creature, two attacks, two answers.
    expect(endingOf(after({ crush: 8, peal: 4 }))).toBe('crush');
    expect(endingOf(after({ crush: 2, peal: 4 }))).toBe('peal');
    expect(endingOf(after({ bore: 3, spoil: 8 }))).toBe('spoil');
    // Two alike, a bit of everything, a thing without an answer, or a battle from an older version.
    for (const harm of [{ pinch: 6, slam: 6 }, { pinch: 5, slam: 4, sea: 4, spit: 3 }, { fire: 9, pinch: 2 }, {}]) expect(endingOf(after(harm))).toBe('again');
    expect(endingOf(beaten({}))).toBe('again');
    expect(endingOf(after({ pinch: 9 }, { fallen: ['tam'] }))).toBe('child');
    const guarded = begin(missionById('raking')!, won());
    wardOf(guarded)!.hp = 0;
    expect(endingOf(guarded)).toBe('ward');
  });

  it('many are only many when they are, and a lamp counts when it was lit', () => {
    const foes = (n: number): Partial<Battle> => ({ fallen: ['mara', 'rook', 'juno'], units: Array.from({ length: n }, () => find(scene(['s..']), 'shuck')) });
    expect([1, 3, 4].map((n) => endingOf(after({}, foes(n))))).toEqual(['again', 'again', 'many']);
    expect(endingOf(after({}, foes(9), [{ what: 'out' }]))).toBe('out');
    const channel = begin(missionById('channel')!, won());
    const dark = { props: channel.props, goal: channel.goal };
    expect(endingOf(after({ pinch: 9 }, dark))).toBe('unlit');
    expect(endingOf(after({ pinch: 9 }, { ...dark, props: channel.props.map((prop, i) => ({ ...prop, lit: i === 0 })) }))).toBe('pinch');
    // They were lit, and are out again.
    const { deeds } = after({ pinch: 9 });
    expect(endingOf(beaten({ ...dark, deeds: { ...deeds!, out: 3 } }))).toBe('pinch');
  });

  it('the sea was faster only if it took most, and somebody in the end', () => {
    const blows = [{ amount: 2, cause: 'sea' as const }, { amount: 3, by: 'shuck' as const, with: 'pinch' as const }];
    const fell = (harm: Harm, ...what: typeof blows): boolean => seaWon(after(harm, { falls: [{ kind: 'mara', turn: 3, sea: false, blows: what }] }));
    expect(fell({ sea: 9, pinch: 4 }, ...blows)).toBe(true);
    expect(fell({ sea: 9, pinch: 4 }, blows[1]!)).toBe(false);
    // It only wetted those who were already beaten.
    expect(fell({ sea: 2, pinch: 9 }, ...blows)).toBe(false);
  });

  it('every blow is counted, also in turns in which nobody falls, and is kept with the battle', () => {
    const turn = (b: Battle): Battle => { const { battle, events } = run(b, { do: 'end' }); battle.deeds = witness(b, { do: 'end' }, events, battle); return battle; };
    // The sea wets two people and beats nobody.
    const low = scene(['.....', '.....', 'MR...'], { flood: 1 });
    expect(turn(low).deeds!.harm).toEqual({ sea: 4 });
    // Whoever is thrown against a wall has the attack to thank for that as well.
    const wall = declare(scene(['T....', '.....', '.M...', '.#...']), 'toll', 'crush', { dir: 2 });
    expect(turn(wall).deeds!.harm).toEqual({ crush: 3 });
    const deck = scene(['M~...'], { heel: { every: 1, to: 1 } });
    expect(turn(deck).deeds!.harm).toEqual({ deck: 2 });
    expect(readDeeds(JSON.parse(JSON.stringify(turn(deck).deeds)))!.harm).toEqual({ deck: 2 });
    // Nobody knows what happened before in a battle that is older than this.
    const { harm: _, ...old } = turn(deck).deeds!;
    expect(turn({ ...deck, deeds: old }).deeds!.harm).toBeUndefined();
  });

  it('somebody who is there says so, only in that mission, and not after it has been won', () => {
    const toll = missionById('toll')!;
    const lost = lose(won('landfall'), toll, 'peal');
    expect(hindsight(lost, toll, ['mara', 'rook', 'juno'])).toEqual({ who: 'juno', text: HINDSIGHT.peal[1] });
    expect(hindsight(lost, toll, ['mara', 'rook'])?.who).toBe('mara');
    expect(hindsight(lost, missionById('raking')!, ['mara'])).toBeNull();
    expect(finish(lost, toll, { ...begin(toll, lost), result: 'won' }).campaign.ended).toBeUndefined();
    // Whoever takes a turn back has not lost.
    expect(unlose(lost, won('landfall')).ended).toBeUndefined();
    expect(readCampaign(JSON.parse(JSON.stringify(lost)))?.ended).toEqual({ of: 'toll', how: 'peal' });
    expect(readCampaign({ ...lost, ended: { of: 'toll', how: 'boredom' } })).not.toHaveProperty('ended');
  });
});
