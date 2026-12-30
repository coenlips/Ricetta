// Het venster Recept toevoegen: één knop naast het adresveld, daaronder een rij knoppen zoals in het deelmenu.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

async function open(page) {
  const errors = await openApp(page, { recipes: 1 });
  await page.click('#addBtn');
  await expect(page.locator('.sheet-backdrop.open .add-sheet')).toBeVisible();
  await page.waitForTimeout(300);
  return errors;
}
const opacity = page => page.locator('#fetchBtn').evaluate(b => +getComputedStyle(b).opacity);

test('Toevoegen is lichtrood tot er een link staat; leeg tikken zet alleen de cursor in het veld', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#fetchBtn')).toHaveText('Toevoegen');
  await expect(page.locator('.add-sheet [name=url]')).toHaveAttribute('placeholder', 'Plak hier de link');
  expect(await opacity(page)).toBeLessThan(0.6);
  await page.click('#fetchBtn');
  await expect(page.locator('.add-sheet [name=url]')).toBeFocused();
  await expect(page.locator('#addMsg')).toBeHidden();
  await page.fill('.add-sheet [name=url]', 'https://voorbeeld.nl/recept');
  expect(await opacity(page)).toBe(1);
  await page.fill('.add-sheet [name=url]', '');
  expect(await opacity(page)).toBeLessThan(0.6);
  noErrors(errors);
});

test('knoppen staan links, met rechts plaats voor een vijfde', async ({ page }) => {
  await open(page);
  await expect(page.locator('#addOpts .share-lb')).toHaveText(['Kies screenshot', 'Plak screenshot', 'Plak tekst', 'Zelf invullen']);
  const { left, right, laatste, breed } = await page.evaluate(() => {
    const o = document.querySelector('#addOpts').getBoundingClientRect(), b = [...document.querySelectorAll('#addOpts .share-opt')].map(x => x.getBoundingClientRect());
    return { left: b[0].left - o.left, right: o.right, laatste: b[3].right, breed: b[0].width };
  });
  expect(left).toBeLessThan(2);
  expect(right - laatste).toBeGreaterThanOrEqual(breed);
});

test('Plak tekst opent en sluit het tekstvak, en de tekst blijft staan', async ({ page }) => {
  await open(page);
  await expect(page.locator('#partText')).toBeHidden();
  await page.click('#showText');
  await expect(page.locator('#pasteText')).toBeFocused();
  await expect(page.locator('#showText')).toHaveAttribute('aria-expanded', 'true');
  await page.fill('#pasteText', 'Pasta');
  await page.click('#showText');
  await expect(page.locator('#partText')).toBeHidden();
  await page.click('#showText');
  await expect(page.locator('#pasteText')).toHaveValue('Pasta');
});

test('sluiten: omlaag trekken, en Zelf invullen gaat naar het invulscherm', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const el = document.querySelector('.add-sheet h3');
    const t = y => new Touch({ identifier: 1, target: el, clientX: 150, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(300)], bubbles: true, cancelable: true }));
    for (const y of [340, 420, 520]) el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(y)], bubbles: true, cancelable: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true }));
  });
  await expect(page.locator('.add-sheet')).toHaveCount(0);
  await page.click('#addBtn');
  await page.waitForTimeout(300);
  await page.click('#manualBtn');
  await expect(page).toHaveURL(/#\/new$/);
  await expect(page.locator('.add-sheet')).toHaveCount(0);
});

test('een adres zonder https:// mag ook met de knop Toevoegen', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { window.__acties = []; Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: true } }); Sync.call = async (a, b) => { __acties.push([a, b?.url]); throw new Error('Geen verbinding'); }; });
  await page.fill('.add-sheet [name=url]', 'voorbeeld.nl/recept');
  await page.click('#fetchBtn');
  await expect(page.locator('#addMsg')).toContainText('Geen verbinding');
  expect((await page.evaluate(() => __acties)).some(([, url]) => url === 'https://voorbeeld.nl/recept')).toBe(true);
});
