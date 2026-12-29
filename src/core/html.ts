/**
 * What comes out of a saved game or a code can be anything, whatever the types say: somebody else may have written it. It goes into a
 * page only through one of these, so that it is read there and never run.
 */

/** Marks that are meant as such: a sign or a bold number within a sentence. */
export interface Html {
  html: string;
}
export const html = (text: string): Html => ({ html: text });

const SIGNS: Record<string, string> = { '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** A value as text. An ampersand stays as it is, so nothing changes when it goes through here twice. */
export const safe = (value: unknown): string => (typeof value === 'number' ? String(value) : String(value).replace(/[<>"]/g, (sign) => SIGNS[sign]!));
