import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { dusk, run } from '../src/game/battle';
import { isHopeless } from '../src/game/bold';
import { crewFor } from '../src/game/campaign';
import { DARES, dareById, taken } from '../src/game/dares';
import { ALL_MISSIONS, missionById } from '../src/game/missions';
import { rolls, sense } from '../src/game/sense';
import { createBattle } from '../src/game/setup';
import type { Battle, Command } from '../src/game/state';
import { atOnce, goodMove } from '../src/game/thinker';
import { saying } from '../src/idea';
import { obey, playBattle } from './bot';
import { scene } from './helpers';
import { dared, typical } from './typical';

const shown = (b: Battle): readonly Command[] => atOnce(goodMove(b))?.does ?? [];
const after = (b: Battle, does: readonly Command[]): Battle => does.reduce((now, command) => run(now, command).battle, b);
const begin = (id: string, seed: number): Battle => createBattle(missionById(id)!, crewFor(typical(missionById(id)!, 'steady'), missionById(id)!), seed, 'steady');
const missionOf = (dare: string): string => Object.keys(DARES).find((id) => DARES[id]!.some((one) => one.id === dare))!;

/** What was shown in the first two turns of every mission before it knew about dares. A wanted change of a board or of the advice has to change these too. */
const BEFORE = [
  'landfall:832c40 road:347fa1 infirmary:35d549 boilers:ca3a61 toll:589d2b raking:53b704 engine:5273c7 cottage:7e60f7',
  'choir:d345d3 cisterns:458269 causeway:4106a5 lamp:af2568 store:22561e office:88dd5e gallery:66ee2d rope:afdd0d',
  'ebb:c4f7b4 wrecks:7260e2 channel:d66129 legs:eb3d83 tide:b48657 nine:6f853c boy:82bd66 constance:93391b',
  'shift:d32df6 castoff:4dc320 cargo:3a072b lightship:47df37 patience:a19c6f',
].join(' ');

describe('the light bulb and the dares', () => {
  it('without one it shows what it has always shown', () => {
    const now = ALL_MISSIONS.filter(({ id }) => id !== 'wake').map(({ id }) => {
      const log: Command[] = [];
      let b = begin(id, 7);
      for (let i = 0; i < 2 && b.result === 'playing'; i++) {
        b = obey(undefined, log)(b);
        if (b.result === 'playing') b = run(b, { do: 'end' }).battle;
      }
      return `${id}:${createHash('sha1').update(JSON.stringify(log)).digest('hex').slice(0, 6)}`;
    });
    expect(now.join(' ')).toBe(BEFORE);
  });

  it.each([['legs-last', 7000], ['nine-each', 7001], ['gallery-lamps', 7001], ['cisterns-drown', 7001], ['channel-lamps', 7001]] as const)('whoever only follows it wins %s, which was lost before', (id, seed) => {
    expect(playBattle(dared(missionById(missionOf(id))!, dareById(id)!, seed), obey()).end.dare!.state).toBe('won');
  });

  it('a dare that has failed changes nothing', () => {
    for (const [mission, dares] of Object.entries(DARES)) for (const dare of dares) {
      const b = begin(mission, 7);
      expect(shown({ ...b, dare: { ...taken(dare), state: 'failed' } }), dare.id).toEqual(shown(b));
    }
  });

  it('says who can do it next', () => {
    // Juno weakens one of the two on both sides of Mara, and the anchor swing does the rest.
    const b = { ...scene(['......', '.sMs..', '......', '...J..', '......'], { goal: { kind: 'clear' }, waves: { 9: ['shuck'] } }), dare: taken({ ...dareById('store-many')!, n: 2 }) };
    for (const unit of b.units) if (unit.side === 'foe') unit.hp = unit.x === 1 ? 1 : 2;
    const mara = b.units.find(({ kind }) => kind === 'mara')!;
    const near = run(b, { do: 'move', id: b.units.find(({ kind }) => kind === 'juno')!.id, to: { x: 3, y: 2 } }).battle;
    expect(mara.attacks).toContain('anchor');
    expect(saying(near, [{ do: 'attack', id: b.units.find(({ kind }) => kind === 'juno')!.id, attack: 'flare', at: { x: 3, y: 1 } }])).toContain('Then Mara: 2 at once.');
  });

  it('counts a brood as the two that it leaves to be drowned', () => {
    const b = { ...scene(['......', '.M..r.', '......'], { goal: { kind: 'clear' } }), dare: taken({ ...dareById('tide-drown')!, n: 2 }) };
    expect(isHopeless(b)).toBe(false);
    b.units.find(({ kind }) => kind === 'brood')!.hp = 1;
    expect(isHopeless(b)).toBe(false);
    expect(isHopeless({ ...b, units: b.units.filter(({ side }) => side === 'crew'), waves: { 3: ['brood'] } })).toBe(false);
    expect(isHopeless({ ...b, dare: taken({ ...dareById('tide-drown')!, n: 3 }) })).toBe(true);
  });

  it('one that cannot be won any more is forgotten, so that the mission is', () => {
    const b = { ...scene(['......', '.M..s.', '......', '.....R'], { goal: { kind: 'clear' } }), dare: taken(dareById('raking-many')!) };
    expect(isHopeless(b)).toBe(true);
    expect(isHopeless({ ...b, waves: { 3: ['shuck', 'shuck'] } })).toBe(false);
    const { dare, ...rest } = b;
    expect(shown(b)).toEqual(shown(rest));
  });
});

describe('the light bulb and The Wake', () => {
  it('pays no health for a barrel that may yet be set off', () => {
    const deck = (turn: number, row: string): Battle => ({ ...scene(['.......', `K~${row}`, '~~.....', '......J'], { heel: { every: 2, to: 1 } }), turn });
    const worth = (turn: number, hurt: number): number => {
      const then = deck(turn, '..o..');
      const b = { ...then, props: [] };
      const night = dusk(then);
      return sense(b)(then, { ...night, units: night.units.map((one) => (one.kind === 'juno' ? { ...one, hp: one.hp - hurt } : one)) });
    };
    expect(worth(1, 0)).toBeGreaterThan(0);
    expect(worth(1, 1)).toBe(0);
    expect(worth(2, 1)).toBeGreaterThan(0);
  });

  it('a barrel that will roll into it comes before everything else, and it says why', () => {
    for (const seed of [7000, 7001, 7002]) {
      const b = begin('wake', seed);
      const does = shown(b);
      const last = after(b, does);
      expect(does.some((command) => command.do === 'attack' && command.attack === 'keg'), JSON.stringify(does)).toBe(true);
      expect(rolls(last) - rolls(b)).toBe(8);
      // One turn is left: anything may still set it off. At the end of the next turn it is a promise.
      expect(saying(b, does)).toContain('A barrel here. If nothing sets it off, it rolls into The Wake: −8.');
      expect(saying({ ...b, turn: b.turn + 1 }, does)).toContain('It will roll into The Wake: −8.');
      expect(dusk(last).fallen).toEqual([]);
    }
  });
});
