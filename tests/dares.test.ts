import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { daresOf, finish, newCampaign, UPGRADES, type Campaign } from '../src/game/campaign';
import { DARE_COUNT, dareById, DARES, sent, taken, taskOf, type Dare } from '../src/game/dares';
import { THINGS } from '../src/game/home';
import { ALL_MISSIONS, missionById, STORY } from '../src/game/missions';
import type { Battle } from '../src/game/state';
import { loadBattle, readCampaign, saveBattle } from '../src/store';
import { pack, unpack } from '../src/travel';
import { standing } from '../src/ui/hud';
import { attack, declare, find, play, scene } from './helpers';
import { typical } from './typical';

const dares = (battle: Battle, dare: Partial<Dare> & Pick<Dare, 'kind'>): Battle => ({ ...battle, dare: taken({ id: 'here', n: 0, pays: 1, ...dare }) });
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

  it('knows a skill that runs out from one that does not', () => {
    const b = dares(scene(['.....', '.M.s.', '.....']), { kind: 'bare' });
    expect(attack(b, 'mara', 'harpoon', { x: 3, y: 1 }).dare!.state).toBe('failed');
    const near = dares(scene(['.....', '.Ms..', '.....']), { kind: 'bare' });
    expect(attack(near, 'mara', 'hook', { x: 2, y: 1 }).dare!.state).toBe('open');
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

  it('asks who dealt the last blow', () => {
    const b = scene(['.....', '.Ms..', '.....'], { goal: { kind: 'clear' } });
    find(b, 'shuck').hp = 1;
    expect(attack(dares(b, { kind: 'last', who: 'mara' }), 'mara', 'hook', { x: 2, y: 1 }).dare!.state).toBe('won');
    expect(attack(dares(b, { kind: 'last', who: 'juno' }), 'mara', 'hook', { x: 2, y: 1 }).dare!.state).toBe('failed');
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
    expect(standing({ ...dare, count: 2 }, 4, false)).toBe('Lost so far: 2.');
    expect(standing({ ...dare, count: 2 }, 4, true)).toContain('It would be over if the turn ended now.');
    expect(standing({ ...dare, state: 'failed' }, 4, false)).toBe('That is over. The mission still counts.');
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
      if (dare.kind === 'ward') expect(mission.ward, dare.id).toBeDefined();
      if (dare.kind === 'dark') expect(mission.goal.kind, dare.id).not.toBe('lamps');
      if (['swift', 'drown'].includes(dare.kind)) expect(dare.n, dare.id).toBeGreaterThan(1);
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
    // The missions alone pay for everything in the camp and in the boat house. All dares together would pay for a third of it.
    const price = [...UPGRADES, ...THINGS].reduce((sum, { cost }) => sum + cost, 0);
    expect(all.reduce((sum, { dare }) => sum + dare.pays, 0) / price).toBeLessThan(0.4);
  });
});

describe('the reward', () => {
  const toll = missionById('toll')!;
  const before = typical(toll, 'steady');
  const end = (id: string, state: 'won' | 'failed'): Battle => ({ ...scene(['.....', '.MRJ.', '.....']), result: 'won', dare: { ...taken(dareById(id)!), state } });

  it('is paid once, and a dare that failed costs nothing', () => {
    const first = finish(before, toll, end('toll-last', 'won'));
    expect(first.reward.parts).toContainEqual(['dare', 1]);
    expect(first.reward.dare).toEqual({ task: 'Juno deals the last blow', won: true });
    expect(first.campaign.dares).toEqual(['toll-last']);
    const again = finish(first.campaign, toll, end('toll-last', 'won'));
    expect(again.reward.parts.map(([name]) => name)).not.toContain('dare');
    expect(again.campaign.dares).toEqual(['toll-last']);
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
  it('reads old games, and leaves out dares that do not exist', () => {
    const old = JSON.parse(JSON.stringify(newCampaign('steady')));
    expect(readCampaign(old)!.dares).toBeUndefined();
    expect(readCampaign({ ...old, dares: ['toll-last', 'toll-dance', 7] })!.dares).toEqual(['toll-last']);
    expect(readCampaign({ ...old, dares: 'all' })!.dares).toBeUndefined();
  });

  it('takes them along to another device', () => {
    const campaign = { ...newCampaign('steady'), dares: ['toll-last', 'choir-dark'] };
    expect(unpack(pack({ campaign, daily: null, feats: [], riddles: [], today: null }))!.campaign.dares).toEqual(campaign.dares);
  });

  it('goes on in the middle of a battle', () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
    const battle = declare(dares(scene(['.....', '.Ms..', '.....']), { kind: 'hurt', n: 3 }), 'shuck', 'pinch', { dir: 3 });
    const { battle: after } = run(battle, { do: 'end' });
    saveBattle('mission', { mission: 'toll', theme: 'chapel', battle: after, rewinds: 1, turns: [battle, after] }, storage);
    const back = loadBattle('mission', storage)!;
    expect(back.battle.dare).toMatchObject({ kind: 'hurt', count: 2, state: 'open' });
    expect(back.turns![0]!.dare).toMatchObject({ count: 0 });
  });
});
