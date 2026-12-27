/** Draws the app icons from public/icon.svg. Run after changing it: node scripts/icons.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('public/icon.svg', 'utf8');
const browser = await chromium.launch();
// Android cuts its own shape out of the middle, so there the lamp moves down into it.
const lower = svg.replace('<g stroke', '<g transform="translate(0 44)" stroke');
for (const [name, size, picture] of [['180', 180, svg], ['192', 192, svg], ['512', 512, svg], ['maskable-512', 512, lower]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${picture}`);
  writeFileSync(`public/icon-${name}.png`, await page.screenshot());
}
await browser.close();
