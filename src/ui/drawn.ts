import type { CrewKind } from '../game/kinds';
import type { Feeling } from '../game/missions';

/**
 * The people of the game, drawn by hand as in an animated film: one clear line around everything, a
 * thinner one inside, flat colours and one shadow. A drawing is 200 wide and 200 high, the face in
 * the middle, turned a little to the right, where the words are.
 */

/** The eyes shut for a moment, the mouth open in the middle of a word, or both pressed and open because it hurts. */
export type Expression = 'still' | 'blink' | 'talk' | 'ouch';

export const INK = '#17121a';

/** The shoulders, then the head in front of them. The head alone is used by the figures on the board. */
type Bust = readonly [body: string, head: string];

/** A shape with a line around it. */
export const s = (d: string, fill: string, width = 3): string => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${width}"/>`;
/** A shape without a line: a shadow, a patch of colour. */
export const f = (d: string, fill: string, more = ''): string => `<path d="${d}" fill="${fill}" ${more}/>`;
/** A line alone. */
export const l = (d: string, width = 2, color = INK): string => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;

interface Eye {
  x: number;
  y: number;
  /** 1 is the near eye of a grown-up. */
  size: number;
  iris: string;
  skin: string;
  /** How far the lid comes down: 0 wide awake, 1 nearly shut. */
  lid?: number;
}

const LIDS: Record<Feeling, number> = { calm: 0, glad: 0.12, worried: -0.05, stern: 0.2, surprised: -0.55, tired: 0.34 };
export const eye = ({ x, y, size: z, iris, skin, lid: usual = 0.25 }: Eye, look: Expression, feeling: Feeling): string => {
  const lid = usual + LIDS[feeling];
  const at = (dx: number, dy: number): string => `${(x + dx * z).toFixed(1)} ${(y + dy * z).toFixed(1)}`;
  if (look === 'blink') return f(`M${at(-10, 0)}Q${at(-1, -9)} ${at(10, -1)}Q${at(1, 9)} ${at(-10, 0)}z`, skin) + l(`M${at(-11, 0)}Q${at(-1, 7)} ${at(10.5, 0)}`, 3 * z) + l(`M${at(-8, -6)}Q${at(0, -9)} ${at(8, -6)}`, 1.2);
  // Pressed towards the nose. The near eye is the larger one of a face that looks to the right.
  if (look === 'ouch') {
    const side = x < 108 ? 1 : -1;
    return l(`M${at(-9 * side, -7)}L${at(7 * side, 0)}L${at(-9 * side, 6.5)}`, 3.8 * z);
  }
  const top = -9 + lid * 7;
  return f(`M${at(-10, 1)}Q${at(-3, top - 3)} ${at(9, -1)}Q${at(3, 9)} ${at(-10, 1)}z`, '#fdf8ec')
    + `<circle cx="${(x + 1 * z).toFixed(1)}" cy="${(y + 0.4 * z).toFixed(1)}" r="${(4.7 * z).toFixed(1)}" fill="${iris}" stroke="${INK}" stroke-width="1.1"/><circle cx="${(x + 1.4 * z).toFixed(1)}" cy="${(y + 0.4 * z).toFixed(1)}" r="${(2.3 * z).toFixed(1)}" fill="${INK}"/><circle cx="${(x + 3 * z).toFixed(1)}" cy="${(y - 1.6 * z).toFixed(1)}" r="${(1.3 * z).toFixed(1)}" fill="#fff"/>`
    // The lid covers the top of the iris and casts the thick line.
    + f(`M${at(-11, -2)}Q${at(-3, top - 9)} ${at(10, -4)}L${at(9.5, -1)}Q${at(-3, top - 3)} ${at(-10.5, 1.5)}z`, skin) + l(`M${at(-11, 1.8)}Q${at(-3, top - 3)} ${at(10, -1)}`, 3.1 * z) + l(`M${at(-7, 5)}Q${at(1, 7.500)} ${at(7, 3.500)}`, 1.1);
};

/** Brows are half of a face. The first is the near one. Each turns around its outer end. */
export const brows = (feeling: Feeling, near: string, far: string): string => {
  const [up, turn] = { calm: [0, 0], glad: [-2.5, -3], worried: [-1.5, -15], stern: [2.5, 11], surprised: [-7, -5], tired: [-1, -7] }[feeling]!;
  return `<g transform="translate(0 ${up}) rotate(${turn} 82 81)">${near}</g><g transform="translate(0 ${up}) rotate(${-turn!} 133 79)">${far}</g>`;
};

