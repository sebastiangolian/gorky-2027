import { same, step, towards, walk, type Cell } from './core/grid';
import { gender, many, t } from './core/lang';
import type { AttackId } from './game/attacks';
import { allowed, run } from './game/battle';
import { attackOf, blockAt, cellsOf, closes, reachable, stride, targets, terrain, unitAt, unitById, walkable, wardOf } from './game/board';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind, type WardKind } from './game/kinds';
import type { Battle, Command, Prop, Unit } from './game/state';
import { darkened, dooms } from './foretell';

/** Which attack a tap on a creature means, and what is said when there is none that gets there. */

type Strike = Extract<Command, { do: 'attack' }>;

const ward = (kind: WardKind): string => t('{name} is in the way.', { name: WARDS[kind].name });
/** What is said of a thing that stands in the way of an attack. Every kind has to be here; over chests and what heals one reaches. */
const IN_THE_WAY: Record<Prop['kind'], string | null> = {
  lamp: t('A lamp is in the way.'),
  barrel: t('A barrel is in the way.'),
  pump: t('The pump is in the way.'),
  bell: ward('bell'),
  engine: ward('engine'),
  stove: ward('stove'),
  crate: null,
  medicine: null,
  basket: null,
  teapot: null,
};

/** Why somebody does not walk to a free cell now. Nothing if they can, or if nobody could stand there. */
export const noWay = (b: Battle, unit: Unit, cell: Cell): { title: string; text: string } | null => {
  if (b.result !== 'playing' || unitAt(b, cell) || !walkable(b, unit, cell)) return null;
  const { name } = CREW[unit.kind as CrewKind];
  const holder = unit.held && unitById(b, unit.held[0]!);
  if (holder) return { title: `${name}.`, text: t('{foe} holds on: no walking. Kill it or push it away.', { foe: FOES[holder.kind as FoeKind].name }) };
  if (unit.moved) return { title: '', text: t('{name} has already walked this turn.', { name }) };
  const gets = (board: Battle, steps = b.terrain.length): boolean => reachable(board, unit, steps).some((one) => same(one, cell));
  const steps = stride(b, unit);
  if (gets(b, steps)) return null;
  const foes = b.units.filter(({ side }) => side === 'foe');
  const without = (gone: readonly Unit[]): Battle => ({ ...b, units: b.units.filter((one) => !gone.includes(one)) });
  const far = gets(b);
  // Near enough, but for whoever stands there. Or there is no other way at all.
  if (gets(without(foes), far ? steps : undefined)) {
    const who = foes.filter((foe) => gets(without([foe]), far ? steps : undefined));
    return { title: t('No way through.'), text: who[0] ? t('{name} is in the way.', { name: FOES[who[0].kind as FoeKind].name }) : t('Creatures are in the way.') };
  }
  if (far && walk(unit, cell) > steps) return { title: t('Too far.'), text: many(steps, '{name} can only walk 1 cell.', '{name} can only walk {n} cells.', { name }) };
  if (far) {
    // Near enough as the crow flies: what makes the way long is named, if one thing or one kind of ground does.
    const thing = b.props.find((prop) => IN_THE_WAY[prop.kind] && gets({ ...b, props: b.props.filter((one) => one !== prop) }, steps));
    const bare = (ground: 'wall' | 'water'): boolean => gets({ ...b, terrain: b.terrain.map((one) => (one === ground ? 'floor' : one)) }, steps);
    return { title: t('No way through.'), text: thing ? IN_THE_WAY[thing.kind]! : bare('wall') ? t('There is a wall in the way.') : bare('water') ? t('There is water in the way.') : t('The way around is too long.') };
  }
  const thing = b.props.find((prop) => IN_THE_WAY[prop.kind] && gets({ ...b, units: b.units.filter(({ side }) => side === 'crew'), props: b.props.filter((one) => one !== prop) }));
  return { title: t('No way through.'), text: thing ? IN_THE_WAY[thing.kind]! : t('Nobody gets there on foot.') };
};

/** The attacks somebody can hurt with now. */
const blows = (unit: Unit): AttackId[] => unit.attacks.filter((id) => attackOf(unit, id).damage > 0 && unit.charges[id] !== 0);

