import './style.css';
import './drawn.css';
import { App } from './app';
import { t } from './core/lang';
import { awaitOffer } from './install';
import { keepFresh } from './update';

awaitOffer();
const root = document.querySelector<HTMLElement>('#app')!;
try {
  // Tests and curious people look at the game through this.
  Object.assign(window, { app: new App(root) });
} catch (error) {
  // Nearly always a browser without WebGL. An empty page would explain nothing.
  console.warn(error);
  root.innerHTML = `<section class="page sorry"><h1>Saltlight</h1><p class="lead">${t('This browser cannot draw the island. The game needs WebGL 2: try a newer browser, or turn on graphics acceleration in the settings of this one.')}</p></section>`;
}

// The picture in index.html has done its work.
document.querySelector('#boot')?.remove();

// After the first visit the game works without a network.
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', () => void keepFresh().catch(() => undefined));
