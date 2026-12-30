import { plural, t } from './core/lang';
import { goalLamps, terrain } from './game/board';
import { FOES, type FoeKind } from './game/kinds';
import type { Difficulty } from './game/campaign';
import { tipsWith } from './game/dares';
import type { Mission } from './game/missions';
import { createBattle, recruit } from './game/setup';
import type { Battle } from './game/state';

/** How the goal of a lost mission stood, and how it is to be had if nothing at all was done about it. */
export interface Stood {
  text: string;
  how?: string;
}

/** The name of those who are counted down, in the plural: one of them alone is what is left of several. */
export const groupOf = (kind: FoeKind): string => (kind === 'choir' ? t('Voices|counted') : kind === 'bloom' ? t('Blooms|counted') : plural(FOES[kind].name));

/** The missions whose first words say how the goal is reached, not only what it is or how to stay alive. */
const HOW: ReadonlySet<string> = new Set(['choir', 'engine', 'store', 'nine', 'wake']);

export const stood = (mission: Mission, after: Battle, level: Difficulty): Stood | undefined => {
  const { goal, units, props } = after;
  const foes = units.filter(({ side }) => side === 'foe');
  const how = (untouched: boolean): Stood['how'] => (untouched && HOW.has(mission.id) ? tipsWith(mission.tips, after.dare)[1] : undefined);
  const said = (text: string, untouched = false): Stood => {
    const advice = how(untouched);
    return advice ? { text, how: advice } : { text };
  };
  if (goal.kind === 'hunt') {
    const left = foes.filter(({ kind }) => kind === goal.foe);
    // With what had been won for it elsewhere: a loose bolt has cost health before anybody struck.
    const begun = createBattle({ ...mission, ...(after.helps ? { helps: after.helps } : {}) }, mission.crew.map(recruit), 0, level).units.filter(({ kind }) => kind === goal.foe);
    const all = begun.length;
    const [hp, most] = [left.reduce((sum, one) => sum + one.hp, 0), left.reduce((sum, one) => sum + one.maxHp, 0)];
    // Of several one speaks as of several, also when one is left.
    const name = all < 2 ? FOES[goal.foe].name : groupOf(goal.foe);
    if (all < 2) return said(t('{name} has {hp} of {most} health left.', { name, hp, most }), hp >= begun.reduce((sum, one) => sum + one.hp, 0));
    if (left.length < all || hp < most) return said(t('{name}: {n} of {all} left, health {hp} of {most}.', { name, n: left.length, all, hp, most }));
    return said(goal.foe === 'choir' ? t('Three voices, all unhurt.') : goal.foe === 'bloom' ? t('Three Blooms, all unhurt.') : t('{name}: {n} of {all} left, health {hp} of {most}.', { name, n: all, all, hp, most }), true);
  }
  if (goal.kind === 'lamps') {
    const lamps = goalLamps(after);
    return said(t('Lamps lit: {some} of {all}.', { some: lamps.filter(({ lit }) => lit).length, all: lamps.length }));
  }
  if (goal.kind === 'exit') {
    const there = units.filter((unit) => unit.side === 'crew' && terrain(after, unit) === 'exit').length;
    return said(t('At the way out: {some} of {all}.', { some: there, all: mission.crew.length }));
  }
  if (goal.kind === 'gather') return said(t('Chests still shut: {n}.', { n: props.filter(({ kind }) => kind === 'crate').length }), after.crates === 0);
  if (goal.kind === 'survive') return said(t('This was turn {turn} of {all}.', { turn: Math.min(after.turn, goal.turns), all: goal.turns }));
  if (goal.kind !== 'clear') return undefined;
  const more = after.marks.length > 0 || Object.keys(after.waves).some((turn) => Number(turn) > after.turn);
  return said(more ? t('Creatures left: {n}, and more were coming.', { n: foes.length }) : t('Creatures left: {n}.', { n: foes.length }));
};
