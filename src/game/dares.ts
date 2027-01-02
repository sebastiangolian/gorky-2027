import { many, t } from '../core/lang';
import { floods } from './board';
import { CREW, WARDS, type CrewKind, type WardKind } from './kinds';
import type { Battle, Command, Event } from './state';

export type DareKind =
  /** Win by this turn. */
  | 'swift'
  /** Lose no more health than this, all together. */
  | 'hurt'
  /** Nobody lights a lamp. */
  | 'dark'
  /** No lamp goes out. */
  | 'lamps'
  /** One person deals the last blow. */
  | 'last'
  /** So many creatures drown. */
  | 'drown'
  /** So many creatures fall to others of their kind. */
  | 'own'
  /** Everybody of the crew fells one. */
  | 'each'
  /** So many creatures fall to a single blow. */
  | 'many'
  /** One person stays at home. */
  | 'few'
  /** What is guarded takes no harm. */
  | 'ward';

export const DARE_KINDS: Record<DareKind, true> = { swift: true, hurt: true, dark: true, lamps: true, last: true, drown: true, own: true, each: true, many: true, few: true, ward: true };

/** A stranger way to win a mission. Nobody has to, and one that fails costs nothing. */
export interface Dare {
  /** The mission and the kind. It is written down when the dare has been won. */
  id: string;
  kind: DareKind;
  /** Turns, health, creatures or people. */
  n: number;
  who?: CrewKind;
  guards?: WardKind;
  /** Salvage, once. */
  pays: number;
}
/** A dare that was taken, as it is kept in the battle. */
export type Dared = Dare & {
  /** Health lost, creatures that are gone, the most that one blow has felled, or people who have done their part. */
  count: number;
  state: 'open' | 'failed' | 'won';
  /** Everybody who has done their part, or whoever dealt the last blow so far. */
  did?: readonly CrewKind[];
};

type What = number | CrewKind | WardKind | null;
const dares = (all: Record<string, readonly (readonly [kind: DareKind, what: What, pays: number])[]>): Record<string, readonly Dare[]> =>
  Object.fromEntries(Object.entries(all).map(([mission, list]) => [mission, list.map(([kind, what, pays]): Dare => ({
    id: `${mission}-${kind}`, kind, n: typeof what === 'number' ? what : 0, ...(typeof what !== 'string' ? {} : kind === 'ward' ? { guards: what as WardKind } : { who: what as CrewKind }), pays,
  }))]));

/**
 * Chosen by hand: only what is fun there. What one pays follows from how hard it is, as `scripts/dares.ts` measures it with the
 * bot that means it, at both levels of care together: 3 where it wins at most one time in three, 1 where it wins three times in four
 * or more, or five times in twelve without being told, 2 otherwise. One that it wins at all often without being told is not worth 3,
 * and to let the sea have four or more is never worth only 1: people find that far harder than the bot does.
 * `tests/dares.test.ts` wins every one of them with the crew one has by then. An id stays what it is, also when the number changes:
 * players have it in their games.
 *
 * One that counts has to be within reach before the mission is won: where somebody who tries for it with the light bulb gets it less than one
 * time in three, another one has taken its place, for the same pay. See `INSTEAD`.
 */
export const DARES = dares({
  road: [['own', 2, 1]],
  infirmary: [['last', 'juno', 1]],
  boilers: [['lamps', null, 2]],
  toll: [['last', 'juno', 1], ['few', 'juno', 1]],
  raking: [['many', 3, 2]],
  engine: [['many', 2, 1]],
  cottage: [['last', 'mara', 1], ['own', 2, 1]],
  choir: [['dark', null, 1], ['last', 'hessel', 1]],
  cisterns: [['drown', 4, 2], ['many', 3, 2]],
  causeway: [['drown', 3, 3], ['own', 2, 3]],
  lamp: [['last', 'hessel', 2], ['each', 4, 2]],
  ebb: [['lamps', null, 2]],
  wrecks: [['last', 'mara', 1], ['drown', 4, 2]],
  channel: [['lamps', null, 2]],
  legs: [['hurt', 1, 2], ['last', 'edda', 1]],
  tide: [['drown', 4, 2]],
  nine: [['last', 'rook', 1], ['each', 4, 1]],
  castoff: [['last', 'juno', 1], ['own', 2, 2]],
  cargo: [['drown', 3, 1]],
  lightship: [['own', 2, 2], ['swift', 5, 2]],
  patience: [['hurt', 1, 2]],
  wake: [['last', 'edda', 1], ['each', 4, 1]],

  store: [['many', 2, 1], ['few', 'mara', 1]],
  office: [['many', 2, 2]],
  gallery: [['lamps', null, 2], ['many', 3, 2]],
  rope: [['last', 'juno', 3]],
  boy: [['hurt', 0, 1]],
  constance: [['hurt', 0, 1]],
  shift: [['ward', 'stove', 1]],
});
/** What has taken the place of dares that nobody can take any more. Whoever has won an old one keeps the flag for it, and is not paid twice. */
const INSTEAD: Readonly<Record<string, readonly string[]>> = { 'ebb-lamps': ['ebb-drown'], 'legs-hurt': ['legs-drown', 'legs-lamps'], 'castoff-own': ['castoff-drown'], 'rope-last': ['rope-many'] };
/** Has it been won, or one that was there before it? */
export const isDone = (won: readonly string[], { id }: Pick<Dare, 'id'>): boolean => [id, ...(INSTEAD[id] ?? [])].some((one) => won.includes(one));
export const DARE_COUNT = Object.values(DARES).flat().length;
export const dareById = (id: string | undefined): Dare | undefined => Object.values(DARES).flat().find((dare) => dare.id === id);
/** For whoever begins once more: the dare of that name, or the one that is there now in its place. */
export const dareNow = (id: string | undefined): Dare | undefined => dareById(id) ?? dareById(Object.keys(INSTEAD).find((now) => INSTEAD[now]!.some((old) => old === id)));

