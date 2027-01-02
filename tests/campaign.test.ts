import { describe, expect, it } from 'vitest';
import { Screens } from '../src/ui/screens';
import { buy, changeLevel, changeLevelAmidBattle, crewFor, easier, DARKER, fighter, finish, giveBack, harder, smooth, isBegun, isOpen, lampBurns, lose, unlose, maxHp, newCampaign, nextFor, nextMission, treat, UPGRADES, type Campaign } from '../src/game/campaign';
import { CREW, WARDS } from '../src/game/kinds';
import { ALL_MISSIONS, EBB_ASIDE, EBB_MISSIONS, MISSIONS, STORY, SIDE_MISSIONS, missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import { beside } from '../src/ui/screens';
import { distances, terrain, wardOf } from '../src/game/board';
import { DEFAULTS, load, loadBattle, loadDefeat, moveOldWatch, readCampaign, save, saveBattle } from '../src/store';
import { pack } from '../src/travel';
import { game } from './helpers';

describe.each(ALL_MISSIONS.map((mission) => [mission.name, mission] as const))('%s', (_, mission) => {
  const battle = createBattle(mission, mission.crew.map(recruit), 1);

  it('has a place for everybody', () => {
    expect(battle.units.filter((unit) => unit.side === 'crew').map((unit) => unit.kind).sort()).toEqual([...mission.crew].sort());
    // The arc and the labels need a board that fits a phone, and the shader has room for 128 cells.
    expect(battle.w).toBe(7);
    expect(battle.h).toBeLessThanOrEqual(11);
  });

  it('lets people reach every crate, lamp and exit', () => {
    const crew = battle.units.filter((unit) => unit.side === 'crew');
    const far = distances(battle, crew[0]!, crew.slice(0, 1).map(({ x, y }) => ({ x, y })));
    const near = (x: number, y: number): number => Math.min(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => far[(y + dy!) * battle.w + x + dx!] ?? Infinity));
    for (const prop of battle.props) expect(near(prop.x, prop.y), `${prop.kind} at ${prop.x},${prop.y}`).toBeLessThan(Infinity);
    for (const unit of crew) expect(near(unit.x, unit.y), unit.kind).toBeLessThan(Infinity);
    if (mission.goal.kind === 'exit') {
      const exits = battle.terrain.flatMap((kind, i) => (kind === 'exit' ? [i] : []));
      expect(exits.length).toBeGreaterThanOrEqual(mission.crew.length);
      // The highest row never goes under, so it alone has to hold everybody.
      if (mission.flood) expect(exits.filter((i) => i < battle.w).length).toBeGreaterThanOrEqual(mission.crew.length);
      for (const i of exits) expect(far[i]).toBeLessThan(Infinity);
    }
  });

  it('hides nothing useful behind the back of somebody at the start', () => {
    for (const unit of battle.units.filter(({ side }) => side === 'crew')) expect(battle.props.filter((prop) => prop.x === unit.x && prop.y === unit.y - 1).map(({ kind }) => kind), unit.kind).toEqual([]);
  });

  it('has gates for its waves on open ground', () => {
    if (mission.waves) expect(battle.gates.length).toBeGreaterThan(0);
    for (const gate of battle.gates) expect(['floor', 'water']).toContain(terrain(battle, gate));
  });

  it('is not over before it starts', () => {
    expect(battle.result).toBe('playing');
  });
});

