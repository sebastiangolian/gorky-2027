import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINES } from '../src/barks';
import { bound, form } from '../src/core/lang';
import { ATTACKS } from '../src/game/attacks';
import { UPGRADES } from '../src/game/campaign';
import { FEATS } from '../src/game/feats';
import { TALKS } from '../src/game/fireside';
import { GIFTS } from '../src/game/gifts';
import { ADVICE } from '../src/game/advice';
import { HELPS } from '../src/game/helps';
import { HINDSIGHT } from '../src/game/hindsight';
import { THINGS } from '../src/game/home';
import { CREW, FOES, WARDS } from '../src/game/kinds';
import { ALL_MISSIONS } from '../src/game/missions';
import { NOTES } from '../src/game/notes';
import { RECAPS } from '../src/game/recap';
import { RIDDLES } from '../src/game/riddles';
import { MANY_PL, PL, TOLD_PL } from '../src/lang/pl';
import { film, type FilmId } from '../src/ui/film';
import { meetingOf } from '../src/ui/meetings';

/** Everything that stands in the tables of the game, in English. */
const TABLES: Record<string, string[]> = {
  people: Object.values(CREW).map(({ role }) => role),
  creatures: Object.values(FOES).flatMap(({ name, text, later }) => [name, text, ...(later ? [later] : [])]),
  wards: Object.values(WARDS).flatMap(({ name, lost }) => [name, lost]),
  attacks: Object.values(ATTACKS).flatMap(({ name, text }) => [name, text]),
  upgrades: UPGRADES.flatMap(({ name, text, mod }) => [name, text, ...(mod?.[1].text ? [mod[1].text] : [])]),
  gifts: Object.values(GIFTS).flatMap(({ name, text }) => [name, text]),
  tricks: Object.values(FEATS).flatMap(({ name, text }) => [name, text]),
  notes: Object.values(NOTES).map(([, note]) => note),
  films: (['opening', 'ebb', 'bell', 'voices', 'dawn', 'home', 'sail', 'harbour'] satisfies FilmId[]).flatMap((id) => film(id).map(({ text }) => text)),
  meetings: (['toll', 'choir', 'undertow', 'auger', 'wake'] as const).map((kind) => meetingOf(kind)!.text),
  missions: ALL_MISSIONS.flatMap(({ name, goalText, before, after, tips = {} }) => [name, goalText, ...[...before, ...after].map(([, text]) => text), ...Object.values(tips).map((tip) => tip!)]),
  riddles: RIDDLES.flatMap(({ name, text, hint }) => [name, text, hint]),
  home: THINGS.flatMap(({ name, says }) => [name, says]),
  fireside: TALKS.flatMap(({ name, lines }) => [name, ...lines.map(([, text]) => text)]),
  helps: HELPS.flatMap(({ name, text, says, way }) => [name, text, says, ...(way ? [way] : [])]),
  advice: Object.values(ADVICE).map(({ text }) => text),
  hindsight: Object.values(HINDSIGHT).map(([, text]) => text),
  recap: RECAPS.flat(),
  remarks: Object.values(LINES).flatMap((moments) => Object.values(moments).flat()),
};
const holes = (text: string): string[] => [...text.matchAll(/\{[\w/]+\}/g)].map(([hole]) => hole).sort();

