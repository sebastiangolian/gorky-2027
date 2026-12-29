import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app';
import { squeeze, unsqueeze } from '../src/core/squeeze';
import { run } from '../src/game/battle';
import { createDaily } from '../src/game/daily';
import { MISSIONS } from '../src/game/missions';
import { createBattle } from '../src/game/setup';
import type { Battle } from '../src/game/state';
import { createWatch } from '../src/game/watch';
import { loadBattle, loadDaily, loadDefeat, loadTries, saveBattle, saveTries, type BattleKind, type Defeat, type Interrupted } from '../src/store';
import { RIDDLES } from '../src/game/riddles';
import { newCampaign } from '../src/game/campaign';
import { letters, packed, TALKS } from '../src/game/fireside';
import { arrival, pack, seal, unpack } from '../src/travel';
import { game } from './helpers';

const campaign = { ...newCampaign('grim'), salvage: 7, stars: { landfall: 3 }, met: ['shuck' as const], learned: ['walk'] };
const daily = { day: '2027-01-02', best: 9, streak: 2, record: 14 };
const feats = ['dark' as const, 'drown' as const];

const riddles = [RIDDLES[0]!.id];

describe('a game as a line of text', () => {
  it('comes back as it was, also from the middle of a message with broken lines', () => {
    const code = pack({ campaign, daily, feats, riddles, today: daily });
    expect(game(code)).toEqual({ campaign, daily, feats, riddles, today: daily });
    expect(game(pack({ campaign, daily: null, feats: [], riddles: [], today: null }))).toEqual({ campaign, daily: null, feats: [], riddles: [], today: null });
    expect(game(` ${code.replace(/.{60}/g, '$&\n')}\n`)).toEqual({ campaign, daily, feats, riddles, today: daily });
  });

  it('knows everything that was said by the fire, in little room, and still reads a code from before that', () => {
    expect(new Set(TALKS.map(({ id }) => letters(id))).size).toBe(TALKS.length);
    const pairs = ['mara+rook', 'juno+mara', 'juno+rook', 'hessel+mara', 'hessel+rook', 'hessel+juno', 'edda+mara', 'edda+rook', 'edda+juno', 'edda+hessel'];
    const fire = { heard: TALKS.map(({ id }) => id), rests: true as const, bonds: Object.fromEntries(pairs.map((pair) => [pair, 3])) };
    const rest = { daily: null, feats: [], riddles: [], today: null };
    const [plain, full] = [pack({ campaign, ...rest }), pack({ campaign: { ...campaign, fire }, ...rest })];
    expect(game(full)!.campaign.fire).toEqual(fire);
    expect(full.length - plain.length).toBeLessThan(400);
    // Older codes had them in full.
    const old = `SALT1-${btoa(JSON.stringify({ campaign: { ...campaign, fire }, ...rest })).replace(/=+$/, '')}`;
    expect(game(old)!.campaign.fire).toEqual(fire);
    expect(packed({ heard: [], bonds: {} })).toEqual({ heard: '', bonds: {} });
    expect(game(pack({ campaign: { ...campaign, fire: { heard: [], bonds: {} } }, ...rest }))!.campaign.fire).toEqual({ heard: [], bonds: {} });
  });

  it('is refused when a part is missing or it is something else', () => {
    const code = pack({ campaign, daily, feats, riddles, today: daily });
    for (const bad of ['', 'hello', 'SALT1-', code.slice(0, -30), code.slice(6), code.replace('SALT2-', 'SALT2-xx'), code.replace('SALT2-', 'SALT1-'), `SALT1-${btoa('{"campaign":{}}')}`]) expect(unpack(bad), bad.slice(0, 20)).toBe('cut');
  });
});

describe('what may happen to a code on its way', () => {
  const code = pack({ campaign, daily, feats, riddles, today: daily });

  it.each(['\nSent from my phone', ' this is my game', '\n\nWysłano z telefonu', '\n21:07', ' ok', '. Bye!', '\u200b'])('words after it are left out: %j', (words) => {
    expect(game(`Here it is:\n${code.replace(/.{70}/g, '$&\n')}${words}`)).toEqual(game(code));
    // One of before has no check sum, and ends where it can be read.
    const old = `SALT1-${btoa(JSON.stringify({ campaign, daily, feats, riddles, today: daily })).replace(/=+$/, '')}`;
    expect(game(`${old}${words}`)).toEqual(game(code));
  });

  it('it may be quoted, and stand behind one that was cut', () => {
    expect(game(`> ${code.replace(/.{70}/g, '$&\n> ')}`)).toEqual(game(code));
    expect(game(`${code.slice(0, 80)}\n${code}`)).toEqual(game(code));
  });

  it('with a wrong letter, or letters and pieces in the wrong place, it is never taken for another game', () => {
    const long = pack({ ...rest, battles: { mission: fought } });
    const right = JSON.stringify(game(long));
    const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let tried = 0;
    const refused = (text: string): void => {
      tried += 1;
      const found = game(text);
      if (found && JSON.stringify(found) !== right) expect.fail(`taken: ${text}`);
    };
    for (let i = 6; i < long.length; i++) {
      for (const add of [1, 22]) refused(long.slice(0, i) + abc[(abc.indexOf(long[i]!) + add) % 64] + long.slice(i + 1));
      refused(long.slice(0, i) + (long[i + 1] ?? '') + long[i] + long.slice(i + 2));
      refused(long.slice(0, i) + long.slice(i, i + 40) + long.slice(i));
      refused(long.slice(0, i) + long.slice(i + 40, i + 80) + long.slice(i, i + 40) + long.slice(i + 80));
    }
    expect(tried).toBeGreaterThan(5000);
  });

  it('that a newer version has made is not called cut', () => {
    expect(unpack(code.replace('SALT2', 'SALT3'))).toBe('newer');
    expect(unpack(`${code.replace('SALT2', 'SALT3')} ${code}`)).toMatchObject({ lacks: null });
  });
});

