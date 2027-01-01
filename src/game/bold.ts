import { walk } from '../core/grid';
import { stillToCome } from './battle';
import { attackOf } from './board';
import { counts, isMet, type Dared } from './dares';
import { FOES, type CrewKind, type FoeKind } from './kinds';
import type { Battle, Unit } from './state';

/**
 * What a dare changes for the light bulb. The players of the tests know nothing of this. The numbers come from games of somebody who does
 * nothing but what is shown: each of these rules wins more dares, and no fewer missions.
 */

/** Too few are left for the dare. A step nearer to a creature that it needs. To give the last blow to somebody else. A creature a step nearer to a lamp. A step nearer to a dark lamp, in a hurry. A lamp that burns too soon. */
const [OVER, NEAR, OTHER, PREY, HURRY, EARLY] = [1500, 1, 25, 1, 6, 28];
/** With so many of those left everybody goes for them. */
const FEW = 3;
/** So many turns after the last of them have come up nobody waits any longer for the dare. */
const PATIENCE = 10;

export const isOpen = (dare: Dared | undefined): dare is Dared => dare?.state === 'open' && !isMet(dare);
const drowns = (kind: FoeKind): boolean => !FOES[kind].heavy && !FOES[kind].flies && !FOES[kind].swims;

/** What somebody can still throw a creature about with, and how much it hurts. */
const throwers = (one: Unit): number[] => one.attacks.flatMap((attack) => {
  const { push, pull, charges, damage } = attackOf(one, attack);
  return (push || pull) && (charges === undefined || (one.charges[attack] ?? 0) > 0) ? [damage] : [];
});

/** The dare is out of reach: too few creatures are left for it, on the board and still to come. `over`: the turn has ended, and nobody has called the next ones yet. */
export const isHopeless = (b: Battle, over = false): boolean => {
  const { dare, waves, turn, marks, units } = b;
  if (!isOpen(dare) || !(counts(dare) || dare.kind === 'last')) return false;
  if (turn > Math.max(0, ...Object.keys(waves).map(Number)) + PATIENCE) return true;
  // Nobody knows how many a creature will still call.
  if (dare.kind === 'last' || stillToCome(b) === null) return false;
  const crew = units.filter(({ side }) => side === 'crew');
  const here = units.filter(({ side }) => side === 'foe');
  const coming = [...marks.map(({ foe }) => foe), ...Object.entries(waves).flatMap(([at, wave]) => (Number(at) >= turn + Number(!over) ? wave : []))];
  if (dare.kind === 'drown') {
    // Whoever is felled by the push itself does not get as far as the water. In the dark it is half of it.
    const least = b.heel || b.flood !== null ? 0 : Math.ceil(Math.min(99, ...crew.flatMap(throwers)) / 2);
    // A brood felled on land leaves those that can still drown, however it is felled.
    const split = (kind: FoeKind): number => FOES[kind].splits?.count ?? 0;
    const can = here.reduce((sum, { kind, hp }) => sum + (drowns(kind as FoeKind) ? split(kind as FoeKind) || Number(hp > least) : 0), 0);
    return can + coming.filter(drowns).reduce((sum, kind) => sum + Math.max(1, split(kind)), 0) < dare.n - dare.count;
  }
  const all = [...here.map(({ kind }) => kind as FoeKind), ...coming].reduce((sum, kind) => sum + 1 + (FOES[kind].splits?.count ?? 0), 0);
  // Whoever fells the last one of its own is still there.
  return all < (dare.kind === 'many' ? dare.n : dare.kind === 'own' ? dare.n - dare.count + 1 : crew.filter(({ kind }) => !dare.did?.includes(kind as CrewKind)).length);
};

/** What else counts for whoever has taken a dare: how good a board is, and how it is when the turn has ended. */
export const bold = (b: Battle): ((then: Battle, night: Battle) => number) => {
  const { dare, goal } = b;
  if (!isOpen(dare)) return () => 0;
  const { kind, who } = dare;
  return (then, night) => {
    if (isHopeless(then) || isHopeless(night, true)) return -OVER;
    const crew = then.units.filter(({ side }) => side === 'crew');
    const lamps = (on: Battle, lit: boolean): Battle['props'] => on.props.filter((prop) => prop.kind === 'lamp' && prop.lit === lit);
    // Everybody who can do something for it goes for the last of them, and not only whoever is nearest.
    if (kind === 'drown' || kind === 'own' || kind === 'each') {
      const wanted = then.units.filter((one) => one.side === 'foe' && (kind !== 'drown' || drowns(one.kind as FoeKind)));
      const able = crew.filter((one) => (kind === 'drown' ? throwers(one).length > 0 : kind === 'own' || !then.dare?.did?.includes(one.kind as CrewKind)));
      return wanted.length === 0 || wanted.length > FEW ? 0 : -NEAR * able.reduce((sum, one) => sum + Math.min(...wanted.map((foe) => walk(one, foe))), 0);
    }
    // Where it is over while creatures are left, whoever felled the last one so far counts at any time.
    if (kind === 'last') return goal.kind !== 'clear' && goal.kind !== 'hunt' && night.dare?.did && night.dare.did[0] !== who ? -OTHER : 0;
    // First the creatures, then the lamps: one that does not burn cannot go out.
    if (kind === 'lamps') return -PREY * night.units.reduce((sum, foe) => sum + (foe.side === 'foe' ? Math.max(0, 6 - Math.min(...lamps(night, true).map((lamp) => walk(lamp, foe)))) : 0), 0) - (goal.kind === 'lamps' ? EARLY * lamps(then, true).length : 0);
    // There is no time to beat everybody first.
    return kind === 'swift' ? -HURRY * lamps(then, false).reduce((sum, lamp) => sum + Math.min(...crew.map((one) => walk(one, lamp))), 0) : 0;
  };
};
