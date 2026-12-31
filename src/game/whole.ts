import type { Cell } from '../core/grid';
import { isCount, isRecord } from '../core/read';
import { ATTACKS, type Attack, type AttackId } from './attacks';
import { UPGRADES } from './campaign';
import { GIFT_IDS, type GiftId } from './gifts';
import { FOES, PEOPLE, WARDS, type CrewKind, type FoeKind } from './kinds';
import type { Aim, Battle, Command, Goal, Heel, Intent, Prop, Terrain, Unit } from './state';

/**
 * A battle out of a saved game or a code. It can be damaged, made by hand, or from a version that knows more than this one, so it is
 * put together again from what makes sense: whole numbers that can be, and names that are known. If anything else is in it, there is no
 * battle. What the rules can do without is read elsewhere.
 */

class Wrong extends Error {}
const need = (good: boolean): void => {
  if (!good) throw new Wrong();
};
type Fields = Partial<Record<string, unknown>>;

const fields = (value: unknown): Fields => {
  need(isRecord(value));
  return value as Fields;
};
const whole = (value: unknown, most?: number, least?: number): number => {
  need(isCount(value, most, least));
  return value as number;
};
const yes = (value: unknown): boolean => {
  need(typeof value === 'boolean');
  return value as boolean;
};
const one = <T>(value: unknown, known: readonly T[]): T => {
  need(known.includes(value as T));
  return value as T;
};
const list = <T>(value: unknown, read: (item: unknown) => T, most = 200): T[] => {
  need(Array.isArray(value) && value.length <= most);
  return (value as unknown[]).map(read);
};
const table = <T>(value: unknown, isKey: (key: string) => boolean, read: (item: unknown, key: string) => T): Record<string, T> =>
  Object.fromEntries(Object.entries(fields(value)).map(([key, item]) => {
    need(isKey(key));
    return [key, read(item, key)];
  }));
/** Only what is there. */
const maybe = <K extends string, T>(from: Fields, key: K, read: (value: unknown) => T): Partial<Record<K, T>> => (from[key] === undefined ? {} : ({ [key]: read(from[key]) } as Record<K, T>));

/** More than any mission has. */
const ID = 1_000_000;
const HEALTH = 999;
const TERRAIN = Object.keys({ floor: 1, wall: 1, rubble: 1, water: 1, brine: 1, spikes: 1, crystal: 1, exit: 1, raft: 1 } satisfies Record<Terrain, 1>) as Terrain[];
const FOE_KINDS = Object.keys(FOES) as FoeKind[];
const WARD_KINDS: readonly string[] = Object.keys(WARDS);
const PROPS = [...Object.keys({ lamp: 1, barrel: 1, crate: 1, pump: 1, medicine: 1, basket: 1, teapot: 1 } satisfies Record<Exclude<Prop['kind'], keyof typeof WARDS>, 1>), ...WARD_KINDS] as Prop['kind'][];
const DIRS = [0, 1, 2, 3] as const;
const isAttack = (id: unknown): id is AttackId => typeof id === 'string' && Object.hasOwn(ATTACKS, id);
const attack = (id: unknown): AttackId => {
  need(isAttack(id));
  return id as AttackId;
};
const foe = (kind: unknown): FoeKind => one(kind, FOE_KINDS);
const person = (kind: unknown): CrewKind => one(kind, PEOPLE);

const NUMBERS = ['range', 'damage', 'charges', 'push', 'light', 'fire', 'heal'] as const;
const SWITCHES = ['pull', 'splash', 'shock', 'breaks', 'brine', 'snuff', 'lamp', 'keg', 'blunt', 'hold', 'last'] as const;
/** One that has been worded differently since is left out: then the words of the attack itself stand there. */
const TEXTS: readonly unknown[] = UPGRADES.flatMap(({ mod }) => mod?.[1].text ?? []);
const change = (value: unknown): Partial<Attack> => {
  const now = fields(value);
  need(Object.keys(now).every((key) => key === 'text' || [...NUMBERS, ...SWITCHES].some((known) => known === key)));
  return Object.assign({}, ...NUMBERS.map((key) => maybe(now, key, (n) => whole(n, 99))), ...SWITCHES.map((key) => maybe(now, key, yes)), TEXTS.includes(now.text) ? { text: now.text } : {});
};

const aimed = (value: unknown): Aim => {
  const aim = fields(value);
  if (aim.dir !== undefined) return { dir: one(aim.dir, DIRS) };
  return aim.who !== undefined ? { who: whole(aim.who, ID) } : { dx: whole(aim.dx, 20, -20), dy: whole(aim.dy, 20, -20) };
};
const intent = (value: unknown): Intent => {
  const now = fields(value);
  return { attack: attack(now.attack), aim: aimed(now.aim) };
};

const goal = (value: unknown): Goal => {
  const now = fields(value);
  if (now.kind === 'survive') return { kind: 'survive', turns: whole(now.turns, 99, 1) };
  if (now.kind === 'hunt') return { kind: 'hunt', foe: foe(now.foe) };
  return { kind: one(now.kind, ['clear', 'riddle', 'exit', 'lamps', 'gather', 'watch'] as const) };
};
const heel = (value: unknown): Heel => {
  const now = fields(value);
  return { every: whole(now.every, 99, 1), to: one(now.to, [1, 3] as const), ...maybe(now, 'rises', (rises) => whole(rises, 99, 1)) };
};
const gift = (id: unknown): GiftId => one(id, GIFT_IDS);