/** What has to be reached. It can be done long before the mission is won, and then nothing takes it away. */
const REACHED: ReadonlySet<DareKind> = new Set(['drown', 'own', 'each', 'many']);
export const counts = ({ kind }: Dare): boolean => REACHED.has(kind);
/** Some of them look for a person or a thing, and mean nothing without one. */
export const isWhole = ({ kind, who, guards }: Pick<Dare, 'kind' | 'who' | 'guards'>): boolean => (kind === 'last' || kind === 'few' ? who !== undefined : kind !== 'ward' || guards !== undefined);
/** Nothing but the mission itself is left to win. */
export const isMet = (dare: Dared): boolean => counts(dare) && dare.count >= dare.n && dare.state !== 'failed';

/** The dare in one short sentence. */
export const taskOf = ({ kind, n, who, guards }: Dare): string => {
  const name = who ? CREW[who].name : '';
  if (kind === 'swift') return t('Win by turn {n}', { n });
  if (kind === 'hurt') return n === 0 ? t('Nobody loses any health') : many(n, 'Together you lose {n} health at most', 'Together you lose {n} health at most');
  if (kind === 'dark') return t('Nobody lights a lamp');
  if (kind === 'lamps') return t('No lamp may go out');
  if (kind === 'last') return t('{name} deals the last blow', { name });
  if (kind === 'drown') return many(n, 'Let the sea have {n} creature', 'Let the sea have {n} creatures');
  if (kind === 'own') return many(n, 'The creatures fell {n} of their own', 'The creatures fell {n} of their own');
  if (kind === 'each') return t('Everybody fells a creature');
  if (kind === 'many') return many(n, 'Fell {n} creature with one blow', 'Fell {n} creatures with one blow');
  if (kind === 'few') return t('{name} stays in the camp', { name });
  return t('{name} without a scratch', { name: guards ? WARDS[guards].name : '' });
};

/** What has put an end to a dare that was lost while the mission goes on, as the end of a sentence. */
export const whyLost = ({ kind, n, who, guards, did }: Dared, { fallen }: Pick<Battle, 'fallen'>): string => {
  if (kind === 'swift') return t('too late.');
  if (kind === 'hurt') return n === 0 ? t('somebody got hurt.') : t('too much health is gone.');
  if (kind === 'dark') return t('a lamp was lit.');
  if (kind === 'lamps') return t('a lamp went out.');
  if (kind === 'ward') return t('{name} was hit.', { name: WARDS[guards!].name });
  const down = kind === 'last' ? who : fallen.find((one) => !did?.includes(one));
  return t('{name} is down.', { name: down ? CREW[down].name : '' });
};

/** What was still missing when the mission was won without a dare that only then turns out to be lost. Nothing if it was lost before, and said then. */
export const shortOf = (dare: Dared, { fallen }: Pick<Battle, 'fallen'>): string => {
  const { kind, n, count, who, did } = dare;
  if (kind === 'last') return fallen.includes(who!) ? '' : did?.length === 0 ? t('nobody struck the last blow') : t('somebody else struck last');
  if (!counts(dare) || count >= n || (kind === 'each' && fallen.some((one) => !did?.includes(one)))) return '';
  return t('{n} of {all}', { n: count, all: n });
};

/** Those who go when this dare has been taken. */
export const sent = <P extends { kind: CrewKind }>(crew: readonly P[], dare?: Dare): P[] => crew.filter(({ kind }) => dare?.kind !== 'few' || kind !== dare.who);

