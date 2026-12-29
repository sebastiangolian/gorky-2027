import { table } from '../core/lang';
import { same } from '../core/grid';
import { isCount } from '../core/read';
import { run } from './battle';
import { unitById } from './board';
import { isBegun, type Campaign } from './campaign';
import { byTheirOwn } from './dares';
import { FOES, type FoeKind } from './kinds';
import { ALL_MISSIONS, type Mission } from './missions';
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

/**
 * Has the thing a trick is about come up in this game? Nothing is written down for it: the maps of the missions that have been begun,
 * the creatures that were met and the people who came along say enough.
 */
const CAME_UP: Record<FeatId, (campaign: Campaign, begun: readonly Mission[]) => boolean> = {
  drown: (_, begun) => begun.some(({ map }) => map.some((row) => row.includes('~'))),
  own: (_, begun) => begun.length > 0,
  chain: (_, begun) => begun.some(({ map }) => map.some((row) => row.includes('o'))),
  crowd: (_, begun) => begun.some(({ map }) => map.some((row) => row.includes('o'))),
  // Every battle is at night: whoever stands away from a light is in the dark.
  dark: (_, begun) => begun.length > 0,
  lamps: (_, begun) => begun.some(({ map }) => map.join('').split('l').length > 3),
  rings: (_, begun) => begun.some(({ waves }) => waves !== undefined),
  rope: ({ crew }) => crew.edda !== undefined,
  boss: ({ met }, begun) => met.some((kind) => FOES[kind].boss) || begun.some(({ goal }) => goal.kind === 'hunt' && FOES[goal.foe].boss),
  unhurt: (_, begun) => begun.length > 0,
  alone: (_, begun) => begun.length > 0,
  watch: ({ stars }) => stars.toll !== undefined,
};

/** The tricks that can be shown without telling of things nobody has met. Whatever was done is always among them. */
export const shownFeats = (campaign: Campaign, done: readonly FeatId[]): FeatId[] => {
  const begun = ALL_MISSIONS.filter((mission) => isBegun(campaign, mission));
  return FEAT_IDS.filter((id) => done.includes(id) || CAME_UP[id](campaign, begun));
};

/** What has to be remembered from one command to the next. It is kept in the battle: a break forgets nothing, and a turn that is taken back never happened. */
export interface Tally {
  /** In this turn. */
  drowned: number;
  lamps: number;
  rings: number;
  hurt: boolean;
}

/** Battles from an older version know at most whether anybody was hurt. Of the rest only what happens from here on counts. */
export const tallyOf = ({ tally, deeds, turn, units }: Battle): Tally =>
  tally ?? { drowned: 0, lamps: 0, rings: 0, hurt: deeds?.hurt ?? (turn > 1 || units.some((unit) => unit.side === 'crew' && (unit.moved || unit.acted))) };

/** Out of a saved battle, which can be damaged. */
export const readTally = (value: unknown): Tally | undefined => {
  const { drowned, lamps, rings, hurt } = (value ?? {}) as Partial<Record<keyof Tally, unknown>>;
  return isCount(drowned) && isCount(lamps) && isCount(rings) && typeof hurt === 'boolean' ? { drowned, lamps, rings, hurt } : undefined;
};

/** The tally with one more command. The creatures' turn belongs to the turn before it. */
const counted = (before: Battle, command: Command, events: readonly Event[]): Tally => {
  const { drowned, lamps, rings, hurt } = tallyOf(before);
  const crew = before.units.filter(({ side }) => side === 'crew');
  const ofCrew = (id: number): boolean => crew.some((unit) => unit.id === id);
  return {
    drowned: drowned + events.filter((event) => event.t === 'die' && event.drowned && !ofCrew(event.id)).length,
    lamps: lamps + Number(command.do === 'kindle'),
    rings: rings + (command.do === 'end' ? before.marks.filter((mark) => crew.some((unit) => same(unit, mark))).length : 0),
    hurt: hurt || events.some((event) => event.t === 'hurt' && ofCrew(event.id)),
  };
};
/** What of it goes on into the next command. */
export const remember = (before: Battle, command: Command, events: readonly Event[]): Tally => ({ ...counted(before, command, events), ...(command.do === 'end' ? { drowned: 0 } : {}) });

const isFoe = (unit: Unit | undefined): boolean => unit?.side === 'foe';
const lossOf = (b: Battle, id: number): number => (unitById(b, id)?.hp ?? 0) - (unitById(run(b, { do: 'end' }).battle, id)?.hp ?? 0);

/** The feats done by one command. */
export const feats = (before: Battle, command: Command, events: readonly Event[], after: Battle): FeatId[] => {
  const done = new Set<FeatId>();
  const tally = counted(before, command, events);
  const known = new Map(before.units.map((unit) => [unit.id, unit]));
  for (const event of events) if (event.t === 'emerge') known.set(event.unit.id, event.unit);
  let blast = false;
  let booms = 0;
  let killed = 0;
  const inDark = new Set<number>();
  for (const event of events) {
    if (event.t === 'attack') blast = false;
    else if (event.t === 'boom') {
      booms += 1;
      blast = true;
    } else if (event.t === 'hurt') {
      const unit = known.get(event.id);
      if (event.dark) inDark.add(event.id);
      else inDark.delete(event.id);
      if (blast && isFoe(unit) && FOES[unit!.kind as FoeKind].boss) done.add('boss');
    } else if (event.t === 'die' && isFoe(known.get(event.id))) {
      killed += 1;
      if (!event.drowned && inDark.has(event.id)) done.add('dark');
    }
  }
  if (tally.drowned >= 2) done.add('drown');
  if (command.do === 'end' && byTheirOwn(before, events) >= 2) done.add('own');
  if (booms >= 3 && command.do === 'attack') done.add('chain');
  if (killed >= 3 && command.do === 'attack') done.add('crowd');
  if (command.do === 'kindle' && tally.lamps >= 3) done.add('lamps');
  if (command.do === 'attack' && command.attack === 'rope') {
    const friend = events.find((event) => event.t === 'push' && known.get(event.id)?.side === 'crew');
    if (friend?.t === 'push' && lossOf(before, friend.id) > 0 && lossOf(after, friend.id) === 0) done.add('rope');
  }
  if (command.do === 'end' && tally.rings >= 3) done.add('rings');
  if (after.goal.kind === 'watch' && after.turn > 15) done.add('watch');
  if (after.result === 'won') {
    if (!tally.hurt) done.add('unhurt');
    if (after.fallen.length > 0 && after.units.filter((unit) => unit.side === 'crew').length === 1) done.add('alone');
  }
  return [...done];
};
