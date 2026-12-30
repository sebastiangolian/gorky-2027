export type Theme = 'pier' | 'town' | 'garden' | 'works' | 'pans' | 'chapel' | 'mine' | 'tower' | 'ebb' | 'rig' | 'stage' | 'deck' | 'lightship';

/** The light of a certain time of the evening. How bright it is stays the same: what is lit and what is dark must be as clear as anywhere. */
export interface Hour {
  /** What one sees where there is nothing. */
  far: number;
  /** Light from above and from below, and of the sun or the moon. */
  sky: number;
  earth: number;
  moon: number;
  mist: number;
  /** How thick the mist is, 0 to 1. */
  thick: number;
}

export interface Palette {
  floor: readonly number[];
  wall: number;
  trim: number;
  rubble: number;
  /** What lies around the board. */
  around: 'sea' | 'land';
  ground: number;
  water: number;
}

export const PALETTES: Record<Theme, Palette> = {
  pier: { floor: [0x9a6b40, 0xa67645, 0x8a5e38], wall: 0x96582f, trim: 0xc9a25a, rubble: 0x5b4a3a, around: 'sea', ground: 0x3b4a4c, water: 0x0d3440 },
  town: { floor: [0x8f8a72, 0x9a947a, 0x827e6a], wall: 0xa0533f, trim: 0xa9b8b2, rubble: 0x6b6d6a, around: 'land', ground: 0x5f6f58, water: 0x0f3a42 },
  // The keeper's: trodden earth, on which the drawing in materials.ts lets grass grow.
  garden: { floor: [0x9c8562, 0xa38b67, 0x947d5b], wall: 0x5f8f4a, trim: 0xa9b8b2, rubble: 0x6b6d6a, around: 'land', ground: 0x587050, water: 0x0f3a42 },
  // The yard between the boilers: brick, with soot trodden into it. What is white stands out on it.
  works: { floor: [0x9a6f58, 0xa3765d, 0x8f6751], wall: 0x85502f, trim: 0xb86a32, rubble: 0xcdbb90, around: 'land', ground: 0x7d5f50, water: 0x13444c },
  // Clay in the open air, where the sea was let in and raked together when it had gone.
  pans: { floor: [0xbb8c62, 0xc4956a, 0xb08259], wall: 0x8a6238, trim: 0xb86a32, rubble: 0xd8cbab, around: 'land', ground: 0x9b7650, water: 0x13444c },
  chapel: { floor: [0x7a6c92, 0x85779e, 0x6d6084], wall: 0x858aa0, trim: 0xc4cbc9, rubble: 0x7d5a3e, around: 'sea', ground: 0x434b55, water: 0x0c2f3e },
  mine: { floor: [0x6a6c7c, 0x747687, 0x60626f], wall: 0x5f7290, trim: 0xcfe0e2, rubble: 0x6a5842, around: 'land', ground: 0x3f4654, water: 0x0a2c3b },
  tower: { floor: [0xa89070, 0xb39b7a, 0x998366], wall: 0xb0412f, trim: 0xe6e3d8, rubble: 0x6f665c, around: 'sea', ground: 0x4a4b4c, water: 0x0b3040 },
  ebb: { floor: [0xb8956a, 0xc3a074, 0xab8a62], wall: 0x4d5560, trim: 0xe4ece6, rubble: 0x6e4c33, around: 'land', ground: 0x75674c, water: 0x145a68 },
  rig: { floor: [0x66777f, 0x6f8189, 0x5e6e76, 0x7d776c], wall: 0x4f8088, trim: 0xe0b045, rubble: 0x7d6a55, around: 'sea', ground: 0x4a4b4c, water: 0x0d3a48 },
  // On board of the Petrel.
  deck: { floor: [0xb58a58, 0xbf9461, 0xa97f50], wall: 0xece2cb, trim: 0xb23a2c, rubble: 0x9b7448, around: 'sea', ground: 0x3b4a4c, water: 0x0e3f50 },
  // Red and white, so that nobody runs into her.
  lightship: { floor: [0x7f8f8a, 0x8a9a94, 0x74847f], wall: 0xc8402f, trim: 0xf0ead8, rubble: 0x9b7448, around: 'sea', ground: 0x3b4a4c, water: 0x0d3848 },
  // The same iron while the sea is away.
  stage: { floor: [0x66777f, 0x6f8189, 0x5e6e76, 0x7d776c], wall: 0x4f8088, trim: 0xe0b045, rubble: 0x7d6a55, around: 'land', ground: 0x75674c, water: 0x0d3a48 },
};

/** Built of iron: what the company put up. */
export const isIron = (theme: Theme): boolean => theme === 'rig' || theme === 'stage' || theme === 'lightship';
/** Something that swims: no posts in the water, no rocks near it, and a hull under the edge. */
export const isShip = (theme: Theme): boolean => theme === 'deck' || theme === 'lightship';
/** A floor with more blue in it than red. */
export const isBlue = (floor: readonly number[]): boolean => floor.filter((color) => (color & 255) > color >> 16).length * 2 > floor.length;
