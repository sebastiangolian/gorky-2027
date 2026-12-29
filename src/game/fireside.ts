import { isName } from '../core/read';
import { told } from '../core/lang';
import type { AttackId } from './attacks';
import type { Campaign } from './campaign';
import type { Deed, DeedKind } from './deeds';
import type { CrewKind } from './kinds';
import type { Line, Mission } from './missions';
import type { Battle } from './state';

/** Two people by the fire after a mission. They talk about what has just happened to them, or past it. */
export interface Talk {
  id: string;
  /** What it is called in the notebook. */
  name: string;
  /** Any of these has happened between the two, or to one of them. With nothing here it is about the place. */
  when: readonly DeedKind[];
  /** Only on the evening after this mission, which was won for the first time, or lost. Whoever goes there again later has talked about it. */
  at?: string;
  /** It is said after a defeat, and never after anything else. */
  lost?: true;
  /** Who did it, and to whom, if the words say so. */
  by?: CrewKind;
  to?: CrewKind;
  with?: readonly AttackId[];
  /** Only after this mission has been won, or only until then: nobody knows what is still to come, or worries about what is over. */
  from?: string;
  till?: string;
  /** Waits in the camp once the story is over, whatever else there is to say. */
  end?: true;
  /** Said by people who have been through several things together, and have sat here before. */
  close?: true;
  lines: readonly (readonly [who: CrewKind, ...Line extends readonly [unknown, ...infer Rest] ? Rest : never])[];
}

type Bond = number | readonly string[];
/** What is left of all that in the campaign. */
export interface Fireside {
  /** The talk that can be heard in the camp now, and the mission it comes from. */
  waits?: string;
  of?: string;
  /** Those that have been, in that order. */
  heard: string[];
  /** Missions that were lost before they were won for the first time. Nobody talks about the second defeat there. */
  lost?: string[];
  /** Somebody listened after the last mission. Then it takes something special for the next one to end by the fire as well. */
  rests?: true;
  /** The missions in which two people have done something for each other. When there are enough of them, only how many. */
  bonds: Record<string, Bond>;
}

/** Things that happen between two people. */
const HELP = ['saved', 'cover', 'line', 'shove'] as const;
const BETWEEN: readonly DeedKind[] = [...HELP, 'patch', 'mishap', 'swim'];
const NIGHTS = 3;
/** From this weight on something is special. */
const SPECIAL = 4;

