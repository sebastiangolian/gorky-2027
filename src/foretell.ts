import { same, spread, type Cell } from './core/grid';
import { many, plural, t } from './core/lang';
import { heelIn, puller, run } from './game/battle';
import { attackOf, cellsOf, flies, isLit, lightOf, sharp, terrain, unitById, wardOf } from './game/board';
import { CREW, FOES, WARDS, type CrewKind, type FoeKind } from './game/kinds';
import type { Battle, Command, Event, Unit } from './game/state';
import { inVain, toll } from './lessons';

/** What an attack will do, in words. It is worked out from the attack itself on a copy, so what is said is what happens. */

/** Lamps that go out among these events. */
export const darkened = (events: readonly Event[]): Cell[] => events.flatMap((event) => (event.t === 'prop' && event.prop.kind === 'lamp' && !event.prop.lit ? [event.prop] : []));

/** Does this barrel get to what tilts the ship? Before the last turn: would it, as everybody stands now? */
const arrives = (b: Battle, id: number): boolean => {
  const { turns } = heelIn(b);
  const due = turns === 0 ? b : { ...b, turn: b.turn + turns, units: b.units.map((unit) => ({ ...unit, intents: [] })) };
  return run(due, { do: 'end' }).events.some((event) => event.t === 'lodge' && event.id === id);
};

/** Barrels on a ship that somebody sets off before they can roll, if these events end the turn. */
export const doomed = (b: Battle, events: readonly Event[]): Set<number> => {
  if (!b.heel) return new Set();
  const tilt = events.findIndex(({ t }) => t === 'heel');
  return new Set(events.slice(0, tilt < 0 ? undefined : tilt).flatMap((event) => (event.t === 'gone' && b.props.some(({ id, kind }) => id === event.id && kind === 'barrel') ? [event.id] : [])));
};

/** What everybody loses or gets back, and the thing that is guarded, and which creatures come into the light. */
const tolls = (b: Battle, after: Battle, events: readonly Event[]): { hits: Map<number, { loss: number; heal: number; dies: boolean }>; lit: Set<number> } => {
  const hits = new Map<number, { loss: number; heal: number; dies: boolean }>();
  for (const unit of b.units) {
    const later = unitById(after, unit.id);
    const { loss, heal } = toll(unit, later, events);
    if (loss > 0 || heal > 0) hits.set(unit.id, { loss, heal, dies: !later });
  }
  const [ward, left] = [wardOf(b), wardOf(after)?.hp ?? 0];
  if (ward && left < ward.hp) hits.set(ward.id, { loss: ward.hp - left, heal: 0, dies: left === 0 });
  return { hits, lit: shownBy(b, after) };
};

/** Creatures that this brings into the light, where they take full damage. */
export const shownBy = (b: Battle, after: Battle): Set<number> => {
  const [now, then] = [lightOf(b), lightOf(after)];
  return new Set(b.units.flatMap((unit) => {
    const later = unit.side === 'foe' ? unitById(after, unit.id) : undefined;
    return later && !isLit(b, unit, now) && isLit(after, later, then) ? [unit.id] : [];
  }));
};

/** What becomes of a barrel that is put down here. */
const kegText = (after: Battle, cell: Cell): string => {
  const barrel = after.props.find((prop) => prop.kind === 'barrel' && same(prop, cell));
  if (barrel && doomed(after, run(after, { do: 'end' }).events).has(barrel.id)) return t('a barrel here. An attack sets it off before the deck tilts');
  const weight = puller(after);
  if (barrel && weight && cellsOf(weight).some(({ y }) => y === cell.y)) return arrives(after, barrel.id) ? t('a barrel here. When the deck tilts, it rolls into The Wake: −8') : t('a barrel here. Somebody or something is in its way to The Wake');
  return t('a barrel here. When it is hit: 2 damage all around, and fire');
};

