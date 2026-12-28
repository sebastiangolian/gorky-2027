/** Small drawings beside the rules in "How to play": what the words are about, as it looks on the board. */

const INK = '#17121a';
const line = (d: string, colour = INK, width = 3): string => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}"/>`;
const shape = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;

/** One cell of the board, in the colour of its ground. */
const cell = (fill = '#66716f', inside = ''): string => `<rect x="3" y="3" width="54" height="54" rx="7" fill="${fill}"/>${line('M12 14l7 3M44 48l6-3M40 12l5 2', '#17121a55', 2)}${inside}`;
const frame = (colour: string): string => `<rect x="9" y="9" width="42" height="42" rx="3" fill="${colour}" fill-opacity=".2" stroke="${colour}" stroke-width="4"/>`;
const arrow = (d: string): string => `<g fill="#ffbe5c">${shape(d, '#ffbe5c')}</g>`;
const badge = (x: number, y: number, fill: string, text: string): string => `<rect x="${x}" y="${y}" width="21" height="18" rx="5" fill="${fill}" stroke-width="2.5"/><text x="${x + 10.5}" y="${y + 13.6}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="800" fill="${INK}" stroke="none">${text}</text>`;
const moon = (fill: string): string => shape('M37 10A21 21 0 1 0 50 38 17 17 0 0 1 37 10z', fill);

