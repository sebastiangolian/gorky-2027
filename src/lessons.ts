import { language, listed, many, plural, small, t, type Phrase } from './core/lang';
import { same, spread, type Cell } from './core/grid';
import { ATTACKS, type Attack, type AttackId } from './game/attacks';
import { blowsOn, type Blow, type Fall } from './game/falls';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind, type WardKind } from './game/kinds';
import { at, blockAt, cellOf, covered, attackOf, floods, goalLamps, isLit, reachable, lampsBy, lightOf, shining, struck, targets, terrain, wardOf } from './game/board';
import { lotAt } from './barrels';
import { floodIn, floodRow, growth, heelIn, isMeek, nightfall, rougher, run } from './game/battle';
import { isQuiet } from './game/gifts';
import { helpAt } from './game/helps';
import type { Battle, Cause, Command, Event, Terrain, Unit } from './game/state';
import { lands, shoveInto } from './shove';

/** Short explanations. Each is shown once, at the moment when the thing it explains is on the board. */

export interface Lesson {
  id: string;
  /** In English. */
  text: Phrase;
  /** What stands for the {names} in it. */
  parts?: (b: Battle) => Record<string, string>;
  /** Not everybody can do what it is about. These can, now. It stays until somebody has, or until it is not true any more, and says who. */
  by?: (b: Battle) => readonly Unit[];
  /** Somebody has just done it. */
  followed?: (b: Battle, events: readonly Event[]) => boolean;
  /** It cannot wait: somebody or something is about to be lost. */
  urgent?: true;
  /** The creature it is about. An arrow points at it, so that nobody has to guess. */
  who?: (b: Battle) => Unit | undefined;
  /** `helps`: there is a button that shows one good move, and whoever sits here may want it by now. `crossed`: there is a red cross on the board now. */
  when: (b: Battle, scene: { threatened: boolean; canRewind: boolean; helps?: boolean; crossed?: boolean; unpaid?: boolean }) => boolean;
}

const dangerous = (b: Battle): Cell[] =>
  b.units.flatMap((foe) => foe.intents.flatMap((intent) => {
    const attack = attackOf(foe, intent.attack);
    return struck(attack, covered(b, foe, attack, intent.aim));
  }));

/** Who can still do that in this turn: with an attack like this, and at least one use of it left. */
const able = (b: Battle, like: (attack: Attack) => boolean): Unit[] =>
  b.units.filter((unit) => unit.side === 'crew' && !unit.acted && unit.attacks.some((id) => unit.charges[id] !== 0 && like(attackOf(unit, id))));
const canDo = (b: Battle, like: (attack: Attack) => boolean): boolean => able(b, like).length > 0;

/** When a battle begins or goes on: where the lamps are what one has come for, it is worth saying once in every battle that one is about to go out. */
export const renew = (b: Battle, learned: string[]): void => {
  if (b.goal.kind === 'lamps' && learned.includes('lampout')) learned.splice(learned.indexOf('lampout'), 1);
};

/** All of an explanation, as it stands on the panel: also who can do it, if not everybody can. */
export const lessonText = ({ text, parts, by }: Lesson, b: Battle): string => {
  const names = by?.(b).map(({ kind }) => CREW[kind as CrewKind].name) ?? [];
  return `${t(text, parts?.(b))}${names.length === 0 ? '' : ` ${t(names.length > 1 ? '{names} can do it.|several' : '{names} can do it.', { names: listed(names) })}`}`;
};

/** Whom the tilting deck itself throws into the sea: not a blow before it, and not the sea that rises after it. */
const tipped = (events: readonly Event[]): number[] => {
  const tilt = events.findIndex(({ t }) => t === 'heel');
  const rises = events.findIndex(floods);
  return tilt < 0 ? [] : events.slice(tilt, rises < tilt ? undefined : rises).flatMap((event) => (event.t === 'splash' ? [event.id] : []));
};