/** `spoils`: it loses the dare, or puts out a lamp that has to burn here. `dims`: it puts out any lamp. */
interface Blow { command: Strike; loss: number; kills: boolean; harm: boolean; spoils: boolean; dims: boolean; free: boolean }
/** Everybody whom an attack on this cell strikes itself, and whether the dark halves that. What it sets off is another matter. */
const shocked = (b: Battle, unit: Unit, attack: AttackId, { x, y }: Cell): Map<number, boolean> =>
  new Map(run(b, { do: 'attack', id: unit.id, attack, at: { x, y } }).events.flatMap((event) => (event.t === 'hurt' && !event.cause ? [[event.id, event.dark] as const] : [])));

/**
 * One attack on one creature from here: what it costs, and whom. Nothing if it does not get there. Of a big one it takes the cell where it costs most, and rather one where nothing is harmed or spoilt.
 * What runs through brine can also be aimed at any other cell of the pool, but where both cost the same it is aimed at the creature itself.
 */
const strike = (b: Battle, unit: Unit, attack: AttackId, foe: Unit): Blow | null => {
  const cells = targets(b, unit, attack).filter((cell) => allowed(b, { do: 'attack', id: unit.id, attack, at: { x: cell.x, y: cell.y } }));
  const on = (cell: Cell): boolean => unitAt(b, cell)?.id === foe.id;
  const wet = attackOf(unit, attack).shock ? cells.filter((cell) => !on(cell) && terrain(b, cell) === 'brine' && shocked(b, unit, attack, cell).has(foe.id)) : [];
  const blows = [...cells.filter(on), ...wet].map((place) => landing(b, unit, attack, foe, place));
  const [best] = blows.sort((one, two) => Number(one.harm) - Number(two.harm) || Number(one.spoils) - Number(two.spoils) || Number(two.kills) - Number(one.kills) || Number(one.dims) - Number(two.dims) || two.loss - one.loss);
  return best ?? null;
};
const landing = (b: Battle, unit: Unit, attack: AttackId, foe: Unit, place: Cell): Blow => {
  const command = { do: 'attack', id: unit.id, attack, at: { x: place.x, y: place.y } } as const;
  const { battle: after, events } = run(b, command);
  const left = unitById(after, foe.id)?.hp ?? 0;
  const harm = b.units.some(({ id, hp, side }) => side === 'crew' && (unitById(after, id)?.hp ?? 0) < hp) || (wardOf(after)?.hp ?? 0) < (wardOf(b)?.hp ?? 0);
  const dims = darkened(events).length > 0;
  const spoils = (dims && b.goal.kind === 'lamps') || (b.dare?.state === 'open' && after.dare?.state === 'failed');
  return { command, loss: foe.hp - left, kills: left === 0, harm, spoils, dims, free: attackOf(unit, attack).charges === undefined };
};

/** How soon one takes it: a kill for nothing, a kill that spends a use, what else costs nothing, and only then what else spends a use. */
const rank = ({ kills, free }: { kills: boolean; free: boolean }): number => (kills ? 0 : 2) + (free ? 0 : 1);
/** All that hurts it from here, the best first. What spoils something comes after what does not, and what hurts friends last. A lamp is worth less than a kill: that may be what saves somebody. */
const strikes = (b: Battle, unit: Unit, foe: Unit) =>
  blows(unit).flatMap((attack) => strike(b, unit, attack, foe) ?? []).filter(({ loss }) => loss > 0)
    .sort((one, two) => Number(one.harm) - Number(two.harm) || Number(one.spoils) - Number(two.spoils) || Number(two.kills) - Number(one.kills) || Number(one.dims) - Number(two.dims) || rank(one) - rank(two) || two.loss - one.loss);

/**
 * The best way to hit a creature from here: one that kills it, or else the one that costs it most. A use is only spent to kill, or
 * where nothing free does anything. What hurts friends or loses the dare is only offered if nothing else reaches.
 */
export const bestStrike = (b: Battle, unit: Unit, foe: Unit): Strike | null => strikes(b, unit, foe)[0]?.command ?? null;

/** Even the best way to hit it from here hurts a friend or what they guard, or spoils something: it never takes the place of what was meant. */
export const spoiling = (b: Battle, unit: Unit, foe: Unit): boolean => {
  const [best] = strikes(b, unit, foe);
  return !!best && (best.harm || best.spoils);
};

/** Where this attack hits a creature best, wherever on it somebody points. Nothing if it gets to no part of it. */
export const bestPlace = (b: Battle, unit: Unit, attack: AttackId, foe: Unit): Strike | null => strike(b, unit, attack, foe)?.command ?? null;