const isTurn = (turn: string): boolean => /^\d{1,4}$/.test(turn);

/** An order, whether or not it can be given. */
export const readCommand = (value: unknown): Command | null => attempt(() => {
  const now = fields(value);
  const cell = (at: unknown): Cell => ({ x: whole(fields(at).x, 20), y: whole(fields(at).y, 20) });
  const id = now.do === 'end' || now.do === 'gift' ? 0 : whole(now.id, ID);
  if (now.do === 'move') return { do: 'move', id, to: cell(now.to) };
  if (now.do === 'attack') return { do: 'attack', id, attack: attack(now.attack), at: cell(now.at) };
  if (now.do === 'kindle') return { do: 'kindle', id, lamp: whole(now.lamp, ID) };
  if (now.do === 'pump') return { do: 'pump', id, pump: whole(now.pump, ID) };
  return now.do === 'gift' ? { do: 'gift', gift: gift(now.gift) } : { do: one(now.do, ['end'] as const) };
});

const attempt = <T>(read: () => T): T | null => {
  try {
    return read();
  } catch (error) {
    if (error instanceof Wrong) return null;
    throw error;
  }
};

/** What the rules need. What people say about it later, the dare and the like come from elsewhere. */
export type Bare = Omit<Battle, 'dare' | 'chance' | 'helps' | 'again' | 'shown' | 'deeds' | 'falls' | 'tally'>;

export const readBoard = (value: unknown): Bare | null => attempt(() => {
  const b = fields(value);
  const [w, h] = [whole(b.w, 12, 1), whole(b.h, 16, 1)];
  const size = w * h;
  const cell = (at: unknown): Cell => ({ x: whole(fields(at).x, w - 1), y: whole(fields(at).y, h - 1) });
  const unit = (from: unknown): Unit => {
    const now = fields(from);
    const crew = one(now.side, ['crew', 'foe'] as const) === 'crew';
    const maxHp = whole(now.maxHp, HEALTH, 1);
    const wide = one(now.size, [1, 2] as const);
    const { x, y } = cell(now);
    need(x + wide <= w && y + wide <= h);
    return {
      id: whole(now.id, ID), side: crew ? 'crew' : 'foe', kind: crew ? person(now.kind) : foe(now.kind), x, y, size: wide, hp: Math.min(maxHp, whole(now.hp, HEALTH, 1)), maxHp, move: whole(now.move, 99),
      attacks: list(now.attacks, attack, 20), mods: table(now.mods, isAttack, change), charges: table(now.charges, isAttack, (left) => whole(left, 99)),
      moved: yes(now.moved), acted: yes(now.acted), facing: one(now.facing, DIRS), intents: list(now.intents, intent, 20), count: whole(now.count),
      ...maybe(now, 'stuck', (turn) => whole(turn)), ...maybe(now, 'grip', yes), ...maybe(now, 'fierce', yes), ...maybe(now, 'held', (by) => list(by, (id) => whole(id, ID))),
    };
  };
  const prop = (from: unknown): Prop => {
    const now = fields(from);
    const kind = one(now.kind, PROPS);
    const guarded = WARD_KINDS.includes(kind);
    const most = guarded ? whole(now.maxHp, HEALTH, 1) : 0;
    return { id: whole(now.id, ID), kind, ...cell(now), lit: yes(now.lit), ...maybe(now, 'own', yes), ...(guarded ? { hp: Math.min(most, whole(now.hp, HEALTH)), maxHp: most } : {}), ...maybe(now, 'worked', (turn) => whole(turn)) };
  };
  const battle: Bare = {
    w, h, terrain: list(b.terrain, (kind) => one(kind, TERRAIN)), units: list(b.units, unit), props: list(b.props, prop), glows: list(b.glows, (glow) => ({ ...cell(glow), turns: whole(fields(glow).turns, 99) }), 999),
    fire: list(b.fire, (turns) => whole(turns, 99)), marks: list(b.marks, (mark) => ({ ...cell(mark), foe: foe(fields(mark).foe) })), waves: table(b.waves, isTurn, (wave) => list(wave, foe)), gates: list(b.gates, cell),
    goal: goal(b.goal), flood: b.flood === null ? null : whole(b.flood), turn: whole(b.turn, 9999, 1), result: one(b.result, ['playing', 'won', 'lost'] as const), salvage: whole(b.salvage), crates: whole(b.crates), fallen: list(b.fallen, person),
    random: whole(b.random, 2 ** 40), nextId: whole(b.nextId, ID), grim: yes(b.grim), ...maybe(b, 'heel', heel), ...maybe(b, 'calling', (most) => whole(most, 99)), ...maybe(b, 'crust', (all) => table(all, isTurn, (more) => whole(more, 99))),
    ...maybe(b, 'gifts', (all) => list(all, gift)), ...maybe(b, 'taken', (all) => list(all, gift, 9999)), ...maybe(b, 'beaten', (n) => whole(n, 99_999)),
  };
  need(battle.terrain.length === size && battle.fire.length === size);
  // Nobody stands in anybody else, and no number is there twice.
  const taken = battle.units.flatMap(({ x, y, size: wide }) => Array.from({ length: wide * wide }, (_, i) => (y + Math.floor(i / wide)) * w + x + (i % wide)));
  const ids = [...battle.units, ...battle.props].map(({ id }) => id);
  need(new Set(taken).size === taken.length && new Set(ids).size === ids.length && taken.every((at) => battle.terrain[at] !== 'wall' && battle.terrain[at] !== 'rubble'));
  return battle;
});
