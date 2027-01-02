import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/random';
import { dusk, run } from '../src/game/battle';
import { targets, unitById, wardOf } from '../src/game/board';
import { ALL_MISSIONS } from '../src/game/missions';
import { createBattle, recruit } from '../src/game/setup';
import { CREW } from '../src/game/kinds';
import type { AttackId } from '../src/game/attacks';
import type { Battle, Command } from '../src/game/state';
import { foretell } from '../src/foretell';
import { playTurn } from './bot';
import { declare, find, scene } from './helpers';
import { table } from './table';

type Blow = Extract<Command, { do: 'attack' }>;
const plain = (text: string): string => text.replace(/<[^>]*>/g, '').replaceAll('\u00a0', ' ');
/** What the panel shows while this is being aimed. */
const aimed = (b: Battle, who: 'mara' | 'rook' | 'hessel' | 'edda' | 'tam', id: AttackId, x: number, y: number) => {
  const play = table(b, who);
  play.pending = { do: 'attack', id: find(b, who).id, attack: id, at: { x, y } };
  play.refresh();
  const { harm, spares, fatal, hint } = play.shown;
  return { harm, spares, fatal, text: plain(hint!.text) };
};

describe('the yes of an attack that costs our own only when the turn ends', () => {
  it('warns of a push into the row that the sea takes', () => {
    const b = scene(['.....', '.....', '..H..', '..M..', '.....', '.....'], { flood: 1 });
    const shown = aimed(b, 'hessel', 'foghorn', 2, 3);
    expect(shown).toMatchObject({ harm: 'Mara −2', spares: false, fatal: false });
    expect(shown.text).toContain('Mara is pushed 2 cells, −2 when the turn ends (sea)');
  });

  it('has the skull when the sea is the end of her, and the sentence says so', () => {
    const b = scene(['.....', '.....', '..H..', '..M..', '.....', '.....'], { flood: 1 });
    find(b, 'mara').hp = 2;
    const shown = aimed(b, 'hessel', 'foghorn', 2, 3);
    expect(shown).toMatchObject({ harm: 'Mara falls', spares: false, fatal: true });
    expect(shown.text).toContain('Mara is pushed 2 cells and will fall when the turn ends (sea)');
  });

  it('warns of a push to where the deck throws them overboard', () => {
    const b = { ...scene(['......', '....B.', '....M.', '.....~', '......'], { heel: { every: 2, to: 1 } }), turn: 2 };
    const shown = aimed(b, 'tam', 'shout', 4, 2);
    expect(shown).toMatchObject({ harm: 'Mara −2', spares: false });
    expect(shown.text).toContain('Mara is pushed 1 cell, −2 when the turn ends (water)');
  });

  it('warns of a push to where something heavy rolls', () => {
    const b = { ...scene(['.......', '...B...', '...M...', 'q......', '.......'], { heel: { every: 2, to: 1 } }), turn: 2 };
    const shown = aimed(b, 'tam', 'shout', 3, 2);
    expect(shown).toMatchObject({ harm: 'Mara −2', spares: false });
    expect(shown.text).toContain('Mara is pushed 1 cell, −2 when the turn ends (ballast)');
  });

  it('warns of a push onto a cell that a creature is about to strike', () => {
    const b = declare(scene(['.....', '.BM..', '.....', '...s.']), 'shuck', 'pinch', { dir: 0 });
    Object.assign(find(b, 'shuck'), { x: 3, y: 2 });
    const shown = aimed(b, 'tam', 'shout', 2, 1);
    expect(shown).toMatchObject({ harm: 'Mara −2', spares: false });
    expect(shown.text).toContain('Mara is pushed 1 cell, −2 when the turn ends (pinch)');
  });

  it('warns of a creature that is pushed to where its blow hits somebody who was safe', () => {
    const b = declare(scene(['...R.', '.....', '.Ms..']), 'shuck', 'pinch', { dir: 0 });
    Object.assign(find(b, 'rook'), { x: 3, y: 1 });
    const shown = aimed(b, 'mara', 'hook', 2, 2);
    expect(shown).toMatchObject({ harm: 'Rook −2', spares: false });
    expect(shown.text).toContain('Rook −2 when the turn ends (pinch)');
  });

  it('warns of a barrel where a creature is about to strike, and still says what the barrel does', () => {
    const b = declare(scene(['.....', '.D..s', '.....']), 'shuck', 'pinch', { dir: 3 });
    Object.assign(find(b, 'shuck'), { x: 3, y: 1 });
    const shown = aimed(b, 'edda', 'keg', 2, 1);
    expect(shown).toMatchObject({ harm: 'Edda −3', spares: false });
    expect(shown.text).toBe('Edda −3 when the turn ends (explosion, fire), a barrel here. When it is hit: 2 damage all around, and fire.');
  });

  it('warns of a lamp that somebody will be knocked into', () => {
    const b = declare(scene(['.......', 'h..M.R.', '.......']), 'hullback', 'ram', { dir: 1 });
    Object.assign(find(b, 'rook'), { x: 4, y: 2 });
    const shown = aimed(b, 'rook', 'worklamp', 4, 1);
    expect(shown).toMatchObject({ harm: 'Mara −1', spares: false });
    // Three she loses anyway.
    expect(shown.text).toContain('Mara loses 1 more when the turn ends (knocked into something)');
  });
});

