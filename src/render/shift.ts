import { Group, Vector3 } from 'three';
import type { Battle } from '../game/state';
import { salted } from '../ui/drawn';
import { MEN, shiftMan } from '../ui/shift';
import { Puppet, type Parts } from './figures/puppet';

/** The men of the night shift at their long table behind the board. While the stove burns, one after another wakes up. */

/** How far behind the first row the middle of the table is, and how long it is. */
export const TABLE = { away: 2.1, long: 5.6, high: 0.3 } as const;

/** Those who sit behind the table look at us, the others at them. */
const SEATS = [
  ...[-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4].map((x) => ({ x, back: false })),
  ...[-1.95, -0.65, 0.65, 1.95].map((x) => ({ x, back: true })),
];
/** Not in a row: warmth does not know the seating plan. The one at the end is the last. */
const ORDER = [3, 8, 1, 5, 9, 2, 4, 7, 0, 10, 6];

/** How many are awake: two more every turn, everybody at the end, and nobody without the stove. */
export const awake = ({ turn, result }: Pick<Battle, 'turn' | 'result'>): number =>
  result === 'won' ? SEATS.length : result === 'lost' ? 0 : Math.min(SEATS.length - 1, Math.max(0, turn - 1) * 2);

const parts = (who: number) => (): Parts => {
  const man = MEN[who]!;
  const box: [number, number, number, number] = [-60, -166, 136, 172];
  const [asleep, up, back] = [shiftMan(man, 'asleep'), shiftMan(man, 'awake'), shiftMan(man, 'back')];
  return { salt: { box, draw: salted(asleep) }, up: { box, draw: up }, saltBack: { box, draw: salted(back) }, upBack: { box, draw: back } };
};

export class NightShift {
  readonly root = new Group();
  private readonly men: { puppet: Puppet; back: boolean; up: boolean }[];
  private count: number | null = null;

  constructor(battle: Battle) {
    const middle = (battle.w - 1) / 2;
    this.men = SEATS.map(({ x, back }, i) => {
      const who = (i * 3 + 1) % MEN.length;
      const puppet = new Puppet(`shift-${who}`, parts(who), 1.05, 0.2, 0, undefined, 1.8);
      puppet.root.position.set(middle + x, back ? -0.12 : 0.12, -TABLE.away + (back ? 0.42 : -0.42));
      this.root.add(puppet.root);
      return { puppet, back, up: false };
    });
  }

  /** Says where somebody has just woken up. */
  set(battle: Battle): Vector3[] {
    const count = awake(battle);
    const first = this.count === null;
    if (count === this.count) return [];
    this.count = count;
    const woken: Vector3[] = [];
    ORDER.forEach((seat, i) => {
      const man = this.men[seat]!;
      const up = i < count;
      if (up && !man.up && !first) woken.push(man.puppet.root.position.clone().setY(0.6));
      man.up = up;
    });
    return woken;
  }

  update(time: number, front: number): void {
    this.men.forEach(({ puppet, back, up }, i) => {
      puppet.root.rotation.y = front;
      // Whoever is awake breathes and looks around a little.
      puppet.put(`${up ? 'up' : 'salt'}${back ? 'Back' : ''}`, 0, up ? Math.sin(time * 2.2 + i) * 1.6 : 0, up ? Math.sin(time * 0.9 + i * 2) * 0.03 : 0);
      puppet.show();
    });
  }

  dispose(): void {
    for (const { puppet } of this.men) puppet.dispose();
  }
}
