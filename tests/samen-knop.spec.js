// Menu's: de knop Samen plannen (agenda met twee mensen) staat in de bovenbalk, naast het accounticoon.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

const go = async (page, h) => { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(400); };

test('agenda met twee mensen: in de bovenbalk links van het account, alleen bij Menu\'s, en hij opent Samen plannen', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3, menu: true });
  await page.evaluate(() => { Object.defineProperty(Omgeving, 'can', { get: () => true }); });   // nagebootst, zonder server
  await go(page, '#/menus');
  const knop = page.locator('.topbar [data-spstart]');
  await expect(knop).toBeVisible();
  await expect(page.locator('#view .sp-topbtn')).toHaveCount(0);
  const [k, a, b] = [await knop.boundingBox(), await page.locator('.topbar .acc-btn').boundingBox(), await page.locator('.topbar').boundingBox()];
  expect(k.x + k.width).toBeLessThanOrEqual(a.x + 1);
  expect(a.x - k.x - k.width).toBeLessThan(16);
  expect(Math.abs(k.y + k.height / 2 - a.y - a.height / 2)).toBeLessThan(3);
  expect(a.x + a.width).toBeLessThanOrEqual(b.x + b.width);
  await page.evaluate(() => Plannen.refresh());   // bij binnenkomend nieuws wordt de knop opnieuw getekend
  await page.locator('[data-filter=diners]').click(); await page.waitForTimeout(300);
  await knop.click();
  await expect(page.locator('.sheet')).toContainText('Samen plannen');
  await page.locator('.sheet [data-close]').first().click();
  await go(page, '#/');
  await expect(page.locator('.topbar .sp-topbtn')).toHaveCount(0);
  noErrors(errors);
});

test('agenda met twee mensen op een smalle iPhone (320 breed): de knoppen blijven naast Ricetta, de bovenbalk krijgt geen tweede regel', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openApp(page, { recipes: 3, menu: true });
  await page.evaluate(() => { Object.defineProperty(Omgeving, 'can', { get: () => true }); });
  await go(page, '#/menus');
  const [k, t] = [await page.locator('.topbar [data-spstart]').boundingBox(), await page.locator('#title').boundingBox()];
  expect(k.y, 'de knop is onder de titel gezakt').toBeLessThan(t.y + t.height / 2);
});

test('agenda met twee mensen met een lopende kookwekker: bovenbalk op gewone iPhones één regel, daarna komt de weergaveknop terug', async ({ page }) => {
  await openApp(page, { recipes: 3, menu: true });
  await page.evaluate(() => { Object.defineProperty(Omgeving, 'can', { get: () => true }); });
  await go(page, '#/menus');
  const hoog = async () => (await page.locator('.topbar').boundingBox()).height;
  await expect(page.locator('#mmView')).toBeVisible();
  const zonder = await hoog();
  await page.evaluate(() => Timers.start(600, 'Pasta'));
  for (const width of [390, 393, 402, 430, 440]) {
    await page.setViewportSize({ width, height: 844 }); await page.waitForTimeout(150);
    await expect(page.locator('.topbar [data-spstart]')).toBeVisible();
    expect(await hoog(), `tweede regel op ${width} breed`).toBe(zonder);
  }
  await page.setViewportSize({ width: 375, height: 667 });
  await page.evaluate(() => Timers.start(5400, 'Brood')); await page.waitForTimeout(150);
  expect(await hoog(), 'derde regel met twee wekkers').toBeLessThan(zonder + 50);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { document.querySelector('.timer-tray').innerHTML = ''; });
  await expect(page.locator('#mmView')).toBeVisible();
});
