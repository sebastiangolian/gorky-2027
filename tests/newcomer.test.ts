import { describe, expect, it } from 'vitest';
import { FIRESIDE_PL } from '../src/lang/plFireside';
import { PL, TOLD_PL } from '../src/lang/pl';
import { FOES, FOE_KINDS } from '../src/game/kinds';
import { helped, HELPS } from '../src/game/helps';
import { missionById } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import type { Battle, Command } from '../src/game/state';
import { foretell } from '../src/foretell';
import { about, LESSONS, lessonText } from '../src/lessons';
import { Play } from '../src/play';
import { Hud, type HudState } from '../src/ui/hud';
import { Rhythm } from '../src/ui/rhythm';
import { declare, find, scene } from './helpers';
import { table, type Inside } from './table';

/** What tripped up somebody who played the first eight missions for the first time. */

const said = ({ shown: { hint } }: Inside): string => `${hint!.title} ${hint!.text}`.trim();
/** The cells one can walk to are blue. */
const blue = ({ marks }: Inside): number => [...(marks.walk ?? [])].length;
/** With the orders that were given, whatever they were. */
const ordered = (b: Battle, who: Parameters<typeof table>[1]): { play: Inside; orders: Command[] } => {
  const play = table(b, who);
  const orders: Command[] = [];
  play.send = async (command) => void orders.push(command);
  return { play, orders };
};

describe('an attack in hand and a wish to walk', () => {
  it('the preview of an attack that the game has taken is closed together with the attack, and the next tap walks', () => {
    const { play, orders } = ordered(scene(['...s...', '.......', '.......', '...M...']), 'mara');
    const free = blue(play);
    play.point({ x: 3, y: 0 }, null);
    expect(play.pending).toMatchObject({ attack: 'harpoon' });
    play.cancel();
    expect([play.pending, play.attack, blue(play)]).toEqual([null, null, free]);
    play.point({ x: 3, y: 2 }, null);
    expect(orders).toEqual([{ do: 'move', id: find(play.battle, 'mara').id, to: { x: 3, y: 2 } }]);
  });

  it('also after it was aimed at another cell, and after all about the creature was read', () => {
    const b = scene(['...s...', '.......', '.......', '...M...']);
    find(b, 'mara').moved = true;
    const play = table(b, 'mara');
    play.point({ x: 3, y: 0 }, null);
    play.point({ x: 2, y: 3 }, null);
    expect(play.pending).toMatchObject({ attack: 'harpoon', at: { x: 2, y: 3 } });
    play.cancel();
    expect(play.attack).toBeNull();
    play.point({ x: 3, y: 0 }, null);
    play.tell();
    play.cancel();
    expect([play.looked, play.attack]).toEqual([null, null]);
  });

  it('one that the player has chosen stays in hand, but not one all around, which is chosen and aimed at once', () => {
    const play = table(scene(['...s...', '.......', '.......', '...M...']), 'mara');
    play.choose('harpoon');
    play.point({ x: 3, y: 0 }, null);
    play.cancel();
    expect([play.pending, play.attack]).toEqual([null, 'harpoon']);
    play.choose('anchor');
    expect(play.pending).toMatchObject({ attack: 'anchor' });
    play.cancel();
    expect([play.pending, play.attack]).toEqual([null, null]);
    expect(blue(play)).toBeGreaterThan(0);
  });

  it.each([['knife', 'juno', 'J'], ['rivet', 'rook', 'R'], ['harpoon', 'mara', 'M'], ['anchor', 'mara', 'M'], ['weight', 'edda', 'D']] as const)('with the %s in hand a tap on a free cell where it would do nothing walks there', (attack, who, letter) => {
    const { play, orders } = ordered(scene(['......s', '.......', `...${letter}...`, '.......']), who);
    play.choose(attack);
    play.point({ x: 2, y: 2 }, null);
    expect(orders).toEqual([{ do: 'move', id: find(play.battle, who).id, to: { x: 2, y: 2 } }]);
    expect([play.pending, play.attack]).toEqual([null, null]);
  });

  it.each([['flare', 'juno', 'J'], ['worklamp', 'rook', 'R'], ['mirror', 'hessel', 'H'], ['oil', 'hessel', 'H'], ['keg', 'edda', 'D']] as const)('the %s is meant for free cells, and is aimed there as ever', (attack, who, letter) => {
    const { play, orders } = ordered(scene(['......s', '.......', `...${letter}...`, '.......']), who);
    play.choose(attack);
    play.point({ x: 2, y: 2 }, null);
    expect(orders).toEqual([]);
    expect(play.pending).toMatchObject({ do: 'attack', attack, at: { x: 2, y: 2 } });
  });

  it('a free cell on the way to a creature is still the blow, and so is one that nobody can walk to', () => {
    const { play, orders } = ordered(scene(['...s...', '.......', '.......', '...M...']), 'mara');
    play.choose('harpoon');
    play.point({ x: 3, y: 2 }, null);
    expect(play.pending).toMatchObject({ attack: 'harpoon' });
    const tired = ordered(scene(['......s', '...M...']), 'mara');
    find(tired.play.battle, 'mara').moved = true;
    tired.play.choose('hook');
    tired.play.point({ x: 2, y: 1 }, null);
    expect(said(tired.play)).toContain('nobody is hit');
    expect([...orders, ...tired.orders]).toEqual([]);
  });
});

