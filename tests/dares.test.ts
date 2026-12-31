import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { daresOf, finish, hasDared, newCampaign, UPGRADES, type Campaign } from '../src/game/campaign';
import { byChance, DARE_COUNT, dareById, drift, dareNow, DARES, isMet, sent, taken, taskOf, tipsWith, type Dare } from '../src/game/dares';
import { witness } from '../src/game/deeds';
import { remember } from '../src/game/feats';
import { THINGS } from '../src/game/home';
import type { CrewKind } from '../src/game/kinds';
import { ALL_MISSIONS, missionById, STORY } from '../src/game/missions';
import type { Battle } from '../src/game/state';
import { PL } from '../src/lang/pl';
import { fates } from '../src/lessons';
import { loadBattle, readCampaign, saveBattle } from '../src/store';
import { pack } from '../src/travel';
import { standing } from '../src/ui/hud';
import { attack, declare, find, play, scene, game } from './helpers';
import { typical } from './typical';

const dares = (battle: Battle, dare: Partial<Dare> & Pick<Dare, 'kind'>): Battle => ({ ...battle, dare: taken({ id: 'here', n: 0, pays: 1, ...dare }) });
const before = (id: string): Campaign => typical(missionById(id)!, 'steady');
const all = Object.entries(DARES).flatMap(([mission, list]) => list.map((dare) => ({ mission: missionById(mission)!, dare })));

