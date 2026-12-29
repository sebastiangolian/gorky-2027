import { describe, expect, it } from 'vitest';
import { html, safe } from '../src/core/html';
import { many, t } from '../src/core/lang';
import { newCampaign } from '../src/game/campaign';
import { Screens } from '../src/ui/screens';

const MARK = '<img src=x onerror="steal()">';

describe('what goes into a page', () => {
  it('is text, unless it was written as a mark', () => {
    expect(safe(MARK)).toBe('&lt;img src=x onerror=&quot;steal()&quot;&gt;');
    // Going through twice changes nothing.
    expect([safe(safe(MARK)), safe(7), safe('Tom & Jerry')]).toEqual([safe(MARK), '7', 'Tom & Jerry']);
    expect(t('Turn {turn}', { turn: MARK })).toBe(`Turn ${safe(MARK)}`);
    expect(many(MARK as unknown as number, '{n} star', '{n} stars')).toBe(`${safe(MARK)} stars`);
    expect(t('Turn {turn}', { turn: html('<b>3</b>') })).toBe('Turn <b>3</b>');
  });

  /** A page as it is written, without a screen to show it on, and with a mark in the place of every number. */
  const written = (name: 'title' | 'watched' | 'watches' | 'leaveWatch', ...args: unknown[]): string => {
    let page = '';
    const proto = Screens.prototype as unknown as Record<string, (...all: unknown[]) => unknown>;
    proto[name]!.call({ set: () => {}, cover: () => {}, cast: proto.cast, show: (_: string, text: string) => (page = text) }, ...args);
    return page;
  };

  it('holds for every number that a page of the watches or the title shows, also when nothing has looked at it before', () => {
    const kept = { mission: 'landfall', battle: { turn: MARK } };
    const campaign = { ...newCampaign('steady'), stars: { landfall: 3, toll: 1 } };
    const chance = { turns: [MARK], best: MARK, left: MARK, to: () => {} };
    const pages = [
      written('title', campaign, { mission: kept, watch: kept, today: MARK, riddles: 1, waits: false }, {}),
      written('title', campaign, { mission: null, watch: null, today: MARK, riddles: 1, waits: false }, {}),
      written('watched', MARK, 3, true, [], [{ kind: 'mara', turn: MARK, how: MARK }], { rewind: chance }, { theme: 'pier', tonight: true, fell: MARK }),
      written('leaveWatch', MARK, 'waits', {}), written('leaveWatch', MARK, 'over', {}),
    ];
    for (const page of pages) {
      expect(page).toContain('&lt;img');
      expect(page).not.toContain('<img src=x');
    }
  });
});
