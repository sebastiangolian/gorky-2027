import { told } from '../core/lang';
import type { Campaign } from './campaign';
import { wardOf } from './board';
import { CREW, FOES, type CrewKind, type FoeKind } from './kinds';
import type { Mission } from './missions';
import type { Battle } from './state';

/** What a crew that has been beaten knows the next time. One of them says it when the same mission begins again. */

/** Creatures that have a way of their own to beat somebody. The others only come in numbers. */
type Beater = Extract<FoeKind, 'gaff' | 'drudge' | 'hullback' | 'angler' | 'wheeze' | 'eel' | 'murk' | 'toll' | 'choir' | 'undertow' | 'auger' | 'wake'>;
export type Ending =
  | Beater
  /** What they guarded is broken, or whom they came for has fallen. */
  | 'ward' | 'child'
  | 'sea' | 'blast' | 'deck'
  /** A lamp had gone out. */
  | 'out'
  | 'crowd';

/** Who says it if they are there, and what. Anybody else may have to say it, so nobody speaks of themselves. */
export const HINDSIGHT: Readonly<Record<Ending, readonly [who: CrewKind, text: string]>> = {
  ward: ['mara', 'They come for it, not for us. This time we stand in the way.'],
  child: ['rook', 'The boy first. Everything else can wait.'],
  sea: ['juno', 'The water does not wait. This time nobody stays behind.'],
  blast: ['rook', 'No more standing next to things that blow up.'],
  deck: ['edda', 'When the deck tilts, everybody holds on to something.'],
  out: ['hessel', 'It went wrong when the lamp went out. Somebody stays with it.'],
  crowd: ['mara', 'They were many, and we stood too far apart. Together now.'],
  gaff: ['juno', 'The Gaff picks one of us. That one gets behind something.'],
  drudge: ['mara', 'The Drudge hits three cells. Two steps aside, not one.'],
  hullback: ['mara', 'A Hullback cannot turn while it runs. Let it run past.'],
  angler: ['juno', 'The Angler drags us about. Get behind something solid.'],
  wheeze: ['edda', 'The Wheezes spit in a straight line. So nobody stands in one.'],
  eel: ['juno', 'An Eel lets go when it is pushed. Push first, then walk.'],
  murk: ['juno', 'Lamps are no use near a Murk. Flares and fire are.'],
  toll: ['juno', 'It rings two cells away. So closer, or farther, but never there.'],
  choir: ['hessel', 'In the dark they mend. Light first, then strike.'],
  undertow: ['hessel', 'It cannot walk. We can. Look for the cells it forgot.'],
  auger: ['rook', 'She only runs straight. Keep a barrel between her and us.'],
  wake: ['edda', 'Barrels into its two rows, and the deck does the rest.'],
};
export const isEnding = (value: unknown): value is Ending => typeof value === 'string' && Object.hasOwn(HINDSIGHT, value);

/** What beat them: whatever took most of the health of those who fell, each time in the half turn in which they did. */
export const endingOf = (b: Pick<Battle, 'props' | 'fallen' | 'falls' | 'deeds' | 'heel'>): Ending => {
  if (wardOf(b)?.hp === 0) return 'ward';
  if (b.fallen.some((kind) => CREW[kind].guest)) return 'child';
  const done = b.deeds?.done ?? [];
  if (done.some(({ what }) => what === 'sea')) return 'sea';
  const sums = new Map<Ending, number>();
  for (const { amount, by, cause } of (b.falls ?? []).flatMap(({ blows }) => blows)) {
    const kind: Ending = cause === 'sea' ? 'sea' : cause === 'explosion' || by === 'burr' ? 'blast' : cause === 'roll' || by === 'ballast' || (b.heel && (cause === 'water' || cause === 'crash')) ? 'deck' : !cause && by && by in FOES && isEnding(by) ? by : 'crowd';
    sums.set(kind, (sums.get(kind) ?? 0) + amount);
  }
  const [worst] = [...sums].sort(([, one], [, two]) => two - one);
  if (worst && worst[0] !== 'crowd') return worst[0];
  return done.some(({ what }) => what === 'out') ? 'out' : 'crowd';
};

/** What somebody of those who go says about the last time here. Nobody guests in it: a boy who has just been found does not know. */
export const hindsight = ({ ended }: Pick<Campaign, 'ended'>, { id }: Pick<Mission, 'id'>, crew: readonly CrewKind[]): { who: CrewKind; text: string } | null => {
  if (ended?.of !== id) return null;
  const [who, text] = HINDSIGHT[ended.how];
  const speaker = crew.includes(who) ? who : crew.find((kind) => !CREW[kind].guest);
  return speaker ? { who: speaker, text: told(text) } : null;
};
