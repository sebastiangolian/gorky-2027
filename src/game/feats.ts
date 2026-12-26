import { table } from '../core/lang';
import { same } from '../core/grid';
import { run } from './battle';
import { unitById } from './board';
import { FOES, type FoeKind } from './kinds';
import type { Battle, Command, Event, Unit } from './state';

/** Tricks worth telling about. They change nothing in the game, and once done they stay done. */
const TRICKS = {
  drown: { name: 'Man the pumps', text: 'Drown two creatures in one turn.' },
  own: { name: 'Bad neighbours', text: 'Let creatures finish two of their own in one turn.' },
  chain: { name: 'Mind the barrels', text: 'Set off three barrels with one attack.' },
  crowd: { name: 'Three with one stone', text: 'Finish three creatures with one attack.' },
  dark: { name: 'Eyes of a cat', text: 'Finish a creature that stands in the dark.' },
  lamps: { name: 'Lamplighter', text: 'Light three lamps in one mission.' },
  rings: { name: 'Not tonight', text: 'Keep three purple rings shut in one mission.' },
  rope: { name: 'Hand over hand', text: 'Drag a friend out of harm with the Life line.' },
  boss: { name: 'Special delivery', text: 'Catch one of the great creatures in an explosion.' },
  unhurt: { name: 'Not a scratch', text: 'Win a mission without losing any health.' },
  alone: { name: 'Last one standing', text: 'Win a mission with only one person left on their feet.' },
  watch: { name: 'The long night', text: 'Hold a night watch for 15 turns.' },
} as const;

export type FeatId = keyof typeof TRICKS;
export const FEATS = table<FeatId, { name: string; text: string }>(TRICKS, 'name', 'text');
export const FEAT_IDS = Object.keys(FEATS) as FeatId[];

/** What has to be remembered from one command to the next. */
export interface Tally {
  drowned: number;
  lamps: number;
  rings: number;
  hurt: boolean;
}

/** Nobody knows what happened before a battle that goes on after a break, so it does not count as unhurt. */
export const newTally = (battle: Battle): Tally => ({ drowned: 0, lamps: 0, rings: 0, hurt: battle.turn > 1 || battle.units.some((unit) => unit.side === 'crew' && (unit.moved || unit.acted)) });

const isFoe = (unit: Unit | undefined): boolean => unit?.side === 'foe';
const lossOf = (b: Battle, id: number): number => (unitById(b, id)?.hp ?? 0) - (unitById(run(b, { do: 'end' }).battle, id)?.hp ?? 0);

/** The feats done by one command. Keeps the tally up to date. */
export const feats = (tally: Tally, before: Battle, command: Command, events: readonly Event[], after: Battle): FeatId[] => {
  const done = new Set<FeatId>();
  const known = new Map(before.units.map((unit) => [unit.id, unit]));
  for (const event of events) if (event.t === 'emerge') known.set(event.unit.id, event.unit);
  let attacker: number | null = null;
  let blast = false;
  let booms = 0;
  let killed = 0;
  let own = 0;
  const inDark = new Set<number>();
  for (const event of events) {
    if (event.t === 'attack') {
      attacker = event.id;
      blast = false;
    } else if (event.t === 'intents') attacker = null;
    else if (event.t === 'boom') {
      booms += 1;
      blast = true;
    } else if (event.t === 'hurt') {
      const unit = known.get(event.id);
      if (unit?.side === 'crew') tally.hurt = true;
      if (event.dark) inDark.add(event.id);
      else inDark.delete(event.id);
      if (blast && isFoe(unit) && FOES[unit!.kind as FoeKind].boss) done.add('boss');
    } else if (event.t === 'die' && isFoe(known.get(event.id))) {
      killed += 1;
      if (event.drowned) tally.drowned += 1;
      if (!event.drowned && inDark.has(event.id)) done.add('dark');
      // One that blows itself up has nobody to thank.
      if (command.do === 'end' && attacker !== null && attacker !== event.id) own += 1;
    }
  }
  if (tally.drowned >= 2) done.add('drown');
  if (own >= 2) done.add('own');
  if (booms >= 3 && command.do === 'attack') done.add('chain');
  if (killed >= 3 && command.do === 'attack') done.add('crowd');
  if (command.do === 'kindle' && (tally.lamps += 1) >= 3) done.add('lamps');
  if (command.do === 'attack' && command.attack === 'rope') {
    const friend = events.find((event) => event.t === 'push' && known.get(event.id)?.side === 'crew');
    if (friend?.t === 'push' && lossOf(before, friend.id) > 0 && lossOf(after, friend.id) === 0) done.add('rope');
  }
  if (command.do === 'end') {
    tally.rings += before.marks.filter((mark) => before.units.some((unit) => unit.side === 'crew' && same(unit, mark))).length;
    if (tally.rings >= 3) done.add('rings');
    // The creatures' turn belongs to the turn before it.
    tally.drowned = 0;
  }
  if (after.goal.kind === 'watch' && after.turn > 15) done.add('watch');
  if (after.result === 'won') {
    if (!tally.hurt) done.add('unhurt');
    if (after.fallen.length > 0 && after.units.filter((unit) => unit.side === 'crew').length === 1) done.add('alone');
  }
  return [...done];
};