/** A shut mouth that says how somebody feels. The usual one belongs to the person. */
export const lips = (feeling: Feeling, x: number, y: number, w: number, usual: string, line = INK): string => {
  if (feeling === 'glad') return s(`M${x - w} ${y - 3}Q${x} ${y + 2} ${x + w} ${y - 5}Q${x + w * 0.5} ${y + 9} ${x - w * 0.1} ${y + 9}Q${x - w * 0.8} ${y + 7} ${x - w} ${y - 3}z`, '#fdf8ec', 2.4) + l(`M${x - w - 2} ${y - 6}Q${x - w - 3} ${y - 2} ${x - w + 1} ${y - 1}M${x + w - 1} ${y - 8}Q${x + w + 3} ${y - 5} ${x + w} ${y - 2}`, 1.6);
  if (feeling === 'worried') return l(`M${x - w * 0.8} ${y + 4}Q${x - 1} ${y - 4} ${x + w * 0.75} ${y + 2}`, 2.6, line) + l(`M${x - w * 0.3} ${y + 7}Q${x} ${y + 5.5} ${x + w * 0.3} ${y + 6.5}`, 1.4, line);
  if (feeling === 'stern') return l(`M${x - w * 0.85} ${y + 1.5}L${x + w * 0.4} ${y}Q${x + w * 0.7} ${y - 0.5} ${x + w * 0.85} ${y + 2.5}`, 2.8, line);
  if (feeling === 'surprised') return `<ellipse cx="${x}" cy="${y + 2}" rx="${(w * 0.36).toFixed(1)}" ry="5" fill="#5a1a20" stroke="${INK}" stroke-width="2.2"/>`;
  // Shut, level, and one corner a little up: it was worth it.
  if (feeling === 'tired') return l(`M${x - w * 0.75} ${y + 2.5}Q${x} ${y + 3.5} ${x + w * 0.6} ${y + 0.5}`, 2.6, line) + l(`M${x + w * 0.6} ${y - 2}Q${x + w * 0.82} ${y} ${x + w * 0.62} ${y + 3}`, 1.5, line);
  return usual;
};

const opens = (look: Expression): boolean => look === 'talk' || look === 'ouch';
/** An open mouth in the middle of a word. Only whoever is glad smiles while talking. */
const speaks = (feeling: Feeling, x: number, y: number, w: number, h: number): string => {
  const [red, teeth] = ['#5a1a20', '#fdf8ec'];
  if (feeling === 'surprised') return `<ellipse cx="${x}" cy="${y + h * 0.35}" rx="${(w * 0.5).toFixed(1)}" ry="${(h * 0.95).toFixed(1)}" fill="${red}" stroke="${INK}" stroke-width="2.4"/>` + f(`M${x - w * 0.3} ${y - h * 0.2}Q${x} ${y - h * 0.62} ${x + w * 0.3} ${y - h * 0.2}Q${x} ${y - h * 0.02} ${x - w * 0.3} ${y - h * 0.2}z`, teeth);
  // The corners hang down.
  if (feeling === 'worried' || feeling === 'stern') {
    const wide = feeling === 'stern' ? 0.8 : 0.66;
    return s(`M${x - w * wide} ${y + h * 0.5}Q${x - w * 0.36} ${y - h * 0.55} ${x} ${y - h * 0.5}Q${x + w * 0.4} ${y - h * 0.55} ${x + w * wide * 0.95} ${y + h * 0.4}Q${x} ${y + h * 1.02} ${x - w * wide} ${y + h * 0.5}z`, red, 2.4)
      + f(`M${x - w * 0.4} ${y - h * 0.1}Q${x} ${y - h * 0.44} ${x + w * 0.4} ${y - h * 0.12}Q${x} ${y + h * 0.12} ${x - w * 0.4} ${y - h * 0.1}z`, teeth);
  }
  if (feeling === 'calm' || feeling === 'tired') {
    return s(`M${x - w * 0.78} ${y}Q${x} ${y - h * 0.62} ${x + w * 0.74} ${y - h * 0.06}Q${x + w * 0.5} ${y + h * 0.85} ${x - w * 0.06} ${y + h * 0.85}Q${x - w * 0.6} ${y + h * 0.8} ${x - w * 0.78} ${y}z`, red, 2.4)
      + f(`M${x - w * 0.56} ${y - h * 0.06}Q${x} ${y - h * 0.46} ${x + w * 0.54} ${y - h * 0.1}Q${x} ${y + h * 0.16} ${x - w * 0.56} ${y - h * 0.06}z`, teeth);
  }
  return s(`M${x - w} ${y - h * 0.3}Q${x} ${y - h * 0.75} ${x + w * 0.92} ${y - h * 0.42}Q${x + w * 0.7} ${y + h} ${x - w * 0.1} ${y + h}Q${x - w * 0.8} ${y + h * 0.8} ${x - w} ${y - h * 0.3}z`, '#5a1a20', 2.4)
  + f(`M${x - w * 0.8} ${y - h * 0.26}Q${x} ${y - h * 0.62} ${x + w * 0.76} ${y - h * 0.34}L${x + w * 0.66} ${y + h * 0.02}Q${x} ${y - h * 0.18} ${x - w * 0.68} ${y + h * 0.06}z`, '#fdf8ec')
  + f(`M${x - w * 0.45} ${y + h * 0.72}Q${x} ${y + h * 0.2} ${x + w * 0.42} ${y + h * 0.66}Q${x} ${y + h * 1.05} ${x - w * 0.45} ${y + h * 0.72}z`, '#c4565a');
};

