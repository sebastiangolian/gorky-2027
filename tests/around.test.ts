import { describe, expect, it } from 'vitest';
import { remark } from '../src/barks';
import { run } from '../src/game/battle';
import { buy, canSpend, chestsIn, changeLine, crewChange, leadsTo, newCampaign, see, wanting, type Campaign } from '../src/game/campaign';
import { dareById, DARES } from '../src/game/dares';
import { HELPS } from '../src/game/helps';
import { FOES } from '../src/game/kinds';
import { ALL_MISSIONS, STORY } from '../src/game/missions';
import { held, reckonDaily, reckonWatch } from '../src/game/records';
import { nextRiddle, RIDDLES } from '../src/game/riddles';
import { PL, TOLD_PL } from '../src/lang/pl';
import { readCampaign } from '../src/store';
import { person } from '../src/ui/film';
import { furniture, TALKERS } from '../src/ui/home';
import { find, scene } from './helpers';

/** Everybody who has come by then, and everything before it won. */
const before = (id: string): Campaign => {
  const at = STORY.findIndex((mission) => mission.id === id);
  const won = STORY.slice(0, at);
  const crew = Object.fromEntries(['mara', 'rook', ...won.flatMap(({ joins }) => (joins ? [joins] : []))].map((kind) => [kind, { hp: 99, upgrades: [] }]));
  return { ...newCampaign('steady'), crew, stars: Object.fromEntries(won.map((mission) => [mission.id, 3])) };
};

describe('a night watch that is over', () => {
  it('counts the turns that were held, for the watch of the day and for the others', () => {
    expect(held({ turn: 11 })).toBe(10);
    // The first watch of a night beats nothing, and neither does the first one ever.
    expect(reckonDaily(null, '2026-12-28', 10)).toEqual({ record: { day: '2026-12-28', best: 10, streak: 1, record: 10 }, best: false });
    expect(reckonDaily({ day: '2026-12-27', best: 2, streak: 1, record: 2 }, '2026-12-28', 10).best).toBe(false);
    expect(reckonDaily({ day: '2026-12-28', best: 2, streak: 1, record: 2 }, '2026-12-28', 10).best).toBe(true);
    expect(reckonDaily({ day: '2026-12-28', best: 12, streak: 1, record: 12 }, '2026-12-28', 10).best).toBe(false);
    // Nothing was held: no night in a row.
    expect(reckonDaily(null, '2026-12-28', 0)).toEqual({ record: null, best: false });
    const campaign = { ...newCampaign('steady'), watch: 4 };
    expect(reckonWatch(campaign, 'watch', 10)).toMatchObject({ best: true, campaign: { watch: 10 } });
    expect(reckonWatch(campaign, 'watch', 3)).toEqual({ campaign, best: false });
    expect(reckonWatch(campaign, 'sea', 3)).toMatchObject({ best: false, campaign: { sea: 3, watch: 4 } });
  });
});

describe('the crew of the next mission', () => {
  it('is told of when it is another one than the last time', () => {
    const change = crewChange(before('ebb'))!;
    expect(change).toMatchObject({ stays: ['hessel'], comes: ['edda'] });
    expect(changeLine(change)).toBe('Hessel stays in the camp. Edda comes with you.');
    expect(crewChange(before('boilers'))).toBeNull();
    expect(crewChange(before('landfall'))).toBeNull();
    for (let i = 1; i < STORY.length; i++) {
      const [last, next] = [STORY[i - 1]!, STORY[i]!];
      const same = [...last.crew].sort().join() === [...next.crew].sort().join();
      expect(crewChange(before(next.id)) === null, next.id).toBe(same);
    }
  });
});

describe('what would be of use on a mission', () => {
  const pump = HELPS.filter(({ kind }) => kind === 'pump');

  it('is said with the place where it is, and a tap can lead there', () => {
    const campaign = before('cisterns');
    expect(wanting(campaign, pump)).toBe('a pump (The Bell Rope)');
    expect(leadsTo(campaign, pump)).toBe('rope');
  });

  it('is not said of a place that is on no chart yet, and two places are chosen on the card', () => {
    const nine = HELPS.filter(({ from }) => from === 'shift');
    expect(wanting(before('cisterns'), nine)).not.toContain('(');
    expect(leadsTo(before('cisterns'), nine)).toBeNull();
    expect(leadsTo(before('cisterns'), HELPS.filter(({ to }) => to === 'lamp'))).toBeNull();
  });
});

