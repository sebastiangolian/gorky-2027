import { spoken } from '../core/lang';
import type { Theme } from '../render/themes';
import type { AttackId } from './attacks';
import type { Campaign } from './campaign';
import type { CrewKind } from './kinds';
import { createBattle, recruit } from './setup';
import { CREW_KINDS } from './kinds';
import type { Battle } from './state';

/**
 * One turn, a few creatures, and nothing may be left standing when it is over. A test solves every one
 * of them, so none is impossible.
 */
export interface Riddle {
  id: string;
  name: string;
  /** What the panel says at the start, and what it says to somebody who has tried twice. */
  text: string;
  hint: string;
  theme: Theme;
  map: readonly string[];
  /** The mission after which everything in it is known. */
  after: string;
  /** On a ship: the side to which the deck tilts when the turn ends, 1 right and 3 left. */
  heel?: 1 | 3;
  /** Skills that people have here on top of their first two. */
  extra?: Partial<Record<CrewKind, readonly AttackId[]>>;
}

export const RIDDLES: readonly Riddle[] = ([
  {
    id: 'sea', name: 'One for the sea', theme: 'pier', after: 'road',
    text: 'Two creatures, two people. The sea does half of the work.',
    hint: 'Mara can push the Shuck into the water with the boat hook.',
    map: ['...~...', '...s...', '.......', '..w....', '..R.M..', '.......'],
  },
  {
    id: 'shoulder', name: 'Shoulder to shoulder', theme: 'town', after: 'road',
    text: 'They stand close together. That is their mistake.',
    hint: 'Whoever is pushed into somebody else hurts both of them.',
    map: ['.......', '..ss...', '..MR...', '.......', '.......', '.......'],
  },
  {
    id: 'bath', name: 'Cold bath', theme: 'pier', after: 'road',
    text: 'Between them they have more health than you can take away.',
    hint: 'The water does not ask how much health somebody has.',
    map: ['.~~~...', '.d.s...', '.......', '.M.R...', '.......', '.......'],
  },
  {
    id: 'corner', name: 'Around the corner', theme: 'mine', after: 'boilers',
    text: 'Mara stands far away from everything. Or does she?',
    hint: 'One push from below, and the barrel does the rest. Rook looks after the fourth one.',
    map: ['.^..#..', '.ow%#..', '.dw....', '..,~s.R', '.....L.', 'M..,~..'],
  },
  {
    id: 'powder', name: 'Powder store', theme: 'works', after: 'boilers',
    text: 'Four of them, and a lot of barrels.',
    hint: 'A barrel goes off when somebody is pushed into it. What burns when the turn ends counts too.',
    map: ['...ws%.', '..o.o~.', '...dd.#', 'oo....L', '.R.M...', '~......'],
  },
  {
    id: 'fuse', name: 'Short fuse', theme: 'chapel', after: 'raking',
    text: 'Two of them blow up when they fall. Somebody only has to begin.',
    hint: 'Juno begins with the knife. Mara has spikes behind the last one.',
    map: ['^...#.o', 's~l....', '..wb...', '...b~#J', '.M.....', '.~.....'],
  },
  {
    id: 'edge', name: 'At the water’s edge', theme: 'pier', after: 'raking',
    text: 'The one at the back is the strongest. Not in the water.',
    hint: 'Look at what lies between Mara and the big one, if she stands in the right place.',
    map: ['.......', '~~w.b.L', '...b...', '.M..J..', '.~~d~..', '....~.o'],
  },
  {
    id: 'company', name: 'Bad company', theme: 'stage', after: 'raking',
    text: 'Nobody said that only the crew may strike.',
    hint: 'A creature that is dragged away takes its attack along. End the turn and see whom it hits.',
    map: ['...~#..', '~so....', '..b..sL', '~.s..J.', 'M......', '...%o..'],
  },
  {
    id: 'mirror', name: 'In one line', theme: 'chapel', after: 'cottage',
    text: 'Two people, three creatures and one beam.',
    hint: 'The mirror hits everything in a line. Which line has two of them in it?',
    map: ['..~.~%~', '...w.w.', '.......', 'H.s^L..', '.M.~.^.', '%...~..'],
  },
  {
    id: 'fog', name: 'Fog signal', theme: 'tower', after: 'cottage', extra: { hessel: ['foghorn'] },
    text: 'Hessel has brought the foghorn. Where does he blow it?',
    hint: 'One blast can throw two of them into the water. The boat hook does it once more.',
    map: ['.......', '.~.....', '~.s~.~.', 'Md.d...', '~..~..L', '.H....~'],
  },
  {
    id: 'oil', name: 'Slow burn', theme: 'works', after: 'cottage',
    text: 'Not everybody has to fall before the turn ends.',
    hint: 'Rook takes the one in the corner. Oil burns until the end of the turn, and one of them blows up.',
    map: ['o...,..', 's..o..,', '.%s....', '.R.b...', '...Hs.l', '..,.,..'],
  },
  {
    id: 'five', name: 'Five at once', theme: 'ebb', after: 'cottage',
    text: 'Five creatures, three people, one turn.',
    hint: 'One dies of the arc welder, one drowns, and three burn.',
    map: ['.......', '...L.R.', '..s....', 'd~.ww..', '.M.H.w.', '..~....'],
  },
  {
    id: 'chain', name: 'Chain reaction', theme: 'mine', after: 'cottage',
    text: 'Two people, four creatures. The barrels stand where they stand for a reason.',
    hint: 'A barrel stands in the way of Rook. The oil clears it, and he can bear that.',
    map: ['%.s.L..', ',...#..', '....b,.', 'b.oHo,.', 's.R...%', '.....%.'],
  },
  {
    id: 'tide', name: 'Neither can swim', theme: 'ebb', after: 'ebb',
    text: 'Three creatures. Only one of them has to be struck.',
    hint: 'The harpoon and the life line both drag. Find the water between.',
    map: ['.w.....', '.~.d...', '.......', 'L.s~...', 'MR..D..', '.......'],
  },
  {
    id: 'line', name: 'At the end of the line', theme: 'stage', after: 'ebb',
    text: 'The life line does no damage. It does not have to.',
    hint: 'Whatever is dragged over water stays in it. Rook and Mara take the other two.',
    map: ['.....R.', '.~.D..~', '.M.s...', '..w....', '.dL....', '^......'],
  },
  {
    id: 'hands', name: 'Hands full', theme: 'rig', after: 'ebb',
    text: 'Everybody has exactly one thing to do.',
    hint: 'The arc welder for the one on the right. The other two have water on their way to somebody.',
    map: ['.w...R.', '.~.d...', 'M....s.', 'L......', '....D..', '......~'],
  },
  {
    id: 'glass', name: 'Glass and powder', theme: 'mine', after: 'ebb', extra: { edda: ['keg'] },
    text: 'Crystals next to a flare shine, and creatures next to the crystals lose 1.',
    hint: 'A flare sets off barrels too. Where would one do the most harm?',
    map: ['..^~.c.', '....lw.', '.~.w...', '~..s...', 'J...cD.', '....c.^'],
  },
  {
    id: 'friend', name: 'A friendly push', theme: 'ebb', after: 'wrecks',
    text: 'The big one falls apart into two when it dies. Unless it drowns.',
    hint: 'Edda cannot get far enough by herself. The boat hook also moves friends, for 2 health.',
    map: ['.......', '..r..~.', '...s...', '.o..L..', '.M.R.D.', '.......'],
  },
  {
    id: 'lean', name: 'Let her lean', theme: 'deck', after: 'castoff', heel: 3,
    text: 'At the end of this turn the deck tilts to the left. Some of them do not need you at all.',
    hint: 'The two at the gaps in the rail go by themselves. On the right one blow has to hurt two.',
    map: ['.......', '~s.....', '.....ws', '~s.....', '.......', '....MR.'],
  },
  {
    id: 'fireworks', name: 'Fireworks at sea', theme: 'deck', after: 'castoff', heel: 3,
    text: 'Burrs go off for anybody. The deck tilts to the left.',
    hint: 'The Wheeze stands beside a gap. That leaves three for two people and two explosions.',
    map: ['.......', '~w..s..', '.......', '..b....', '...bJM.', '.......'],
  },
  {
    id: 'rail', name: 'Where the rail holds', theme: 'deck', after: 'castoff', heel: 1,
    text: 'The deck tilts to the right. One of them has a rail behind it.',
    hint: 'The Drudge at the rail stays where it is. Fetch it, over the spikes, and let the deck send it back the same way.',
    map: ['..s..d~', '.....w~', '.....^d', '..MR...', '.......', '.......'],
  },
  {
    id: 'downhill', name: 'Downhill', theme: 'deck', after: 'cargo', heel: 3,
    text: 'Two of them are too heavy to push. Nobody has to.',
    hint: 'A Ballast rolls until something stops it. The barrel is in the way of one, and close to the Drudge that would stay.',
    map: ['~..q...', '~.qo...', '~d..d..', '...%#..', '.......', '.D.R...'],
  },
  {
    id: 'swimmer', name: 'This one can swim', theme: 'deck', after: 'cargo', heel: 3,
    text: 'There is one gap in the rail, and it does not help against an Eel.',
    hint: 'The Eel on the left has cargo below it, and Mara has a harpoon. The other two stand close to a barrel.',
    map: ['~eq.e..', '....o..', '.%..Ls.', '.H.....', '..M....', '.......'],
  },
  {
    id: 'overboard', name: 'Everybody overboard', theme: 'deck', after: 'cargo', heel: 1,
    text: 'Four of them, all too much for the two of you. The deck tilts to the right.',
    hint: 'The barrel is in the way of both iron balls. The Drudge at the top needs a row with a gap at its end.',
    map: ['.......', '....d..', '.......', '.q.qo~.', '...D.d~', '....J..'],
  },
] as Riddle[]).map((riddle) => spoken(riddle, 'name', 'text', 'hint'));

