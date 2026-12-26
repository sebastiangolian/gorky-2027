import { told } from '../core/lang';
import type { Campaign } from './campaign';
import { goalLamps, wardOf } from './board';
import type { Harm } from './falls';
import { CREW, type CrewKind } from './kinds';
import type { Mission } from './missions';
import type { Battle } from './state';

/** What a crew that has been beaten knows the next time. One of them says it when the same mission begins again. */

export type Ending =
  /** What they guarded is broken, or whom they came for has fallen. */
  | 'ward' | 'child'
  /** Lamps were the goal, and none was ever lit. */
  | 'unlit'
  /** What took more health than anything else. Attacks go by their names, because one creature can have two, and they want different answers. */
  | 'sea' | 'blast' | 'deck'
  | 'pinch' | 'spit' | 'slam' | 'lure' | 'quill' | 'coil' | 'blot' | 'ram' | 'peal' | 'crush' | 'hymn' | 'wave' | 'surge' | 'bore' | 'spoil'
  /** Nothing stands out, but a lamp had just gone out. */
  | 'out'
  /** Or there were many left. */
  | 'many'
  /** Or there is nothing to say but this. */
  | 'again';

/**
 * Who says it if they are there, and what. Anybody else may have to say it, so nobody speaks of themselves. It has to be true
 * wherever the thing it is about has beaten somebody: a wrong advice is worse than none.
 */
export const HINDSIGHT: Readonly<Record<Ending, readonly [who: CrewKind, text: string]>> = {
  ward: ['mara', 'They come for it, not for us. This time we stand in the way.'],
  child: ['rook', 'The boy first. Everything else can wait.'],
  unlit: ['hessel', 'Not a single lamp. Light first.'],
  sea: ['juno', 'The water does not wait. This time nobody stays behind.'],
  blast: ['rook', 'No more standing next to things that blow up.'],
  deck: ['edda', 'When the deck tilts, everybody holds on to something.'],
  pinch: ['mara', 'Pincers only reach the next cell. One step, and they pinch the air.'],
  spit: ['edda', 'The Wheezes spit in a straight line. So nobody stands in one.'],
  slam: ['mara', 'The Drudge hits three cells. Two steps aside, not one.'],
  lure: ['juno', 'The Angler drags us about. Get behind something solid.'],
  quill: ['juno', 'The Gaff picks one of us. That one gets behind something.'],
  coil: ['juno', 'An Eel lets go when it is pushed. Push first, then walk.'],
  blot: ['juno', 'A Murk only reaches the next cell. One step back, and a flare.'],
  ram: ['mara', 'A Hullback cannot turn while it runs. Let it run past.'],
  peal: ['juno', 'The Peal lands exactly two cells away. So nobody stands exactly there.'],
  crush: ['mara', 'Crush hits whoever stands right beside it. Strike, and then get away from there.'],
  hymn: ['hessel', 'The Hymn goes through all of us in one line. So not in one line.'],
  wave: ['hessel', 'The Breaker falls on nine cells. From the middle one step is not enough.'],
  surge: ['hessel', 'The Surge is two cells wide and runs straight. Out to the side, not back.'],
  bore: ['rook', 'She only runs straight. Keep a barrel between her and us.'],
  spoil: ['edda', 'Her brine covers nine cells. Stand apart, and she only gets one of us.'],
  out: ['hessel', 'A lamp went out just before the end. This time somebody stays with it.'],
  many: ['mara', 'There were many of them. More carefully this time.'],
  again: ['mara', 'Everybody is still here. Once more, and more carefully.'],
};
export const isEnding = (value: unknown): value is Ending => typeof value === 'string' && Object.hasOwn(HINDSIGHT, value);

/** What took most of the health in the whole battle, if one thing did: more than anything else, and at least a third of it. */
export const worst = (harm: Harm = {}): keyof Harm | 'blast' | null => {
  const sums = new Map<keyof Harm | 'blast', number>();
  for (const [what, amount] of Object.entries(harm) as [keyof Harm, number][]) {
    const kind = what === 'explosion' || what === 'burst' ? 'blast' : what;
    sums.set(kind, (sums.get(kind) ?? 0) + amount);
  }
  const [first, second] = [...sums].sort(([, one], [, two]) => two - one);
  const all = [...sums.values()].reduce((sum, amount) => sum + amount, 0);
  return first && first[1] > (second?.[1] ?? 0) && first[1] * 3 >= all ? first[0] : null;
};

/** Was the sea faster than the crew? It took more than anything else, and had a part in the end as well. */
export const seaWon = ({ deeds, falls = [] }: Pick<Battle, 'deeds' | 'falls'>): boolean => worst(deeds?.harm) === 'sea' && falls.some(({ sea, blows }) => sea || blows.some(({ cause }) => cause === 'sea'));

/** So many creatures are many, if they are also more than the crew were. */
const MANY = 4;

/** What beat them. */
export const endingOf = (b: Pick<Battle, 'props' | 'units' | 'fallen' | 'deeds' | 'goal'>): Ending => {
  if (wardOf(b)?.hp === 0) return 'ward';
  if (b.fallen.some((kind) => CREW[kind].guest)) return 'child';
  if (b.goal.kind === 'lamps' && b.deeds && b.deeds.out === undefined && !goalLamps(b).some(({ lit }) => lit)) return 'unlit';
  const most = worst(b.deeds?.harm);
  if (isEnding(most)) return most;
  if (b.deeds?.done.some(({ what }) => what === 'out')) return 'out';
  const foes = b.units.filter(({ side }) => side === 'foe').length;
  return foes >= MANY && foes > b.fallen.length ? 'many' : 'again';
};

/** What somebody of those who go says about the last time here. Nobody guests in it: a boy who has just been found does not know. */
export const hindsight = ({ ended }: Pick<Campaign, 'ended'>, { id }: Pick<Mission, 'id'>, crew: readonly CrewKind[]): { who: CrewKind; text: string } | null => {
  if (ended?.of !== id) return null;
  const [who, text] = HINDSIGHT[ended.how];
  const speaker = crew.includes(who) ? who : crew.find((kind) => !CREW[kind].guest);
  return speaker ? { who: speaker, text: told(text) } : null;
};
