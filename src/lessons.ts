import { step, spread, DIRS, type Cell } from './core/grid';
import { FOES, WARDS, type CrewKind, type FoeKind, type WardKind } from './game/kinds';
import { at, blockAt, cellOf, covered, attackOf, flies, heavy, isLit, lampsBy, lightOf, struck, terrain, wardOf } from './game/board';
import { floodIn, run } from './game/battle';
import type { Battle, Command, Event, Terrain, Unit } from './game/state';

/** Short explanations. Each is shown once, at the moment when the thing it explains is on the board. */

export interface Lesson {
  id: string;
  text: string;
  /** The creature it is about. It gets a ring, so that nobody has to guess. */
  who?: (b: Battle) => Unit | undefined;
  when: (b: Battle, scene: { threatened: boolean; canRewind: boolean }) => boolean;
}

const dangerous = (b: Battle): Cell[] =>
  b.units.flatMap((foe) => foe.intents.flatMap((intent) => {
    const attack = attackOf(foe, intent.attack);
    return struck(attack, covered(b, foe, attack, intent.aim));
  }));

/** Creatures next to such ground that can be pushed onto it, and would mind. */
const foeBy = (b: Battle, kind: Terrain): Unit | undefined => b.units.find((unit) => unit.side === 'foe' && unit.size === 1 && !heavy(unit) && !flies(unit) && DIRS.some((dir) => terrain(b, step(unit, dir)) === kind));

export const LESSONS: readonly Lesson[] = [
  { id: 'walk', text: 'Tap a blue cell to walk. Tap a creature in reach to see what an attack would do, and tap again to do it.', when: () => true },
  { id: 'grim', text: 'On a grim night whoever has acted can only walk 1 more cell. Think first, then strike.', when: (b) => b.grim && b.units.some((unit) => unit.side === 'crew' && !unit.moved) },
  { id: 'red', text: 'Red cells are hit when you end the turn. The white number is the health that person would lose. Step away, or push the creature.', when: (_, { threatened }) => threatened },
  { id: 'gaff', text: 'A Gaff goes after one person, wherever they walk. On the cells with a red cross it still hits them. The others are far enough away or behind something.', when: (b) => b.units.some((foe) => foe.intents.some(({ aim }) => 'who' in aim)) },
  { id: 'crate', text: 'Walk onto the blue chest to open it. It holds salvage for the camp, and opening every chest earns a star.', when: (b) => b.goal.kind !== 'gather' && b.props.some(({ kind }) => kind === 'crate') },
  { id: 'dark', text: 'Grey creatures stand in the dark and take half damage. You see ½ on them when you aim. Lamps, flares, fire and your own lanterns light the cells around them.', when: (b) => { const light = lightOf(b); return b.units.some((unit) => unit.side === 'foe' && !isLit(b, unit, light)); } },
  { id: 'ring', text: 'Something comes up at a purple ring when the turn ends. Stand on it to keep it down, at the cost of 1 health.', when: (b) => b.marks.length > 0 },
  { id: 'sea', text: 'The creature with the amber frame stands next to the water. Push or drag it in, and it drowns.', who: (b) => foeBy(b, 'water'), when: (b) => foeBy(b, 'water') !== undefined },
  { id: 'back', text: 'The arrow undoes a step. The clock at the top takes back a whole turn, but only as often as its number says.', when: (_, { canRewind }) => canRewind },
  { id: 'lampout', text: 'A lamp stands on a red cell. It will go out, unless you stop the creature that aims at it.', when: (b) => dangerous(b).some((cell) => { const prop = blockAt(b, cell); return prop?.kind === 'lamp' && prop.lit; }) },
  { id: 'ward', text: 'What you guard stands on a red cell. It cannot step aside: push, drag or strike whoever aims at it.', when: (b) => { const ward = wardOf(b); return ward !== undefined && dangerous(b).some((cell) => at(b, cell) === at(b, ward)); } },
  { id: 'lamp', text: 'Tap a dark lamp next to you to light it. It takes the action of this turn.', when: (b) => b.units.some((unit) => unit.side === 'crew' && !unit.acted && lampsBy(b, unit).length > 0) },
  { id: 'barrel', text: 'Red barrels blow up when they are hit, with everything around them.', when: (b) => b.props.some(({ kind }) => kind === 'barrel') },
  { id: 'spikes', text: 'Salt spikes: 2 damage to whatever is pushed onto them, such as the creature with the amber frame.', who: (b) => foeBy(b, 'spikes'), when: (b) => foeBy(b, 'spikes') !== undefined },
  { id: 'tide', text: 'The tide comes in. The striped row goes under water next, with every creature on it. Walk up in time.', when: (b) => b.goal.kind === 'watch' && floodIn(b) <= 1 },
  { id: 'brine', text: 'Green brine carries the arc welder to everyone in the pool, friends too.', when: (b) => b.units.some((unit) => unit.attacks.includes('arc')) && b.units.some((unit) => unit.side === 'foe' && b.terrain[at(b, unit)] === 'brine') },
];

/** Of these cells, the ones where a creature that goes after this person would still hit them. */
export const hunted = (b: Battle, prey: Unit, cells: readonly Cell[]): Cell[] => {
  const hunters = b.units.flatMap((foe) => foe.intents.flatMap(({ attack, aim }) => ('who' in aim && aim.who === prey.id ? [{ foe, attack: attackOf(foe, attack), aim }] : [])));
  if (hunters.length === 0) return [];
  return cells.filter((cell) => {
    const there: Battle = { ...b, units: b.units.map((unit) => (unit === prey ? { ...unit, x: cell.x, y: cell.y } : unit)) };
    return hunters.some(({ foe, attack, aim }) => struck(attack, covered(there, foe, attack, aim)).some((hit) => hit.x === cell.x && hit.y === cell.y));
  });
};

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

