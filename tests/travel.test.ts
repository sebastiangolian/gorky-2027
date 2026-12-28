import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../src/app';
import { squeeze, unsqueeze } from '../src/core/squeeze';
import { run } from '../src/game/battle';
import { createDaily } from '../src/game/daily';
import { MISSIONS } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import type { Battle } from '../src/game/state';
import { createWatch } from '../src/game/watch';
import { loadBattle, loadDefeat, saveBattle, type BattleKind, type Defeat, type Interrupted } from '../src/store';
import { RIDDLES } from '../src/game/riddles';
import { newCampaign } from '../src/game/campaign';
import { letters, packed, TALKS } from '../src/game/fireside';
import { arrival, pack, unpack } from '../src/travel';

const campaign = { ...newCampaign('grim'), salvage: 7, stars: { landfall: 3 }, met: ['shuck' as const], learned: ['walk'] };
const daily = { day: '2027-01-02', best: 9, streak: 2, record: 14 };
const feats = ['dark' as const, 'drown' as const];

const riddles = [RIDDLES[0]!.id];

describe('a game as a line of text', () => {
  it('comes back as it was, also from the middle of a message with broken lines', () => {
    const code = pack({ campaign, daily, feats, riddles, today: daily });
    expect(unpack(code)).toEqual({ campaign, daily, feats, riddles, today: daily });
    expect(unpack(pack({ campaign, daily: null, feats: [], riddles: [], today: null }))).toEqual({ campaign, daily: null, feats: [], riddles: [], today: null });
    expect(unpack(` ${code.replace(/.{60}/g, '$&\n')}\n`)).toEqual({ campaign, daily, feats, riddles, today: daily });
  });

  it('knows everything that was said by the fire, in little room, and still reads a code from before that', () => {
    expect(new Set(TALKS.map(({ id }) => letters(id))).size).toBe(TALKS.length);
    const pairs = ['mara+rook', 'juno+mara', 'juno+rook', 'hessel+mara', 'hessel+rook', 'hessel+juno', 'edda+mara', 'edda+rook', 'edda+juno', 'edda+hessel'];
    const fire = { heard: TALKS.map(({ id }) => id), rests: true as const, bonds: Object.fromEntries(pairs.map((pair) => [pair, 3])) };
    const rest = { daily: null, feats: [], riddles: [], today: null };
    const [plain, full] = [pack({ campaign, ...rest }), pack({ campaign: { ...campaign, fire }, ...rest })];
    expect(unpack(full)!.campaign.fire).toEqual(fire);
    expect(full.length - plain.length).toBeLessThan(400);
    // Older codes had them in full.
    const old = `SALT1-${btoa(JSON.stringify({ campaign: { ...campaign, fire }, ...rest })).replace(/=+$/, '')}`;
    expect(unpack(old)!.campaign.fire).toEqual(fire);
    expect(packed({ heard: [], bonds: {} })).toEqual({ heard: '', bonds: {} });
    expect(unpack(pack({ campaign: { ...campaign, fire: { heard: [], bonds: {} } }, ...rest }))!.campaign.fire).toEqual({ heard: [], bonds: {} });
  });

  it('is refused when a part is missing or it is something else', () => {
    const code = pack({ campaign, daily, feats, riddles, today: daily });
    for (const bad of ['', 'hello', 'SALT1-', code.slice(0, -30), code.slice(6), code.replace('SALT2-', 'SALT2-xx'), code.replace('SALT2-', 'SALT1-'), `SALT1-${btoa('{"campaign":{}}')}`]) expect(unpack(bad), bad.slice(0, 20)).toBeNull();
  });
});

const rest = { campaign, daily: null, feats: [], riddles: [], today: null };
const { place, crew, seed } = createDaily('2026-12-28');
const night = (turn: number): Battle => ({ ...createBattle(place, crew, seed), turn });
const waits = (battle: Battle, mission: string | null, theme: string = place.theme): Interrupted => ({ version: 1, mission, theme, battle, rewinds: 2, turns: [battle], undos: [] });
const mission = MISSIONS[2]!;
const fought = waits(createBattle(mission, createDaily('2026-12-28').crew, 3), mission.id, mission.theme);
const KINDS: readonly BattleKind[] = ['mission', 'watch', 'sea', 'daily'];