const mara = (look: Expression, feeling: Feeling): Bust => {
  const [skin, shade] = ['#dda277', '#bd7c55'];
  const [hair, coat, dark] = ['#3d251d', '#f4b92e', '#cf8d17'];
  return [[
    // The plait, over the shoulder that is farther from us.
    s('M60 92C46 104 44 124 52 138C44 146 44 160 54 166C50 174 54 186 62 190L74 184C76 172 72 166 68 160C74 152 72 144 66 136C70 124 72 110 74 98z', hair), l('M50 138Q60 142 68 134M52 165Q62 166 69 158M58 116Q64 120 70 114', 2),
    // The oilskin.
    s('M18 202C20 172 36 160 62 152L92 146L128 150C158 156 174 168 180 202z', coat, 3.4), f('M128 150C158 156 174 168 180 202L146 202C150 180 144 164 124 154z', dark), l('M52 202C50 188 52 176 58 168M154 202C154 192 152 182 148 174', 2.2),
    s('M80 138L78 160L98 172L122 158L118 136z', shade), f('M80 138L79 150Q98 162 119 148L118 136z', '#a1643f'),
    s('M62 152L76 142L98 172L88 190Q66 176 62 152z', coat), s('M132 150L119 142L98 172L108 192Q130 176 132 150z', coat), f('M132 150L121 146L104 176L108 192Q130 176 132 150z', dark), l('M98 172L98 202', 2.6), '<circle cx="106" cy="196" r="3.200" fill="#8a6420" stroke="#17121a" stroke-width="1.600"/>',
  ].join(''), [
    // Head, ear and hair behind it.
    s('M62 60C56 78 56 96 64 108L80 104L78 60z', hair), s('M70 66C66 92 70 114 84 128C92 137 104 139 112 133C126 122 133 104 132 84L130 60z', skin, 3.4),
    f('M70 66C66 92 70 114 84 128C92 137 104 139 112 133C98 130 88 118 84 102C80 88 82 74 86 64z', shade), s('M72 86C62 80 58 90 62 100C65 108 72 110 76 104z', skin, 2.6), l('M66 90Q70 94 68 101', 1.6),
    // A streak that never stays under the cap.
    s('M78 58C74 74 76 86 82 96C88 88 90 74 98 62z', hair, 2.6), l('M84 64Q80 76 83 88', 1.4, '#6b4534'),
    eye({ x: 95, y: 90, size: 0.98, iris: '#3f7a58', skin, lid: 0.42 }, look, feeling), eye({ x: 121, y: 89, size: 0.82, iris: '#3f7a58', skin, lid: 0.42 }, look, feeling),
    brows(feeling, f('M82 80Q92 73 106 80L105 84Q92 79 83 84z', hair), f('M113 80Q122 73 131 77L131 81Q122 78 114 84z', hair)),
    l('M111 90Q117 101 118 106Q115 111 108 109', 2.3), l('M81 106Q84 110 89 111M125 107Q127 106 128 103', 1.2, shade),
    opens(look) ? speaks(feeling, 107, 120, 10, 7) : lips(feeling, 107, 121, 11, l('M96 121Q106 124 117 118', 2.6) + l('M102 127Q107 129 111 126', 1.4, shade)),
    // A scar through the brow, from a rope.
    l('M124 74L127 83', 1.8, '#f2cfae'),
    s('M58 62C56 40 74 24 100 23C126 22 142 34 141 54C124 46 84 48 58 62z', '#27435a', 3.4), f('M100 23C126 22 142 34 141 54L126 49C128 38 118 28 100 23z', '#1b3144'), s('M60 64C84 48 124 46 142 56L141 65C122 56 86 58 62 73z', '#1b3144', 3),
    s('M104 60C124 56 142 60 152 72C136 70 120 70 104 71z', '#101c27', 3), s('M96 35Q104 29 111 36Q111 47 103 51Q96 46 96 35z', '#dba63c', 2.4), '<circle cx="103.500" cy="40.500" r="3.200" fill="#fff0c4" stroke="#17121a" stroke-width="1.600"/>',
  ].join('')];
};