export const LESSONS: readonly Lesson[] = [
  { id: 'walk', text: 'Everybody can walk once and strike once in a turn. Tap a blue cell to walk. Then tap a creature to see what a blow would do, and again to do it.', when: () => true },
  { id: 'grim', text: 'On a grim night whoever has acted can only walk 1 more cell. Think first, then strike.', when: (b) => b.grim && b.units.some((unit) => unit.side === 'crew' && !unit.moved) },
  { id: 'red', urgent: true, text: 'Red cells are hit when you end the turn. The white number is the health that person would lose. Step away, or push the creature.', when: (_, { threatened }) => threatened },
  // Not before somebody is chosen who has one on the board: about a sign that nobody sees there is nothing to say.
  { id: 'cross', text: 'The red cross on a blue cell: a Gaff goes after this person, and a Gaff still hits them there. On a blue cell without one no Gaff does.', when: (_, { crossed: on }) => on === true },
  { id: 'idea', text: 'Not sure what to do? Tap the light bulb, and somebody shows you one good move. Once a turn.', when: (_, { helps }) => helps === true },
  { id: 'crate', text: 'Walk onto the blue chest to open it. It holds salvage for the camp, and leaving none closed earns a star.', when: (b, { unpaid }) => !unpaid && b.goal.kind !== 'gather' && b.props.some(({ kind }) => kind === 'crate') && b.units.some((unit) => unit.side === 'crew' && !unit.moved) },
  { id: 'dark', text: 'Creatures marked ½ stand in the dark and take half damage. Lamps, flares, fire and your own lanterns light the cells around them.', when: (b) => { const light = lightOf(b); return b.units.some((unit) => unit.side === 'foe' && !isLit(b, unit, light)); } },
  { id: 'ring', text: 'Something comes up at a purple ring when the turn ends. Stand on it to keep it down, at the cost of 1 health.', when: (b) => b.marks.some((mark) => terrain(b, mark) !== 'water') },
  { id: 'sea', text: 'The creature the arrow points at stands next to the water. Push or drag it in, and it drowns.', who: (b) => shoveInto(b, 'water')?.foe, by: (b) => shoveInto(b, 'water')?.by ?? [], followed: (b, events) => b.units.some(({ side, id }) => side === 'foe' && lands(b, events, id, 'water')), when: (b) => shoveInto(b, 'water') !== null },
  // Where somebody has brought it, they have said so.
  { id: 'raft', text: 'A raft carries people. No creature walks onto it. Push or drag one onto it, and both go down.', when: (b) => b.terrain.some((kind, i) => kind === 'raft' && !helpAt(b, cellOf(b, i))) },
  { id: 'back', text: 'The arrow undoes a step. The clock at the top takes back a whole turn, but only as often as its number says.', when: (_, { canRewind }) => canRewind },
  { id: 'lampout', urgent: true, text: 'A lamp stands on a red cell. It will go out, unless you stop the creature that aims at it.', when: (b) => dangerous(b).some((cell) => { const prop = blockAt(b, cell); return prop?.kind === 'lamp' && prop.lit; }) },
  { id: 'ward', urgent: true, text: '{name} stands on a red cell and cannot step aside. Push, drag or strike whoever aims at it.', parts: (b) => ({ name: WARDS[wardOf(b)!.kind].name }), when: (b) => { const ward = wardOf(b); return ward !== undefined && dangerous(b).some((cell) => at(b, cell) === at(b, ward)); } },
  { id: 'lamp', text: 'Tap a dark lamp next to you, not diagonally, to light it. That counts as the strike of this turn.', when: (b) => b.units.some((unit) => unit.side === 'crew' && !unit.acted && lampsBy(b, unit).length > 0) },
  { id: 'barrel', text: 'Red barrels blow up when they are hit, with everything around them.', when: (b) => b.props.some(({ kind }) => kind === 'barrel') },
  { id: 'spikes', text: 'Salt spikes: 2 damage to whatever is pushed onto them, such as the creature the arrow points at.', who: (b) => shoveInto(b, 'spikes')?.foe, by: (b) => shoveInto(b, 'spikes')?.by ?? [], followed: (b, events) => b.units.some(({ side, id }) => side === 'foe' && lands(b, events, id, 'spikes')), when: (b) => shoveInto(b, 'spikes') !== null },
  // Said together with the attack itself, see play.ts.
  { id: 'uses', text: 'The number in the corner says how many uses are left in this mission.', when: () => false },
  // Said with the reason why nobody gets to a creature, the first time that its frames are on the board, see play.ts.
  { id: 'corners', text: 'Pale frames: where it can walk.', when: () => false },
  { id: 'tide', urgent: true, text: 'The tide comes in. The row with waves goes under water next, with every creature on it. Walk up in time.', when: (b) => b.goal.kind === 'watch' && floodIn(b) <= 1 },
  { id: 'alone', urgent: true, text: 'Only one person is left. From now on the sea takes a row at the end of every turn.', when: (b) => b.goal.kind === 'watch' && b.turn > (b.flood ?? Infinity) && floodRow(b) !== null && b.units.filter(({ side }) => side === 'crew').length === 1 },
  { id: 'ship', urgent: true, text: 'The little ship at the top says in how many turns the deck tilts, and to which side. Then everybody slides. Tap it to read more.', when: (b) => b.goal.kind === 'watch' && b.heel !== undefined && heelIn(b).turns > 0 },
  { id: 'heel', urgent: true, text: 'First the creatures strike, then the deck tilts. Everybody slides one cell, and whatever is round rolls on. The arrows show where to.', when: (b) => heelIn(b).turns === 0 },
  { id: 'overboard', urgent: true, text: 'The deck will throw somebody into the sea, where the rail is missing. Whoever falls in loses 2 health and climbs back. Whoever can brace against something on the downhill side does not slide.', when: (b) => b.heel !== undefined && heelIn(b).turns === 0 && b.turn > (b.heel?.every ?? 0) && tipped(run(b, { do: 'end' }).events).some((id) => b.units.some((unit) => unit.id === id && unit.side === 'crew')) },
  { id: 'brace', text: 'Whoever can brace against something on the downhill side does not slide when the deck tilts: a wall, cargo under a net, a lamp or somebody who stays put.', when: (b) => b.heel !== undefined && heelIn(b).turns === 0 && b.turn > (b.heel?.every ?? 0) },
  { id: 'together', urgent: true, text: 'Wait here for the others. You win when everybody stands in the marked cells at the same time.', when: (b) => { const crew = b.units.filter(({ side }) => side === 'crew'); return b.goal.kind === 'exit' && crew.length > 1 && crew.some((unit) => terrain(b, unit) === 'exit'); } },
  { id: 'held', urgent: true, text: 'An Eel has got hold of somebody. They cannot walk, but they can strike. Kill it or push it away, and they are free at once.', when: (b) => b.units.some(({ held }) => held !== undefined) },
  { id: 'brine', text: 'Green brine carries the arc welder to everyone in the pool, friends too.', when: (b) => canDo(b, ({ shock }) => shock === true) && b.units.some((unit) => unit.side === 'foe' && b.terrain[at(b, unit)] === 'brine') },
];

