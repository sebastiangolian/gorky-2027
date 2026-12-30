import { Random } from '../core/random';
import type { Theme } from '../render/themes';
import { noiseOf } from './effects';

export type Mood = 'shore' | 'danger' | 'works' | 'chapel' | 'ebb' | 'rig' | 'sail' | 'boss' | 'dawn';

interface Score {
  /** Seconds for one chord. */
  bar: number;
  /** Notes in half tones above D. */
  chords: readonly (readonly number[])[];
  /** Notes the lonely tune may use. */
  scale: readonly number[];
  /** Chance of a note on each of eight beats. */
  tune: number;
  drum: readonly number[];
  /** Beats with something metal. */
  clank?: readonly number[];
  /** Beats with a bell, on the lowest note of the chord. */
  bell?: readonly number[];
  sea: number;
  /** Where there is no sea there is wind. */
  wind?: number;
  /** An engine under the floor. */
  hum?: number;
}

/** Slow chords in D minor with a wandering tune. Written for this game and never the same twice. */
export const SCORES: Record<Mood, Score> = {
  shore: { bar: 8, chords: [[0, 7, 15], [-4, 8, 15], [-7, 5, 12], [-5, 7, 14]], scale: [12, 14, 15, 19, 22, 24], tune: 0.26, drum: [], sea: 0.05 },
  danger: { bar: 6, chords: [[0, 7, 13], [0, 6, 15], [-4, 3, 13], [-1, 6, 14]], scale: [12, 13, 15, 18, 19], tune: 0.14, drum: [0, 5], sea: 0.03 },
  works: { bar: 5.6, chords: [[0, 7, 15], [-2, 5, 14], [-4, 3, 12], [-5, 7, 11]], scale: [12, 15, 17, 19, 22], tune: 0.12, drum: [0, 4], clank: [2, 5, 6], sea: 0.015, hum: 0.018 },
  chapel: { bar: 7.2, chords: [[0, 7, 15], [-4, 3, 12], [-7, 5, 8], [-2, 5, 14]], scale: [12, 14, 15, 19, 20], tune: 0.12, drum: [0], bell: [0, 3], sea: 0.035 },
  ebb: { bar: 6.8, chords: [[0, 7, 14], [-2, 7, 12], [3, 10, 14], [-5, 2, 12]], scale: [14, 17, 19, 24, 26], tune: 0.2, drum: [0, 5], sea: 0, wind: 0.05 },
  rig: { bar: 4.8, chords: [[0, 7, 12], [0, 8, 13], [-1, 6, 14], [0, 5, 15]], scale: [12, 13, 17, 19], tune: 0.1, drum: [0, 2, 4, 6], clank: [3, 7], sea: 0.012, wind: 0.018, hum: 0.032 },
  sail: { bar: 5.2, chords: [[0, 7, 15], [3, 10, 15], [-2, 5, 14], [-5, 7, 12]], scale: [12, 14, 15, 17, 19, 22], tune: 0.24, drum: [0, 3, 6], sea: 0.045, wind: 0.02 },
  boss: { bar: 3.6, chords: [[0, 7, 13], [1, 8, 13], [-4, 6, 12], [-1, 5, 14]], scale: [12, 13, 18, 19, 24], tune: 0.24, drum: [0, 2, 3, 6], sea: 0.02 },
  dawn: { bar: 7, chords: [[0, 7, 16], [5, 12, 21], [-3, 9, 16], [7, 14, 19]], scale: [12, 14, 16, 19, 21, 24], tune: 0.42, drum: [], sea: 0.05 },
};

/** What a place sounds like while there is something to be afraid of. */
export const MOODS: Record<Theme, Mood> = { pier: 'danger', town: 'danger', garden: 'danger', tower: 'danger', works: 'works', pans: 'works', mine: 'works', chapel: 'chapel', ebb: 'ebb', rig: 'rig', stage: 'rig', deck: 'sail', lightship: 'sail' };

const pitch = (note: number): number => 73.42 * 2 ** (note / 12);

export class Music {
  private readonly out: GainNode;
  private readonly echo: DelayNode;
  private readonly sea: GainNode;
  /** How much the sea comes and goes. */
  private readonly swell: GainNode;
  private readonly wind: GainNode;
  private readonly hum: GainNode;
  private readonly random = new Random(Date.now());
  private next = 0;
  private bar = 0;
  private playing = false;
  private current: Mood = 'shore';

  constructor(private readonly context: AudioContext, master: AudioNode) {
    this.out = context.createGain();
    this.out.gain.value = 0;
    this.out.connect(master);
    this.echo = context.createDelay(2);
    this.echo.delayTime.value = 0.62;
    const back = context.createGain();
    back.gain.value = 0.42;
    const soft = context.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 1500;
    this.echo.connect(soft).connect(back).connect(this.echo);
    back.connect(this.out);

    // The sea never stops.
    const waves = context.createBufferSource();
    waves.buffer = noiseOf(context);
    waves.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.sea = context.createGain();
    this.sea.gain.value = 0.05;
    const swell = context.createOscillator();
    swell.frequency.value = 0.11;
    this.swell = context.createGain();
    this.swell.gain.value = 0.025;
    swell.connect(this.swell).connect(this.sea.gain);
    waves.connect(filter).connect(this.sea).connect(this.out);
    waves.start();
    swell.start();

    // Wind is the same noise through a narrow gap that opens and closes.
    this.wind = context.createGain();
    this.wind.gain.value = 0;
    const gap = context.createBiquadFilter();
    gap.type = 'bandpass';
    gap.frequency.value = 520;
    gap.Q.value = 2.4;
    for (const [rate, far] of [[0.07, 190], [0.19, 90]] as const) {
      const gust = context.createOscillator();
      gust.frequency.value = rate;
      const reach = context.createGain();
      reach.gain.value = far;
      gust.connect(reach).connect(gap.frequency);
      gust.start();
    }
    waves.connect(gap).connect(this.wind).connect(this.out);

    this.hum = context.createGain();
    this.hum.gain.value = 0;
    const lid = context.createBiquadFilter();
    lid.type = 'lowpass';
    lid.frequency.value = 210;
    // Two engines that never quite agree.
    for (const pitch of [55, 55.7]) {
      const engine = context.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = pitch;
      engine.connect(lid);
      engine.start();
    }
    lid.connect(this.hum).connect(this.out);
    setInterval(() => this.write(), 500);
  }

