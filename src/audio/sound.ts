import { EFFECTS } from './effects';
import { Music, type Mood } from './music';

/** Everything the game plays is made here, by oscillators and noise. There are no recordings. */
export class Sound {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private effects: GainNode | null = null;
  /** For what is heard a second time. */
  private faint: GainNode | null = null;
  private music: Music | null = null;
  private mood: Mood = 'shore';
  private wantsSound = true;
  private wantsMusic = true;
  private readonly recent = new Map<string, number>();

  constructor() {
    // Browsers allow sound only after the first touch.
    const wake = (): void => {
      this.start();
      this.resume();
    };
    for (const name of ['pointerup', 'touchend', 'keydown'] as const) window.addEventListener(name, wake, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.context) return;
      if (document.hidden) void this.context.suspend();
      else this.resume();
    });
  }

  /** A phone call leaves the sound "interrupted" on iPhones, which is not the same as "suspended". */
  private resume(): void {
    const { context } = this;
    if (!context || context.state === 'running' || context.state === 'closed') return;
    // Refused when it was not a touch that asked. The next touch asks again.
    context.resume().catch(() => undefined);
  }

  private start(): void {
    if (this.context || !('AudioContext' in window)) return;
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 8;
    this.master = context.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(limiter).connect(context.destination);
    this.effects = context.createGain();
    this.effects.gain.value = this.wantsSound ? 1 : 0;
    this.effects.connect(this.master);
    this.faint = context.createGain();
    this.faint.gain.value = 0.35;
    this.faint.connect(this.effects);
    this.music = new Music(context, this.master);
    this.music.mood = this.mood;
    this.music.on = this.wantsMusic;
  }

  set(sound: boolean, music: boolean): void {
    this.wantsSound = sound;
    this.wantsMusic = music;
    if (this.effects && this.context) this.effects.gain.setTargetAtTime(sound ? 1 : 0, this.context.currentTime, 0.02);
    if (this.music) this.music.on = music;
  }

  place(mood: Mood): void {
    this.mood = mood;
    if (this.music) this.music.mood = mood;
  }

  readonly play = (name: string, faintly = false): void => {
    const { context } = this;
    const effects = faintly ? this.faint : this.effects;
    if (!context || !effects || !this.wantsSound || context.state !== 'running') return;
    const effect = EFFECTS[name];
    if (!effect) return;
    // The same sound twice at once is only louder.
    const now = context.currentTime;
    if (now - (this.recent.get(name) ?? -1) < 0.04) return;
    this.recent.set(name, now);
    effect(context, effects, now + 0.005);
  };
}