describe('an attack that has run out', () => {
  /** Rook beside a creature that the welder would have killed. */
  const spent = (): Inside => {
    const b = scene(['.......', '..Rs...', '.......']);
    b.glows.push({ x: 3, y: 1, turns: 9 });
    find(b, 'rook').charges.arc = 0;
    return table(b, 'rook');
  };

  it('says so when another one takes its place, once', () => {
    const play = spent();
    play.point({ x: 3, y: 1 }, null);
    expect(said(play)).toBe('Arc welder is empty. Rivet gun instead: Shuck −2.');
    play.cancel();
    play.point({ x: 3, y: 1 }, null);
    expect(said(play)).toBe('Rivet gun: Shuck −2.');
  });

  it('answers to a tap: what the number is, and then what takes its place, however often', () => {
    const play = spent();
    for (let i = 0; i < 2; i++) {
      play.choose('arc');
      expect([play.attack, play.pending]).toEqual([null, null]);
      expect(said(play)).toBe('Arc welder is empty. The number in the corner says how many uses are left in this mission.');
      play.point({ x: 3, y: 1 }, null);
      expect(said(play)).toBe('Arc welder is empty. Rivet gun instead: Shuck −2.');
      play.cancel();
    }
  });

  it('is not talked about where it would not have been taken', () => {
    const b = scene(['.......', '..R..s.', '.......']);
    b.glows.push({ x: 5, y: 1, turns: 9 });
    find(b, 'rook').charges.arc = 0;
    const play = table(b, 'rook');
    play.point({ x: 5, y: 1 }, null);
    expect(said(play)).toBe('Rivet gun: Shuck −2.');
  });

  it('can be tapped although it is grey, and is read out as switched off', () => {
    const play = spent() as Inside & { shown: HudState };
    const part = () => ({ textContent: '', innerHTML: '', className: '', hidden: false, disabled: false, classList: { toggle: () => {}, contains: () => false }, setAttribute: () => {}, getAttribute: () => null });
    const parts = Object.fromEntries(['root', 'alarm', 'refused', 'turn', 'tilt', 'dare', 'who', 'hint', 'attacks', 'crew', 'end', 'undo', 'rewind'].map((name) => [name, part()]));
    const hud = Object.assign(Object.create(Hud.prototype) as object, { ...parts, old: '', lit: null, swing: null }) as unknown as Hud;
    hud.draw(play.shown);
    const button = parts.attacks!.innerHTML.split('<button').find((one) => one.includes('data-value="arc"'))!;
    expect(button).toContain('aria-disabled="true"');
    expect(button).not.toMatch(/ disabled /);
  });

  it('the number is explained once, with the first attack that has one', () => {
    const play = table(scene(['.......', '..J....', '......s']), 'juno');
    const number = 'The number in the corner says how many uses are left in this mission.';
    play.choose('knife');
    expect(said(play)).not.toContain(number);
    play.choose('flare');
    expect(said(play)).toMatch(new RegExp(`^Flare\\. .*Reaches 4 cells\\. ${number}$`));
    play.choose('flare');
    play.choose('flare');
    expect(said(play)).not.toContain(number);
  });
});