describe('the game in Polish', () => {
  it.each(Object.entries(TABLES))('has a translation for all %s', (_, texts) => {
    expect(texts.length).toBeGreaterThan(2);
    expect(texts.filter((text) => !TOLD_PL[text])).toEqual([]);
  });

  it('translates nothing that is not in the game any more', () => {
    const used = new Set(Object.values(TABLES).flat());
    expect(Object.keys(TOLD_PL).filter((text) => !used.has(text))).toEqual([]);
  });

  it('keeps every name and number of a sentence', () => {
    for (const [text, polish] of Object.entries(PL)) expect(holes(polish), text).toEqual(holes(text));
    for (const [text, forms] of Object.entries(MANY_PL)) for (const polish of forms) {
      // "one mission" and "this can be done once" say the number in words.
      const said = holes(polish);
      if (said.length > 0) expect(polish === forms[0] ? [...new Set([...said, '{n}'])].sort() : said, text).toEqual(holes(text));
      else expect(polish).toBe(forms[0]);
    }
  });

  it('has nothing left in English, and nothing empty', () => {
    const same = (texts: Readonly<Record<string, string>>): string[] => Object.entries(texts).filter(([text, polish]) => polish.trim() === '' || (text === polish && text.length > 6)).map(([text]) => text);
    expect(same(PL)).toEqual([]);
    expect(same(TOLD_PL)).toEqual([]);
    for (const text of [...Object.values(PL), ...Object.values(TOLD_PL), ...Object.values(MANY_PL).flat()]) expect(text.replace(/\{[\w/]+\}/g, '')).not.toMatch(/\b(the|and|you|with|turns?|health)\b/i);
  });

  it('writes you small, as a game does that speaks to several', () => {
    const texts = [...Object.values(PL), ...Object.values(TOLD_PL), ...Object.values(MANY_PL).flat()];
    // Capital letters only where a sentence, a quotation or a part after a colon begins.
    const capital = /(?<![.!?…:]["”]? |[„"(] ?|^)(?<!\p{L})(Wy|Was|Wam|Wami|Wasz\p{Ll}*|Ty|Ciebie|Cię|Ci|Tobie|Tobą|Twój|Twoj\p{Ll}+)(?!\p{L})/u;
    expect(texts.filter((text) => capital.test(text))).toEqual([]);
  });

  it('counts as one does in Polish', () => {
    expect([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 112, 122].map(form)).toEqual([0, 1, 1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 1]);
    expect(form(0)).toBe(2);
  });

  it('leaves no short word and no number alone at the end of a line', () => {
    expect(bound('W turze i w nocy').replaceAll('\u00a0', '_')).toBe('W_turze i_w_nocy');
    expect(bound('Tak, a w 3 tury albo za {n} tur').replaceAll('\u00a0', '_')).toBe('Tak, a_w_3_tury albo za {n}_tur');
    expect(bound('słów i wsi było').replaceAll('\u00a0', '_')).toBe('słów i_wsi było');
  });
});

describe('older phones', () => {
  it('find no expression that looks behind, which iOS before 16.4 cannot even read', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(40);
    expect(files.filter((name) => /\(\?<[=!]/.test(readFileSync(`src/${name}`, 'utf8')))).toEqual([]);
  });
});

it('has one Polish word for one thing: what Number Nine throws is brine, and one drives off the Wake as one drives off anybody', () => {
  const all = [...Object.values(PL), ...Object.values(TOLD_PL)];
  expect(all.filter((text) => /urob/i.test(text))).toEqual([]);
  expect(TOLD_PL.Spoil).toBe(PL['Brine.'].replace('.', ''));
  // The Wake is somebody: only our own wake, behind the ship, is a thing.
  expect(all.filter((text) => /(Odpędźcie|do|na|przed|poza) Kilwater(?!\p{L})/u.test(text))).toEqual([]);
  expect(TOLD_PL['Drive The Wake off']).toBe('Odpędźcie Kilwatera');
});

describe('what a player found stiff', () => {
  it('says who can still do something in a sentence of its own, for one and for several', () => {
    for (const key of ['Done. {names} can still act.', 'Done. {names} can still walk, or end the turn.'] as const) {
      expect(PL[key]).toMatch(/^Gotowe\. \{names\} może /);
      expect(PL[`${key}|several`]).toMatch(/^Gotowe\. \{names\} mogą /);
    }
  });

  it('asks for the creatures to do it, and tells what will happen as something still to come', () => {
    for (const line of MANY_PL['The creatures fell {n} of their own']) expect(line).toMatch(/^Niech stwory zabiją \{n\} swo(jego|ich)$/);
    expect(PL['{name} is dragged all the way']).toBe('{name} wyląduje obok');
    expect(PL['and dragged all the way']).toBe('i wyląduje obok');
  });
});

describe('lines that sounded stiff', () => {
  it('are said as people talk', () => {
    const lines: Record<string, string> = { ...PL, ...TOLD_PL };
    expect(lines['Fifty years. That is a good long shift.']).toContain('szychta');
    // Also said in the cabin at sea, where there is no shed.
    expect(lines['What the crew needs is in the camp. This is for what makes a home.']).not.toContain('szopa');
    for (const text of MANY_PL['You have been to {n} places, and everybody came home.']!) expect(text).toContain('w komplecie');
  });
});