describe('a dare follows from the battle', () => {
  it('counts the health of the crew, and taking the turn back takes that back too', () => {
    const before = declare(dares(scene(['.....', '.Ms..', '.....']), { kind: 'hurt', n: 1 }), 'shuck', 'pinch', { dir: 3 });
    const after = play(before, { do: 'end' });
    expect(after.dare).toMatchObject({ count: 2, state: 'failed' });
    expect(before.dare).toMatchObject({ count: 0, state: 'open' });
    // What hurts a creature does not count, and what the crew can bear does not either.
    expect(attack(before, 'mara', 'hook', { x: 2, y: 1 }).dare).toMatchObject({ count: 0, state: 'open' });
    expect(play({ ...before, dare: { ...before.dare!, n: 2 } }, { do: 'end' }).dare).toMatchObject({ count: 2, state: 'open' });
  });

  it('counts the creatures that fall to one of their own, and nobody else', () => {
    const b = scene(['..ks...', '..b....', '.M...s.'], { goal: { kind: 'clear' } });
    const [wick, shuck, burr, far] = b.units.filter(({ side }) => side === 'foe');
    for (const one of [shuck!, burr!, far!]) one.hp = 1;
    shuck!.intents = [{ attack: 'pinch', aim: { dir: 3 } }];
    wick!.hp = 9;
    // The Shuck hits the Wick-eater, which bears it. The Burr blows itself up and takes the Shuck along. The last one burns.
    burr!.intents = [{ attack: 'burst', aim: { dir: 0 } }];
    b.fire[2 * b.w + 5] = 2;
    const after = play(dares(b, { kind: 'own', n: 1 }), { do: 'end' });
    expect(after.events.filter(({ t }) => t === 'die')).toHaveLength(3);
    expect(after.dare).toMatchObject({ count: 1, state: 'open' });
    expect(isMet(after.dare!)).toBe(true);
    // What the crew does is the work of the crew.
    const near = scene(['.....', '.Ms..', '....s'], { goal: { kind: 'clear' } });
    find(near, 'shuck').hp = 1;
    expect(attack(dares(near, { kind: 'own', n: 1 }), 'mara', 'hook', { x: 2, y: 1 }).dare).toMatchObject({ count: 0 });
  });

  it('writes down who has felled one, and gives up when somebody falls before that', () => {
    const b = scene(['.....', '.Ms..', '.Rs..', '....s'], { goal: { kind: 'clear' } });
    b.units = b.units.filter(({ side, kind }) => side === 'foe' || kind === 'mara' || kind === 'rook');
    for (const one of b.units) if (one.side === 'foe') one.hp = 1;
    const one = attack(dares(b, { kind: 'each', n: 2 }), 'mara', 'hook', { x: 2, y: 1 });
    expect(one.dare).toMatchObject({ count: 1, did: ['mara'], state: 'open' });
    const both = attack(one, 'rook', 'rivet', { x: 2, y: 2 });
    expect(both.dare).toMatchObject({ count: 2, did: ['mara', 'rook'], state: 'open' });
    expect(isMet(both.dare!)).toBe(true);
    const falls = (kind: 'mara' | 'rook') => {
      const now = structuredClone(one) as Battle;
      find(now, kind).hp = 1;
      now.fire[find(now, kind).y * now.w + find(now, kind).x] = 1;
      return play(now, { do: 'end' }).dare!.state;
    };
    expect(falls('rook')).toBe('failed');
    expect(falls('mara')).toBe('open');
  });

  it('counts the most that fell to one blow, with everything it sets off', () => {
    const b = scene(['s.....s', 'R..o...', '..s.s..', 'M......'], { goal: { kind: 'clear' } });
    for (const one of b.units) if (one.side === 'foe') one.hp = 1;
    const after = attack(dares(b, { kind: 'many', n: 2 }), 'rook', 'rivet', { x: 3, y: 1 });
    expect(after.dare).toMatchObject({ count: 2, state: 'open' });
    expect(isMet(after.dare!)).toBe(true);
    // Two blows are not one.
    const row = scene(['.....', '.Ms..', '.Rs..', '....s'], { goal: { kind: 'clear' } });
    for (const one of row.units) if (one.side === 'foe') one.hp = 1;
    expect(attack(attack(dares(row, { kind: 'many', n: 2 }), 'mara', 'hook', { x: 2, y: 1 }), 'rook', 'rivet', { x: 2, y: 2 }).dare).toMatchObject({ count: 1 });
  });

  it('sees lamps that are lit, put up and put out', () => {
    const b = scene(['.....', '.Rl..', '.....']);
    const lamp = b.props[0]!;
    const kindle = { do: 'kindle', id: find(b, 'rook').id, lamp: lamp.id } as const;
    expect(play(dares(b, { kind: 'dark' }), kindle).dare!.state).toBe('failed');
    expect(play(dares(b, { kind: 'lamps' }), kindle).dare!.state).toBe('open');
    expect(attack(dares(b, { kind: 'dark' }), 'rook', 'worklamp', { x: 1, y: 0 }).dare!.state).toBe('failed');
    const lit = declare(scene(['.....', 'M.Lk.', '.....']), 'wickeater', 'snuff', { dir: 3 });
    expect(play(dares(lit, { kind: 'lamps' }), { do: 'end' }).dare!.state).toBe('failed');
  });

  it('believes a battle from before anybody wrote down who dealt the last blow, and one with nobody in it stays as it is', () => {
    const b = { ...scene(['~t..M'], { goal: { kind: 'clear' } }), waves: {} };
    const dare = dares(b, { kind: 'last', who: 'mara' });
    expect(play(dare, { do: 'end' })).toMatchObject({ result: 'won', dare: { state: 'won' } });
    // The sea had the last one, not she. A break does not make anybody forget that.
    const kept = new Map<string, string>();
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
    saveBattle('mission', { mission: 'legs', theme: 'stage', rewinds: 1, battle: { ...dare, dare: { ...taken(DARES.legs![1]!), did: [] } } }, storage);
    const back = loadBattle('mission', storage)!.battle;
    expect(back.dare!.did).toEqual([]);
    expect(play(back, { do: 'end' }).dare!.state).toBe('failed');
  });

  it('asks who dealt the last blow', () => {
    const b = scene(['.....', '.Ms..', '.....'], { goal: { kind: 'clear' } });
    find(b, 'shuck').hp = 1;
    expect(attack(dares(b, { kind: 'last', who: 'mara' }), 'mara', 'hook', { x: 2, y: 1 }).dare!.state).toBe('won');
    expect(attack(dares(b, { kind: 'last', who: 'juno' }), 'mara', 'hook', { x: 2, y: 1 }).dare!.state).toBe('failed');
    // A fire is nobody's blow, and whoever has fallen deals none.
    b.fire[b.w + 2] = 1;
    expect(play(dares(b, { kind: 'last', who: 'mara' }), { do: 'end' })).toMatchObject({ result: 'won', dare: { state: 'failed' } });
    const burning = scene(['.....', '.M..s', '.R...'], { goal: { kind: 'clear' } });
    find(burning, 'mara').hp = 1;
    burning.fire[burning.w + 1] = 1;
    expect(play(dares(burning, { kind: 'last', who: 'mara' }), { do: 'end' }).dare!.state).toBe('failed');
  });

  it('counts those who drown, and a mission won too early is not a dare won', () => {
    const b = scene(['.....', '.Ms~.', '.....'], { goal: { kind: 'clear' } });
    expect(attack(dares(b, { kind: 'drown', n: 1 }), 'mara', 'hook', { x: 2, y: 1 }).dare).toMatchObject({ count: 1, state: 'won' });
    expect(attack(dares(b, { kind: 'drown', n: 2 }), 'mara', 'hook', { x: 2, y: 1 })).toMatchObject({ result: 'won', dare: { count: 1, state: 'failed' } });
  });

  it('looks at the turn, and at what is guarded', () => {
    const b = dares(scene(['.....', '.M...', '....s']), { kind: 'swift', n: 2 });
    const second = play(b, { do: 'end' });
    expect(second.dare!.state).toBe('open');
    expect(play(second, { do: 'end' }).dare!.state).toBe('failed');
    const ward = declare(scene(['.....', 'M.Ws.', '.....'], { ward: 'bell' }), 'shuck', 'pinch', { dir: 3 });
    expect(play(dares(ward, { kind: 'ward' }), { do: 'end' }).dare!.state).toBe('failed');
  });

  it('says how it stands', () => {
    const dare = taken({ id: 'here', kind: 'hurt', n: 3, pays: 1 });
    const now = { turn: 4, units: scene(['MR']).units };
    expect(standing({ ...dare, count: 2 }, now, null)).toBe('Lost so far: 2. You can lose 1 more.');
    expect(standing({ ...dare, count: 2 }, now, 'turn')).toContain('It would be over if the turn ended now.');
    // An order that is being aimed has nothing to do with the end of the turn.
    expect(standing({ ...dare, count: 2 }, now, 'order')).toContain('That is the end of the dare.');
    expect(standing({ ...dare, count: 2 }, now, 'order')).not.toContain('if the turn ended');
    expect(standing({ ...dare, state: 'failed' }, now, null)).toBe('That is over. The mission still counts.');
    expect(standing({ ...dare, kind: 'drown', count: 3 }, now, null)).toBe('That is done. Now win the mission.');
    expect(standing({ ...dare, kind: 'each', n: 2, count: 1, did: ['mara'] }, now, null)).toContain('Still to come: Rook.');
    expect(standing({ ...dare, kind: 'last', who: 'mara' }, now, null)).toContain('A fire, the sea or another creature must not be faster.');
  });
});

