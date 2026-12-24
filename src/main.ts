import './style.css';
import { App } from './app';

const app = new App(document.querySelector<HTMLElement>('#app')!);
// Tests and curious people look at the game through this.
Object.assign(window, { app });

// After the first visit the game works without a network.
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => undefined));
