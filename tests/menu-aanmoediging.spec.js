// Menu-overzicht: zonder komend menu staat er een aanmoediging met knop, boven 'Geweest'.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { openApp } = require('./helpers');
const SHOTS = process.env.SHOTS;   // map voor schermafbeeldingen, buiten de repo

const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(400); };
const setMenu = (page, days) => page.evaluate(async n => {
  const d = new Date(); d.setDate(d.getDate() + n);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await DB.put({ ...await DB.get('__menu-t'), date });
  await loadRecipes();
}, days);

const flow = async (page, name) => {
  const errors = await openApp(page, { recipes: 4, menu: true });
  const invite = page.locator('.mm-side .mm-invite');
  // wel een komend menu: geen aanmoediging
  await setMenu(page, 5);
  await go(page, '#/menus');
  await expect(page.locator('.mm-side [data-mid="__menu-t"]')).toBeVisible();
  await expect(invite).toHaveCount(0);
  // alleen een menu dat geweest is: tussen de soorten en 'Geweest'
  await go(page, '#/');
  await setMenu(page, -7);
  await go(page, '#/menus');
  await expect(invite).toContainText('Wat wordt je volgende menu?');
  if (SHOTS) for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme }); await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(SHOTS, `aanmoediging-${name}-${colorScheme}.png`) });
  }
  const box = await invite.boundingBox(), chips = await page.locator('.mm-new').boundingBox(), past = await page.locator('.mm-past').boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(chips.y + chips.height);
  expect(past.y).toBeGreaterThanOrEqual(box.y + box.height);
  // de knop begint een nieuw menu
  await invite.getByRole('button', { name: 'Menu maken' }).click();
  await expect(page).toHaveURL(/#\/menu\/[^/]+\/bewerk$/);
  expect(await page.evaluate(async () => (await DB.all()).filter(x => x.type === 'menu').length)).toBe(2);
  // nog helemaal geen menu's
  await go(page, '#/');
  await page.evaluate(async () => { for (const x of await DB.all()) if (x.type === 'menu') await DB.remove(x.id); await loadRecipes(); });
  await go(page, '#/menus');
  await expect(invite).toContainText('Maak je eerste menu');
  await expect(page.locator('.mm-past')).toHaveCount(0);
  expect(errors).toEqual([]);
};

test('zonder komend menu: aanmoediging met knop (iPhone)', async ({ page }) => { await flow(page, 'iphone'); });
test.describe('iPad liggend', () => {
  test.use({ viewport: { width: 1180, height: 820 } });
  test('zonder komend menu: aanmoediging met knop in de strook', async ({ page }) => { await flow(page, 'ipad'); });
});
