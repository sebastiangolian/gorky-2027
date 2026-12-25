/** Takes the pictures for the README from the running game: npm run dev, then node scripts/pictures.mjs [address] */
import { chromium } from '@playwright/test';

const address = process.argv[2] ?? 'http://localhost:5173';
const crew = Object.fromEntries(['mara', 'rook', 'juno', 'hessel', 'edda'].map((kind) => [kind, { hp: 6, upgrades: [] }]));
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
    const { ALL_MISSIONS } = await import('/src/game/missions.ts');
    window.app.start(ALL_MISSIONS.find((mission) => mission.id === wanted));
  }, id);
  for (let i = 0; i < turns; i++) {
    await page.evaluate(() => window.app.play.send({ do: 'end' }));
    await page.waitForFunction(() => !window.app.play.busy);
  }
};

await Promise.all([
  picture('film', async (page) => {
    await page.getByRole('button', { name: 'New game' }).tap();
    await page.getByRole('button', { name: /^Steady/ }).tap();
    // There is a game already, so it asks.
    await page.getByRole('button', { name: 'Start again' }).tap();
    await page.locator('.tell').tap();
    await page.locator('.tell').tap();
  }),
  picture('talk', async (page) => {
    await page.getByRole('button', { name: /^Continue/ }).tap();
    await page.getByRole('button', { name: /^(Go|Again)$/ }).tap();
    // The second line, so that both of them are there.
    await page.locator('.say').tap();
  }),
  picture('battle', async (page) => {
    await start(page, 'cottage', 1);
  }),
  picture('boss', (page) => start(page, 'nine', 1)),
  picture('guard', (page) => start(page, 'rope', 2)),
  picture('chart', async (page) => {
    await page.getByRole('button', { name: /^Continue/ }).tap();
  }),
]);

// The picture shown with a link to the game.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.addInitScript((saved) => localStorage.setItem('saltlight', JSON.stringify(saved)), { settings: {}, campaign });
  await page.goto(address);
  await page.waitForFunction(() => window.app);
  await start(page, 'lamp', 0);
  await page.waitForFunction(() => !window.app.play.busy);
  await page.addStyleTag({ content: '.hud{visibility:hidden}.name{position:fixed;left:56px;bottom:48px;z-index:9;font:600 104px/0.95 var(--serif);color:#fff3da;text-shadow:0 0 40px rgb(255 176 70/60%),0 3px 14px #000}.name small{display:block;margin-top:14px;font-size:31px;line-height:1.3;color:#dfe9e6}' });
  await page.evaluate(() => {
    const { innerWidth: w, innerHeight: h } = window;
    window.app.stage.fit(w, h, window.app.play.battle, { left: w * 0.42, top: 70, right: w + 40, bottom: h - 6 });
    document.body.insertAdjacentHTML('beforeend', '<div class="name">Saltlight<small>In the dark they are hard as stone.<br>Bring light.</small></div>');
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'public/share.jpg', type: 'jpeg', quality: 84 });
}
await browser.close();