describe('the dares of the missions', () => {
  it('fit the place and the people', () => {
    expect(DARE_COUNT).toBe(all.length);
    expect(new Set(all.map(({ dare }) => dare.id)).size).toBe(DARE_COUNT);
    expect(ALL_MISSIONS.filter(({ id }) => !DARES[id]).map(({ id }) => id)).toEqual(['landfall']);
    for (const { mission, dare } of all) {
      expect(taskOf(dare).length, dare.id).toBeLessThan(45);
      expect(dare.pays, dare.id).toBeGreaterThan(0);
      if (['last', 'few'].includes(dare.kind)) expect(mission.crew, dare.id).toContain(dare.who);
      if (dare.kind === 'ward') expect(mission.ward, dare.id).toBe(dare.guards);
      if (dare.kind === 'each') expect(dare.n, dare.id).toBe(mission.crew.length);
      if (dare.kind === 'dark') expect(mission.goal.kind, dare.id).not.toBe('lamps');
      if (['swift', 'drown', 'own', 'many'].includes(dare.kind)) expect(dare.n, dare.id).toBeGreaterThan(1);
      if (dare.kind === 'few') expect(sent(mission.crew.map((kind) => ({ kind })), dare).length, dare.id).toBe(mission.crew.length - 1);
    }
  });

  it('wait until the game has been taught, and nobody stays at home before their part has been told', () => {
    const fresh = newCampaign('steady');
    const won = { ...fresh, stars: Object.fromEntries(ALL_MISSIONS.map(({ id }) => [id, 1])) };
    for (const mission of STORY.slice(0, 4)) expect(daresOf(fresh, mission)).toEqual([]);
    for (const mission of ALL_MISSIONS.filter((one) => !STORY.slice(0, 4).includes(one))) {
      expect(daresOf(fresh, mission).length, mission.id).toBeGreaterThan(0);
      expect(daresOf(fresh, mission).some(({ kind }) => kind === 'few')).toBe(false);
      expect(daresOf(won, mission)).toEqual(DARES[mission.id]);
    }
    expect(daresOf(won, STORY[0]!)).toEqual([]);
    expect(daresOf(won, STORY[1]!).length).toBeGreaterThan(0);
  });

  it('are worth having, but nobody needs them', () => {
    // The missions alone pay for everything in the camp and in the boat house. All dares together would pay for less than half of it.
    const price = [...UPGRADES, ...THINGS].reduce((sum, { cost }) => sum + cost, 0);
    expect(all.reduce((sum, { dare }) => sum + dare.pays, 0) / price).toBeLessThan(0.45);
  });
});

