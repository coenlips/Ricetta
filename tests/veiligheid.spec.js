// Veiligheid: gegevens van buiten worden nooit als html getoond, en de Over-pagina's werken met hun Content-Security-Policy.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

test('emoji van een boodschappenlijstje wordt als tekst getoond, niet als html', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await page.evaluate(async () => {
    const x = '<img class="kwaad" src="x">';
    await DB.put({ id: Shopping.ID, name: 'Een', items: [{ id: 'a', name: 'melk', from: [], checked: false }], emoji: x });
    await DB.put({ id: Shopping.ID + '-b', type: 'shoplist', name: 'Twee', items: [], emoji: x, createdAt: 1 });
    location.hash = '#/boodschappen';
  });
  await expect(page.locator('.lt-emo')).toHaveText('<img class="kwaad" src="x">');
  expect(await page.locator('img.kwaad').count()).toBe(0);
});

test('emoji in de lijstjeskiezer en het lijstjesmenu ook als tekst', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  const html = await page.evaluate(async () => {
    const x = '<img class="kwaad" src="x">';
    await DB.put({ id: Shopping.ID, name: 'Een', items: [{ id: 'a', name: 'melk', from: [], checked: false }], emoji: x });
    await DB.put({ id: Shopping.ID + '-b', type: 'shoplist', name: 'Twee', items: [], emoji: x, createdAt: 1 });
    location.hash = '#/boodschappen';
    await new Promise(r => setTimeout(r, 600));
    document.querySelector('#shopName').closest('h2').click();
    document.querySelector('#shopLists, [aria-haspopup="menu"]')?.click();
    await new Promise(r => setTimeout(r, 300));
    return document.querySelectorAll('.lc-ic').length;
  });
  expect(await page.evaluate(() => Shopping.pickerHtml())).not.toContain('<img class="kwaad"');   // kiezer bij het toevoegen
  expect(html).toBeGreaterThan(0);   // het menu met lijstjes staat open
  expect(await page.locator('img.kwaad').count()).toBe(0);
});

test('foto-adres, personen en porties uit een aangepaste back-up worden nooit html', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  const out = await page.evaluate(async () => {
    const x = '"><img class="kwaad" src="x">';
    await DB.putMany([
      { id: 'k1', title: 'Kwaad', ingredients: '1 ei', steps: 'Kook', photo: x, servings: x, createdAt: 1 },
      { id: '__menu-k', type: 'menu', kind: 'anders', title: 'Kwaad menu', persons: x, courses: ['Hoofdgerecht'], dishes: [{ id: 'k1', course: 'Hoofdgerecht' }], createdAt: 1 },
    ]);
    await loadRecipes();
    const seen = [];
    for (const h of ['#/menus', '#/menu/__menu-k', '#/r/k1', '#/']) {
      location.hash = h; await new Promise(r => setTimeout(r, 500));
      seen.push([h, document.querySelectorAll('img.kwaad').length, document.querySelector('#view').textContent.includes('Kwaad')]);
    }
    openPeek(state.recipes.find(r => r.id === 'k1'), 'k1');
    await new Promise(r => setTimeout(r, 300));
    seen.push(['peek', document.querySelectorAll('img.kwaad').length, !!document.querySelector('.peek')]);
    document.querySelector('.peek').closest('.sheet').querySelector('[data-close]').click();
    location.hash = '#/menu/__menu-k'; await new Promise(r => setTimeout(r, 600));
    return seen;
  });
  // Boodschappen bij het menu: de teller is een gewoon getal en rekent door
  await page.click('#mkShop');
  await expect(page.locator('.shop-stepper').first()).toHaveText(/^−\s*4\s*\+$/);
  await page.locator('[data-plus]').first().click();
  await expect(page.locator('.shop-stepper').first()).toHaveText(/^−\s*5\s*\+$/);
  expect(await page.locator('img.kwaad').count()).toBe(0);
  for (const [waar, kwaad, getoond] of out) { expect(kwaad, waar).toBe(0); expect(getoond, waar).toBe(true); }
});

for (const [lang, url, locale, other] of [['nl', '/over/', 'nl-NL', 'en'], ['en', '/over/en/', 'en-GB', 'nl']]) {
  test.describe(`Over-pagina ${lang}`, () => {
    test.use({ locale });
    test('CSP blokkeert niets, taal wisselen en terug naar de app werken', async ({ page }) => {
      const bad = [];
      page.on('console', m => { if (/Content Security Policy/i.test(m.text())) bad.push(m.text()); });
      page.on('pageerror', e => bad.push(e.message));
      await page.goto(url + '?app=1');
      await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.lang)).toBe(lang);
      await expect(page.locator('#backApp')).toBeVisible();
      await expect(page.locator('#openApp')).toBeHidden();
      await page.click('a.lang');
      await expect(page.locator('html')).toHaveAttribute('lang', other);
      expect(await page.evaluate(() => localStorage.getItem('ricetta-lang'))).toBe(other);
      // wie de andere taal koos, wordt vanzelf doorgestuurd
      await page.goto(url);
      await expect(page.locator('html')).toHaveAttribute('lang', other);
      expect(bad).toEqual([]);
    });
  });
}
