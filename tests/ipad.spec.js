// iPad (liggend): de belangrijkste schermen werken, omlaag trekken gaat niet terug, en de wekker staat onderaan in plaats van in de kopbalk.
const { test, expect } = require('@playwright/test');
const { openApp, pullDown, hash, noErrors } = require('./helpers');

test('iPad: schermen openen, omlaag trekken doet niets, wekker onderaan', async ({ page }) => {
  const errors = await openApp(page, { recipes: 6, menu: true });
  for (const h of ['#/', '#/menus', '#/menu/__menu-t', '#/boodschappen', '#/r/x1']) {
    await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(600);
    expect(await page.$('.open-error'), 'foutmelding op ' + h).toBeNull();
  }
  await pullDown(page); await page.waitForTimeout(900);
  expect(await hash(page)).toBe('#/r/x1');   // terug door trekken staat uit op de iPad
  await page.evaluate(() => Timers.start(5, 'Test')); await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.querySelector('.timer-tray').parentElement.tagName)).toBe('BODY');
  noErrors(errors);
});
