type Effect = (context: AudioContext, out: AudioNode, at: number) => void;

let noise: AudioBuffer | undefined;
export const noiseOf = (context: BaseAudioContext): AudioBuffer => {
  if (noise?.sampleRate === context.sampleRate) return noise;
  noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
};

interface Tone {
  from: number;
  to?: number;
  long: number;
  loud?: number;
  kind?: OscillatorType;
  after?: number;
  attack?: number;
}

const tone = ({ from, to = from, long, loud = 0.2, kind = 'sine', after = 0, attack = 0.004 }: Tone): Effect => (context, out, start) => {
  const at = start + after;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = kind;
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + long);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(loud, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
  oscillator.connect(gain).connect(out);
  oscillator.start(at);
  oscillator.stop(at + long + 0.02);
};

interface Hiss {
  from: number;
  to?: number;
  long: number;
  loud?: number;
  sharp?: number;
  kind?: BiquadFilterType;
  after?: number;
  attack?: number;
}

const hiss = ({ from, to = from, long, loud = 0.2, sharp = 1, kind = 'bandpass', after = 0, attack = 0.004 }: Hiss): Effect => (context, out, start) => {
  const at = start + after;
  const source = context.createBufferSource();
  source.buffer = noiseOf(context);
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = kind;
  filter.Q.value = sharp;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + long);
  // A filter lets through only a little of the noise, the less the lower it sits.
  const makeUp = kind === 'lowpass' ? (from < 200 ? 6 : 1.4) : from < 600 ? 3.6 : 2.4;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(loud * makeUp, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
  source.connect(filter).connect(gain).connect(out);
  source.start(at, Math.random());
  source.stop(at + long + 0.02);
};

const all = (...parts: Effect[]): Effect => (context, out, at) => parts.forEach((part) => part(context, out, at));

/** Partials of a struck bell. */
const bell = (base: number, long: number, loud: number, after = 0): Effect =>
  all(...([[0.5, 1], [1, 0.8], [1.19, 0.5], [1.5, 0.35], [2, 0.4], [2.74, 0.2], [3.76, 0.12]] as const).map(([ratio, share]) => tone({ from: base * ratio, long: long / Math.sqrt(ratio), loud: loud * share, after })));

const crunch = all(hiss({ from: 3200, to: 900, long: 0.13, loud: 0.3, sharp: 0.8 }), tone({ from: 190, to: 70, long: 0.12, loud: 0.28, kind: 'triangle' }));
const swing = hiss({ from: 500, to: 2200, long: 0.14, loud: 0.12, sharp: 1.5, attack: 0.05 });

