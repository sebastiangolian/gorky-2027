import { describe, expect, it, vi } from 'vitest';

// The game picks its language from the page, and there is no page here: so one is made up before anything is loaded.
vi.hoisted(() => vi.stubGlobal('document', { documentElement: { lang: 'pl' } }));

import { plural, t } from '../src/core/lang';
import type { AttackId } from '../src/game/attacks';
import { FOE_KINDS, FOES } from '../src/game/kinds';
import type { Battle, Command } from '../src/game/state';
import { sumUp } from '../src/lessons';
import { Play } from '../src/play';
import { find, scene } from './helpers';

/** What the board says before this blow is struck. */
const blow = (battle: Battle, who: 'mara' | 'juno' | 'hessel', attack: AttackId, x: number, y: number, seen: { lit?: number[]; loss?: number[] } = {}): string => {
  const unit = find(battle, who);
  unit.attacks = [attack];
  unit.charges = { [attack]: 3 };
  const play = Object.create(Play.prototype) as { describe: (command: Command) => { text: string } };
  Object.assign(play, {
    battle, swapped: null, lit: new Set(seen.lit),
    forecast: new Map(battle.units.filter(({ id }) => seen.loss?.includes(id)).map(({ id }) => [id, { loss: 1, heal: 0, dies: false }])),
  });
  return play.describe({ do: 'attack', id: unit.id, attack, at: { x, y } }).text.replaceAll('\u00a0', ' ');
};

describe('in Polish', () => {
  it('several creatures that fare the same are named as several', () => {
    const battle = scene(['.....', '.....', '.sss.', '..H..']);
    expect(blow(battle, 'hessel', 'foghorn', 2, 2)).toContain('Szczypaki ×3: odrzut');
    const shucks = battle.units.filter(({ kind }) => kind === 'shuck');
    expect(blow(battle, 'hessel', 'foghorn', 2, 2, { loss: shucks.map(({ id }) => id) })).toContain('Szczypaki ×3 po −1 i odrzut');
    for (const one of shucks) one.hp = 1;
    expect(blow(battle, 'hessel', 'foghorn', 2, 2, { loss: shucks.map(({ id }) => id) })).not.toContain('Szczypak po');
  });

  it('the creature that is hit and lit is named once', () => {
    const battle = scene(['..d..', '.....', '.....', '..J..']);
    const { id } = find(battle, 'drudge');
    const said = blow(battle, 'juno', 'flare', 2, 0, { lit: [id], loss: [id] });
    expect(said).toContain('Mozół −1 i stanie w świetle');
    expect(said.match(/Mozół/g)).toHaveLength(1);
  });

  it('every creature that can come twice has a word for several', () => {
    for (const kind of FOE_KINDS.filter((one) => !FOES[one].boss)) expect(plural(FOES[kind].name), kind).not.toBe(FOES[kind].name);
  });

  it('what somebody would lose reads as a sentence', () => {
    expect(sumUp({ loss: 4, heal: 3, dies: false }, 'Łupnięcie 3, Splunięcie 1').replaceAll('\u00a0', ' ')).toBe('Straci 4 zdrowia: łupnięcie 3 i splunięcie 1. Potem odzyska 3 zdrowia.');
  });

  it('the lines that were stiff say it plainly', () => {
    const said = (text: Parameters<typeof t>[0], name = 'Mara'): string => t(text, { name }).replaceAll('\u00a0', ' ');
    expect(said('Everybody rests: 2 health back, and nobody starts with less than half.')).toBe('Odpoczynek: każdy odzyskuje 2 zdrowia i zaczyna co najmniej z połową.');
    expect(said('{name} has not done anything yet.')).toBe('Mara jeszcze czeka na rozkaz.');
    expect(said('Pale frames: where it can walk.')).toBe('Białe narożniki: tam może dojść.');
    expect(said('Salvage to spend')).toBe('Złom do wydania');
    expect(said('the lamp has to be lit by hand')).toBe('lampy to nie zapali');
  });
});
