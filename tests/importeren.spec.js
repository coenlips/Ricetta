// Recept toevoegen: hele webpagina als tekst plakken (Allerhande) en een foto uit het klembord plakken.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { openApp, noErrors } = require('./helpers');

const AH = fs.readFileSync(path.join(__dirname, 'allerhande-voorbeeld.txt'), 'utf8');

test('hele Allerhande-pagina plakken geeft een net recept', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  const d = await page.evaluate(t => Importer.fromText(t), AH);
  expect(d.title).toBe('Zuurkoolstamppot met spekjes, appel en walnoot');
  expect(d.servings).toBe(4);
  expect(d.prepTime).toBe(30);
  expect(d.ingredients.split('\n')).toEqual(['1 kg kruimige aardappelen', '520 g zuurkool', '1 rode ui', '1 Jazz appel', '250 g gerookte spekreepjes',
    '2 tl gemalen kaneel', '2 el donkere basterdsuiker', '100 g ongebrande walnoten', '15 g ongezouten roomboter']);
  const steps = d.steps.split('\n');
  expect(steps).toHaveLength(5);
  expect(steps[0]).toMatch(/^Schil de aardappelen/);
  expect(d.steps).not.toMatch(/Algemeen|Wat vond je|Kies producten|Advertentie/);
  // via het plusmenu: in het bewerkscherm staan de velden goed ingevuld
  await page.evaluate(() => Importer.openSheet());
  await page.click('#showText');
  await page.fill('#pasteText', AH);
  await page.click('#textBtn');
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => location.hash)).toBe('#/new');
  expect(await page.inputValue('textarea[name=title]')).toBe('Zuurkoolstamppot met spekjes, appel en walnoot');
  noErrors(errors);
});

test('eenvoudige recepttekst werkt nog steeds', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  const d = await page.evaluate(() => Importer.fromText('Pannenkoeken\nVoor 4 personen, 20 min\nIngrediënten:\n- 250 g bloem\n- 2 eieren\nBereiding\n1. Meng alles.\n2. Bak ze.'));
  expect(d.title).toBe('Pannenkoeken');
  expect(d.ingredients).toBe('250 g bloem\n2 eieren');
  expect(d.steps).toBe('Meng alles.\nBak ze.');
  noErrors(errors);
});

test('foto plakken in het bewerkscherm: met de knop Plak en met het toetsenbord', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8123' });
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(() => { location.hash = '#/edit/x0'; }); await page.waitForTimeout(700);
  // een rood vlak als afbeelding op het klembord zetten
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 80; c.height = 60; const g = c.getContext('2d'); g.fillStyle = '#c62d1f'; g.fillRect(0, 0, 80, 60);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  });
  const before = await page.evaluate(() => document.querySelector('#photoPreview img')?.src || '');
  await page.click('#photoPaste'); await page.waitForTimeout(600);
  const after = await page.evaluate(() => document.querySelector('#photoPreview img')?.src || '');
  expect(after).toMatch(/^data:image\//);
  expect(after).not.toBe(before);
  // plakken met het toetsenbord (paste-gebeurtenis met een afbeelding)
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 40; c.height = 40; c.getContext('2d').fillRect(0, 0, 40, 40);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'foto.png', { type: 'image/png' }));
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
  });
  await page.waitForTimeout(600);
  const third = await page.evaluate(() => document.querySelector('#photoPreview img')?.src || '');
  expect(third).not.toBe(after);
  noErrors(errors);
});
