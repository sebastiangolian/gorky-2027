import { Group, Mesh, type BufferGeometry, type Material, type Object3D } from 'three';
import { inked, inkSkin, surface, type SurfaceUniforms } from '../materials';
import { Shapes } from '../shapes';

export type Action = 'idle' | 'strike' | 'shoot' | 'throw' | 'raise' | 'hurt' | 'burst';

export interface Mood {
  time: number;
  /** 0 standing, 1 walking. */
  walk: number;
  /** Distance walked, which drives the legs. */
  stride: number;
  action: Action;
  /** 0 to 1 through the action. */
  k: number;
  /** A creature about to attack is restless. */
  tense: number;
  /** 0 to 1: looks up at the player. */
  look?: number;
  /** Which way it is turned, seen from the camera: 0 to the player, a quarter turn to the right. */
  turn?: number;
  /** 0 to 1: falls down. */
  fall?: number;
}

export interface Figure {
  root: Group;
  /** Moves inside the root: breathing, leaning, recoil. */
  body: Group;
  skin: Material & { own: SurfaceUniforms };
  height: number;
  /** Above hats and masks, where a label does not cover the face. */
  top: number;
  pose: (mood: Mood) => void;
  /** Made of drawings, which always face the camera. */
  flat?: boolean;
  /** Frees what is not shared with others of its kind. */
  free: () => void;
}

/** Shapes of every kind of figure, built once and shared by all figures of that kind. */
const built = new Map<string, BufferGeometry | null>();

/** Builds the parts of one figure, all with the same material. */
export class Rig {
  private parts = 0;

  readonly root = new Group();
  readonly body = new Group();
  readonly skin = surface();
  readonly ink = inkSkin(this.skin);

  /** The name says which figures may share shapes: the same name must always draw the same parts. */
  constructor(private readonly name: string) {
    this.root.add(this.body);
  }

  part(draw: (shapes: Shapes) => void, at: readonly [number, number, number] = [0, 0, 0], parent: Object3D = this.body, seed = 1): Group {
    const joint = new Group();
    joint.position.set(...at);
    const key = `${this.name}:${this.parts++}`;
    let geometry = built.get(key);
    if (geometry === undefined) {
      const shapes = new Shapes(seed);
      draw(shapes);
      geometry = shapes.empty ? null : shapes.build();
      built.set(key, geometry);
    }
    if (geometry) {
      const mesh = new Mesh(geometry, this.skin);
      mesh.castShadow = true;
      joint.add(inked(mesh, this.ink));
    }
    parent.add(joint);
    return joint;
  }

  done(height: number, pose: (mood: Mood) => void, top = height): Figure {
    return { root: this.root, body: this.body, skin: this.skin, height, top, pose, free: () => this.ink.dispose() };
  }
}

/** Fast out, slow back: the shape of a blow. */
export const blow = (k: number): number => (k < 0.28 ? -Math.sin((k / 0.28) * Math.PI * 0.5) * 0.35 : k < 0.45 ? -0.35 + ((k - 0.28) / 0.17) * 1.35 : Math.cos(((k - 0.45) / 0.55) * Math.PI * 0.5));
export const bump = (k: number): number => Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