describe('a tip', () => {
  it('is left out when it says the opposite of the dare', () => {
    for (const id of ['infirmary', 'choir']) {
      const { tips } = missionById(id)!;
      expect(tipsWith(tips)[1]).toBeDefined();
      expect(tipsWith(tips, dareById(id === 'choir' ? 'choir-dark' : 'infirmary-last'))[1]).toBeUndefined();
    }
    expect(tipsWith(missionById('choir')!.tips, dareById('choir-last'))[1]).toBeDefined();
    // Whoever wants to see many of them drown does not simply run.
    for (const id of ['cisterns', 'tide']) expect([undefined, dareById(`${id}-drown`)].map((dare) => Object.keys(tipsWith(missionById(id)!.tips, dare)))).toEqual([['1', '3'], ['1']]);
  });
});

describe('the reward', () => {
  const toll = missionById('toll')!;
  const before = typical(toll, 'steady');
  const end = (id: string, state: 'won' | 'failed'): Battle => ({ ...scene(['.....', '.MRJ.', '.....']), result: 'won', dare: { ...taken(dareById(id)!), state } });

  it('is paid once, and a dare that failed costs nothing', () => {
    const first = finish(before, toll, end('toll-last', 'won'));
    expect(first.reward.parts).toContainEqual(['dare', 1]);
    expect(first.reward.dare).toEqual({ task: 'Juno deals the last blow', won: true, open: ['Juno stays in the camp'] });
    expect(first.campaign.dares).toEqual(['toll-last']);
    const again = finish(first.campaign, toll, end('toll-last', 'won'));
    expect(again.reward.parts.map(([name]) => name)).not.toContain('dare');
    expect(again.campaign.dares).toEqual(['toll-last']);
    // With both won nothing else is open there.
    expect(finish(first.campaign, toll, end('toll-few', 'won')).reward.dare!.open).toEqual([]);
    const failed = finish(before, toll, end('toll-last', 'failed'));
    expect(failed.campaign.stars.toll).toBeGreaterThan(0);
    expect(failed.campaign.dares).toBeUndefined();
    expect(failed.reward.salvage).toBe(first.reward.salvage - 1);
  });

  it('is not paid for by whoever stayed in the camp', () => {
    const campaign: Campaign = { ...before, crew: { ...before.crew, juno: { hp: 6, upgrades: [] } } };
    const battle = end('toll-few', 'won');
    const { campaign: after, reward } = finish(campaign, toll, { ...battle, units: battle.units.filter(({ kind }) => kind !== 'juno') });
    expect(after.crew.juno!.hp).toBe(6);
    expect(reward).toMatchObject({ nobodyFell: true, dare: { home: 'juno' } });
  });
});

