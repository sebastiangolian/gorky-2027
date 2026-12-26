import { describe, expect, it } from 'vitest';
import { RIDDLES } from '../src/game/riddles';
import { newCampaign } from '../src/game/campaign';
import { letters, packed, TALKS } from '../src/game/fireside';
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

  it('knows everything that was said by the fire, in little room, and still reads a code from before that', () => {
    expect(new Set(TALKS.map(({ id }) => letters(id))).size).toBe(TALKS.length);
    const pairs = ['mara+rook', 'juno+mara', 'juno+rook', 'hessel+mara', 'hessel+rook', 'hessel+juno', 'edda+mara', 'edda+rook', 'edda+juno', 'edda+hessel'];
    const fire = { heard: TALKS.map(({ id }) => id), rests: true as const, bonds: Object.fromEntries(pairs.map((pair) => [pair, 3])) };
    const rest = { daily: null, feats: [], riddles: [], today: null };
    const [plain, full] = [pack({ campaign, ...rest }), pack({ campaign: { ...campaign, fire }, ...rest })];
    expect(unpack(full)!.campaign.fire).toEqual(fire);
    expect(full.length - plain.length).toBeLessThan(400);
    // Older codes had them in full.
    const old = `SALT1-${btoa(JSON.stringify({ campaign: { ...campaign, fire }, ...rest })).replace(/=+$/, '')}`;
    expect(unpack(old)!.campaign.fire).toEqual(fire);
    expect(packed({ heard: [], bonds: {} })).toEqual({ heard: '', bonds: {} });
    expect(unpack(pack({ campaign: { ...campaign, fire: { heard: [], bonds: {} } }, ...rest }))!.campaign.fire).toEqual({ heard: [], bonds: {} });
  });

  it('is refused when a part is missing or it is something else', () => {
    const code = pack({ campaign, daily, feats, riddles, today: daily });
    for (const bad of ['', 'hello', 'SALT1-', code.slice(0, -30), code.slice(6), code.replace('SALT1-', 'SALT1-xx'), `SALT1-${btoa('{"campaign":{}}')}`]) expect(unpack(bad), bad.slice(0, 20)).toBeNull();
  });
});