const DRAWINGS = {
  turn: cell(undefined, `${frame('#6cc8ff')}${arrow('M15 25h15v-9l16 14-16 14v-9H15z')}`),
  red: cell('#7b4a45', `<g stroke="#ff6a52" stroke-width="5">${line('M12 34L34 12M12 50L50 12M28 50L50 28', '#ff6a52', 5)}</g><rect x="9" y="9" width="42" height="42" rx="3" fill="none" stroke="#ff6a52" stroke-width="4"/>${badge(19.5, 21, '#fff6e0', '−2')}`),
  health: cell(undefined, `${shape('M30 50C15 41 9 33 9 24c0-7 5-12 11-12 4 0 8 2 10 5 2-3 6-5 10-5 6 0 11 5 11 12 0 9-6 17-21 26z', '#7c2f3f')}<text x="30" y="37" text-anchor="middle" font-family="system-ui,sans-serif" font-size="20" font-weight="800" fill="#fff" stroke="none">3</text>`),
  cross: cell(undefined, `${frame('#6cc8ff')}${line('M20 20L40 40M40 20L20 40', INK, 11)}${line('M20 20L40 40M40 20L20 40', '#ff6a52', 6)}`),
  guard: cell('#6b5f86', `${line('M14 52V14H46V52', '#6e4a30', 6)}${line('M30 14v6')}${shape('M30 18q10 1 10 13 0 7 4 10H16q4-3 4-10 0-12 10-13z', '#ffbe5c')}<circle cx="30" cy="44.5" r="3.6" fill="#c4553f"/>${line('M25 24q-2 3-2 8', '#fff0c0', 2.5)}`),
  face: cell('#1d4652', `${shape('M14 57q2-15 16-15t16 15z', '#f0b429')}${shape('M19 27q0 18 11 18t11-18q-11-6-22 0z', '#d99a72')}${shape('M15 25q0-15 15-15t15 15q-15-7-30 0z', '#2d4d6e')}<circle cx="25.5" cy="31" r="1.6" fill="${INK}"/><circle cx="34.5" cy="31" r="1.6" fill="${INK}"/>${line('M26 38q4 2.5 8 0', INK, 2)}<circle cx="11" cy="12" r="5" fill="#7fd6ff" stroke-width="2.5"/><rect x="18" y="7" width="10" height="10" rx="2" fill="#ffbe5c" stroke-width="2.5"/>`),
  back: `<circle cx="30" cy="30" r="26" fill="#1d4652"/>${line('M17 22a16 16 0 1 1-2 13', '#f3ead4', 4.5)}${line('M15 12v11h11', '#f3ead4', 4.5)}${line('M31 21v10l7 4', '#ffbe5c', 4.5)}`,
  light: cell('#26343d', `<circle cx="30" cy="25" r="21" fill="#ffd45e" fill-opacity=".38" stroke="none"/>${line('M30 36v16', INK, 7)}${line('M30 36v16', '#6d5a3a', 3)}${shape('M22 53h16', '#6d5a3a')}${line('M22 53h16')}${shape('M21 18h18l-3 19H24z', '#ffe08a')}${shape('M18 18L30 8l12 10z', '#4c5861')}${line('M30 20v15', INK, 2)}`),
  push: cell(undefined, `${shape('M36 3h14a7 7 0 0 1 7 7v40a7 7 0 0 1-7 7H36z', '#1f7f9a')}${line('M41 18q4-4 8 0M43 32q4-4 8 0M40 46q4-4 8 0', '#bfeaf0', 2.5)}${arrow('M7 24h16v-9l16 15-16 15v-9H7z')}`),
  brine: cell('#66716f', `${shape('M8 30q2-18 20-19t24 14q3 24-20 26T8 30z', '#7d9a34')}${shape('M33 13L20 33h9l-4 15 15-21h-9z', '#fff3b0')}`),
  ring: cell('#4d5568', `<ellipse cx="30" cy="31" rx="20" ry="14" fill="#c98bff" fill-opacity=".25" stroke="${INK}" stroke-width="8"/><ellipse cx="30" cy="31" rx="20" ry="14" fill="none" stroke="#c98bff" stroke-width="4.5"/>${line('M30 37V24M24 29l6-6 6 6', '#f0dcff', 3.5)}`),
  creature: cell(undefined, `${line('M12 40l-4 8M20 45l-3 8M48 40l4 8M40 45l3 8', INK, 4)}${shape('M10 36q0-21 20-21t20 21q-6 11-20 11T10 36z', '#eef2ea')}${line('M20 18q-4 9-3 17M30 15v17M40 18q4 9 3 17', '#9fb0ac', 2.5)}${shape('M17 37q13-6 26 0-2 10-13 10T17 37z', '#6a4a78')}<circle cx="25" cy="39" r="2.6" fill="#ffd45e" stroke-width="1.5"/><circle cx="35" cy="39" r="2.6" fill="#ffd45e" stroke-width="1.5"/>`),
  keys: `<rect x="5" y="9" width="24" height="22" rx="5" fill="#f3ead4"/><rect x="31" y="9" width="24" height="22" rx="5" fill="#f3ead4"/><rect x="12" y="33" width="36" height="19" rx="5" fill="#ffbe5c"/><text x="17" y="25.5" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="800" fill="${INK}" stroke="none">Q</text><text x="43" y="25.5" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="800" fill="${INK}" stroke="none">W</text>`,
  chest: cell(undefined, `${shape('M11 29h38v20H11z', '#2f7d94')}${shape('M11 29q0-15 10-15h18q10 0 10 15z', '#46a3bb')}${line('M20 15v34M40 15v34', '#ffbe5c', 4)}${line('M11 29h38')}<rect x="25" y="25" width="10" height="11" rx="2" fill="#ffbe5c"/>`),
  dare: `${line('M13 5v50', INK, 9)}${line('M13 7v46', '#e9dcc0', 4)}${shape('M17 8q12-5 21 1t18 0l-8 12 9 11q-11 6-20 0t-20 1z', '#ff7a5c')}${line('M24 14q7-1 12 3', '#ffd9c8', 2.5)}`,
  star: shape('M30 5l7.6 16 17.4 2.3-12.7 12.2 3.1 17.5L30 44.6 14.6 53l3.1-17.5L5 23.3 22.4 21z', '#ffbe5c') + line('M20 26l6-1', '#fff0c0', 2.5),
  level: `<circle cx="30" cy="30" r="26" fill="#1b2b45"/>${moon('#ffe9a8')}<circle cx="44" cy="17" r="1.8" fill="#fff" stroke="none"/>`,
  watch: `<circle cx="30" cy="30" r="26" fill="#1b2b45"/>${shape('M18 13h24q0 11-9 17 9 6 9 17H18q0-11 9-17-9-6-9-17z', '#cfe8ea')}${shape('M22 20h16q-2 6-8 9-6-3-8-9zM21 45q2-7 9-9 7 2 9 9z', '#ffbe5c')}${line('M15 12h30M15 48h30', '#6e4a30', 6)}`,
} as const;

export type Sign = keyof typeof DRAWINGS;
export const sign = (id: Sign): string => `<svg class="sign" viewBox="0 0 60 60" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${DRAWINGS[id]}</svg>`;