describe('an explanation of what only some can do', () => {
  /** Orders are carried out. */
  const walking = (b: Battle, who: 'mara' | 'juno', learned: string[]): Inside => {
    const play = table(b, who);
    Object.assign(play, {
      send: (Play.prototype as unknown as Inside).send, turns: [b], quiet: 99, later: null,
      options: { ...play.options, learned, met: FOE_KINDS, said: new Set(), onChange: () => {}, onPlayed: () => [] },
      view: { mark: (marks: Inside['marks']) => { play.marks = marks; }, show: () => {}, wait: async () => {}, play: async () => {}, update: () => {}, units: new Map() },
    });
    Object.assign(play.hud, { hush: () => {}, announce: () => {}, tell: () => {} });
    return play;
  };
  const text = 'Salt spikes: 2 damage to whatever is pushed onto them, such as the creature the arrow points at. Mara can do it.';
  const board = (): Inside => {
    const b = scene(['.......', '..Ms^..', '.......', 'J......']);
    const play = walking(b, 'juno', LESSONS.map(({ id }) => id).filter((id) => id !== 'spikes'));
    play.explain(false);
    play.refresh();
    return play;
  };
  const arrow = (play: Inside): number | null => { play.update(0); return play.signs.meant; };

  it('says who, and is there with its arrow when they are chosen, however long it has been read', () => {
    const play = board();
    expect(said(play)).toBe(text);
    expect(arrow(play)).toBe(find(play.battle, 'shuck').id);
    (play as unknown as { reading: { since: number } }).reading.since -= 60_000;
    play.select(find(play.battle, 'juno').id);
    // Who cannot do it and has been picked reads about themselves.
    expect(said(play)).toMatch(/^Juno\. /);
    expect(arrow(play)).toBeNull();
    play.select(find(play.battle, 'mara').id);
    expect(said(play)).toBe(text);
    expect(arrow(play)).toBe(find(play.battle, 'shuck').id);
  });

  it('is there again after the order of somebody else, and gone for good when it has been followed', async () => {
    const play = board();
    await play.send({ do: 'move', id: find(play.battle, 'juno').id, to: { x: 1, y: 3 } });
    expect(said(play)).toBe(text);
    await play.send({ do: 'attack', id: find(play.battle, 'mara').id, attack: 'hook', at: { x: 3, y: 1 } });
    expect(play.lesson).toBeNull();
    expect(play.options.learned).toContain('spikes');
  });

  it('is over when nobody can any more, if it could be read, and otherwise waits for the next time', async () => {
    for (const long of [true, false]) {
      const play = board();
      if (long) (play as unknown as { reading: { since: number } }).reading.since -= 60_000;
      await play.send({ do: 'attack', id: find(play.battle, 'mara').id, attack: 'hook', at: { x: 1, y: 1 } });
      expect(play.lesson).toBeNull();
      expect(play.options.learned.includes('spikes')).toBe(long);
    }
  });

  it('what is guarded is called by its name', () => {
    const b = declare(scene(['.......', '..s....', '..%....', 'M......']), 'shuck', 'pinch', { dir: 2 });
    b.terrain = b.terrain.map(() => 'floor');
    b.props.push({ id: 900, kind: 'engine', x: 2, y: 2, lit: false, hp: 6, maxHp: 6 });
    const ward = LESSONS.find(({ id }) => id === 'ward')!;
    expect(ward.when(b, { threatened: false, canRewind: false })).toBe(true);
    expect(lessonText(ward, b)).toBe('The engine stands on a red cell and cannot step aside. Push, drag or strike whoever aims at it.');
    expect(PL[ward.text]).toMatch(/^\{name\} stoi /);
  });
});

