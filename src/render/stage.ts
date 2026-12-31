import { ACESFilmicToneMapping, Color, DirectionalLight, FogExp2, HemisphereLight, PCFShadowMap, PerspectiveCamera, Plane, Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three';
import type { Cell } from '../core/grid';
import { finer } from '../size';
import { shared } from './materials';
import type { Hour } from './themes';

export type Quality = 'low' | 'medium' | 'high';
const RATIO: Record<Quality, number> = { low: 1, medium: 1.6, high: 2.2 };

/** Part of the screen that is free for the board, in pixels. */
export interface Free {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** On a phone that lies there is little height, and the board gets all of it. */
  low?: boolean;
}

/** The part of the world that has to be seen: some rows of a board, counted from the far end. */
export interface Frame {
  w: number;
  h: number;
  rows: number;
}

/** Where the camera is: over which point, how far away, turned how far (1 = the board lies on its side), and how the picture is shifted. */
interface Shot {
  x: number;
  z: number;
  distance: number;
  angle: number;
  left: number;
  top: number;
}

/** How long the camera takes to a new place, in seconds. */
const TRAVEL = 1.1;

/** A part of the board seen from close by, for some seconds, in which the camera comes nearer still. */
export interface Close {
  cells: readonly Cell[];
  /** Where it all ends, and where the camera goes. */
  goal: Cell;
  /** How much of the height of the screen can be seen. */
  share: number;
  seconds: number;
}

/** How steeply the camera looks down. The figures are drawn for this. */
export const PITCH = 1.02;
/** On a phone that lies it looks down more steeply: rows are farther apart, and whoever stands in front hides less of the one behind. */
const STEEP = 1.18;
/** How wide the camera sees, in degrees. From farther away through a longer lens the near edge of the board is hardly wider than the far one, and all cells can be larger. */
const LENS = 26;
const LONG = 16;
const FOG = 0.012;
/** What decides there which way the board lies: the room it had when the title was above it and the orders took this much. */
const USED = { left: 8, top: 88, right: 338, bottom: 8 };

export class Stage {
  readonly scene = new Scene();
  private readonly haze = new FogExp2(0x07151b, FOG);
  readonly camera = new PerspectiveCamera(LENS, 1, 0.5, 80);
  readonly renderer: WebGLRenderer;
  private readonly moon = new DirectionalLight(0x9fc4dd, 1.25);
  private readonly sky = new HemisphereLight();
  private readonly aim = new Vector3();
  private moonlight = 1.25;
  private shot: Shot = { x: 3, z: 4, distance: 20, angle: 0, left: 0, top: 0 };
  /** The camera is on its way from one place to another. */
  private way: { from: Shot; to: Shot; since: number; seconds: number } | null = null;
  private close: Close | null = null;
  private readonly focus = new Vector3();
  private zoom = 0;
  private zoomGoal = 0;
  private board: Frame = { w: 7, h: 9, rows: 9 };
  size = { w: 1, h: 1 };
  /** Where there is more room across, the board lies on its side. */
  sideways = false;
  /** How steeply the camera looks down on this screen. */
  pitch = PITCH;
  shake = 0;
  /** How far the picture is tilted, and how far it is going to be: a ship lies in the water. Positive is down on the right side of the board. */
  private lean = 0;
  leans = 0;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.renderer = new WebGLRenderer({ canvas, antialias: quality !== 'low', stencil: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.quality = quality;
    this.dawn = false;
    this.scene.fog = this.haze;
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

  /** Another hour than the usual night, for a place that has its own. */
  set hour(hour: Hour | null) {
    this.dawn = false;
    if (!hour) return;
    this.scene.background = new Color(hour.far);
    // As bright as at night, whatever the colour: the paint has only a few tones, and lamps have to stand out from them.
    const most = ({ r, g, b }: Color): number => Math.max(r, g, b);
    const [sky, moon] = [most(this.sky.color), most(this.moon.color)];
    this.sky.color.set(hour.sky);
    this.sky.groundColor.set(hour.earth);
    this.sky.intensity *= sky / most(this.sky.color);
    this.moon.color.set(hour.moon);
    this.moonlight *= moon / most(this.moon.color);
    this.moon.intensity = this.moonlight;
    shared.uMist.value = hour.thick;
    shared.uMistColor.value.set(hour.mist);
  }

  private ratio = 1;

  /** As many pixels as the window has, up to a limit, however much the game is enlarged in it. */
  private paper(): void {
    const { w, h } = this.size;
    if (w > 1) this.renderer.setDrawingBufferSize(w, h, Math.min(window.devicePixelRatio, this.ratio) * finer());
  }

  set quality(quality: Quality) {
    this.ratio = RATIO[quality];
    this.paper();
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.moon.castShadow = quality !== 'low';
  }

  /**
   * Shows as much of the board as is needed, as large as possible. With `travel` the camera goes there, instead of being there at once.
   * With `known` this battle has already been seen on this screen.
   */
  fit(w: number, h: number, board: Frame, free: Free, { travel = false, known = false } = {}): void {
    this.size = { w, h };
    this.board = board;
    this.paper();
    const cx = (board.w - 1) / 2;
    const cz = (board.h - 1) / 2;
    this.moon.position.set(cx - 5, 12, cz - 5);
    this.moon.target.position.set(cx, 0, cz);
    const reach = Math.max(board.w, board.h) * 0.72 + 1;
    Object.assign(this.moon.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 30 });
    this.moon.shadow.camera.updateProjectionMatrix();
    this.camera.aspect = w / h;
    this.camera.clearViewOffset();
    this.lens();

    // Rows on top of each other are easier to read, so the board lies down only for clearly bigger cells. It never turns in the middle
    // of a battle: the way in one's head would be gone. So all its rows count here, or a battle that goes on after a break, with some of
    // them under water, would lie in another way than before.
    if (!known) {
      this.board = { ...board, rows: board.h };
      const room = free.low ? { left: USED.left, top: USED.top, right: w - USED.right, bottom: h - USED.bottom } : free;
      this.sideways = this.closest(room, 1) < this.closest(room, 0) * 0.87;
      this.board = board;
    }
    this.lens(free.low);
    const angle = this.sideways ? 1 : 0;
    const distance = this.closest(free, angle);
    this.ink(distance);
    const box = this.extent(distance, angle);
    // Shift the picture so that the board is in the middle of the free part.
    const to = { x: cx, z: (board.rows - 1) / 2, distance, angle, left: (box.left + box.right) / 2 - (free.left + free.right) / 2, top: (box.top + box.bottom) / 2 - (free.top + free.bottom) / 2 };
    const goes = travel || (known && this.way !== null);
    this.way = goes ? { from: this.shot, to, since: 0, seconds: TRAVEL } : null;
    if (!goes) this.shot = to;
    this.full = distance;
    if (this.close) this.approach(this.close);
    this.place(this.shot, 0, 0);
  }

  /** Where the camera stands and how it sees: on a lying phone steeper, and from farther away through a longer lens. */
  private lens(low = false): void {
    this.pitch = low ? STEEP : PITCH;
    shared.uStretch.value = 1 / Math.cos(this.pitch);
    this.camera.fov = low ? LONG : LENS;
    this.camera.updateProjectionMatrix();
    // As much mist lies on the board from farther away.
    this.haze.density = (FOG * this.camera.fov) / LENS;
  }

  /** About a thirtieth of a cell, so that small boards are not drowned in ink. */
  private ink(distance: number): void {
    const { w, h } = this.size;
    const cell = h / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * distance);
    const line = Math.min(2.6, Math.max(1.1, cell * 0.036));
    shared.uInk.value.set((line * 2) / w, (line * 2) / h);
  }

  /** From how far away the whole board is seen. */
  private full = 20;

  /** Goes close, or back to where the next fit puts it. A phone that is turned meanwhile stays close. */
  near(close: Close | null): void {
    this.close = close;
    this.way = null;
    if (close) this.approach(close);
  }

  private approach({ cells, goal, share, seconds }: Close): void {
    const { w, h } = this.size;
    const { sideways, board } = this;
    const middle = (key: 'x' | 'y'): number => (Math.min(...cells.map((cell) => cell[key])) + Math.max(...cells.map((cell) => cell[key]))) / 2;
    const long = (key: 'x' | 'y'): number => Math.max(...cells.map((cell) => cell[key])) - Math.min(...cells.map((cell) => cell[key]));
    const [across, deep] = sideways ? [long('y'), long('x')] : [long('x'), long('y')];
    const open = 2 * Math.tan((this.camera.fov * Math.PI) / 360);
    // Room for whole figures, and for what flies about.
    const distance = Math.min(this.full, Math.max((across + 3.4) / (open * (w / h)), (deep * Math.sin(this.pitch) + 2.2) / (open * share)));
    // What lies outside the board is not what this is about.
    const inside = (value: number, size: number): number => Math.min(size - 1.5, Math.max(0.5, value));
    const over = (x: number, z: number, far: number): Shot => ({ x: inside(x, board.w), z: inside(z, board.h), distance: far, angle: sideways ? 1 : 0, left: 0, top: 0 });
    // People stand on the ground, so the middle of the picture is a little above it.
    const [x, z] = [middle('x') + (sideways ? 0.35 : 0), middle('y') - (sideways ? 0 : 0.35)];
    this.shot = over(x, z, distance * 1.04);
    this.way = { from: this.shot, to: over(x + (goal.x - x) * 0.3, z + (goal.y - z) * 0.3, distance * 0.9), since: 0, seconds };
    this.ink(distance);
  }

  /** How near the camera can come with all of the rows, heads in the last one included, in the free part. */
  private closest(free: Free, angle: number): number {
    let near = 6;
    let far = 70 * (LENS / this.camera.fov);
    for (let i = 0; i < 20; i++) {
      const distance = (near + far) / 2;
      const { width, height } = this.extent(distance, angle);
      if (width > free.right - free.left || height > free.bottom - free.top) near = distance;
      else far = distance;
    }
    return far;
  }

  private extent(distance: number, angle: number): { left: number; right: number; top: number; bottom: number; width: number; height: number } {
    const { w, rows } = this.board;
    this.stand({ x: (w - 1) / 2, z: (rows - 1) / 2, distance, angle }, 0, 0);
    const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const x of [-0.5, w - 0.5]) {
      for (const z of [-0.5, rows - 0.5]) {
        // Room for whoever stands in the last row.
        for (const y of [0, 1.2]) {
          const p = new Vector3(x, y, z).project(this.camera);
          const px = (p.x * 0.5 + 0.5) * this.size.w;
          const py = (-p.y * 0.5 + 0.5) * this.size.h;
          // Nobody is as wide as a cell all the way up. On a lying phone each pixel across counts.
          if (y === 0 || this.pitch === PITCH) {
            box.left = Math.min(box.left, px);
            box.right = Math.max(box.right, px);
          }
          box.top = Math.min(box.top, py);
          box.bottom = Math.max(box.bottom, py);
        }
      }
    }
    return { ...box, width: box.right - box.left, height: box.bottom - box.top };
  }

  /** The camera stands somewhere and looks at the board. */
  private stand({ x, z, distance, angle }: Omit<Shot, 'left' | 'top'>, dx: number, dy: number): void {
    this.aim.set(x, 0, z);
    this.aim.lerp(this.focus, this.zoom * 0.1);
    const flat = Math.cos(this.pitch) * distance;
    const turn = (angle * Math.PI) / 2;
    this.camera.position.set(this.aim.x - Math.sin(turn) * flat + dx, Math.sin(this.pitch) * distance + dy, this.aim.z + Math.cos(turn) * flat);
    this.camera.lookAt(this.aim.x + dx, dy, this.aim.z);
    // Places on the screen are asked for also while nothing is drawn.
    this.camera.updateMatrixWorld();
  }

  private place(shot: Shot, dx: number, dy: number): void {
    const { w, h } = this.size;
    this.camera.setViewOffset(w, h, shot.left, shot.top, w, h);
    this.camera.updateProjectionMatrix();
    this.stand({ ...shot, distance: shot.distance * (1 - this.zoom * 0.07) }, dx, dy);
    if (this.lean === 0) return;
    // Where the board lies on its side, its right side is far away or near.
    this.camera.rotateZ(this.lean * (1 - shot.angle));
    this.camera.rotateX(this.lean * shot.angle * 0.4);
    this.camera.updateMatrixWorld();
  }

  /** The camera is still on its way. */
  get travels(): boolean {
    return this.way !== null;
  }

  /** How far figures turn around their feet to face the camera. */
  get front(): number {
    return (-this.shot.angle * Math.PI) / 2;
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
    this.lean += (this.leans - this.lean) * Math.min(1, dt * 4);
    if (Math.abs(this.lean) < 0.0004 && this.leans === 0) this.lean = 0;
    const time = shared.uTime.value;
    const shake = this.shake;
    if (this.way) {
      const { from, to, seconds } = this.way;
      this.way.since += dt / seconds;
      const k = Math.min(1, this.way.since);
      const share = k * k * (3 - 2 * k);
      const between = (key: keyof Shot): number => from[key] + (to[key] - from[key]) * share;
      this.shot = { x: between('x'), z: between('z'), distance: between('distance'), angle: between('angle'), left: between('left'), top: between('top') };
      if (k >= 1) this.way = null;
    }
    this.place(this.shot, Math.sin(time * 71) * shake * 0.5, Math.cos(time * 59) * shake * 0.5);
    if (seen) this.renderer.render(this.scene, this.camera);
  }

  toScreen(point: Vector3): { x: number; y: number } {
    const p = point.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.size.w, y: (-p.y * 0.5 + 0.5) * this.size.h };
  }

  /** The place on the screen above the feet of a figure. Figures are drawings that face the camera, so it is straight above. */
  over(at: Vector3, high: number, near: number): { x: number; y: number } {
    const p = new Vector3(at.x + Math.sin(this.front) * near, at.y, at.z + Math.cos(this.front) * near).applyMatrix4(this.camera.matrixWorldInverse);
    p.y += high * Math.cos(PITCH);
    p.applyMatrix4(this.camera.projectionMatrix);
    return { x: (p.x * 0.5 + 0.5) * this.size.w, y: (-p.y * 0.5 + 0.5) * this.size.h };
  }

  /** How high above the ground the place is that is seen where a figure is drawn so high. Figures do not get shorter when one looks from higher up. */
  aloft(high: number): number {
    return (high * Math.cos(PITCH)) / Math.cos(this.pitch);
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