describe('what is kept', () => {
  it('reads old games, and keeps what was won, also when nobody can be dared to do it any more', () => {
    const old = JSON.parse(JSON.stringify(newCampaign('steady')));
    expect(readCampaign(old)!.dares).toBeUndefined();
    expect(readCampaign({ ...old, dares: ['toll-last', 'engine-bare', 'toll-last', 7, '<b>'] })!.dares).toEqual(['toll-last', 'engine-bare']);
    // It is neither shown nor paid for, and it is in nobody's way.
    expect(daresOf({ ...readCampaign({ ...old, dares: ['engine-bare'] })!, stars: { engine: 1 } }, missionById('engine')!)).toEqual(DARES.engine);
    expect(readCampaign({ ...old, dares: 'all' })!.dares).toBeUndefined();
  });

  it('takes them along to another device', () => {
    const campaign = { ...newCampaign('steady'), dares: ['toll-last', 'choir-dark'] };
    expect(game(pack({ campaign, daily: null, feats: [], riddles: [], today: null }))!.campaign.dares).toEqual(campaign.dares);
  });

  it('goes on in the middle of a battle', () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
    const battle = declare(dares(scene(['.....', '.Ms..', '.....']), { id: 'constance-hurt', kind: 'hurt', n: 2 }), 'shuck', 'pinch', { dir: 3 });
    const { battle: after } = run(battle, { do: 'end' });
    saveBattle('mission', { mission: 'toll', theme: 'chapel', battle: after, rewinds: 1, turns: [battle, after] }, storage);
    const back = loadBattle('mission', storage)!;
    expect(back.battle.dare).toMatchObject({ kind: 'hurt', count: 2, state: 'open' });
    expect(back.turns![0]!.dare).toMatchObject({ count: 0 });
  });

  it('one that has changed or gone since it was taken ends as it began', () => {
    const load = (battle: Battle): Battle => loadBattle('mission', { getItem: () => JSON.stringify({ version: 1, mission: 'toll', theme: 'chapel', battle, rewinds: 1, turns: [battle] }) })!.battle;
    // It allowed 2 when it was taken. Now it is 0.
    expect(dareById('constance-hurt')!.n).toBe(0);
    const hurt = load({ ...scene(['.....', '.M...', '....s']), dare: { id: 'constance-hurt', kind: 'hurt', n: 2, pays: 1, count: 1, state: 'open' } });
    expect(hurt.dare).toMatchObject({ n: 2, count: 1, state: 'open' });
    expect(run(hurt, { do: 'move', id: find(hurt, 'mara').id, to: { x: 1, y: 0 } }).battle.dare!.state).toBe('open');
    // There is no such dare any more, but Juno is still in the camp.
    expect(dareById('causeway-few')).toBeUndefined();
    const start = before('causeway');
    start.crew.juno!.hp = 6;
    const few = load({ ...scene(['.....', '.MRH.', '....s']), dare: { id: 'causeway-few', kind: 'few', n: 0, who: 'juno', pays: 1, count: 0, state: 'open' } });
    expect(few.dare).toMatchObject({ kind: 'few', who: 'juno', pays: 1 });
    const { campaign, reward } = finish(start, missionById('causeway')!, { ...few, result: 'won' });
    // Whoever is at home rests.
    expect(campaign.crew.juno!.hp).toBe(8);
    expect(reward.dare).toMatchObject({ home: 'juno' });
    // Even without it nobody takes Juno for fallen.
    expect(finish(start, missionById('causeway')!, { ...few, dare: undefined, result: 'won' } as unknown as Battle).campaign.crew.juno!.hp).toBe(8);
  });

  it('one that has given way to another is still won, is not paid twice, and can be ended by whoever has begun it', () => {
    for (const [mission, old, now] of [['ebb', 'ebb-drown', 'ebb-lamps'], ['legs', 'legs-drown', 'legs-hurt'], ['legs', 'legs-lamps', 'legs-hurt'], ['castoff', 'castoff-drown', 'castoff-own'], ['rope', 'rope-many', 'rope-last']] as const) {
      expect(dareById(old), old).toBeUndefined();
      const start = before(mission);
      const won = (campaign: Campaign, dare: Dare): ReturnType<typeof finish> => finish(campaign, missionById(mission)!, { ...scene(['.....', '.MR..', '.....']), result: 'won', dare: { ...taken(dare), state: 'won' } } as Battle);
      expect(hasDared(start, dareById(now)!), now).toBe(false);
      // Taken before, and brought to an end now: it pays, and the flag stands for the one that is there today.
      const { campaign, reward } = won(start, { id: old, kind: old === 'rope-many' ? 'many' : old === 'legs-lamps' ? 'lamps' : 'drown', n: 3, pays: 2 });
      expect(reward.parts, old).toContainEqual(['dare', 2]);
      expect(hasDared(campaign, dareById(now)!), now).toBe(true);
      const again = won(campaign, dareById(now)!);
      expect(again.reward.parts.map(([name]) => name), now).not.toContain('dare');
      expect(hasDared(readCampaign(JSON.parse(JSON.stringify(again.campaign)))!, dareById(now)!), now).toBe(true);
    }
  });

  it('one that has given way twice is won with any of the three, and goes on as it began', () => {
    const start = before('legs');
    const hurt = dareById('legs-hurt')!;
    expect(hurt).toMatchObject({ kind: 'hurt', pays: 2 });
    for (const dares of [['legs-drown'], ['legs-lamps'], ['legs-hurt'], ['legs-drown', 'legs-lamps']]) expect(hasDared({ ...start, dares }, hurt), dares.join()).toBe(true);
    for (const dares of [undefined, [], ['ebb-drown'], ['legs-last']]) expect(hasDared({ ...start, ...(dares ? { dares } : {}) }, hurt)).toBe(false);
    // Nobody may lose a lamp in it, but health, as when it was taken.
    const lamps = dares(declare(scene(['.....', 'Ms.L.', '.....']), 'shuck', 'pinch', { dir: 3 }), { id: 'legs-lamps', kind: 'lamps', n: 0, pays: 2 });
    const kept = loadBattle('mission', { getItem: () => JSON.stringify({ version: 1, mission: 'legs', theme: 'stage', battle: lamps, rewinds: 1, turns: [lamps] }) })!.battle;
    expect(kept.dare).toMatchObject({ id: 'legs-lamps', kind: 'lamps', state: 'open' });
    const next = play(kept, { do: 'end' });
    expect(find(next, 'mara').hp).toBeLessThan(find(kept, 'mara').hp);
    expect(next.dare!.state).toBe('open');
  });

  it('one that has given way to another is that other one for whoever begins once more', () => {
    for (const [old, now] of [['ebb-drown', 'ebb-lamps'], ['legs-drown', 'legs-hurt'], ['legs-lamps', 'legs-hurt'], ['castoff-drown', 'castoff-own'], ['rope-many', 'rope-last']] as const) {
      expect(dareNow(old), old).toEqual(dareById(now));
      expect(dareNow(now), now).toEqual(dareById(now));
    }
    expect(dareNow('toll-few')).toEqual(dareById('toll-few'));
    expect(dareNow('causeway-few')).toBeUndefined();
    expect(dareNow(undefined)).toBeUndefined();
  });

  it('damaged deeds, falls and tallies stop no battle', () => {
    const { deeds, ...whole } = scene(['.....', '.Ms..', '.....']);
    const good = { done: [{ what: 'fell', to: 'mara' }], opened: ['rook'], struck: [], hurt: true };
    const load = (rest: object): Battle => loadBattle('mission', { getItem: () => JSON.stringify({ version: 1, mission: 'toll', theme: 'chapel', battle: { ...whole, ...rest }, rewinds: 1, turns: [] }) })!.battle;
    expect(load({ deeds: good }).deeds).toEqual(good);
    for (const bad of [{}, 5, 'x', [], null, { done: 'x' }, { done: [null, { what: 'nonsense' }, { what: 'fell', to: 'ghost' }], opened: [], struck: [], hurt: false }]) {
      const back = load({ deeds: bad, falls: bad, tally: bad, fallen: ['rook'] });
      const { battle: next, events } = run(back, { do: 'end' });
      expect(events.length).toBeGreaterThan(0);
      expect(witness(back, { do: 'end' }, events, next).done.every((deed) => deed.what !== 'fell')).toBe(true);
      expect(remember(back, { do: 'end' }, events)).toMatchObject({ lamps: 0 });
      expect(fates(back)).toEqual([{ kind: 'rook', how: '' }]);
    }
  });

  it('says who is still missing, one or more, and that only felling counts', () => {
    const b = dares(scene(['M.R.J']), { kind: 'each', n: 3 });
    const says = (did: CrewKind[]): string => standing({ ...b.dare!, did, count: did.length }, b, null);
    expect(says(['mara'])).toBe('Still to come: Rook and Juno. Only their own blows count.');
    expect(says(['mara', 'juno'])).toBe('Still to come: Rook. Only their own blow counts.');
    expect(PL['Still to come: {name}. Only their own blow counts.']).toContain('Jeszcze czeka: ');
    expect(standing(dares(b, { kind: 'own', n: 2 }).dare!, b, null)).toContain('when one creature fells another');
  });

  it('puts a damaged dare right, or goes on without it', () => {
    const read = (dare: unknown) => {
      const battle = { ...scene(['.....', '.Ms..', '.....']), dare };
      const text = JSON.stringify({ version: 1, mission: 'toll', theme: 'chapel', battle, rewinds: 1, turns: [battle] });
      const back = loadBattle('mission', { getItem: () => text })!;
      expect(back.turns![0]!.dare).toEqual(back.battle.dare);
      return back.battle;
    };
    // What it pays is in the game, whatever the file says.
    expect(read({ ...dareById('toll-last')!, pays: '5', who: 'ghost', count: 'x', state: 'won' }).dare).toEqual({ ...taken(dareById('toll-last')!), state: 'won' });
    const forged = finish(before('toll'), missionById('toll')!, { ...read({ id: 'toll-last', pays: '5', state: 'won' }), result: 'won' });
    expect(typeof forged.campaign.salvage).toBe('number');
    // A promise of 1, 2 or 3 is kept, also when the list says otherwise by now. The Toll's last blow is worth something else in one of these.
    for (const pays of [1, 2, 3]) expect(read({ ...dareById('toll-last')!, pays, state: 'open' }).dare!.pays).toBe(pays);
    for (const pays of [0, 4, -1, 2.5, '3', null, undefined]) expect(read({ ...dareById('toll-last')!, pays, state: 'open' }).dare!.pays).toBe(dareById('toll-last')!.pays);
    for (const wrong of [{}, 'x', 5, null, { id: 'engine-bare', kind: 'bare', state: 'won', pays: 9 }]) expect('dare' in read(wrong)).toBe(false);
  });
});

