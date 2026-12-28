// Taal: Engels bij een Engelstalige browser, Nederlands bij een Nederlandse, en wisselen in Instellingen.
const { test, expect } = require('@playwright/test');

const open = async (page, url = '/') => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('recepten-sync-config-override', JSON.stringify({ api: '' }));
    localStorage.setItem('ricetta-onboarded', '1');
  });
  await page.goto(url);
  await page.click('#sample');
  await page.waitForSelector('#cards li');
  return errors;
};
const tabs = page => page.locator('.tabbar [data-tab] span:not(.cart-badge)').allInnerTexts();

test.describe('Engelstalige browser', () => {
  test.use({ locale: 'en-GB' });

  test('de app is Engels, met een Engels voorbeeldrecept', async ({ page }) => {
    const errors = await open(page);
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
    expect((await tabs(page)).join(' ')).toMatch(/Recipes.*Menus.*Store/i);
    await page.locator('#cards li a').first().click();
    await expect(page.locator('.ingredients')).toContainText(/tablespoon|tbsp|onion|garlic/i);
    expect(errors).toEqual([]);
  });

  test('in Instellingen naar Nederlands wisselen', async ({ page }) => {
    const errors = await open(page);
    await page.evaluate(() => { location.hash = '#/settings/app'; });
    await Promise.all([page.waitForEvent('load'), page.click('[data-lang="nl"]')]);
    await page.waitForSelector('.st-wrap');   // bij Instellingen staat geen tabbalk
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.tabbar [data-tab]');
    expect((await tabs(page)).join(' ')).toMatch(/recepten/i);
    expect(await page.evaluate(() => localStorage.getItem('ricetta-lang'))).toBe('nl');
    expect(errors).toEqual([]);
  });

  test('Engelse ingrediënten: eenheden worden samengevoegd op de boodschappenlijst', async ({ page }) => {
    await open(page);
    const list = await page.evaluate(async () => {
      await Shopping.addFromRecipe(['2 cups milk', '1 cup milk', '1 tomato', '2 tomatoes'], 1, 'Test');
      location.hash = '#/boodschappen'; await new Promise(r => setTimeout(r, 500));
      return [...document.querySelectorAll('.shop-list li')].map(li => `${li.querySelector('.shop-qty b')?.textContent || ''} ${li.querySelector('.shop-name').textContent}`.trim()).join(' | ');
    });
    expect(list).toMatch(/3 cups milk/);
    expect(list).toMatch(/3 tomatoes/);
  });
});

test('Nederlandse browser: de app is Nederlands', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('nl');
  expect((await tabs(page)).join(' ')).toMatch(/recepten/i);
});