/** The creatures that this attack gets to only through brine, and whether the dark halves that. */
export const throughBrine = (b: Battle, unit: Unit, attack: AttackId): Map<number, boolean> => {
  const found = new Map<number, boolean>();
  if (!attackOf(unit, attack).shock) return found;
  const cells = targets(b, unit, attack);
  for (const cell of cells) {
    if (terrain(b, cell) !== 'brine') continue;
    for (const [id, dark] of shocked(b, unit, attack, cell)) if (unitById(b, id)?.side === 'foe' && !cells.some((one) => unitAt(b, one)?.id === id)) found.set(id, dark && found.get(id) !== false);
  }
  return found;
};

/** The free attack that was passed over for this one because it would hurt friends as well: without a word it would look like a mistake. */
export const sparedText = (b: Battle, unit: Unit, foe: Unit): string => {
  const [best, ...others] = strikes(b, unit, foe);
  if (!best || best.harm || best.free) return '';
  const other = others.filter(({ harm, free }) => harm && free).sort((one, two) => rank(one) - rank(two) || two.loss - one.loss).find((one) => rank(one) < rank(best));
  return other ? hurtsText(attackOf(unit, other.command.attack).name) : '';
};

const hurtsText = (name: string): string => {
  const kind = gender(name);
  return kind === 'she' ? t('{name} would also hurt your own side.|she', { name }) : kind === 'it' ? t('{name} would also hurt your own side.|it', { name }) : t('{name} would also hurt your own side.', { name });
};

/** The best way left to hit it from here would hurt our own side: which attack that is. Nothing if it would not. */
export const harmText = (b: Battle, unit: Unit, foe: Unit): string => {
  const [best] = strikes(b, unit, foe);
  return best?.harm ? hurtsText(attackOf(unit, best.command.attack).name) : '';
};

/** Another attack that would kill the creature which this one leaves standing. Nothing if somebody dies anyway, now or when the turn ends, or if it is not clear who is meant. */
export const wouldKill = (b: Battle, { id, attack, at }: Strike, meant = unitAt(b, at)): AttackId | null => {
  const [unit, foe] = [unitById(b, id), meant];
  if (!unit || foe?.side !== 'foe') return null;
  const { battle: after } = run(b, { do: 'attack', id, attack, at });
  const hurt = b.units.filter((one) => one.side === 'foe' && (unitById(after, one.id)?.hp ?? 0) < one.hp);
  const end = dooms(after).get(foe.id);
  if ((end && end !== 'gone') || hurt.some((one) => !unitById(after, one.id)) || (hurt.length > 1 && ['around', 'ring'].includes(attackOf(unit, attack).shape))) return null;
  const best = bestStrike(b, { ...unit, attacks: unit.attacks.filter((one) => one !== attack) }, foe);
  const other = best && strike(b, unit, best.attack, foe);
  return other?.kills && !other.harm && !other.spoils && !other.dims ? best!.attack : null;
};
export const wouldKillText = (name: string): string => {
  const kind = gender(name);
  return kind === 'she' ? t('{name} would kill it.|she', { name }) : kind === 'it' ? t('{name} would kill it.|it', { name }) : t('{name} would kill it.', { name });
};

/** What is said of an attack that is not for creatures at all. */
const unfit = (unit: Unit, id: AttackId, target: Unit): string => {
  const { name, lamp, keg, heal } = attackOf(unit, id);
  if (heal) return t('{name} is only for friends.', { name });
  return (lamp || keg) && cellsOf(target).some((cell) => walk(unit, cell) === 1) ? t('{name} needs an empty cell.', { name }) : '';
};

/** Why a barrel or a lamp cannot be put down on this empty cell. Nothing if it can, if something is there, or if the attack puts nothing down. */
export const noRoom = (b: Battle, unit: Unit, id: AttackId, cell: Cell): { title: string; text: string } | null => {
  const { name, lamp, keg } = attackOf(unit, id);
  if ((!lamp && !keg) || unitAt(b, cell) || b.props.some((prop) => same(prop, cell)) || targets(b, unit, id).some((one) => same(one, cell))) return null;
  const said = (text: string): { title: string; text: string } => ({ title: `${name}.`, text });
  // Water, a wall and spikes have a text of their own.
  if (terrain(b, cell) === 'exit') return said(t('The way out has to stay free.'));
  if (!['floor', 'brine'].includes(terrain(b, cell))) return null;
  if (walk(unit, cell) !== 1) return said(t('Only onto a cell right beside whoever puts it down.'));
  return said(closes(b, unit, cell) === 'lamp' ? t('Not here: nobody could get to the lamp any more.') : t('Not here: it would shut the only way through.'));
};