describe('the campaign', () => {
  const won = (id: string, change: Partial<ReturnType<typeof createBattle>> = {}) => {
    const mission = missionById(id)!;
    return { mission, battle: { ...createBattle(mission, mission.crew.map(recruit), 1), result: 'won' as const, ...change } };
  };

  it('says that everybody rests only when somebody needed it', () => {
    const { mission, battle } = won('infirmary');
    const fresh = { ...newCampaign('steady') };
    expect(finish(fresh, mission, battle).reward.rested).toBe(false);
    const hurt = { ...battle, units: battle.units.map((unit) => (unit.kind === 'rook' ? { ...unit, hp: unit.hp - 1 } : unit)) };
    expect(finish(fresh, mission, hurt).reward.rested).toBe(true);
    expect(finish(fresh, mission, { ...battle, units: battle.units.filter(({ kind }) => kind !== 'rook'), fallen: ['rook'] }).reward.rested).toBe(true);
  });

  it('knows when somebody who stays at home goes again, but gives no later chapter away', () => {
    const after = (id: string) => ({ ...newCampaign('steady'), stars: Object.fromEntries(STORY.slice(0, STORY.findIndex((one) => one.id === id) + 1).map((one) => [one.id, 3])) });
    // Hessel does not walk out to the wreck, but he comes along to the ships.
    expect(nextFor(after('lamp'), 'hessel', missionById('ebb'))?.id).toBe('wrecks');
    // A side mission in between changes nothing about the story.
    expect(nextFor(after('cottage'), 'hessel', missionById('store'))?.id).toBe('choir');
    expect(nextFor(after('tide'), 'hessel', missionById('nine'))).toBeUndefined();
    expect(nextFor(after('nine'), 'hessel', missionById('castoff'))?.id).toBe('cargo');
  });

  it('starts everybody in full health, on every setting', () => {
    for (const level of ['calm', 'steady', 'grim'] as const) {
      for (const { hp, maxHp: most } of crewFor(newCampaign(level), MISSIONS[0]!)) expect(hp, level).toBe(most);
    }
  });

  it('opens missions one after another', () => {
    let campaign = newCampaign('steady');
    expect(MISSIONS.filter((mission) => isOpen(campaign, mission))).toHaveLength(1);
    const { mission, battle } = won('landfall');
    ({ campaign } = finish(campaign, mission, battle));
    expect(nextMission(campaign)?.id).toBe('road');
  });

  it('opens side missions on the way, and never waits for them', () => {
    const campaign = newCampaign('steady');
    expect([...SIDE_MISSIONS, ...EBB_ASIDE].some((mission) => isOpen(campaign, mission))).toBe(false);
    for (const mission of [...SIDE_MISSIONS, ...EBB_ASIDE]) {
      const at = STORY.findIndex(({ id }) => id === mission.opens);
      expect(at, mission.id).toBeGreaterThanOrEqual(0);
      expect(isOpen({ ...campaign, stars: { [mission.opens!]: 1 } }, mission)).toBe(true);
      // Everybody who goes there has joined by then.
      const joined = STORY.slice(0, at + 1).flatMap(({ crew }) => crew);
      for (const kind of mission.crew.filter((one) => !CREW[one].guest)) expect(joined, mission.id).toContain(kind);
    }
  });

  it('goes on with the sea bed once the lamp burns, then with the way home, and ends after that', () => {
    const campaign = newCampaign('steady');
    const lit = { ...campaign, stars: Object.fromEntries(MISSIONS.map(({ id }) => [id, 1])) };
    expect(EBB_MISSIONS.some((mission) => isOpen(campaign, mission))).toBe(false);
    expect(lampBurns(lit)).toBe(true);
    expect(nextMission(lit)?.id).toBe('ebb');
    expect(EBB_MISSIONS.filter((mission) => isOpen(lit, mission))).toHaveLength(1);
    lit.crew.juno = { hp: 6, upgrades: [] };
    const { mission, battle } = won('ebb');
    expect(finish(lit, mission, battle).reward.joined).toBe('edda');
    expect(nextMission({ ...lit, stars: Object.fromEntries(STORY.map(({ id }) => [id, 1])) })).toBeUndefined();
  });

  it('gives the third star for being quick where the crates are the goal', () => {
    const { mission, battle } = won('store', { turn: 8, crates: 4 });
    const campaign = { ...newCampaign('steady') };
    campaign.crew.juno = { hp: 6, upgrades: [] };
    expect(finish(campaign, mission, battle).reward.stars).toBe(3);
    expect(finish(campaign, mission, { ...battle, turn: 9 }).reward.stars).toBe(2);
  });

  it('pays for salvage and stars, and only once', () => {
    const { mission, battle } = won('landfall', { salvage: 1, crates: 1 });
    const first = finish(newCampaign('steady'), mission, battle);
    expect(first.reward).toMatchObject({ stars: 3, salvage: 5 });
    expect(finish(first.campaign, mission, battle).reward.salvage).toBe(0);
  });

  it('pays the missing stars when a mission is played again', () => {
    const poor = won('landfall', { fallen: ['rook'] });
    const first = finish(newCampaign('steady'), poor.mission, poor.battle);
    expect(first.reward).toMatchObject({ stars: 1, salvage: 2 });
    const good = won('landfall', { salvage: 1, crates: 1 });
    expect(finish(first.campaign, good.mission, good.battle).reward).toMatchObject({ stars: 3, salvage: 2 });
  });

  it('brings new people in and lets the wounded come back with half their health', () => {
    const { mission, battle } = won('infirmary');
    battle.units = battle.units.filter((unit) => unit.kind !== 'mara');
    battle.fallen = ['mara'];
    const { campaign, reward } = finish(newCampaign('steady'), mission, battle);
    expect(reward.joined).toBe('juno');
    expect(campaign.crew.juno).toBeDefined();
    expect(campaign.crew.mara!.hp).toBe(4);
  });

  it('lets everybody rest, also those who are not in the mission at all', () => {
    const { mission, battle } = won('infirmary');
    const start = newCampaign('steady');
    start.crew.hessel = { hp: 4, upgrades: [] };
    start.crew.edda = { hp: 1, upgrades: [] };
    const { campaign, reward } = finish(start, mission, battle);
    expect(mission.crew).not.toContain('hessel');
    expect(campaign.crew.hessel!.hp).toBe(6);
    expect(campaign.crew.edda!.hp).toBe(Math.ceil(maxHp(campaign, 'edda') / 2));
    expect(reward.rested).toBe(true);
    // Nobody gets more than they can have.
    expect(finish(campaign, mission, battle).campaign.crew.hessel!.hp).toBe(maxHp(campaign, 'hessel'));
  });

  it('takes things back for what they cost, with everything built on them', () => {
    const start = { ...newCampaign('steady'), salvage: 40 };
    for (const { id, needs } of UPGRADES.filter(({ who }) => who === 'mara' || who === 'rook')) {
      const ready = needs ? buy(start, needs) : start;
      expect(giveBack(buy(ready, id), id), id).toEqual(ready);
      if (needs) expect(giveBack(buy(ready, id), needs), id).toEqual(start);
    }
    expect(giveBack(start, 'mara-anchor')).toBe(start);
  });

  it('sells every upgrade once, and each one changes something', () => {
    let campaign: Campaign = { ...newCampaign('steady'), salvage: 999, stars: { nine: 1 } };
    for (const kind of ['juno', 'hessel', 'edda'] as const) campaign.crew[kind] = { hp: 6, upgrades: [] };
    for (const { id, who } of UPGRADES) {
      const before = fighter(campaign, who);
      campaign = buy(campaign, id);
      expect(fighter(campaign, who), id).not.toEqual(before);
      expect(buy(campaign, id)).toBe(campaign);
    }
  });

  it('lends a skill for one night, to those who have it already as well', () => {
    const night = missionById('wake')!;
    const campaign = { ...newCampaign('steady'), salvage: 9, crew: { edda: { hp: 6, upgrades: [] } } };
    for (const owner of [campaign, buy(campaign, 'edda-keg')]) {
      const edda = crewFor(owner, night).find(({ kind }) => kind === 'edda')!;
      expect(edda.attacks).toEqual(['weight', 'rope', 'keg']);
      expect(createBattle(night, [edda], 1).units.find(({ kind }) => kind === 'edda')!.charges.keg).toBe(4);
    }
    expect(crewFor(campaign, missionById('castoff')!).find(({ kind }) => kind === 'edda')!.attacks).not.toContain('keg');
  });

  it('sells the better version only after the first one', () => {
    const campaign = { ...newCampaign('steady'), salvage: 99 };
    expect(buy(campaign, 'mara-anchor2')).toBe(campaign);
    const after = buy(buy(campaign, 'mara-anchor'), 'mara-anchor2');
    expect(fighter(after, 'mara').mods.anchor).toMatchObject({ charges: 3 });
    // Everything that is needed can be bought before.
    for (const { needs, who } of UPGRADES) if (needs) expect(UPGRADES.find(({ id }) => id === needs)?.who).toBe(who);
  });

  it('cannot be bought out: there is more to want than a whole game pays', () => {
    const most = ALL_MISSIONS.reduce((sum, mission) => sum + 4 + mission.map.join('').split('$').length - 1, 0);
    expect(UPGRADES.reduce((sum, { cost }) => sum + cost, 0)).toBeGreaterThan(most * 0.7);
  });

  it('does not sell on credit', () => {
    const campaign = { ...newCampaign('steady'), salvage: 2 };
    expect(buy(campaign, 'mara-anchor')).toBe(campaign);
    campaign.crew.mara!.hp = 1;
    expect(treat(campaign, 'mara')).toMatchObject({ salvage: 1, crew: { mara: { hp: maxHp(campaign, 'mara') } } });
  });
});

