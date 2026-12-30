/** Taps on one place, or on one key, that follow each other this closely (in milliseconds) are one row of taps. */
export const ROW = 2000;
/** That far from the last one a tap is still meant for the same place. A finger is not exact. */
const NEAR = 48;

/** Where a finger came down, or nothing for a key. */
type Place = { x: number; y: number } | null;

/**
 * Whoever taps the same place again and again, or one key, does not stop at once when a page comes up under the finger. What
 * such a row of taps hits there was not meant. A tap somewhere else, after a rest, or after a single tap counts at once.
 * Nobody is told of this, so it has an end: whoever has had the page before them for as long as a row may pause sees what they press.
 */
export class Rhythm {
  private place: Place = null;
  /** When the taps of the row came. */
  private row: number[] = [];

  /** All times are those of the events themselves: a phone that is busy with a new page hands them over late. */
  beat(at: number, place: Place): void {
    const last = this.place;
    const same = place && last ? Math.hypot(place.x - last.x, place.y - last.y) <= NEAR : place === last;
    this.row = same && at - (this.row.at(-1) ?? -Infinity) <= ROW ? [...this.row, at] : [at];
    this.place = place;
  }

  /** Whoever goes to another button first has looked at the page. */
  rest(): void {
    this.row = [];
  }

  /**
   * The tap that has just come goes on with a row that was under way before the page `came`, and the page has not been `seen` for long.
   * A click that no finger and no key has made, as a screen reader does, never does.
   */
  drums(at: number, came: number, seen = came): boolean {
    return at - seen < ROW && at - (this.row.at(-1) ?? -Infinity) <= ROW && this.row.filter((one) => one < came).length > 1;
  }
}
