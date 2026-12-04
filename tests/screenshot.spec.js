// Recept van screenshots: tekstherkenning in de app (Tesseract), drie screenshots die elkaar overlappen.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { openApp, noErrors } = require('./helpers');

test('drie overlappende screenshots van Allerhande worden één net recept', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(() => Importer.openSheet());
  await page.setInputFiles('#shotInput', [1, 2, 3].map(i => path.join(__dirname, `ah-screenshot-${i}.jpg`)));
  await page.waitForFunction(() => location.hash === '#/new' || /geen recept|lukte niet|niet worden geladen/.test(document.querySelector('#addMsg')?.textContent || ''), null, { timeout: 90_000 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => location.hash)).toBe('#/new');
  expect(await page.inputValue('textarea[name=title]')).toBe('Zuurkoolstamppot met spekjes, appel en walnoot');
  const ingr = (await page.inputValue('[name=ingredients]')).split('\n');
  expect(ingr).toHaveLength(9);
  expect(ingr[0]).toBe('1 kg kruimige aardappelen');
  expect(ingr).toContain('1 rode ui');
  const steps = (await page.evaluate(() => document.querySelector('#stepsEd').innerText)).split('\n').filter(Boolean);
  expect(steps).toHaveLength(5);
  expect(steps[0]).toMatch(/^Schil de aardappelen/);
  // de foto van het gerecht is uit de screenshot geknipt
  expect(await page.evaluate(() => document.querySelector('#photoPreview img')?.src || '')).toMatch(/^data:image\//);
  noErrors(errors);
});
