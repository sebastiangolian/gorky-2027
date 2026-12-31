import { table } from '../core/lang';
import { Random } from '../core/random';
import { attackOf } from './board';
import type { Battle, Unit } from './state';

/** During a night watch creatures grow and the crew does not. Whoever gets through a quiet turn finds something that helps, and has to choose. */

export const GIFT_IDS = ['soup', 'locker', 'edge', 'coats', 'boots'] as const;
export type GiftId = (typeof GIFT_IDS)[number];

const DAMAGE = 1;
const COATS = 2;
export const GIFTS: Record<GiftId, { name: string; text: string }> = table({
  soup: { name: 'A pot of soup', text: '4 health back for everybody' },
  locker: { name: 'A full locker', text: 'Every skill has all its uses again' },
  edge: { name: 'A grindstone', text: 'Every attack that hurts does 1 more damage tonight' },
  coats: { name: 'Dry coats', text: '2 more health for everybody, for the whole night' },
  boots: { name: 'New soles', text: 'Everybody walks 1 cell farther tonight' },
}, 'name', 'text');

/** After these turns nothing comes up, and something can be chosen. */
export const isQuiet = (turn: number): boolean => turn % 5 === 0;

/**
 * Three to choose from. Soup and a full locker can come again, the others last the whole night. Where somebody has less than half of
 * their health, soup is one of them, in the place of the last one drawn.
 */
export const offer = (b: Battle): GiftId[] => {
  const random = Random.for(b.random, b.turn, 77);
  const left = GIFT_IDS.filter((id) => id === 'soup' || id === 'locker' || !b.taken?.includes(id));
  const chosen: GiftId[] = [];
  while (chosen.length < 3 && chosen.length < left.length) chosen.push(random.pick(left.filter((id) => !chosen.includes(id))));
  if (!chosen.includes('soup') && b.units.some(({ side, hp, maxHp }) => side === 'crew' && hp > 0 && hp * 2 < maxHp)) chosen.splice(-1, 1, 'soup');
  return GIFT_IDS.filter((id) => chosen.includes(id));
};

/** Gives it to one of the crew, and says how much health that brings. */
export const receive = (unit: Unit, id: GiftId): number => {
  const before = unit.hp;
  if (id === 'soup') unit.hp = Math.min(unit.maxHp, unit.hp + 4);
  if (id === 'boots') unit.move += 1;
  if (id === 'coats') {
    unit.maxHp += COATS;
    unit.hp += COATS;
  }
  for (const attack of unit.attacks) {
    const { damage, charges } = attackOf(unit, attack);
    if (id === 'edge' && damage > 0) unit.mods = { ...unit.mods, [attack]: { ...unit.mods[attack], damage: damage + DAMAGE } };
    if (id === 'locker' && charges !== undefined) unit.charges[attack] = charges;
  }
  return unit.hp - before;
};