describe('the chart after a side mission', () => {
  const all = Object.fromEntries(STORY.map(({ id }) => [id, 2]));
  const { ebb: _, ...upToNine } = all;
  const after = (id: string, stars: Record<string, number>) => beside({ ...newCampaign('steady'), stars: { ...stars, [id]: 3 } }, missionById(id)!);

  it('stays on the sheet, at the nearest side mission that is still open', () => {
    const one = after('constance', all)!;
    expect(EBB_ASIDE.map(({ id }) => id)).toContain(one);
    expect(one).not.toBe('constance');
    // All of them are done: it stays where it was.
    expect(after('constance', { ...all, ...Object.fromEntries(EBB_ASIDE.map(({ id }) => [id, 1])) })).toBe('constance');
  });

  it('stays with a mission that is won once more, wherever it lies: that opens nothing', () => {
    for (const id of ['toll', 'constance', 'wake']) expect(beside({ ...newCampaign('steady'), stars: all }, missionById(id)!, true)).toBe(id);
    expect(beside({ ...newCampaign('steady'), stars: { landfall: 3, road: 2 } }, missionById('landfall')!, true)).toBe('landfall');
  });

  it('goes on with the story when that is on the same sheet, and after every mission of the story', () => {
    expect(after('constance', upToNine)).toBeNull();
    expect(after('toll', { landfall: 1 })).toBeNull();
  });
});