export const TALKS: readonly Talk[] = ([
  // Mara and Rook
  { id: 'oil', name: 'The boat hook', when: HELP, by: 'mara', to: 'rook', lines: [
    ['rook', 'I have oiled your boat hook, Captain.'],
    ['mara', 'It is made of wood.', 'surprised'],
    ['rook', 'Yes.', 'tired'],
    ['mara', 'You are welcome, Rook.', 'glad'],
  ] },
  { id: 'tea', name: 'Two cups', when: ['whole'], lines: [
    ['rook', 'Nobody is bleeding. I do not know what to do with my hands.', 'worried'],
    ['mara', 'Drink your tea.'],
    ['rook', 'I have drunk it.', 'worried'],
    ['mara', 'Then drink mine.', 'glad'],
  ] },
  { id: 'anchor', name: 'Heavier than the anchor', when: ['fell'], to: 'rook', lines: [
    ['mara', 'You are heavier than the anchor. Did you know that?', 'tired'],
    ['rook', 'You carried me? You could have left the tanks.', 'surprised'],
    ['mara', 'You would have gone back for them.'],
  ] },
  { id: 'minutes', name: 'Four minutes', when: ['fell'], to: 'mara', lines: [
    ['mara', 'How long was I gone?', 'tired'],
    ['rook', 'Four minutes.', 'worried'],
    ['mara', 'That is not long.'],
    ['rook', 'You were not the one counting.', 'worried'],
  ] },
  { id: 'first', name: 'The first ship', when: ['own'], lines: [
    ['rook', 'They were hitting each other out there. What kind of crew does that?', 'surprised'],
    ['mara', 'The first one I sailed with.', 'tired'],
    ['rook', 'And what did you do?', 'worried'],
    ['mara', 'I bought a ship.'],
  ] },
  { id: 'paper', name: 'On paper', when: BETWEEN, close: true, lines: [
    ['mara', 'You could have had a ship of your own by now.'],
    ['rook', 'I have one.'],
    ['mara', 'She is mine, Rook.', 'surprised'],
    ['rook', 'On paper, Captain.', 'glad'],
  ] },

  // Mara and Juno
  { id: 'under', name: 'Under water', when: HELP, by: 'juno', to: 'mara', lines: [
    ['mara', 'Where does one learn that? Being there before anybody has called?', 'surprised'],
    ['juno', 'Under water nobody can call. You have to look.'],
  ] },
  { id: 'sorry', name: 'Practice', when: ['mishap'], by: 'mara', to: 'juno', lines: [
    ['mara', 'Did I hurt you?', 'worried'],
    ['juno', 'A bit.'],
    ['mara', 'I am not very good at saying sorry.', 'worried'],
    ['juno', 'That is all right. I can wait.', 'glad'],
  ] },
  { id: 'quiet', name: 'Not a word', when: ['fell'], to: 'juno', lines: [
    ['juno', 'Do I say stupid things when I am out cold?', 'worried'],
    ['mara', 'Not a word.'],
    ['juno', 'Not a word? Me?', 'surprised'],
    ['mara', 'It was very quiet. Do not do it again.', 'worried'],
  ] },
  { id: 'hands', name: 'What is on the bottom', when: ['great'], by: 'mara', lines: [
    ['mara', 'My hands are still shaking.', 'tired'],
    ['juno', 'Nobody is looking.'],
    ['mara', 'You are.'],
    ['juno', 'I am a diver. What I see down there stays down there.', 'glad'],
  ] },
  { id: 'bunk', name: 'The bunk', when: BETWEEN, close: true, lines: [
    ['juno', 'There is a bunk on the Petrel with my name on it.', 'surprised'],
    ['mara', 'Your boots have been under it for days.'],
    ['juno', 'Does that mean I am staying?', 'worried'],
    ['mara', 'Ask the boots.', 'glad'],
  ] },

  // Rook and Juno
  { id: 'biscuits', name: 'Three biscuits', when: HELP, by: 'juno', to: 'rook', lines: [
    ['rook', 'There are three biscuits left.'],
    ['juno', 'I know. I keep an eye on them.'],
    ['rook', 'They are for you.'],
    ['juno', 'All three? How big was that thing?', 'surprised'],
  ] },
  { id: 'behind', name: 'Behind your back', when: HELP, by: 'rook', to: 'juno', lines: [
    ['juno', 'It was right behind me, and I had no idea!', 'surprised'],
    ['rook', 'I had.'],
    ['juno', 'Do you always look behind people?'],
    ['rook', 'Behind boilers, mostly. They do not tell you either.', 'tired'],
  ] },
  { id: 'down', name: 'Down there', when: ['swim'], by: 'rook', to: 'juno', lines: [
    ['juno', 'I dive for a living. Nobody has to pull me out.'],
    ['rook', 'I know.', 'tired'],
    ['juno', 'I was quite all right down there.', 'stern'],
    ['rook', 'I was not. Up here.', 'worried'],
  ] },
  { id: 'nails', name: 'Nails', when: ['chests'], by: 'juno', lines: [
    ['juno', 'I was so sure that chest had biscuits in it.', 'tired'],
    ['rook', 'And?'],
    ['juno', 'Nails. A whole chest of nails.', 'tired'],
    ['rook', 'What size?', 'glad'],
  ] },
  { id: 'dishes', name: 'The last guest', when: ['great'], by: 'juno', lines: [
    ['rook', 'So? What does it feel like?'],
    ['juno', 'As if the last guest had left, and there was only the washing-up.', 'tired'],
    ['rook', 'I will dry.'],
  ] },
  { id: 'whistle', name: 'The whistle', when: BETWEEN, close: true, lines: [
    ['rook', 'I made you a whistle. For when you cannot shout.'],
    ['juno', 'When can I ever not shout?', 'glad'],
    ['rook', 'That is when I want to hear it.', 'worried'],
  ] },

  // Mara and Hessel
  { id: 'even', name: 'Forty years', when: HELP, by: 'hessel', to: 'mara', lines: [
    ['mara', 'I am in your debt, Keeper.'],
    ['hessel', 'You came here to ask about my light, Captain. In forty years nobody had asked.', 'tired'],
    ['hessel', 'We are even.', 'glad'],
  ] },
  { id: 'old', name: 'An old lamp', when: HELP, by: 'mara', to: 'hessel', till: 'lamp', lines: [
    ['hessel', 'Look after the young ones, Captain. I am an old lamp.', 'tired'],
    ['mara', 'How old is the one up there?'],
    ['hessel', 'Ninety.'],
    ['mara', 'And look at the trouble we go to for that one.', 'glad'],
  ] },
  { id: 'room', name: 'Room for one more', when: BETWEEN, close: true, lines: [
    ['hessel', 'When I put out the light, I thought nobody would ever sit down next to me again.', 'tired'],
    ['mara', 'Move over a little, Keeper.'],
  ] },

  // Rook and Hessel
  { id: 'bottle', name: 'The bottle', when: HELP, by: 'rook', to: 'hessel', till: 'lamp', lines: [
    ['hessel', 'I have been keeping this bottle for the day the light burns again.'],
    ['rook', 'Then why are we opening it?', 'surprised'],
    ['hessel', 'Because an hour ago I was not sure that I would be there.', 'tired'],
  ] },
  { id: 'smoky', name: 'A terrible lamp', when: ['lamp'], by: 'rook', lines: [
    ['hessel', 'All that going on, and somebody looks after a lamp.', 'surprised'],
    ['rook', 'It is a good lamp.'],
    ['hessel', 'It is a terrible lamp. It smokes.', 'stern'],
    ['rook', 'It was burning.'],
  ] },
  { id: 'names', name: 'Names', when: BETWEEN, close: true, lines: [
    ['hessel', 'After all this you might leave out the "Keeper". I am Hessel.'],
    ['rook', 'Rook.'],
    ['hessel', 'And your first name?'],
    ['rook', 'That is the only one I brought with me.', 'tired'],
  ] },

  // Juno and Hessel
  { id: 'steps', name: 'A lamp on the steps', when: HELP, by: 'hessel', to: 'juno', lines: [
    ['juno', 'As children we used to creep up and touch the lighthouse door. To be brave.', 'glad'],
    ['hessel', 'I know. I always put a lamp on the steps, so that nobody fell.'],
    ['juno', 'You knew?', 'surprised'],
    ['hessel', 'Keeping people off the rocks, Juno. That is the whole job.'],
  ] },
  { id: 'boots', name: 'Boots', when: ['mishap'], by: 'hessel', to: 'juno', with: ['oil', 'mirror'], lines: [
    ['hessel', 'I am so sorry. I did not see you there.', 'worried'],
    ['juno', 'My boots were smoking!', 'surprised'],
    ['hessel', 'Yes. Then I saw you.', 'tired'],
  ] },
  { id: 'sad', name: 'At my age', when: ['patch'], by: 'juno', to: 'hessel', lines: [
    ['hessel', 'At my age one is glad when it hurts somewhere that can be bandaged.', 'tired'],
    ['juno', 'That is the saddest thing I have heard all day.', 'worried'],
    ['hessel', 'The day is not over. Tie.'],
  ] },
  { id: 'council', name: 'Nine years', when: ['own'], lines: [
    ['juno', 'They hit each other! Their own friends!', 'surprised'],
    ['hessel', 'I sat on the harbour council for nine years.', 'tired'],
    ['juno', 'With claws?', 'surprised'],
    ['hessel', 'With minutes.', 'tired'],
  ] },
  { id: 'remember', name: 'To remember it', when: ['whole'], lines: [
    ['juno', 'Nobody got hurt! Nobody! That is good, is it not?', 'glad'],
    ['hessel', 'Very good.'],
    ['juno', 'Then why are you looking at us like that?'],
    ['hessel', 'So that I remember it.', 'tired'],
  ] },
  { id: 'one', name: 'Only one lamp', when: ['lamp'], by: 'juno', lines: [
    ['hessel', 'Thank you for the lamp.'],
    ['juno', 'It was only one lamp.', 'surprised'],
    ['hessel', 'It is always only one.'],
  ] },

  // Mara and Edda
  { id: 'house', name: 'Breakages', when: HELP, by: 'edda', to: 'mara', lines: [
    ['mara', 'What do I owe you?'],
    ['edda', 'Nothing, dear. It is on the house.', 'glad'],
    ['mara', 'You never give anything away.', 'surprised'],
    ['edda', 'Once a year. I put it down as breakages.'],
  ] },
  { id: 'column', name: 'A new column', when: HELP, by: 'mara', to: 'edda', lines: [
    ['edda', 'I have put you in the ledger.'],
    ['mara', 'As what?', 'surprised'],
    ['edda', 'There was no column for it. I had to draw one.', 'glad'],
  ] },
  { id: 'losses', name: 'Losses', when: ['whole'], lines: [
    ['edda', 'Losses: none.'],
    ['mara', 'Read that again.', 'tired'],
    ['edda', 'Losses: none.', 'glad'],
    ['mara', 'I like that page.', 'glad'],
  ] },

  // Rook and Edda
  { id: 'sleeve', name: 'The sleeve', when: HELP, by: 'rook', to: 'edda', lines: [
    ['edda', 'Give me that coat. You tore the sleeve because of me, so it is my sleeve.', 'stern'],
    ['rook', 'It was torn before, Edda.', 'worried'],
    ['edda', 'Do not spoil this for me.', 'stern'],
  ] },
  { id: 'page', name: 'Page four', when: BETWEEN, from: 'nine', lines: [
    ['rook', 'Those eight pumps, Edda. I should have said so sooner.', 'worried'],
    ['edda', 'Your name is on page four. I knew on the first day.'],
    ['rook', 'And you said nothing?', 'surprised'],
    ['edda', 'I was waiting for you to say it.'],
  ] },

  // Juno and Edda
  { id: 'liquorice', name: 'Liquorice', when: HELP, by: 'juno', to: 'edda', lines: [
    ['edda', 'You still have an account with me. Liquorice. From when you could hardly see over the counter.', 'stern'],
    ['juno', 'You kept that?', 'surprised'],
    ['edda', 'Until today. It is paid.', 'glad'],
  ] },
  { id: 'passed', name: 'Passed on', when: ['fell'], to: 'juno', from: 'legs', lines: [
    ['juno', 'Did you sit with me the whole time?', 'surprised'],
    ['edda', 'Somebody once sat with me. One passes it on.', 'tired'],
  ] },

  // Hessel and Edda
  { id: 'parcel', name: 'The parcel', when: ['line'], by: 'edda', to: 'hessel', lines: [
    ['hessel', 'You hauled me in like a parcel.', 'surprised'],
    ['edda', 'You are a parcel. Glass, handle with care.', 'stern'],
    ['hessel', 'And the address?'],
    ['edda', 'Here. By the fire.', 'glad'],
  ] },
  { id: 'matches', name: 'Friday', when: BETWEEN, lines: [
    ['edda', 'A box of matches every Friday. Nobody needs that many matches, Hessel.'],
    ['hessel', 'I have a cupboard full of them.', 'worried'],
    ['edda', 'Then why did you come?', 'surprised'],
    ['hessel', 'It was Friday.', 'tired'],
  ] },

  // Out on the ground where the sea was
  { id: 'sand', name: 'The bottom of the sea', when: [], at: 'ebb', lines: [
    ['juno', 'I have half the bottom of the sea in my boots.', 'surprised'],
    ['edda', 'Not in here, dear. I have just swept.', 'stern'],
    ['juno', 'And where am I to put it?', 'worried'],
    ['edda', 'Outside. It knows the way.', 'glad'],
  ] },
  { id: 'ships', name: 'By their lights', when: [], at: 'wrecks', lines: [
    ['hessel', 'Eleven ships. Somebody ought to say their names out loud, one after the other.', 'tired'],
    ['rook', 'Do they come to mind, all of them?', 'surprised'],
    ['hessel', 'All of them. I knew them by their lights.'],
    ['rook', 'Then begin. I have time.'],
  ] },
  { id: 'above', name: 'Something else', when: [], at: 'legs', lines: [
    ['rook', 'Twelve legs, and not one of them out of true. I should have liked to build that.', 'tired'],
    ['edda', 'And what would you have put on top?'],
    ['rook', 'Something else.', 'worried'],
  ] },
  { id: 'noise', name: 'It is back', when: [], at: 'tide', lines: [
    ['hessel', 'Do you hear it? The sea is back.', 'glad'],
    ['mara', 'Can one sleep with that noise?'],
    ['hessel', 'For forty years. It was the quiet that kept me awake.', 'tired'],
  ] },

  // When the story is over
  { id: 'letter', name: 'A letter', when: [], from: 'wake', end: true, lines: [
    ['edda', 'A letter from the company. They have shut the salt works and opened them again under a new name.'],
    ['mara', 'And the eleven ships?', 'stern'],
    ['edda', 'Bad weather, they say. I have sent the ledger to the court. The court says to wait until spring.', 'tired'],
    ['mara', 'Then in spring we go there, and we sit in the front row.', 'stern'],
  ] },

  // After a defeat
  { id: 'plan', name: 'The plan', when: ['all', 'broken'], lost: true, lines: [
    ['mara', 'Whose plan was that?', 'tired'],
    ['rook', 'Yours, Captain.'],
    ['mara', 'It was a bad one.', 'worried'],
    ['rook', 'I have seen worse. We are all sitting here.', 'glad'],
  ] },
  { id: 'pencil', name: 'In pencil', when: ['all', 'broken'], lost: true, lines: [
    ['juno', 'We lost.', 'worried'],
    ['edda', 'We did. I have written it down.'],
    ['juno', 'You write that down too?', 'surprised'],
    ['edda', 'In pencil.', 'glad'],
  ] },
  { id: 'after', name: 'What came after', when: ['first'], to: 'mara', lost: true, lines: [
    ['mara', 'What did you do when I was down?', 'tired'],
    ['rook', 'What you would have done, Captain.'],
    ['mara', 'And?'],
    ['rook', 'Then we were down as well.', 'worried'],
  ] },
  { id: 'night', name: 'One night', when: ['broken'], at: 'raking', lost: true, lines: [
    ['juno', 'Can the engine be mended?', 'worried'],
    ['rook', 'Everything can be mended.'],
    ['juno', 'That one too?', 'surprised'],
    ['rook', 'Give me one night.', 'tired'],
  ] },
  { id: 'half', name: 'The other half', when: ['out'], lost: true, lines: [
    ['rook', 'The lamp went out, and after that it all went very fast.', 'worried'],
    ['hessel', 'It always does. That is why one looks after them.', 'tired'],
    ['rook', 'And tomorrow?'],
    ['hessel', 'Tomorrow we light it again. That is the other half of the job.'],
  ] },
  { id: 'faster', name: 'More practice', when: ['sea'], lost: true, lines: [
    ['mara', 'The sea was faster.', 'tired'],
    ['juno', 'It has had more practice.'],
    ['mara', 'And next time?'],
    ['juno', 'Next time we do not wait for it.', 'glad'],
  ] },
] satisfies Talk[]).map((talk) => ({ ...talk, name: told(talk.name), lines: talk.lines.map(([who, text, ...rest]) => [who, told(text), ...rest]) }) as Talk);

