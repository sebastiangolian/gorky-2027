/**
 * The game is laid out for a phone, and enlarged where there is more room: a tablet and a computer show the same pages, only larger.
 *
 * With "Desktop site" on, Chrome on a phone lays every page out as if it were 980 px wide and shrinks it, whatever the page asks for.
 * Everything is tiny then. So the game is enlarged there as well, by as much as the browser has shrunk it.
 */

/** Phones are longer than this for their width. A tablet that is as slender says its real size, so nothing is taken for shrunk there that is not. */
const SLENDER = 1.7;
/** The width of a common phone, where the browser does not tell the real one either but calls the screen as wide as its page. */
const USUAL = 412;
const DESK = 980;
/** Below this it is a phone that is just a little wider. */
const SHRUNK = 1.2;

export interface Room {
  w: number;
  h: number;
}

/** How many times the page is larger than the part of the screen it is shown in. `lying` is what the browser says about the phone, where it does. */
export const shrunk = (page: Room, screen: Room, touch: boolean, lying?: boolean): number => {
  const [short, long] = [Math.min(screen.w, screen.h), Math.max(screen.w, screen.h)];
  if (!touch || !(short > 0) || long / short < SLENDER) return 1;
  const real = Math.abs(short - DESK) < 10 ? USUAL / short : 1;
  // In a split screen the page can be wider than high on a phone that stands. No page of a lying phone is that high, unless it has only a part of the width.
  const lies = lying ?? page.h / page.w < (short / long) * 1.1;
  const times = (lies ? Math.max(page.w / long, page.h / short) : page.w / short) / real;
  return times > SHRUNK ? times : 1;
};

/** No phone is wider when it is held upright, or higher when it lies. Up to here nothing is enlarged. */
const PHONE = 480;
/** Upright the pages want this height, or the board gets too little of a screen that is almost square. */
const TALL = 760;
/** What a lying page needs across: the board, and the orders beside it. */
const WIDE = 740;
/** Lying this is enough for the longest list of the camp. */
const LOW = 510;
/** The styles for lying phones end at 620. A mouse is finer than a finger, so on a computer the pages get all of that. */
const LOWEST = 600;

/** How many times larger than on a phone the game is drawn. */
export const grown = ({ w, h }: Room, touch: boolean): number => {
  if (Math.min(w, h) <= PHONE) return 1;
  if (w <= h) return Math.max(1, Math.min(w / PHONE, h / TALL));
  return Math.max(1, Math.min(h / (touch ? LOW : LOWEST), w / WIDE), h / LOWEST);
};

let times = 1;
let larger = 1;

/** The board is drawn for the pixels that the screen has, and no more than those: what is enlarged needs more of them for each pixel of the game. */
export const finer = (): number => larger;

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
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const small = shrunk({ w, h }, { w: screen.width, h: screen.height }, touch, (screen.orientation as ScreenOrientation | undefined)?.type.startsWith('landscape'));
  larger = grown({ w: w / small, h: h / small }, touch);
  const now = small * larger;
  const room = { w: w / now, h: h / now };
  if (now === 1 && times === 1) return room;
  if (now !== times) {
    if (asked.size === 0) for (const { cssRules } of document.styleSheets) ask(cssRules);
    for (const [rule, text] of asked) rule.media.mediaText = text.replace(/([\d.]+)px/g, (_, px: string) => `${Number(px) * now}px`);
  }
  times = now;
  root.classList.toggle('large', larger > 1);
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
