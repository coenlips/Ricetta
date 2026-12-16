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

test('vier screenshots van Franse uiensoep, door elkaar gekozen, worden één net recept', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(() => Importer.openSheet());
  // 1 = ingrediënten, 2 = bereiding, 3 = einde bereiding (met tip), 4 = foto en titel
  await page.setInputFiles('#shotInput', [3, 1, 4, 2].map(i => path.join(__dirname, `ah-uiensoep-${i}.jpg`)));
  await page.waitForFunction(() => location.hash === '#/new' || /geen recept|lukte niet|niet worden geladen/.test(document.querySelector('#addMsg')?.textContent || ''), null, { timeout: 120_000 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => location.hash)).toBe('#/new');
  expect(await page.inputValue('textarea[name=title]')).toBe('Franse uiensoep');
  const ingr = (await page.inputValue('[name=ingredients]')).split('\n');
  expect(ingr).toEqual(['1 afbakstokbrood', '800 g middelgrote uien', '50 g ongezouten roomboter', '2 el tarwebloem',
    '2 rundvleesbouillontabletten', '1.25 l kokend water', '4 el cognac (Gall & Gall)', '4 takjes verse tijm', '150 g Zwitserse Gruyère']);
  const steps = (await page.evaluate(() => document.querySelector('#stepsEd').innerText)).split('\n').filter(Boolean);
  expect(steps).toHaveLength(5);
  expect(steps[0]).toMatch(/^Bak het stokbrood af/);
  expect(steps[4]).toBe('Schep de soep in kommen. Leg in elke kom 2 sneetjes stokbrood. Rasp de kaas en verdeel over de sneetjes. Zet ca. 5 min. in de oven tot de kaas gesmolten is.');
  expect(await page.inputValue('[name=notes]')).toMatch(/^Vegatip: Vervang de gruyère/);
  expect(await page.evaluate(() => document.querySelector('[name=servings]')?.value)).toBe('4');
  expect(await page.evaluate(() => document.querySelector('#photoPreview img')?.src || '')).toMatch(/^data:image\//);
  noErrors(errors);
});

test('tijdschriftpagina met twee kolommen (foto, kopjes, opsommingstekens, tip) wordt een net recept', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(() => Importer.openSheet());
  await page.setInputFiles('#shotInput', [path.join(__dirname, 'tijdschrift-appeltaart.png')]);
  await page.waitForFunction(() => location.hash === '#/new' || /geen recept|lukte niet|niet worden geladen/.test(document.querySelector('#addMsg')?.textContent || ''), null, { timeout: 90_000 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => location.hash)).toBe('#/new');
  expect(await page.inputValue('textarea[name=title]')).toMatch(/^Oma Els.? appeltaart$/);
  const ingr = (await page.inputValue('[name=ingredients]')).split('\n');
  expect(ingr).toHaveLength(12);
  expect(ingr[11]).toBe('@ Springvorm van 24 cm');
  expect(ingr[0]).toBe('250 g roomboter');
  expect(ingr).toContain('2 eieren');
  expect(ingr).toContain('Snufje zout');
  expect(ingr[10]).toBe('3 theelepels kaneel');
  const steps = (await page.evaluate(() => document.querySelector('#stepsEd').innerText)).split('\n').filter(Boolean);
  expect(steps).toHaveLength(8);
  expect(steps[0]).toMatch(/^Doe de roomboter/);
  expect(steps[7]).toMatch(/aansnijdt\.$/);
  const notes = await page.inputValue('[name=notes]');
  expect(notes).not.toMatch(/Benodigdheden/);
  expect(notes).toMatch(/Tip van dokter Tamara: Misschien gaat de taart niet op/);
  expect(await page.evaluate(() => document.querySelector('[name=servings]')?.value)).toBe('10');
  expect(await page.evaluate(() => document.querySelector('#photoPreview img')?.src || '')).toMatch(/^data:image\//);
  noErrors(errors);
});