/** The two who talk. */
export const speakers = ({ lines }: Pick<Talk, 'lines'>): CrewKind[] => [...new Set(lines.map(([who]) => who))];
const pairOf = (two: readonly (CrewKind | undefined)[]): string => [...two].sort().join('+');

const together = (bond: Bond = []): number => (typeof bond === 'number' ? bond : bond.length);
/** The same mission once more, for another star or a dare, is not another night. */
const closer = (bond: Bond = [], id: string): Bond => {
  const more = typeof bond === 'number' ? bond : bond.includes(id) ? bond : [...bond, id];
  return together(more) >= NIGHTS ? NIGHTS : typeof more === 'number' ? more + 1 : more;
};

/** What is more worth talking about comes first. */
const WEIGHT: Record<DeedKind, number> = { fell: 6, saved: 5, great: 4, line: 4, swim: 4, shove: 3, patch: 3, mishap: 3, cover: 3, lamp: 2, chests: 2, own: 1, whole: 1, sea: 6, broken: 6, first: 5, out: 5, all: 4 };
/** A place that nobody has been to before is worth more than an ordinary good deed, but it is nothing special. */
const PLACE = 3.5;

const fits = (talk: Talk, deed: Deed): boolean => {
  const two = speakers(talk);
  const is = (named: CrewKind | undefined, who: CrewKind | undefined): boolean => (named ? who === named : !who || two.includes(who));
  return talk.when.includes(deed.what) && (!talk.with || (deed.with !== undefined && talk.with.includes(deed.with))) && is(talk.by, deed.by) && is(talk.to, deed.to);
};

