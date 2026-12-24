import type { Quality } from './render/stage';

const WINDOW = 90;
const SLOW = 1 / 38;

/** Notices when a phone cannot keep up and says which picture quality to try instead. */
export class Pace {
  private times: number[] = [];

  /** Takes the length of one frame. Returns a lower quality when the last ones were too slow. */
  add(seconds: number, quality: Quality): Quality | null {
    // A long gap is a hidden page or a new mission being built, not a slow phone.
    if (seconds > 0.25) return null;
    this.times.push(seconds);
    if (this.times.length < WINDOW) return null;
    const middle = [...this.times].sort((a, b) => a - b)[WINDOW / 2]!;
    this.times = [];
    if (middle < SLOW || quality === 'low') return null;
    return quality === 'high' ? 'medium' : 'low';
  }

  reset(): void {
    this.times = [];
  }
}
