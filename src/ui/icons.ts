import type { AttackId } from '../game/attacks';

const svg = (body: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  hook: svg('<path d="M5 20 16 7"/><path d="M16 7c1-3 5-3 5 0s-3 3-4 2"/><path d="m16 7-1-4"/>'),
  harpoon: svg('<path d="M3 21 19 5"/><path d="m13 5 7-1-1 7"/><path d="M3 15c3 0 6 3 6 6" stroke-dasharray="2 2"/>'),
  anchor: svg('<circle cx="12" cy="4.5" r="2"/><path d="M12 6.500V21M8 10h8M4 14c0 4 4 7 8 7s8-3 8-7"/>'),
  rivet: svg('<path d="M3 9h11v5H8l-1 6H4l1-6H3z"/><path d="M17 11.500h1M21 11.500h.5"/>'),
  arc: svg('<path d="M13 2 6 13h5l-1 9 8-12h-5z"/>'),
  worklamp: svg('<path d="M12 21v-8M8 21h8M8 8h8l1 5H7z"/><path d="M12 2v2M5 4l1.500 1.500M19 4l-1.500 1.500"/>'),
  knife: svg('<path d="M20 3 9 14l2 2C16 13 20 8 20 3z"/><path d="m9 14-5 5 1.500 1.500 5.500-4.500"/>'),
  flare: svg('<path d="M12 9v12"/><path d="M12 2v3M6 4l2 2M18 4l-2 2M4 9h3M17 9h3"/><circle cx="12" cy="9" r="1.500"/>'),
  patch: svg('<path d="M12 21C5 16 3 12 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 12 19 16 12 21z"/><path d="M12 10v5M9.500 12.500h5"/>'),
  mirror: svg('<circle cx="8" cy="8" r="5"/><path d="M8 13v8"/><path d="m13 9 8 3M12.500 11.500l6 5M13 6l7-1"/>'),
  oil: svg('<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/><path d="M12 19a3 3 0 0 0 3-3"/>'),
  foghorn: svg('<path d="M3 10v4h4l7 5V5L7 10z"/><path d="M17 9c1 2 1 4 0 6M20 7c2 3 2 7 0 10"/>'),
  weight: svg('<circle cx="12" cy="5" r="2"/><path d="M9 7.500h6l3.500 12.500h-13z"/><path d="M10.500 13h3l-2 4"/>'),
  rope: svg('<path d="M3 19c5 0 4-7 8-7s3 5 6 3 1-8-3-8"/><circle cx="17" cy="5" r="2.500"/>'),
  sling: svg('<path d="M12 21v-8M12 13C7 11 6 8 6 4M12 13c5-2 6-5 6-9"/><path d="M6 5c4 3 8 3 12 0" stroke-dasharray="2 2"/><circle cx="12" cy="7" r="1.500"/>'),
  shout: svg('<path d="M4 13a5 5 0 0 0 9 3l-3-3 3-3a5 5 0 0 0-9 3z"/><path d="M16 10l4-3M17 13h4M16 16l4 3"/>'),
  keg: svg('<path d="M7 4h10c2 5 2 11 0 16H7c-2-5-2-11 0-16zM5.800 9h12.400M5.800 15h12.400"/><path d="M12 4V2l3-.5"/>'),
  undo: svg('<path d="M8 5 3 10l5 5"/><path d="M3 10h11a6 6 0 0 1 0 12h-3"/>'),
  rewind: svg('<path d="M4 4v6h6"/><path d="M4.500 10a8.500 8.500 0 1 1-1 5"/><path d="M12 8v5l3 2"/>'),
  send: svg('<path d="M12 15V3M8 6.500 12 2.500l4 4"/><path d="M8 10H5v11h14V10h-3"/>'),
  add: svg('<rect x="3.500" y="3.500" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>'),
  pause: svg('<path d="M8 5v14M16 5v14"/>'),
  end: svg('<path d="M5 3h14M5 21h14M7 3c0 5 10 13 10 18M17 3c0 5-10 13-10 18"/>'),
  lamp: svg('<path d="M9 3h6M8 7h8l1 10H7zM12 3v4M6 21h12"/><path d="M12 10v4"/>'),
  /** What matters most now. */
  idea: svg('<path d="M9 17c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8z"/><path d="M9.500 20.500h5M12 17v-5M10 10l2 2 2-2"/>'),
  /** Two prints of a boot. */
  steps: svg('<path d="M6 12c-2-3-2-9 1-9s3 5 2 9zM6.500 14.500h3c0 3-3 3-3 0zM15 17c-2-3-2-9 1-9s3 5 2 9zM15.500 19.500h3c0 3-3 3-3 0z"/>'),
  check: svg('<path d="m4 12 6 6L20 6"/>'),
  skull: svg('<path d="M5 11a7 7 0 0 1 14 0c0 3-2 4-2 6H7c0-2-2-3-2-6zM10 17v4M14 17v4"/><circle cx="9.500" cy="11.500" r="1"/><circle cx="14.500" cy="11.500" r="1"/>'),
  burst: svg('<path d="m12 2 2 5 5-2-2 5 5 2-5 2 2 5-5-2-2 5-2-5-5 2 2-5-5-2 5-2-2-5 5 2z"/>'),
  sea: svg('<path d="M2 9c2.500-3 4.500-3 7 0s4.500 3 7 0 4-3 6-1M2 16c2.500-3 4.500-3 7 0s4.500 3 7 0 4-3 6-1"/>'),
  heart: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21C5 16 2.500 12 2.500 8.500A4.700 4.700 0 0 1 12 6.500a4.700 4.700 0 0 1 9.500 2C21.500 12 19 16 12 21z"/></svg>',
  /** One blow for many. */
  bang: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 .5 2.400 6.600L20 3l-1.700 6.500 5.700 1-5.200 3.200 3.700 5.300-6.400-1.200L14.500 23 11 18l-5.500 4.500.5-6.700L.500 14l5-3.200L2 5l6.700 2z"/></svg>',
  tent: svg('<path d="M2 20 12 4l10 16zM12 11l-4 9M12 11l4 9"/>'),
  shield: svg('<path d="M12 2.500c3 2 5.500 2.500 8 2.500 0 8-2 13-8 16.500C6 18 4 13 4 5c2.500 0 5-.5 8-2.500z"/>'),
  dark: svg('<path d="M9 3h6M8 7h8l1 10H7zM12 3v4M6 21h12M3 3l18 18"/>'),
  grip: svg('<path d="M8 3h7v9l5 3v4H6V9z"/><path d="M6 19v2.500M10 19v2.500M14 19v2.500M18 19v2.500M12 6h3M12 9h3"/>'),
  salvage: svg('<path d="M4 8h16v11H4zM4 8l3-4h10l3 4M9 12h6"/>'),
  flag: '<svg class="flag" viewBox="0 0 24 24" stroke="#0c1318" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M4 2.500h3v19H4z" fill="#e9dcc0"/><path d="M7 3.500c5-2 9 2 14 .5L18 8.500l3 4.500c-5 1.500-9-2-14 0z" fill="currentColor"/></svg>',
  /** Something that was brought from elsewhere: a parcel with a string around it. */
  parcel: '<svg class="parcel" viewBox="0 0 24 24" stroke="#0c1318" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 9h18v12H3z" fill="currentColor"/><path d="M10 9h4v12h-4zM3 13.500h18v3H3z" fill="#a9442f"/><path d="M12 9C7 9 4.500 6.500 6 4.300S11 5 12 9c1-4 4.500-6.900 6-4.700S17 9 12 9z" fill="#d9654a"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round" aria-hidden="true"><path d="M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2 3 6.700 7.300.800-5.400 5 1.500 7.200L12 18l-6.400 3.700 1.500-7.200-5.400-5 7.300-.8z"/></svg>',
  sound: svg('<path d="M4 9v6h4l6 5V4L8 9zM18 8c2 2 2 6 0 8"/>'),
  close: svg('<path d="m5 5 14 14M19 5 5 19"/>'),
} satisfies Record<string, string>;

export const attackIcon = (id: AttackId): string => (ICONS as Record<string, string>)[id] ?? ICONS.skull;