/** The creatures that go after this person, wherever they walk. */
export const huntersOf = (b: Battle, prey: Unit): Unit[] => b.units.filter((foe) => foe.intents.some(({ aim }) => 'who' in aim && aim.who === prey.id));

/**
 * Of these cells, the ones where a creature that goes after this person would still hit them, or the quill of any other Gaff. They walk there and the turn ends: what
 * stands in the way now may be gone by the time it strikes, and the creature may not get that far.
 */
export const hunted = (b: Battle, prey: Unit, cells: readonly Cell[]): Cell[] => {
  const hunters = new Set(huntersOf(b, prey).map(({ id }) => id));
  if (hunters.size === 0) return [];
  return cells.filter(({ x, y }) => {
    const { battle: there } = run(b, { do: 'move', id: prey.id, to: { x, y } });
    if (there.result !== 'playing') return false;
    let who: number | null = null;
    let quill = false;
    return nightfall(there).events.some((event) => {
      if (event.t === 'attack') [who, quill] = [event.id, event.attack === 'quill'];
      else if (event.t === 'intents' || event.t === 'heel') [who, quill] = [null, false];
      return event.t === 'hurt' && event.id === prey.id && who !== null && (quill || hunters.has(who));
    });
  });
};

/** What the red cross on a cell means, for whoever taps one where nobody can be sent. Somebody who is hunted could still walk there. */
export const crossed = (b: Battle, cell: Cell): { title: string; text: string } | null => {
  for (const prey of b.units) {
    if (prey.side !== 'crew' || prey.moved || huntersOf(b, prey).length === 0 || !reachable(b, prey).some((to) => to.path.length > 0 && same(to, cell)) || hunted(b, prey, [cell]).length === 0) continue;
    return { title: t('Red cross.'), text: crossText(b, prey) };
  }
  return null;
};
export const crossText = (b: Battle, prey: Unit): string => t('{name} cannot hide here: the {foe} still hits.', { name: CREW[prey.kind as CrewKind].name, foe: FOES[huntersOf(b, prey)[0]!.kind as FoeKind].name });

/** Every cell that an explosion among these events reaches. */
export const blasts = (b: Battle, events: readonly Event[]): number[] => [...new Set(events.flatMap((event) => (event.t === 'boom' ? cellsAround(b, event.at) : [])))];
const cellsAround = (b: Battle, centre: Cell): number[] =>
  b.terrain.flatMap((kind, i) => (kind !== 'wall' && spread(cellOf(b, i), centre) <= 2 ? [i] : []));

/** Where the creatures' attacks land and what they pass on the way, as the turn will really go: one attack can clear the way for the next one. */
export const redCells = (b: Battle, events: readonly Event[], only: number | null = null): { danger: Set<number>; path: Set<number> } => {
  const attacks = events.filter((event) => event.t === 'attack' && (only === null || only === event.id)) as Extract<Event, { t: 'attack' }>[];
  const danger = new Set(attacks.flatMap(({ hits }) => hits.map((cell) => at(b, cell))));
  // Whatever blows up on the way hits everything around it, also cells where nobody stands yet.
  if (only === null) for (const cell of blasts(b, events)) danger.add(cell);
  const path = new Set(attacks.flatMap(({ cells }) => cells.map((cell) => at(b, cell))).filter((cell) => !danger.has(cell)));
  return { danger, path };
};

/** Where the blows land that cost this person health: all of such a blow, and all of an explosion. */
export const aboutThem = (b: Battle, events: readonly Event[], { id }: Unit): Set<number> => {
  const found = new Set<number>();
  let blow: readonly Cell[] = [];
  let blast: number[] = [];
  for (const event of events) {
    if (event.t === 'attack') [blow, blast] = [event.hits, []];
    else if (event.t === 'boom') blast = [...blast, ...cellsAround(b, event.at)];
    else if (event.t === 'heel' || event.t === 'marks') [blow, blast] = [[], []];
    else if (event.t === 'hurt' && event.id === id) for (const cell of event.cause === 'explosion' ? blast : blow.map((one) => at(b, one))) found.add(cell);
  }
  return found;
};

