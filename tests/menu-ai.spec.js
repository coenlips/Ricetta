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
  await page.fill('#planTime', '18:30'); await page.selectOption('#planCooks', '2'); await page.fill('#planNotes', 'Ik heb één oven');
  await page.screenshot({ path: 'test-results/kookplanning.png' });
  await page.click('#planCopy'); await page.waitForTimeout(300);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  require('fs').writeFileSync(test.info().outputPath('kookplanning.txt'), text);
  for (const t of ['Testmenu', 'donderdag 24 december 2026', '18:30', 'kok A en kok B', 'Ik heb één oven', 'dinsdag 22 december', 'woensdag 23 december',
    'Recept 00', 'Recept 01', 'Recept 02', '6 porties', 'Dagen vooraf', 'Tijd | Taak | Gerecht | Wie']) expect(text, t).toContain(t);
  await page.waitForTimeout(400);
  expect((await page.evaluate(() => DB.get('__menu-t'))).planTime).toBe('18:30');
  noErrors(errors);
});
