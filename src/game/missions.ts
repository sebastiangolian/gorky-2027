import type { Theme } from '../render/themes';
import type { Weather } from '../render/weather';
import type { CrewKind } from './kinds';
import { EBB_ASIDE, EBB_MISSIONS } from './ebb';
import type { MissionMap } from './setup';

export type Speaker = CrewKind | null;

export interface Mission extends MissionMap {
  id: string;
  name: string;
  theme: Theme;
  weather?: Weather;
  /** What the player has to do, in a few words. */
  goalText: string;
  crew: readonly CrewKind[];
  /** Somebody who joins the crew here. */
  joins?: CrewKind;
  before: readonly (readonly [Speaker, string])[];
  after: readonly (readonly [Speaker, string])[];
  tips?: Partial<Record<number, string>>;
  /** A mission off the main way: it opens after the named one, and the story goes on without it. */
  opens?: string;
  /** Short films before and after the first visit. They tell what the first line of the conversation says otherwise. */
  films?: { before?: 'opening' | 'ebb'; after?: 'dawn' | 'home' };
  /** Turns for the third star, where the crates are the goal themselves. */
  par?: number;
  /** Place on the chart, in percent. */
  spot: readonly [number, number];
}

export const MISSIONS: readonly Mission[] = [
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
      ['mara', 'No radio, no flags, no boats out. Tie her up, Rook. We knock on doors, we find the keeper, we go home.'],
      ['rook', 'Captain. The planks are white. That is not frost.'],
    ],
    after: [
      ['rook', 'It broke like crockery. Look, salt all the way through.'],
      ['mara', 'It only broke near the lamp. In the dark my hook slid off. Keep your lantern lit.'],
    ],
  },
  {
    id: 'road', name: 'The Salt Road', theme: 'town', weather: 'rain', goalText: 'Get everyone to the gate', crew: ['mara', 'rook'], spot: [38, 80],
    goal: { kind: 'exit' }, waves: { 1: ['shuck'], 2: ['shuck'], 3: ['wheeze'], 4: ['shuck'] },
    map: [
      '##EEE##',
      '#..w..#',
      '*..%..*',
      '.s....L',
      '##..~~~',
      '$...~~~',
      '..s....',
      '.%..d.%',
      '...L...',
      '#.M.R.#',
    ],
    before: [
      ['mara', 'Every door open, every table laid. Nobody ran from this. They walked out.'],
      ['rook', 'There is a red cross on the infirmary roof, and smoke. Somebody is burning something on purpose.'],
      ['mara', 'Then we go through the gate. We do not have to fight all of them, just get past.'],
    ],
    after: [['rook', 'That tall one wore a rake belt from the salt works. Captain, I think that was a man.'], ['mara', 'I saw it. Keep walking.']],
    tips: {
      1: 'You win when everyone stands on a green cell. Fight only what is in the way.',
    },
  },
  {
    id: 'infirmary', name: 'The Infirmary', theme: 'town', goalText: 'Clear the yard', crew: ['mara', 'rook', 'juno'], joins: 'juno', spot: [24, 69],
    goal: { kind: 'clear' }, waves: { 1: ['shuck'], 2: ['drudge'], 3: ['wheeze', 'shuck'] },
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
      ['juno', 'You there, by the wall! Are you real? Say something with a lot of words in it!'],
      ['mara', 'Mara Quill, salvage tug Petrel, and I would like very much to know what is happening on this rock.'],
      ['juno', 'Real enough. I dive for the salt works. I went down to look at a cracked pipe and came up to this. Get me out and I will tell you the rest.'],
    ],
    after: [
      ['juno', 'The company drilled under the sea bed. There is old brine down there. Older than the sea. It got into the lamps, the wells, the people.'],
      ['rook', 'And the lighthouse?'],
      ['juno', 'When the light went out, it all woke up. The road there goes through the boiler house. It is dark in there.'],
    ],
    tips: { 1: 'Juno throws flares. Light the creatures first, then let the others hit them.' },
  },
  {
    id: 'boilers', name: 'The Boiler House', theme: 'works', goalText: 'Light all four lamps', crew: ['mara', 'rook', 'juno'], spot: [43, 61],
    goal: { kind: 'lamps' }, waves: { 1: ['wickeater'], 2: ['shuck', 'wickeater'], 3: ['drudge'], 4: ['wickeater', 'shuck'], 6: ['wickeater', 'drudge'] },
    map: [
      '#l.*.l#',
      '.......',
      '..#o#..',
      '.%.k.%.',
      '*..,..*',
      'ls,,,dl',
      '.......',
      '...$...',
      '#MRJ..#',
    ],
    before: [
      ['rook', 'Four lamps on one line. Light them all together and the pressure holds. Then the doors open.'],
      ['juno', 'The flying ones put them out. I watched one hang there like a jellyfish and drink a lamp dry.'],
      ['rook', 'And there is brine on the floor. If I put the welder in that, everybody standing in it feels it. Everybody.'],
    ],
    after: [['rook', 'Listen to that. Ninety pounds of steam and not a leak. I missed that sound.'], ['mara', 'I hear something else. Is that a church bell?']],
    tips: { 1: 'All four lamps have to burn at the same time. Keep the flying ones away from them.' },
  },
  {
    id: 'toll', name: 'The Drowned Chapel', theme: 'chapel', weather: 'rain', goalText: 'Break The Toll', crew: ['mara', 'rook', 'juno'], spot: [66, 55],
    goal: { kind: 'hunt', foe: 'toll' }, waves: { 2: ['wheeze'], 4: ['wickeater', 'wheeze'] },
    map: [
      '#~~~~~#',
      '~.*.*.~',
      '..T..s.',
      '.......',
      'L%...%L',
      '.s.....',
      '.......',
      '$..o...',
      '#.MRJ.#',
    ],
    before: [
      ['juno', 'The chapel sank a hundred years ago. The bell kept ringing at low tide. We used to tell children it was the wind.'],
      ['mara', 'And what is it?'],
      ['juno', 'Something that needed a shell.'],
    ],
    after: [['mara', 'Quiet. First quiet since we landed.'], ['rook', 'It was only guarding the road. Things that guard a road work for somebody.']],
    tips: { 1: 'Its peal hits everything exactly two cells away. Next to it you are safe from that, but not from its claws.' },
  },
  {
    id: 'raking', name: 'The Raking Floors', theme: 'works', goalText: 'Hold out until dawn', crew: ['mara', 'rook', 'juno'], spot: [80, 45],
    goal: { kind: 'survive', turns: 6 }, waves: { 1: ['shuck', 'shuck'], 2: ['wheeze', 'burr'], 3: ['drudge', 'burr'], 4: ['angler', 'burr'], 5: ['shuck', 'shuck'] },
    map: [
      '*..*..*',
      '...s...',
      '.%^.^%.',
      '...L...',
      '*.....*',
      '.o...o.',
      '%..$..%',
      '..MRJ..',
      '~~~~~~~',
    ],
    before: [
      ['juno', 'The winding engine only starts at first light. The company did not trust the night shift with it.'],
      ['mara', 'Then we wait here with our backs to the water. How long?'],
      ['juno', 'Long enough to wish we had gone another way.'],
    ],
    after: [['rook', 'Sun is up. They went down through the salt like water through a sieve.'], ['mara', 'Then we follow them. That is where the lift goes, is it not?']],
    tips: { 1: 'You do not have to kill anything here. Stay alive for six turns.', 2: 'Burrs blow up when they die. Shoot them while they stand among their own.' },
  },
  {
    id: 'engine', name: 'The Winding Engine', theme: 'mine', goalText: 'Destroy the three Blooms', crew: ['mara', 'rook', 'juno'], spot: [60, 38],
    goal: { kind: 'hunt', foe: 'bloom' }, waves: { 2: ['burr'], 4: ['drudge'], 6: ['angler'] },
    map: [
      '#f.*.f#',
      '...%...',
      '.s...d.',
      '##.L.##',
      '*..,..*',
      '...,.w.',
      '#f.,..#',
      '$..^...',
      '#.MRJ.#',
    ],
    before: [
      ['rook', 'They have grown into the gears. Three of them, like cauliflowers with a pulse.'],
      ['juno', 'Every one of those crabs came out of something like this.'],
      ['mara', 'Good. Then we only have to win once.'],
    ],
    after: [['juno', 'Somebody has been here before us. Lamp oil on the rungs. Fresh.'], ['mara', 'The keeper.']],
    tips: { 1: 'Blooms never stop calling. Leave the small ones and go for the source.' },
  },
  {
    id: 'cottage', name: "The Keeper's Cottage", theme: 'town', weather: 'rain', goalText: 'Clear the garden', crew: ['mara', 'rook', 'juno', 'hessel'], joins: 'hessel', spot: [36, 45],
    goal: { kind: 'clear' }, waves: { 1: ['shuck'], 2: ['burr', 'shuck'], 3: ['drudge'], 4: ['wheeze', 'burr'] },
    map: [
      '#..a..#',
      '.*...s.',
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
      ['hessel', 'Stay behind the lamp! I have oil for one more night and a very poor aim!'],
      ['mara', 'Keeper Hessel? We came about your light.'],
      ['hessel', 'Then you came about me. I am the one who put it out.'],
    ],
    after: [
      ['hessel', 'The company changed the oil. Cheap stuff, pumped up from below. Every night I burned it, and every night something under the rock turned towards the light and grew.'],
      ['hessel', 'So I put it out. And then there was nothing at all to hold it down.'],
      ['rook', 'Clean oil and a clean flame, then. That can be done.'],
      ['hessel', 'I hid three barrels. They are past the choir.'],
    ],
    tips: { 1: "Hessel's mirror goes through everything in a line and lights its path.", 2: 'Anglers drag people. Stand behind something solid.' },
  },
  {
    id: 'choir', name: 'The Choir', theme: 'chapel', goalText: 'Silence the three voices', crew: ['mara', 'rook', 'juno', 'hessel'], spot: [18, 34],
    goal: { kind: 'hunt', foe: 'choir' }, waves: { 1: ['shuck'], 2: ['shuck', 'wickeater'], 3: ['angler'], 4: ['wickeater', 'burr'], 5: ['drudge'], 6: ['shuck', 'wheeze'] },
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
      ['hessel', 'They were the evening choir. They came down here to sing for the ones who were lost. It sang back.'],
      ['juno', 'Can they hear us?'],
      ['hessel', 'I hope not. In the dark they mend. Give them light, and be quick, and be kind.'],
    ],
    after: [['hessel', 'Goodnight, Anna. Goodnight, Per. Goodnight, Little Per.'], ['mara', 'Take your time, Keeper.'], ['hessel', 'No. They would tell me to hurry up.']],
    tips: { 1: 'Each voice heals in the dark. Light them up first: with a lamp beside them (stand next to it and tap it), a flare or the mirror.' },
  },
  {
    id: 'cisterns', name: 'The Cisterns', theme: 'mine', goalText: 'Climb before the water does', crew: ['mara', 'rook', 'juno', 'hessel'], spot: [36, 24],
    goal: { kind: 'exit' }, flood: 1, waves: { 1: ['shuck'], 2: ['shuck', 'burr'], 3: ['drudge'], 4: ['shuck', 'shuck'], 5: ['burr'] },
    map: [
      '#EEEEE#',
      '#.EEE.#',
      '*.%.%.*',
      'a.....$',
      '..###..',
      '.s...d.',
      '*.%L%.*',
      '.......',
      '..s.w..',
      '.......',
      '.MRJH..',
    ],
    before: [
      ['rook', 'Oil is on my back, all three barrels. So naturally the pumps have stopped.'],
      ['juno', 'That is not the pumps. That is the tide, and it is the wrong time for a tide.'],
      ['mara', 'Up! Everybody up!'],
    ],
    after: [['juno', 'It pulled. Did you feel it? The water did not rise, it reached.'], ['hessel', 'It knows what we are carrying.']],
    tips: { 1: 'The lowest row goes under at the end of every turn. Creatures caught in it drown. You lose 2 health.' },
  },
  {
    id: 'causeway', name: 'The Causeway', theme: 'pier', weather: 'storm', goalText: 'Leave nothing alive on the way', crew: ['mara', 'rook', 'juno', 'hessel'], spot: [56, 17],
    goal: { kind: 'clear' }, waves: { 1: ['shuck'], 2: ['angler', 'burr'], 3: ['drudge', 'shuck'], 4: ['hullback', 'wheeze'] },
    map: [
      '~~.*.~~',
      '~h...h~',
      '~..L..~',
      '~.%.%.~',
      '~.....~',
      '~..k..~',
      '~%...%~',
      '~*.l..~',
      '~$...o~',
      '~MR.JH~',
    ],
    before: [
      ['mara', 'One plank road, sea on both sides, and they are wearing boats.'],
      ['rook', 'That one is wearing half of the harbour master.'],
      ['mara', 'They cannot turn while they charge. Let them come, and do not be there.'],
    ],
    after: [['hessel', 'Two hundred and six steps. I have climbed them every night of my life and I have never been so frightened.'], ['mara', 'Then we will count them with you.']],
    tips: { 1: 'Hullbacks cannot be pushed. They can be made to ram each other.' },
  },
  {
    id: 'lamp', name: 'The Great Lamp', theme: 'tower', weather: 'storm', goalText: 'Drive The Undertow off the light', crew: ['mara', 'rook', 'juno', 'hessel'], spot: [76, 8], films: { after: 'dawn' },
    goal: { kind: 'hunt', foe: 'undertow' }, waves: { 2: ['wheeze'], 3: ['shuck'], 4: ['wickeater', 'drudge'], 6: ['wickeater', 'angler'] },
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
      ['hessel', 'There. Around the lens. It has been holding my lamp like a child holds a sweet.'],
      ['juno', 'It is not angry. It is just very hungry and very old.'],
      ['mara', 'So are half the men in this harbour, and they still have to let go of the bottle. Rook, the oil. Everyone else, make room.'],
    ],
    after: [
      [null, 'Clean oil, a clean flame. The lens turned once, slowly, and then as if it had never stopped.'],
      ['hessel', 'Eleven seconds. Count it.'],
      ['rook', 'All along the shore the salt is just falling off them. Captain, there are people under there. They are sitting up.'],
      ['mara', 'Then put the kettle on. All the kettles. It is going to be a long morning.'],
    ],
    tips: { 1: 'It attacks twice each turn and cannot move. Read both, then find the cells it forgot.' },
  },
];

