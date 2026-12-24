import { expect, type Page } from '@playwright/test';
import type { Play } from '../src/play';

declare global {
  interface Window {
    play: Play;
  }
}

export const watch = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  return errors;
};

export const settled = (page: Page) => page.waitForFunction(() => window.play && !window.play.busy, null, { timeout: 60_000 });

/** A finger on the middle of a cell. */
export const tapCell = async (page: Page, x: number, y: number): Promise<void> => {
  const place = await page.evaluate(([cx, cy]) => window.play.screen({ x: cx!, y: cy! }), [x, y]);
  await page.touchscreen.tap(place.x, place.y);
  await settled(page);
};

export const units = (page: Page) => page.evaluate(() => window.play.battle.units.map(({ kind, side, x, y, hp }) => ({ kind, side, x, y, hp })));
export const unit = async (page: Page, kind: string) => {
  const found = (await units(page)).find((one) => one.kind === kind);
  expect(found, kind).toBeDefined();
  return found!;
};