/** What else than an attack costs health. */
const CAUSES: Record<Cause, string> = { fire: t('fire'), ring: t('ring'), explosion: t('explosion'), water: t('water'), sea: t('sea'), spikes: t('spikes'), crystal: t('crystal'), crash: t('knocked into something'), roll: FOES.ballast.name };

/** Everything that costs somebody health, in words. With the names of the creatures, or else with those of their attacks. */
const worded = (blows: readonly Blow[], creatures: boolean): { what: string; amount: number }[] =>
  blows.map(({ amount, by, with: attack, cause }) => ({ amount, what: cause ? CAUSES[cause] : creatures && by !== undefined && by in FOES ? FOES[by as FoeKind].name : attack ? ATTACKS[attack].name : '' }));
const summed = (parts: readonly { what: string; amount: number }[]): string => parts.map(({ what, amount }) => `${what} ${amount}`.trim()).join(', ');

/** What the health somebody is about to lose is made of: "Breaker 2, Surge 2, crash 1". */
export const reasons = (b: Battle, events: readonly Event[], id: number): string => summed(worded(blowsOn(b, events, id), false));

/** The same afterwards, in words that need no board beside them: "Shuck, 5 damage", or "5 damage (Shuck 2, Drudge 3)". */
const cause = (parts: readonly { what: string; amount: number }[]): string => {
  const damage = many(parts.reduce((sum, { amount }) => sum + amount, 0), '{n} damage', '{n} damage');
  return parts.length === 0 ? '' : parts.length > 1 ? `${damage} (${summed(parts)})` : [parts[0]!.what, damage].filter(Boolean).join(', ');
};

/**
 * Whom the rising sea throws, and every push and bump that moves somebody for good. Whoever is pushed into the
 * water is hauled out again on the last dry cell, so neither of these two steps counts; the sea may still take them from there.
 */
export const carried = (events: readonly Event[]): { swept: Set<number>; moves: Extract<Event, { t: 'push' | 'bump' }>[] } => {
  const found = events.findIndex(floods);
  const rises = found < 0 ? events.length : found;
  const wet = (part: readonly Event[]): Set<number> => new Set(part.flatMap((event) => (event.t === 'splash' ? [event.id] : [])));
  const there = new Set(events.flatMap((event, i) => (event.t === 'splash' && i < rises ? [i - 1, i + 1].filter((n) => (events[n] as { id?: number } | undefined)?.id === event.id) : [])));
  return {
    swept: wet(events.slice(rises)),
    moves: events.flatMap((event, i) => ((event.t === 'push' || event.t === 'bump') && !there.has(i) ? [event] : [])),
  };
};

/** Creatures whose attacks will hit nothing: nobody stands there any more. */
export const idle = (b: Battle, events: readonly Event[]): Set<number> => {
  const found = new Set(b.units.filter(({ intents }) => intents.length > 0).map(({ id }) => id));
  let who: number | null = null;
  for (const event of events) {
    if (event.t === 'attack') who = event.id;
    // After the attacks come the fire, the sea and the rings.
    else if (['intents', 'marks', 'phase', 'heel'].includes(event.t)) who = null;
    else if (event.t === 'fire' && who === null) break;
    // Whoever blows up falls also when nobody is near, and that was all.
    else if (event.t === 'die' && event.id === who) who = null;
    // Whoever charges walks, also past nobody.
    else if (who !== null && !['light', 'flash', 'terrain', 'fire', 'move'].includes(event.t)) found.delete(who);
  }
  return found;
};

/** Does an attack do nothing at all? One that lights or burns the ground is never in vain. */
export const inVain = (b: Battle, command: Command): boolean => {
  if (command.do !== 'attack') return false;
  const unit = b.units.find(({ id }) => id === command.id);
  if (!unit || attackOf(unit, command.attack).light) return false;
  return run(b, command).events.every(({ t }) => t === 'attack' || t === 'light' || t === 'end');
};

/**
 * What these events do to somebody's health. For the crew what they lose and what they get back are told apart: whoever is thrown onto
 * bandages is hit all the same, and the bandages are gone.
 */
export const toll = (unit: Unit, later: Unit | undefined, events: readonly Event[]): { loss: number; heal: number } => {
  const change = (later?.hp ?? 0) - unit.hp;
  const heal = unit.side === 'crew' && later ? events.reduce((sum, event) => sum + (event.t === 'heal' && event.id === unit.id ? event.amount : 0), 0) : Math.max(0, change);
  return { loss: Math.max(0, heal - change), heal };
};

/** What costs somebody health at the end of one turn and not at the end of another, in words: "pinch, sea". */
export const fresh = (b: Battle, events: readonly Event[], other: Battle, others: readonly Event[], id: number): string => {
  const old = worded(blowsOn(b, events, id), false).sort((one, two) => one.amount - two.amount);
  const now = worded(blowsOn(other, others, id), false);
  // The last blow takes no more than what is left, so the same one may cost less than before: that is nothing new. The biggest choose first.
  const known = new Set([...now].sort((one, two) => two.amount - one.amount).filter(({ what, amount }) => {
    const i = old.findIndex((one) => one.what === what && one.amount >= amount);
    if (i >= 0) old.splice(i, 1);
    return i >= 0;
  }));
  return [...new Set(now.filter((one) => !known.has(one)).map(({ what }) => small(what)))].filter(Boolean).join(', ');
};

