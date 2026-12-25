// Slim zoeken op de iPad, en het aantal personen bij een recept uit een menu.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

async function start(page, dishes) {
  const errors = await openApp(page, { recipes: 0 });
  await page.evaluate(async dishes => {
    for (const r of await DB.all()) if (!String(r.id).startsWith('__')) await DB.remove(r.id);
    const base = { categories: [], courses: [], tags: [], createdAt: 1, updatedAt: 1, servings: 4 };
    await DB.put({ ...base, id: 'ris', title: 'Risotto', ingredients: '300 g risottorijst', steps: 'Kook 18 minuten.' });
    await DB.put({ ...base, id: 'cur', title: 'Curry', ingredients: '400 g kikkererwten', steps: 'Kook 10 minuten.' });
    await DB.put({ id: '__menu-t', type: 'menu', kind: 'anders', title: 'Testmenu', persons: 2, courses: ['Hoofdgerecht'],
      dishes: dishes.map(id => ({ id, course: 'Hoofdgerecht' })), createdAt: Date.now() });
    await loadRecipes(); renderList();
  }, dishes);
  if (!(await page.isVisible('#q'))) { await page.click('#filterToggle'); await page.waitForTimeout(500); }
  return errors;
}

const uitMenu = async page => {
  await page.fill('#q', 'voor 6 personen'); await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForTimeout(800);
  if (!(await page.locator('a.mm-dish').count())) await page.getByText('Testmenu').first().click();
  await page.click('a.mm-dish[href="#/r/ris"]');
};

test('een vraag op de iPad: schattingen op de tegels, "Even doorroeren" houdt de vraag', async ({ page }) => {
  const errors = await start(page, ['ris', 'cur']);
  await page.fill('#q', 'vegetarisch binnen 30 minuten'); await page.waitForTimeout(400);
  await expect(page.locator('#cards .smart-tag')).toHaveCount(2);
  await page.click('#fillSurprise'); await page.waitForTimeout(1500);
  await expect(page.locator('#q')).toHaveValue('vegetarisch binnen 30 minuten');
  await expect(page.locator('#cards .smart-tag')).toHaveCount(2);
  noErrors(errors);
});

test('recept uit een menu houdt het aantal van het menu, ook met een vraag in het zoekveld', async ({ page }) => {
  const errors = await start(page, ['ris', 'cur']);
  await uitMenu(page);
  await expect(page.locator('.ingredients')).toContainText('150 g risottorijst');
  noErrors(errors);
});

test('bij een menu met één gerecht lekt de vraag niet in het recept', async ({ page }) => {
  const errors = await start(page, ['ris']);
  await uitMenu(page);
  // zonder vraag opent dit met de 4 personen van het recept zelf; de 6 uit het zoekveld horen hier niet
  await expect(page.locator('.ingredients')).toContainText('300 g risottorijst');
  noErrors(errors);
});
