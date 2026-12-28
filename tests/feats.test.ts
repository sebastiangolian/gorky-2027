import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { newCampaign, daresOf, isBegun } from '../src/game/campaign';
import { FEAT_IDS, feats, remember, shownFeats, tallyOf, type FeatId, type Tally } from '../src/game/feats';
import type { Battle, Command } from '../src/game/state';
import { ATTACKS } from '../src/game/attacks';
import { FOES } from '../src/game/kinds';
import { missionById } from '../src/game/missions';
import { metRules } from '../src/game/met';
import { readFeats } from '../src/store';
import { declare, find, scene } from './helpers';

/** Plays commands one after another and says which feats came of it. */
const done = (start: Battle, commands: readonly ((b: Battle) => Command)[], tally: Partial<Tally> = {}): FeatId[] => {
  let b: Battle = { ...start, tally: { ...tallyOf(start), ...tally } };
  return commands.flatMap((next) => {
    const command = next(b);
    const { battle, events } = run(b, command);
    const fresh = feats(b, command, events, battle);
    battle.tally = remember(b, command, events);
    // The page is closed and opened again after every command.
    b = JSON.parse(JSON.stringify(battle)) as Battle;
    return fresh;
  });
};
const end = (): Command => ({ do: 'end' });

describe('feats', () => {
  it('two that drown in one turn, but not in two', () => {
    const b = scene(['~s.s~', '..M..', '.....']);
    b.units = b.units.map((unit) => (unit.side === 'foe' ? { ...unit, move: 0 } : unit));
    const swing = (at: Battle): Command => ({ do: 'attack', id: find(at, 'mara').id, attack: 'anchor', at: { x: 1, y: 0 } });
    const both = { ...b, units: b.units };
    const { battle, events } = run(both, swing(both));
    const drowned = events.filter((event) => event.t === 'die' && event.drowned).length;
    expect(feats({ ...both, tally: { ...tallyOf(both), drowned: 2 - drowned } }, swing(both), events, battle)).toContain('drown');
    expect(done(both, [end, end])).not.toContain('drown');
  });

  it('three lamps, and three rings kept shut', () => {
    const b = scene(['lMl', '.l.', '...']);
    const kindle = (at: Battle): Command => ({ do: 'kindle', id: find(at, 'mara').id, lamp: at.props.find((prop) => !prop.lit)!.id });
    expect(done(b, [kindle], { lamps: 2 })).toEqual(['lamps']);
    expect(done(b, [kindle])).toEqual([]);
    const ring = { ...scene(['M..']), marks: [{ x: 0, y: 0, foe: 'shuck' as const }] };
    expect(done(ring, [end], { rings: 2 })).toContain('rings');
  });

  it('a friend dragged out of harm, but not out of nothing', () => {
    const rope = (at: Battle): Command => ({ do: 'attack', id: find(at, 'edda').id, attack: 'rope', at: find(at, 'rook') });
    const calm = scene(['D..R.', '.....', '.....']);
    expect(done(calm, [rope])).toEqual([]);
    const danger = declare(scene(['D..Rs', '.....', '.....']), 'shuck', 'pinch', { dir: 3 });
    expect(done(danger, [rope])).toEqual(['rope']);
  });

  it('a win without a scratch counts only when the whole battle was seen', () => {
    const b = { ...scene(['M.E']), goal: { kind: 'exit' as const }, units: scene(['M.E']).units.filter(({ kind }) => kind === 'mara') };
    const walk = (at: Battle): Command => ({ do: 'move', id: find(at, 'mara').id, to: { x: 2, y: 0 } });
    expect(done(b, [walk])).toEqual(['unhurt']);
    expect(done({ ...b, turn: 3 }, [walk])).toEqual([]);
    expect(done({ ...b, fallen: ['rook'] }, [walk])).toEqual(['unhurt', 'alone']);
  });

  it('are not forgotten when the page is closed, and a battle from an older version tells what it knows', () => {
    const b = { ...scene(['M.E']), goal: { kind: 'exit' as const }, units: scene(['M.E']).units.filter(({ kind }) => kind === 'mara') };
    const walk = (at: Battle): Command => ({ do: 'move', id: find(at, 'mara').id, to: { x: at.units[0]!.x + 1, y: 0 } });
    expect(done(b, [end, walk, end, walk])).toEqual(['unhurt']);
    // The version before kept no tally, but it knew whether anybody had been hurt.
    const old = (hurt: boolean): Battle => ({ ...b, turn: 3, deeds: { done: [], opened: [], struck: [], hurt } });
    const last = (at: Battle): Command => ({ do: 'move', id: find(at, 'mara').id, to: { x: 2, y: 0 } });
    expect(done(old(false), [last])).toEqual(['unhurt']);
    expect(done(old(true), [last])).toEqual([]);
    // Two that drown in the same turn, with a break between them.
    const wet = scene(['.....', '~sM..', '.....', '~sH..', '.....']);
    const hook = (at: Battle): Command => ({ do: 'attack', id: find(at, 'mara').id, attack: 'hook', at: { x: 1, y: 1 } });
    const horn = (at: Battle): Command => ({ do: 'attack', id: find(at, 'hessel').id, attack: 'foghorn', at: { x: 1, y: 3 } });
    expect(done(wet, [hook, horn])).toEqual(['drown']);
    expect(done(wet, [hook, end])).not.toContain('drown');
  });

  it('what was saved is read with care', () => {
    expect(readFeats(['dark', 'dark', 'nonsense', 4])).toEqual(['dark']);
    expect(readFeats(null)).toEqual([]);
    expect(FEAT_IDS).toHaveLength(12);
  });
});