describe('salvage', () => {
  const pay = (id: string, grim: boolean, campaign = newCampaign('steady')) => {
    const mission = missionById(id)!;
    const all = { ...campaign, crew: { ...campaign.crew, juno: { hp: 6, upgrades: [] }, hessel: { hp: 6, upgrades: [] } } };
    return finish(all, mission, { ...createBattle(mission, crewFor(all, mission), 1, grim ? 'grim' : 'steady'), result: 'won', salvage: 1, crates: 9 });
  };

  it('is more for a great creature, and for the first win on Grim', () => {
    expect(pay('engine', false).reward.salvage).toBe(5);
    expect(pay('toll', false).reward).toMatchObject({ salvage: 7, parts: [['mission', 2], ['chests', 1], ['stars', 2], ['great creature', 2]] });
    const { campaign } = pay('engine', false);
    expect(pay('engine', false, campaign).reward).toMatchObject({ salvage: 0, parts: [] });
    const again = pay('engine', true, campaign);
    expect(again.reward).toMatchObject({ salvage: 2, parts: [['Grim', 2]] });
    expect(pay('engine', true, again.campaign).reward.salvage).toBe(0);
  });
});

describe('another level in the middle of a game', () => {
  it('keeps what was won and bought, and nobody has more health than fits', () => {
    const calm = { ...newCampaign('calm'), salvage: 4, stars: { landfall: 3 } };
    expect(calm.crew.mara!.hp).toBe(CREW.mara.hp + 3);
    const grim = changeLevel(calm, 'grim');
    expect(grim).toMatchObject({ difficulty: 'grim', salvage: 4, stars: { landfall: 3 } });
    expect(grim.crew.mara!.hp).toBe(CREW.mara.hp);
    // On Calm everybody is well, but a look at it heals nobody on the way back.
    const hurt = changeLevel({ ...grim, crew: { ...grim.crew, mara: { hp: 1, upgrades: [] } } }, 'calm');
    expect(fighter(hurt, 'mara')).toMatchObject({ hp: CREW.mara.hp + 3, maxHp: CREW.mara.hp + 3 });
    expect(treat(hurt, 'mara')).toBe(hurt);
    expect(fighter(changeLevel(hurt, 'steady'), 'mara').hp).toBe(1);
    expect(calm.difficulty).toBe('calm');
  });

  it('offers a darker night after three clean wins in a row, once', () => {
    const win = (campaign: ReturnType<typeof newCampaign>, i: number, fallen: 'mara'[] = []) => {
      const mission = STORY[i]!;
      return finish(campaign, mission, { ...createBattle(mission, mission.crew.map(recruit), 1), result: 'won', crates: 9, turn: 1, fallen }).campaign;
    };
    const two = win(win(newCampaign('steady'), 0), 1);
    expect(harder(two)).toBeNull();
    const three = win(two, 2);
    expect(harder(three)).toBe('grim');
    expect(harder(readCampaign(JSON.parse(JSON.stringify(three)))!)).toBe('grim');
    // Not to whoever has been asked, needed a second try or lost somebody on the way.
    expect(harder({ ...three, learned: ['level-grim'] })).toBeNull();
    expect(harder(win(lose(two, STORY[2]!), 2))).toBeNull();
    expect(harder(win(two, 2, ['mara']))).toBeNull();
    // A mission won before proves nothing.
    expect(harder(win(two, 0))).toBeNull();
    expect(harder({ ...three, difficulty: 'calm' })).toBe('steady');
    expect(harder({ ...three, difficulty: 'grim' })).toBeNull();
    expect(harder(changeLevel({ ...three, difficulty: 'calm' }, 'steady'))).toBeNull();
  });

  it('says once that a darker night exists, to whoever wins three missions in a row on Steady from the ninth on', () => {
    const win = (campaign: Campaign, i: number, fallen: 'mara'[] = []): Campaign => {
      const mission = STORY[i]!;
      return finish(campaign, mission, { ...createBattle(mission, mission.crew.map(recruit), 1), result: 'won', crates: 9, turn: 1, fallen }).campaign;
    };
    const said = (campaign: Campaign, i: number): boolean => smooth(campaign, STORY[i]!);
    const before: Campaign = { ...newCampaign('steady'), stars: Object.fromEntries(STORY.slice(0, 8).map(({ id }) => [id, 3])), clean: 8 };
    const two = win(win(before, 8), 9);
    // The eighth mission is one of the last three.
    expect(said(two, 9)).toBe(false);
    const three = win(two, 10);
    expect(STORY[8]!.name).toBe('The Choir');
    expect(said(three, 10)).toBe(true);
    // A narrow win is not smooth, whatever the stars say. The offer waits for the next one that is.
    const ended = (hp: number) => {
      const b = createBattle(STORY[10]!, STORY[10]!.crew.map(recruit), 1);
      for (const unit of b.units) if (unit.side === 'crew') unit.hp = hp;
      return b;
    };
    expect(smooth(three, STORY[10]!, ended(1))).toBe(false);
    expect(harder(three, ended(1))).toBeNull();
    expect(smooth(three, STORY[10]!, ended(6))).toBe(true);
    expect(harder(three, ended(6))).toBe('grim');
    // Only after the win of the latest one, not of one played again or beside the story.
    expect(said(three, 9)).toBe(false);
    expect(smooth(three, SIDE_MISSIONS[0]!)).toBe(false);
    expect(said({ ...three, difficulty: 'calm' }, 10)).toBe(false);
    expect(said({ ...three, difficulty: 'grim' }, 10)).toBe(false);
    // A defeat on the way, somebody who fell.
    expect(said(win(lose(two, STORY[10]!), 10), 10)).toBe(false);
    expect(said(win(two, 10, ['mara']), 10)).toBe(false);
    // Once, also after the game has moved to another device.
    const seen = { ...three, learned: [...three.learned, DARKER] };
    expect(said(seen, 10)).toBe(false);
    const moved = game(pack({ campaign: seen, daily: null, feats: [], riddles: [], today: null }))!.campaign;
    expect(moved.learned).toContain(DARKER);
    expect(said(moved, 10)).toBe(false);
  });

  it('offers a calmer night to whoever loses the same mission twice in a row', () => {
    const [here, there] = [STORY[2]!, SIDE_MISSIONS[0]!];
    const once = lose(newCampaign('steady'), here);
    expect(easier(newCampaign('steady'), here)).toBeNull();
    expect(easier(readCampaign(JSON.parse(JSON.stringify(once)))!, here)).toBe('calm');
    expect(easier(once, there)).toBeNull();
    expect(easier({ ...once, difficulty: 'grim' }, here)).toBe('steady');
    expect(easier({ ...once, difficulty: 'calm' }, here)).toBeNull();
    // Whoever takes a turn back has not lost, and what was won in a row still counts.
    const before = { ...newCampaign('steady'), clean: 2 };
    expect(unlose(lose(before, here), before)).toEqual(before);
    // Nor is there anything to talk about.
    expect(unlose({ ...lose(before, here), fire: { waits: 'plan', heard: [], bonds: {}, lost: [here.id] } }, before)).toEqual(before);
    expect(unlose(lose({ ...once, clean: 0 }, there), once).lost).toBe(here.id);
    expect(easier(changeLevel({ ...once, difficulty: 'grim' }, 'steady'), here)).toBeNull();
  });

  it('remembers what was won on Grim, also after it was saved', () => {
    const mission = MISSIONS[0]!;
    const start = newCampaign('steady');
    const won = (grim: boolean) => finish(start, mission, { ...createBattle(mission, crewFor(start, mission), 1, grim ? 'grim' : 'steady'), result: 'won' }).campaign;
    expect(won(false).grim).toEqual([]);
    expect(won(true).grim).toEqual(['landfall']);
    expect(finish(won(true), mission, { ...createBattle(mission, crewFor(start, mission), 1, 'grim'), result: 'won' }).campaign.grim).toEqual(['landfall']);
    expect(readCampaign(JSON.parse(JSON.stringify(won(true))))!.grim).toEqual(['landfall']);
    // From the time when the level could not be changed.
    expect(readCampaign({ ...won(false), difficulty: 'grim', grim: undefined })!.grim).toEqual(['landfall']);
    expect(readCampaign({ ...won(false), grim: undefined })!.grim).toEqual([]);
    expect(readCampaign(JSON.parse(JSON.stringify(changeLevel(won(false), 'grim'))))!.grim).toEqual([]);
    expect(readCampaign({ ...won(true), grim: ['landfall', 'toll', 7] })!.grim).toEqual(['landfall']);
  });
});

