import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, LineSegments, ShaderMaterial } from 'three';
import { shared } from './materials';

export type Weather = 'calm' | 'rain' | 'storm';

const DROPS = 420;

/** Rain that the graphics card moves by itself, and now and then a soft flash far out at sea. */
export class WeatherView {
  readonly root = new Group();
  private readonly lines: LineSegments | null = null;
  private next = 6;
  private glow = 0;

  constructor(private readonly weather: Weather, w: number, h: number, private readonly thunder: () => void) {
    if (weather === 'calm') return;
    const place = new Float32Array(DROPS * 6);
    const end = new Float32Array(DROPS * 2);
    for (let i = 0; i < DROPS; i++) {
      const at = [Math.random() * (w + 8) - 4, Math.random() * 8, Math.random() * (h + 6) - 3];
      place.set([...at, ...at], i * 6);
      end.set([0, 1], i * 2);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(place, 3));
    geometry.setAttribute('end', new BufferAttribute(end, 1));
    this.lines = new LineSegments(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uTime: shared.uTime, uWind: { value: weather === 'storm' ? 0.34 : 0.12 } },
      vertexShader: /* glsl */ `
        attribute float end; uniform float uTime, uWind; varying float vA;
        void main() {
          float speed = 9.0 + fract(position.x * 7.3) * 4.0;
          float y = mod(position.y - uTime * speed, 8.0) + end * 0.42;
          vec3 p = vec3(position.x + (y - 4.0) * -uWind, y - 0.3, position.z);
          vA = end;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(0.55, 0.75, 0.82, 0.05 + 0.2 * vA); }',
    }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 6;
    this.root.add(this.lines);
  }

  /** Returns how bright the sky is right now, 0 on most frames. */
  update(dt: number, still: boolean): number {
    if (this.lines) this.lines.visible = !still;
    this.glow = Math.max(0, this.glow - dt * 1.4);
    if (this.weather !== 'storm') return 0;
    this.next -= dt;
    if (this.next <= 0) {
      this.next = 9 + Math.random() * 14;
      this.glow = 1;
      this.thunder();
    }
    // One slow swell of light. Never a flicker: that is unpleasant, and dangerous for some.
    return still ? 0 : Math.sin(this.glow * Math.PI) * 0.8;
  }

  dispose(): void {
    this.lines?.geometry.dispose();
    (this.lines?.material as ShaderMaterial | undefined)?.dispose();
  }
}
