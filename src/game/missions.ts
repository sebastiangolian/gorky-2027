import { spoken, told } from '../core/lang';
import type { Theme } from '../render/themes';
import type { Weather } from '../render/weather';
import type { AttackId } from './attacks';
import type { CrewKind } from './kinds';
import * as crossing from './crossing';
import * as ebb from './ebb';
import type { MissionMap } from './setup';

export type Speaker = CrewKind | null;
/** How they look while they say it. */
export type Feeling = 'calm' | 'glad' | 'worried' | 'stern' | 'surprised' | 'tired';
export type Line = readonly [who: Speaker, text: string, feeling?: Feeling];

/** Places that look different from others of their kind, and that people talk about. */
export type Spot = 'gallery' | 'belfry' | 'office' | 'top' | 'yard' | 'channel' | 'rock' | 'wreck' | 'mess' | 'cistern' | 'causeway' | 'shelves' | 'sinking';

export interface Mission extends MissionMap {
  id: string;
  name: string;
  theme: Theme;
  /** What is drawn behind the talks, if it is not the usual place of the theme. */
  scene?: Spot;
  weather?: Weather;
  /** What the player has to do, in a few words. */
  goalText: string;
  crew: readonly CrewKind[];
  /** A skill that somebody has here even without having bought it, and how often. */
  lends?: { who: CrewKind; skill: AttackId; uses: number };
  /** Somebody who joins the crew here. */
  joins?: CrewKind;
  before: readonly Line[];
  after: readonly Line[];
  tips?: Partial<Record<number, string>>;
  /** A mission off the main way: it opens after the named one, and the story goes on without it. */
  opens?: string;
  /** Short films before and after the first visit. They tell what the first line of the conversation says otherwise. */
  films?: { before?: 'opening' | 'ebb' | 'sail'; after?: 'bell' | 'voices' | 'dawn' | 'home' | 'harbour' };
  /** Turns for the third star, where the crates are the goal themselves. */
  par?: number;
  /** Place on the chart, in percent. */
  spot: readonly [number, number];
}

/** A mission in the language of the player. */
const inWords = (mission: Mission): Mission => {
  const said = (lines: readonly Line[]): Line[] => lines.map(([who, text, ...rest]) => [who, told(text), ...rest]);
  return {
    ...spoken(mission, 'name', 'goalText'), before: said(mission.before), after: said(mission.after),
    ...(mission.tips ? { tips: Object.fromEntries(Object.entries(mission.tips).map(([turn, tip]) => [turn, told(tip!)])) } : {}),
  };
};

