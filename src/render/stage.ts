import { ACESFilmicToneMapping, Color, DirectionalLight, FogExp2, HemisphereLight, PCFShadowMap, PerspectiveCamera, Plane, Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three';
import type { Cell } from '../core/grid';
import { shared } from './materials';

export type Quality = 'low' | 'medium' | 'high';
const RATIO: Record<Quality, number> = { low: 1, medium: 1.6, high: 2.2 };

/** Part of the screen that is free for the board, in pixels. */
export interface Free {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const PITCH = 1.02;

export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(26, 1, 0.5, 80);
  readonly renderer: WebGLRenderer;
  private readonly moon = new DirectionalLight(0x9fc4dd, 1.25);
  private readonly aim = new Vector3();
  private distance = 20;
  private readonly focus = new Vector3();
  private zoom = 0;
  private zoomGoal = 0;
  private board = { w: 7, h: 9 };
  private size = { w: 1, h: 1 };
  /** On a wide screen the board lies on its side. */
  sideways = false;
  shake = 0;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.renderer = new WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.quality = quality;
    this.scene.background = new Color(0x050d12);
    this.scene.fog = new FogExp2(0x07151b, 0.012);
    this.scene.add(new HemisphereLight(0x5f8ea3, 0x141c22, 1.15), this.moon, this.moon.target);
    this.moon.shadow.mapSize.set(1024, 1024);
    this.moon.shadow.bias = -0.0015;
    this.moon.shadow.normalBias = 0.03;
    this.renderer.shadowMap.type = PCFShadowMap;
  }

  set quality(quality: Quality) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, RATIO[quality]));
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.moon.castShadow = quality !== 'low';
    if (this.size.w > 1) this.renderer.setSize(this.size.w, this.size.h, false);
  }

  fit(w: number, h: number, board: { w: number; h: number }, free: Free): void {
    this.size = { w, h };
    this.board = board;
    this.renderer.setSize(w, h, false);
    this.sideways = free.right - free.left > (free.bottom - free.top) * 1.15;
    const cx = (board.w - 1) / 2;
    const cz = (board.h - 1) / 2;
    this.moon.position.set(cx - 5, 12, cz - 5);
    this.moon.target.position.set(cx, 0, cz);
    const reach = Math.max(board.w, board.h) * 0.72 + 1;
    Object.assign(this.moon.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 30 });
    this.moon.shadow.camera.updateProjectionMatrix();
    this.camera.aspect = w / h;
    this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();

    // Move back until the whole board, with heads in the last row, fits into the free part.
    let near = 6;
    let far = 70;
    for (let i = 0; i < 24; i++) {
      this.distance = (near + far) / 2;
      const { width, height } = this.extent();
      if (width > free.right - free.left || height > free.bottom - free.top) near = this.distance;
      else far = this.distance;
    }
    this.distance = far;
    const box = this.extent();
    // Shift the picture so that the board is in the middle of the free part.
    this.camera.setViewOffset(w, h, (box.left + box.right) / 2 - (free.left + free.right) / 2, (box.top + box.bottom) / 2 - (free.top + free.bottom) / 2, w, h);
    this.camera.updateProjectionMatrix();
  }

  private extent(): { left: number; right: number; top: number; bottom: number; width: number; height: number } {
    this.place(this.distance, 0, 0);
    this.camera.updateMatrixWorld();
    const { w, h } = this.board;
    const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const x of [-0.5, w - 0.5]) {
      for (const z of [-0.5, h - 0.5]) {
        for (const y of [0, 0.75]) {
          const p = new Vector3(x, y, z).project(this.camera);
          const px = (p.x * 0.5 + 0.5) * this.size.w;
          const py = (-p.y * 0.5 + 0.5) * this.size.h;
          box.left = Math.min(box.left, px);
          box.right = Math.max(box.right, px);
          box.top = Math.min(box.top, py);
          box.bottom = Math.max(box.bottom, py);
        }
      }
    }
    return { ...box, width: box.right - box.left, height: box.bottom - box.top };
  }

  private place(distance: number, dx: number, dy: number): void {
    this.aim.set((this.board.w - 1) / 2, 0, (this.board.h - 1) / 2);
    this.aim.lerp(this.focus, this.zoom * 0.45);
    const flat = Math.cos(PITCH) * distance;
    const x = this.sideways ? -flat : 0;
    const z = this.sideways ? 0 : flat;
    this.camera.position.set(this.aim.x + x + dx, Math.sin(PITCH) * distance + dy, this.aim.z + z);
    this.camera.lookAt(this.aim.x + dx, dy, this.aim.z);
  }

  /** Leans in on a place for a moment. */
  look(cell: Cell | null): void {
    this.zoomGoal = cell ? 1 : 0;
    if (cell) this.focus.set(cell.x, 0, cell.y);
  }

  update(dt: number): void {
    this.zoom += (this.zoomGoal - this.zoom) * Math.min(1, dt * 5);
    const time = shared.uTime.value;
    const shake = this.shake;
    this.place(this.distance * (1 - this.zoom * 0.13), Math.sin(time * 71) * shake * 0.5, Math.cos(time * 59) * shake * 0.5);
    this.renderer.render(this.scene, this.camera);
  }

  toScreen(point: Vector3): { x: number; y: number } {
    const p = point.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.size.w, y: (-p.y * 0.5 + 0.5) * this.size.h };
  }

  /** Pixels for one unit of length at the middle of the board. */
  get scale(): number {
    return (this.size.h / (2 * Math.tan((this.camera.fov * Math.PI) / 360))) * this.renderer.getPixelRatio();
  }

  pick(x: number, y: number): Cell | null {
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((x / this.size.w) * 2 - 1, -(y / this.size.h) * 2 + 1), this.camera);
    const hit = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    if (!hit) return null;
    const cell = { x: Math.round(hit.x), y: Math.round(hit.z) };
    return cell.x < 0 || cell.y < 0 || cell.x >= this.board.w || cell.y >= this.board.h ? null : cell;
  }
}