const rest = { campaign, daily: null, feats: [], riddles: [], today: null };
const { place, crew, seed } = createDaily('2026-12-28');
const night = (turn: number): Battle => ({ ...createBattle(place, crew, seed), turn });
const waits = (battle: Battle, mission: string | null, theme: string = place.theme): Interrupted => ({ version: 1, mission, theme, battle, rewinds: 2, turns: [battle], undos: [] });
const mission = MISSIONS[2]!;
const fought = waits(createBattle(mission, createDaily('2026-12-28').crew, 3), mission.id, mission.theme);

describe('the battles that wait', () => {
  it('come along with the game, each as it was', () => {
    const battles = { mission: fought, watch: waits(night(4), null), daily: waits(night(2), '2026-12-28') };
    const found = game(` ${pack({ ...rest, battles }).replace(/.{60}/g, '$&\n')}`)!;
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
    const came = game(pack({ ...rest, battles: { mission: { ...lost, turns: [fought.battle, fought.battle] } } }))!.battles!.mission;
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
    expect(Object.keys(game(pack({ ...rest, battles: all }))!.battles!)).toHaveLength(4);
  });

  it('are refused whole when the code was cut off anywhere', () => {
    const code = pack({ ...rest, battles: { watch: waits(night(4), null), mission: fought } });
    for (let length = 0; length < code.length; length++) if (game(code.slice(0, length))) expect.fail(`${length} of ${code.length} letters were taken`);
    expect(game(code)!.battles!.watch).toBeDefined();
  });

  it('are left out, and said to be, when this version does not know something in them', () => {
    const board = night(4);
    const foe = board.units.find(({ side }) => side === 'foe')!;
    const strange = { ...board, units: [...board.units, { ...foe, id: 999, kind: 'notyetmade', x: 0, y: 0 }] } as unknown as Battle;
    const unknown = pack({ ...rest, battles: { watch: { ...waits(night(4), null), version: 99 } } });
    const damaged = pack({ ...rest, battles: { watch: { ...waits(night(4), null), battle: {} as Battle } } });
    const nowhere = pack({ ...rest, battles: { mission: { ...fought, mission: 'not-yet-made' } } });
    const newer = pack({ ...rest, battles: { watch: waits(strange, null) } });
    for (const bad of [unknown, damaged, nowhere, newer]) {
      const found = unpack(bad);
      expect(found).toMatchObject({ lacks: 'battle', luggage: { campaign: { salvage: 7 } } });
      expect(game(bad)!.battles).toBeUndefined();
    }
    expect(unpack(pack(rest))).toMatchObject({ lacks: null });
    expect(unpack(seal({ ...rest, feats: ['dark', 'not-yet-made'] }))).toMatchObject({ lacks: 'something' });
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
    expect(arrival(found({}), '2026-12-28', 'battle')).toContain('did not come through');
    expect(arrival(found({}), '2026-12-28')).not.toContain('did not come through');
  });

  describe('in the app', () => {
    const DAY = '2026-12-28';
    const kept = new Map<string, string>();
    /** So many letters fit into the storage. */
    let room = Infinity;
    beforeEach(() => {
      kept.clear();
      room = Infinity;
      vi.useFakeTimers({ now: new Date(`${DAY}T20:00:00`) });
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => kept.get(key) ?? null, removeItem: (key: string) => void kept.delete(key),
        setItem: (key: string, value: string) => {
          if ([...kept].reduce((sum, [other, text]) => sum + (other === key ? 0 : text.length), value.length) > room) throw new Error('full');
          kept.set(key, value);
        },
      });
    });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
    /** The app without a screen: what it says on the title. */
    const device = (more: { [key: string]: unknown } = {}): { [key: string]: any } => {
      const app = Object.create(App.prototype) as { [key: string]: any };
      return Object.assign(app, { campaign, settings: {}, feats: [], unpraised: [], riddles: [], today: null, daily: null, tries: new Map(), beat: 0, ashore: () => {}, screens: { watches: (state: unknown) => { app.watched = state; } }, title: (came?: string) => { app.said = came; } }, more);
    };
    const daysOf = (day: string, best: number, streak: number, record: number) => ({ day, best, streak, record });

    it('takes the place of the game that was here, and says so on the title', () => {
      saveBattle('sea', waits(night(9), null));
      saveBattle('mission', fought);
      const code: string = device().luggage().code;
      kept.clear();
      // What waits here and is not in the code goes with the old game.
      saveBattle('watch', waits(night(7), null));
      const app = device();
      expect(app.luggage().use(code)).toBe('moved');
      expect(loadBattle('mission')!.mission).toBe(mission.id);
      expect(loadBattle('sea')!.battle.turn).toBe(9);
      expect(loadBattle('watch')).toBeNull();
      expect(loadDefeat()).toBeNull();
      expect(app.said).toContain('A night watch is waiting.');
    });

    it('changes nothing when the code is not whole, is newer, or does not fit', () => {
      saveBattle('watch', waits(night(7), null));
      const app = device({ campaign: { ...campaign, salvage: 1 }, daily: daysOf(DAY, 9, 5, 14) });
      app.keep();
      const before = [...kept].sort();
      const code = pack({ ...rest, daily, battles: { mission: fought, sea: waits(night(5), null) } });
      room = before.reduce((sum, [, text]) => sum + text.length, 0) + 500;
      for (const [text, says] of [[code.slice(0, -9), 'cut'], [code.replace('SALT2', 'SALT9'), 'newer'], [code, 'full']] as const) {
        expect(app.luggage().use(text)).toBe(says);
        expect([...kept].sort()).toEqual(before);
        expect([app.campaign.salvage, app.daily.best, app.said]).toEqual([1, 9, undefined]);
      }
    });

    it('asks before it leaves out what this version does not know', () => {
      const app = device({ campaign: { ...campaign, salvage: 1 } });
      const code = pack({ ...rest, battles: { watch: { ...waits(night(4), null), version: 99 } } });
      expect(app.luggage().use(code)).toBe('partly');
      expect([app.campaign.salvage, kept.size]).toEqual([1, 0]);
      expect(app.luggage().use(code, true)).toBe('moved');
      expect([app.campaign.salvage, app.said]).toEqual([7, expect.stringContaining('did not come through')]);
    });

    it('keeps the nights in a row and the longest watch of both devices', () => {
      const app = device({ daily: daysOf(DAY, 9, 5, 14) });
      app.luggage().use(pack({ ...rest, daily: daysOf('2026-12-20', 1, 1, 20) }));
      expect(app.daily).toEqual(daysOf(DAY, 9, 5, 20));
      expect(loadDaily()).toEqual(app.daily);
      // A code without any takes nothing away, neither now nor after a reload.
      app.luggage().use(pack(rest));
      expect([app.daily, loadDaily()]).toEqual([daysOf(DAY, 9, 5, 20), daysOf(DAY, 9, 5, 20)]);
      app.luggage().use(pack({ ...rest, daily: daysOf(DAY, 11, 2, 11) }));
      expect(app.daily).toEqual(daysOf(DAY, 11, 5, 20));
    });

    it('takes along how often the riddle of the day did not work out, and the higher number counts', () => {
      saveTries(DAY, 4);
      const code: string = device().luggage().code;
      saveTries(DAY, 1);
      device().luggage().use(code);
      expect(loadTries(DAY)).toBe(4);
      saveTries(DAY, 6);
      device().luggage().use(code);
      expect(loadTries(DAY)).toBe(6);
    });

    it('takes along the tricks that nobody has been praised for', () => {
      const code: string = device({ feats: ['dark', 'drown'], unpraised: ['dark', 'drown'] }).luggage().code;
      const app = device({ feats: ['drown'] });
      app.luggage().use(code);
      // Here somebody has been praised for one of them.
      expect([[...app.feats].sort(), app.unpraised]).toEqual([['dark', 'drown'], ['dark']]);
    });

    it('counts the watch of yesterday where the game goes on, and one that is given up here', () => {
      saveBattle('daily', waits(night(9), '2026-12-27'));
      const code: string = device({ daily: daysOf('2026-12-26', 3, 4, 5) }).luggage().code;
      kept.clear();
      const app = device();
      app.luggage().use(code);
      app.watches();
      expect(app.daily).toEqual(daysOf('2026-12-27', 8, 5, 8));
      expect(app.watched.over).toBe(8);
      saveBattle('daily', waits(night(4), DAY));
      app.luggage().use(pack(rest));
      expect(app.daily).toEqual(daysOf(DAY, 3, 6, 8));
    });
  });
});
