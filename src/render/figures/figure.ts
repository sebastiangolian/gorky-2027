import type { Group, Material } from 'three';
import type { AttackId } from '../../game/attacks';
import type { SurfaceUniforms } from '../materials';

export type Action = 'idle' | 'strike' | 'shoot' | 'throw' | 'raise' | 'hurt' | 'burst' | 'spin';

/** What a creature shows: nothing in particular, that it is about to strike, that it has been hit. */
export const FACES = ['still', 'mean', 'hurt'] as const;
export type Face = (typeof FACES)[number];

export interface Mood {
  time: number;
  /** 0 standing, 1 walking. */
  walk: number;
  /** Distance walked, which drives the legs. */
  stride: number;
  action: Action;
  /** 0 to 1 through the action. */
  k: number;
  /** What the action is done with. */
  using?: AttackId | undefined;
  /** Of creatures. The crew know by themselves. */
  face?: Face;
  /** A creature about to attack is restless. */
  tense: number;
  /** Something is caught in its works. */
  stuck?: boolean;
  /** 0 to 1: looks up at the player. */
  look?: number;
  /** Which way it is turned, seen from the camera: 0 to the player, a quarter turn to the right. */
  turn?: number;
  /** 0 to 1: people sink to their knees and fall over, creatures break into pieces. */
  fall?: number;
  /** 0 to 1: how much of it is under water. */
  sunk?: number;
}

export interface Figure {
  root: Group;
  skin: Material & { own: SurfaceUniforms };
  height: number;
  /** Above hats and masks, where a label does not cover the face. */
  top: number;
  pose: (mood: Mood) => void;
  /** How far in front of the middle of its place it stands. */
  near: number;
  /** Half as wide as it stands on the ground, in cells. */
  wide: number;
  /** Where its face is, in cells from the feet as one sees it, and how large. From behind it has no width. */
  gaze: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  /** Is something of the drawing there, that far to the right of its feet and above them, in cells? Nothing as long as nobody knows. */
  on: (x: number, y: number) => boolean | null;
  /** Shows it through whoever stands in front of it, 0 to 1. */
  peek: (clear: number) => void;
  /** A pale edge where it covers somebody. */
  edge: (on: boolean) => void;
  /** Where the hand with the tool is when seen from behind: 1 on the right, -1 on the left. */
  hand: () => number;
  /** Frees what is not shared with others of its kind. */
  free: () => void;
}

/** Fast out, slow back: the shape of a blow. */
export const blow = (k: number): number => (k < 0.28 ? -Math.sin((k / 0.28) * Math.PI * 0.5) * 0.35 : k < 0.45 ? -0.35 + ((k - 0.28) / 0.17) * 1.35 : Math.cos(((k - 0.45) / 0.55) * Math.PI * 0.5));
export const bump = (k: number): number => Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
/** Once around: 0 to 1, between winding up and standing still again. */
export const spun = (k: number): number => {
  const now = Math.min(1, Math.max(0, (k - 0.22) / 0.6));
  return now * now * (3 - 2 * now);
};