export const MISSIONS: readonly Mission[] = ([
  {
    id: 'landfall', name: 'Landfall', theme: 'pier', goalText: 'Clear the pier', crew: ['mara', 'rook'], spot: [50, 92], films: { before: 'opening' },
    goal: { kind: 'clear' }, waves: { 2: ['shuck'] },
    map: [
      '~~...~~',
      '~*.s..~',
      '..%...~',
      '.s....~',
      '...#.s.',
      '..L....',
      '.....$.',
      '~.M.R.~',
      '~~...~~',
    ],
    before: [
      [null, 'For ninety years the light on Varn Skerry has turned every eleven seconds. Four nights ago it stopped.'],
      ['mara', 'No radio, no flags, no boats out. Tie her up, Rook. We knock on doors, we find the keeper, we go home.', 'stern'],
      ['rook', 'Captain. The planks are white. That is not frost.', 'worried'],
    ],
    after: [
      ['rook', 'It broke like crockery. Look, salt all the way through.', 'surprised'],
      ['mara', 'It only broke near the lamp. In the dark my hook slid off. Keep your lantern lit.', 'stern'],
    ],
  },
  {
    id: 'road', name: 'The Salt Road', theme: 'town', weather: 'rain', goalText: 'Get everyone to the gate', crew: ['mara', 'rook'], spot: [38, 80],
    goal: { kind: 'exit' }, waves: { 2: ['shuck'], 3: ['shuck'], 4: ['wheeze'], 5: ['shuck'] },
    // They come out of the doors behind the crew, so that whoever walks on leaves them there.
    map: [
      '##EEE##',
      '#..w..#',
      '...%...',
      '.s....L',
      '##..~~~',
      '$...~~~',
      '..s....',
      '.%..d.%',
      '*..L..*',
      '#.M.R.#',
    ],
    before: [
      ['mara', 'Every door open, every table laid. Nobody ran from this. They walked out.', 'worried'],
      ['rook', 'There is a red cross on the infirmary roof, and smoke. Somebody is burning something on purpose.', 'surprised'],
      ['mara', 'Then we go through the gate. We do not have to fight all of them, just get past.', 'stern'],
    ],
    after: [['rook', 'That tall one wore a rake belt from the salt works. Captain, I think that was a man.', 'worried'], ['mara', 'I saw it. Keep walking.', 'stern']],
    tips: {
      1: 'You win when everyone stands on a green cell. Fight only what is in the way.',
      3: 'They hit the cell they have shown. Whoever walks on is not there any more.',
    },
  },
  {
    id: 'infirmary', name: 'The Infirmary', theme: 'town', scene: 'yard', goalText: 'Clear the yard', crew: ['mara', 'rook', 'juno'], joins: 'juno', spot: [24, 69],
    goal: { kind: 'clear' }, waves: { 1: ['shuck', 'wheeze'], 2: ['drudge', 'shuck'], 3: ['wheeze', 'shuck'] },
    map: [
      '#J.*..#',
      '#.L..$#',
      '#.##..#',
      '.s...s.',
      '..%d%..',
      '*.....*',
      '^.w.w.^',
      '...L...',
      '#.M.R.#',
    ],
    before: [
      ['juno', 'You there, by the wall! Are you real? Say something with a lot of words in it!', 'surprised'],
      ['mara', 'Mara Quill, salvage tug Petrel, and I would like very much to know what is happening on this rock.'],
      ['juno', 'Real enough. I dive for the salt works. I went down to look at a cracked pipe and came up to this. Get me out and I will tell you the rest.', 'glad'],
    ],
    after: [
      ['juno', 'The company drilled under the sea bed. There is old brine down there. Older than the sea. It got into the lamps, the wells, the people.', 'worried'],
      ['rook', 'And the lighthouse?', 'surprised'],
      ['juno', 'When the light went out, it all woke up. The road there goes through the boiler house. It is dark in there.', 'worried'],
    ],
    tips: { 1: 'Juno throws flares. Light the creatures first, then let the others hit them.' },
  },
  {
    id: 'boilers', name: 'The Boiler House', theme: 'works', goalText: 'Light all four lamps', crew: ['mara', 'rook', 'juno'], spot: [43, 61],
    goal: { kind: 'lamps' }, waves: { 1: ['shuck'], 2: ['shuck', 'wickeater'], 3: ['drudge', 'shuck'], 4: ['shuck'] }, grimmer: { 1: ['wickeater'], 6: ['drudge'] },
    // The first lamps of the story: one Wick-eater is there from the start, to see what it does, and only one more comes up. Whoever is slow would never catch up with more of them.
    map: [
      '#l.*.l#',
      '.......',
      '..#o#..',
      '.%.k.%.',
      '*..,..*',
      'ls,,,dl',
      '.......',
      '....$..',
      '#MRJ..#',
    ],
    before: [
      ['rook', 'Four lamps on one line. Light them all together and the pressure holds. Then the doors open.'],
      ['juno', 'The flying ones put them out. I watched one hang there like a jellyfish and drink a lamp dry.', 'surprised'],
      ['rook', 'And there is brine on the floor. If I put the welder in that, everybody standing in it feels it. Everybody.', 'stern'],
    ],
    after: [['rook', 'Listen to that. Ninety pounds of steam and not a leak. I missed that sound.', 'glad'], ['mara', 'I hear something else. Is that a church bell?', 'surprised']],
    tips: { 1: 'All four lamps have to burn at the same time. Keep the flying ones away from them.' },
  },
  {
    id: 'toll', name: 'The Drowned Chapel', theme: 'chapel', weather: 'rain', goalText: 'Break The Toll', crew: ['mara', 'rook', 'juno'], spot: [66, 55], films: { after: 'bell' },
    goal: { kind: 'hunt', foe: 'toll' }, waves: { 1: ['shuck'], 2: ['wheeze'], 3: ['shuck'], 4: ['wickeater', 'wheeze'] },
    map: [
      '#~~~~~#',
      '~.*.*.~',
      '..T..s.',
      '.......',
      'L%...%L',
      '.s.....',
      '.......',
      '$....o.',
      '#.MRJ.#',
    ],
    before: [
      ['juno', 'The chapel sank a hundred years ago. The bell kept ringing at low tide. We used to tell children it was the wind.', 'worried'],
      ['mara', 'And what is it?', 'surprised'],
      ['juno', 'Something that needed a shell.', 'worried'],
    ],
    after: [['mara', 'Quiet. First quiet since we landed.', 'surprised'], ['rook', 'It was only guarding the road. Things that guard a road work for somebody.', 'worried']],
    tips: { 1: 'Its peal hits everything exactly two cells away. Next to it you are safe from that, but not from its claws.' },
  },
  {
    id: 'raking', name: 'The Raking Floors', theme: 'pans', goalText: 'Save the engine until dawn', ward: 'engine', crew: ['mara', 'rook', 'juno'], spot: [80, 45],
    goal: { kind: 'survive', turns: 6 }, waves: { 1: ['shuck', 'shuck'], 2: ['wheeze', 'burr', 'shuck'], 3: ['drudge', 'burr', 'shuck'], 4: ['angler', 'shuck', 'shuck'], 5: ['shuck', 'shuck', 'drudge'] },
    map: [
      '*..*..*',
      '...s...',
      '.%^.^%.',
      '...L...',
      '*....%*',
      '.o.W.o.',
      '%....$%',
      '..MRJ..',
      '~~~~~~~',
    ],
    before: [
      ['juno', 'The winding engine only starts at first light. The company did not trust the night shift with it.'],
      ['mara', 'Then we wait here with our backs to the water. How long?', 'stern'],
      ['juno', 'Long enough to wish we had gone another way.', 'worried'],
    ],
    after: [['rook', 'Sun is up. They went down through the salt like water through a sieve.'], ['mara', 'Then we follow them. That is where the lift goes, is it not?', 'stern']],
    tips: { 1: 'Most creatures come for the engine. It cannot step aside: push, drag or strike whoever aims at it.', 3: 'Burrs blow up when they die. Shoot them while they stand among their own.' },
  },
  {
    id: 'engine', name: 'The Winding Engine', theme: 'mine', goalText: 'Destroy the three Blooms', crew: ['mara', 'rook', 'juno'], spot: [60, 38],
    goal: { kind: 'hunt', foe: 'bloom' }, waves: { 1: ['shuck', 'burr'], 4: ['wheeze'] },
    // The rest comes out of the Blooms, as long as there are any.
    calling: 6,
    map: [
      '#f.*.f#',
      '...l...',
      '.s...d.',
      '##.L.##',
      '*..,..*',
      '...,.w.',
      '#f.,..#',
      '$..^...',
      '#.MRJ.#',
    ],
    before: [
      ['rook', 'They have grown into the gears. Three of them, like cauliflowers with a pulse.', 'surprised'],
      ['juno', 'Every one of those crabs came out of something like this.', 'worried'],
      ['mara', 'Good. Pull them up by the roots, and we only have to do this once.', 'stern'],
    ],
    after: [['juno', 'Somebody has been here before us. Lamp oil on the rungs. Fresh.', 'surprised'], ['mara', 'The keeper.', 'surprised']],
    tips: {
      1: 'Blooms call Shucks every third turn. Leave the small ones and go for the source.',
      4: 'In turn 6 they call again, if there is room for more. Whatever is gone by then calls nobody.',
    },
  },
  {
    id: 'cottage', name: "The Keeper's Cottage", theme: 'garden', weather: 'rain', goalText: 'Clear the garden', crew: ['mara', 'rook', 'juno', 'hessel'], joins: 'hessel', spot: [36, 45],
    goal: { kind: 'clear' }, waves: { 1: ['shuck'], 2: ['burr', 'shuck'], 3: ['drudge', 'shuck'], 4: ['wheeze', 'burr'] },
    map: [
      '#..a..#',
      '.*...g.',
      '..#.#..',
      's.LH..*',
      '..#.#..',
      '.w...b.',
      '~~...~~',
      '~~.o.~~',
      '$......',
      '..MRJ..',
    ],
    before: [
      ['hessel', 'Stay behind the lamp! I have oil for one more night and a very poor aim!', 'stern'],
      ['mara', 'Keeper Hessel? We came about your light.', 'surprised'],
      ['hessel', 'Then you came about me. I am the one who put it out.', 'worried'],
    ],
    after: [
      ['hessel', 'The company changed the oil. Cheap stuff, pumped up from below. Every night I burned it, and every night something under the rock turned towards the light and grew.', 'worried'],
      ['hessel', 'So I put it out. And then there was nothing at all to hold it down.', 'worried'],
      ['rook', 'Clean oil and a clean flame, then. That can be done.', 'glad'],
      ['hessel', 'I hid three barrels. They are past the choir.', 'worried'],
    ],
    tips: { 1: "Hessel's mirror goes through everything in a line and lights its path.", 2: 'Anglers drag people. Stand behind something solid.' },
  },
  {
    id: 'choir', name: 'The Choir', theme: 'chapel', goalText: 'Silence the three voices', crew: ['mara', 'rook', 'juno', 'hessel'], spot: [18, 34], films: { after: 'voices' },
    goal: { kind: 'hunt', foe: 'choir' }, waves: { 1: ['shuck'], 2: ['shuck', 'wickeater'], 3: ['angler'], 4: ['wickeater', 'burr'], 5: ['drudge'], 6: ['shuck', 'gaff'] },
    steady: { cells: [[0, 5, 's'], [6, 5, 's'], [3, 0, 'C', 2], [1, 3, 'C', 2], [5, 3, 'C', 2]], waves: { 1: ['shuck', 'gaff'], 2: ['wickeater', 'gaff'], 3: ['burr', 'angler'], 4: ['shuck', 'wickeater'], 6: ['shuck'] }, crust: { 1: 2, 2: 2, 3: 1 } },
    map: [
      '#..C..#',
      '.*...*.',
      '.l.%.l.',
      '.C...C.',
      '...%...',
      '.......',
      'o..L..o',
      '.......',
      '$......',
      '#MRJH.#',
    ],
    before: [
      ['hessel', 'They were the evening choir. They came down here to sing for the ones who were lost. It sang back.', 'worried'],
      ['juno', 'Can they hear us?', 'worried'],
      ['hessel', 'I hope not. In the dark they mend. Give them light, and be quick, and be kind.', 'worried'],
    ],
    after: [['hessel', 'Goodnight, Anna. Goodnight, Per. Goodnight, Little Per.', 'worried'], ['mara', 'Take your time, Keeper.', 'worried'], ['hessel', 'No. They would tell me to hurry up.', 'worried']],
    tips: { 1: 'Each voice heals in the dark. Light them up first: with a lamp beside them (stand next to it, not diagonally, and tap it), a flare or the mirror.' },
  },
  {
    id: 'cisterns', name: 'The Cisterns', theme: 'mine', scene: 'cistern', goalText: 'Climb before the water does', crew: ['mara', 'rook', 'juno', 'hessel'], spot: [36, 24],
    goal: { kind: 'exit' }, flood: 1, waves: { 1: ['shuck'], 2: ['shuck', 'burr'], 3: ['drudge', 'shuck'], 4: ['shuck', 'shuck', 'wheeze'], 5: ['burr', 'shuck'] },
    steady: { cells: [[1, 2, 'g', 2], [5, 2, 'w'], [1, 8, '#'], [5, 8, '#']], waves: { 2: ['shuck', 'burr', 'wheeze'], 4: ['shuck', 'wheeze'], 5: ['burr'], 6: ['shuck'] } },
    map: [
      '#EEEEE#',
      '#.EEE.#',
      '*.%.%.*',
      'a.....$',
      '..###..',
      '.s...d.',
      '*.%L%.*',
      '.......',
      '#.s.w.#',
      '.......',
      '.MRJH..',
    ],
    before: [
      ['rook', 'Oil is on my back, all three barrels. So naturally the pumps have stopped.', 'stern'],
      ['juno', 'That is not the pumps. That is the tide, and it is the wrong time for a tide.', 'surprised'],
      ['mara', 'Through that gap and up, everybody!', 'surprised'],
    ],
    after: [['juno', 'It pulled. Did you feel it? The water did not rise, it reached.', 'worried'], ['hessel', 'It knows what we are carrying.', 'worried']],
    tips: { 1: 'The row marked with waves goes under at the end of every turn. Creatures caught in it drown. People lose 2 health, or 3 if it throws them over something.', 3: 'More of them keep coming. Nobody has to beat them all. Keep going!' },
  },
  {
    id: 'causeway', name: 'The Causeway', theme: 'pier', scene: 'causeway', weather: 'storm', goalText: 'Leave nothing alive', crew: ['mara', 'rook', 'juno', 'hessel'], spot: [56, 17],
    goal: { kind: 'clear' }, waves: { 1: ['shuck'], 2: ['angler', 'burr', 'shuck'], 3: ['drudge', 'shuck'], 4: ['hullback', 'gaff'] },
    // The slow ones come first and the quick ones last, so that nobody has to fetch the last one from the far end.
    steady: { cells: [[3, 4, 'a', 1], [1, 4, 'g', 2], [5, 4, 's', 1]], waves: { 1: ['shuck', 'drudge'], 2: ['angler', 'gaff', 'hullback'], 3: ['shuck', 'burr'], 4: ['shuck'] }, crust: { 2: 1, 3: 1 } },
    map: [
      '~~.*.~~',
      '~h...h~',
      '~..L..~',
      '~.%.%.~',
      '~.....~',
      '~..k..~',
      '~%...%~',
      '~*.l.o~',
      '~..$..~',
      '~MR.JH~',
    ],
    before: [
      ['mara', 'One plank road, sea on both sides, and they are wearing boats.', 'surprised'],
      ['rook', 'That one is wearing half of the harbour master.', 'surprised'],
      ['mara', 'They cannot turn while they charge. Let them come, and do not be there.', 'stern'],
    ],
    after: [['hessel', 'Two hundred and six steps. I have climbed them every night of my life and I have never been so frightened.', 'worried'], ['mara', 'Then we will count them with you.', 'glad']],
    tips: { 1: 'Hullbacks cannot be pushed. They can be made to ram each other.' },
  },
  {
    id: 'lamp', name: 'The Great Lamp', theme: 'tower', scene: 'top', weather: 'storm', goalText: 'Drive The Undertow off', crew: ['mara', 'rook', 'juno', 'hessel'], spot: [76, 8], films: { after: 'dawn' },
    goal: { kind: 'hunt', foe: 'undertow' }, waves: { 3: ['wheeze'], 5: ['shuck'], 7: ['wickeater'], 9: ['drudge'], 11: ['gaff'] },
    steady: { waves: { 2: ['wickeater'], 3: ['gaff'], 5: [], 7: [], 8: ['shuck'], 9: [], 11: [], 12: ['wheeze'], 16: ['drudge'] }, fierce: true },
    map: [
      '~~~~~~~',
      '~~U..~~',
      '~*...*~',
      'L.%.%.L',
      '.......',
      '..l.l..',
      '.......',
      'o..$..%',
      '.......',
      '#MRJH.#',
    ],
    before: [
      ['hessel', 'There. Around the lens. It has been holding my lamp like a child holds a sweet.', 'surprised'],
      ['juno', 'It is not angry. It is just very hungry and very old.', 'worried'],
      ['mara', 'So are half the men in this harbour, and they still have to let go of the bottle. Rook, the oil. Everyone else, make room.', 'stern'],
    ],
    after: [
      [null, 'Clean oil, a clean flame. The lens turned once, slowly, and then as if it had never stopped.'],
      ['hessel', 'Eleven seconds. Count it.', 'glad'],
      ['rook', 'All along the shore the salt is just falling off them. Captain, there are people under there. They are sitting up.', 'glad'],
      ['mara', 'Then put the kettle on. All the kettles. It is going to be a long morning.', 'glad'],
    ],
    tips: { 1: 'It attacks twice each turn and cannot move. Read both, then find the cells it forgot. Keep a flare for its second half.' },
  },
] as Mission[]).map(inWords);

