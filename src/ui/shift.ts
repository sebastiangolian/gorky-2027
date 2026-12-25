import { f, l, s } from './drawn';

/** The night shift: men who sat down with their cups and were never sent home. They sit on 0, 0, seen from the table up. */

interface Man {
  coat: string;
  dark: string;
  skin: string;
  hair: string;
  hat: 'cap' | 'helmet' | 'none';
  beard: boolean;
}

export const MEN: readonly Man[] = [
  { coat: '#c4703a', dark: '#8f4c24', skin: '#e2a987', hair: '#5b3a22', hat: 'helmet', beard: false },
  { coat: '#5b86ab', dark: '#3d607e', skin: '#c98d66', hair: '#2b2320', hat: 'none', beard: true },
  { coat: '#7c8b4e', dark: '#56622f', skin: '#eab794', hair: '#b5762e', hat: 'cap', beard: false },
  { coat: '#a8483a', dark: '#772f26', skin: '#8f5f42', hair: '#1f1a19', hat: 'helmet', beard: false },
  { coat: '#d3b36a', dark: '#a08243', skin: '#e2a987', hair: '#b9b4a8', hat: 'none', beard: true },
];

const HATS = {
  helmet: s('M-33 -122Q-30 -160 0 -160Q30 -160 33 -122Q0 -134 -33 -122z', '#e8b83a', 3) + f('M10 -159Q31 -154 33 -122Q24 -126 16 -127Q20 -146 10 -159z', '#b5851f') + s('M-9 -150H9V-136H-9z', '#fff3c4', 2.4),
  cap: s('M-32 -124C-38 -152 -14 -158 2 -157C26 -156 36 -142 30 -124Q0 -136 -32 -124z', '#4a525c', 3) + s('M-6 -130Q26 -134 42 -120Q22 -118 -4 -122z', '#353c45', 2.6),
};

const mug = s('M36 -34H60V-6Q48 0 36 -6z', '#e9ece6', 2.8) + l('M60 -28Q74 -26 70 -16Q68 -10 60 -10', 3.6) + f('M50 -33H59V-6Q54 -4 50 -4z', '#b9c2bd');

/** From the front, asleep or awake, or from behind. */
export const shiftMan = ({ coat, dark, skin, hair, hat, beard }: Man, face: 'asleep' | 'awake' | 'back'): string => {
  const body = s('M-50 0C-56 -44 -46 -74 -20 -80H20C46 -74 56 -44 50 0z', coat, 3.4) + f('M22 -79C46 -74 56 -44 50 0H26C36 -30 34 -58 22 -79z', dark);
  const top = hat === 'none' ? s('M-29 -108C-38 -146 -14 -152 2 -151C24 -151 38 -138 29 -108Q18 -132 0 -132Q-18 -132 -29 -108z', hair, 2.8) : HATS[hat];
  if (face === 'back') return body + l('M0 -76V-8', 2.2) + s('M-28 -122Q-30 -84 0 -78Q30 -84 28 -122Q0 -140 -28 -122z', hair, 3) + (hat === 'none' ? s('M-29 -108C-38 -146 -14 -152 2 -151C24 -151 38 -138 29 -108Q0 -96 -29 -108z', hair, 2.8) : HATS[hat]);
  const eyes = face === 'awake' ? f('M-11 -112a3.600 4.600 0 1 0 .1 0zM11 -112a3.600 4.600 0 1 0 .1 0z', '#17121a') + l('M-18 -120Q-12 -125 -6 -121M6 -121Q12 -125 18 -120', 2.6, hair) : l('M-16 -107Q-11 -103 -6 -107M6 -107Q11 -103 16 -107', 2.6);
  const mouth = beard ? s('M-26 -100Q-12 -92 0 -95Q12 -92 26 -100Q26 -68 0 -64Q-26 -68 -26 -100z', hair, 2.8) + l('M-7 -86Q0 -82 7 -86', 2.4) : l(face === 'awake' ? 'M-8 -91Q0 -83 10 -91' : 'M-5 -88H6', 2.6);
  return body + s('M-14 -80L0 -62L14 -80L8 -90H-8z', '#efe6d2', 2.6) + s('M-27 -124Q-30 -92 -16 -80Q0 -70 16 -80Q30 -92 27 -124Q0 -142 -27 -124z', skin, 3) + eyes + l('M0 -106Q6 -98 0 -97', 2.2) + mouth + top + mug + s('M48 -46C40 -32 34 -24 24 -20L30 -8C44 -8 56 -20 60 -36z', coat, 3) + s('M30 -24a9 9 0 1 0 .1 0z', skin, 2.6);
};