describe('what is a dare in a mission that was won before', () => {
  const mission = missionById('infirmary')!;
  const [dare] = DARES.infirmary!;
  const last = (who: 'juno' | 'mara') => {
    const b: Battle = { ...scene(['.....', '.Ms..', '..J..'], { goal: { kind: 'clear' } }), chance: byChance([dare!]) };
    find(b, 'shuck').hp = 1;
    const events = attack(b, who, who === 'mara' ? 'hook' : 'knife', { x: 2, y: 1 });
    const command = { do: 'attack', id: find(b, who).id, attack: who === 'mara' ? 'hook' : 'knife', at: { x: 2, y: 1 } } as const;
    return { b, chance: drift(b.chance!, b, command, events.events, events) };
  };

  it('counts when somebody does it by chance, once, and is paid for', () => {
    const { b, chance } = last('juno');
    expect(chance).toMatchObject([{ id: 'infirmary-last', state: 'won' }]);
    const campaign: Campaign = { ...before('choir'), dares: [] };
    const won: Battle = { ...b, result: 'won', chance };
    const { campaign: after, reward } = finish(campaign, mission, won);
    expect(after.dares).toEqual(['infirmary-last']);
    expect(reward.chance).toEqual([taskOf(dare!)]);
    expect(reward.salvage - finish(campaign, mission, { ...won, chance: [] }).reward.salvage).toBe(dare!.pays);
    // Whoever has it already gets nothing more.
    expect(finish(after, mission, won).reward).toMatchObject({ chance: [] });
    expect(finish(after, mission, won).campaign.dares).toEqual(['infirmary-last']);
  });

  it('is forgotten without a word when it does not come about', () => {
    expect(last('mara').chance.filter(({ state }) => state === 'won')).toEqual([]);
  });

  it('never keeps somebody at home, and survives a reload', () => {
    expect(byChance(Object.values(DARES).flat()).some(({ kind }) => kind === 'few')).toBe(false);
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, text: string) => void store.set(key, text), removeItem: (key: string) => void store.delete(key) };
    const { b } = last('juno');
    saveBattle('mission', { mission: 'infirmary', theme: 'chapel', battle: b, rewinds: 1, turns: [b] }, storage);
    expect(loadBattle('mission', storage)?.battle.chance).toEqual(b.chance);
  });
});

