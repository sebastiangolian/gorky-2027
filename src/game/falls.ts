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

/** What has cost the crew health so far, and how much: attacks by their name, and everything else by its cause. */
export type Harm = Partial<Record<AttackId | Cause | 'deck', number>>;

/**
 * What these events add to it. An attack pays for the wall, the water or the spikes it throws somebody into, and the tilting deck for
 * everything that follows from it, because that is what one has to look out for the next time.
 */
export const harmIn = (b: Battle, events: readonly Event[]): Harm => {
  const harm: Harm = {};
  const crew = new Map(b.units.flatMap(({ id, side, hp }) => (side === 'crew' ? [[id, hp] as const] : [])));
  let now: AttackId | 'deck' | undefined;
  const add = (what: keyof Harm, amount: number): void => { if (amount > 0) harm[what] = (harm[what] ?? 0) + amount; };
  for (const event of events) {
    if (event.t === 'attack') now = event.attack;
    else if (event.t === 'heel') now = 'deck';
    else if (event.t === 'intents') now = undefined;
    else if (event.t === 'die' && event.drowned && crew.has(event.id)) add('sea', crew.get(event.id)!);
    else if ((event.t === 'hurt' || event.t === 'heal') && crew.has(event.id)) {
      crew.set(event.id, event.hp);
      if (event.t === 'heal') continue;
      const { cause, amount } = event;
      const thrown = cause === undefined || cause === 'crash' || cause === 'water' || cause === 'spikes' || cause === 'crystal' || cause === 'roll';
      const what = thrown ? now ?? cause : cause;
      if (what) add(what, amount);
    }
  }
  return harm;
};
