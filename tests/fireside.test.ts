import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { newCampaign, type Campaign } from '../src/game/campaign';
import { witness, type Deed } from '../src/game/deeds';
import { gather, heard, listen, speakers, TALKS, waiting } from '../src/game/fireside';
import { CREW_KINDS, type CrewKind } from '../src/game/kinds';
import { ALL_MISSIONS } from '../src/game/missions';
import type { Battle, Command } from '../src/game/state';
import { TOLD_PL } from '../src/lang/pl';
import { readCampaign } from '../src/store';
import { declare, find, scene } from './helpers';

/** What has been done after one more command. */
const after = (b: Battle, command: Command): Battle => {
  const { battle, events } = run(b, command);
  if (events.length === 0) throw new Error(`Not allowed: ${JSON.stringify(command)}`);
  battle.deeds = witness(b, command, events, battle);
  return battle;
};
const strike = (b: Battle, who: CrewKind, attack: string, x: number, y: number): Battle => after(b, { do: 'attack', id: find(b, who).id, attack, at: { x, y } } as Command);
const deeds = (b: Battle): Deed[] => b.deeds!.done;
const weak = (b: Battle, who: CrewKind, hp: number): Battle => {
  find(b, who).hp = hp;
  return b;
};

describe('what is remembered of a battle', () => {
  it('who took a blow off whom, and whether it would have been the last one', () => {
    /** A Shuck is about to pinch Rook. Mara has a line on it. */
    const threat = (hp: number): Battle => {
      const b = weak(declare(scene(['.s.M.', '.R...']), 'shuck', 'pinch', { dir: 2 }), 'rook', hp);
      find(b, 'shuck').hp = 1;
      return strike(b, 'mara', 'harpoon', 1, 0);
    };
    expect(deeds(threat(8))).toEqual([{ what: 'cover', by: 'mara', to: 'rook', with: 'harpoon' }]);
    expect(deeds(threat(2))).toEqual([{ what: 'saved', by: 'mara', to: 'rook', with: 'harpoon' }]);
  });

  it('nothing for whoever helps only themselves', () => {
    const b = declare(scene(['.sM..']), 'shuck', 'pinch', { dir: 1 });
    find(b, 'shuck').hp = 1;
    expect(deeds(strike(b, 'mara', 'hook', 1, 0))).toEqual([]);
  });

  it('the life line, bandages, and a friend who stood in the way', () => {
    const line = declare(scene(['sR..D', '.....']), 'shuck', 'pinch', { dir: 1 });
    expect(deeds(strike(line, 'edda', 'rope', 1, 0))).toEqual([{ what: 'line', by: 'edda', to: 'rook', with: 'rope' }]);
    expect(deeds(strike(weak(scene(['JM...']), 'mara', 3), 'juno', 'patch', 1, 0))).toEqual([{ what: 'patch', by: 'juno', to: 'mara', with: 'patch' }]);
    const mishap = [{ what: 'mishap', by: 'mara', to: 'rook', with: 'hook' }];
    expect(deeds(strike(scene(['MR#..']), 'mara', 'hook', 1, 0))).toEqual(mishap);
    // The creature was thrown against him.
    expect(deeds(strike(scene(['MsR..']), 'mara', 'hook', 1, 0))).toEqual(mishap);
  });

  it('who was thrown into the water, and who stood nearest', () => {
    const ram = declare(scene(['h...R~', '....J.', 'M.....']), 'hullback', 'ram', { dir: 1 });
    expect(deeds(after(ram, { do: 'end' }))).toEqual([{ what: 'swim', by: 'juno', to: 'rook' }]);
  });

  it('a lamp that stays lit, and a creature that falls to its own', () => {
    const lamp = scene(['.Lk..', '..J..', '.....']);
    lamp.props[0]!.lit = true;
    find(lamp, 'wickeater').hp = 1;
    declare(lamp, 'wickeater', 'snuff', { dir: 3 });
    expect(deeds(strike(lamp, 'juno', 'knife', 2, 0))).toEqual([{ what: 'lamp', by: 'juno', with: 'knife' }]);
    const own = declare(scene(['ds...', '.....', '....M']), 'drudge', 'slam', { dir: 1 });
    find(own, 'shuck').hp = 1;
    expect(deeds(after(own, { do: 'end' }))).toEqual([{ what: 'own' }]);
  });

  it('who fell, and who dealt the last blow to a great creature', () => {
    const b = weak(declare(scene(['.sR..', '.....', '....M']), 'shuck', 'pinch', { dir: 1 }), 'rook', 1);
    expect(deeds(after(b, { do: 'end' }))).toEqual([{ what: 'fell', to: 'rook' }]);
    const last = scene(['.CJ..', 'M....'], { goal: { kind: 'hunt', foe: 'choir' } });
    find(last, 'choir').hp = 1;
    expect(deeds(strike(last, 'juno', 'knife', 1, 0))).toContainEqual({ what: 'great', by: 'juno', with: 'knife' });
  });

  it('who has only opened chests, and that nobody was hurt', () => {
    const b = scene(['R.$..', '....s', '....M'], { goal: { kind: 'clear' } });
    b.waves = {};
    find(b, 'shuck').hp = 1;
    const opened = after(b, { do: 'move', id: find(b, 'rook').id, to: { x: 2, y: 0 } });
    const won = strike(opened, 'mara', 'hook', 4, 1);
    expect(won.result).toBe('won');
    expect(deeds(won)).toEqual([{ what: 'chests', by: 'rook' }, { what: 'whole' }]);
  });

  it('nothing of a turn that was taken back, and no more than there is to know of a battle from an older version', () => {
    const before = declare(scene(['sR..D', '.....']), 'shuck', 'pinch', { dir: 1 });
    strike(before, 'edda', 'rope', 1, 0);
    expect(before.deeds).toBeUndefined();
    const later = { ...scene(['M...s'], { goal: { kind: 'clear' } }), turn: 4, waves: {} };
    find(later, 'shuck').hp = 1;
    expect(deeds(strike(later, 'mara', 'harpoon', 4, 0))).toEqual([]);
  });
});