/** What there is to say when the creatures that are left go by themselves. While something still strikes this turn, that would be no comfort but a lie. */
export const parting = (b: Battle, events: readonly Event[], after: Battle): string | null => {
  if (!events.some(({ t: what }) => what === 'leave') || b.units.some(({ side, kind }) => side === 'foe' && !isMeek(kind as FoeKind))) return null;
  return after.result === 'won' ? t('Nobody is left that attacks. The others go into the water by themselves when the turn ends, and the mission is won.') : t('Nobody is left that attacks. The others go into the water by themselves when the turn ends.');
};

/** The sum of what is about to happen to somebody, in words. Nothing if the number on the board says it all, but that somebody will fall is always said. */
export const sumUp = ({ loss, heal, dies }: { loss: number; heal: number; dies: boolean }, what: string): string => {
  // Polish reads it as a sentence: "łupnięcie 3 i splunięcie 1".
  const each = what.split(', ');
  // The same blow twice is said once.
  const once = [...new Set(each)].map((one) => {
    const times = each.filter((other) => other === one).length;
    return times > 1 ? `${one} ×${times}` : one;
  });
  const all = language === 'pl' ? listed(once.map(small)) : once.join(', ');
  return [
    dies && what ? t('Will fall: {what}.', { what: all }) : !what.includes(',') ? '' : t('Would lose {n}: {what}.', { n: loss, what: all }),
    heal > 0 && loss > 0 ? t('Then gets {n} back.', { n: heal }) : '',
  ].filter(Boolean).join(' ');
};

/** How somebody fell, for the page after a lost battle. */
export interface Fate {
  kind: CrewKind;
  /** Nothing in a battle from an older version. */
  turn?: number;
  /** "Shuck, 5 damage", or nothing when it is not known. */
  how: string;
}

export const fates = ({ fallen, falls = [] }: Pick<Battle, 'fallen' | 'falls'>): Fate[] => [
  ...fallen.filter((kind) => !falls.some((fall) => fall.kind === kind)).map((kind) => ({ kind, how: '' })),
  ...falls.map(({ kind, turn, blows, sea }) => ({ kind, turn, how: cause(worded(blows, true)) || (sea ? t('the sea') : '') })),
];

/** Who of the crew the creatures' turn has just taken, and by what. */
export const fallNews = (falls: readonly Fall[]): string =>
  fates({ fallen: [], falls: [...falls] }).map(({ kind, how }) => (how ? t('{name} is down: {how}.', { name: CREW[kind].name, how }) : t('{name} is down.', { name: CREW[kind].name }))).join(' ');

/** What a tap on the little ship at the top says. On a board that lies on its side, its right is the top of the screen. */
export const aboutTilt = (b: Battle, sideways: boolean): { title: string; text: string } => {
  const { turns, dir } = heelIn(b);
  const side = tiltsTo(dir, sideways);
  return { title: turns === 0 ? t('After this turn the deck tilts {side}.', { side }) : many(turns, 'In 1 turn the deck tilts {side}.', 'In {n} turns the deck tilts {side}.', { side }), text: t('Everybody slides one cell that way, and overboard where the rail is missing. Whoever can brace against something on that side stays.') };
};
export const tiltsTo = (dir: 1 | 3, sideways: boolean): string => (sideways ? (dir === 1 ? t('towards the top') : t('towards the bottom')) : dir === 1 ? t('to the right') : t('to the left'));

/** What there is to say when the sea gets rougher, which it does more than once in a night. */
export const roughNews = (b: Battle): string | null => {
  const every = rougher(b);
  return every === null ? null : many(every, 'The sea gets rougher. From now on the deck tilts every turn.', 'The sea gets rougher. From now on the deck tilts every {n} turns.');
};

/** From the first turn on in which something stronger comes up, once for every step. In a quiet turn nothing does. */
export const growthNews = (b: Battle): string | null => {
  let last = b.turn - 1;
  while (isQuiet(last)) last -= 1;
  const [now, before] = [growth(b), growth({ ...b, turn: last })];
  if (isQuiet(b.turn) || now.hp === before.hp) return null;
  return now.damage > 0
    ? t('What comes up from now on is stronger than at first: +{hp} health, +{n} damage.', { hp: now.hp, n: now.damage })
    : t('What comes up from now on is stronger than at first: +{hp} health.', { hp: now.hp });
};

/** A great creature has so much of its health left that what it does in its second half is near. */
export const nearsHalf = ({ side, kind, hp, maxHp }: Unit): boolean => side === 'foe' && FOES[kind as FoeKind].later !== undefined && hp * 4 <= maxHp * 3;
/** In the first turn in which that is so, it is told what comes. `before` is how the turn before began. */
export const furyNews = (b: Battle, before: Battle | undefined): string | null => {
  const foe = b.units.find(nearsHalf);
  const was = foe && before?.units.find(({ id }) => id === foe.id);
  if (!foe || !was || nearsHalf(was)) return null;
  const { name, later } = FOES[foe.kind as FoeKind];
  return `${name}: ${small(later!)}`;
};