/** It has no use left. The welder has a battery, everything else simply runs out. */
export const emptyText = (id: AttackId, name: string): string => {
  if (id === 'arc') return t('{name} is empty.', { name });
  const kind = gender(name);
  return kind === 'she' ? t('{name} is used up.|she', { name }) : kind === 'it' ? t('{name} is used up.|it', { name }) : t('{name} is used up.', { name });
};

/** What would have been taken for this creature, had it a use left. */
export const missed = (b: Battle, unit: Unit, foe: Unit): AttackId | null =>
  unit.attacks.find((id) => {
    if (unit.charges[id] !== 0 || attackOf(unit, id).damage === 0) return false;
    const filled = { ...unit, charges: { ...unit.charges, [id]: 1 } };
    return bestStrike({ ...b, units: b.units.map((one) => (one.id === unit.id ? filled : one)) }, filled, foe)?.attack === id;
  }) ?? null;

/** An attack was in hand that does not get there or is used up, so another one takes its place. */
export const insteadText = (unit: Unit, from: AttackId, now: AttackId, target: Unit): string => {
  const [{ name }, { name: other }] = [attackOf(unit, from), attackOf(unit, now)];
  return `${unit.charges[from] === 0 ? emptyText(from, name) : unfit(unit, from, target) || t('{name} does not reach here.', { name })} ${gender(name) === 'she' ? t('{name} instead|she', { name: other }) : t('{name} instead', { name: other })}`;
};

/** Why one attack does not get to somebody. */
export const why = (b: Battle, unit: Unit, id: AttackId, target: Unit): string => {
  const { name, shape, range } = attackOf(unit, id);
  const cells = cellsOf(target);
  const other = unfit(unit, id, target);
  if (other) return other;
  const far = Math.min(...cells.map((cell) => walk(unit, cell)));
  const inLine = cells.find((cell) => cell.x === unit.x || cell.y === unit.y);
  if (shape === 'touch' || shape === 'around') return t('{name} only hits the next cell.', { name });
  if (shape === 'lob') return t('{name} flies {n} cells.', { name, n: range });
  if (!inLine) return t('{name} flies in a straight line only.', { name });
  if (far > range) return t('{name} reaches {n} cells.', { name, n: range });
  const dir = towards(unit, inLine);
  for (let cell = step(unit, dir); !cells.some((one) => same(one, cell)); cell = step(cell, dir)) {
    const who = unitAt(b, cell);
    if (who) return t('{name} is in the way.', { name: who.side === 'crew' ? CREW[who.kind as CrewKind].name : FOES[who.kind as FoeKind].name });
    const thing = blockAt(b, cell);
    const said = thing && IN_THE_WAY[thing.kind];
    if (said) return said;
    if (terrain(b, cell) === 'wall') return t('There is a wall in the way.');
  }
  return t('{name} cannot hit {foe} from here.', { name, foe: FOES[target.kind as FoeKind].name });
};

/** Why nothing somebody has gets to this creature: they are done, or the attack that comes closest does not. Nothing if one does get there. */
export const whyNot = (b: Battle, unit: Unit, foe: Unit): string => {
  const { name } = CREW[unit.kind as CrewKind];
  if (unit.acted) return t('{name} has already acted this turn.', { name });
  const all = blows(unit);
  if (all.length === 0) return t('{name} has nothing left to strike with.', { name });
  if (bestStrike(b, unit, foe)) return '';
  /** How many steps are missing. A line has to be straight as well. */
  const missing = (id: AttackId): number => {
    const { shape, range } = attackOf(unit, id);
    const straight = !['lob', 'around', 'ring'].includes(shape);
    return Math.min(...cellsOf(foe).map((cell) => Math.max(straight ? Math.min(Math.abs(cell.x - unit.x), Math.abs(cell.y - unit.y)) : 0, walk(unit, cell) - range)));
  };
  return `${t('Out of reach.')} ${why(b, unit, all.reduce((best, id) => (missing(id) < missing(best) ? id : best)), foe)}`;
};
