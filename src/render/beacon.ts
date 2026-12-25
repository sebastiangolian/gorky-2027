import { f, l, s } from '../ui/drawn';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial } from 'three';
import { glowSprite, release } from './board';
import { COARSE, Puppet } from './figures/puppet';

/** One turn of the great lamp, as everybody on the island knows. */
export const TURN_SECONDS = 11;

const TOWER =
  s('M-104 -2L-84 -196H84L104 -2Q0 30 -104 -2z', '#f3ead6', 5) + f('M30 -196H84L104 -2Q70 9 40 12z', '#c9bda2') + s('M-98 -62L-92 -120Q0 -98 92 -120L98 -62Q0 -36 -98 -62z', '#c4402e', 4.4) + f('M36 -110Q66 -113 92 -120L98 -62Q70 -53 42 -50z', '#8f2a20')
  + s('M-18 14V-24Q0 -44 18 -24V14Q0 17 -18 14z', '#5b4027', 4) + s('M-118 -196Q0 -176 118 -196V-214Q0 -196 -118 -214z', '#4b5963', 4.6) + l('M-112 -214V-246M-70 -207V-240M-26 -204V-237M26 -204V-237M70 -207V-240M112 -214V-246', 5) + l('M-116 -246Q0 -226 116 -246', 5)
  + s('M-68 -236L-74 -346H74L68 -236Q0 -222 -68 -236z', '#ffd45e', 4.6) + f('M-40 -232L-44 -346H44L40 -232Q0 -226 -40 -232z', '#ffeb9e') + '<ellipse cx="0" cy="-290" rx="24" ry="38" fill="#fffdf0" stroke="#17121a" stroke-width="3.6"/>' + l('M-22 -306Q0 -298 22 -306M-24 -290Q0 -282 24 -290M-22 -274Q0 -266 22 -274', 2.4, '#d9a441') + l('M-40 -232L-44 -346M40 -232L44 -346', 5)
  + s('M-92 -342Q0 -318 92 -342C84 -392 46 -424 0 -428C-46 -424 -84 -392 -92 -342z', '#c4402e', 5) + f('M0 -428C46 -424 84 -392 92 -342Q66 -335 42 -333C54 -380 34 -412 0 -428z', '#8f2a20') + l('M-46 -332C-44 -376 -28 -408 0 -428M0 -330V-428', 3) + f('M-76 -350C-68 -386 -46 -406 -24 -414C-44 -394 -56 -374 -60 -346z', '#ec7a5c')
  + s('M-14 -424Q0 -432 14 -424L10 -440H-10z', '#e0b04a', 4) + '<circle cx="0" cy="-448" r="11" fill="#e0b04a" stroke="#17121a" stroke-width="4"/>';

/** The great lamp, burning again. Stands behind the menus once the story is over. */
export class Beacon {
  readonly root = new Group();
  private readonly head = new Group();
  private readonly tower = new Puppet('beacon', () => ({ tower: { box: [-150, -470, 300, 480], draw: TOWER } }), 1.55, 0.95, 0, COARSE);

  constructor(x: number, z: number) {
    this.tower.put('tower', 0, 0);
    this.tower.show();
    const lamp = glowSprite(0xffd890, 2.2, 0.8);
    lamp.position.set(0, 2.5, 0.3);
    lamp.renderOrder = 3;
    this.root.add(this.tower.root, lamp, this.head);
    this.head.position.y = 2.1;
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
    release(this.root);
  }
}
