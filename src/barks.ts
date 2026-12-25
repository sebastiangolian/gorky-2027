import { CREW, type CrewKind } from './game/kinds';
import type { Battle, Command, Event } from './game/state';

/** Short remarks of the crew during a battle, in a balloon. Rare, never needed, and never twice in the same battle. */

export type Moment = 'drown' | 'many' | 'chest' | 'lamp' | 'own' | 'hurt' | 'fell';

const LINES: Record<CrewKind, Partial<Record<Moment, readonly string[]>>> = {
  mara: {
    drown: ['Back where you came from.', 'Man overboard. Not ours.'],
    many: ['Two with one swing. Log that.'],
    chest: ['Salvage. That is the job.'],
    lamp: ['Now we can see them.'],
    own: ['They do our work for us.'],
    hurt: ['I have had worse from a winch.'],
    fell: ['We carry everybody home. Everybody.'],
  },
  rook: {
    drown: ['Mind the edge.', 'It never learned to swim.'],
    many: ['Buy one, get one.'],
    chest: ['Ha! Somebody packed for me.'],
    lamp: ['Good wiring, that.'],
    own: ['Go on, sort it out among yourselves.'],
    hurt: ['That was my good coat.'],
    fell: ['Hold on. I am coming.'],
  },
  juno: {
    drown: ['Mind the step!', 'It is lovely once you are in.'],
    many: ['Did you see that? Did anybody see that?'],
    chest: ['Finders keepers!'],
    lamp: ['Hello, light. I missed you.'],
    own: ['Oh, that looked rude.'],
    hurt: ['Ow! I need that arm!'],
    fell: ['Get up. Please get up.'],
  },
  hessel: {
    drown: ['The sea can have it back.'],
    many: ['And that was with my bad knee.'],
    chest: ['I wondered where I had put that.'],
    lamp: ['Eleven seconds. Steady, now.'],
    own: ['No manners at all.'],
    hurt: ['I am too old for this.'],
    fell: ['Not one more. Not on my watch.'],
  },
  edda: {
    drown: ['One less on the books.'],
    many: ['Two. I count everything twice.'],
    chest: ['That one was paid for in March.'],
    lamp: ['And who pays for the oil?'],
    own: ['That is what I call good service.'],
    hurt: ['I shall want that in writing.'],
    fell: ['Up you get, dear. We are not closed.'],
  },
  tam: { hurt: ['I lost count!'], own: ['Do that again!'], lamp: ['Four hundred and nine!'] },
};

export interface Remark {
  id: number;
  text: string;
}

/** What somebody says about what has just happened, if there is anything to say. */
export const remark = (before: Battle, command: Command, events: readonly Event[], after: Battle, said: ReadonlySet<string>): Remark | null => {
  if (after.result !== 'playing') return null;
  const crew = after.units.filter(({ side }) => side === 'crew');
  const was = (id: number) => before.units.find((unit) => unit.id === id);
  const dead = events.flatMap((event) => (event.t === 'die' ? [{ ...event, unit: was(event.id) }] : []));
  const foes = dead.filter(({ unit }) => unit?.side === 'foe');
  const say = (moment: Moment, who = crew): Remark | null => {
    for (const { id, kind } of who) {
      const text = LINES[kind as CrewKind][moment]?.find((line) => !said.has(line));
      if (text) return { id, text };
    }
    return null;
  };
  if (command.do === 'end') {
    if (dead.some(({ unit }) => unit?.side === 'crew' && unit.kind in CREW)) return say('fell');
    // Whoever was hit hardest, if it was hard.
    const hit = crew.map((unit) => ({ unit, loss: (was(unit.id)?.hp ?? unit.hp) - unit.hp })).filter(({ loss }) => loss >= 3).sort((one, two) => two.loss - one.loss);
    return say('hurt', hit.slice(0, 1).map(({ unit }) => unit)) ?? (foes.length > 0 ? say('own') : null);
  }
  if (command.do === 'gift') return null;
  const own = crew.filter(({ id }) => id === command.id);
  if (foes.length > 1) return say('many', own);
  if (foes.some(({ drowned }) => drowned)) return say('drown', own);
  if (events.some((event) => event.t === 'pickup')) return say('chest', own);
  return command.do === 'kindle' ? say('lamp', own) : null;
};
