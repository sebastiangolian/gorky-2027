import { DataTexture, LinearFilter, RGBAFormat } from 'three';
import { between, type Cell } from '../core/grid';
import { cellOf, CRYSTAL_REACH, LAMP_REACH, shining, terrain } from '../game/board';
import type { Battle } from '../game/state';
import { shared } from './materials';

const FINE = 4;
const MARGIN = 3;

export interface Source extends Cell {
  /** Squared reach in cells, as in the rules. */
  reach: number;
  color: readonly [number, number, number];
}

export const sourcesOf = (b: Pick<Battle, 'props' | 'glows' | 'fire' | 'w'>): Source[] => [
  ...b.props.filter((prop) => prop.kind === 'lamp' && prop.lit).map(({ x, y }): Source => ({ x, y, reach: LAMP_REACH, color: [1, 0.62, 0.28] })),
  ...b.glows.map(({ x, y }): Source => ({ x, y, reach: 0.4, color: [0.5, 0.2, 0.17] })),
  ...b.fire.flatMap((turns, i): Source[] => (turns > 0 ? [{ x: i % b.w, y: Math.floor(i / b.w), reach: 1, color: [0.75, 0.3, 0.08] }] : [])),
];

/** The picture of all the light that stands still. Changes fade in. */
export class LightField {
  private readonly w: number;
  private readonly h: number;
  private readonly goal: Float32Array;
  private readonly now: Float32Array;
  private readonly bytes: Uint8Array;
  private readonly texture: DataTexture;
  private readonly clear: Float32Array;
  private readonly clearGoal: Float32Array;
  private settled = false;

  constructor(private battle: Battle) {
    this.w = (battle.w + MARGIN * 2) * FINE;
    this.h = (battle.h + MARGIN * 2) * FINE;
    this.goal = new Float32Array(this.w * this.h * 3);
    this.now = new Float32Array(this.goal.length);
    this.clear = new Float32Array(this.w * this.h).fill(1);
    this.clearGoal = new Float32Array(this.w * this.h).fill(1);
    this.bytes = new Uint8Array(this.w * this.h * 4);
    this.texture = new DataTexture(this.bytes, this.w, this.h, RGBAFormat);
    this.texture.magFilter = this.texture.minFilter = LinearFilter;
    shared.uField.value = this.texture;
    shared.uFieldAt.value.set(-MARGIN - 0.5, -MARGIN - 0.5, FINE / this.w, FINE / this.h);
    shared.uTexel.value = 1.5 / this.w;
  }

  /** `murks` are places where lamps and lanterns are of no use. */
  set(battle: Battle, murks: readonly Source[] = []): void {
    this.battle = battle;
    this.goal.fill(0);
    this.clearGoal.fill(1);
    for (const source of sourcesOf({ ...battle, glows: [], fire: [] })) this.shine(source);
    for (const i of shining(battle)) this.shine({ ...cellOf(battle, i), reach: CRYSTAL_REACH, color: [0.3, 0.62, 0.95] });
    for (const murk of murks) this.swallow(murk);
    // Flares, beams and fire burn there all the same.
    for (const source of sourcesOf({ ...battle, props: [] })) this.shine(source);
    this.settled = false;
  }

  private swallow({ x, y, reach }: Source): void {
    const radius = Math.sqrt(reach) + 0.45;
    for (let ty = 0; ty < this.h; ty++) {
      for (let tx = 0; tx < this.w; tx++) {
        const far = Math.hypot((tx + 0.5) / FINE - MARGIN - 0.5 - x, (ty + 0.5) / FINE - MARGIN - 0.5 - y);
        const left = Math.min(1, Math.max(0, (far - radius + 0.35) / 0.35));
        if (left >= 1) continue;
        const i = ty * this.w + tx;
        this.clearGoal[i] = Math.min(this.clearGoal[i]!, left);
        for (let c = 0; c < 3; c++) this.goal[i * 3 + c]! *= left;
      }
    }
  }

  private shine({ x, y, reach, color }: Source): void {
    const radius = Math.sqrt(reach) + 0.75;
    // Which whole cells the light gets to, so that walls throw shadows the way the rules say.
    const open = new Map<string, boolean>();
    const sees = (cx: number, cy: number): boolean => {
      const key = `${cx},${cy}`;
      let clear = open.get(key);
      if (clear === undefined) {
        const cell = { x: cx, y: cy };
        clear = between({ x, y }, cell).every((other) => terrain(this.battle, other) !== 'wall' || other.x < 0 || other.y < 0 || other.x >= this.battle.w || other.y >= this.battle.h);
        open.set(key, clear);
      }
      return clear;
    };
    const place = (value: number): number => (value + MARGIN + 0.5) * FINE - 0.5;
    const from = (value: number): number => Math.max(0, Math.floor(place(value - radius)));
    for (let ty = from(y); ty < Math.min(this.h, place(y + radius) + 1); ty++) {
      for (let tx = from(x); tx < Math.min(this.w, place(x + radius) + 1); tx++) {
        const wx = (tx + 0.5) / FINE - MARGIN - 0.5;
        const wy = (ty + 0.5) / FINE - MARGIN - 0.5;
        const far = Math.hypot(wx - x, wy - y) / radius;
        if (far >= 1 || !sees(Math.round(wx), Math.round(wy))) continue;
        const value = Math.min(1, (1 - far * far) * 1.25);
        const i = (ty * this.w + tx) * 3;
        for (let c = 0; c < 3; c++) this.goal[i + c] = Math.min(1.4, this.goal[i + c]! + color[c]! * value);
      }
    }
  }

  update(dt: number): void {
    if (this.settled) return;
    const speed = Math.min(1, dt * 7);
    let left = 0;
    for (let i = 0, o = 0; i < this.goal.length; i += 3, o += 4) {
      for (let c = 0; c < 3; c++) {
        const change = this.goal[i + c]! - this.now[i + c]!;
        left = Math.max(left, Math.abs(change));
        this.now[i + c]! += change * speed;
        this.bytes[o + c] = Math.min(255, this.now[i + c]! * 182);
      }
      const p = i / 3;
      const change = this.clearGoal[p]! - this.clear[p]!;
      left = Math.max(left, Math.abs(change));
      this.clear[p]! += change * speed;
      this.bytes[o + 3] = this.clear[p]! * 255;
    }
    this.texture.needsUpdate = true;
    this.settled = left < 0.004;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
