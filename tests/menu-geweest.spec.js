// Menu-overzicht: de groep 'Geweest' is standaard ingeklapt.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { openApp } = require('./helpers');
const SHOTS = process.env.SHOTS;   // map voor schermafbeeldingen, buiten de repo

const setup = async page => {
  const errors = await openApp(page, { recipes: 4, menu: true });
  await page.evaluate(async () => {
    const m = await DB.get('__menu-t');
    const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    await DB.put({ ...m, title: 'Straks', date: day(5) });
    await DB.put({ ...m, id: '__menu-nu', title: 'Vandaag', date: day(0) });
    await DB.put({ ...m, id: '__menu-oud', title: 'Vorige week', date: day(-7) });
    await DB.put({ ...m, id: '__menu-ouder', title: 'Vorige maand', date: day(-30) });
    await loadRecipes();
  });
  return errors;
};
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(400); };
const card = (page, id) => page.locator(`.mm-side [data-mid="${id}"]`);

const flow = async (page, name) => {
  const errors = await setup(page);
  await go(page, '#/menus');
  await expect(card(page, '__menu-t')).toBeVisible();
  await expect(card(page, '__menu-nu')).toBeVisible();   // vandaag is nog niet geweest
  await expect(page.locator('.mm-past > summary')).toBeVisible();
  await expect(card(page, '__menu-oud')).toBeHidden();
  await expect(card(page, '__menu-ouder')).toBeHidden();
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}-dicht.png`) });
  // openklappen, een oud menu bekijken en terug: de groep blijft open
  await page.click('.mm-past > summary');
  await expect(card(page, '__menu-oud')).toBeVisible();
  await page.waitForTimeout(300);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}-open.png`) });
  await card(page, '__menu-oud').click();
  await expect(page.locator('.mm-head h1')).toHaveText('Vorige week');
  await go(page, '#/menus');
  await expect(card(page, '__menu-oud')).toBeVisible();
  // weer dichtklappen kan ook
  await page.click('.mm-past > summary');
  await expect(card(page, '__menu-oud')).toBeHidden();
  // opnieuw starten: weer ingeklapt
  await page.click('.mm-past > summary');
  await page.goto('/'); await page.waitForSelector('#cards li');
  await go(page, '#/menus');
  await expect(card(page, '__menu-t')).toBeVisible();
  await expect(card(page, '__menu-oud')).toBeHidden();
  expect(errors).toEqual([]);
};

test('menu\'s die geweest zijn: standaard ingeklapt (compact)', async ({ page }) => { await flow(page, 'compact'); });

test('menu\'s die geweest zijn: standaard ingeklapt (ruim)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ricetta-menu-view', 'ruim'));
  await flow(page, 'ruim');
});

test.describe('iPad liggend', () => {
  test.use({ viewport: { width: 1180, height: 820 } });
  test('menu\'s die geweest zijn: standaard ingeklapt in de strook', async ({ page }) => { await flow(page, 'ipad'); });
});