describe('another level from the pause page', () => {
  const first = ALL_MISSIONS[0]!;

  it('leaves the battle under way its lists, and pays for Grim only by how that battle was set up', () => {
    const before = newCampaign('steady');
    const battle = createBattle(first, crewFor(before, first), 1);
    const after = changeLevelAmidBattle(before, 'grim');
    expect(after.difficulty).toBe('grim');
    expect([after.met === before.met, after.learned === before.learned]).toEqual([true, true]);
    expect(changeLevelAmidBattle(after, 'grim')).toBe(after);
    expect(finish(after, first, { ...battle, result: 'won' }).campaign.grim).toEqual([]);
  });
});

describe('a saved game', () => {
  const box = (text: string | null) => ({ getItem: () => text });

  it('comes back as it was', () => {
    let text = '';
    const campaign = { ...newCampaign('grim'), salvage: 7, stars: { landfall: 3 } };
    save({ campaign, settings: { ...DEFAULTS, music: false } }, { setItem: (_, value) => (text = value) });
    expect(load(box(text))).toEqual({ campaign, settings: { ...DEFAULTS, music: false } });
  });

  it.each([null, '', '{', '[]', '{"campaign":{"crew":{}}}', '{"campaign":{"difficulty":"steady","salvage":-1,"stars":{},"crew":{"mara":{},"rook":{}}}}', '{"settings":{"quality":"ultra"}}'])('survives %s', (text) => {
    expect(load(box(text))).toEqual({ campaign: null, settings: DEFAULTS });
  });

  it('keeps going when storage is closed', () => {
    const closed = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } };
    expect(load(closed).campaign).toBeNull();
    expect(() => save({ campaign: null, settings: DEFAULTS }, closed)).not.toThrow();
  });

  it('still makes a crew for every mission', () => {
    const { campaign } = load(box('{"campaign":{"difficulty":"steady","salvage":3,"stars":{"landfall":2},"crew":{"mara":{"hp":"x","upgrades":[1,"gone","mara-hook"]},"rook":{}}}}'));
    expect(crewFor(campaign!, MISSIONS[1]!)).toHaveLength(2);
  });
});