describe('the battles that wait', () => {
  it('come along with the game, each as it was', () => {
    const battles = { mission: fought, watch: waits(night(4), null), daily: waits(night(2), '2026-12-28') };
    const found = unpack(` ${pack({ ...rest, battles }).replace(/.{60}/g, '$&\n')}`)!;
    expect(found.broken).toBeUndefined();
    expect(Object.keys(found.battles!).sort()).toEqual(['daily', 'mission', 'watch']);
    for (const [kind, sent] of Object.entries(battles)) {
      const came = found.battles![kind as BattleKind]!;
      expect([came.mission, came.theme, came.battle.turn, came.rewinds]).toEqual([sent.mission, sent.theme, sent.battle.turn, 2]);
      // What it takes to go back stays behind.
      expect([came.turns, came.undos]).toEqual([undefined, undefined]);
      expect(came.battle.units).toEqual(sent.battle.units);
    }
  });

  it('come along also when a mission is lost but a turn can still be taken back', () => {
    const lost: Defeat = { ...fought, mission: mission.id, battle: { ...fought.battle, result: 'lost' }, turns: [fought.battle], before: campaign };
    const came = unpack(pack({ ...rest, battles: { mission: { ...lost, turns: [fought.battle, fought.battle] } } }))!.battles!.mission;
    expect(came).toMatchObject({ mission: mission.id, before: { salvage: 7 } });
    expect(came!.turns).toHaveLength(1);
  });

  it('take little room: four long battles at once fit in two messages', () => {
    const big = createWatch(9 * 7919, ['mara', 'rook', 'juno', 'hessel'], true);
    let battle = createBattle(big, createDaily('2026-12-28').crew, 9);
    const turns = [battle];
    for (let i = 0; i < 9 && run(battle, { do: 'end' }).battle.result === 'playing'; i++) turns.push((battle = run(battle, { do: 'end' }).battle));
    const long = { ...waits(battle, null, big.theme), turns: turns.slice(-5), undos: turns.slice(-5) };
    expect(pack({ ...rest, battles: { sea: long } }).length).toBeLessThan(4096);
    const all = { mission: { ...long, mission: mission.id }, watch: long, sea: long, daily: { ...long, mission: '2026-12-28' } };
    expect(pack({ ...rest, battles: all }).length).toBeLessThan(8000);
    expect(Object.keys(unpack(pack({ ...rest, battles: all }))!.battles!)).toHaveLength(4);
  });

  it('are refused whole when the code was cut off anywhere', () => {
    const code = pack({ ...rest, battles: { watch: waits(night(4), null), mission: fought } });
    for (let length = 0; length < code.length; length++) if (unpack(code.slice(0, length))) expect.fail(`${length} of ${code.length} letters were taken`);
    expect(unpack(code)!.battles!.watch).toBeDefined();
  });

  it('leave the rest of the game to come through when one is unknown or damaged', () => {
    const unknown = pack({ ...rest, battles: { watch: { ...waits(night(4), null), version: 99 } } });
    const damaged = pack({ ...rest, battles: { watch: { ...waits(night(4), null), battle: {} as Battle } } });
    const nowhere = pack({ ...rest, battles: { mission: { ...fought, mission: 'not-yet-made' } } });
    for (const bad of [unknown, damaged, nowhere]) {
      const found = unpack(bad)!;
      expect(found.campaign).toMatchObject({ salvage: 7 });
      expect([found.battles, found.broken]).toEqual([undefined, true]);
    }
    expect(unpack(pack(rest))!.broken).toBeUndefined();
  });

  it('are squeezed and come back letter by letter', () => {
    for (const text of ['', 'a', 'abcd', 'a'.repeat(1000), 'Zażółć gęślą jaźń, '.repeat(40), JSON.stringify(night(1))]) expect(unsqueeze(squeeze(text))).toBe(text);
    expect(() => unsqueeze(Uint8Array.of(5, 65))).toThrow();
    expect(() => unsqueeze(Uint8Array.of(130, 0, 9))).toThrow();
  });
});

describe('what has arrived', () => {
  const found = (stars: Record<string, number>, more = {}) => ({ ...rest, campaign: { ...campaign, stars }, ...more });

  it('is said: where the story is, the stars, and a watch that waits', () => {
    expect(arrival(found({ landfall: 3 }), '2026-12-28')).toBe('Game moved here: mission 2, 3 stars.');
    expect(arrival(found({ landfall: 1 }, { battles: { watch: waits(night(2), null) } }), '2026-12-28')).toBe('Game moved here: mission 2, 1 star. A night watch is waiting.');
    const daily = { battles: { daily: waits(night(2), '2026-12-28') } };
    expect(arrival(found({}, daily), '2026-12-28')).toContain('A night watch is waiting.');
    // The watch of another day is over.
    expect(arrival(found({}, daily), '2026-12-29')).not.toContain('waiting');
    expect(arrival(found({}, { broken: true }), '2026-12-28')).toContain('did not come through');
  });

  describe('in the app', () => {
    afterEach(() => { for (const kind of KINDS) saveBattle(kind, null); });

    it('takes the place of the game that was here, and says so on the title', () => {
      saveBattle('sea', { mission: null, theme: place.theme, battle: night(9), rewinds: 1 });
      let said: string | undefined;
      const app = Object.create(App.prototype) as { [key: string]: any };
      Object.assign(app, { campaign, settings: {}, feats: [], riddles: [], today: null, daily: null, title: (came?: string) => { said = came; } });
      saveBattle('mission', fought);
      const code: string = app.luggage().code;
      saveBattle('mission', null);
      saveBattle('sea', null);
      // What waits here and is not in the code goes with the old game.
      saveBattle('watch', { mission: null, theme: place.theme, battle: night(7), rewinds: 1 });
      expect(app.luggage().use(code)).toBe(true);
      expect(loadBattle('mission')!.mission).toBe(mission.id);
      expect(loadBattle('sea')!.battle.turn).toBe(9);
      expect(loadBattle('watch')).toBeNull();
      expect(loadDefeat()).toBeNull();
      expect(said).toContain('A night watch is waiting.');
    });
  });
});
