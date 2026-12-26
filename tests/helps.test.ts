import { describe, expect, it } from 'vitest';
import { floodIn, open, run } from '../src/game/battle';
import { distances, isAid, terrain, wardOf } from '../src/game/board';
import { finish, isOpen, lose, newCampaign, unlose, type Campaign } from '../src/game/campaign';
import { dareById, DARES } from '../src/game/dares';
import { readDeeds, witness, type Deed } from '../src/game/deeds';
import type { Harm } from '../src/game/falls';
import { away, BOLT, helpAt, helped, HELPS, helpsIn, HINDERS, tipsAfter } from '../src/game/helps';
import { endingOf, HINDSIGHT, hindsight, seaWon } from '../src/game/hindsight';
import { ALL_MISSIONS, missionById, STORY, type Mission } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle } from '../src/game/state';
import { about } from '../src/lessons';
import { readCampaign, loadBattle, saveBattle } from '../src/store';
import { declare, find, play, scene } from './helpers';

const won = (...ids: string[]): Campaign => ({ ...newCampaign('steady'), stars: Object.fromEntries(ids.map((id) => [id, 2])) });
const begin = (mission: Mission, campaign: Campaign, grim = false): Battle => createBattle(helped(mission, helpsIn(campaign, mission)), mission.crew.map(recruit), 7, grim);
const place = (id: string): number => { const { opens } = missionById(id)!; return opens ? STORY.findIndex((one) => one.id === opens) + 0.5 : STORY.findIndex((one) => one.id === id); };

describe('one mission helps another', () => {
  it.each(HELPS.map((help) => [help.id, help] as const))('%s: can be had before it is needed, lies where there is room, and somebody is there to say so', (_, { from, to, kind, cells, who }) => {
    const mission = missionById(to)!;
    expect(missionById(from)).toBeDefined();
    expect(place(from)).toBeLessThan(place(to));
    // On its way there everybody can have been in the first one.
    if (missionById(from)!.opens) expect(isOpen(won(...STORY.slice(0, place(to)).map(({ id }) => id)), missionById(from)!)).toBe(true);
    const old = cells.map(({ x, y }) => mission.map[y]![x]!);
    const fits: Partial<Record<typeof kind, string>> = { raft: '~', line: '~', crystals: '%', bolt: '.A', lamp: '.l' };
    for (const letter of old) expect(fits[kind] ?? '.').toContain(letter);
    expect(mission.crew).toContain(who);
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
      for (const one of helpsIn(won(...ALL_MISSIONS.map((other) => other.id)), mission)) for (const cell of one.cells) expect(about(after, cell)?.text ?? one.text).toBe(one.text);
    }
  });

  it('holds the water back for one turn, and what is said about the water waits as well', () => {
    const mission = missionById('cisterns')!;
    expect([floodIn(begin(mission, newCampaign('steady'))), floodIn(begin(mission, won('rope')))]).toEqual([0, 1]);
    expect(Object.keys(tipsAfter(mission.tips!, ['rope-cisterns']))).toEqual(['2']);
    expect(tipsAfter(mission.tips!, undefined)).toBe(mission.tips);
  });

  it('stays away from a dare that it would make harder, and only from that one', () => {
    const mission = missionById('cisterns')!;
    const [drown, many] = ['cisterns-drown', 'cisterns-many'].map((id) => dareById(id)!);
    expect(helpsIn(won('rope'), mission, drown)).toEqual([]);
    expect(away(won('rope'), mission, drown).map(({ kind }) => kind)).toEqual(['pump']);
    expect(away(won(), mission, drown)).toEqual([]);
    expect([undefined, many].map((dare) => [helpsIn(won('rope'), mission, dare).length, away(won('rope'), mission, dare).length])).toEqual([[1, 0], [1, 0]]);
    for (const [dare, helps] of Object.entries(HINDERS)) for (const id of helps) expect(DARES[HELPS.find((help) => help.id === id)!.to]!.map((one) => one.id)).toContain(dare);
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

  it('is not talked about any more when the sea has taken it', () => {
    let b = begin(missionById('cisterns')!, won('rope'));
    expect(helpAt(b, { x: 0, y: 10 })?.kind).toBe('pump');
    b = play(play(b, { do: 'end' }), { do: 'end' });
    expect(terrain(b, { x: 0, y: 10 })).toBe('water');
    expect(helpAt(b, { x: 0, y: 10 })).toBeUndefined();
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