const talkById = (id: string | undefined): Talk | undefined => TALKS.find((talk) => talk.id === id);
const fresh = (): Fireside => ({ heard: [], bonds: {} });

interface Chosen {
  talk: Talk;
  weight: number;
}
/** The best there is to say about this, among people who were there. */
const choose = (campaign: Campaign, { fallen, units }: Battle, { heard, bonds }: Fireside, told: readonly Deed[], place: string | undefined, lost: boolean): Chosen | undefined => {
  const were = (who: CrewKind): boolean => campaign.crew[who] !== undefined && (fallen.includes(who) || units.some(({ kind }) => kind === who));
  const sat = (talk: Talk): number => heard.filter((id) => pairOf(speakers(talkById(id)!)) === pairOf(speakers(talk))).length;
  const open = TALKS.filter((talk) => !talk.end && (talk.lost ?? false) === lost && (!talk.at || talk.at === place) && !heard.includes(talk.id) && speakers(talk).every(were)
    && (!talk.from || campaign.stars[talk.from] !== undefined) && (!talk.till || campaign.stars[talk.till] === undefined)
    && (!talk.close || (sat(talk) > 0 && together(bonds[pairOf(speakers(talk))]) >= NIGHTS)));
  // Whoever carried somebody home, or sat with them, was still standing in the end.
  const about = (talk: Talk): Deed[] => told.filter((deed) => fits(talk, deed) && (deed.what !== 'fell' || speakers(talk).every((who) => who === deed.to || !fallen.includes(who))));
  const weigh = (talk: Talk, weight: number): number => weight * 10 + (talk.close || (talk.at && talk.lost) ? 5 : 0) - Math.min(4, sat(talk));
  return open.map((talk) => ({ talk, weight: Math.max(talk.when.length === 0 ? PLACE : 0, ...about(talk).map(({ what }) => WEIGHT[what])) })).filter(({ weight }) => weight > 0)
    .sort((one, two) => weigh(two.talk, two.weight) - weigh(one.talk, one.weight))[0];
};