describe('how many turns a mission took', () => {
  const mission = missionById('infirmary')!;
  const won = (turn: number): Battle => ({ ...scene(['.M...'], { goal: { kind: 'clear' } }), result: 'won', turn });

  it('is kept with the fewest so far, which a game from before does not know', () => {
    const old: Campaign = { ...before('choir') };
    delete old.quickest;
    const one = finish(old, mission, won(7));
    expect(one.reward.turns).toEqual({ now: 7 });
    const two = finish(one.campaign, mission, won(5));
    expect(two.reward.turns).toEqual({ now: 5, best: 7 });
    const three = finish(two.campaign, mission, won(9));
    expect(three.reward.turns).toEqual({ now: 9, best: 5 });
    expect(readCampaign(JSON.parse(JSON.stringify(three.campaign)))!.quickest).toEqual({ infirmary: 5 });
  });

  it('is read like everything that anybody can write: whole numbers of missions that were won', () => {
    const { quickest, ...old } = JSON.parse(JSON.stringify(finish(before('choir'), mission, won(4)).campaign));
    expect(quickest).toEqual({ infirmary: 4 });
    expect(readCampaign(old)).not.toHaveProperty('quickest');
    for (const strange of [[], 'x', 7, null]) expect(readCampaign({ ...old, quickest: strange })?.quickest ?? {}).toEqual({});
    expect(readCampaign({ ...old, quickest: { infirmary: 6, toll: '3', road: -1, boilers: 2.5, wake: 4, nowhere: 1 } })!.quickest).toEqual({ infirmary: 6 });
  });
});
