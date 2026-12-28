import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { open, veteran } from './helpers';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

/** The worker is there, and looks after this page. */
const looked = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller);

for (const [locale, words] of [['en-GB', 'Tactical'], ['pl-PL', 'Taktyczny']] as const) {
  test.describe(locale, () => {
    test.use({ locale });
    test('the browser finds nothing that stands in the way of installing', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'only Chromium can be asked');
      await open(page);
      await looked(page);
      const client = await page.context().newCDPSession(page);
      const { data, errors } = await client.send('Page.getAppManifest');
      expect(errors).toEqual([]);
      const manifest = JSON.parse(data!) as { description: string; icons: { src: string; sizes: string }[]; screenshots: { src: string; sizes: string }[] };
      expect(manifest.description).toContain(words);
      // A picture of another size than it says is not used.
      for (const { src, sizes } of [...manifest.icons, ...manifest.screenshots]) {
        expect(await page.evaluate(async (url) => {
          const image = new Image();
          image.src = url;
          await image.decode();
          return `${image.naturalWidth}x${image.naturalHeight}`;
        }, src), src).toBe(sizes);
      }
      const { installabilityErrors } = await client.send('Page.getInstallabilityErrors');
      // Every page of a test is a private one.
      expect(installabilityErrors.map(({ errorId }) => errorId).filter((id) => id !== 'in-incognito')).toEqual([]);
    });
  });
}

test('when the browser can install the game, a button asks for it once', async ({ page }) => {
  await open(page);
  const button = page.getByRole('button', { name: 'Install' });
  await expect(button).toBeHidden();
  await page.evaluate(() => {
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => void (document.title += ' asked') });
    window.dispatchEvent(offer);
  });
  await expect(button).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: /^Install the game/ }).tap();
  await expect(page).toHaveTitle('Saltlight asked');
  await expect(button).toBeHidden();
  await page.getByRole('button', { name: 'Back', exact: true }).tap();
  await expect(button).toBeHidden();
});

test.describe('an iPhone', () => {
  test.use({ userAgent: IPHONE, locale: 'pl-PL', viewport: { width: 320, height: 568 } });
  test('tells how it is done by hand, and how the game comes along', async ({ page }) => {
    await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }';
      document.head.append(style);
    }));
    await open(page, veteran());
    const room = () => page.evaluate(() => {
      const one = document.querySelector('.page')!;
      return [one.scrollWidth - one.clientWidth, one.scrollHeight - one.clientHeight];
    });
    expect(await room()).toEqual([0, 0]);
    await page.getByRole('button', { name: 'Zainstaluj' }).tap();
    await expect(page.locator('.install li')).toHaveCount(3);
    expect((await room())[0]).toBe(0);
    await page.waitForTimeout(250);
    expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);
    await page.getByRole('button', { name: 'Przenieś grę' }).tap();
    await expect(page.getByRole('button', { name: /^Skopiuj kod/ })).toBeVisible();
    await page.getByRole('button', { name: 'Wstecz', exact: true }).tap();
    await page.getByRole('button', { name: 'Wstecz', exact: true }).tap();
    await expect(page.getByRole('button', { name: /^Graj dalej/ })).toBeVisible();
  });

  test('has room for every button of the title page when it lies on its side', async ({ page }) => {
    await page.setViewportSize({ width: 740, height: 360 });
    await open(page, veteran());
    expect(await page.evaluate(() => { const one = document.querySelector('.page')!; return one.scrollHeight - one.clientHeight; })).toBeLessThanOrEqual(1);
  });

  test('says nothing of it when the game was started from the home screen', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await open(page, veteran());
    await expect(page.getByRole('button', { name: 'Zainstaluj' })).toBeHidden();
    await expect(page.locator('.warn')).toHaveCount(0);
  });
});

/** As if a new version had been deployed, and its worker had taken over. */
const newer = (page: Page) => page.evaluate(async () => {
  const [name] = await caches.keys();
  await (await caches.open(name!)).put('./', new Response('<script src="./assets/index-newer.js"></script>', { headers: { 'content-type': 'text/html' } }));
  navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
  // The page looks at what is kept in its own time.
  await new Promise((done) => setTimeout(done, 1000));
});

test('a page that is open since the first visit takes a new version as well', async ({ page }) => {
  await open(page);
  await looked(page);
  await page.evaluate(() => Object.assign(window, { stayed: true }));
  await newer(page);
  await page.evaluate(() => window.app.title());
  await page.waitForFunction(() => window.app && !('stayed' in window), null, { timeout: 60_000 });
});

test('a reload for a new version does not lose a game that could not be saved', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await open(page);
  await looked(page);
  await page.reload();
  await looked(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  await page.getByRole('button', { name: /^Steady/ }).tap();
  await page.evaluate(() => window.app.title());
  await expect(page.getByRole('button', { name: /^Continue/ })).toBeVisible();
  await page.evaluate(() => Object.assign(window, { stayed: true }));
  await newer(page);
  await page.evaluate(() => window.app.title());
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => 'stayed' in window)).toBe(true);
  await expect(page.getByRole('button', { name: /^Continue/ })).toBeVisible();
});

test('a game that was open for days takes the new version on the title page, and only then', async ({ page }) => {
  await open(page);
  await looked(page);
  // Now the worker was there before the page.
  await page.reload();
  await looked(page);
  const settingsAndBack = async () => {
    await page.evaluate(() => Object.assign(window, { stayed: true }));
    await page.getByRole('button', { name: 'Settings' }).tap();
    await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => 'stayed' in window)).toBe(true);
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
  };
  // The same version again: nothing happens.
  await settingsAndBack();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => 'stayed' in window)).toBe(true);
  await page.evaluate(async () => {
    const [name] = await caches.keys();
    await (await caches.open(name!)).put('./', new Response('<script src="./assets/index-newer.js"></script>', { headers: { 'content-type': 'text/html' } }));
  });
  await settingsAndBack();
  await page.waitForFunction(() => !('stayed' in window));
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
});