describe('what is put on a purple ring', () => {
  const ring = (change: (b: Battle) => void = () => {}): Battle => {
    const b = scene(['.......', '..R.D..', '.......', '......s']);
    b.marks = [{ x: 3, y: 1, foe: 'shuck' }];
    change(b);
    return b;
  };
  const words = (b: Battle, who: 'rook' | 'edda', attack: 'worklamp' | 'keg', at = { x: 3, y: 1 }): string => foretell(b, { do: 'attack', id: find(b, who).id, attack, at }).text;

  it('keeps it shut, and the preview says so', () => {
    expect(words(ring(), 'rook', 'worklamp')).toBe('a new lamp here, and it keeps the ring shut');
    expect(words(ring(), 'edda', 'keg')).toBe('this keeps the ring shut. A barrel here. When it is hit: 2 damage all around, and fire');
    expect(words(ring(), 'rook', 'worklamp', { x: 2, y: 0 })).toBe('a new lamp here');
  });

  it('but not a barrel that goes off before the creature comes', () => {
    const b = ring((one) => { Object.assign(find(one, 'shuck'), { x: 3, y: 0 }); declare(one, 'shuck', 'pinch', { dir: 2 }); });
    expect(words(b, 'edda', 'keg')).not.toContain('ring');
  });

  it('says it as well when it is tapped, instead of telling people to stand there', () => {
    const b = ring((one) => one.props.push({ id: 900, kind: 'lamp', x: 3, y: 1, lit: true, own: true }));
    expect(about(b, { x: 3, y: 1 })).toEqual({ title: 'Lamp.', text: 'Creatures in its light take full damage. They can put it out. It stops shots. It keeps the ring shut: nothing comes up here.' });
    expect(about(ring(), { x: 3, y: 1 })!.title).toBe('Purple ring.');
  });
});

describe('a line that is read at a glance', () => {
  const top = (id: string): string => {
    const mission = helped(missionById(id)!, HELPS.filter(({ to }) => to === id));
    const play = table(createBattle(mission, mission.crew.map(recruit), 1), mission.crew[0]!) as Inside & { shown: HudState };
    const part = () => ({ textContent: '', innerHTML: '', className: '', hidden: false, disabled: false, classList: { toggle: () => {}, contains: () => false }, setAttribute: () => {}, getAttribute: () => null });
    const parts = Object.fromEntries(['root', 'alarm', 'refused', 'turn', 'tilt', 'dare', 'who', 'hint', 'attacks', 'crew', 'end', 'undo', 'rewind'].map((name) => [name, part()]));
    const hud = Object.assign(Object.create(Hud.prototype) as object, { ...parts, old: '', lit: null, swing: null }) as unknown as Hud;
    hud.draw(play.shown);
    return parts.turn!.innerHTML.replace(/<[^>]+>/g, '').replaceAll('\u00a0', ' ');
  };

  it('counts Blooms and voices in the plural', () => {
    expect(top('engine')).toBe('Turn 1 · Blooms: 3');
    expect(top('choir')).toBe('Turn 1 · voices: 3');
    expect(PL['Blooms|counted']).toBe('Narośle');
  });

  it('sends nobody to the board for the rest of a preview', () => {
    const b = scene(['.......', 'Hswdg..', '.......']);
    const { text, parts } = foretell(b, { do: 'attack', id: find(b, 'hessel').id, attack: 'mirror', at: { x: 1, y: 1 } });
    expect(parts.length).toBeGreaterThan(3);
    // Three of them, and then it ends.
    expect(text).toBe(parts.slice(0, 3).join(', '));
  });

  it('says what a creature does with fewer words, or another time, when the preview would take more than three lines', () => {
    const { text } = FOES.burr;
    const [first] = text.split(/(?<=\.) /);
    const preview = (room: number) => {
      const b = scene(['.......', '.R...b.', '.......']);
      find(b, 'burr').hp = 2;
      const play = table(b, 'rook') as Inside & { recalled: Set<string> };
      Object.assign(play.options, { met: ['burr'], faded: new Set(['burr']) });
      // As if so many letters fitted into a line.
      Object.defineProperty(play.hud, 'lines', { get: () => Math.ceil(said(play).length / room) });
      play.fitted = { ...play.fitted, w: 412 } as Inside['fitted'];
      play.point({ x: 5, y: 1 }, null);
      return { text: said(play).toLowerCase(), told: play.recalled.has('burr') };
    };
    expect(preview(99)).toMatchObject({ text: expect.stringContaining(text.toLowerCase()), told: true });
    const less = preview(30);
    expect(less.text.endsWith(first!.toLowerCase())).toBe(true);
    expect(less.told).toBe(true);
    const none = preview(20);
    expect(none.text).not.toContain(first!.toLowerCase());
    expect(none.told).toBe(false);
  });
});

