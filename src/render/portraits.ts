import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { CREW, FOES, type CrewKind, type FoeKind, type Kind } from '../game/kinds';
import { drawn } from '../ui/drawn';
import { foeFigure } from './figures/foes';
import { shared } from './materials';

/** Small pictures of creatures, taken once from their own models. People are drawn by hand, see drawn.ts. */
const taken = new Map<FoeKind, string>();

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
  for (const kind of Object.keys(FOES) as FoeKind[]) {
    const figure = foeFigure(kind);
    figure.pose({ time: 1, walk: 0, stride: 0, action: 'idle', k: 0, tense: 0 });
    figure.root.position.y = high;
    scene.add(figure.root);
    const middle = figure.height * 0.5;
    const far = figure.height * 2.5 + 0.9;
    camera.position.set(far * 0.34, high + middle + far * 0.4, far * 0.95);
    camera.lookAt(new Vector3(0, high + middle, 0));
    renderer.render(scene, camera);
    taken.set(kind, canvas.toDataURL('image/png'));
    scene.remove(figure.root);
    figure.skin.dispose();
    figure.ink.dispose();
  }
  renderer.dispose();
  renderer.forceContextLoss();
};

export const portrait = (kind: Kind): string => (kind in CREW ? drawn(kind as CrewKind, 'still', true) : taken.get(kind as FoeKind) ?? '');