describe('an interrupted battle', () => {
  const box = (text: string | null) => ({ getItem: () => text });
  const kept = () => {
    let text = '';
    const mission = MISSIONS[3]!;
    const battle = createBattle(mission, mission.crew.map(recruit), 1);
    saveBattle('mission', { mission: mission.id, theme: mission.theme, battle, rewinds: 1, turns: [battle] }, { setItem: (_, value) => (text = value), removeItem: () => undefined });
    return { text, battle };
  };

  it('that was saved before what is guarded grew sturdier goes on with what it had', () => {
    let text = '';
    const mission = missionById('raking')!;
    const battle = createBattle(mission, mission.crew.map(recruit), 1);
    saveBattle('mission', { mission: mission.id, theme: mission.theme, battle, rewinds: 3 }, { setItem: (_, value) => (text = value), removeItem: () => undefined });
    expect(wardOf(loadBattle('mission', box(text))!.battle)).toMatchObject({ hp: WARDS.engine.hp, maxHp: WARDS.engine.hp });
    expect(wardOf(createBattle(mission, mission.crew.map(recruit), 1, 'calm'))!.maxHp).toBeGreaterThan(WARDS.engine.hp);
  });

  it('comes back exactly as it was', () => {
    const { text, battle } = kept();
    expect(loadBattle('mission', box(text))).toMatchObject({ mission: 'boilers', rewinds: 1, battle, turns: [battle] });
    // Older versions kept only the battle.
    expect(loadBattle('mission', box(text.replace('"turns":', '"other":')))).toMatchObject({ battle, turns: undefined });
  });

  it('that was lost comes back only as a defeat, with what the campaign knew before it', () => {
    const { text, battle } = kept();
    const [campaign, over] = [newCampaign('steady'), { ...battle, units: battle.units.filter(({ side }) => side === 'foe'), result: 'lost' as const }];
    let place = '';
    const put = (rest: object): void => saveBattle('mission', { mission: 'boilers', theme: 'works', battle: over, rewinds: 1, turns: [battle], before: campaign, ...rest }, { setItem: (_, value) => (place = value), removeItem: () => undefined });
    put({});
    expect(loadDefeat(box(place))).toMatchObject({ mission: 'boilers', rewinds: 1, turns: [battle], before: campaign });
    // Whoever only asks for a battle that goes on, such as an older version, finds none.
    expect(loadBattle('mission', box(place))).toBeNull();
    expect(loadDefeat(box(text))).toBeNull();
    for (const bad of [{ rewinds: 0 }, { turns: [] }, { turns: undefined }, { turns: [over] }, { before: undefined }, { before: {} }, { mission: null }]) {
      put(bad);
      expect(loadDefeat(box(place)), JSON.stringify(bad)).toBeNull();
    }
    for (const bad of [null, '{', '{}']) expect(loadDefeat(box(bad))).toBeNull();
  });

  it('keeps what the light bulb has shown, and drops what cannot be read', () => {
    const { text, battle } = kept();
    const shown = { turn: 1, idea: { id: 1, does: [{ do: 'end' }] } };
    const written = (value: unknown): string => JSON.stringify({ ...JSON.parse(text), battle: { ...battle, shown: value } });
    expect(loadBattle('mission', box(written(shown)))!.battle.shown).toEqual(shown);
    expect(loadBattle('mission', box(written({ turn: 2 })))!.battle.shown).toEqual({ turn: 2 });
    for (const move of ['here', 'gone']) expect(loadBattle('mission', box(written({ ...shown, move })))!.battle.shown).toEqual({ ...shown, move });
    expect(loadBattle('mission', box(written({ ...shown, move: '<b>' })))!.battle.shown).toEqual(shown);
    for (const bad of [7, {}, { turn: 1, idea: {} }, { turn: 1, idea: { id: 1, does: [] } }, { turn: 1, idea: { id: 1, does: [null] } }]) expect(loadBattle('mission', box(written(bad)))!.battle.shown, JSON.stringify(bad)).toBeUndefined();
  });

  it('of an older version, kept in the wrong place, is moved to the night watch', () => {
    const places = new Map([['saltlight-battle', kept().text.replace('"mission":"boilers"', '"mission":null')]]);
    const storage = { getItem: (key: string) => places.get(key) ?? null, setItem: (key: string, value: string) => void places.set(key, value), removeItem: (key: string) => void places.delete(key) };
    moveOldWatch(storage);
    expect(loadBattle('mission', storage)).toBeNull();
    expect(loadBattle('watch', storage)).toMatchObject({ mission: null, rewinds: 1 });
  });

  it('is left out when it is old, over or damaged', () => {
    const { text } = kept();
    for (const bad of [null, '{', '{}', text.replace('"version":1', '"version":0'), text.replace('"result":"playing"', '"result":"won"'), text.replace('"w":7', '"w":9'), text.replace(/"units":\[.*\],"props"/, '"units":[],"props"')]) {
      expect(loadBattle('mission', box(bad))).toBeNull();
    }
  });
});

