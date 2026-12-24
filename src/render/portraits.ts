import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { CREW, FOES, type CrewKind, type Kind } from '../game/kinds';
import { crewFigure, type Expression } from './figures/crew';
import { foeFigure } from './figures/foes';
import { shared } from './materials';

/** Small pictures of people and creatures, taken once from their own models. */
const taken = new Map<string, string>();

export const takePortraits = (): void => {
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(192, 192, false);
  shared.uInk.value.set(0.026, 0.026);
  const camera = new PerspectiveCamera(24, 1, 0.1, 20);
  const scene = new Scene();
  const key = new DirectionalLight(0xffd9a0, 2.8);
  const rim = new DirectionalLight(0x6fc3e0, 2.2);
  // High above the ground, where there is no mist and no lamp.
  const high = 60;
  key.position.set(-2, high + 3, 3);
  rim.position.set(3, high + 1, -2);
  key.target.position.set(0, high, 0);
  rim.target.position.set(0, high, 0);
  scene.add(new HemisphereLight(new Color(0x9fc0cc), new Color(0x2a2a30), 1.5), key, rim, key.target, rim.target);
  const take = (kind: Kind, name: string, expression: Expression = 'still'): void => {
    const crew = kind in CREW;
    const figure = crew ? crewFigure(kind as CrewKind, expression) : foeFigure(kind as keyof typeof FOES);
    figure.pose({ time: 1, walk: 0, stride: 0, action: 'idle', k: 0, tense: 0 });
    figure.root.position.y = high;
    scene.add(figure.root);
    const middle = crew ? figure.height * 0.83 : figure.height * 0.5;
    const far = crew ? 1.95 : figure.height * 2.5 + 0.9;
    camera.position.set(far * 0.34, high + middle + far * (crew ? 0.12 : 0.4), far * 0.95);
    camera.lookAt(new Vector3(0, high + middle, 0));
    renderer.render(scene, camera);
    taken.set(name, canvas.toDataURL('image/png'));
    scene.remove(figure.root);
    figure.skin.dispose();
    figure.ink.dispose();
  };
  for (const kind of [...Object.keys(CREW), ...Object.keys(FOES)] as Kind[]) take(kind, kind);
  // Large ones for the conversations.
  renderer.setSize(360, 360, false);
  shared.uInk.value.set(0.021, 0.021);
  for (const kind of Object.keys(CREW) as CrewKind[]) for (const expression of ['still', 'blink', 'talk'] as const) take(kind, `${kind}-${expression}`, expression);
  renderer.dispose();
  renderer.forceContextLoss();
};

export const portrait = (kind: Kind): string => taken.get(kind) ?? '';

/** A large picture of somebody who is talking. */
export const speaker = (kind: CrewKind, expression: Expression): string => taken.get(`${kind}-${expression}`) ?? portrait(kind);
