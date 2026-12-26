import { describe, expect, it } from 'vitest';
import { RIDDLES } from '../src/game/riddles';
import { newCampaign } from '../src/game/campaign';
import { pack, unpack } from '../src/travel';

const campaign = { ...newCampaign('grim'), salvage: 7, stars: { landfall: 3 }, met: ['shuck' as const], learned: ['walk'] };
const daily = { day: '2027-01-02', best: 9, streak: 2, record: 14 };
const feats = ['dark' as const, 'drown' as const];

const riddles = [RIDDLES[0]!.id];

describe('a game as a line of text', () => {
  it('comes back as it was, also from the middle of a message with broken lines', () => {
    const code = pack({ campaign, daily, feats, riddles, today: daily });
    expect(unpack(code)).toEqual({ campaign, daily, feats, riddles, today: daily });
    expect(unpack(pack({ campaign, daily: null, feats: [], riddles: [], today: null }))).toEqual({ campaign, daily: null, feats: [], riddles: [], today: null });
    expect(unpack(` ${code.replace(/.{60}/g, '$&\n')}\n`)).toEqual({ campaign, daily, feats, riddles, today: daily });
  });

  it('is refused when a part is missing or it is something else', () => {
    const code = pack({ campaign, daily, feats, riddles, today: daily });
    for (const bad of ['', 'hello', 'SALT1-', code.slice(0, -30), code.slice(6), code.replace('SALT1-', 'SALT1-xx'), `SALT1-${btoa('{"campaign":{}}')}`]) expect(unpack(bad), bad.slice(0, 20)).toBeNull();
  });
});