describe('the camp', () => {
  it('shines for what has not been seen there, and no longer', () => {
    const campaign = { ...before('cisterns'), salvage: 3 };
    expect(canSpend(campaign)).toBe(true);
    const seen = see(campaign);
    expect(canSpend(seen)).toBe(false);
    expect(canSpend({ ...seen, salvage: 2 })).toBe(false);
    // More salvage brings something that could not be had before.
    expect(canSpend({ ...seen, salvage: 5 })).toBe(true);
    expect(canSpend(see(buy({ ...seen, salvage: 5 }, 'mara-hook')))).toBe(false);
    expect(readCampaign(JSON.parse(JSON.stringify(seen)))?.seen).toEqual(seen.seen);
  });
});

describe('the riddle after this one', () => {
  const campaign = { ...newCampaign('steady'), stars: Object.fromEntries(STORY.map(({ id }) => [id, 3])) };

  it('is the next unsolved one down the list, and then from its beginning', () => {
    const solved = RIDDLES.map(({ id }) => id).filter((_, i) => i !== 2 && i !== 13);
    expect(nextRiddle(campaign, solved, RIDDLES[12]!)).toBe(RIDDLES[13]);
    expect(nextRiddle(campaign, [...solved, RIDDLES[13]!.id], RIDDLES[13]!)).toBe(RIDDLES[2]);
    expect(nextRiddle(campaign, RIDDLES.map(({ id }) => id), RIDDLES[13]!)).toBeUndefined();
  });
});

describe('by the fire', () => {
  it('the two who talk are in the room, and nobody else', () => {
    const things = ['photo', 'lanterns', 'gramophone', 'chair', 'cat'];
    const talk = furniture(things, false, ['juno', 'edda']);
    expect(talk).toContain(person('juno', ...TALKERS[0]!, 1.6));
    expect(talk).toContain(person('edda', ...TALKERS[1]!, 1.6));
    expect(talk.match(/<image href/g)).toHaveLength(2);
    expect(furniture([], false, ['juno', 'edda']).match(/<image href/g)).toHaveLength(2);
    expect(furniture(things, false, ['hessel', 'mara']).match(/<image href/g)).toHaveLength(2);
  });
});

describe('what is said', () => {
  it('about a lamp rules out the corner', () => {
    expect(PL['Stand next to it, not diagonally, and tap it to light it.']).toContain('nie na ukos');
  });

  it('about three or more creatures does not count to two', () => {
    const b = scene(['.......', '..sMs..', '...s...', '.R.....']);
    for (const unit of b.units) if (unit.side === 'foe') unit.hp = 1;
    const swing = { do: 'attack' as const, id: find(b, 'mara').id, attack: 'anchor' as const, at: { x: 3, y: 0 } };
    const { battle, events } = run({ ...b, goal: { kind: 'survive', turns: 9 } }, swing);
    expect(events.filter(({ t }) => t === 'die')).toHaveLength(3);
    const words = remark(b, swing, events, battle, new Set(), { chance: () => 0 });
    expect(words?.text).toBe('Clear the deck. All of it.');
    expect(TOLD_PL['Cheaper by the dozen.']).toBe('Hurtem taniej.');
  });
});

describe('what a dare pays', () => {
  const all = Object.values(DARES).flat();

  it('is 1 to 3, and more for what is hard', () => {
    for (const { id, pays } of all) expect([1, 2, 3], id).toContain(pays);
    // Six creatures for the sea is no small thing, and what drives the bot to despair is worth the most.
    expect(dareById('cisterns-drown')!.pays).toBe(2);
    expect(dareById('channel-lamps')!.pays).toBe(3);
    expect(dareById('toll-few')!.pays).toBe(1);
  });

  it('leaves what a whole game brings about where it was: 243', () => {
    const missions = ALL_MISSIONS.reduce((sum, mission) => sum + 4 + chestsIn(mission) + (mission.goal.kind === 'hunt' && FOES[mission.goal.foe].boss ? 2 : 0), 0);
    const whole = missions + all.reduce((sum, { pays }) => sum + pays, 0);
    expect(Math.abs(whole - 243)).toBeLessThanOrEqual(24);
  });
});
