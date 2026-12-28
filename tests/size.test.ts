import { describe, expect, it } from 'vitest';
import { grown, shrunk, type Room } from '../src/size';

const PIXEL = { w: 412, h: 915 };

describe('a page that the browser has shrunk', () => {
  it('is found on a phone with "Desktop site" on, upright and lying', () => {
    expect(shrunk({ w: 980, h: 2058 }, PIXEL, true)).toBeCloseTo(980 / 412);
    expect(shrunk({ w: 1400, h: 600 }, { w: 915, h: 412 }, true)).toBeCloseTo(1400 / 915);
    // Some browsers do not turn the screen with the phone.
    expect(shrunk({ w: 1400, h: 600 }, PIXEL, true)).toBeCloseTo(1400 / 915);
  });

  it('is found where the browser says that the screen is as wide as the page', () => {
    expect(shrunk({ w: 980, h: 2058 }, { w: 980, h: 2176 }, true)).toBeCloseTo(980 / 412);
  });

  it('is found in a split screen, where the page can be wider than high on a phone that stands', () => {
    expect(shrunk({ w: 980, h: 900 }, PIXEL, true)).toBeCloseTo(980 / 412);
    expect(shrunk({ w: 980, h: 400 }, PIXEL, true, false)).toBeCloseTo(980 / 412);
    // The left half of a lying phone, 457 px wide.
    expect(shrunk({ w: 980, h: 830 }, { w: 915, h: 412 }, true, true)).toBeCloseTo(830 / 412);
    expect(shrunk({ w: 457, h: 360 }, { w: 915, h: 412 }, true, true)).toBe(1);
  });

  it('is not seen on a slender tablet that says its real size', () => {
    expect(shrunk({ w: 600, h: 940 }, { w: 600, h: 1024 }, true)).toBe(1);
    expect(shrunk({ w: 1024, h: 520 }, { w: 1024, h: 600 }, true)).toBe(1);
    expect(shrunk({ w: 1536, h: 730 }, { w: 1536, h: 864 }, true)).toBe(1);
    expect(shrunk({ w: 980, h: 1535 }, { w: 600, h: 1024 }, true)).toBeCloseTo(980 / 600);
  });

  it('is not seen where there is none', () => {
    expect(shrunk({ w: 412, h: 800 }, PIXEL, true)).toBe(1);
    expect(shrunk({ w: 915, h: 360 }, { w: 915, h: 412 }, true)).toBe(1);
    expect(shrunk({ w: 320, h: 460 }, { w: 320, h: 568 }, true)).toBe(1);
    // A tablet, and a computer whose window is narrow.
    expect(shrunk({ w: 820, h: 1180 }, { w: 820, h: 1180 }, true)).toBe(1);
    expect(shrunk({ w: 980, h: 1300 }, { w: 800, h: 1280 }, true)).toBe(1);
    expect(shrunk({ w: 600, h: 1300 }, { w: 2560, h: 1440 }, false)).toBe(1);
    expect(shrunk({ w: 412, h: 800 }, { w: 0, h: 0 }, true)).toBe(1);
  });
});

describe('the size of the game in a window', () => {
  /** What is left of a window for the pages, and how much they are enlarged. */
  const laid = (w: number, h: number, touch: boolean): Room & { times: number } => {
    const times = grown({ w, h }, touch);
    return { w: w / times, h: h / times, times };
  };

  it('leaves every phone alone', () => {
    for (const [w, h] of [[320, 568], [360, 640], [390, 664], [412, 865], [430, 932], [480, 1040]] as const) {
      expect(grown({ w, h }, true), `${w}x${h}`).toBe(1);
      expect(grown({ w: h, h: w }, true), `${h}x${w}`).toBe(1);
    }
    expect(grown({ w: 915, h: 412 }, false)).toBe(1);
  });

  it.each([[600, 960, 1.25], [673, 841, 1.11], [768, 1024, 1.35], [800, 1280, 1.67], [820, 1180, 1.55], [1024, 1366, 1.8]])('%i×%i upright is a phone that is a little wider, enlarged', (w, h, times) => {
    const room = laid(w, h, true);
    expect(room.times).toBeCloseTo(times, 1);
    expect(room.w).toBeGreaterThanOrEqual(479.9);
    expect(room.w).toBeLessThanOrEqual(610);
    expect(room.h).toBeGreaterThanOrEqual(759.9);
  });

  it.each([[960, 600, 1.18], [1024, 768, 1.38], [1180, 820, 1.59], [1280, 800, 1.57], [1366, 1024, 1.85], [1024, 520, 1.02], [841, 673, 1.14], [820, 700, 1.17]])('%i×%i lying is a lying phone, enlarged', (w, h, times) => {
    const room = laid(w, h, true);
    expect(room.times).toBeCloseTo(times, 1);
    expect(room.w).toBeGreaterThanOrEqual(700);
    expect(room.h).toBeGreaterThanOrEqual(509.9);
    // The styles for lying phones.
    expect(room.h).toBeLessThan(620);
  });

  it.each([[1280, 720, 1.2], [1440, 900, 1.5], [1920, 1080, 1.8], [2560, 1440, 2.4]])('%i×%i with a mouse has more room than with a finger', (w, h, times) => {
    const room = laid(w, h, false);
    expect(room.times).toBeCloseTo(times, 2);
    expect(room.times).toBeLessThan(grown({ w, h }, true));
    expect(room.h).toBeLessThan(620);
  });

  it('grows with the window without a jump, but for the moment when it is turned', () => {
    for (const touch of [true, false]) for (const height of [420, 600, 760, 900, 1300]) {
      for (let w = 300; w < 2600; w++) {
        if (w === height) continue;
        expect(Math.abs(grown({ w: w + 1, h: height }, touch) - grown({ w, h: height }, touch)), `${w}x${height}`).toBeLessThan(0.01);
      }
    }
  });
});