/** Friends and what is guarded come first, then the creatures. `parts` is all of it, `text` as much as fits. */
export const foretell = (b: Battle, command: Extract<Command, { do: 'attack' }>): { name: string; parts: string[]; text: string; dark: string } => {
  const unit = unitById(b, command.id)!;
  const { name } = attackOf(unit, command.attack);
  const { battle: after, events } = run(b, command);
  const { hits, lit } = tolls(b, after, events);
  const parts: string[] = [];
  /** How a part is said when it is true of several creatures at once. */
  const several = new Map<string, (n: number) => string>();
  const alike = (text: string, again: (n: number) => string): string => {
    several.set(text, again);
    return text;
  };
  /** The one creature this blow brings into the light, if it is only one: that goes with what else happens to it. */
  let shown = lit.size === 1 ? [...lit][0]! : null;
  /** Those parts that are the end of somebody. */
  const ends = new Set<string>();
  const red = (text: string): string => `<i class="harm">${text}</i>`;
  // Friends and what is guarded come first: that must never be among the "more".
  const mine = (id: number): boolean => unitById(b, id)?.side !== 'foe';
  for (const [id, { loss, dies, heal }] of [...hits].sort(([one], [two]) => Number(mine(two)) - Number(mine(one)))) {
    const other = unitById(b, id);
    if (!other) {
      const ward = wardOf(b)!;
      parts.push(red(dies ? t('{name} breaks', { name: WARDS[ward.kind].name }) : `${WARDS[ward.kind].name} −${loss}`));
      continue;
    }
    const who = other.side === 'crew' ? CREW[other.kind as CrewKind].name : FOES[other.kind as FoeKind].name;
    const drowned = events.some((event) => event.t === 'die' && event.id === id && event.drowned);
    const crash = events.some((event) => event.t === 'bump' && event.id === id);
    const spikes = events.some((event) => event.t === 'push' && event.id === id && sharp(terrain(b, event.to)) && !flies(other));
    const moved = events.find((event): event is Extract<Event, { t: 'push' }> => event.t === 'push' && event.id === id);
    const how = spikes ? (terrain(b, events.flatMap((event) => (event.t === 'push' && event.id === id ? [event.to] : [])).at(-1)!) === 'crystal' ? t('on the crystals') : t('on the spikes')) : crash ? t('with the crash') : moved ? (moved.drag ? t('and dragged') : t('and pushed')) : '';
    const also = how && ` ${how}`;
    let text: string;
    if (dies && other.side === 'foe' && FOES[other.kind as FoeKind].pulls) text = alike(t('{name} swims off', { name: who }), (n) => t('{name} swims off ×{n}', { name: plural(who), n }));
    else if (drowned) text = alike(t('{name} drowns', { name: who }), (n) => t('{name} drowns ×{n}', { name: plural(who), n }));
    else if (dies) {
      const where = spikes ? also : crash ? ` ${t('in the crash')}` : '';
      text = alike(`${t('{name} falls', { name: who })}${where}`, (n) => t('{name} falls{how} ×{n}', { name: plural(who), how: where, n }));
    } else {
      let what = loss > 0 ? `−${loss}${also}${heal > 0 ? ` +${heal}` : ''}` : `+${heal}`;
      if (id === shown && loss > 0) {
        what = `${what} ${t('and in the light')}`;
        shown = null;
      }
      text = alike(`${who} ${what}`, (n) => t('{name} {what} ×{n}', { name: plural(who), what, n }));
    }
    parts.push(other.side === 'crew' && loss > 0 ? red(text) : text);
    if (dies) ends.add(parts.at(-1)!);
  }
  const dark = [...new Set(events.flatMap((event) => (event.t === 'hurt' && event.dark ? [event.id] : [])))].map((id) => unitById(b, id)).filter((one): one is Unit => one !== undefined);
  // Nobody is hurt, but somebody ends up elsewhere. A push over two cells is still one push.
  const elsewhere = new Set<number>();
  let friends = [...hits.keys()].filter(mine).length;
  for (const event of events) {
    if (event.t !== 'push' || hits.has(event.id) || elsewhere.has(event.id)) continue;
    elsewhere.add(event.id);
    const other = unitById(b, event.id);
    const who = !other ? '' : other.side === 'crew' ? CREW[other.kind as CrewKind].name : FOES[other.kind as FoeKind].name;
    if (!who) continue;
    const text = event.drag ? alike(t('{name} is dragged', { name: who }), (n) => t('{name} is dragged ×{n}', { name: plural(who), n })) : alike(t('{name} is pushed', { name: who }), (n) => t('{name} is pushed ×{n}', { name: plural(who), n }));
    // Friends before creatures here as well.
    if (other!.side === 'crew') parts.splice(friends++, 0, red(text));
    else parts.push(text);
  }
  const small = events.flatMap((event) => (event.t === 'emerge' ? [FOES[event.unit.kind as FoeKind].name] : []));
  if (small.length > 0) parts.push(small.length > 1 ? t('{n} {name}s come out', { n: small.length, name: plural(small[0]!) }) : t('a {name} comes out', { name: small[0]! }));
  if (shown !== null) parts.push(t('{name} in the light', { name: FOES[unitById(b, shown)!.kind as FoeKind].name }));
  else if (lit.size > 1) parts.push(many(lit.size, '{n} creature in the light', '{n} creatures in the light'));
  const out = darkened(events).length;
  const goes = many(out, 'a lamp goes out', '{n} lamps go out');
  // Where the lamps are the goal, that comes before everything else.
  if (out > 0 && b.goal.kind === 'lamps') parts.unshift(goes);
  else if (out > 0) parts.push(goes);
  if (parts.length === 0) parts.push(after.props.length <= b.props.length ? inVain(b, command) ? t('nobody is hit, and the action is gone') : t('nobody is hit') : attackOf(unit, command.attack).keg ? kegText(after, command.at) : t('a new lamp here'));
  // It lights the ground, so one would think that it lights a lamp.
  if (attackOf(unit, command.attack).shape === 'lob' && attackOf(unit, command.attack).light && b.props.some((prop) => prop.kind === 'lamp' && !prop.lit && spread(prop, command.at) <= 2)) parts.push(t('the lamp has to be lit by hand'));
  // "Shuck falls ×3" instead of the same words three times.
  const grouped = [...new Set(parts)].map((text) => ({ text, times: parts.filter((one) => one === text).length }));
  const most = Math.max(3, friends + (parts[0] === goes ? 1 : 0));
  // What there is no room for. The board shows all of it, but nobody should wonder what a bare number counts.
  const rest = grouped.slice(most);
  const fall = rest.reduce((sum, { text, times }) => sum + (ends.has(text) ? times : 0), 0);
  const more = `${fall > 0 ? `, ${many(fall, '1 more falls', '{n} more fall')}` : ''}${rest.some(({ text }) => !ends.has(text)) ? `, ${t('the rest is on the board')}` : ''}`;
  const said = grouped.map(({ text, times }) => (times > 1 ? several.get(text)?.(times) ?? `${text} ×${times}` : text));
  return {
    name,
    parts: said,
    text: `${said.slice(0, most).join(', ')}${more}`,
    dark: dark.length === 0 ? '' : dark.length < hits.size ? t('Half damage in the dark for {name}.', { name: FOES[dark[0]!.kind as FoeKind].name }) : t('Half damage in the dark.'),
  };
};
