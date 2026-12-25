export type Theme = 'pier' | 'town' | 'works' | 'chapel' | 'mine' | 'tower' | 'ebb' | 'rig' | 'stage';

interface Palette {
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
  pier: { floor: [0x8a6644, 0x956f4a, 0x7c5a3b], wall: 0x96582f, trim: 0xc9a25a, rubble: 0x5b4a3a, around: 'sea', ground: 0x3b4a4c, water: 0x0d3440 },
  town: { floor: [0x7b8580, 0x858f88, 0x707a77], wall: 0xa0533f, trim: 0xa9b8b2, rubble: 0x6b6d6a, around: 'land', ground: 0x566064, water: 0x0f3a42 },
  works: { floor: [0x93a3a0, 0x9dada8, 0x879694], wall: 0x85502f, trim: 0xb86a32, rubble: 0x9c8258, around: 'land', ground: 0x7e8b8e, water: 0x13444c },
  chapel: { floor: [0x686a86, 0x737595, 0x5d5f79], wall: 0x858aa0, trim: 0xc4cbc9, rubble: 0x6a5240, around: 'sea', ground: 0x434b55, water: 0x0c2f3e },
  mine: { floor: [0x4f5c74, 0x586780, 0x475369], wall: 0x5d6c86, trim: 0xcfe0e2, rubble: 0x6a5842, around: 'land', ground: 0x333a45, water: 0x0a2c3b },
  tower: { floor: [0x8f8468, 0x9b9073, 0x81775e], wall: 0xb0412f, trim: 0xe6e3d8, rubble: 0x6f665c, around: 'sea', ground: 0x4a4b4c, water: 0x0b3040 },
  ebb: { floor: [0xa38c63, 0xad966b, 0x99835c], wall: 0x4d5560, trim: 0xe4ece6, rubble: 0x6e4c33, around: 'land', ground: 0x75674c, water: 0x145a68 },
  rig: { floor: [0x66777f, 0x6f8189, 0x5e6e76], wall: 0xb8622f, trim: 0xe0b045, rubble: 0x7d6a55, around: 'sea', ground: 0x4a4b4c, water: 0x0d3a48 },
  // The same iron while the sea is away.
  stage: { floor: [0x66777f, 0x6f8189, 0x5e6e76], wall: 0xb8622f, trim: 0xe0b045, rubble: 0x7d6a55, around: 'land', ground: 0x75674c, water: 0x0d3a48 },
};

/** Built of iron: what the company put up. */
export const isIron = (theme: Theme): boolean => theme === 'rig' || theme === 'stage';
