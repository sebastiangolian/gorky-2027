import { MANY_PL, PL, TOLD_PL } from '../lang/pl';

/**
 * The game is written in English, and the English sentence is the key to its translation. So the code reads
 * like the game, and the compiler finds every sentence that has no translation yet.
 */

export type Language = 'en' | 'pl';
export type Phrase = keyof typeof PL;
type Parts = Readonly<Record<string, string | number>>;

/** Chosen once, when the game starts: texts are put into tables then. Another choice loads the page again. */
const chosen = (): Language => 'en';
export const language: Language = chosen();
/** For dates. */
export const LOCALE = { en: 'en-GB', pl: 'pl-PL' }[language];

const fill = (text: string, parts: Parts): string => text.replace(/\{([\w/]+)\}/g, (_, name: string) => String(parts[name] ?? ''));

/** A sentence of the interface, with {names} for what changes in it. A word after | tells two meanings of one English word apart. */
export const t = (text: Phrase, parts: Parts = {}): string => fill(language === 'pl' ? PL[text] : text.split('|')[0]!, parts);

/** Which form a number takes in Polish: 1 tura, 2 tury, 5 tur, 12 tur, 22 tury. */
export const form = (n: number): 0 | 1 | 2 => {
  if (n === 1) return 0;
  return n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2;
};

/** The same with a number {n} in it, for one and for more. */
export const many = (n: number, one: string, more: keyof typeof MANY_PL, parts: Parts = {}): string =>
  fill(language === 'pl' ? MANY_PL[more][form(n)] : n === 1 ? one : more, { ...parts, n });

/** What comes out of a table: the story, names, rules. A test sees to it that all of it is translated. */
export const told = (text: string): string => (language === 'pl' ? TOLD_PL[text] ?? text : text);

/** Lists of people: "Rook, Hessel and Edda". */
export const listed = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} ${t('and')} ${names.at(-1)}`);

/** Every entry of a table, with some of its texts translated. */
export const table = <K extends string, V extends object>(entries: Record<K, V>, ...texts: (keyof V & string)[]): Record<K, V> =>
  Object.fromEntries(Object.entries<V>(entries).map(([id, entry]) => [id, spoken(entry, ...texts)])) as Record<K, V>;

/** One thing with some of its texts translated. */
export const spoken = <V extends object>(thing: V, ...texts: (keyof V & string)[]): V =>
  ({ ...thing, ...Object.fromEntries(texts.flatMap((name) => (typeof thing[name] === 'string' ? [[name, told(thing[name] as string)]] : []))) });
