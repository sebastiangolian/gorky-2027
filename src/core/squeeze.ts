/**
 * Makes a text with much in it that comes again shorter, as a saved battle is: the same names over and over, and the same
 * board for every turn that can be taken back. Nothing that browsers bring along does this without waiting.
 *
 * A byte below 128 says that so many bytes and one more follow as they are. Any other one begins a copy of what stood
 * before: how long it is, and in two bytes how far back.
 */

const SHORTEST = 4;
const LONGEST = SHORTEST + 127;
const FARTHEST = 0xffff;
/** Older places with the same beginning that are looked at. */
const TRIES = 64;

export const squeeze = (text: string): Uint8Array => {
  const bytes = new TextEncoder().encode(text);
  const out: number[] = [];
  const seen = new Map<number, number[]>();
  const note = (at: number): void => {
    if (at + SHORTEST > bytes.length) return;
    const key = ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
    const places = seen.get(key);
    if (places) places.push(at);
    else seen.set(key, [at]);
  };
  let plain = 0;
  const flush = (end: number): void => {
    for (; plain < end; plain += 128) {
      const part = bytes.subarray(plain, Math.min(end, plain + 128));
      out.push(part.length - 1, ...part);
    }
    plain = end;
  };
  for (let at = 0; at < bytes.length; ) {
    let length = 0;
    let back = 0;
    const key = ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
    const places = (at + SHORTEST <= bytes.length && seen.get(key)) || [];
    for (let i = places.length - 1; i >= 0 && i >= places.length - TRIES; i--) {
      const from = places[i]!;
      if (at - from > FARTHEST) break;
      let same = SHORTEST;
      while (same < LONGEST && at + same < bytes.length && bytes[from + same] === bytes[at + same]) same++;
      if (same > length) [length, back] = [same, at - from];
    }
    if (length === 0) {
      note(at);
      at++;
      continue;
    }
    flush(at);
    out.push(128 + length - SHORTEST, back >> 8, back & 255);
    for (const end = at + length; at < end; at++) note(at);
    plain = at;
  }
  flush(bytes.length);
  return Uint8Array.from(out);
};

/** Throws on anything that was not squeezed, or has lost a part. */
export const unsqueeze = (packed: Uint8Array): string => {
  const out: number[] = [];
  for (let at = 0; at < packed.length; ) {
    const head = packed[at++]!;
    if (head < 128) {
      if (at + head + 1 > packed.length) throw new Error('cut short');
      for (const end = at + head + 1; at < end; at++) out.push(packed[at]!);
    } else {
      if (at + 2 > packed.length) throw new Error('cut short');
      const back = (packed[at]! << 8) | packed[at + 1]!;
      at += 2;
      if (back === 0 || back > out.length) throw new Error('not squeezed');
      for (let i = 0, from = out.length - back; i < head - 128 + SHORTEST; i++) out.push(out[from + i]!);
    }
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(out));
};