/** What the people of the island left behind. Nobody has to go there. */
export const SIDE_MISSIONS: readonly Mission[] = [
  {
    id: 'store', name: 'The Lamp Store', theme: 'works', goalText: 'Open all four crates', crew: ['mara', 'rook', 'juno'], spot: [61, 71], opens: 'boilers', par: 7,
    goal: { kind: 'gather' }, waves: { 1: ['shuck'], 2: ['burr'], 3: ['wickeater', 'shuck'], 5: ['drudge'] },
    map: [
      '#$.#.$#',
      '...#...',
      '.l.*.k.',
      '..%.%..',
      '*..b..*',
      '%..L..%',
      '.$...$.',
      '.......',
      '..MRJ..',
    ],
    before: [
      [null, 'A note on the door: "Sold the good oil in March. The company man says the new oil burns just as well. It smells of low tide. E."'],
      ['rook', 'If there is anything useful left on this rock, it is in here.'],
      ['mara', 'Four crates. In, out, and nobody stops to admire the shelves.'],
    ],
    after: [['juno', 'E is Edda. She ran the store and she counted everything twice. If she wrote that it smelled wrong, it smelled wrong.']],
    tips: { 1: 'You win when every crate is open. Split up, but not too far.' },
  },
  {
    id: 'office', name: 'The Harbour Office', theme: 'pier', weather: 'rain', goalText: 'Open all three crates', crew: ['mara', 'rook', 'juno'], spot: [84, 62], opens: 'toll', par: 8,
    goal: { kind: 'gather' }, waves: { 1: ['shuck'], 2: ['shuck', 'wheeze'], 4: ['burr', 'shuck'] },
    map: [
      '~$...$~',
      '~.....~',
      '~~.*.~~',
      '..a.a..',
      '*.~~~.*',
      '..~$~..',
      '.%...%.',
      '...L...',
      '..MRJ..',
    ],
    before: [
      [null, 'The harbour book, last page: "Tide late by an hour. Tide late by two. Tide did not go out. I have told the boats to stay away. I have not told them why."'],
      ['mara', 'He kept us out on purpose. We got the message four days late, and took it for a broken radio.'],
      ['rook', 'Would you have stayed away, Captain?'],
      ['mara', 'No. But I would have packed more rope.'],
    ],
    after: [['mara', 'Take the book as well. Somebody will want to know that he tried.']],
    tips: { 1: 'Anglers drag people into the water, and you can do the same to them.' },
  },
  {
    id: 'gallery', name: 'The Crystal Gallery', theme: 'mine', goalText: 'Light all four lamps', crew: ['mara', 'rook', 'juno'], spot: [78, 30], opens: 'engine',
    goal: { kind: 'lamps' }, waves: { 2: ['wickeater'], 3: ['shuck', 'wickeater'], 5: ['drudge'] },
    map: [
      '^l...l^',
      '.^.*.^.',
      '..d.d..',
      '*.^$^.*',
      '..w.w..',
      '.l...l.',
      '^.....^',
      '..$.o..',
      '.MRJ...',
    ],
    before: [
      ['juno', 'On Sundays they let the children in here with candles. You held yours up and the whole ceiling answered.'],
      ['rook', 'It is a lot of sharp edges for a children\'s outing.'],
      ['juno', 'Nobody ever got hurt. We were told the salt liked us.'],
    ],
    after: [['juno', 'There. That is how it looked. I wanted you to see it once the way it was.']],
    tips: { 1: 'Every spike is a weapon: 2 damage to whatever you push onto it.' },
  },
  {
    id: 'rope', name: 'The Bell Rope', theme: 'chapel', goalText: 'Hold the tower for 7 turns', crew: ['mara', 'rook', 'juno', 'hessel'], spot: [16, 49], opens: 'choir',
    goal: { kind: 'survive', turns: 7 }, waves: { 1: ['shuck', 'shuck'], 2: ['drudge'], 3: ['burr', 'burr'], 4: ['angler', 'wheeze'], 5: ['hullback'], 6: ['shuck', 'shuck', 'wickeater'] },
    map: [
      '*.#.#.*',
      '.......',
      '.%.l.%.',
      '*.....*',
      '..%.%..',
      '$.....$',
      'o..L..o',
      '.......',
      '.MRJH..',
      '#.....#',
    ],
    before: [
      ['hessel', 'There is a second bell. A small one, for weddings. If I ring it for a while, anybody who is still themselves will know which way to walk.'],
      ['mara', 'And everything else will know it too.'],
      ['hessel', 'Yes. I did not say it was a clever idea. I said it was a kind one.'],
    ],
    after: [['hessel', 'Eleven came. I counted them down the stairs. Eleven!'], ['mara', 'Then it was a clever idea after all.']],
    tips: { 1: 'Nothing has to be killed. Keep together, near the light, and mind the barrels.' },
  },
];

export { EBB_ASIDE, EBB_MISSIONS };

/** The whole story, one mission after another. */
export const STORY: readonly Mission[] = [...MISSIONS, ...EBB_MISSIONS];

/** Everything on the charts. New ones go to the end: the place in the list decides which creatures come up where. */
export const ALL_MISSIONS: readonly Mission[] = [...MISSIONS, ...SIDE_MISSIONS, ...EBB_MISSIONS, ...EBB_ASIDE];

export const missionById = (id: string): Mission | undefined => ALL_MISSIONS.find((mission) => mission.id === id);
