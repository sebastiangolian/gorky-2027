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

/** How steeply the camera looks down. */
export const PITCH = 1.02;

export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(26, 1, 0.5, 80);
  readonly renderer: WebGLRenderer;
  private readonly moon = new DirectionalLight(0x9fc4dd, 1.25);
  private readonly sky = new HemisphereLight();
  private readonly aim = new Vector3();
  private moonlight = 1.25;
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
    this.dawn = false;
    this.scene.fog = new FogExp2(0x07151b, 0.012);
    this.scene.add(this.sky, this.moon, this.moon.target);
    this.moon.shadow.mapSize.set(1024, 1024);
    this.moon.shadow.bias = -0.0015;
    this.moon.shadow.normalBias = 0.03;
    this.renderer.shadowMap.type = PCFShadowMap;
  }

  /** Night for the story, first light once it is over. */
  set dawn(dawn: boolean) {
    this.scene.background = new Color(dawn ? 0x1d3440 : 0x050d12);
    this.sky.color.set(dawn ? 0xd9b9a0 : 0x5f8ea3);
    this.sky.groundColor.set(dawn ? 0x39434c : 0x141c22);
    this.sky.intensity = dawn ? 1.5 : 1.15;
    this.moon.color.set(dawn ? 0xffc79a : 0x9fc4dd);
    this.moonlight = dawn ? 1.9 : 1.25;
    this.moon.intensity = this.moonlight;
    shared.uMist.value = dawn ? 0.28 : 0.55;
    shared.uMistColor.value.set(dawn ? 0x7c8f93 : 0x29505c);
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

    this.sideways = true;
    const lying = this.closest(free);
    this.sideways = false;
    const upright = this.closest(free);
    // Rows on top of each other are easier to read, so the board lies down only for clearly bigger cells.
    this.sideways = lying < upright * 0.87;
    this.distance = this.sideways ? lying : upright;
    // About a thirtieth of a cell, so that small boards are not drowned in ink.
    const cell = h / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.distance);
    const line = Math.min(2.6, Math.max(1.1, cell * 0.036));
    shared.uInk.value.set((line * 2) / w, (line * 2) / h);
    const box = this.extent();
    // Shift the picture so that the board is in the middle of the free part.
    this.camera.setViewOffset(w, h, (box.left + box.right) / 2 - (free.left + free.right) / 2, (box.top + box.bottom) / 2 - (free.top + free.bottom) / 2, w, h);
    this.camera.updateProjectionMatrix();
  }

  /** How near the camera can come with the whole board, heads in the last row included, in the free part. */
  private closest(free: Free): number {
    let near = 6;
    let far = 70;
    for (let i = 0; i < 20; i++) {
      this.distance = (near + far) / 2;
      const { width, height } = this.extent();
      if (width > free.right - free.left || height > free.bottom - free.top) near = this.distance;
      else far = this.distance;
    }
    return far;
  }

  private extent(): { left: number; right: number; top: number; bottom: number; width: number; height: number } {
    this.place(this.distance, 0, 0);
    this.camera.updateMatrixWorld();
    const { w, h } = this.board;
    const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const x of [-0.5, w - 0.5]) {
      for (const z of [-0.5, h - 0.5]) {
        // Room for whoever stands in the last row, and for the numbers over them.
        for (const y of [0, 1.2]) {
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
    this.aim.lerp(this.focus, this.zoom * 0.1);
    const flat = Math.cos(PITCH) * distance;
    const x = this.sideways ? -flat : 0;
    const z = this.sideways ? 0 : flat;
    this.camera.position.set(this.aim.x + x + dx, Math.sin(PITCH) * distance + dy, this.aim.z + z);
    this.camera.lookAt(this.aim.x + dx, dy, this.aim.z);
    // Places on the screen are asked for also while nothing is drawn.
    this.camera.updateMatrixWorld();
  }

  /** 0 to 1: how much a distant flash adds to the moonlight. */
  set lightning(value: number) {
    this.moon.intensity = this.moonlight * (1 + value * 1.6);
  }

  /** Leans in on a place for a moment. */
  look(cell: Cell | null): void {
    this.zoomGoal = cell ? 1 : 0;
    if (cell) this.focus.set(cell.x, 0, cell.y);
  }

  /** Nothing is drawn while something else covers the whole screen. */
  update(dt: number, seen = true): void {
    // Leaning in takes its time, but nobody waits for the way back.
    this.zoom += (this.zoomGoal - this.zoom) * Math.min(1, dt * (this.zoomGoal ? 5 : 11));
    const time = shared.uTime.value;
    const shake = this.shake;
    this.place(this.distance * (1 - this.zoom * 0.07), Math.sin(time * 71) * shake * 0.5, Math.cos(time * 59) * shake * 0.5);
    if (seen) this.renderer.render(this.scene, this.camera);
  }

  toScreen(point: Vector3): { x: number; y: number } {
    const p = point.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.size.w, y: (-p.y * 0.5 + 0.5) * this.size.h };
  }

  /** The place on the screen above the feet of a figure. Figures are drawings that face the camera, so it is straight above. */
  over(at: Vector3, high: number, near: number): { x: number; y: number } {
    const p = new Vector3(at.x - (this.sideways ? near : 0), at.y, at.z + (this.sideways ? 0 : near)).applyMatrix4(this.camera.matrixWorldInverse);
    p.y += high * Math.cos(PITCH);
    p.applyMatrix4(this.camera.projectionMatrix);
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