describe('what the words say of the end of the turn', () => {
  /** Rook rivets Mara, whom a creature pinches anyway: both cost her the same. */
  const riveted = (hp: number) => {
    const b = declare(scene(['.....', '.RM..', '.....', '.....', '..s..']), 'shuck', 'pinch', { dir: 0 });
    Object.assign(find(b, 'shuck'), { x: 2, y: 2 });
    find(b, 'mara').hp = hp;
    const rook = find(b, 'rook');
    const blow = rook.attacks.flatMap((attack) => targets(b, rook, attack).map((at): Blow => ({ do: 'attack', id: rook.id, attack, at })))
      .find((one) => unitById(run(b, one).battle, find(b, 'mara').id)?.hp === hp - 2)!;
    return aimed(b, 'rook', blow.attack as AttackId, blow.at.x, blow.at.y);
  };

  it('is that she falls, where the button says so, and names no blow that she got without it as well', () => {
    for (const hp of [4, 3]) {
      const shown = riveted(hp);
      expect(shown, `${hp}`).toMatchObject({ harm: 'Mara falls', fatal: true });
      expect(shown.text, `${hp}`).toContain('Mara −2 and will fall when the turn ends.');
    }
  });

  it('is all that the sea takes again of a bandage, also where the button has nothing to warn of', () => {
    for (const [less, harm, said] of [[1, 'Mara −1', 'Mara +1, −2 when the turn ends (sea)'], [2, null, 'Mara +2, −2 when the turn ends (sea)']] as const) {
      const b = scene(['.....', '.....', '..H..', '..M..', '.....', '..$..'], { flood: 1, goal: { kind: 'watch' } });
      b.turn = b.flood = 11;
      find(b, 'mara').hp = find(b, 'mara').maxHp - less;
      const shown = aimed(b, 'hessel', 'foghorn', 2, 3);
      expect(shown).toMatchObject({ harm, fatal: false });
      expect(shown.text).toContain(said);
    }
  });
});