const rook = (look: Expression, feeling: Feeling): Bust => {
  const [skin, shade] = ['#8a5638', '#673b25'];
  const [beard, suit, dark] = ['#201613', '#33a0a6', '#1f747b'];
  return [[
    s('M4 202C6 172 26 158 60 150L140 150C172 156 190 172 194 202z', suit, 3.4), f('M140 150C172 156 190 172 194 202L160 202C162 178 154 162 132 152z', dark), l('M40 202C38 190 40 178 46 170M164 202C164 192 162 184 158 176', 2.2),
    s('M70 122L66 158Q100 180 136 156L132 120z', shade), s('M54 152L70 146Q86 172 100 178L92 198Q62 182 54 152z', suit), s('M146 152L132 146Q116 170 100 178L108 198Q140 182 146 152z', suit), f('M146 152L135 150Q120 172 104 180L108 198Q140 182 146 152z', dark), l('M100 178V202', 2.6),
  ].join(''), [
    s('M62 56C56 84 60 112 76 128L128 128C142 112 146 84 140 56z', skin, 3.4), f('M62 56C56 84 60 112 76 128L92 128C80 112 76 84 82 58z', shade),
    s('M62 84C50 78 46 90 50 102C54 111 62 112 67 106z', skin, 2.8), l('M55 90Q60 94 58 102', 1.7),
    // The beard is one heavy shape with a clear edge.
    s('M62 92C58 116 64 142 84 154C96 161 112 160 122 152C140 140 146 116 142 92C136 104 130 106 124 106C114 98 100 98 90 106C80 108 70 104 62 92z', beard, 3.4), l('M78 132Q82 144 92 149M100 142Q102 150 108 152M126 128Q124 140 116 146', 1.7, '#5a4438'),
    eye({ x: 92, y: 84, size: 1, iris: '#8a5a24', skin, lid: 0.5 }, look, feeling), eye({ x: 122, y: 83, size: 0.86, iris: '#8a5a24', skin, lid: 0.5 }, look, feeling),
    brows(feeling, f('M76 74Q90 66 106 74L105 80Q90 74 78 80z', beard), f('M112 74Q124 66 135 71L135 77Q124 73 113 80z', beard)),
    s('M106 82Q113 94 121 98Q123 107 112 108Q100 109 99 102Q100 98 104 96', skin, 2.6), f('M100 103Q108 109 119 104Q116 109 110 108Q102 109 100 103z', shade),
    opens(look) ? speaks(feeling, 110, 121, 13, 9) : lips(feeling, 110, 119, 15, f('M94 118Q110 124 126 116L124 121Q110 128 97 122z', '#fdf8ec') + l('M92 117Q110 124 128 115M97 122Q110 128 124 121', 2), '#8d5a45'),
    s('M86 114Q98 104 111 110Q124 103 135 111Q124 116 112 115Q98 119 86 114z', beard, 2.2),
    // The mask, pushed up, and its strap.
    s('M60 66C82 56 120 56 142 64L141 74C120 66 84 66 60 77z', '#5b4631', 2.8), s('M60 60C54 30 74 10 104 10C134 10 150 28 144 58C120 48 86 48 60 60z', '#5d6a73', 3.6), f('M104 10C134 10 150 28 144 58L128 53C134 34 124 18 104 10z', '#434e56'),
    s('M78 26C94 19 116 19 131 25L129 42C114 36 94 37 80 43z', '#14262b', 2.8), f('M84 28Q98 22 110 23L98 38Q90 38 84 40z', '#4f8089'), '<circle cx="66" cy="54" r="4" fill="#c9973f" stroke="#17121a" stroke-width="2"/><circle cx="138" cy="51" r="4" fill="#c9973f" stroke="#17121a" stroke-width="2"/>',
  ].join('')];
};

