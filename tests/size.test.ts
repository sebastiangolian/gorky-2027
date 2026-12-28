import { describe, expect, it } from 'vitest';
import { shrunk } from '../src/size';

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
