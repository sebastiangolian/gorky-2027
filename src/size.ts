/**
 * With "Desktop site" on, Chrome on a phone lays every page out as if it were 980 px wide and shrinks it, whatever the page asks for.
 * Everything is tiny then. So the game is laid out for the phone that it is, and enlarged by as much as the browser has shrunk it.
 */

/** Taller than any tablet. */
const SLENDER = 1.7;
/** The width of a common phone, where the browser does not tell the real one either. */
const USUAL = 412;
/** Below this it is a phone that is just a little wider. */
const SHRUNK = 1.2;

export interface Room {
  w: number;
  h: number;
}

/** How many times the page is wider than the phone. */
export const shrunk = (page: Room, screen: Room, touch: boolean): number => {
  const [short, long] = [Math.min(screen.w, screen.h), Math.max(screen.w, screen.h)];
  if (!touch || !(short > 0) || long / short < SLENDER) return 1;
  const real = short > USUAL * SHRUNK ? USUAL / short : 1;
  const times = page.w / ((page.w > page.h ? long : short) * real);
  return times > SHRUNK ? times : 1;
};

let times = 1;

/** From what the browser says about a finger or a box to the pixels of the game. */
export const own = (px: number): number => px / times;

/** What a width in the styles is compared with has to grow as well: they ask about the page, not about the game. */
const asked = new Map<CSSMediaRule, string>();
const ask = (rules: CSSRuleList): void => {
  for (const rule of rules) {
    if (!(rule instanceof CSSMediaRule)) continue;
    const { mediaText } = rule.media;
    if (!asked.has(rule) && /\dpx/.test(mediaText)) asked.set(rule, mediaText);
    ask(rule.cssRules);
  }
};

/** Gives the game its place in the window, and says how large that is. */
export const settleIn = (root: HTMLElement): Room => {
  const { innerWidth: w, innerHeight: h, screen } = window;
  const now = shrunk({ w, h }, { w: screen.width, h: screen.height }, window.matchMedia('(pointer: coarse)').matches);
  const room = { w: w / now, h: h / now };
  if (now === 1 && times === 1) return room;
  if (now !== times) {
    if (asked.size === 0) for (const { cssRules } of document.styleSheets) ask(cssRules);
    for (const [rule, text] of asked) rule.media.mediaText = text.replace(/([\d.]+)px/g, (_, px: string) => `${Number(px) * now}px`);
  }
  times = now;
  const set = (name: string, value: string): void => root.style.setProperty(name, now === 1 ? '' : value);
  set('inset', '0 auto auto 0');
  set('width', `${room.w}px`);
  set('height', `${room.h}px`);
  set('transform-origin', '0 0');
  set('transform', `scale(${now})`);
  set('--vw', `${room.w / 100}px`);
  set('--vh', `${room.h / 100}px`);
  set('--vmax', `${Math.max(room.w, room.h) / 100}px`);
  return room;
};
