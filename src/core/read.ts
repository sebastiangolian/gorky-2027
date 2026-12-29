/** Questions about what comes out of a saved game or a code: it can be anything. */

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** A whole number from 0, or from another one, up to the largest that makes sense. */
export const isCount = (value: unknown, most = 9999, least = 0): value is number => Number.isInteger(value) && (value as number) >= least && (value as number) <= most;
/** The name of something in the game, also of something that this version does not know. */
export const isName = (value: unknown): value is string => typeof value === 'string' && /^[\w+-]{1,60}$/.test(value) && !(value in {});