/** What the people of the island left behind. Nobody has to go there. */
export const SIDE_MISSIONS: readonly Mission[] = ([
  {
    id: 'store', name: 'The Lamp Store', theme: 'works', scene: 'shelves', goalText: 'Open all four chests', crew: ['mara', 'rook', 'juno'], spot: [61, 71], opens: 'boilers', par: 8,
    goal: { kind: 'gather' }, waves: { 1: ['shuck'], 2: ['wheeze', 'burr'], 3: ['wickeater', 'shuck'], 4: ['burr', 'shuck'], 5: ['drudge', 'shuck'] },
    map: [
      '#$o#o$#',
      '.d.#.w.',
      '*l.*.k*',
      '$.%.%.$',
      '..ob...',
      '%..L..%',
      '.......',
      'o......',
      '..MRJ..',
    ],
    before: [
      [null, 'A note on the door: "Sold the good oil in March. The company man says the new oil burns just as well. It smells of low tide. E."'],
      ['rook', 'If there is anything useful left on this rock, it is in here.'],
      ['mara', 'Four chests. In, out, and nobody stops to admire the shelves.', 'stern'],
    ],
    after: [['juno', 'E is Edda. She ran the store and she counted everything twice. If she wrote that it smelled wrong, it smelled wrong.', 'worried']],
    tips: { 1: 'You win when every chest is open. The good oil is in the barrels: one hit clears an aisle, whoever stands in it.' },
  },
  {
    id: 'office', name: 'The Harbour Office', theme: 'pier', scene: 'office', weather: 'rain', goalText: 'Open all three chests', crew: ['mara', 'rook', 'juno'], spot: [84, 62], opens: 'toll', par: 8,
    goal: { kind: 'gather' }, waves: { 1: ['shuck', 'shuck'], 2: ['wheeze'], 4: ['gaff', 'burr'], 6: ['shuck', 'shuck'] },
    map: [
      '~$...$~',
      '~..h..~',
      '~~.*.~~',
      '..a.a..',
      '*.~~~.*',
      '..~$~..',
      '.%.....',
      '.....L.',
      '..MRJ..',
    ],
    before: [
      [null, 'The harbour book, last page: "Tide late by an hour. Tide late by two. Tide did not go out. I have told the boats to stay away. I have not told them why."'],
      ['mara', 'He kept us out on purpose. We got the message four days late, and took it for a broken radio.', 'stern'],
      ['rook', 'Would you have stayed away, Captain?', 'worried'],
      ['mara', 'No. But I would have packed more rope.', 'stern'],
    ],
    after: [['mara', 'Take the book as well. Somebody will want to know that he tried.', 'worried']],
    tips: { 1: 'Anglers drag people into the water, and you can do the same to them.' },
  },
  {
    id: 'gallery', name: 'The Crystal Gallery', theme: 'mine', scene: 'gallery', goalText: 'Light all four lamps', crew: ['mara', 'rook', 'juno'], spot: [78, 30], opens: 'engine',
    goal: { kind: 'lamps' }, waves: { 1: ['shuck'], 2: ['wickeater', 'shuck'], 3: ['shuck'], 4: ['drudge'], 5: ['shuck', 'wickeater'], 7: ['shuck'] },
    map: [
      '.c.*.c.',
      'l.d.d.l',
      '..c.c..',
      '*..$..*',
      '..c.c..',
      '.cw.wc.',
      '.l...l.',
      '$...o..',
      '.MRJ...',
    ],
    before: [
      ['juno', 'On Sundays they let the children in here with candles. You held yours up and the whole ceiling answered.', 'glad'],
      ['rook', 'It is a lot of sharp edges for a children\'s outing.', 'stern'],
      ['juno', 'Nobody ever got hurt. We were told the salt liked us.', 'worried'],
    ],
    after: [['juno', 'There. That is how it looked. I wanted you to see it once the way it was.', 'glad']],
    tips: { 1: 'A lamp makes the crystals near it shine, and those pass it on. Creatures next to a crystal lose 1 when it begins to shine.' },
  },
  {
    id: 'rope', name: 'The Bell Rope', theme: 'chapel', scene: 'belfry', goalText: 'Keep the bell whole', ward: 'bell', crew: ['mara', 'rook', 'juno', 'hessel'], spot: [16, 49], opens: 'choir',
    goal: { kind: 'survive', turns: 7 }, waves: { 1: ['shuck', 'shuck'], 2: ['drudge', 'shuck'], 3: ['burr', 'shuck', 'shuck'], 4: ['angler', 'wheeze', 'shuck'], 5: ['hullback', 'shuck'], 6: ['shuck', 'shuck', 'drudge'] },
    steady: { waves: { 1: ['shuck', 'gaff'], 2: ['drudge', 'burr'], 3: ['burr', 'shuck', 'shuck'], 4: ['hullback', 'shuck'], 5: ['angler', 'wheeze', 'gaff'] }, crust: { 1: 2, 5: 1 } },
    map: [
      '*.#.#.*',
      '..s.s..',
      '.%.l.%.',
      '*.....*',
      '*.%.%.*',
      '$..W..$',
      'o.L...o',
      '.......',
      '.MRJH..',
      '#.....#',
    ],
    before: [
      ['hessel', 'There is a second bell. A small one, for weddings. If I ring it for a while, anybody who is still themselves will know which way to walk.', 'worried'],
      ['mara', 'And everything else will know it too.', 'stern'],
      ['hessel', 'Yes. I did not say it was a clever idea. I said it was a kind one.'],
    ],
    after: [['hessel', 'Eleven came. I counted them down the stairs. Eleven!', 'glad'], ['mara', 'Then it was a clever idea after all.', 'glad']],
    tips: { 1: 'Most creatures come for the bell, and it cannot step aside. Stand in their way.' },
  },
] as Mission[]).map(inWords);

export const EBB_MISSIONS: readonly Mission[] = ebb.EBB_MISSIONS.map(inWords);
export const EBB_ASIDE: readonly Mission[] = ebb.EBB_ASIDE.map(inWords);
export const WAY_MISSIONS: readonly Mission[] = crossing.WAY_MISSIONS.map(inWords);

/** The whole story, one mission after another. */
export const STORY: readonly Mission[] = [...MISSIONS, ...EBB_MISSIONS, ...WAY_MISSIONS];

/** Everything on the charts. New ones go to the end: the place in the list decides which creatures come up where. */
export const ALL_MISSIONS: readonly Mission[] = [...MISSIONS, ...SIDE_MISSIONS, ...EBB_MISSIONS, ...EBB_ASIDE, ...WAY_MISSIONS];

export const missionById = (id: string): Mission | undefined => ALL_MISSIONS.find((mission) => mission.id === id);
