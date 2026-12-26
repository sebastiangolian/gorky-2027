import { expect, test } from 'vitest';
import { newCampaign } from '../src/game/campaign';
import { EBB_ASIDE, EBB_MISSIONS, MISSIONS, SIDE_MISSIONS, STORY, WAY_MISSIONS } from '../src/game/missions';
import { island } from '../src/ui/island';
import { passage } from '../src/ui/passage';
import { seabed } from '../src/ui/seabed';

test('every mission has its place on the chart, and places stay pale until the way there is open', () => {
  const fresh = newCampaign('steady');
  const start = island(fresh);
  expect(start).not.toMatch(/<g class="place[^>]*><\/g>/);
  expect(start.match(/class="place far"/g)).toHaveLength(MISSIONS.length + SIDE_MISSIONS.length - 1);
  const over = island({ ...fresh, stars: Object.fromEntries(MISSIONS.map(({ id }) => [id, 1])) });
  expect(over).not.toContain('class="place far"');
  expect(over).toContain('class="ray"');
  expect(start).not.toContain('class="ray"');
});

test('the chart of the sea bed has its places too', () => {
  const lit = { ...newCampaign('steady'), stars: Object.fromEntries(MISSIONS.map(({ id }) => [id, 1])) };
  expect(seabed(lit)).not.toMatch(/<g class="place[^>]*><\/g>/);
  expect(seabed(lit).match(/class="place far"/g)).toHaveLength(EBB_MISSIONS.length + EBB_ASIDE.length - 1);
  const home = seabed({ ...lit, stars: Object.fromEntries(STORY.map(({ id }) => [id, 1])) });
  expect(home).not.toContain('class="place far"');
  // The sea has come home, and every place is still there.
  expect(seabed(lit)).toContain('class="wall"');
  expect(home).not.toContain('class="wall"');
  expect(home).toContain('class="shallow"');
  expect(home.match(/class="place /g)).toHaveLength(EBB_MISSIONS.length + EBB_ASIDE.length);
});

test('the chart of the way home has its places, and the lightship is gone after her last night', () => {
  const stars = (count: number) => Object.fromEntries(STORY.slice(0, count).map(({ id }) => [id, 1]));
  const start = passage({ ...newCampaign('steady'), stars: stars(STORY.length - WAY_MISSIONS.length) });
  expect(start).not.toMatch(/<g class="place[^>]*><\/g>|NaN|undefined/);
  expect(start.match(/class="place far"/g)).toHaveLength(WAY_MISSIONS.length - 1);
  expect(start).toContain('class="bob"');
  const over = passage({ ...newCampaign('steady'), stars: stars(STORY.length) });
  expect(over).not.toContain('class="place far"');
  expect(over).toContain('class="glow"');
  expect(start).not.toContain('class="glow"');
  // The Petrel waits somewhere before every one of them.
  for (let left = 1; left <= WAY_MISSIONS.length; left++) expect(passage({ ...newCampaign('steady'), stars: stars(STORY.length - left) })).toContain('class="bob"');
  // She is never in two places.
  const ships = (count: number) => passage({ ...newCampaign('steady'), stars: stars(count) }).match(/#c8402f/g)?.length ?? 0;
  const one = ships(STORY.length - 5);
  expect([ships(STORY.length - 3), ships(STORY.length - 2), ships(STORY.length - 1)]).toEqual([one, one, 0]);
});

test('writes no depth on the chart of the voyage that could be the number of a mission there', () => {
  const depths = [...passage(newCampaign('steady')).matchAll(/<text[^>]*>(\d+)</g)].map(([, deep]) => Number(deep));
  expect(depths.length).toBeGreaterThan(5);
  expect(depths.filter((deep) => deep >= 10 && deep <= STORY.length + 10)).toEqual([]);
});

test('the brine draws back on the island, windows light up, and the sea comes nearer over its bed', () => {
  const after = (count: number) => ({ ...newCampaign('steady'), stars: Object.fromEntries(STORY.slice(0, count).map(({ id }) => [id, 1])) });
  const pools = Array.from({ length: MISSIONS.length + 1 }, (_, count) => (island(after(count)).match(/class="bed" d="([^"]*)"/)?.[1]!.match(/M/g) ?? []).length);
  expect(pools).toEqual(Array.from({ length: MISSIONS.length + 1 }, (_, i) => MISSIONS.length - i));
  const lit = (count: number) => island(after(count)).match(/class="lit"/g)?.length ?? 0;
  expect(lit(0)).toBe(0);
  expect(lit(4)).toBeGreaterThan(lit(2));
  const out = EBB_MISSIONS.findIndex(({ id }) => id === 'tide');
  const fronts = Array.from({ length: out + 1 }, (_, i) => Number(seabed(after(MISSIONS.length + i)).match(/class="wall" d="M-3 (\d+)V/)![1]));
  expect(fronts).toEqual([...new Set(fronts)].sort((one, two) => one - two));
  expect(seabed(after(MISSIONS.length + out + 1))).toContain('class="shallow"');
});
