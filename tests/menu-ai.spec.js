// Menu: kookplanning met je eigen AI (tekst met menu en recepten om in een AI te plakken).
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

test('kookplanning: tekst bevat menu, etenstijd, dagen vooraf en alle recepten voor het aantal personen', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await openApp(page, { recipes: 3, menu: true });
  await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.date = '2026-12-24'; m.persons = 6; m.dishes = m.dishes.slice(0, 3); await DB.put(m); });
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkPlan');
  await page.screenshot({ path: test.info().outputPath('menu.png') });
  await page.click('#mkPlan'); await page.waitForSelector('#planBody');
  await page.fill('#planTime', '18:30');
  expect(await page.inputValue('#planGuests')).toBe('17:30');   // gasten standaard een uur eerder
  await page.selectOption('#planCooks', '2'); await page.selectOption('#planOvens', '2'); await page.selectOption('#planBurners', '5'); await page.fill('#planNotes', 'Eén gast eet geen vis');
  await page.screenshot({ path: 'test-results/kookplanning.png' });
  await page.click('#planCopy'); await page.waitForTimeout(300);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  require('fs').writeFileSync(test.info().outputPath('kookplanning.txt'), text);
  for (const t of ['Testmenu', 'donderdag 24 december 2026', 'aan tafel om: 18:30', 'gasten komen om: 17:30', 'kok A en kok B', '2 ovens en 5 kookpitten', 'Eén gast eet geen vis',
    'kernthermometer', 'hooguit één kok', 'ovenschalen', 'dinsdag 22 december', 'woensdag 23 december',
    'Recept 00', 'Recept 01', 'Recept 02', '6 porties', 'Dagen vooraf', 'Tijd | Taak | Gerecht | Wie | Oven/pitten']) expect(text, t).toContain(t);
  await page.waitForTimeout(400);
  expect((await page.evaluate(() => DB.get('__menu-t'))).plan).toMatchObject({ time: '18:30', ovens: 2, burners: 5, cooks: 2 });
  noErrors(errors);
});