/** A campaign with these people, in which the story has got to a mission. */
const campaign = (until = 'cottage', crew: readonly CrewKind[] = CREW_KINDS): Campaign => ({
  ...newCampaign('steady'), crew: Object.fromEntries(crew.map((kind) => [kind, { hp: 5, upgrades: [] }])),
  stars: Object.fromEntries(ALL_MISSIONS.slice(0, ALL_MISSIONS.findIndex(({ id }) => id === until) + 1).map(({ id }) => [id, 2])),
});
/** The end of a battle in which this happened. */
const fought = (done: Deed[], crew: readonly CrewKind[] = CREW_KINDS): Battle => ({ units: crew.map((kind) => ({ kind })), fallen: [], deeds: { done, opened: [], struck: [], hurt: true } }) as unknown as Battle;
const said = (before: Campaign, done: Deed[], crew?: readonly CrewKind[]): string | undefined => waiting(gather(before, fought(done, crew)))?.id;

describe('talks by the fire', () => {
  it('are between two people, short, and about somebody who is there', () => {
    expect(new Set(TALKS.map(({ id }) => id)).size).toBe(TALKS.length);
    for (const talk of TALKS) {
      const two = speakers(talk);
      expect(two.length, talk.id).toBe(2);
      expect(talk.lines.length, talk.id).toBeGreaterThanOrEqual(2);
      expect(talk.lines.length, talk.id).toBeLessThanOrEqual(4);
      for (const who of [talk.by, talk.to]) if (who) expect(two, talk.id).toContain(who);
      for (const id of [talk.from, talk.till]) if (id) expect(ALL_MISSIONS.map((mission) => mission.id), talk.id).toContain(id);
    }
    const pairs = new Set(TALKS.map((talk) => speakers(talk).sort().join()));
    expect(pairs.size).toBe(10);
  });

  it('each can be heard after what it is about', () => {
    for (const talk of TALKS) {
      const [one, two] = speakers(talk) as [CrewKind, CrewKind];
      const what = talk.when[0]!;
      const alone = ['great', 'lamp', 'chests'].includes(what);
      const by = talk.by ?? (talk.to === one ? two : one);
      const deed: Deed = ['own', 'whole'].includes(what) ? { what } : what === 'fell' ? { what, to: talk.to! } : { what, by, ...(alone ? {} : { to: talk.to ?? (by === one ? two : one) }), ...(talk.with ? { with: talk.with[0]! } : {}) };
      const bonds = { [[one, two].sort().join('+')]: 9 };
      // Everything else has been said.
      const before = { ...campaign(talk.from ?? 'cottage'), fire: { heard: TALKS.filter((other) => other !== talk).map(({ id }) => id), bonds } };
      expect(said(before, [deed]), talk.id).toBe(talk.id);
      expect(said({ ...before, fire: { heard: TALKS.map(({ id }) => id), bonds } }, [deed])).toBeUndefined();
    }
  });

  it('are not all about the same', () => {
    const saved: Deed = { what: 'saved', by: 'mara', to: 'rook', with: 'hook' };
    expect(said(campaign(), [saved])).toBe('oil');
    expect(said(campaign(), [{ ...saved, to: 'hessel' }])).toBe('old');
    // What weighs more comes first.
    expect(said(campaign(), [{ what: 'whole' }, saved, { what: 'fell', to: 'rook' }])).toBe('anchor');
    expect(said(campaign(), [])).toBeUndefined();
  });

  it('nobody speaks who was not there, or whom the others have not met', () => {
    const deed: Deed = { what: 'own' };
    expect(said(campaign(), [deed], ['mara', 'rook'])).toBe('first');
    expect(said(campaign('road', ['mara', 'rook']), [deed])).toBe('first');
    for (const talk of TALKS) expect(said({ ...campaign('road', ['mara', 'rook']), fire: { heard: ['oil', 'first'], bonds: {} } }, [{ what: talk.when[0]!, ...(talk.by ? { by: talk.by } : {}), ...(talk.to ? { to: talk.to } : {}) }], ['mara', 'rook'])).not.toBe(speakers(talk).some((who) => who !== 'mara' && who !== 'rook') ? talk.id : '');
  });

  it('nobody worries about the lamp when it burns, and Rook keeps his secret until he has told it', () => {
    const saved: Deed = { what: 'saved', by: 'rook', to: 'hessel', with: 'rivet' };
    expect(said(campaign('cottage'), [saved])).toBe('bottle');
    expect(said(campaign('lamp'), [saved])).toBeUndefined();
    const both: Deed = { what: 'cover', by: 'edda', to: 'rook', with: 'rope' };
    const fire = { heard: ['sleeve'], bonds: {} };
    expect(said({ ...campaign('tide'), fire }, [both])).toBeUndefined();
    expect(said({ ...campaign('nine'), fire }, [both])).toBe('page');
  });

  it('those who have been through a lot together talk differently', () => {
    const saved: Deed = { what: 'cover', by: 'mara', to: 'rook', with: 'hook' };
    let now = campaign();
    const heardOf: (string | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
      now = gather(now, fought([saved]));
      heardOf.push(waiting(now)?.id);
      now = listen(now);
    }
    // After an evening by the fire there is a quiet one, unless something special happens.
    expect(heardOf).toEqual(['oil', undefined, 'paper', undefined]);
    expect(heard(now).map(({ id }) => id)).toEqual(['oil', 'paper']);
    const evening = listen(gather(campaign(), fought([saved])));
    expect(said(evening, [{ what: 'cover', by: 'rook', to: 'juno', with: 'rivet' }])).toBeUndefined();
    expect(said(evening, [{ what: 'saved', by: 'rook', to: 'juno', with: 'rivet' }])).toBe('behind');
  });

  it('whoever does not listen has missed it for now, and can be told another time', () => {
    const saved: Deed = { what: 'cover', by: 'mara', to: 'rook', with: 'hook' };
    const now = gather(campaign(), fought([saved]));
    expect(waiting(gather(now, fought([])))).toBeUndefined();
    expect(waiting(gather(gather(now, fought([])), fought([saved])))?.id).toBe('oil');
    expect(listen(gather(now, fought([])))).toEqual(gather(now, fought([])));
  });

  it('old and damaged games are still read', () => {
    const old = JSON.parse(JSON.stringify(campaign())) as Record<string, unknown>;
    expect(readCampaign(old)!.fire).toBeUndefined();
    expect(heard(readCampaign(old)!)).toEqual([]);
    const now = gather(campaign(), fought([{ what: 'own' }]));
    expect(readCampaign(JSON.parse(JSON.stringify(now)))!.fire).toEqual(now.fire);
    expect(readCampaign({ ...old, fire: { waits: 'nothing', heard: ['oil', 'oil', 7, 'gone'], bonds: { 'mara+rook': 'x', 'juno+mara': 2 } } })!.fire).toEqual({ heard: ['oil'], bonds: { 'juno+mara': 2 } });
    expect(readCampaign({ ...old, fire: { waits: 'oil', heard: ['oil'] } })!.fire).toEqual({ heard: ['oil'], bonds: {} });
    expect(readCampaign({ ...old, fire: 'yes' })!.fire).toBeUndefined();
  });

  it('nobody says in Polish whether Juno is a woman or a man', () => {
    for (const { id, lines } of TALKS.filter((talk) => speakers(talk).includes('juno'))) for (const [who, text] of lines) {
      // Past tenses and "I would" about oneself, or about whoever listens.
      expect(TOLD_PL[text], id).not.toMatch(who === 'juno' ? /[łl](am|em|abym|bym)(?!\p{L})/u : /[łl](aś|eś|abyś|byś)(?!\p{L})/u);
    }
  });
});