export const riddleBattle = ({ map, extra = {}, heel }: Pick<Riddle, 'map' | 'extra' | 'heel'>): Battle =>
  createBattle({ map, goal: { kind: 'riddle' }, ...(heel ? { heel: { every: 1, to: heel } } : {}) }, CREW_KINDS.map((kind) => { const one = recruit(kind); return { ...one, attacks: [...one.attacks, ...(extra[kind] ?? [])] }; }), 1);

const LETTERS = { mara: 'M', rook: 'R', juno: 'J', hessel: 'H', edda: 'D', tam: 'B' } as const;
export const riddleCrew = ({ map }: Pick<Riddle, 'map'>): CrewKind[] => CREW_KINDS.filter((kind) => map.some((row) => row.includes(LETTERS[kind])));

export const isKnown = (campaign: Campaign, { after }: Riddle): boolean => campaign.stars[after] !== undefined;

/** The next one to solve after this one, further down the list first and then from its beginning. */
export const nextRiddle = (campaign: Campaign, solved: readonly string[], { id }: Pick<Riddle, 'id'>): Riddle | undefined => {
  const at = RIDDLES.findIndex((one) => one.id === id);
  return [...RIDDLES.slice(at + 1), ...RIDDLES.slice(0, at)].find((one) => !solved.includes(one.id) && isKnown(campaign, one));
};