it('knows which missions have been begun, won or not, also after a defeat in an older version', () => {
  const [first, second] = [MISSIONS[0]!, MISSIONS[1]!];
  const fresh = newCampaign('steady');
  expect(isBegun(fresh, first)).toBe(false);
  expect(isBegun(lose(fresh, first), first)).toBe(true);
  const saved = readCampaign(JSON.parse(JSON.stringify({ ...fresh, learned: ['walk', 'begun-landfall'] })))!;
  expect([isBegun(saved, first), isBegun(saved, second)]).toEqual([true, false]);
  expect(isBegun({ ...fresh, stars: { landfall: 1 } }, first)).toBe(true);
  // The older version forgets its last defeat with the next one, and with another level.
  const old = readCampaign(JSON.parse(JSON.stringify(lose(fresh, first))))!;
  expect(isBegun(changeLevel(old, 'calm'), first)).toBe(true);
  expect(isBegun(lose(old, second), first)).toBe(true);
});

it.each(['raking', 'rope', 'shift'])('makes what is guarded in %s sturdier on Calm, and leaves the other levels as they were', (id) => {
  const mission = missionById(id)!;
  const usual = WARDS[mission.ward!].hp;
  const [calm, steady, grim] = (['calm', 'steady', 'grim'] as const).map((level) => wardOf(createBattle(mission, mission.crew.map(recruit), 1, level))!);
  expect([calm, steady, grim].map((ward) => [ward!.hp, ward!.maxHp])).toEqual([[usual + 3, usual + 3], [usual, usual], [usual + 3, usual + 3]]);
});

