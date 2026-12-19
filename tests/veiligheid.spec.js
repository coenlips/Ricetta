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
