import { expect, test } from 'vitest';
import { newCampaign } from '../src/game/campaign';
import { ALL_MISSIONS, MISSIONS } from '../src/game/missions';
import { island } from '../src/ui/island';

test('every mission has its place on the chart, and places stay pale until the way there is open', () => {
  const fresh = newCampaign('steady');
  const start = island(fresh);
  expect(start).not.toMatch(/<g class="place[^>]*><\/g>/);
  expect(start.match(/class="place far"/g)).toHaveLength(ALL_MISSIONS.length - 1);
  const over = island({ ...fresh, stars: Object.fromEntries(MISSIONS.map(({ id }) => [id, 1])) });
  expect(over).not.toContain('class="place far"');
  expect(over).toContain('class="ray"');
  expect(start).not.toContain('class="ray"');
});