/**
 * The one person who has neither walked nor struck while the others were busy, if they could do some good without
 * using anything up and without anybody paying for it. Whoever keeps a ring shut or waits at the way out is not forgotten.
 */
export const forgotten = (b: Battle): Unit | null => {
  const crew = b.units.filter(({ side }) => side === 'crew');
  const [one, another] = crew.filter(({ moved, acted }) => !moved && !acted);
  if (!one || another || !crew.some(({ acted }) => acted)) return null;
  if (b.marks.some((mark) => same(mark, one)) || terrain(b, one) === 'exit') return null;
  const health = (now: Battle, side: Unit['side']): number => now.units.reduce((sum, unit) => sum + (unit.side === side ? unit.hp : 0), 0);
  /** What is left of the crew and of what they guard when the creatures have had their turn. */
  const left = (now: Battle): number => {
    const after = run(now, { do: 'end' }).battle;
    return health(after, 'crew') + (wardOf(after)?.hp ?? 0);
  };
  const usual = left(b);
  const fine = (now: Battle): boolean => health(now, 'crew') >= health(b, 'crew') && left(now) >= usual;
  const good = (there: Battle): boolean => {
    if (there.crates > b.crates && fine(there)) return true;
    const unit = there.units.find(({ id }) => id === one.id);
    if (!unit) return false;
    const lamps = there.goal.kind === 'lamps' ? goalLamps(there) : [];
    if (lampsBy(there, unit).some((lamp) => lamps.includes(lamp) && fine(run(there, { do: 'kindle', id: unit.id, lamp: lamp.id }).battle))) return true;
    return unit.attacks.filter((id) => attackOf(unit, id).damage > 0 && attackOf(unit, id).charges === undefined).some((attack) => targets(there, unit, attack).some(({ x, y }) => {
      const { battle } = run(there, { do: 'attack', id: unit.id, attack, at: { x, y } });
      return health(battle, 'foe') < health(there, 'foe') && fine(battle);
    }));
  };
  const places = reachable(b, one).filter(({ path }) => path.length > 0).map(({ x, y }) => run(b, { do: 'move', id: one.id, to: { x, y } }).battle);
  return [b, ...places].some(good) ? one : null;
};

/** Ground that is not like the rest: brine, fire, spikes, or a ring. */
export const isMarked = (b: Battle, cell: Cell): boolean => ['brine', 'spikes'].includes(terrain(b, cell)) || b.fire[at(b, cell)]! > 0 || b.marks.some((mark) => same(mark, cell));

/** The row that is drawn with waves: the sea takes it when this turn ends, or the next one. Whoever has worked the pump has the whole turn for it: no waves where nothing happens. */
export const waves = (b: Battle): number | null => (floodIn(b) <= (b.props.some(({ worked }) => worked === b.turn) ? 0 : 1) ? floodRow(b) : null);

/** What a tap on something that cannot be used right now says about it. What looks like cover also says whether it is. */
export const about = (b: Battle, cell: Cell, paid = true): { title: string; text: string } | null => {
  const said = described(b, cell, paid);
  if (!said) return null;
  // Lobs and beams go past everything. This is about what is shot along a line.
  const block = blockAt(b, cell)?.kind;
  const shut = plugged(b, cell) ? t('It keeps the ring shut: nothing comes up here.') : '';
  // Beside the name of the creature that puts it out, it would sound as if that one did.
  const spared = block === 'lamp' && !doom(b, blockAt(b, cell)!.id);
  const cover = spared || block === 'barrel' || block === 'pump' ? t('It stops shots.') : !block && terrain(b, cell) === 'rubble' ? t('Shots go over it.') : '';
  return cover || shut ? { title: said.title, text: [said.text, cover, shut].filter(Boolean).join(' ') } : said;
};
/** Something stands on a ring and will still stand there when the turn ends, so nothing comes up. */
export const plugged = (b: Battle, cell: Cell): boolean =>
  b.result === 'playing' && blockAt(b, cell) !== undefined && b.marks.some((mark) => same(mark, cell)) && !nightfall(b).events.some((event) => event.t === 'emerge' && same(event.unit, cell));
