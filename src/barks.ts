import { CREW, type CrewKind } from './game/kinds';
import type { Battle, Command, Event, Unit } from './game/state';

/** Short remarks of the crew during a battle, in a balloon. Rare, never needed, and none comes back before the others have been heard. */

export type Moment = 'drown' | 'many' | 'heap' | 'chest' | 'lamp' | 'own' | 'hurt' | 'fell' | 'leave';

export const LINES: Record<CrewKind, Partial<Record<Moment, readonly string[]>>> = {
  mara: {
    drown: ['Back where you came from.', 'Man overboard. Not ours.'],
    many: ['Two with one swing. Log that.', 'That is how you clear a deck.'],
    heap: ['Clear the deck. All of it.'],
    chest: ['Salvage. That is the job.', 'Whoever packed this, thank you.'],
    lamp: ['Now we can see them.', 'Better. Keep it burning.'],
    own: ['They do our work for us.', 'Let them. Nobody interrupt.'],
    hurt: ['I have had worse from a winch.', 'Still standing. Carry on.'],
    fell: ['We carry everybody home. Everybody.', 'Nobody stays out here. Nobody.', 'I have you. Hold on.'],
    leave: ['Let them go. We are done here.', 'Hold your fire. They are leaving.'],
  },
  rook: {
    drown: ['Mind the edge.', 'It never learned to swim.'],
    many: ['Buy one, get one.', 'Ha! They fell like fence posts.'],
    heap: ['Cheaper by the dozen.'],
    chest: ['Ha! Somebody packed for me.', 'Good hinges. Shame about the owner.'],
    lamp: ['Good wiring, that.', 'There. Like new. Nearly.'],
    own: ['Go on, sort it out among yourselves.', 'I would pay to see that again.'],
    hurt: ['That was my good coat.', 'All right. Now I am awake.'],
    fell: ['No. No, no, no.', 'I can mend this. I mend things.', 'Hold on. I am coming.'],
    leave: ['Shift is over. Off they go.', 'Go on, then. Mind the step.'],
  },
  juno: {
    drown: ['Mind the step!', 'It is lovely once you are in.'],
    many: ['Did you see that? Did anybody see that?', 'Two! I am telling everyone.'],
    heap: ['I ran out of fingers!'],
    chest: ['Finders keepers!', 'Please be biscuits.'],
    lamp: ['Hello, light. I missed you.', 'Much better. Uglier, but better.'],
    own: ['Oh, that looked rude.', 'Was that on purpose?'],
    hurt: ['Ow! I need that arm!', 'That is going to be a story.'],
    fell: ['Get up. Please get up.', 'This is not funny. Get up.', 'No, no. We go home together.'],
    leave: ['They are going home. Look.', 'Bye! No hard feelings!'],
  },
  hessel: {
    drown: ['The sea can have it back.', 'Down you go. Mind the crabs.'],
    many: ['And that was with my bad knee.', 'I was aiming at one of them.'],
    heap: ['All I did was sneeze.'],
    chest: ['I wondered where I had put that.', 'Ninety years of cupboards, and still.'],
    lamp: ['Eleven seconds. Steady, now.', 'One lit lamp is worth ten brave men.'],
    own: ['No manners at all.', 'In my day they took turns.'],
    hurt: ['I am too old for this.', 'My mother hit harder.'],
    fell: ['Not one more. Not on my watch.', 'It should have been me.', 'Lie still. I am right here.'],
    leave: ['Nobody left to nurse. Let them be.', 'Good night to you too.'],
  },
  edda: {
    drown: ['One less on the books.', 'No refunds.'],
    many: ['Two. I count everything twice.', 'A discount for quantity.'],
    heap: ['I shall need another page.'],
    chest: ['That one was paid for in March.', 'I will need a signature for this.'],
    lamp: ['And who pays for the oil?', 'There. Now I can read the prices.'],
    own: ['That is what I call good service.', 'I shall not stand in their way.'],
    hurt: ['I shall want that in writing.', "That goes on somebody's bill."],
    fell: ['That one I am not writing down.', 'No. We did not agree to this.', 'I have carried heavier. Come.'],
    leave: ['They have no patients left. Let them go.', 'Account closed. Go home, dears.'],
  },
  tam: { hurt: ['I lost count!'], own: ['Do that again!'], lamp: ['Four hundred and nine!'] },
};