/** Tips that say the opposite of what the crew has dared to do. */
const AGAINST: Readonly<Record<string, readonly number[]>> = { 'infirmary-last': [1], 'choir-dark': [1], 'cisterns-drown': [3], 'cisterns-many': [3], 'tide-drown': [3] };
/** What there is to say about a mission, by turn, without that. */
export const tipsWith = (tips: Partial<Record<number, string>> = {}, dare?: Dare): Partial<Record<number, string>> =>
  Object.fromEntries(Object.entries(tips).filter(([turn]) => !(dare && AGAINST[dare.id]?.includes(Number(turn)))));

export const taken = (dare: Dare): Dared => ({ ...dare, count: 0, state: 'open' });

/** Creatures that fell to an attack of another one in their turn, and to whatever that attack set off. Fires, rings, the sea and a tilting deck are nobody's work, and one that blows itself up has nobody to thank. */
export const byTheirOwn = (before: Battle, events: readonly Event[]): number => {
  const crew = (id: number): boolean => before.units.some((unit) => unit.id === id && unit.side === 'crew');
  let striker: number | null = null;
  let sum = 0;
  for (const event of events) {
    if (event.t === 'attack') striker = event.id;
    else if (event.t === 'intents' || event.t === 'heel' || (event.t === 'hurt' && event.cause !== undefined && ['fire', 'ring', 'sea', 'roll'].includes(event.cause)) || floods(event)) striker = null;
    else if (event.t === 'die' && striker !== null && event.id !== striker && !crew(event.id)) sum += 1;
  }
  return sum;
};

/** Those that somebody can do without having been told: all but the one for which somebody has to stay at home. */
export const byChance = (dares: readonly Dare[]): Dared[] => dares.filter(({ kind }) => kind !== 'few').map(taken);
/** How they stand after one more command. One that has failed is forgotten. */
export const drift = (chance: readonly Dared[], before: Battle, command: Command, events: readonly Event[], after: Battle): Dared[] =>
  chance.map((one) => judge(one, before, command, events, after)).filter(({ state }) => state !== 'failed');

/** What has become of a dare after one more command. It is kept in the battle, so whoever takes a turn back takes this back as well. */
export const judge = (dare: Dared, before: Battle, command: Command, events: readonly Event[], after: Battle): Dared => {
  if (dare.state !== 'open') return dare;
  const { kind, n, who } = dare;
  const crew = (id: number): boolean => before.units.some((unit) => unit.id === id && unit.side === 'crew');
  const actor = 'id' in command ? before.units.find(({ id }) => id === command.id) : undefined;
  const fallen = events.filter((event) => event.t === 'die' && !crew(event.id));
  let { count, did } = dare;
  let broken = false;
  for (const event of events) {
    if (kind === 'hurt' && event.t === 'hurt' && crew(event.id)) count += event.amount;
    if (event.t !== 'prop') continue;
    const { prop } = event;
    if (kind === 'dark' && prop.kind === 'lamp' && prop.lit) broken = true;
    if (kind === 'lamps' && prop.kind === 'lamp' && !prop.lit) broken = true;
    // It says so only when it has lost some of it.
    if (kind === 'ward' && prop.hp !== undefined) broken = true;
  }
  if (kind === 'drown') count += fallen.filter((event) => event.t === 'die' && event.drowned).length;
  if (kind === 'own' && command.do === 'end') count += byTheirOwn(before, events);
  // Only what somebody does counts for them, not what burns or drowns afterwards.
  if (kind === 'many' && actor) count = Math.max(count, fallen.length);
  if (kind === 'each') {
    const doer = actor?.kind as CrewKind | undefined;
    if (doer && fallen.length > 0 && !did?.includes(doer)) did = [...(did ?? []), doer];
    count = did?.length ?? 0;
    if (after.fallen.some((one) => !did?.includes(one))) broken = true;
  }
  // Whoever felled the last one so far. A battle from an older version may not know, and is believed. Those that leave by themselves do not take that away.
  if (kind === 'last' && fallen.length > 0) did = actor ? [actor.kind as CrewKind] : [];
  if (kind === 'hurt' && count > n) broken = true;
  if (kind === 'swift' && after.turn > n) broken = true;
  if (kind === 'last' && after.fallen.includes(who!)) broken = true;
  if (after.result === 'won' && ((REACHED.has(kind) && count < n) || (kind === 'last' && did !== undefined && did[0] !== who))) broken = true;
  return { ...dare, count, ...(did ? { did } : {}), state: broken || after.result === 'lost' ? 'failed' : after.result === 'won' ? 'won' : 'open' };
};