describe('a finger that goes on tapping "End turn"', () => {
  const end = { x: 370, y: 820 };

  it('does not press what a new page has in that place', () => {
    const rhythm = new Rhythm();
    for (const at of [0, 900, 1800]) rhythm.beat(at, end);
    // The page is there at 2000, and a slow phone has it on the screen at 2300.
    for (const at of [2700, 3500, 4200]) {
      rhythm.beat(at, { x: end.x + 9, y: end.y - 9 });
      expect(rhythm.drums(at + 60, 2000, 2300)).toBe(true);
    }
    rhythm.beat(7000, end);
    expect(rhythm.drums(7060, 2000, 2300)).toBe(false);
  });

  it.each([300, 700, 1500])('but whoever presses a button there once every %d ms is heard two seconds after the page has come', (every) => {
    const rhythm = new Rhythm();
    for (const at of [0, 500, 1000]) rhythm.beat(at, end);
    const heard = (): number => {
      for (let at = 1700; at < 60_000; at += every) {
        rhythm.beat(at, end);
        if (!rhythm.drums(at + 60, 1100)) return at - 1100;
      }
      return Infinity;
    };
    expect(heard()).toBeLessThan(2000 + every);
  });

  it('and with keys whoever has gone to another button is heard at once', () => {
    const rhythm = new Rhythm();
    for (const at of [0, 500, 1000]) rhythm.beat(at, null);
    rhythm.rest();
    rhythm.beat(1900, null);
    expect(rhythm.drums(1900, 1200)).toBe(false);
  });

  it('but somebody else is not kept waiting: not after one tap, not in another place, and not without a finger', () => {
    const rhythm = new Rhythm();
    rhythm.beat(0, end);
    rhythm.beat(1500, end);
    expect(rhythm.drums(1560, 500)).toBe(false);
    for (const at of [3000, 3500, 4000]) rhythm.beat(at, end);
    rhythm.beat(4800, { x: 200, y: 700 });
    expect(rhythm.drums(4860, 4100)).toBe(false);
    for (const at of [6000, 6500]) rhythm.beat(at, end);
    expect(rhythm.drums(20_000, 7000)).toBe(false);
  });

  it('is the same with a key', () => {
    const rhythm = new Rhythm();
    for (const at of [0, 400, 800]) rhythm.beat(at, null);
    rhythm.beat(1300, null);
    expect(rhythm.drums(1300, 900)).toBe(true);
    rhythm.beat(1500, end);
    expect(rhythm.drums(1500, 900)).toBe(false);
  });
});

describe('Polish that people speak', () => {
  it('knows no word that the game has not used before', () => {
    // Lighting a lamp and working the pump cost what a blow costs, and that is what it is called.
    const all = [...Object.values(PL), ...Object.values(TOLD_PL)];
    expect(all.filter((text) => /(?<!\p{L})akcj/iu.test(text))).toEqual([]);
    expect(all.filter((text) => /zdmuchnięc|resztę widać|to, czego pilnujecie, stoi|co kupić/i.test(text))).toEqual([]);
  });

  it('thanks the one who has helped', () => {
    expect(FIRESIDE_PL['Then thank you, Rook.']).toContain('dziękuję');
  });
});