/**
 * After a mission that was won: who sits down by the fire, if there is anything to say. What nobody listened to last
 * time may come up again some day. Only whoever has just won the same mission and tried again at once finds the two still
 * sitting there, unless something greater has happened since.
 */
export const gather = (campaign: Campaign, { id }: Pick<Mission, 'id'>, battle: Battle, first = true): Campaign => {
  const { waits, of, rests, lost, ...fire } = campaign.fire ?? fresh();
  const done = battle.deeds?.done ?? [];
  const bonds = { ...fire.bonds };
  for (const pair of new Set(done.filter(({ by, to }) => by && to).map(({ by, to }) => pairOf([by, to])))) bonds[pair] = closer(bonds[pair], id);
  const best = choose(campaign, battle, { ...fire, bonds }, done.filter(({ what }) => !rests || WEIGHT[what] >= SPECIAL), rests || !first ? undefined : id, false);
  const old = of === id ? talkById(waits) : undefined;
  const stays = old && !old.lost && (best?.weight ?? 0) <= Math.max(PLACE, ...old.when.map((what) => WEIGHT[what]));
  const next = stays ? old : best?.talk;
  // Whoever has won there needs no comfort any more.
  const defeats = lost?.filter((one) => one !== id) ?? [];
  return { ...campaign, fire: { ...fire, ...(next ? { waits: next.id, of: id } : {}), ...(defeats.length > 0 ? { lost: defeats } : {}), bonds } };
};