describe('a lamp and the button', () => {
  /** Only the work lamp of Rook stands where the barrel bursts. */
  const worklamp = (dare: boolean) => {
    const b = scene(['l....', '.....', 'R...o', '.....', '.....', '...M.'], { goal: { kind: 'lamps' } });
    b.props.push({ id: 999, kind: 'lamp', x: 4, y: 1, lit: true, own: true });
    if (dare) b.dare = { id: 'test', kind: 'lamps', n: 0, pays: 2, count: 0, state: 'open' };
    const rook = find(b, 'rook');
    const play = table(b, 'rook');
    play.pending = rook.attacks.flatMap((attack) => targets(b, rook, attack).map((at): Blow => ({ do: 'attack', id: rook.id, attack, at })))
      .find((one) => run(b, one).events.some((event) => event.t === 'prop' && event.prop.id === 999 && event.prop.lit === false))!;
    play.attack = play.pending.do === 'attack' ? play.pending.attack : null;
    play.refresh();
    return { snuffs: play.shown.snuffs, text: plain(play.shown.hint!.text) };
  };

  it('is red for the work lamp only where a dare counts it', () => {
    expect(worklamp(false).snuffs).toBe(false);
    expect(worklamp(false).text).toContain('a lamp goes out');
    expect(worklamp(true).snuffs).toBe(true);
  });

  it('is red where the lamp goes out only when the turn ends, and only because of the order', () => {
    const pulled = (lamp: string) => {
      const b = declare(scene(['l....', lamp, '.Mk..'], { goal: { kind: 'lamps' } }), 'wickeater', 'snuff', { dir: 0 });
      find(b, 'wickeater').hp = 3;
      const play = table(b, 'mara');
      play.pending = { do: 'attack', id: find(b, 'mara').id, attack: 'hook', at: { x: 2, y: 2 } };
      play.refresh();
      return { snuffs: play.shown.snuffs, text: plain(play.shown.hint!.text) };
    };
    const late = pulled('...L.');
    expect(late.snuffs).toBe(true);
    expect(late.text).toContain('a lamp goes out when the turn ends');
    // The creature stood before this one and would have hit it without the order: pulling it away saves it.
    const saved = pulled('..L..');
    expect(saved.snuffs).toBe(false);
    expect(saved.text).not.toContain('goes out');
    // Here it goes out anyway.
    const anyway = declare(scene(['l....', '..L..', '..k..', '.....', 'R....'], { goal: { kind: 'lamps' } }), 'wickeater', 'snuff', { dir: 0 });
    const play = table(anyway, 'rook');
    play.pending = { do: 'attack', id: find(anyway, 'rook').id, attack: 'worklamp', at: { x: 1, y: 4 } };
    play.refresh();
    expect(play.shown.snuffs).toBe(false);
    expect(plain(play.shown.hint!.text)).not.toContain('goes out');
  });
});

describe('the yes of an attack stays as it is', () => {
  it('where they would be hit anyway', () => {
    const b = declare(scene(['.....', 'R.Ms.', '.....']), 'shuck', 'pinch', { dir: 3 });
    expect(aimed(b, 'rook', 'worklamp', 0, 0)).toMatchObject({ harm: null, spares: false, fatal: false });
  });

  it('where it saves more than it costs, and says the number all the same', () => {
    const b = declare(scene(['.......', '.H.d...', '....R..', '.......']), 'drudge', 'slam', { dir: 2 });
    find(b, 'drudge').hp = 1;
    const shown = aimed(b, 'hessel', 'oil', 2, 1);
    expect(shown).toMatchObject({ harm: 'Hessel −1', spares: true, fatal: false });
    expect(shown.text).toContain('Hessel −1 when the turn ends (fire)');
    // Not if it is the end of him.
    find(b, 'hessel').hp = 1;
    expect(aimed(b, 'hessel', 'oil', 2, 1)).toMatchObject({ harm: 'Hessel falls', spares: false, fatal: true });
  });

  it('for a second tap, which does it, unless the blow itself strikes one of ours', () => {
    const b = declare(scene(['.......', '.H.d...', '....R..', '.......']), 'drudge', 'slam', { dir: 2 });
    find(b, 'drudge').hp = 1;
    const again = (x: number, y: number): string[] => {
      const play = table(b, 'hessel');
      play.choose('oil');
      play.point({ x, y }, null);
      play.posed.at = -9999;
      play.point({ x, y }, null);
      return play.log;
    };
    expect(again(2, 1)).toEqual(['attack']);
    expect(again(3, 2)).toEqual(['refused: harm']);
  });
});

