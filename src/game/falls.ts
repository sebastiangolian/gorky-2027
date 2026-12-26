import { unitById } from './board';
import type { AttackId } from './attacks';
import { PEOPLE, type CrewKind, type Kind } from './kinds';
import type { Battle, Cause, Event } from './state';

/** Something that cost somebody health: an attack and whose it was, or anything else. */
export interface Blow {
  amount: number;
  by?: Kind;
  with?: AttackId;
  cause?: Cause;
}

/** How somebody of the crew fell. It is kept in the battle in no language, so it is still known after a break. */
export interface Fall {
  kind: CrewKind;
  turn: number;
  /** Everything that hit them in that half of the turn. */
  blows: readonly Blow[];
  /** The rising sea took them, and nothing else had a part in it. */
  sea: boolean;
}

const isBlow = (value: unknown): value is Blow => {
  const { amount, by, with: attack, cause } = (value ?? {}) as Partial<Record<keyof Blow, unknown>>;
  return typeof amount === 'number' && [by, attack, cause].every((one) => one === undefined || typeof one === 'string');
};
/** Out of a saved battle, which can be damaged. Whoever is missing here has fallen to nobody knows what. */
export const readFalls = (value: unknown): Fall[] => (!Array.isArray(value) ? [] : value.filter((one): one is Fall => {
  const { kind, turn, blows } = (one ?? {}) as Partial<Record<keyof Fall, unknown>>;
  return PEOPLE.includes(kind as CrewKind) && typeof turn === 'number' && Array.isArray(blows) && blows.every(isBlow);
}));

/** Everything that costs somebody health, one after the other. */
export const blowsOn = (b: Battle, events: readonly Event[], id: number): Blow[] => {
  const blows: Blow[] = [];
  let attack: Pick<Blow, 'by' | 'with'> = {};
  for (const event of events) {
    if (event.t === 'attack') {
      const unit = unitById(b, event.id);
      attack = unit ? { by: unit.kind, with: event.attack } : {};
    } else if (event.t === 'hurt' && event.id === id) blows.push({ amount: event.amount, ...(event.cause ? { cause: event.cause } : attack) });
  }
  return blows;
};

/** Who of the crew falls in these events, and to what. */
export const fallsIn = (b: Battle, events: readonly Event[]): Fall[] => events.flatMap((event) => {
  const unit = event.t === 'die' ? unitById(b, event.id) : undefined;
  if (event.t !== 'die' || unit?.side !== 'crew') return [];
  const blows = blowsOn(b, events, unit.id);
  return [{ kind: unit.kind as CrewKind, turn: b.turn, blows, sea: event.drowned || (blows.length > 0 && blows.every(({ cause }) => cause === 'sea')) }];
});

/** Was it the sea that beat the crew in these events? Not if it only wetted those who were already beaten. */
export const seaWon = (b: Battle, events: readonly Event[]): boolean => {
  if (fallsIn(b, events).at(-1)?.sea) return true;
  const blows = b.units.flatMap(({ id, side }) => (side === 'crew' ? blowsOn(b, events, id) : []));
  const lost = (some: readonly Blow[]): number => some.reduce((sum, { amount }) => sum + amount, 0);
  return lost(blows.filter(({ cause }) => cause === 'sea')) * 2 > lost(blows);
};