const described = (b: Battle, cell: Cell, paid: boolean): { title: string; text: string } | null => {
  const mark = plugged(b, cell) ? undefined : b.marks.find((one) => one.x === cell.x && one.y === cell.y);
  if (mark && terrain(b, mark) === 'water') return { title: t('Purple ring.'), text: t('When the turn ends, this comes up here: {name}. Nobody can stand on the water to keep it down.', { name: FOES[mark.foe].name }) };
  // The sea is there first, and only what swims comes up through it.
  if (mark && floodIn(b) === 0 && floodRow(b) === mark.y && !FOES[mark.foe].swims) return { title: t('Purple ring.'), text: t('The sea takes this row before this can come up: {name}. Nobody has to keep it down.', { name: FOES[mark.foe].name }) };
  if (mark) return { title: t('Purple ring.'), text: t('When the turn ends, this comes up here: {name}. Stand on it to keep it down, at the cost of 1 health.', { name: FOES[mark.foe].name }) };
  const prop = b.props.find((one) => one.x === cell.x && one.y === cell.y);
  if (prop?.worked !== undefined) return { title: t('Pump.'), text: t('It has given all it had. The sea goes on.') };
  const brought = helpAt(b, cell);
  if (brought) return { title: `${brought.name}.`, text: brought.kind === 'crystals' && shining(b).includes(at(b, cell)) ? t('They shine now. When they go dark and a lamp wakes them again, creatures next to them lose 1.') : brought.text };
  if (prop?.hp !== undefined) return { title: `${WARDS[prop.kind as WardKind].name}.`, text: t('{hp} health left. When it breaks, the mission is lost. Your own attacks do it no harm, explosions do.', { hp: prop.hp }) };
  if (prop?.kind === 'crate') return { title: t('Chest.'), text: b.goal.kind === 'watch' ? t('Walk onto it to open it: 2 health, and each skill gets 1 use back.') : paid ? t('Walk onto it to open it: 1 salvage, and each skill gets 1 use back.') : t('Walk onto it to open it: each skill gets 1 use back.') };
  if (prop?.kind === 'barrel') return { title: t('Barrel.'), text: [t('Blows up when it is hit: 2 damage all around, and fire.'), lotAt(b, cell)].filter(Boolean).join(' ').replace(/([^.])$/, '$1.') };
  const out = prop?.kind === 'lamp' && prop.lit ? doom(b, prop.id) : undefined;
  if (out) return { title: t('Lamp.'), text: out.by ? t('It goes out when the turn ends, unless you stop the creature that aims at it: {name}.', { name: FOES[out.by.kind as FoeKind].name }) : t('It goes out when the turn ends.') };
  if (prop?.kind === 'lamp' && prop.lit && b.units.some((unit) => unit.side === 'foe' && spread(unit, prop) <= (FOES[unit.kind as FoeKind].murk ?? -1))) return { title: t('Lamp.'), text: t('It burns, but a Murk swallows its light. Drive the Murk away, and it shines again.') };
  if (prop?.kind === 'lamp') return prop.lit ? { title: t('Lamp.'), text: t('Creatures in its light take full damage. They can put it out.') } : { title: t('Dark lamp.'), text: t('Stand next to it, not diagonally, and tap it to light it.') };
  if (b.fire[at(b, cell)]! > 0) return { title: t('Fire.'), text: t('Whoever is in it when the turn ends loses 1 health, unless they fly.') };
  const ground: Partial<Record<Terrain, { title: string; text: string }>> = {
    water: { title: t('Water.'), text: t('Creatures pushed in drown, unless they fly or swim. People are hauled out and lose 2 health.') },
    raft: { title: t('Raft.'), text: t('It carries people. No creature walks onto it, and one that is pushed or dragged onto it goes down with it, unless it flies.') },
    spikes: { title: t('Salt spikes.'), text: t('2 damage to whatever is pushed onto them, unless it flies.') },
    crystal: { title: t('Crystal.'), text: shining(b).includes(at(b, cell)) ? t('2 damage to whatever is pushed onto it. It shines now. When it goes dark and light wakes it again, creatures next to it lose 1.') : t('2 damage to whatever is pushed onto it. A lamp, a flare or fire near it makes it shine: it lights the cells around it, and creatures next to it lose 1.') },
    brine: { title: t('Brine.'), text: t('Harmless to walk on. It carries the arc welder to everyone in the pool.') },
    // On a ship it is boxes under a net.
    rubble: { title: b.heel ? t('Cargo.') : t('Rubble.'), text: t('Blocks the way, not the light. Whoever is pushed into it loses 1 health.') },
    wall: { title: t('Wall.'), text: t('Blocks the way, shots and light. Whoever is pushed into it loses 1 health.') },
  };
  const wet = waves(b) === cell.y && !['wall', 'water'].includes(terrain(b, cell));
  return ground[terrain(b, cell)] ?? (wet ? { title: t('Waves.'), text: floodIn(b) === 0 ? t('This row goes under water when this turn ends. Creatures drown, unless they fly or swim. People lose 2 or 3 health.') : t('This row goes under water when the next turn ends. Creatures drown, unless they fly or swim. People lose 2 or 3 health.') } : null);
};

