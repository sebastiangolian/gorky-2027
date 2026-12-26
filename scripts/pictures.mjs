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
  picture('cover', () => Promise.resolve()),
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
  picture('deck', (page) => start(page, 'cargo', 1)),
  picture('ship', async (page) => {
    await page.evaluate(() => window.app.screens.talk([['hessel', 'She has never been dark. There are three men on her, and one of them is afraid of it.', 'worried']], () => {}, undefined, { theme: 'lightship' }));
  }),
  picture('homeward', async (page) => {
    await page.evaluate(async () => {
      const { STORY } = await import('/src/game/missions.ts');
      window.app.campaign.stars = Object.fromEntries(STORY.slice(0, 21).map(({ id }, i) => [id, 1 + ((i * 7) % 3)]));
      window.app.chart();
    });
  }),
  picture('guard', (page) => start(page, 'rope', 2)),
  picture('chart', async (page) => {
    await page.getByRole('button', { name: /^Continue/ }).tap();
  }),
  picture('riddles', async (page) => {
    await page.evaluate(() => { window.app.campaign.stars = { ...window.app.campaign.stars, engine: 2, cottage: 3 }; window.app.riddles = ['sea', 'shoulder', 'bath', 'corner']; window.app.riddling(); });
  }),
  picture('riddle', (page) => page.evaluate(async () => {
    const { RIDDLES } = await import('/src/game/riddles.ts');
    window.app.riddle(RIDDLES.find(({ id }) => id === 'five'));
  })),
  picture('home', async (page) => {
    await page.evaluate(() => { Object.assign(window.app.campaign, { home: ['rug', 'lanterns', 'photo', 'chair', 'gramophone'], salvage: 11 }); window.app.home(); });
  }),
  picture('meeting', async (page) => {
    await page.evaluate(async () => {
      const { missionById } = await import('/src/game/missions.ts');
      const { goal, crew, theme, weather } = missionById('lamp');
      window.app.screens.meet(goal.foe, crew, { theme, weather }, () => {});
    });
  }),
  picture('film', async (page) => {
    await page.evaluate(() => window.app.screens.film('voices', () => {}));
    // Two of them are awake, the boy not yet.
    await page.waitForTimeout(700);
  }),
  picture('seabed', async (page) => {
    await page.evaluate(async () => {
      const { STORY } = await import('/src/game/missions.ts');
      const { campaign } = window.app;
      campaign.stars = Object.fromEntries(STORY.slice(0, 16).map(({ id }, i) => [id, 1 + ((i * 7) % 3)]));
      window.app.chart();
    });
  }),
]);

// The picture shown with a link to the game: the cover, with something in the water behind the crew.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(address);
  await page.waitForFunction(() => window.app);
  await page.evaluate(async () => {
    const { place } = await import('/src/ui/places.ts');
    document.body.innerHTML = `<style>.scene::after{display:none}.scene .cloud{animation:none}</style><div class="scene" style="position:fixed;inset:0">${place('cover', true, { crew: ['rook', 'mara', 'edda', 'juno', 'hessel'] })}</div>
      <div style="position:fixed;left:58px;bottom:36px;color:#fff3da;text-shadow:0 2px 14px #000,0 0 40px #000,0 0 6px #000">
      <b style="font:600 108px/1 var(--serif);letter-spacing:-.02em">Saltlight</b><br><span style="font:31px/1.3 var(--serif)">In the dark they are hard as stone.<br>Bring light.</span></div>`;
    const svg = document.querySelector('.scene svg');
    svg.setAttribute('viewBox', '-27 42 160 84');
    const beast = svg.querySelector('.lurking');
    beast.style.animation = 'none';
    for (const [name, value] of Object.entries({ x: 0, y: 59, width: 42, height: 42 })) beast.setAttribute(name, value);
  });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'public/share.jpg', quality: 86, type: 'jpeg' });
}

await browser.close();
