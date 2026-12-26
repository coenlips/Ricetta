// Nieuw menu: datum van vandaag en aantal personen staan grijs tot je zelf kiest.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { openApp } = require('./helpers');
const SHOTS = process.env.SHOTS;   // map voor schermafbeeldingen, buiten de repo

const saved = page => page.evaluate(async () => (await DB.all()).find(x => x.type === 'menu'));
const color = (page, sel) => page.locator(sel).evaluate(e => getComputedStyle(e).color);

const flow = async (page, name) => {
  const errors = await openApp(page, { recipes: 2 });
  const start = async () => { await page.evaluate(() => Menus.create('anders')); await expect(page.locator('#msPers')).toBeVisible(); };
  await start();
  const ph = page.locator('.ms-date i'), pers = page.locator('#msPers');
  await expect(ph).toBeVisible();
  await expect(ph).toHaveText(await page.evaluate(() => new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' })));
  await expect(page.locator('#msDate')).toHaveValue('');
  await expect(pers).toHaveText('4');
  expect((await page.locator('.ms-box').boundingBox()).height).toBeLessThan(95);   // het vak wordt niet hoger door het voorbeeld
  const grey = await color(page, '#msPers');
  expect(grey).toBe(await color(page, '.ms-date i'));
  expect(grey).not.toBe(await color(page, '#msPlus'));
  if (SHOTS) for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme }); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, `nieuw-${name}-${colorScheme}.png`) });
  }
  await page.emulateMedia({ colorScheme: 'light' });
  // een tik naast de knoppen verandert niets
  await page.locator('.ms-box > span').first().click();
  await expect(pers).toHaveText('4');
  await expect(pers).toHaveClass('unset');
  // een ander soort menu kiezen: blijft grijs
  await page.click('[data-kind=etentje]');
  await expect(pers).toHaveClass('unset');
  // tik op de 4: gekozen
  await pers.click();
  await expect(pers).toHaveText('4');
  await expect(pers).not.toHaveClass('unset');
  expect(await color(page, '#msPers')).toBe(await color(page, '#msPlus'));
  // datum kiezen en weer wissen
  await page.fill('#msDate', '2027-01-09');
  await expect(ph).toBeHidden();
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `nieuw-${name}-gekozen.png`) });
  await page.fill('#msDate', '');
  await page.locator('#msDate').blur();
  await expect(ph).toBeVisible();
  // bewaren zonder datum: geen datum van vandaag, wel het gekozen aantal, ook na opnieuw openen
  await page.click('#mkDone');
  await expect(page.locator('.mm-head h1')).toBeVisible();
  let m = await saved(page);
  expect(m.date).toBe(''); expect(m.persons).toBe(4); expect(m.personsAuto).toBeUndefined();
  await page.evaluate(id => { location.hash = `#/menu/${id}/bewerk`; }, m.id);
  await expect(pers).toBeVisible();
  await expect(pers).not.toHaveClass('unset');
  // plus vanaf de grijze 4 telt door en is ook kiezen
  await page.evaluate(async id => { await DB.remove(id); location.hash = '#/menus'; }, m.id);
  await expect(page.locator('.mm-side')).toBeVisible();
  await start();
  await page.click('#msPlus');
  await expect(pers).toHaveText('5');
  await expect(pers).not.toHaveClass('unset');
  // niets gekozen: het menu rekent gewoon met 4
  await page.click('#mkCancel');
  await expect(page.locator('.mm-side')).toBeVisible();
  await start();
  await page.click('#mkDone');
  await expect(page.locator('.mm-head p')).toContainText('4 personen');
  expect(errors).toEqual([]);
};

test('nieuw menu: datum en personen grijs tot je kiest (iPhone)', async ({ page }) => { await flow(page, 'iphone'); });
test.describe('iPad liggend', () => {
  test.use({ viewport: { width: 1180, height: 820 } });
  test('nieuw menu: datum en personen grijs tot je kiest', async ({ page }) => { await flow(page, 'ipad'); });
});

test('bestaand menu blijft zwart; nieuw menu vanuit een recept is grijs', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2, menu: true });
  await page.evaluate(() => { location.hash = '#/menu/__menu-t/bewerk'; });
  await expect(page.locator('#msPers')).toHaveText('4');
  await expect(page.locator('#msPers')).not.toHaveClass('unset');
  await page.evaluate(() => { location.hash = '#/'; });
  await expect(page.locator('#cards li').first()).toBeVisible();
  await page.evaluate(async () => Menus.openAddSheet({ ...(await DB.get('x0')), servings: 6 }));
  await page.click('#tmNew');
  await expect(page.locator('#msPers')).toHaveText('6');
  await expect(page.locator('#msPers')).toHaveClass('unset');
  await expect(page.locator('.ms-date i')).toBeVisible();
  await page.click('#msMin');
  await expect(page.locator('#msPers')).toHaveText('5');
  await expect(page.locator('#msPers')).not.toHaveClass('unset');
  expect(errors).toEqual([]);
});

test.describe('laptop en smal venster', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 340, height: 800 } });
  test('nieuw menu: past op 340 breed; een half getypte datum blijft te zien', async ({ page }) => {
    await openApp(page, { recipes: 1 });
    await page.evaluate(() => Menus.create('anders'));
    await expect(page.locator('#msPers')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(340);
    await expect(page.locator('.ms-date i')).toBeVisible();
    await page.locator('#msDate').click({ position: { x: 6, y: 15 } });
    await page.keyboard.type('09');
    await page.click('#msTitle');
    await expect(page.locator('.ms-date i')).toBeHidden();
  });
});