/** After a mission that was lost. The first defeat there is worth a talk even if the last evening ended with one, but not if that one was about a defeat too. */
export const mourn = (campaign: Campaign, { id }: Pick<Mission, 'id'>, battle: Battle): Campaign => {
  const { waits, of, ...fire } = campaign.fire ?? fresh();
  if (campaign.stars[id] !== undefined || fire.lost?.includes(id)) return campaign;
  const again = fire.rests && talkById(fire.heard.at(-1))?.lost;
  const best = again ? undefined : choose(campaign, battle, fire, battle.deeds?.done ?? [], id, true);
  const talk = best ? { waits: best.talk.id, of: id } : { ...(waits ? { waits } : {}), ...(of ? { of } : {}) };
  return { ...campaign, fire: { ...fire, ...talk, lost: [...(fire.lost ?? []), id] } };
};

/** The talk that can be heard now. */
export const waiting = ({ fire, stars }: Campaign): Talk | undefined => TALKS.find(({ id, end, from }) => end && stars[from!] !== undefined && !fire?.heard.includes(id)) ?? talkById(fire?.waits);

/** Somebody has sat down with them. */
export const listen = (campaign: Campaign): Campaign => {
  const talk = waiting(campaign);
  if (!talk) return campaign;
  // Whatever else waited still does.
  if (talk.end) return { ...campaign, fire: { ...(campaign.fire ?? fresh()), heard: [...(campaign.fire?.heard ?? []), talk.id] } };
  const { waits: _, of: __, ...fire } = campaign.fire!;
  return { ...campaign, fire: { ...fire, heard: [...fire.heard, talk.id], rests: true } };
};