describe('the word about a chest on the page of a won mission', () => {
  const page = (id: string, fetched: number, missed = false): string => {
    let html = '';
    const screens = Object.assign(Object.create(Screens.prototype) as object, { set: () => {}, show: (_: string, text: string) => { html = text; } }) as unknown as Screens;
    const reward = { stars: 3, nobodyFell: !missed, extra: !missed, salvage: 5, parts: [], joined: null, helps: [], chance: [], turns: { now: 99 }, dare: null, rested: false };
    screens.won(newCampaign('steady'), missionById(id)!, reward as never, null, fetched, [], { go: () => {} });
    return html;
  };

  it('does not speak of all of them when the player has opened one of two', () => {
    expect(page('landfall', 1)).toContain('The crew fetched it after the fight.');
    const html = page('wrecks', 1);
    expect(html).toContain('Every chest opened');
    expect(html).toContain('The crew fetched one of them after the fight.');
    expect(page('wrecks', 2)).toContain('The crew fetched 2 of them after the fight.');
  });

  it('says what happened where a star was missed, and never the words of success', () => {
    const quick = ALL_MISSIONS.find(({ par }) => par)!;
    for (const [id, words] of [['landfall', 'Nobody opened the chest'], ['wrecks', 'Not every chest opened'], [quick.id, `By turn ${quick.par}: not this time (it took 99)`]] as const) {
      const html = page(id, 0, true);
      expect(html).toContain(words);
      expect(html).toContain('Nobody fell: not this time');
      expect(html).not.toMatch(/Nobody fell<|Somebody fell|The chest opened|Every chest opened|Within/);
    }
  });
});
