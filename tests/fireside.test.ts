import { describe, expect, it } from 'vitest';
import { run } from '../src/game/battle';
import { newCampaign, type Campaign } from '../src/game/campaign';
import { witness, type Deed } from '../src/game/deeds';
import { gather, heard, listen, mourn, speakers, TALKS, waiting } from '../src/game/fireside';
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
/** The turn is over, and help that was given in it has held. */
const over = (b: Battle): Battle => after(b, { do: 'end' });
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
    expect(deeds(over(threat(8)))).toEqual([{ what: 'cover', by: 'mara', to: 'rook', with: 'harpoon' }]);
    expect(deeds(over(threat(2)))).toEqual([{ what: 'saved', by: 'mara', to: 'rook', with: 'harpoon' }]);
  });

  it('nothing for whoever helps only themselves', () => {
    const b = declare(scene(['.sM..']), 'shuck', 'pinch', { dir: 1 });
    find(b, 'shuck').hp = 1;
    expect(deeds(over(strike(b, 'mara', 'hook', 1, 0)))).toEqual([]);
  });

  it('the life line, bandages, and a friend who stood in the way', () => {
    const line = declare(scene(['sR..D', '.....']), 'shuck', 'pinch', { dir: 1 });
    expect(deeds(over(strike(line, 'edda', 'rope', 1, 0)))).toEqual([{ what: 'line', by: 'edda', to: 'rook', with: 'rope' }]);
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
    expect(deeds(over(strike(lamp, 'juno', 'knife', 2, 0)))).toEqual([{ what: 'lamp', by: 'juno', with: 'knife' }]);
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

describe('help that counts', () => {
  const end = { do: 'end' } as const;
  /** Rook is about to lose 2, and Mara takes the creature away. */
  const helped = (): Battle => {
    const b = declare(scene(['.s.M.', '.R...', '.....']), 'shuck', 'pinch', { dir: 2 });
    find(b, 'shuck').hp = 1;
    return strike(b, 'mara', 'harpoon', 1, 0);
  };
  it('is written down when the turn is over, and not if it came to nothing', () => {
    const b = helped();
    expect(deeds(b)).toEqual([]);
    // Also after a break in between.
    const again = JSON.parse(JSON.stringify(b)) as Battle;
    expect(deeds(after(again, end))).toEqual([{ what: 'cover', by: 'mara', to: 'rook', with: 'harpoon' }]);
    expect(after(again, end).deeds!.hopes).toBeUndefined();
    // Something else gets him in the same turn.
    const ring = { ...again, marks: [{ x: 1, y: 1, foe: 'shuck' as const }] };
    expect(deeds(after(ring, end))).toEqual([]);
    // Hurt by a friend on the way.
    const mishap = structuredClone(again);
    Object.assign(find(mishap, 'mara'), { x: 0, y: 1, acted: false });
    expect(deeds(after(strike(mishap, 'mara', 'hook', 1, 1), end))).toEqual([{ what: 'mishap', by: 'mara', to: 'rook', with: 'hook' }]);
  });

  it('is a lamp only if it still burns', () => {
    const b = scene(['.Lk..', '..J..', '.....']);
    b.props[0]!.lit = true;
    find(b, 'wickeater').hp = 1;
    declare(b, 'wickeater', 'snuff', { dir: 3 });
    const kept = strike(b, 'juno', 'knife', 2, 0);
    expect(deeds(kept)).toEqual([]);
    expect(deeds(after(kept, end))).toEqual([{ what: 'lamp', by: 'juno', with: 'knife' }]);
    expect(deeds(after({ ...kept, props: kept.props.map((prop) => ({ ...prop, lit: false })) }, end))).toEqual([]);
  });

  it('a creature that burns after another one has blown itself up did not fall to its own', () => {
    // The Burr is the last one to strike.
    const b = declare(scene(['s...b', '.....', '.M...']), 'burr', 'burst', { dir: 1 });
    find(b, 'shuck').hp = 1;
    b.fire[0] = 2;
    const { events } = run(b, end);
    expect(events.filter(({ t }) => t === 'die').length).toBe(2);
    expect(deeds(after(b, end))).toEqual([]);
  });

  it('whoever pulls a creature about has touched it', () => {
    const b = scene(['D..s.', '.....', 'M....']);
    expect(strike(b, 'edda', 'rope', 3, 0).deeds!.struck).toEqual(['edda']);
    const wet = scene(['D~.s.', '.....', 'M....']);
    expect(strike(wet, 'edda', 'rope', 3, 0).deeds!.struck).toEqual(['edda']);
  });
});

/** A campaign with these people, in which the story has got to a mission. */
const campaign = (until = 'cottage', crew: readonly CrewKind[] = CREW_KINDS): Campaign => ({
  ...newCampaign('steady'), crew: Object.fromEntries(crew.map((kind) => [kind, { hp: 5, upgrades: [] }])),
  stars: Object.fromEntries(ALL_MISSIONS.slice(0, ALL_MISSIONS.findIndex(({ id }) => id === until) + 1).map(({ id }) => [id, 2])),
});
/** The end of a battle in which this happened. */
const fought = (done: Deed[], crew: readonly CrewKind[] = CREW_KINDS): Battle => ({ units: crew.map((kind) => ({ kind })), fallen: [], deeds: { done, opened: [], struck: [], hurt: true } }) as unknown as Battle;
/** After another night, in a place of which there is nothing to say. */
const evening = (before: Campaign, done: Deed[] = [], id = 'patience', first = true): Campaign => gather(before, { id }, fought(done), first);
const said = (before: Campaign, done: Deed[], crew?: readonly CrewKind[]): string | undefined => waiting(gather(before, { id: 'patience' }, fought(done, crew)))?.id;

describe('talks by the fire', () => {
  it('are between two people, short, and about somebody who is there', () => {
    expect(new Set(TALKS.map(({ id }) => id)).size).toBe(TALKS.length);
    for (const talk of TALKS) {
      const two = speakers(talk);
      expect(two.length, talk.id).toBe(2);
      expect(talk.lines.length, talk.id).toBeGreaterThanOrEqual(2);
      expect(talk.lines.length, talk.id).toBeLessThanOrEqual(4);
      for (const who of [talk.by, talk.to]) if (who) expect(two, talk.id).toContain(who);
      for (const id of [talk.from, talk.till, talk.at]) if (id) expect(ALL_MISSIONS.map((mission) => mission.id), talk.id).toContain(id);
    }
    const pairs = new Set(TALKS.map((talk) => speakers(talk).sort().join()));
    expect(pairs.size).toBe(10);
  });

  it('each can be heard after what it is about', () => {
    for (const talk of TALKS) {
      const [one, two] = speakers(talk) as [CrewKind, CrewKind];
      if (talk.lost || talk.at || talk.end) continue;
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
    for (const id of ['patience', 'cargo', 'boy', 'office']) {
      now = evening(now, [saved], id);
      heardOf.push(waiting(now)?.id);
      now = listen(now);
    }
    // After an evening by the fire there is a quiet one, unless something special happens.
    expect(heardOf).toEqual(['oil', undefined, 'paper', undefined]);
    expect(heard(now).map(({ id }) => id)).toEqual(['oil', 'paper']);
    const after = listen(evening(campaign(), [saved]));
    expect(said(after, [{ what: 'cover', by: 'rook', to: 'juno', with: 'rivet' }])).toBeUndefined();
    expect(said(after, [{ what: 'saved', by: 'rook', to: 'juno', with: 'rivet' }])).toBe('behind');
  });

  it('whoever does not listen has missed it for now, and can be told another time', () => {
    const saved: Deed = { what: 'cover', by: 'mara', to: 'rook', with: 'hook' };
    const now = evening(campaign(), [saved]);
    expect(waiting(evening(now, [], 'cargo'))).toBeUndefined();
    expect(waiting(evening(evening(now, [], 'cargo'), [saved], 'boy'))?.id).toBe('oil');
    expect(listen(evening(now, [], 'cargo'))).toEqual(evening(now, [], 'cargo'));
  });

  it('whoever tries the same mission again at once finds them still sitting there, and it was one night', () => {
    const saved: Deed = { what: 'cover', by: 'mara', to: 'rook', with: 'hook' };
    const now = evening(campaign(), [saved]);
    const again = evening(now, [], 'patience', false);
    expect(waiting(again)?.id).toBe('oil');
    // Something greater, and they talk about that.
    expect(waiting(evening(now, [{ what: 'fell', to: 'rook' }], 'patience', false))?.id).toBe('anchor');
    const often = [1, 2, 3, 4].reduce((one) => evening(one, [saved], 'patience', false), now);
    expect(often.fire!.bonds).toEqual({ 'mara+rook': ['patience'] });
    expect(['cargo', 'boy', 'office'].reduce((one, id) => evening(one, [saved], id), often).fire!.bonds).toEqual({ 'mara+rook': 3 });
    // The place itself is only worth a word the first time.
    expect(waiting(evening(campaign('lamp'), [], 'ebb'))?.id).toBe('sand');
    expect(waiting(evening(campaign('lamp'), [], 'ebb', false))).toBeUndefined();
  });

  it('nobody carried anybody home who had fallen as well', () => {
    const fell = (to: CrewKind, fallen: CrewKind[]): string | undefined => waiting(gather(campaign('legs'), { id: 'patience' }, { ...fought([{ what: 'fell', to }]), fallen }))?.id;
    expect([fell('rook', ['rook']), fell('mara', ['mara']), fell('juno', ['juno'])]).toEqual(['anchor', 'minutes', 'quiet']);
    expect([fell('rook', ['rook', 'mara']), fell('mara', ['rook', 'mara']), fell('juno', ['juno', 'mara', 'edda'])]).toEqual([undefined, undefined, undefined]);
    // Edda sat there, if Mara could not.
    expect(fell('juno', ['mara', 'juno'])).toBe('passed');
  });

  /** The first win in a place, with nothing else to say about it. */
  const there = (before: Campaign, id: string, done: Deed[] = []): Campaign => evening({ ...before, stars: { ...before.stars, [id]: 3 } }, done, id);

  it('some are about the place, on the first evening after it, and only there', () => {
    const about = TALKS.filter(({ at, lost }) => at && !lost);
    expect(about.map(({ at }) => at)).toEqual(['ebb', 'wrecks', 'legs', 'tide']);
    for (const { id, at, lines } of about) {
      expect(waiting(there(campaign('lamp'), at!))?.id).toBe(id);
      // Whoever speaks of it has been there.
      for (const who of speakers({ lines })) expect(ALL_MISSIONS.find((mission) => mission.id === at)!.crew).toContain(who);
      // Another time, somewhere else, or after an evening with a talk.
      expect(waiting(evening(campaign('nine')))).toBeUndefined();
      expect(waiting(there(campaign('lamp'), 'channel'))).toBeUndefined();
      expect(waiting(there({ ...campaign('lamp'), fire: { heard: ['oil'], rests: true, bonds: {} } }, at!))).toBeUndefined();
    }
    // More than an ordinary good deed, less than a life.
    expect(waiting(there(campaign('lamp'), 'wrecks', [{ what: 'cover', by: 'mara', to: 'rook', with: 'hook' }]))?.id).toBe('ships');
    expect(waiting(there(campaign('lamp'), 'wrecks', [{ what: 'saved', by: 'mara', to: 'rook', with: 'hook' }]))?.id).toBe('oil');
  });

  it('old and damaged games are still read', () => {
    const old = JSON.parse(JSON.stringify(campaign())) as Record<string, unknown>;
    expect(readCampaign(old)!.fire).toBeUndefined();
    expect(heard(readCampaign(old)!)).toEqual([]);
    const now = evening(campaign(), [{ what: 'own' }]);
    expect(now.fire).toMatchObject({ waits: 'first', of: 'patience' });
    expect(readCampaign(JSON.parse(JSON.stringify(now)))!.fire).toEqual(now.fire);
    expect(readCampaign({ ...old, fire: { waits: 'nothing', heard: ['oil', 'oil', 7, 'gone'], bonds: { 'mara+rook': 'x', 'juno+mara': 2 }, lost: ['legs', 3, 'legs'] } })!.fire).toEqual({ heard: ['oil'], bonds: { 'juno+mara': 2 }, lost: ['legs'] });
    expect(readCampaign({ ...old, fire: { heard: [], bonds: { 'mara+rook': ['road', 5, 'toll'], 'juno+mara': 40, 'juno+rook': {} } } })!.fire).toEqual({ heard: [], bonds: { 'mara+rook': ['road', 'toll'], 'juno+mara': 3 } });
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

describe('after a defeat', () => {
  /** One turn more, in which these fall to rings under their feet. */
  const lose = (b: Battle, ...who: CrewKind[]): Battle => {
    const now = structuredClone(b);
    for (const kind of who) find(now, kind).hp = 1;
    now.marks = who.map((kind) => ({ x: find(now, kind).x, y: find(now, kind).y, foe: 'shuck' as const }));
    return after(now, { do: 'end' });
  };
  const how = (b: Battle): string[] => deeds(b).map(({ what, to }) => (what === 'first' ? `first ${to}` : what)).filter((what) => what !== 'fell');
  const TALKED = { mara: 5, rook: 5, juno: 5, hessel: 5, edda: 5 };
  const start = (): Campaign => ({ ...campaign('cottage'), crew: Object.fromEntries(Object.entries(TALKED).map(([kind, hp]) => [kind, { hp, upgrades: [] }])) });
  const told = (b: Battle, id = 'choir', before = start()): string | undefined => waiting(mourn(before, { id }, b))?.id;

  it('it is known whether they all fell, and who was the first', () => {
    const b = scene(['M...R', '..J..', '.....']);
    expect(how(lose(b, 'mara', 'rook', 'juno'))).toEqual(['all']);
    expect(how(lose(lose(b, 'mara'), 'rook', 'juno'))).toEqual(['all', 'first mara']);
    // Two at once, and nobody was the first. Of two people the other one did not do much afterwards.
    expect(how(lose(lose(b, 'mara', 'juno'), 'rook'))).toEqual(['all']);
    expect(how(lose(lose(scene(['M...R', '.....']), 'mara'), 'rook'))).toEqual(['all']);
    // A battle from an older version does not know how the first one fell.
    const { falls: _, ...old } = lose(b, 'mara');
    expect(how(lose(old, 'rook', 'juno'))).toEqual(['all']);
  });

  it('whether something was broken, a lamp had just gone out, or the sea was faster', () => {
    const ward = declare(scene(['.sW..', '.....', '....M'], { ward: 'engine' }), 'shuck', 'pinch', { dir: 1 });
    ward.props[0]!.hp = 1;
    expect(how(after(ward, { do: 'end' }))).toEqual(['broken']);
    const lamp = declare(scene(['.kL..', '.....', '....M']), 'wickeater', 'snuff', { dir: 1 });
    lamp.props[0]!.lit = true;
    const out = after(lamp, { do: 'end' });
    expect(out.deeds!.out).toBe(1);
    expect(how(lose(out, 'mara'))).toEqual(['all', 'out']);
    expect(how(lose({ ...out, turn: 9 }, 'mara'))).toEqual(['all']);
    const low = scene(['s....', '.....', '.....', 'M....'], { flood: 1 });
    find(low, 'mara').hp = 2;
    expect(how(after(low, { do: 'end' }))).toEqual(['all', 'sea']);
  });

  it('somebody says something that fits, once for every mission, and not two evenings in a row', () => {
    const all = fought([{ what: 'all' }]);
    const first = fought([{ what: 'all' }, { what: 'first', to: 'mara' }]);
    expect(told(all)).toBe('plan');
    expect(told(first)).toBe('after');
    expect(told(fought([{ what: 'all' }, { what: 'first', to: 'rook' }]))).toBe('plan');
    expect(told(fought([{ what: 'all' }, { what: 'out' }]))).toBe('half');
    expect(told(fought([{ what: 'all' }, { what: 'out' }, { what: 'sea' }]))).toBe('faster');
    expect(told(fought([{ what: 'broken' }]), 'raking', { ...start(), stars: {} })).toBe('night');
    // The bell is no engine.
    expect(told(fought([{ what: 'broken' }]), 'rope')).toBe('plan');
    expect(told(fought([]))).toBeUndefined();

    const once = mourn(start(), { id: 'choir' }, all);
    expect(once.fire!.lost).toEqual(['choir']);
    expect(mourn(once, { id: 'choir' }, first)).toBe(once);
    const after = listen(once);
    expect(mourn(after, { id: 'choir' }, first)).toBe(after);
    expect(told(first, 'cisterns', after)).toBeUndefined();
    expect(told(first, 'cisterns', evening(after))).toBe('after');
    // An evening after a win does not keep them from it. Whoever has won there before knows how it goes.
    expect(told(all, 'choir', { ...start(), fire: { heard: ['oil'], rests: true, bonds: {} } })).toBe('pencil');
    expect(told(all, 'cottage')).toBeUndefined();
  });

  it('what is said after a win and after a defeat never gets mixed up', () => {
    const sad = TALKS.filter(({ lost }) => lost);
    expect(sad.length).toBe(6);
    const all: Deed[] = [...new Set(TALKS.flatMap(({ when }) => when))].flatMap((what) => CREW_KINDS.map((kind) => ({ what, by: kind, to: kind })));
    const rest = (lost: boolean) => ({ ...start(), fire: { heard: TALKS.filter((talk) => (talk.lost ?? false) === lost).map(({ id }) => id), bonds: {} } });
    expect(waiting(evening(rest(false), all, 'choir'))).toBeUndefined();
    expect(waiting(mourn(rest(true), { id: 'choir' }, fought(all)))).toBeUndefined();
    // When the mission is won after all, nobody goes on about the defeat.
    const lost = mourn(start(), { id: 'choir' }, fought([{ what: 'all' }]));
    expect(waiting(lost)?.id).toBe('plan');
    expect(waiting(evening(lost, [], 'choir'))).toBeUndefined();
    // It is over, so nobody has to remember it.
    expect(evening(lost, [], 'choir').fire!.lost).toBeUndefined();
  });
});