export const EFFECTS: Record<string, Effect> = {
  tap: tone({ from: 620, to: 480, long: 0.05, loud: 0.07, kind: 'triangle' }),
  undo: all(tone({ from: 420, to: 260, long: 0.12, loud: 0.09, kind: 'triangle' }), hiss({ from: 2400, to: 600, long: 0.14, loud: 0.05 })),
  buy: all(tone({ from: 520, long: 0.1, loud: 0.1, kind: 'triangle' }), tone({ from: 780, long: 0.18, loud: 0.1, kind: 'triangle', after: 0.08 })),
  step: all(...[0, 0.16, 0.32].map((after) => hiss({ from: 420, to: 180, long: 0.07, loud: 0.16, after, sharp: 0.7 }))),
  scuttle: all(...[0, 0.05, 0.1, 0.17, 0.22, 0.28].map((after, i) => hiss({ from: 2600 + i * 170, long: 0.025, loud: 0.1, sharp: 5, after }))),
  crack: crunch,
  clink: all(tone({ from: 1900, to: 1700, long: 0.09, loud: 0.1, kind: 'triangle' }), tone({ from: 2900, long: 0.06, loud: 0.05 }), hiss({ from: 5200, long: 0.05, loud: 0.1 })),
  chime: all(...[1047, 1319, 1568, 2093].map((from, i) => tone({ from, long: 0.4, loud: 0.05, kind: 'triangle', after: i * 0.05 }))),
  thaw: all(...[0, 0.09, 0.16, 0.27, 0.34].map((after, i) => tone({ from: 900 + ((i * 421) % 700), long: 0.12, loud: 0.03, after }))),
  shatter: all(crunch, ...[0.03, 0.07, 0.1, 0.16, 0.21].map((after, i) => tone({ from: 1500 + ((i * 733) % 1900), long: 0.1, loud: 0.05, after, kind: 'triangle' })), hiss({ from: 5200, to: 1800, long: 0.35, loud: 0.12, after: 0.03 })),
  ouch: all(tone({ from: 210, to: 95, long: 0.18, loud: 0.3, kind: 'triangle' }), hiss({ from: 1200, to: 450, long: 0.12, loud: 0.26 })),
  down: all(tone({ from: 165, to: 48, long: 0.7, loud: 0.32, kind: 'triangle' }), hiss({ from: 500, to: 120, long: 0.4, loud: 0.2, after: 0.15 })),
  bump: all(tone({ from: 130, to: 55, long: 0.14, loud: 0.35 }), hiss({ from: 1100, to: 480, long: 0.09, loud: 0.3 })),
  splash: all(hiss({ from: 900, to: 380, long: 0.5, loud: 0.3, sharp: 0.6, attack: 0.02 }), hiss({ from: 3600, to: 1400, long: 0.35, loud: 0.1, after: 0.05 })),
  sink: all(...[0.1, 0.22, 0.31, 0.43].map((after, i) => tone({ from: 240 + i * 60, to: 480 + i * 80, long: 0.08, loud: 0.12, after }))),
  heel: all(tone({ from: 92, to: 61, long: 0.9, loud: 0.3, kind: 'sawtooth', attack: 0.2 }), tone({ from: 640, to: 420, long: 0.5, loud: 0.05, after: 0.15, attack: 0.1 }), hiss({ from: 300, to: 1100, long: 1.2, loud: 0.3, sharp: 0.5, attack: 0.4 })),
  flood: hiss({ from: 260, to: 900, long: 1.1, loud: 0.34, sharp: 0.5, attack: 0.35 }),
  boom: all(tone({ from: 120, to: 28, long: 0.7, loud: 0.6 }), hiss({ from: 1400, to: 90, long: 0.65, loud: 0.5, kind: 'lowpass' })),
  lamp: all(hiss({ from: 2600, to: 900, long: 0.16, loud: 0.08 }), tone({ from: 392, long: 0.5, loud: 0.09, after: 0.05, attack: 0.05 }), tone({ from: 587, long: 0.6, loud: 0.07, after: 0.12, attack: 0.05 })),
  snuffed: all(hiss({ from: 1800, to: 300, long: 0.4, loud: 0.2, sharp: 0.7 }), tone({ from: 300, to: 130, long: 0.4, loud: 0.1 })),
  pickup: all(...[523, 659, 880].map((from, i) => tone({ from, long: 0.16, loud: 0.09, kind: 'triangle', after: i * 0.06 }))),
  // The loudspeaker of a phone plays next to nothing below 450 Hz, so whatever is deep has a knock on top that it can play.
  heart: all(...[0, 0.26, 1, 1.26].flatMap((after, i) => [
    tone({ from: 62, to: 40, long: 0.22, loud: i % 2 ? 0.34 : 0.5, after, attack: 0.012 }),
    tone({ from: 560, to: 420, long: 0.13, loud: i % 2 ? 0.1 : 0.15, after, attack: 0.012, kind: 'triangle' }), hiss({ from: 620, to: 460, long: 0.1, loud: i % 2 ? 0.1 : 0.15, after, attack: 0.012, sharp: 0.8 }),
  ])),
  thunder: all(hiss({ from: 160, to: 60, long: 3.4, loud: 0.22, kind: 'lowpass', after: 0.9, attack: 0.5 }), hiss({ from: 90, to: 50, long: 2, loud: 0.2, kind: 'lowpass', after: 2.2, attack: 0.4 }), hiss({ from: 900, to: 450, long: 2.6, loud: 0.07, sharp: 0.5, after: 0.9, attack: 0.4 })),
  heal: all(...[440, 554, 659].map((from, i) => tone({ from, long: 0.4, loud: 0.07, after: i * 0.07, attack: 0.05 }))),
  rumble: all(hiss({ from: 110, to: 60, long: 0.9, loud: 0.5, kind: 'lowpass', attack: 0.3 }), hiss({ from: 640, to: 460, long: 0.9, loud: 0.09, sharp: 0.7, attack: 0.3 })),
  rolling: all(hiss({ from: 520, to: 420, long: 0.2, loud: 0.14, sharp: 0.8, attack: 0.03 }), tone({ from: 74, to: 60, long: 0.2, loud: 0.3, attack: 0.03 })),
  emerge: all(hiss({ from: 380, to: 1500, long: 0.32, loud: 0.26, sharp: 0.7, attack: 0.05 }), tone({ from: 60, to: 130, long: 0.3, loud: 0.3, kind: 'triangle' })),
  won: all(...[294, 370, 440, 587].map((from, i) => tone({ from, long: 1.4 - i * 0.15, loud: 0.1, after: i * 0.13, attack: 0.03, kind: 'triangle' }))),
  lost: all(...[220, 208, 165, 110].flatMap((from, i) => [[1, 0.13], [2, 0.06], [4, 0.05]].map(([high, loud]) => tone({ from: from * high!, long: 1.3 / Math.sqrt(high!), loud: loud!, after: i * 0.28, attack: 0.05, kind: 'triangle' })))),

  trick: all(...[587, 740, 880, 1175].map((from, i) => tone({ from, long: 0.5 - i * 0.05, loud: 0.09, after: i * 0.09, kind: 'triangle' }))),
  'use-hook': swing, 'use-knife': swing, 'use-pinch': swing, 'use-crush': swing,
  'use-slam': all(swing, tone({ from: 90, to: 40, long: 0.3, loud: 0.45, after: 0.18 }), hiss({ from: 1300, to: 480, long: 0.16, loud: 0.34, after: 0.18, sharp: 0.7 })),
  'use-anchor': all(hiss({ from: 300, to: 1300, long: 0.3, loud: 0.2, attack: 0.12 }), ...[0.05, 0.1, 0.15].map((after) => tone({ from: 1250, long: 0.05, loud: 0.05, after, kind: 'square' }))),
  'use-harpoon': all(tone({ from: 700, to: 140, long: 0.13, loud: 0.2, kind: 'sawtooth', after: 0.16 }), hiss({ from: 3000, to: 1200, long: 0.3, loud: 0.1, after: 0.18 })),
  'use-lure': tone({ from: 340, to: 760, long: 0.45, loud: 0.14, attack: 0.1 }),
  'use-rivet': all(hiss({ from: 2200, to: 300, long: 0.13, loud: 0.34, sharp: 0.5, after: 0.17 }), tone({ from: 240, to: 60, long: 0.12, loud: 0.4, after: 0.17, kind: 'square' })),
  'use-arc': all(...[0.15, 0.2, 0.24, 0.31, 0.36, 0.42].map((after, i) => hiss({ from: 4200 - i * 300, long: 0.045, loud: 0.3, sharp: 2, after })), tone({ from: 100, long: 0.35, loud: 0.12, kind: 'sawtooth', after: 0.15 })),
  'use-worklamp': all(tone({ from: 260, to: 200, long: 0.08, loud: 0.2, kind: 'triangle' }), hiss({ from: 1400, to: 700, long: 0.07, loud: 0.24 })),
  'use-flare': all(hiss({ from: 900, to: 4200, long: 0.5, loud: 0.16, attack: 0.05 }), hiss({ from: 1600, to: 500, long: 0.4, loud: 0.24, after: 0.5 })),
  'use-oil': all(hiss({ from: 500, to: 900, long: 0.3, loud: 0.1 }), hiss({ from: 700, to: 200, long: 0.7, loud: 0.34, after: 0.5, sharp: 0.5, attack: 0.05 })),
  'use-mirror': all(tone({ from: 880, long: 0.6, loud: 0.09, attack: 0.1 }), tone({ from: 1320, long: 0.7, loud: 0.07, attack: 0.14 }), tone({ from: 1760, long: 0.6, loud: 0.04, attack: 0.16 })),
  'use-foghorn': all(tone({ from: 98, long: 0.9, loud: 0.3, kind: 'sawtooth', attack: 0.06 }), tone({ from: 147, long: 0.9, loud: 0.14, kind: 'sawtooth', attack: 0.06 })),
  'use-weight': all(swing, tone({ from: 1500, to: 1350, long: 0.12, loud: 0.12, kind: 'triangle', after: 0.42 }), tone({ from: 120, to: 60, long: 0.16, loud: 0.34, after: 0.42 })),
  'use-rope': all(hiss({ from: 700, to: 2400, long: 0.28, loud: 0.12, attack: 0.08 }), hiss({ from: 420, long: 0.3, loud: 0.1, sharp: 4, after: 0.3 })),
  'use-sling': all(hiss({ from: 900, to: 2600, long: 0.16, loud: 0.14, attack: 0.05 }), tone({ from: 900, to: 500, long: 0.05, loud: 0.16, after: 0.4, kind: 'triangle' })),
  'use-shout': all(tone({ from: 420, to: 620, long: 0.16, loud: 0.16, kind: 'triangle', attack: 0.03 }), tone({ from: 640, to: 480, long: 0.32, loud: 0.18, kind: 'triangle', after: 0.16, attack: 0.03 })),
  'use-keg': all(...[0, 0.11, 0.2, 0.28].map((after) => all(tone({ from: 150, to: 90, long: 0.09, loud: 0.22, kind: 'triangle', after }), hiss({ from: 900, to: 520, long: 0.07, loud: 0.2, after })))),
  'use-blot': all(hiss({ from: 900, to: 160, long: 0.35, loud: 0.22, sharp: 0.6 }), tone({ from: 90, to: 50, long: 0.3, loud: 0.2 })),
  'use-spit': all(hiss({ from: 700, to: 1700, long: 0.16, loud: 0.22, after: 0.12 }), tone({ from: 320, to: 130, long: 0.14, loud: 0.14, after: 0.12 })),
  'use-snuff': hiss({ from: 1500, to: 500, long: 0.25, loud: 0.14 }),
  'use-coil': all(swing, hiss({ from: 2400, to: 700, long: 0.3, loud: 0.12, sharp: 2.2, after: 0.12 })),
  'use-thud': all(tone({ from: 130, to: 46, long: 0.26, loud: 0.42, after: 0.12 }), hiss({ from: 900, to: 480, long: 0.12, loud: 0.26, after: 0.12, sharp: 0.7 })),
  'use-ram': all(tone({ from: 70, to: 120, long: 0.4, loud: 0.3, kind: 'sawtooth', attack: 0.1 }), hiss({ from: 300, long: 0.4, loud: 0.2, attack: 0.1 })),
  'use-quill': all(tone({ from: 520, to: 980, long: 0.09, loud: 0.12, kind: 'sawtooth' }), hiss({ from: 2600, to: 900, long: 0.24, loud: 0.2, after: 0.14 })),
  'use-burst': tone({ from: 300, to: 1400, long: 0.2, loud: 0.2, kind: 'triangle' }),
  'use-peal': all(bell(110, 3.2, 0.26, 0.2), bell(440, 2.2, 0.06, 0.2)),
  'use-hymn': all(...[[220, 0.09], [277, 0.09], [330, 0.09], [660, 0.05], [880, 0.03]].map(([from, loud]) => tone({ from: from!, long: 1.1, loud: loud!, kind: 'triangle', attack: 0.25 }))),
  'use-wave': hiss({ from: 260, to: 1100, long: 1, loud: 0.4, sharp: 0.6, attack: 0.4 }),
  'use-bore': all(tone({ from: 55, to: 160, long: 0.9, loud: 0.34, kind: 'sawtooth', attack: 0.12 }), ...[0, 0.12, 0.24, 0.36, 0.48].map((after) => hiss({ from: 1700, to: 700, long: 0.1, loud: 0.26, after, sharp: 1.4 }))),
  'use-spoil': all(hiss({ from: 200, to: 900, long: 0.4, loud: 0.3, attack: 0.15 }), hiss({ from: 1000, to: 400, long: 0.5, loud: 0.3, after: 0.45, sharp: 0.6 })),
  'use-surge': all(hiss({ from: 900, to: 300, long: 0.8, loud: 0.42, sharp: 0.5, attack: 0.1 }), tone({ from: 60, to: 38, long: 0.8, loud: 0.4 })),
};