export interface Remark {
  id: number;
  text: string;
  /** The place among the events after which it is said. */
  at: number;
}

/** What may be joked about, and who chooses. */
interface Mood {
  /** Somebody of the crew will fall if nothing is done: this is no time for jokes. */
  grave?: boolean;
  /** A number from 0 to below 1. */
  chance?: () => number;
}

/**
 * What somebody says about what has just happened, if there is anything to say. Whatever is said is remembered.
 * When everything that fits has been heard, people are silent once and then begin again.
 */
export const remark = (before: Battle, command: Command, events: readonly Event[], after: Battle, said: Set<string>, { grave = false, chance = Math.random }: Mood = {}): Remark | null => {
  const parting = events.findIndex(({ t }) => t === 'leave');
  if (after.result !== 'playing' && (after.result === 'lost' || parting < 0)) return null;
  const crew = after.units.filter(({ side }) => side === 'crew');
  const was = (id: number) => before.units.find((unit) => unit.id === id);
  const dead = events.flatMap((event, i) => (event.t === 'die' ? [{ ...event, i, unit: was(event.id) }] : []));
  const foes = dead.filter(({ unit }) => unit?.side === 'foe');
  const say = (moment: Moment, who: readonly Unit[], at = events.length - 1): Remark | null => {
    const lines = who.flatMap(({ id, kind }) => (LINES[kind as CrewKind][moment] ?? []).map((text) => ({ id, text, at })));
    const fresh = lines.filter(({ text }) => !said.has(text));
    const words = fresh[Math.floor(chance() * fresh.length)];
    // For a friend there are always words, also the same ones.
    if (!words && moment === 'fell') return lines[Math.floor(chance() * lines.length)] ?? null;
    if (words) said.add(words.text);
    else for (const { text } of lines) said.delete(text);
    return words ?? null;
  };
  const friend = dead.find(({ unit }) => unit?.side === 'crew' && unit.kind in CREW);
  if (friend) return say('fell', crew, friend.i);
  // While the first of them goes.
  if (parting >= 0) return say('leave', crew, parting);
  if (command.do === 'end') {
    if (grave) return null;
    // Whoever was hit hardest, if it was hard.
    const [hit] = crew.map((unit) => ({ unit, loss: (was(unit.id)?.hp ?? unit.hp) - unit.hp })).filter(({ loss }) => loss >= 3).sort((one, two) => two.loss - one.loss);
    if (hit) return say('hurt', [hit.unit], events.reduce((last, event, i) => (event.t === 'hurt' && event.id === hit.unit.id ? i : last), 0));
    // Only if another creature did it: not the fire of the crew, not the sea, and not one that blew itself up.
    const own = foes.find(({ i, id }) => {
      const cause = events.slice(0, i).reverse().find(({ t }) => ['attack', 'intents', 'marks', 'fire', 'terrain'].includes(t));
      return cause?.t === 'attack' && cause.id !== id;
    });
    return own ? say('own', crew, own.i) : null;
  }
  if (command.do === 'gift') return null;
  const own = crew.filter(({ id }) => id === command.id);
  // Some of those lines count to two.
  if (foes.length > 1) return say(foes.length > 2 ? 'heap' : 'many', own);
  if (foes.some(({ drowned }) => drowned)) return say('drown', own);
  // There are many chests, so only about every other one.
  if (events.some((event) => event.t === 'pickup')) return chance() < 0.5 ? say('chest', own) : null;
  return command.do === 'kindle' ? say('lamp', own) : null;
};