  set on(on: boolean) {
    this.playing = on;
    this.out.gain.setTargetAtTime(on ? 1 : 0, this.context.currentTime, 0.4);
    if (on) this.next = Math.max(this.next, this.context.currentTime + 0.1);
  }

  set mood(mood: Mood) {
    if (mood === this.current) return;
    this.current = mood;
    const { sea, wind = 0, hum = 0 } = SCORES[mood];
    const now = this.context.currentTime;
    this.sea.gain.setTargetAtTime(sea, now, 1);
    this.swell.gain.setTargetAtTime(sea / 2, now, 1);
    this.wind.gain.setTargetAtTime(wind, now, 1);
    this.hum.gain.setTargetAtTime(hum, now, 1);
  }

  /** Writes the next chord a little before it is due. */
  private write(): void {
    const now = this.context.currentTime;
    if (!this.playing || this.context.state !== 'running') return;
    if (this.next < now) this.next = now + 0.1;
    if (this.next > now + 1.5) return;
    const score = SCORES[this.current];
    const chord = score.chords[this.bar % score.chords.length]!;
    chord.forEach((note, i) => this.pad(pitch(note + (i === 0 ? 0 : 12)), this.next, score.bar * 1.25, i === 0 ? 0.1 : 0.035));
    for (let beat = 0; beat < 8; beat++) {
      const at = this.next + (beat * score.bar) / 8;
      if (this.random.chance(score.tune)) this.pluck(pitch(this.random.pick(score.scale) + 12), at + this.random.range(0, 0.04));
      if (score.drum.includes(beat)) this.drum(at, beat === 0 ? 0.3 : 0.17);
      // Not every time, or it would be a clock.
      if (score.clank?.includes(beat) && this.random.chance(0.6)) this.clank(at);
      if (score.bell?.includes(beat) && this.random.chance(0.7)) this.bell(pitch(chord[0]! + 12), at, beat === 0 ? 0.07 : 0.035);
    }
    if (this.random.chance(0.16)) this.far(this.next + this.random.range(0, score.bar * 0.6));
    this.next += score.bar;
    this.bar += 1;
  }

  private pad(frequency: number, at: number, long: number, loud: number): void {
    const { context } = this;
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, at);
    filter.frequency.linearRampToValueAtTime(720, at + long * 0.45);
    filter.frequency.linearRampToValueAtTime(240, at + long);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + long * 0.35);
    gain.gain.linearRampToValueAtTime(0, at + long);
    for (const detune of [-6, 6]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = frequency;
      oscillator.detune.value = detune;
      oscillator.connect(filter);
      oscillator.start(at);
      oscillator.stop(at + long);
    }
    filter.connect(gain).connect(this.out);
  }

  /** Something between a music box and a buoy. */
  private pluck(frequency: number, at: number): void {
    for (const [ratio, loud, long] of [[1, 0.055, 1.8], [2.76, 0.016, 0.7], [5.4, 0.006, 0.3]] as const) this.ring(frequency * ratio, at, loud, long);
  }

  /** A hammer on a pipe, some rooms away. */
  private clank(at: number): void {
    const base = this.random.range(380, 460);
    for (const [ratio, loud, long] of [[1, 0.02, 0.35], [1.72, 0.014, 0.22], [3.36, 0.008, 0.12]] as const) this.ring(base * ratio, at, loud, long);
  }

  private bell(frequency: number, at: number, loud: number): void {
    for (const [ratio, part, long] of [[0.5, 0.5, 5], [1, 1, 4], [1.19, 0.5, 2.6], [2, 0.45, 1.8], [2.74, 0.2, 1]] as const) this.ring(frequency * ratio, at, loud * part, long);
  }

  private ring(frequency: number, at: number, loud: number, long: number): void {
    const { context } = this;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
    oscillator.connect(gain);
    gain.connect(this.out);
    gain.connect(this.echo);
    oscillator.start(at);
    oscillator.stop(at + long + 0.05);
  }

  /** Something out there: a hull that creaks, or a buoy, or neither. */
  private far(at: number): void {
    const { context } = this;
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const low = this.random.range(90, 170);
    const long = this.random.range(1.2, 2.6);
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(low, at);
    oscillator.frequency.linearRampToValueAtTime(low * this.random.range(1.15, 1.6), at + long * 0.4);
    oscillator.frequency.linearRampToValueAtTime(low * 0.9, at + long);
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 5;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.07, at + long * 0.3);
    gain.gain.linearRampToValueAtTime(0, at + long);
    oscillator.connect(filter).connect(gain);
    gain.connect(this.out);
    gain.connect(this.echo);
    oscillator.start(at);
    oscillator.stop(at + long);
  }

  private drum(at: number, loud: number): void {
    const { context } = this;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.setValueAtTime(92, at);
    oscillator.frequency.exponentialRampToValueAtTime(38, at + 0.22);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    oscillator.connect(gain).connect(this.out);
    oscillator.start(at);
    oscillator.stop(at + 0.55);
  }
}