it('a walk to such a place needs no warning: the board shows at once what it costs, and the walk can be taken back', () => {
  const sea = scene(['.....', '.....', '..M..', '.....'], { flood: 1 });
  const deck = { ...scene(['......', '......', '....M.', '.....~', '......'], { heel: { every: 2, to: 1 } }), turn: 2 };
  const blow = declare(scene(['.....', '..M..', '.....', '...s.']), 'shuck', 'pinch', { dir: 0 });
  Object.assign(find(blow, 'shuck'), { x: 3, y: 2 });
  for (const [b, to] of [[sea, { x: 2, y: 3 }], [deck, { x: 4, y: 3 }], [blow, { x: 3, y: 1 }]] as const) {
    const { id } = find(b, 'mara');
    expect(table(b, 'mara').forecast.get(id)).toBeUndefined();
    expect(table(run(b, { do: 'move', id, to }).battle, 'mara').forecast.get(id)).toMatchObject({ loss: 2, threat: true });
  }
});

/** The rule in other words than in the game: everybody's health at the end of the turn, with the order and without it. */
const ruled = (b: Battle, blow: Blow): 'red' | 'amber' | 'plain' => {
  const { battle: after } = run(b, blow);
  const [without, then] = [dusk(b), after.result === 'playing' ? dusk(after) : after];
  const ward = wardOf(b);
  const ours = [...b.units.filter(({ side }) => side === 'crew').map(({ id, hp }) => ({ hp, left: (end: Battle) => unitById(end, id)?.hp ?? 0 })), ...(ward ? [{ hp: ward.hp!, left: (end: Battle) => wardOf(end)?.hp ?? 0 }] : [])];
  const healed = run(b, blow).events.flatMap((event) => (event.t === 'heal' ? [event] : []));
  const struck = ours.some(({ hp, left }) => left(after) < hp) || healed.length > 0 && run(b, blow).events.some((event) => event.t === 'hurt' && unitById(b, event.id)?.side === 'crew');
  const worse = ours.some(({ hp, left }) => Math.min(left(then), hp) < Math.min(left(without), hp));
  if (!struck && !worse) return 'plain';
  const falls = ours.some(({ left }) => left(after) === 0 || (left(then) === 0 && left(without) > 0));
  const lost = (end: Battle): number => ours.reduce((sum, { hp, left }) => sum + Math.max(0, hp - left(end)), 0);
  return !falls && lost(then) < lost(without) ? 'amber' : 'red';
};

it('the yes is red exactly when somebody of ours pays for it, on many boards of all missions', () => {
  const seen = { red: 0, amber: 0, plain: 0, late: 0 };
  const wrong: string[] = [];
  for (const [i, mission] of ALL_MISSIONS.entries()) {
    const random = new Random(i + 1);
    let b = createBattle(mission, mission.crew.map((kind) => ({ ...recruit(kind), attacks: [...CREW[kind].attacks] })), i + 1, i % 2 === 0 ? 'grim' : 'steady');
    for (let turn = 0; turn < 4 && b.result === 'playing'; turn++) {
      for (const unit of b.units.filter(({ side, acted }) => side === 'crew' && !acted)) {
        const play = table(b, unit.kind);
        const blows = unit.attacks.flatMap((id) => targets(b, unit, id).map(({ x, y }): Blow => ({ do: 'attack', id: unit.id, attack: id, at: { x, y } })));
        for (let n = 0; n < 4 && blows.length > 0; n++) {
          const blow = random.pick(blows);
          play.pending = blow;
          play.refresh();
          const { harm, spares } = play.shown;
          const said = harm === null ? 'plain' : spares ? 'amber' : 'red';
          const rule = ruled(b, blow);
          seen[rule]++;
          const text = foretell(b, blow).parts.join(', ');
          if (/when the turn ends \(/.test(text)) seen.late++;
          if (said !== rule) wrong.push(`${mission.id} turn ${b.turn}: ${unit.kind} ${JSON.stringify(blow)} is ${said} and not ${rule}: ${text}`);
          // Whatever the button says is also in the sentence.
          if (harm !== null && !text.includes('class="harm"')) wrong.push(`${mission.id} turn ${b.turn}: ${harm}, but ${text}`);
        }
      }
      b = run(playTurn(b, { care: 0.4, random }), { do: 'end' }).battle;
    }
  }
  expect(wrong).toEqual([]);
  for (const kind of ['red', 'amber', 'plain', 'late'] as const) expect(seen[kind], kind).toBeGreaterThan(5);
});