export const heard = ({ fire }: Campaign): Talk[] => (fire?.heard ?? []).flatMap((id) => talkById(id) ?? []);

/** Two letters for a talk. A test sees to it that no two talks have the same ones. */
export const letters = (id: string): string => ([...id].reduce((sum, letter) => (sum * 37 + letter.charCodeAt(0)) % 1296, 0)).toString(36).padStart(2, '0');
/** The same in less room, for the line of text in which a game travels. */
export const packed = ({ heard, ...fire }: Fireside): Omit<Fireside, 'heard'> & { heard: string } => ({ ...fire, heard: heard.map(letters).join('') });

/** Out of a saved game, which can be old, packed or damaged. */
export const readFire = (value: unknown): Fireside | undefined => {
  if (typeof value !== 'object' || value === null) return undefined;
  const { waits, of, heard: told, rests, bonds, lost } = value as Partial<Record<keyof Fireside, unknown>>;
  const known = (id: unknown): id is string => typeof id === 'string' && talkById(id) !== undefined;
  const ids = typeof told === 'string' ? (told.match(/../g) ?? []).map((two) => TALKS.find(({ id }) => letters(id) === two)?.id) : Array.isArray(told) ? told : [];
  const list = [...new Set(ids.filter(known))];
  const nights = (bond: unknown): Bond | undefined => (Number.isInteger(bond) && (bond as number) > 0 ? Math.min(NIGHTS, bond as number) : Array.isArray(bond) ? bond.filter(isName).slice(0, NIGHTS) : undefined);
  return {
    ...(known(waits) && !list.includes(waits) ? { waits, ...(isName(of) ? { of } : {}) } : {}), heard: list, ...(rests === true ? { rests } : {}),
    ...(Array.isArray(lost) ? { lost: [...new Set(lost.filter(isName))].slice(0, 200) } : {}),
    bonds: Object.fromEntries(Object.entries(typeof bonds === 'object' && bonds !== null ? bonds : {}).flatMap(([pair, bond]) => { const good = nights(bond); return good === undefined || !isName(pair) ? [] : [[pair, good]]; })),
  };
};
