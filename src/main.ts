import './style.css';
import { shared } from './render/materials';
import { Stage } from './render/stage';
import { BattleView } from './render/view';
import { recruit, createBattle } from './game/setup';
import { CREW_KINDS } from './game/kinds';
import { run } from './game/battle';
import type { Theme } from './render/board';

const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = '<canvas aria-label="Saltlight"></canvas>';
const canvas = app.querySelector('canvas')!;
const query = new URLSearchParams(location.search);
const stage = new Stage(canvas, 'high');
const maps: Record<string, string[]> = {
  small: ['~s.w.~.', '..L..o.', '.##.d..', '.%..,,k', 'b.^.,,.', '..a..h.', '.$...l.', 'f.....#', '.MRJH..'],
  boss: ['~~~~~~~', '~.....~', '..T....', '.......', 'L.....L', '.......', '..C.U..', '.......', '.MRJH..'],
};
let battle = createBattle({ map: maps[query.get('map') ?? 'small']!, goal: { kind: 'clear' } }, CREW_KINDS.map(recruit), 5);
const view = new BattleView(stage, battle, (query.get('theme') ?? 'pier') as Theme, { sound: () => undefined, float: () => undefined, changed: () => undefined });
const fit = (): void => {
  const { innerWidth: w, innerHeight: h } = window;
  stage.fit(w, h, battle, { left: 6, top: 90, right: w - 6, bottom: h - 220 });
};
window.addEventListener('resize', fit);
fit();
let last = performance.now();
const frame = (now: number): void => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  shared.uTime.value += dt;
  view.update(dt);
  stage.update(dt);
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
Object.assign(window, {
  next: async () => {
    const { battle: after, events } = run(battle, { do: 'end' });
    battle = after;
    await view.play(events);
    view.show(battle);
  },
});
