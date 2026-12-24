/** Takes the pictures for the README from the running game: npm run dev, then node scripts/pictures.mjs [address] */
import { chromium } from '@playwright/test';

const address = process.argv[2] ?? 'http://localhost:5173';
const crew = Object.fromEntries(['mara', 'rook', 'juno', 'hessel'].map((kind) => [kind, { hp: 6, upgrades: [] }]));
const stars = { landfall: 3, road: 2, infirmary: 3, boilers: 1, toll: 2, raking: 3 };
const campaign = { difficulty: 'steady', salvage: 6, watch: 0, stars, crew };
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

const picture = async (name, prepare) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 1.6, hasTouch: true, isMobile: true });
  await context.addInitScript((saved) => localStorage.setItem('saltlight', JSON.stringify(saved)), { settings: {}, campaign });
  const page = await context.newPage();
  await page.goto(address);
  await page.waitForFunction(() => window.app);
  await prepare(page);
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `docs/pictures/${name}.jpg`, quality: 82, type: 'jpeg' });
  await context.close();
};

const start = async (page, id, turns) => {
  await page.evaluate(async (wanted) => {
    const { MISSIONS } = await import('/src/game/missions.ts');
    window.app.start(MISSIONS.find((mission) => mission.id === wanted));
  }, id);
  for (let i = 0; i < turns; i++) {
    await page.evaluate(() => window.app.play.send({ do: 'end' }));
    await page.waitForFunction(() => !window.app.play.busy);
  }
};

await Promise.all([
  picture('title', async () => undefined),
  picture('chart', (page) => page.getByRole('button', { name: /^Continue/ }).tap()),
  picture('battle', async (page) => {
    await start(page, 'choir', 1);
  }),
  picture('boss', (page) => start(page, 'lamp', 1)),
]);
await browser.close();
