import { settle } from './travel';

/** What Chrome and its relatives hand over when the game can be installed. It can be used once. */
interface Offer extends Event {
  prompt: () => Promise<unknown>;
}

let offer: Offer | null = null;

/** Started from its own icon, not in a tab. */
const installed = (): boolean =>
  window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** An iPad says it is a Mac, but no Mac has a screen to touch. */
const apple = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** On an iPhone nobody can be asked: the player has to do it by hand. Safari also forgets pages that were not opened for a week, unless they are on the home screen. */
export const byHand = (): boolean => apple() && !installed();

export const canInstall = (): boolean => byHand() || (offer !== null && !installed());

/** The browser makes up its mind when it likes, so a page that is already open gets its button later. */
const tell = (): void => {
  for (const button of document.querySelectorAll<HTMLElement>('[data-go=install]')) button.hidden = !canInstall();
};

export const install = (): void => {
  const asked = offer;
  offer = null;
  tell();
  void asked?.prompt().catch(() => undefined);
};

/** Has to listen before the page has loaded: the browser offers it only once. */
export const awaitOffer = (): void => {
  window.addEventListener('beforeinstallprompt', (event) => {
    // The game has a button of its own, and nothing should slide over the board.
    event.preventDefault();
    offer = event as Offer;
    tell();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    tell();
    settle();
  });
};
