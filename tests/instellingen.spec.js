// Instellingen op de iPhone: geen tabbalk onderaan, wel een duidelijke weg terug.
const { test, expect } = require('@playwright/test');
const { openApp, scrollTo, hash, noErrors } = require('./helpers');

const go = async (page, h) => { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(400); };

test('Instellingen: tabbalk weg, ook in de onderdelen, en daarna weer terug', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await expect(page.locator('#tabbar')).toBeVisible();
  for (const h of ['#/settings', '#/settings/koken', '#/settings/koken/route', '#/settings/nieuw']) {
    await go(page, h);
    await expect(page.locator('#tabbar'), h).toBeHidden();
  }
  await go(page, '#/boodschappen');
  await expect(page.locator('#tabbar')).toBeVisible();
  noErrors(errors);
});

test('Instellingen: Terug brengt je stap voor stap naar het scherm waar je vandaan kwam', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await go(page, '#/boodschappen');
  await go(page, '#/settings');
  await page.locator('#stNav [data-g=koken]').tap(); await page.waitForTimeout(400);
  await page.locator('.crumb-st:visible').tap(); await page.waitForTimeout(400);
  expect(await hash(page)).toBe('#/settings');
  await expect(page.locator('.crumb-st:visible')).toHaveText('Terug');
  await page.locator('.crumb-st:visible').tap(); await page.waitForTimeout(400);
  expect(await hash(page)).toBe('#/boodschappen');
  await expect(page.locator('#tabbar')).toBeVisible();
  noErrors(errors);
});

test('Instellingen meteen geopend: Terug gaat naar je recepten', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await go(page, '#/settings');
  await page.reload(); await page.waitForSelector('.crumb-st:visible');
  await page.locator('.crumb-st:visible').tap(); await page.waitForTimeout(400);
  expect(await hash(page)).toBe('#/');
  noErrors(errors);
});

test('Instellingen: bovenbalk blijft staan bij scrollen', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await go(page, '#/settings/nieuw');
  await scrollTo(page, 400);
  await expect(page.locator('#settingsClose')).toBeInViewport();
  expect(await page.evaluate(() => document.body.classList.contains('tabs-hidden'))).toBe(false);
  noErrors(errors);
});

test('Instellingen vanuit een recept: Terug gaat naar dat recept, met de tabbalk weer onderaan', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await go(page, '#/r/x1');
  await page.locator('[data-acc]').tap();
  await page.locator('#accPop a[href="#/settings"]').tap(); await page.waitForTimeout(400);
  await expect(page.locator('#tabbar')).toBeHidden();
  await page.locator('.crumb-st:visible').tap(); await page.waitForTimeout(400);
  expect(await hash(page)).toBe('#/r/x1');
  await expect(page.locator('#tabbar')).toBeVisible();
  noErrors(errors);
});

test('Instellingen: nergens meer een kopje Binnenkort, ingelogd en uitgelogd', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  const view = page.locator('#view');
  const check = async () => {
    await expect(view.locator('.st-sec', { hasText: 'Binnenkort' })).toHaveCount(0);
    await expect(view.locator('.soon')).toHaveCount(0);
  };
  await go(page, '#/settings/delen');
  await expect(view).toContainText('Log eerst in om recepten met anderen te delen.');
  await check();
  await page.evaluate(() => {
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: true }, me: { recipes: 1 } });
    Sync.call = Sync.publicCall = async () => ({});
  });
  await go(page, '#/settings');
  await go(page, '#/settings/delen');
  await expect(view.locator('#delenCode')).toBeVisible();
  await check();
  await go(page, '#/settings/koken');
  await expect(view).toContainText('Voedingswaarde per portie');
  await check();
  noErrors(errors);
});

test('Instellingen in het Engels: de regel onder Shopping & cooking is vertaald', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await page.goto('/?lang=en#/settings');
  await expect(page.locator('#stNav [data-g=koken] small')).toHaveText('Supermarket route, courses, cooking timer');
});
