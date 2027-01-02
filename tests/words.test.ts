import { describe, expect, it, vi } from 'vitest';

// The game picks its language from the page, and there is no page here: so one is made up before anything is loaded.
vi.hoisted(() => vi.stubGlobal('document', { documentElement: { lang: 'pl' } }));

import { plural, t } from '../src/core/lang';
import { foretell } from '../src/foretell';
import { ATTACKS, type AttackId } from '../src/game/attacks';
import { FOE_KINDS, FOES } from '../src/game/kinds';
import type { Battle } from '../src/game/state';
import { sumUp } from '../src/lessons';
import { missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import { find, scene } from './helpers';

/** What the board says before this blow is struck. */
const blow = (battle: Battle, who: 'mara' | 'juno' | 'hessel', attack: AttackId, x: number, y: number, damage = ATTACKS[attack].damage): string => {
  const unit = find(battle, who);
  unit.attacks = [attack];
  unit.charges = { [attack]: 3 };
  unit.mods = { [attack]: { damage } };
  return foretell(battle, { do: 'attack', id: unit.id, attack, at: { x, y } }).text.replaceAll('\u00a0', ' ');
};

describe('in Polish', () => {
  it('several creatures that fare the same are named as several', () => {
    const battle = scene(['.....', '.....', '.sss.', '..H..']);
    expect(blow(battle, 'hessel', 'foghorn', 2, 2)).toContain('trzy Szczypaki odlecą o 2 pola');
    const shucks = battle.units.filter(({ kind }) => kind === 'shuck');
    expect(blow(battle, 'hessel', 'foghorn', 2, 2, 1)).toContain('trzy Szczypaki po −1 i odrzut');
    for (const one of shucks) one.hp = 1;
    expect(blow(battle, 'hessel', 'foghorn', 2, 2, 1)).not.toContain('Szczypak po');
  });

  it('the creature that is hit and lit is named once', () => {
    const battle = scene(['..d..', '.....', '.....', '..J..']);
    const said = blow(battle, 'juno', 'flare', 2, 0);
    expect(said).toContain('Mozół −1 i stanie w świetle');
    expect(said.match(/Mozół/g)).toHaveLength(1);
  });

  it('of the Choir there are voices, as at the top of its mission', () => {
    const mission = missionById('choir')!;
    const battle = createBattle(mission, mission.crew.map(recruit), 1);
    for (const prop of battle.props) if (prop.kind === 'lamp') prop.lit = true;
    battle.units = battle.units.filter(({ side, kind }) => side === 'crew' || kind === 'choir');
    Object.assign(find(battle, 'hessel'), { x: 0, y: 3 });
    expect(blow(battle, 'hessel', 'mirror', 1, 3)).toMatch(/^dwa głosy po −2/);
  });

  it('every creature that can come twice has a word for several', () => {
    for (const kind of FOE_KINDS.filter((one) => one === 'choir' || !FOES[one].boss)) expect(plural(FOES[kind].name), kind).not.toBe(FOES[kind].name);
  });

  it('what somebody would lose reads as a sentence', () => {
    expect(sumUp({ loss: 4, heal: 3, dies: false }, 'Łupnięcie 3, Splunięcie 1').replaceAll('\u00a0', ' ')).toBe('Straci 4 zdrowia: łupnięcie 3 i splunięcie 1. Potem odzyska 3 zdrowia.');
  });

  it('two that run into each other are named together, with the reason', () => {
    const hook = scene(['.....', '.Msd.', '.....']);
    hook.glows.push({ x: 2, y: 1, turns: 9 }, { x: 3, y: 1, turns: 9 });
    find(hook, 'shuck').hp = 5;
    expect(blow(hook, 'mara', 'hook', 2, 1)).toBe('Szczypak −3, Mozół −1, bo się zderzą');
  });

  it('many that fall are counted, and whoever will burn is said to', () => {
    const battle = scene(['.....', '.swb.', '..H..', '.....']);
    for (const one of battle.units.filter(({ side }) => side === 'foe')) one.hp = 1;
    battle.glows.push(...[1, 2, 3].map((x) => ({ x, y: 1, turns: 9 })));
    find(battle, 'hessel').hp = 9;
    expect(blow(battle, 'hessel', 'foghorn', 2, 1, 1)).toContain('padną 3 stwory');
    const fire = scene(['.....', '.Ms..', '.....']);
    fire.fire[1 * 5 + 3] = 2;
    find(fire, 'shuck').hp = 3;
    fire.glows.push({ x: 2, y: 1, turns: 9 });
    expect(blow(fire, 'mara', 'hook', 2, 1)).toBe('Szczypak −2 i spłonie');
  });

  it('several that burn are counted together, also when only some of them strike before that', () => {
    const battle = scene(['.......', '.Msss..', '.......', '..H....']);
    const shucks = battle.units.filter(({ kind }) => kind === 'shuck');
    battle.glows.push(...[2, 3, 4].map((x) => ({ x, y: 1, turns: 9 })));
    for (const one of shucks) {
      one.hp = 2;
      battle.fire[1 * 7 + one.x] = 3;
    }
    const said = (): string => blow(battle, 'hessel', 'oil', 3, 1, 1);
    expect(said()).toContain('trzy Szczypaki po −1 i spłoną');
    shucks[0]!.intents = [{ attack: 'pinch', aim: { dir: 3 } }];
    expect(said()).toContain('trzy Szczypaki po −1 i spłoną, 1 zdąży uderzyć');
    expect(said()).not.toContain('najpierw');
  });

  it('what a blow costs friends does not hide that creatures fall', () => {
    const battle = scene(['.......', '.MsR...', '.sJs...', '.......', '..H....']);
    for (const { x, y } of battle.units) battle.glows.push({ x, y, turns: 9 });
    for (const one of battle.units) one.hp = one.side === 'foe' ? 1 : 5;
    const said = blow(battle, 'hessel', 'oil', 2, 2, 1);
    expect(said.match(/−1, potem −1 \(ogień\)/g)).toHaveLength(3);
    expect(said).toMatch(/trzy Szczypaki giną\. Pal(i|ą) się \d+ p(ole|ola|ól)$/);
  });

  it('nobody hears of a lamp that they have not aimed at, unless the flare hits nothing', () => {
    const battle = scene(['.......', '.ls....', '.......', '.......', '.J.....']);
    battle.glows.push({ x: 2, y: 1, turns: 9 });
    expect(blow(battle, 'juno', 'flare', 2, 1)).not.toContain('lampy');
    expect(blow(battle, 'juno', 'flare', 1, 1)).toContain('ale lampy tym nie zapalisz');
    battle.units = battle.units.filter(({ side }) => side === 'crew');
    expect(blow(battle, 'juno', 'flare', 2, 1)).toContain('ale lampy tym nie zapalisz');
  });

  it('quotation marks within others are of the other kind, and nothing stands in two pairs', () => {
    const said = (mission: string): string => t('{thing} for “{mission}”', { thing: 'Szyna', mission }).replaceAll('\u00a0', ' ');
    expect(said(missionById('patience')!.name)).toBe('Szyna na misję „Dobranoc, «Cierpliwości»”');
    expect(said(missionById('constance')!.name)).toBe('Szyna na misję „Constance”');
    expect(said(missionById('boilers')!.name)).toMatch(/^Szyna na misję „[^„”«»]+”$/);
  });

  it('a creature that the dark protects is named in a sentence, one or two of a kind beside a Murk', () => {
    const dark = (map: string[]): string => {
      const battle = scene(map);
      const unit = find(battle, 'mara');
      unit.attacks.push('anchor');
      unit.charges.anchor = 1;
      return foretell(battle, { do: 'attack', id: unit.id, attack: 'anchor', at: { x: 1, y: 2 } }).dark.replaceAll('\u00a0', ' ');
    };
    expect(dark(['.....', 'ms...', '.sMs.', '.....'])).toBe('Szczypaki stoją w ciemności, więc oberwą słabiej.');
    expect(dark(['.....', 'm....', '.sMs.', '.....'])).toBe('Szczypak stoi w ciemności, więc oberwie słabiej.');
  });

  it('a friend dragged through the water falls in and climbs out', () => {
    expect(blow(scene(['.....', 'M.~.R', '.....']), 'mara', 'harpoon', 4, 1, 0)).toBe('<i class="harm">Rook wpada do wody i wraca na brzeg: −2</i>');
  });

  it('the lines that were stiff say it plainly', () => {
    const said = (text: Parameters<typeof t>[0], name = 'Mara'): string => t(text, { name }).replaceAll('\u00a0', ' ');
    expect(said('Everybody rests: 2 health back, and nobody starts with less than half.')).toBe('Odpoczynek: każdy odzyskuje 2 zdrowia i zaczyna co najmniej z połową.');
    expect(said('{name} has not done anything yet.')).toBe('Mara jeszcze czeka na rozkaz.');
    expect(said('Pale frames: where it can walk.')).toBe('Białe narożniki: tam może dojść.');
    expect(said('Salvage to spend')).toBe('Złom do wydania');
    expect(said('the lamp has to be lit by hand')).toBe('ale lampy tym nie zapalisz');
  });
});
