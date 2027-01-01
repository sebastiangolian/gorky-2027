import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_MISSIONS, EBB_MISSIONS } from '../src/game/missions';
import { MANY_PL, PL } from '../src/lang/pl';
import { TOLD_PL } from '../src/lang/pl';
import { Screens } from '../src/ui/screens';

/** A page as it is written, without a screen to show it on. */
const written = (name: 'leaveWatch' | 'watched' | 'won', ...args: unknown[]): string => {
  const proto = Screens.prototype as unknown as Record<string, (...all: unknown[]) => unknown>;
  let html = '';
  proto[name]!.call({ set: () => {}, cast: proto.cast, show: (_: string, page: string) => (html = page) }, ...args);
  return html;
};

describe('the page before a watch is left', () => {
  it('asks while the watch can still wait, and says that it is over after midnight', () => {
    expect(written('leaveWatch', 3, 'tonight', {})).toContain('<h2>Leave the watch?</h2>');
    const over = written('leaveWatch', 3, 'over', {});
    expect(over).toContain('<h2>The watch is over</h2>');
    // Nothing is "so far" any more.
    expect(over).toContain('Turns held: <b>3</b>.');
    expect(over).not.toContain('So far');
    expect(PL['The watch is over']).toBe('Koniec warty');
  });
});

describe('the result of a watch', () => {
  const result = (fell?: number): string => written('watched', 5, 6, false, [], [], { rewind: undefined }, { theme: 'pier', tonight: true, fell });

  it('counts the turns one way, and says in which one the crew fell', () => {
    expect(result(6)).toContain('Turns held: <b>5</b>. The crew fell in turn 6. Creatures beaten: 6.');
    expect(result()).not.toContain('fell in turn');
    expect(result(6)).toContain('<h2>The watch is over</h2>');
  });
});

describe('the faces on the result of a mission', () => {
  it('show who fell as hurt, and the others as glad', () => {
    const reward = { nobodyFell: false, extra: false, helps: [], chance: [], turns: null, salvage: 4, parts: [], rested: false };
    const html = written('won', {}, ALL_MISSIONS[0], reward, null, 0, ['rook'], {});
    expect(html.match(/class="hurt"/g)).toHaveLength(1);
    expect(html.match(/class="glad"/g)).toHaveLength(ALL_MISSIONS[0]!.crew.length - 1);
  });
});

describe('a mission that is won once more', () => {
  const page = (rest: object): string => written('won', {}, ALL_MISSIONS[2], { nobodyFell: true, extra: true, helps: [], chance: [], turns: null, salvage: 0, parts: [], rested: false, dare: null, ...rest }, null, 0, [], { replay: true });

  it('says how long it took and what the best was, where nothing is paid', () => {
    expect(page({ turns: { now: 6 } })).toContain('<p class="took">6 turns</p>');
    expect(page({ turns: { now: 6, best: 4 } })).toContain('6 turns · your best: 4');
    expect(page({ turns: { now: 3, best: 4 } })).toContain('3 turns · your best so far');
    expect(page({ turns: { now: 6 } })).not.toContain('salvage');
    expect(page({ turns: { now: 6 }, salvage: 2 })).toContain('+2 salvage');
  });

  it('says that something was a dare there', () => {
    expect(page({ chance: ['Juno deals the last blow'], salvage: 1 })).toContain('Juno deals the last blow<small>That was a dare here. It counts.</small>');
  });
});

describe('what a hint says is what the rules do', () => {
  const tips = EBB_MISSIONS.flatMap(({ tips }) => Object.values(tips ?? {}) as string[]);

  it('gives both prices of the sea, in both languages', () => {
    const sea = tips.find((tip) => tip.includes('The sea takes'))!;
    expect(sea).toContain('2 health, 3 if it throws over something');
    expect(TOLD_PL[sea]).toContain('2 zdrowia, a 3');
  });

  it('does not point at green numbers that may not be there', () => {
    const mending = tips.find((tip) => tip.startsWith('Tenders mend'))!;
    expect(mending).not.toContain('The green numbers show who');
    expect(TOLD_PL[mending]).not.toContain('pokazują, kogo');
  });

  it('is said the way people talk', () => {
    expect(PL['The hint for this turn is used. The next one comes next turn.']).toBe('Rada jest raz na turę. Wróci w następnej.');
    expect(PL['Extra: up to {n} salvage']).toBe('Poboczna: do {n} złomu');
    expect(PL['Half damage in the dark for {name}.']).toBe('{name} stoi w ciemności, więc oberwie słabiej.');
    expect(MANY_PL['{n} creatures fall'][2]).toBe('padnie {n} stworów');
    expect(MANY_PL['So far: {n} turns held.'][2]).toBe('Za wami na razie {n} tur.');
  });
});

describe('a finger that goes on after the last card', () => {
  const taps = new Map<string, () => void>();
  let lies = false;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    vi.stubGlobal('requestAnimationFrame', (then: () => void) => setTimeout(then, 16));
    vi.stubGlobal('window', { setTimeout, clearTimeout, clearInterval });
    vi.stubGlobal('document', { createElement: () => ({ setAttribute: () => {}, addEventListener: (what: string, does: () => void) => taps.set(what, does), remove: () => { lies = false; } }) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  /** The film closes, and the board is there two pictures later. */
  const over = (): void => {
    const root = { className: 'screens film', replaceChildren: () => {}, parentElement: { append: () => { lies = true; } } };
    Screens.prototype.close.call(Object.assign(Object.create(Screens.prototype), { root }));
    vi.advanceTimersByTime(32);
  };

  it('does nothing on the board for 0.7 s, and a tap does not make that shorter', () => {
    over();
    vi.advanceTimersByTime(100);
    taps.get('pointerdown')!();
    vi.advanceTimersByTime(590);
    expect(lies).toBe(true);
    vi.advanceTimersByTime(20);
    expect(lies).toBe(false);
  });

  it('is heard after a second and a half at most', () => {
    over();
    for (let i = 0; i < 14; i++) {
      vi.advanceTimersByTime(100);
      taps.get('pointerdown')!();
    }
    expect(lies).toBe(true);
    vi.advanceTimersByTime(100);
    expect(lies).toBe(false);
  });
});