describe('the rules on the page of how to play', () => {
  const after = (ids: string[]) => ({ ...newCampaign('steady'), stars: Object.fromEntries(ids.map((id) => [id, 3])) });

  it('that have not come up wait behind a button', () => {
    expect([...metRules(null)]).toEqual([]);
    expect([...metRules(after(['landfall']))].sort()).toEqual(['chest', 'dare', 'light', 'ring', 'star']);
  });

  it('come to the front as the game goes, also in a save that wrote nothing down about them', () => {
    const late = after(['landfall', 'road', 'infirmary', 'boilers', 'toll', 'raking', 'engine', 'cottage', 'choir', 'cisterns', 'causeway']);
    expect([...metRules({ ...late, met: ['gaff'] })].sort()).toEqual(['brine', 'chest', 'cross', 'dare', 'guard', 'light', 'ring', 'star', 'watch']);
  });
});

describe('the rules that hang on more than the maps', () => {
  const after = (ids: string[]) => ({ ...newCampaign('steady'), stars: Object.fromEntries(ids.map((id) => [id, 3])) });

  it('brine has come up for whoever has met a creature that spits it', () => {
    const campaign = { ...after(['landfall', 'road', 'infirmary']), met: ['shuck' as const, 'wheeze' as const, 'drudge' as const] };
    expect(FOES.wheeze.attacks.some((id) => ATTACKS[id].brine)).toBe(true);
    expect(isBegun(campaign, missionById('boilers')!)).toBe(false);
    expect(metRules(campaign).has('brine')).toBe(true);
  });

  it('dares have come up as soon as the chart offers one', () => {
    const campaign = after(['landfall', 'road']);
    expect(daresOf(campaign, missionById('road')!).length).toBeGreaterThan(0);
    expect(metRules(campaign).has('dare')).toBe(true);
  });
});

describe('the tricks on the page of notes', () => {
  const after = (ids: string[]) => ({ ...newCampaign('steady'), stars: Object.fromEntries(ids.map((id) => [id, 3])) });

  it('tell of nothing that has not come up: a handful after the first mission', () => {
    expect(shownFeats(after(['landfall']), [])).toEqual(['drown', 'own', 'dark', 'rings', 'unhurt', 'alone']);
  });

  it('are all there once everything has come up', () => {
    const late = after(['landfall', 'road', 'infirmary', 'boilers', 'toll', 'raking', 'engine', 'cottage', 'choir', 'cisterns', 'causeway']);
    expect(shownFeats(late, [])).toEqual(FEAT_IDS.filter((id) => id !== 'rope'));
    expect(shownFeats({ ...late, crew: { ...late.crew, edda: { hp: 6, upgrades: [] } } }, [])).toEqual(FEAT_IDS);
  });

  it('keep whatever was done', () => {
    expect(shownFeats(after([]), ['rope'])).toEqual(['rope']);
  });
});
