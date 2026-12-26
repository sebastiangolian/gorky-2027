import { many, t } from '../core/lang';
import { CREW, type CrewKind } from './kinds';
import type { Battle, Command, Event } from './state';

export type DareKind =
  /** Win by this turn. */
  | 'swift'
  /** Lose no more health than this, all together. */
  | 'hurt'
  /** Without the skills that run out. */
  | 'bare'
  /** Nobody lights a lamp. */
  | 'dark'
  /** No lamp goes out. */
  | 'lamps'
  /** One person deals the last blow. */
  | 'last'
  /** So many creatures drown. */
  | 'drown'
  /** One person stays at home. */
  | 'few'
  /** What is guarded takes no harm. */
  | 'ward';

/** A stranger way to win a mission. Nobody has to, and one that fails costs nothing. */
export interface Dare {
  /** The mission and the kind. It is written down when the dare has been won. */
  id: string;
  kind: DareKind;
  /** Turns, health or creatures. */
  n: number;
  who?: CrewKind;
  /** Salvage, once. */
  pays: number;
}
/** A dare that was taken, as it is kept in the battle. */
export type Dared = Dare & { /** Health lost, or creatures drowned. */ count: number; state: 'open' | 'failed' | 'won' };

const dares = (all: Record<string, readonly (readonly [kind: DareKind, what: number | CrewKind | null, pays: number])[]>): Record<string, readonly Dare[]> =>
  Object.fromEntries(Object.entries(all).map(([mission, list]) => [mission, list.map(([kind, what, pays]) => ({ id: `${mission}-${kind}`, kind, n: typeof what === 'number' ? what : 0, ...(typeof what === 'string' ? { who: what } : {}), pays }))]));

/** Chosen by hand: only what is fun there. `tests/dares.test.ts` wins every one of them with the crew one has by then. */
export const DARES = dares({
  road: [['drown', 2, 2]],
  infirmary: [['last', 'juno', 1]],
  boilers: [['lamps', null, 2]],
  toll: [['last', 'juno', 1], ['few', 'juno', 2]],
  raking: [['ward', null, 2]],
  engine: [['bare', null, 1]],
  cottage: [['last', 'hessel', 1], ['hurt', 3, 2]],
  choir: [['dark', null, 1], ['last', 'hessel', 1]],
  cisterns: [['drown', 5, 1], ['hurt', 3, 2]],
  causeway: [['drown', 3, 2], ['few', 'juno', 1]],
  lamp: [['last', 'hessel', 2]],
  ebb: [['drown', 3, 2]],
  wrecks: [['last', 'mara', 1], ['drown', 4, 2]],
  channel: [['lamps', null, 2]],
  legs: [['drown', 5, 1], ['last', 'edda', 1]],
  tide: [['drown', 4, 1]],
  nine: [['last', 'rook', 1]],
  castoff: [['last', 'juno', 1], ['drown', 3, 2]],
  cargo: [['drown', 2, 1]],
  lightship: [['lamps', null, 1], ['swift', 6, 2]],
  patience: [['hurt', 2, 1]],
  wake: [['last', 'edda', 1], ['swift', 8, 2]],

  store: [['bare', null, 1], ['few', 'mara', 1]],
  office: [['hurt', 3, 1]],
  gallery: [['lamps', null, 2], ['swift', 5, 2]],
  rope: [['ward', null, 1]],
  boy: [['hurt', 0, 1]],
  constance: [['hurt', 2, 1]],
  shift: [['ward', null, 2]],
});
export const DARE_COUNT = Object.values(DARES).flat().length;
export const dareById = (id: string | undefined): Dare | undefined => Object.values(DARES).flat().find((dare) => dare.id === id);

/** The dare in one short sentence. */
export const taskOf = ({ kind, n, who }: Dare): string => {
  const name = who ? CREW[who].name : '';
  if (kind === 'swift') return t('Win by turn {n}', { n });
  if (kind === 'hurt') return n === 0 ? t('Nobody loses any health') : t('Together you lose {n} health at most', { n });
  if (kind === 'bare') return t('Only skills without a number');
  if (kind === 'dark') return t('Nobody lights a lamp');
  if (kind === 'lamps') return t('No lamp may go out');
  if (kind === 'last') return t('{name} deals the last blow', { name });
  if (kind === 'drown') return many(n, 'Let the sea have {n} creature', 'Let the sea have {n} creatures');
  if (kind === 'few') return t('{name} stays in the camp', { name });
  return t('Not a scratch on what you guard');
};

/** Those who go when this dare has been taken. */
export const sent = <P extends { kind: CrewKind }>(crew: readonly P[], dare?: Dare): P[] => crew.filter(({ kind }) => dare?.kind !== 'few' || kind !== dare.who);

export const taken = (dare: Dare): Dared => ({ ...dare, count: 0, state: 'open' });

/** What has become of a dare after one more command. It is kept in the battle, so whoever takes a turn back takes this back as well. */
export const judge = (dare: Dared, before: Battle, command: Command, events: readonly Event[], after: Battle): Dared => {
  if (dare.state !== 'open') return dare;
  const { kind, n, who } = dare;
  const crew = (id: number): boolean => before.units.some((unit) => unit.id === id && unit.side === 'crew');
  const actor = 'id' in command ? before.units.find(({ id }) => id === command.id) : undefined;
  let { count } = dare;
  let broken = false;
  for (const event of events) {
    if (kind === 'hurt' && event.t === 'hurt' && crew(event.id)) count += event.amount;
    if (kind === 'drown' && event.t === 'die' && event.drowned && !crew(event.id)) count += 1;
    if (event.t !== 'prop') continue;
    const { prop } = event;
    if (kind === 'dark' && prop.kind === 'lamp' && prop.lit) broken = true;
    if (kind === 'lamps' && prop.kind === 'lamp' && !prop.lit) broken = true;
    // It says so only when it has lost some of it.
    if (kind === 'ward' && prop.hp !== undefined) broken = true;
  }
  if (kind === 'hurt' && count > n) broken = true;
  if (kind === 'swift' && after.turn > n) broken = true;
  if (kind === 'bare' && command.do === 'attack' && actor?.charges[command.attack] !== undefined) broken = true;
  if (after.result === 'won' && ((kind === 'drown' && count < n) || (kind === 'last' && actor?.kind !== who))) broken = true;
  return { ...dare, count, state: broken || after.result === 'lost' ? 'failed' : after.result === 'won' ? 'won' : 'open' };
};
