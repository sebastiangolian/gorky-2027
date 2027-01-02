import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { allowed, run } from '../src/game/battle';
import { lampsBy, pumpBy, reachable, targets } from '../src/game/board';
import { newCampaign } from '../src/game/campaign';
import { DARES, taken } from '../src/game/dares';
import { witness } from '../src/game/deeds';
import { remember } from '../src/game/feats';
import { helped, HELPS } from '../src/game/helps';
import { CREW, CREW_KINDS } from '../src/game/kinds';
import { ALL_MISSIONS } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle, Command } from '../src/game/state';
import { createWatch } from '../src/game/watch';
import type { BattleKind } from '../src/store';
import { squeeze, unsqueeze } from '../src/core/squeeze';
import { readCampaign, readInterrupted } from '../src/store';
import { pack } from '../src/travel';
import { game } from './helpers';

const rest = { campaign: newCampaign('calm'), daily: null, feats: [], riddles: [], today: null };
const people = () => CREW_KINDS.map((kind) => ({ ...recruit(kind), hp: 14, maxHp: 14, attacks: [...CREW[kind].attacks] }));
const anything = (b: Battle, random: Random): Command => {
  if (b.gifts?.length) return { do: 'gift', gift: random.pick(b.gifts) };
  const crew = b.units.filter((unit) => unit.side === 'crew');
  if (crew.length === 0 || random.chance(0.2)) return { do: 'end' };
  const unit = random.pick(crew);
  if (random.chance(0.45)) return { do: 'move', id: unit.id, to: random.pick(reachable(b, unit)) };
  const lamp = lampsBy(b, unit)[0];
  if (lamp && random.chance(0.4)) return { do: 'kindle', id: unit.id, lamp: lamp.id };
  const pump = pumpBy(b, unit);
  if (pump && allowed(b, { do: 'pump', id: unit.id, pump: pump.id }) && random.chance(0.4)) return { do: 'pump', id: unit.id, pump: pump.id };
  const attack = random.pick(unit.attacks);
  const at = targets(b, unit, attack);
  return at.length > 0 ? { do: 'attack', id: unit.id, attack, at: random.pick(at) } : { do: 'end' };
};
/** As a saved battle. Who has struck and opened something are sets, and reading puts them into the order of the crew. */
const plain = (b: Battle): Battle => {
  const one = JSON.parse(JSON.stringify(b)) as Battle;
  if (one.deeds) for (const which of ['struck', 'opened'] as const) (one.deeds as unknown as Record<string, string[]>)[which]!.sort();
  (one.dare?.did as string[] | undefined)?.sort();
  return one;
};
const LEVELS = ['calm', 'steady', 'grim'] as const;
let moved = 0;

const travels = (kind: BattleKind, mission: string | null, theme: string, start: Battle, seed: number, told: string): void => {
  const random = new Random(seed);
  let here = start;
  let there: Battle | null = null;
  for (let i = 0; i < 36 && here.result === 'playing'; i++) {
    if (i % 11 === 3) {
      const code = pack({ ...rest, battles: { [kind]: { version: 1, mission, theme, battle: here, rewinds: 2, turns: [start, here], undos: [here] } } });
      const came = game(code)!.battles?.[kind];
      expect(plain(came!.battle), `${told}, step ${i}`).toEqual(plain(here));
      [there, moved] = [came!.battle, moved + 1];
    }
    const command = anything(here, random);
    const step = (b: Battle): Battle => {
      const { battle, events } = run(b, command);
      if (events.length === 0) return battle;
      if (kind === 'mission') battle.deeds = witness(b, command, events, battle);
      battle.tally = remember(b, command, events);
      return battle;
    };
    if (there) there = step(there);
    here = step(here);
    if (there) expect(plain(there), `${told}, after ${i}`).toEqual(plain(here));
  }
};