/** What the health somebody is about to lose is made of: "Breaker 2, Surge 2, crash 1". */
export const reasons = (b: Battle, events: readonly Event[], id: number): string => {
  const parts: string[] = [];
  const own = b.units.find((unit) => unit.id === id);
  // Between the attacks of the creatures only the ground hurts: first the fire, then the rings.
  const ground = own ? [...(b.fire[at(b, own)]! > 0 ? ['fire'] : []), 'ring'] : [];
  let source: string | null = null;
  // Something that explains only the next hurts, such as a crash, which costs both sides 1 if there are two.
  let once = { name: '', left: 0 };
  for (const event of events) {
    if (event.t === 'attack') {
      const foe = b.units.find((unit) => unit.id === event.id);
      source = foe ? attackOf(foe, event.attack).name : null;
    } else if (event.t === 'intents') source = null;
    else if (event.t === 'boom') source = 'explosion';
    if (event.t === 'bump') once = { name: 'knocked into something', left: event.into === undefined ? 1 : 2 };
    else if (event.t === 'splash') once = { name: 'water', left: 1 };
    else if (event.t === 'push') once = terrain(b, event.to) === 'spikes' ? { name: 'spikes', left: 1 } : event.drag && once.name === 'water' ? once : { name: '', left: 0 };
    else if (event.t === 'hurt') {
      const name = once.left > 0 ? once.name : source ?? (event.id === id ? ground.shift() : undefined) ?? '';
      once.left -= 1;
      if (event.id === id) parts.push(`${name} ${event.amount}`.trim());
    } else if (event.t !== 'light') once = { name: '', left: 0 };
  }
  return parts.join(', ');
};

/** Does an attack do nothing at all? One that lights or burns the ground is never in vain. */
export const inVain = (b: Battle, command: Command): boolean => {
  if (command.do !== 'attack') return false;
  const unit = b.units.find(({ id }) => id === command.id);
  if (!unit || attackOf(unit, command.attack).light) return false;
  return run(b, command).events.every(({ t }) => t === 'attack' || t === 'light' || t === 'end');
};

/** How somebody fell, for the page after a lost battle. */
export interface Fate {
  kind: CrewKind;
  turn: number;
  /** "Pinch 2, Pinch 2", or nothing when it is not known. */
  how: string;
  /** The rising water took them. */
  sea: boolean;
}

export const fates = (b: Battle, events: readonly Event[]): Fate[] =>
  events.flatMap((event) => {
    const unit = event.t === 'die' ? b.units.find((one) => one.id === event.id) : undefined;
    if (event.t !== 'die' || unit?.side !== 'crew') return [];
    const how = reasons(b, events, unit.id);
    const sea = event.drowned || (b.flood !== null && how.split(', ').at(-1)!.startsWith('water'));
    return [{ kind: unit.kind as CrewKind, turn: b.turn, how: how || (sea ? 'the sea' : ''), sea }];
  });

/** What a tap on something that cannot be used right now says about it. */
export const about = (b: Battle, cell: Cell): { title: string; text: string } | null => {
  if (b.marks.some((mark) => mark.x === cell.x && mark.y === cell.y)) return { title: 'Purple ring.', text: 'Something comes up here when the turn ends. Stand on it to keep it down, at the cost of 1 health.' };
  const prop = b.props.find((one) => one.x === cell.x && one.y === cell.y);
  if (prop?.hp !== undefined) return { title: `${WARDS[prop.kind as WardKind].name}.`, text: `${prop.hp} health left. When it breaks, the mission is lost. Your own attacks do it no harm, explosions do.` };
  if (prop?.kind === 'crate') return { title: 'Chest.', text: b.goal.kind === 'watch' ? 'Walk onto it to open it: 2 health, and one spent use back for every skill.' : 'Walk onto it to open it: 1 salvage, and one spent use back for every skill.' };
  if (prop?.kind === 'barrel') return { title: 'Barrel.', text: 'Blows up when it is hit: 2 damage all around, and fire.' };
  if (prop?.kind === 'lamp' && prop.lit && b.units.some((unit) => unit.side === 'foe' && spread(unit, prop) <= (FOES[unit.kind as FoeKind].murk ?? -1))) return { title: 'Lamp.', text: 'It burns, but a Murk swallows its light. Drive the Murk away, and it shines again.' };
  if (prop?.kind === 'lamp') return prop.lit ? { title: 'Lamp.', text: 'Creatures in its light take full damage. They can put it out.' } : { title: 'Dark lamp.', text: 'Stand next to it and tap it to light it.' };
  if (b.fire[at(b, cell)]! > 0) return { title: 'Fire.', text: 'Whoever is in it when the turn ends loses 1 health, unless they fly.' };
  const ground: Partial<Record<Terrain, { title: string; text: string }>> = {
    water: { title: 'Water.', text: 'Creatures pushed in drown, unless they fly. People are hauled out and lose 2 health.' },
    spikes: { title: 'Salt spikes.', text: '2 damage to whatever is pushed onto them, unless it flies.' },
    brine: { title: 'Brine.', text: 'Carries the arc welder to everyone in the pool.' },
    rubble: { title: 'Rubble.', text: 'Blocks the way, not the light. Whoever is pushed into it loses 1 health.' },
    wall: { title: 'Wall.', text: 'Blocks the way, shots and light. Whoever is pushed into it loses 1 health.' },
  };
  return ground[terrain(b, cell)] ?? null;
};
