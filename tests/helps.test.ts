import { describe, expect, it } from 'vitest';
import { floodIn, open, run } from '../src/game/battle';
import { distances, isAid, terrain, wardOf } from '../src/game/board';
import { finish, isOpen, lose, newCampaign, unlose, type Campaign } from '../src/game/campaign';
import { DARES } from '../src/game/dares';
import { BOLT, helpAt, helped, HELPS, helpsIn, tipsAfter } from '../src/game/helps';
import { endingOf, HINDSIGHT, hindsight } from '../src/game/hindsight';
import { ALL_MISSIONS, missionById, STORY, type Mission } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle } from '../src/game/state';
import { about } from '../src/lessons';
import { readCampaign, loadBattle, saveBattle } from '../src/store';
import { find, play, scene } from './helpers';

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

  it('the crew knows what beat them', () => {
    const fall = (by: 'gaff' | 'shuck' | 'burr', amount: number) => ({ kind: 'mara' as const, turn: 3, sea: false, blows: [{ amount, by }] });
    expect(endingOf(beaten({}))).toBe('crowd');
    expect(endingOf(beaten({ falls: [fall('shuck', 2), fall('gaff', 4)] }))).toBe('gaff');
    expect(endingOf(beaten({ falls: [fall('shuck', 5), fall('gaff', 2)] }))).toBe('crowd');
    expect(endingOf(beaten({ falls: [fall('burr', 2)] }))).toBe('blast');
    expect(endingOf(beaten({ fallen: ['tam'] }))).toBe('child');
    expect(endingOf(beaten({ heel: { every: 2, to: 1 }, falls: [{ kind: 'mara', turn: 2, sea: false, blows: [{ amount: 2, cause: 'water' }] }] }))).toBe('deck');
    const guarded = begin(missionById('raking')!, won());
    wardOf(guarded)!.hp = 0;
    expect(endingOf(guarded)).toBe('ward');
  });

  it('somebody who is there says so, only in that mission, and not after it has been won', () => {
    const toll = missionById('toll')!;
    const lost = lose(won('landfall'), toll, 'toll');
    expect(hindsight(lost, toll, ['mara', 'rook', 'juno'])).toEqual({ who: 'juno', text: HINDSIGHT.toll[1] });
    expect(hindsight(lost, toll, ['mara', 'rook'])?.who).toBe('mara');
    expect(hindsight(lost, missionById('raking')!, ['mara'])).toBeNull();
    expect(finish(lost, toll, { ...begin(toll, lost), result: 'won' }).campaign.ended).toBeUndefined();
    // Whoever takes a turn back has not lost.
    expect(unlose(lost, won('landfall')).ended).toBeUndefined();
    expect(readCampaign(JSON.parse(JSON.stringify(lost)))?.ended).toEqual({ of: 'toll', how: 'toll' });
    expect(readCampaign({ ...lost, ended: { of: 'toll', how: 'boredom' } })).not.toHaveProperty('ended');
  });
});