describe('a battle that is saved, or moved to another device', () => {
  it('plays on as it would have, in every mission, with help and dares', () => {
    ALL_MISSIONS.forEach((mission, n) => {
      const level = LEVELS[n % 3]!;
      const dares = DARES[mission.id] ?? [];
      const dare = n % 3 !== 0 && dares.length > 0 ? dares[n % dares.length] : undefined;
      const battle = createBattle(n % 2 ? helped(mission, HELPS.filter(({ to }) => to === mission.id)) : mission, people(), n, level);
      travels('mission', mission.id, mission.theme, { ...battle, ...(dare ? { dare: taken(dare) } : {}), ...(n % 5 === 0 ? { again: true as const } : {}) }, n + 1, `${mission.id} ${level} ${dare?.id ?? ''}`);
    });
    expect(moved).toBeGreaterThan(ALL_MISSIONS.length);
  });

  it('plays on in every mission of the middle setting, where some creatures are thicker and the great ones strike more often', () => {
    let fierce = 0;
    ALL_MISSIONS.filter(({ steady }) => steady).forEach((mission, n) => {
      const battle = createBattle(mission, people(), n, 'steady');
      // The great ones are in their second half from the start.
      for (const unit of battle.units) if (unit.fierce) [unit.hp, fierce] = [Math.floor(unit.maxHp / 2), fierce + 1];
      travels('mission', mission.id, mission.theme, battle, n + 40, `${mission.id} steady`);
    });
    expect(fierce).toBe(3);
  });

  it('plays on in a night watch, on land and on the Petrel', () => {
    for (let seed = 1; seed <= 6; seed++) for (const sea of [false, true]) {
      const place = createWatch(seed, CREW_KINDS.slice(0, 4), sea);
      travels(sea ? 'sea' : 'watch', null, place.theme, createBattle(place, people().slice(0, 4), seed, LEVELS[seed % 3]!), seed, `watch ${seed} ${sea}`);
    }
  });

  it('is only taken when it makes sense, whatever stands in it, and then the turn can end', () => {
    const place = createWatch(9, CREW_KINDS.slice(0, 4), true);
    let battle = createBattle(place, people().slice(0, 4), 9);
    for (let i = 0; i < 4; i++) battle = run(battle, { do: 'end' }).battle;
    const whole = { version: 1, mission: null, theme: place.theme, rewinds: 2, battle: { ...battle, falls: [{ kind: 'mara', turn: 2, blows: [{ amount: 2, by: 'shuck', with: 'pinch' }], sea: false }], deeds: { done: [{ what: 'saved', by: 'mara', to: 'rook', with: 'hook' }], opened: [], struck: ['mara'], hurt: true, harm: { pinch: 2 } }, tally: { drowned: 0, lamps: 0, rings: 0, hurt: true }, shown: { turn: 5, move: 'here', idea: { id: 1, does: [{ do: 'move', id: 1, to: { x: 1, y: 1 } }] } } } };
    expect(readInterrupted('watch', whole)).not.toBeNull();
    const paths: (readonly string[])[] = [];
    const walk = (value: unknown, path: readonly string[]): void => {
      paths.push(path);
      if (typeof value === 'object' && value !== null) for (const [key, one] of Object.entries(value)) walk(one, [...path, key]);
    };
    walk(whole, []);
    const bad = ['<img src=x>', -1, 0.5, 1e9, null, {}, ['<b>'], '__proto__', 'constructor', undefined];
    const text = JSON.stringify(whole);
    let refused = 0;
    let tried = 0;
    for (const path of paths.slice(1)) for (const wrong of bad) {
      // Every place once with a mark, the rest in turn.
      if (wrong !== bad[0] && (tried + path.length) % 7 !== 0) { tried += 1; continue; }
      tried += 1;
      const value = JSON.parse(text);
      const last = path.slice(0, -1).reduce((at: any, key) => at[key], value);
      last[path.at(-1)!] = wrong;
      const told = `${path.join('.')} = ${JSON.stringify(wrong)}`;
      const read = readInterrupted('watch', value);
      if (!read) { refused += 1; continue; }
      expect(JSON.stringify(read), told).not.toMatch(/[<>]|constructor|__proto__/);
      expect(() => run(read.battle, { do: 'end' }), told).not.toThrow();
    }
    expect(refused).toBeGreaterThan(200);
  });

  it('is not lost because an upgrade has been worded differently since', () => {
    const place = createWatch(9, CREW_KINDS.slice(0, 4));
    const battle = structuredClone(createBattle(place, people().slice(0, 4), 9));
    battle.units.find(({ kind }) => kind === 'rook')!.mods = { rivet: { fire: 1, text: 'As it was called last year.' } };
    expect(readInterrupted('watch', { version: 1, mission: null, theme: place.theme, rewinds: 0, battle })?.battle.units.find(({ kind }) => kind === 'rook')!.mods).toEqual({ rivet: { fire: 1 } });
  });

  it('is refused when two stand in one place, or somebody stands in a wall or half off the board', () => {
    const place = createWatch(9, CREW_KINDS.slice(0, 4));
    const battle = createBattle(place, people().slice(0, 4), 9);
    const taken = (change: (b: Battle) => void): boolean => {
      const now = structuredClone(battle);
      change(now);
      return readInterrupted('watch', { version: 1, mission: null, theme: place.theme, rewinds: 0, battle: now }) !== null;
    };
    expect(taken(() => {})).toBe(true);
    expect(taken(({ units }) => Object.assign(units[1]!, { x: units[0]!.x, y: units[0]!.y }))).toBe(false);
    expect(taken(({ units, terrain, w }) => { terrain[units[0]!.y * w + units[0]!.x] = 'wall'; })).toBe(false);
    expect(taken(({ units, w }) => Object.assign(units[0]!, { x: w - 1, size: 2 }))).toBe(false);
    expect(taken(({ units }) => { units[1]!.id = units[0]!.id; })).toBe(false);
  });
});

