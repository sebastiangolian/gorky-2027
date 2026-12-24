import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial } from 'three';
import { glowSprite } from './board';
import { surface } from './materials';
import { Shapes } from './shapes';

/** One turn of the great lamp, as everybody on the island knows. */
export const TURN_SECONDS = 11;

/** The great lamp, burning again. Stands behind the menus once the story is over. */
export class Beacon {
  readonly root = new Group();
  private readonly head = new Group();

  constructor(x: number, z: number) {
    const tower = new Shapes(21)
      .tube(0xe6e3d8, 0.62, 0.8, 0.9, 12, { at: [0, 0.45, 0] }).tube(0x8f3d33, 0.66, 0.7, 0.24, 12, { at: [0, 0.6, 0] })
      .tube(0x2c3438, 0.86, 0.86, 0.08, 12, { at: [0, 0.94, 0] }).tube(0x8f3d33, 0.12, 0.72, 0.42, 12, { at: [0, 1.86, 0] }).ball(0xc9973f, 0.1, 1, { at: [0, 2.12, 0] });
    for (let i = 0; i < 8; i++) tower.box(0x2c3438, 0.04, 0.7, 0.04, { at: [Math.cos((i * Math.PI) / 4) * 0.56, 1.3, Math.sin((i * Math.PI) / 4) * 0.56] });
    const mesh = new Mesh(tower.build(), surface());
    mesh.castShadow = true;
    const lamp = glowSprite(0xffd890, 2.6, 0.95);
    lamp.position.y = 1.3;
    this.root.add(mesh, lamp, this.head);
    this.head.position.y = 1.3;
    for (const turn of [0, Math.PI]) this.head.add(this.beam(turn));
    this.root.position.set(x, 0, z);
  }

  private beam(turn: number): Mesh {
    const long = 14;
    const wide = 2.6;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.12, 0, 0, 0.12, long, -0.6, wide, 0, 0, -0.12, long, -0.6, wide, long, -0.6, -wide]), 3));
    const mesh = new Mesh(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; void main() {
        float far = vP.x / ${long.toFixed(1)};
        float side = 1.0 - abs(vP.z) / mix(0.12, ${wide.toFixed(1)}, far);
        gl_FragColor = vec4(1.0, 0.86, 0.55, smoothstep(0.0, 0.7, side) * (1.0 - far) * 0.75);
      }`,
    }));
    mesh.rotation.y = turn;
    return mesh;
  }

  update(time: number): void {
    this.head.rotation.y = (time / TURN_SECONDS) * Math.PI * 2;
  }

  dispose(): void {
    this.root.traverse((child) => {
      if (child instanceof Mesh) child.geometry.dispose();
    });
  }
}
