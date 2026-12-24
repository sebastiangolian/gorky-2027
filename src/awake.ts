/** How long the screen stays on after the last touch. Long enough to think, short enough for a phone put aside. */
const PATIENCE = 180_000;

/** Keeps the screen of a phone from going dark while a turn is being thought over. */
export class Awake {
  private lock: Promise<WakeLockSentinel | null> | null = null;
  private timer = 0;

  /** The player is here and in a battle. */
  touch(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.rest(), PATIENCE);
    if (this.lock || !('wakeLock' in navigator)) return;
    const asked = navigator.wakeLock.request('screen').then((lock) => {
      // The phone takes it back by itself when the page is hidden.
      lock.addEventListener('release', () => {
        if (this.lock === asked) this.lock = null;
      });
      return lock;
    }).catch(() => {
      // Refused, for example to save the battery. The next touch may ask again.
      if (this.lock === asked) this.lock = null;
      return null;
    });
    this.lock = asked;
  }

  rest(): void {
    window.clearTimeout(this.timer);
    const { lock } = this;
    this.lock = null;
    void lock?.then((held) => held?.release()).catch(() => undefined);
  }
}
