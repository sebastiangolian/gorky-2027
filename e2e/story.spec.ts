import { expect, test, type Page } from '@playwright/test';
import { dayNumber } from '../src/game/recap';
import { STORY } from '../src/game/missions';
import { open, veteran, watch } from './helpers';

/** A game in which everything before that mission has been won, last visited so many days ago. */
const until = (id: string, days?: number) => veteran({
  stars: Object.fromEntries(STORY.slice(0, STORY.findIndex((mission) => mission.id === id)).map((mission) => [mission.id, 2])),
  crew: Object.fromEntries(['mara', 'rook', 'juno', 'hessel', 'edda'].map((kind) => [kind, { hp: 5, upgrades: [] }])),
  home: ['rug', 'chair', 'cat'],
  ...(days === undefined ? {} : { visited: dayNumber() - days }),
});
const visited = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('saltlight')!).campaign.visited as number);

test('at sea the camp is aboard the Petrel, and what was bought came along', async ({ page }) => {
  const errors = watch(page);
  await open(page, until('cargo'));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.getByRole('button', { name: /^Juno stays at the wheel\. Hessel comes with you\./ })).toBeVisible();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await expect(page.getByRole('heading', { name: 'Petrel' })).toBeVisible();
  await expect(page.locator('.scene .porthole')).toHaveCount(1);
  await page.getByRole('button', { name: 'Juno' }).tap();
  await expect(page.locator('.health')).toContainText('stays at the wheel next');
  await page.getByRole('button', { name: /^The cabin, 3 of 6/ }).tap();
  await expect(page.getByRole('heading', { name: 'The cabin' })).toBeVisible();
  await expect(page.locator('.shelf')).toContainText('Everything from the boat house came along.');
  await expect(page.locator('.thing')).toHaveCount(6);
  expect(errors).toEqual([]);
});

test('after two weeks away the story is told once before the chart, and again from the notes', async ({ page }) => {
  const errors = watch(page);
  await open(page, until('cargo', 20));
  // Looking at the cover is not reading it: the old day is kept.
  expect(await visited(page)).toBe(dayNumber() - 20);
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.getByRole('heading', { name: 'What happened so far' })).toBeVisible();
  await expect(page.locator('.log p')).toHaveCount(2);
  await expect(page.locator('.log')).toContainText('make for the bow');
  await expect(page.locator('.recap button')).toHaveCount(1);
  await page.getByRole('button', { name: 'Go on' }).tap();
  await expect(page.getByRole('heading', { name: 'Homeward' })).toBeVisible();
  expect(await visited(page)).toBe(dayNumber());
  await page.getByRole('button', { name: 'Title' }).tap();
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.getByRole('heading', { name: 'Homeward' })).toBeVisible();
  await page.getByRole('button', { name: 'Notes' }).tap();
  await page.getByRole('button', { name: 'What happened so far' }).tap();
  await expect(page.locator('.log')).toContainText('make for the bow');
  await page.getByRole('button', { name: 'Back', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a game that never wrote down a day says nothing the first time', async ({ page }) => {
  await open(page, until('cargo'));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await expect(page.getByRole('heading', { name: 'Homeward' })).toBeVisible();
  expect(await visited(page)).toBe(dayNumber());
});

test('when the story is over, Edda has a letter by the fire', async ({ page }) => {
  const errors = watch(page);
  await open(page, veteran({ stars: Object.fromEntries(STORY.map(({ id }) => [id, 2])), crew: until('wake').crew }));
  await page.getByRole('button', { name: /^Continue/ }).tap();
  await page.getByRole('button', { name: /^Camp/ }).tap();
  await expect(page.locator('.scene .porthole')).toHaveCount(0);
  await page.getByRole('button', { name: /^By the fire/ }).tap();
  await expect(page.locator('.say .text')).toContainText('A letter from the company.');
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.getByRole('button', { name: /^By the fire/ })).toBeDisabled();
  expect(errors).toEqual([]);
});