const juno = (look: Expression, feeling: Feeling): Bust => {
  const [skin, shade] = ['#f6c9a6', '#dc9b78'];
  const [hair, light, suit, dark] = ['#b23a1c', '#dc6231', '#e8632f', '#b0431c'];
  return [[
    s('M30 202C32 180 44 170 66 164L132 164C154 170 166 180 170 202z', suit, 3.4), f('M132 164C154 170 166 180 170 202L142 202C144 186 138 174 122 166z', dark), l('M58 202Q56 190 62 180M146 202Q146 192 142 184', 2),
    s('M84 128L84 156L116 156L114 126z', shade),
    // The collar of the diving suit.
    s('M54 160C54 146 76 140 100 140C124 140 146 146 146 160C146 176 124 184 100 184C76 184 54 176 54 160z', '#d9a43e', 3.4), f('M54 160C54 176 76 184 100 184C124 184 146 176 146 160C142 170 122 174 100 174C78 174 58 170 54 160z', '#a87420'), s('M68 157C70 149 84 146 100 146C116 146 130 149 132 157C128 164 114 167 100 167C86 167 72 164 68 157z', '#4a2a1c', 2.4), s('M88 132L86 156Q100 164 114 155L112 130z', shade, 2.4),
    ...[[62, 168], [82, 178], [118, 178], [138, 168]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.400" fill="#f3d27a" stroke="#17121a" stroke-width="1.800"/>`),
  ].join(''), [
    s('M60 64C50 80 52 102 62 114L78 108L78 60z', hair), s('M68 66C64 90 68 112 84 126C94 135 106 135 114 127C128 114 133 98 131 78L128 58z', skin, 3.4), f('M68 66C64 90 68 112 84 126C94 135 106 135 114 127C100 126 88 114 83 100C79 88 80 74 84 64z', shade),
    s('M70 88C60 82 56 92 60 101C63 109 70 110 74 104z', skin, 2.6), l('M64 92Q68 96 66 102', 1.5),
    eye({ x: 94, y: 90, size: 1.08, iris: '#2f86b0', skin, lid: 0.1 }, look, feeling), eye({ x: 121, y: 89, size: 0.92, iris: '#2f86b0', skin, lid: 0.1 }, look, feeling),
    brows(feeling, f('M82 77Q93 69 105 74L104 78Q93 74 84 81z', hair), f('M113 73Q122 68 130 74L129 78Q122 73 113 77z', hair)),
    l('M112 91Q118 99 118 103Q115 107 109 105', 2.2), f('M106 106Q113 108 118 104Q114 109 108 108z', shade),
    ...[[86, 104], [91, 107], [85, 109], [123, 103], [127, 106]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.200" fill="#b8683f"/>`),
    // A grin that begins on one side.
    opens(look) ? speaks(feeling, 108, 117, 11, 8) : lips(feeling, 108, 116, 13, l('M95 114Q107 122 121 112', 2.6) + l('M121 109Q124 111 122 115M103 124Q108 126 112 123', 1.5)),
    // Short hair that has been under water too often.
    s('M58 80C48 56 58 32 80 26C78 18 90 12 98 18C108 8 124 12 124 22C138 24 146 40 138 54C142 60 138 70 131 74C130 64 126 58 120 54C116 62 106 66 96 62C92 70 84 72 78 68C76 76 72 80 70 88C64 88 60 84 58 80z', hair, 3.4), f('M80 26C78 18 90 12 98 18C108 8 124 12 124 22C110 20 96 26 84 40C78 48 70 50 64 60C62 44 68 32 80 26z', light), l('M96 62Q104 50 102 38M78 68Q80 54 88 46M120 54Q124 44 120 34', 2),
  ].join('')];
};

const hessel = (look: Expression, feeling: Feeling): Bust => {
  const [skin, shade] = ['#e3b390', '#bf835f'];
  const [beard, grey, coat, dark] = ['#f1eee4', '#c3c4c6', '#4463a8', '#2b4176'];
  return [[
    s('M14 202C16 172 34 160 62 152L136 152C166 160 182 172 186 202z', coat, 3.4), f('M136 152C166 160 182 172 186 202L152 202C156 180 148 164 128 154z', dark), s('M52 158L74 146L92 180L78 202L62 202Q50 180 52 158z', dark, 2.8), s('M148 158L126 146L110 180L122 202L138 202Q150 180 148 158z', dark, 2.8),
  ].join(''), [
    s('M64 62C58 88 62 112 78 126L126 126C138 110 142 88 138 62z', skin, 3.4), f('M64 62C58 88 62 112 78 126L92 126C80 110 78 88 84 64z', shade), s('M54 66C50 84 54 100 62 112L74 104L72 64z', grey, 2.8), s('M66 88C55 82 51 93 55 104C58 112 66 113 71 107z', skin, 2.6), l('M60 94Q64 98 62 105', 1.6),
    // Lines of forty years of looking out to sea.
    l('M80 92Q76 94 75 98M81 97Q78 100 78 103M136 91Q138 93 138 96', 1.4, shade), l('M88 74Q104 70 122 73', 1.3, shade),
    eye({ x: 95, y: 91, size: 0.92, iris: '#5b86ab', skin, lid: 0.55 }, look, feeling), eye({ x: 122, y: 90, size: 0.8, iris: '#5b86ab', skin, lid: 0.55 }, look, feeling), l('M85 100Q93 104 102 100M115 99Q122 102 128 98', 1.3, shade),
    // The beard, longer than any on the island.
    s('M60 98C54 126 62 156 82 172C92 180 104 184 112 176C134 160 144 128 140 98C134 108 128 110 122 109C114 104 100 104 92 110C80 114 68 110 60 98z', beard, 3.4), f('M60 98C54 126 62 156 82 172C92 180 104 184 112 176C96 170 84 156 78 138C74 126 72 118 70 108z', grey), l('M84 128Q86 146 96 160M104 142Q106 156 110 164M124 126Q124 142 118 154M72 126Q74 138 80 146', 1.8, '#8d9096'),
    opens(look) ? speaks(feeling, 110, 124, 11, 8) : lips(feeling, 110, 125, 9, l('M101 124Q110 128 119 122', 2.4)),
    s('M84 118Q94 104 110 111Q126 103 138 115Q126 122 111 117Q98 124 84 118z', beard, 2.4), l('M94 115Q102 111 108 114M116 113Q124 110 130 114', 1.2, '#8d9096'),
    s('M107 86Q114 98 124 103Q126 113 114 114Q101 114 100 106Q101 101 105 99', skin, 2.6), f('M101 108Q110 114 122 109Q118 114 112 114Q103 114 101 108z', shade), l('M118 104Q121 105 121 108', 1.3),
    brows(feeling, s('M78 82Q88 70 107 80Q104 86 97 84Q88 81 80 87Q76 86 78 82z', beard, 2.2), s('M112 80Q124 70 137 78Q138 83 133 84Q124 79 115 85Q111 84 112 80z', beard, 2.2)),
    // A knitted cap.
    s('M56 66C50 34 74 16 102 16C130 16 148 34 144 62C116 50 82 52 56 66z', '#5f7796', 3.4), f('M102 16C130 16 148 34 144 62L128 57C132 40 122 24 102 16z', '#465b78'), l('M76 24Q70 38 72 52M94 17Q90 32 91 48M112 17Q114 32 112 48M130 25Q134 38 131 51', 1.8, '#2f3f57'), s('M54 64C80 48 120 46 146 60L146 73C120 60 82 62 56 78z', '#465b78', 3), l('M70 58L71 69M86 53L87 64M102 51L102 62M118 52L117 63M133 56L132 67', 1.6, '#2f3f57'),
  ].join('')];
};

const edda = (look: Expression, feeling: Feeling): Bust => {
  const [skin, shade] = ['#eab895', '#cb8a66'];
  const [hair, grey, coat, dark] = ['#c9c4be', '#98938f', '#469a60', '#2c6b41'];
  return [[
    s('M10 202C12 174 30 162 58 154L140 154C170 162 188 174 192 202z', coat, 3.4), f('M140 154C170 162 188 174 192 202L158 202C162 182 152 166 132 156z', dark), l('M36 202Q34 188 42 178M168 202Q168 190 162 182', 2.2),
    s('M80 132L78 162Q100 178 122 160L120 130z', shade), s('M72 152L100 182L128 150L136 162L120 202L80 202L64 164z', '#f3ead4', 3), f('M100 182L128 150L136 162L120 202L104 202z', '#d3c5a4'), l('M100 182V202', 2.2),
    s('M58 154L72 148L82 202L60 202Q52 176 58 154z', coat, 2.8), s('M142 154L128 148L118 202L142 202Q150 176 142 154z', dark, 2.8),
  ].join(''), [
    s('M84 22C78 8 94 0 106 4C120 4 126 16 118 26z', hair, 3.2), l('M92 14Q102 8 112 14M94 21Q102 15 112 20', 1.8, grey), s('M82 24Q101 16 122 25L120 33Q101 26 84 32z', '#c4553f', 2.6),
    s('M56 70C50 92 58 114 74 124L82 60z', hair, 3), s('M64 68C56 94 62 118 80 132C92 142 112 142 122 132C138 118 142 96 136 70L128 54L74 54z', skin, 3.4), f('M64 68C56 94 62 118 80 132C92 142 112 142 122 132C104 134 88 124 80 106C74 92 76 76 82 62z', shade),
    s('M64 90C53 84 49 95 53 105C57 113 64 113 69 107z', skin, 2.6), l('M58 96Q62 100 60 106', 1.6), '<circle cx="59" cy="113" r="3" fill="#dba63c" stroke="#17121a" stroke-width="1.600"/>',
    // Rosy, and kind when nobody is counting.
    f('M80 108Q88 102 96 108Q92 117 84 116Q79 113 80 108zM120 107Q128 102 134 107Q132 115 125 115Q120 112 120 107z', '#e88f73', 'opacity=".7"'),
    eye({ x: 93, y: 93, size: 0.92, iris: '#6f7d38', skin, lid: 0.3 }, look, feeling), eye({ x: 121, y: 92, size: 0.8, iris: '#6f7d38', skin, lid: 0.3 }, look, feeling), l('M80 96Q77 98 76 101M134 95Q136 97 136 99', 1.3, shade),
    brows(feeling, f('M80 78Q91 71 104 77L103 81Q91 76 82 82z', grey), f('M112 77Q122 71 132 76L131 80Q122 76 113 81z', grey)),
    '<circle cx="93" cy="93" r="14.500" fill="#dff3f5" fill-opacity=".16" stroke="#17121a" stroke-width="4.600"/><circle cx="93" cy="93" r="14.500" fill="none" stroke="#e0b04a" stroke-width="2"/><ellipse cx="122" cy="92" rx="12.500" ry="14" fill="#dff3f5" fill-opacity=".16" stroke="#17121a" stroke-width="4.600"/><ellipse cx="122" cy="92" rx="12.500" ry="14" fill="none" stroke="#e0b04a" stroke-width="2"/>', l('M107.500 91Q109 88 110 91M79 90L66 86', 2.6), l('M86 86L91 82M116 85L120 81', 2, '#fff'),
    s('M106 98Q110 104 116 105Q118 111 110 112Q101 112 101 106', skin, 2.4), opens(look) ? speaks(feeling, 107, 124, 11, 8) : lips(feeling, 107, 124, 13, l('M94 122Q107 131 121 120', 2.6) + l('M92 119Q92 123 96 124M122 117Q124 120 121 123', 1.5) + l('M102 133Q108 135 113 132', 1.4, shade)),
    s('M60 78C54 50 72 28 100 28C128 28 146 48 140 76C136 62 126 54 112 52C100 66 76 68 60 78z', hair, 3.4), f('M112 52C126 54 136 62 140 76C146 48 128 28 100 28C116 34 122 44 112 52z', grey), l('M72 66Q80 46 98 38M88 62Q96 50 108 44M128 58Q124 46 116 40', 1.8, grey),
    // A pencil, for whoever owes something.
    s('M44 84L84 70L86 75L46 89L40 89z', '#e8a33a', 2.2), f('M44 84L46 89L40 89z', INK),
  ].join('')];
};

const tam = (look: Expression, feeling: Feeling): Bust => {
  const [skin, shade] = ['#f8cfae', '#dfa27e'];
  const [hair, light] = ['#d9a23c', '#f3c869'];
  return [[
    s('M40 202C42 182 54 172 74 166L126 166C146 172 156 182 160 202z', '#efe7d4', 3.4), f('M44 186Q100 174 156 186L159 196Q100 184 41 196zM66 169Q100 160 134 169L142 174Q100 166 58 174z', '#3f69a3'), f('M126 166C146 172 156 182 160 202L138 202C140 188 134 176 118 167z', '#17121a', 'opacity=".22"'), s('M82 140L80 166Q100 178 120 165L118 138z', shade, 2.8),
  ].join(''), [
    s('M50 74C46 92 50 106 60 114L74 104L70 66z', hair), s('M64 72C60 98 66 120 84 134C94 141 108 141 118 133C132 121 138 102 134 78L128 60L70 60z', skin, 3.4), f('M64 72C60 98 66 120 84 134C94 141 108 141 118 133C102 134 88 122 82 106C77 94 77 80 82 66z', shade),
    s('M65 96C52 88 46 101 51 112C55 120 64 120 69 113z', skin, 2.8), l('M57 102Q61 106 59 113', 1.6),
    eye({ x: 93, y: 98, size: 1.2, iris: '#4f8f58', skin, lid: 0 }, look, feeling), eye({ x: 122, y: 97, size: 1.02, iris: '#4f8f58', skin, lid: 0 }, look, feeling),
    brows(feeling, f('M80 83Q92 75 104 81L103 84Q92 80 82 87z', '#9c6f22'), f('M113 80Q123 75 132 82L131 85Q123 80 113 84z', '#9c6f22')), l('M110 104Q115 109 114 112Q110 114 107 112', 2.2),
    ...[[84, 113], [89, 116], [83, 118], [90, 111], [122, 112], [127, 114], [124, 117]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.300" fill="#c47a4c"/>`),
    opens(look) ? speaks(feeling, 108, 125, 10, 8) : lips(feeling, 108, 124, 11, l('M97 123Q108 130 119 121', 2.6) + f('M104 126.500L111 126.500L110 131L105 131z', '#fdf8ec') + l('M104 126.500V131H110.500V126', 1.4)),
    s('M52 84C48 70 56 58 68 58L88 60C86 72 78 80 72 82C70 90 64 96 58 96C54 94 52 90 52 84z', hair, 2.8), f('M52 84C48 70 56 58 68 58C62 66 60 76 58 88z', light), s('M112 60C122 58 136 62 139 74C140 82 137 88 133 90C131 80 122 76 112 72z', hair, 2.8),
    // His father's cap. He will grow into it.
    s('M42 62C32 34 60 12 98 10C138 8 164 28 154 54C120 40 78 44 42 62z', '#2c4a66', 3.6), f('M98 10C138 8 164 28 154 54L136 49C144 32 128 16 98 10z', '#1d3349'), s('M42 62C78 42 122 40 154 54L152 66C120 54 80 58 46 74z', '#1d3349', 3), s('M96 62C122 56 148 62 164 78C140 74 118 74 98 76z', '#101c27', 3), s('M92 24Q102 17 111 25Q111 39 101 44Q92 38 92 24z', '#dba63c', 2.4), '<circle cx="101.500" cy="31" r="3.600" fill="#fff0c4" stroke="#17121a" stroke-width="1.600"/>',
  ].join('')];
};

const PEOPLE: Record<CrewKind, (look: Expression, feeling: Feeling) => Bust> = { mara, rook, juno, hessel, edda, tam };

export const headOf = (kind: CrewKind, look: Expression): string => PEOPLE[kind](look, look === 'ouch' ? 'worried' : 'calm')[1];

const made = new Map<string, string>();
/** The drawing as the address of a picture. Close shows only the face, for small places. */
export const drawn = (kind: CrewKind, look: Expression = 'still', close = false, feeling: Feeling = 'calm'): string => {
  const key = `${kind}-${look}-${close}-${feeling}`;
  let url = made.get(key);
  if (!url) {
    url = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${close ? '28 14 144 144' : '0 0 200 200'}" stroke-linecap="round" stroke-linejoin="round">${PEOPLE[kind](look, feeling).join('')}</svg>`)}`;
    made.set(key, url);
  }
  return url;
};

/** The same drawing made of salt. */
export const salted = (svg: string): string =>
  svg.replace(/(fill|stroke)="#([0-9a-f]{6})"/g, (whole, what: string, color: string) => {
    if (whole.includes(INK)) return whole;
    const [r, g, b] = [0, 2, 4].map((at) => parseInt(color.slice(at, at + 2), 16) / 255) as [number, number, number];
    const light = 0.62 + 0.36 * (r * 0.3 + g * 0.55 + b * 0.15);
    return `${what}="rgb(${[light * 240, light * 250, light * 248].map(Math.round).join(' ')})"`;
  });