/** What somebody found in the chests they opened, and who it was. Nothing if nobody opened any. */
export const chestNews = (b: Battle, events: readonly Event[], paid = true, emptied = false): string => {
  const found = new Map<number, string[]>();
  for (const [i, event] of events.entries()) {
    if (event.t !== 'pickup' || event.fetched) continue;
    const unit = b.units.find(({ id }) => id === event.id);
    if (!unit) continue;
    const next = events[i + 1];
    found.set(unit.id, [
      ...(found.get(unit.id) ?? []), ...(b.goal.kind === 'watch' || !paid ? [] : [t('+{n} salvage', { n: 1 })]), ...(event.filled ?? []).map((id) => `${attackOf(unit, id).name} +1`),
      ...(b.goal.kind === 'watch' && next?.t === 'heal' && next.id === unit.id ? [t('+{n} health', { n: next.amount })] : []),
    ]);
  }
  return [...found].map(([id, what]) => {
    const name = CREW[b.units.find((unit) => unit.id === id)!.kind as CrewKind].name;
    // Only of whoever opened it: a friend may well be short of something.
    return what.length > 0 ? t('{name} opens a chest: {what}.', { name, what: what.join(', ') }) : paid || !emptied || b.goal.kind === 'watch' ? t('{name} opens a chest, but is missing nothing.', { name }) : t('{name} opens a chest. The salvage was taken long ago, and there is nothing to fill up.', { name });
  }).join(' ');
};

/** What a chest of the watch has given back to whoever opened it, as they stood before. Only what is so: one use each, which is not always all. */
export const refilled = (unit: Unit, filled: readonly AttackId[]): string => {
  const full = unit.attacks.every((id) => (unit.charges[id] ?? 0) + (filled.includes(id) ? 1 : 0) >= (attackOf(unit, id).charges ?? 0));
  return filled.length === 0 ? '' : full ? t('Uses back') : filled.map((id) => `${attackOf(unit, id).name} +1`).join(', ');
};

/** A lamp that has gone out in the creatures' turn: after which event, and through what. */
export interface Snuffed {
  at: number;
  /** The creature that did it. */
  by?: Unit;
  what: 'creature' | 'explosion' | 'blow' | 'sea';
}

/** The lamps that go out among these events. Not every one is hit: some stand beside a barrel, or in the way of somebody who is thrown. */
export const snuffed = (before: Battle, events: readonly Event[]): Snuffed[] => {
  const known = new Map(before.units.map((unit) => [unit.id, unit]));
  const lit = new Set(before.props.filter((prop) => prop.kind === 'lamp' && prop.lit).map(({ id }) => id));
  const found: Snuffed[] = [];
  let attack: Extract<Event, { t: 'attack' }> | null = null;
  /** Explosions since the last attack began. */
  let booms: Cell[] = [];
  /** A great creature in whose pain every lamp goes out. */
  let hurt: Unit | undefined;
  for (const [at, event] of events.entries()) {
    if (event.t === 'emerge') known.set(event.unit.id, event.unit);
    if (event.t === 'attack') [attack, booms, hurt] = [event, [], undefined];
    else if (event.t === 'heel' || event.t === 'marks') [attack, booms, hurt] = [null, [], undefined];
    else if (event.t === 'boom') booms.push(event.at);
    else if (event.t === 'hurt') hurt = known.get(event.id);
    // Only what the sea takes is gone. Everything else leaves a lamp where it was.
    else if (event.t === 'gone' && lit.delete(event.id)) found.push({ at, what: 'sea' });
    if (event.t !== 'prop' || event.prop.kind !== 'lamp') continue;
    const { prop } = event;
    if (prop.lit) lit.add(prop.id);
    else if (lit.delete(prop.id)) {
      const by = attack?.hits.some((cell) => same(cell, prop)) ? known.get(attack.id) : booms.some((cell) => spread(cell, prop) <= 2) ? undefined : hurt && FOES[hurt.kind as FoeKind]?.douses ? hurt : undefined;
      found.push({ at, ...(by ? { by, what: 'creature' } : { what: booms.some((cell) => spread(cell, prop) <= 2) ? 'explosion' : 'blow' }) });
    }
  }
  return found;
};

/** The same in one line, however many there were. */
export const lampNews = (out: readonly Snuffed[]): string => {
  const n = out.length;
  if (n === 0) return '';
  const names = [...new Set(out.map(({ by, what }) => (by ? FOES[by.kind as FoeKind].name : what === 'explosion' ? t('An explosion') : what === 'sea' ? t('The sea') : t('A blow'))))];
  const beasts = new Set(out.map(({ by }) => by && FOES[by.kind as FoeKind].name));
  if (names.length > 1) return many(n, '', '{n} lamps go out: {names}.', { names: listed(names.map((name) => (beasts.has(name) ? name : small(name)))) });
  const [name] = names as [string];
  if (out[0]!.what === 'sea') return many(n, 'The sea takes a lamp.', 'The sea takes {n} lamps.');
  return new Set(out.map(({ by }) => by?.id)).size > 1 ? many(n, '', '{name}s put out {n} lamps.', { name: plural(name) }) : many(n, '{name} puts out a lamp.', '{name} puts out {n} lamps.', { name });
};

/** What puts out this lamp if the turn ends now. */
const doom = (b: Battle, id: number): Snuffed | undefined => {
  if (b.result !== 'playing') return undefined;
  const { events } = nightfall(b);
  return snuffed(b, events).find(({ at: when }) => { const event = events[when]!; return (event.t === 'prop' ? event.prop.id : event.t === 'gone' ? event.id : -1) === id; });
};
