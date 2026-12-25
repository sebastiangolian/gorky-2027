import { expect, test } from 'vitest';
import { newCampaign } from '../src/game/campaign';
import { EBB_ASIDE, EBB_MISSIONS, MISSIONS, SIDE_MISSIONS, STORY } from '../src/game/missions';
import { island } from '../src/ui/island';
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
