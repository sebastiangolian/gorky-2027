import { MANY_PL, PL, TOLD_PL } from '../lang/pl';
import { PLURALS_PL } from '../lang/plStory';
import { safe, type Html } from './html';

/**
 * The game is written in English, and the English sentence is the key to its translation. So the code reads
 * like the game, and the compiler finds every sentence that has no translation yet.
 */

export type Language = 'en' | 'pl';
export type Phrase = keyof typeof PL;
type Parts = Readonly<Record<string, string | number | Html>>;

/** index.html chooses before anything is on the screen. Texts are put into tables when the game starts, so another choice loads the page again. */
export const language: Language = typeof document !== 'undefined' && document.documentElement.lang === 'pl' ? 'pl' : 'en';
/** The other one, under its own name: whoever looks for it may not read this one. */
export const OTHER = language === 'pl' ? ({ id: 'en', name: 'English' } as const) : ({ id: 'pl', name: 'Polski' } as const);
/** For dates. */
export const LOCALE = { en: 'en-GB', pl: 'pl-PL' }[language];

/** Polish leaves no word of one letter at the end of a line, and a number stays with what it counts. */
export const bound = (text: string): string =>
  text.replace(/(^|[^\p{L}\d])((?:(?:[aiouwz]|\d+|\{n\}) )+)/giu, (_, before: string, words: string) => before + words.replaceAll(' ', '\u00a0'));

/** What goes between quotation marks and has some of its own: all of it in them needs none twice, and a part of it gets the other kind. */
const nested = (part: string): string => part.replace(/^„([^„”]*)”$/, '$1').replaceAll('„', '«').replaceAll('”', '»');

const fill = (text: string, parts: Parts): string => text.replace(/\{([\w/]+)\}/g, (_, name: string, i: number) => {
  const part = parts[name] ?? '';
  if (typeof part === 'object') return part.html;
  return safe(typeof part === 'string' && text[i - 1] === '„' ? nested(part) : part);
});

/** A sentence of the interface, with {names} for what changes in it. A word after | tells two meanings of one English word apart. */
export const t = (text: Phrase, parts: Parts = {}): string => fill(language === 'pl' ? bound(PL[text]) : text.split('|')[0]!, parts);

/** Which form a number takes in Polish: 1 tura, 2 tury, 5 tur, 12 tur, 22 tury. */
export const form = (n: number): 0 | 1 | 2 => {
  if (n === 1) return 0;
  return n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2;
};

/** The same with a number {n} in it, for one and for more. */
export const many = (n: number, one: string, more: keyof typeof MANY_PL, parts: Parts = {}): string =>
  fill(language === 'pl' ? bound(MANY_PL[more][form(n)]) : n === 1 ? one : more, { ...parts, n });

/** What comes out of a table: the story, names, rules. A test sees to it that all of it is translated. */
export const told = (text: string): string => (language === 'pl' ? bound(TOLD_PL[text] ?? text) : text);

/** The name of a creature when there are several of them. English says "Shuck ×3", Polish "Szczypaki ×3". */
export const plural = (name: string): string => (language === 'pl' ? (PLURALS_PL[name] ?? name) : name);

/** The two names that are feminine in Polish among those that come in numbers. */
const SHE = ['Narośle', 'Dziewiątki'];
/** The voices of the Choir are not called by a name, and at the top it says "głosy: 3" as well. */
const COMMON = ['Głosy'];
/** From two to four Polish says it in words, "dwa Szczypaki" where the table has "Szczypaki ×2". */
export const counted = (text: string, n: number): string => {
  if (language !== 'pl' || n < 2 || n > 4) return text;
  return text.replace(new RegExp(`(\\p{Lu}\\p{L}+) ×${n}`, 'u'), (_, name: string) => `${n === 2 ? (SHE.includes(name) ? 'dwie' : 'dwa') : n === 3 ? 'trzy' : 'cztery'}\u00a0${COMMON.includes(name) ? small(name) : name}`);
};

/** Polish verbs and pronouns go with the noun. The first word says which: "Spawarka", "Lustro", and "Bosak" or "Nóż nurka". */
export const gender = (name: string): 'he' | 'she' | 'it' => ({ a: 'she', o: 'it' } as const)[name.split(' ')[0]!.slice(-1)] ?? 'he';

/** A name in the middle of a sentence. */
export const small = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);

/** Lists of people: "Rook, Hessel and Edda". */
export const listed = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} ${t('and')}${language === 'pl' ? '\u00a0' : ' '}${names.at(-1)}`);

/** Every entry of a table, with some of its texts translated. */
export const table = <K extends string, V extends object>(entries: Record<K, V>, ...texts: (keyof V & string)[]): Record<K, V> =>
  Object.fromEntries(Object.entries<V>(entries).map(([id, entry]) => [id, spoken(entry, ...texts)])) as Record<K, V>;

/** One thing with some of its texts translated. */
export const spoken = <V extends object>(thing: V, ...texts: (keyof V & string)[]): V =>
  ({ ...thing, ...Object.fromEntries(texts.flatMap((name) => (typeof thing[name] === 'string' ? [[name, told(thing[name] as string)]] : []))) });
