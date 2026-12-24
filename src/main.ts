import './style.css';
import { CREW_KINDS } from './game/kinds';
import { createBattle, recruit } from './game/setup';
import { Play } from './play';
import { shared } from './render/materials';
import { takePortraits } from './render/portraits';
import { Stage } from './render/stage';

const app = document.querySelector<HTMLElement>('#app')!;
const canvas = document.createElement('canvas');
canvas.setAttribute('aria-label', 'The board');
app.append(canvas);
takePortraits();
const stage = new Stage(canvas, 'high');
const battle = createBattle({ map: ['~s.w.~.', '..L..o.', '.##.d..', '.%..,,k', '..^.,,.', '.......', '.$...l.', '......#', '.MRJH..'], goal: { kind: 'clear' } }, CREW_KINDS.map(recruit), 5);
const play = new Play(stage, app, {
  battle, theme: 'pier', goalText: 'Clear the pier', rewinds: 1, sound: () => undefined, onPause: () => undefined, onEnd: () => undefined,
});
const fit = (): void => play.resize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', fit);
canvas.addEventListener('pointerup', (event) => play.tap(event.clientX, event.clientY));
window.addEventListener('keydown', (event) => play.key(event.key));
fit();
let last = performance.now();
const frame = (now: number): void => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  shared.uTime.value += dt;
  play.update(dt);
  stage.shake = play.view.still ? 0 : play.view.effects.shake;
  stage.update(dt);
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
Object.assign(window, { play });
