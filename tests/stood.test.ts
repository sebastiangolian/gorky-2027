import { describe, expect, it } from 'vitest';
import { missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import { stood } from '../src/stood';
import { Screens } from '../src/ui/screens';

const lost = (id: string) => {
  const mission = missionById(id)!;
  return { mission, after: createBattle(mission, mission.crew.map(recruit), 1) };
};

describe('how the goal stood after a defeat', () => {
  it('says that the voices were never scratched, and once more how to do it', () => {
    const { mission, after } = lost('choir');
    expect(stood(mission, after, 'steady')).toEqual({ text: 'Three voices, all unhurt.', how: mission.tips![1] });
    after.units.find(({ kind }) => kind === 'choir')!.hp -= 4;
    expect(stood(mission, after, 'steady')).toEqual({ text: 'The Choir: 3 of 3 left, health 29 of 33.' });
  });

  it.each([['landfall', /^Creatures left: \d+/], ['road', /^At the way out: 0 of 2\.$/], ['boilers', /^Lamps lit: 0 of 4\.$/], ['store', /^Chests still shut: 4\.$/], ['raking', /^This was turn 1 of 6\.$/], ['lamp', /^The Undertow has (\d+) of \1 health left\.$/]])('has a line for %s', (id, line) => {
    const { mission, after } = lost(id);
    expect(stood(mission, after, 'steady')!.text).toMatch(line);
  });

  it('stands before who fell, and the advice only where the page has room for it', () => {
    for (const room of [true, false]) {
      let html = '';
      let removed = false;
      const page = { scrollHeight: room ? 500 : 600, clientHeight: 500, classList: { add: () => {} }, querySelector: () => ({ remove: () => { removed = true; } }) };
      const screens = Object.assign(Object.create(Screens.prototype) as object, { set: () => {}, cast: () => '', show: (_: string, text: string) => { html = text; return page; } }) as unknown as Screens;
      screens.lost('Nobody is left standing.', ['mara'], [{ kind: 'mara', turn: 2, how: 'Hymn' }], { rewind: undefined, again: () => {}, back: () => {}, stood: { text: 'Three voices, all unhurt.', how: 'Light them.' } });
      expect(html.indexOf('Three voices')).toBeLessThan(html.indexOf('who-fell'));
      expect(html).toContain('<span>Light them.</span>');
      expect(removed).toBe(!room);
    }
  });
});