describe('a game that was saved', () => {
  it('has only names and whole numbers in it, whatever stood there', () => {
    const mark = '<img src=x>';
    const campaign = readCampaign({
      ...newCampaign('steady'), salvage: 7.5, watch: 1e300, sea: 3, stars: { landfall: 3, [mark]: 2, road: mark, toll: 1.5 }, learned: [mark, 'walk'], lost: mark, seen: [mark], dares: [mark], grim: [mark, 'landfall'], met: [mark, 'shuck'], home: [mark], ways: [mark],
      crew: { mara: { hp: mark, upgrades: [mark, 'mara-hook'] }, rook: { hp: 2.5, upgrades: ['constructor'] } }, ended: { of: mark, how: 'sea' }, fire: { heard: [mark], of: mark, lost: [mark], bonds: { [mark]: 2, 'mara+rook': [mark, 'oil'] } },
    })!;
    expect(JSON.stringify(campaign)).not.toMatch(/[<>]/);
    expect(campaign).toMatchObject({ salvage: 7, watch: 99_999, sea: 3, stars: { landfall: 3 }, learned: ['walk'], crew: { mara: { hp: 7, upgrades: ['mara-hook'] }, rook: { hp: 2, upgrades: [] } } });
    expect(Object.keys(campaign.stars)).toEqual(['landfall']);
    expect(readCampaign({ ...newCampaign('steady'), salvage: mark })).toBeNull();
  });
});

it('any text is squeezed and comes back', () => {
  const random = new Random(5);
  const signs = ['a', 'b', '"', '\\', 'ż', 'Ł', '👩‍🚒', '\u0000', '\u2028', '漢', ' ', '0'];
  for (let i = 0; i < 400; i++) {
    const few = signs.slice(0, random.int(1, signs.length));
    const text = Array.from({ length: random.int(0, i % 50 === 0 ? 30_000 : 400) }, () => random.pick(few)).join('');
    expect(unsqueeze(squeeze(text)) === text, `${i}`).toBe(true);
  }
  // Farther back than two bytes can say.
  const far = `once upon a time${Array.from({ length: 70_000 }, (_, i) => i.toString(36)).join('')}once upon a time`;
  expect(unsqueeze(squeeze(far)) === far).toBe(true);
});
