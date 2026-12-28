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

test('iPad: vinkjes bij een recept in een menu blijven bewaard na opnieuw starten', async ({ page }) => {
  const errors = await openApp(page, { recipes: 6, menu: true });
  const open = async () => {
    for (const h of ['#/menus', '#/menu/__menu-t']) { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(500); }
    await page.click('a.mm-dish[href="#/r/x1"]'); await page.waitForSelector('.ingredients li[data-i]'); await page.waitForTimeout(400);
  };
  const ticked = () => page.$$eval('.ingredients li.done', els => els.map(e => +e.dataset.i));
  await open(); await page.click('.ingredients li[data-i] >> nth=0');
  const before = await ticked(); expect(before).toHaveLength(1);
  await page.waitForTimeout(2100);
  await page.goto('/'); await page.waitForSelector('#cards li');
  await open(); expect(await ticked()).toEqual(before);
  noErrors(errors);
});

test('iPad: terugpijl op de foto staand, gewone terugknop liggend', async ({ page }) => {
  const errors = await openApp(page, { recipes: 6 });
  await page.evaluate(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 800, height: 600 });
    c.getContext('2d').fillRect(0, 0, 800, 600);
    await DB.put({ ...await DB.get('x1'), photo: c.toDataURL('image/jpeg') });
    await loadRecipes(); location.hash = '#/r/x1';
  });
  await expect(page.locator('.crumb-back:visible')).toHaveCount(1);
  await expect(page.locator('.hero-back')).toBeHidden();
  await page.setViewportSize({ width: 834, height: 1194 });
  await expect(page.locator('.hero-back')).toBeVisible();
  await expect(page.locator('.crumb-back:visible')).toHaveCount(0);
  await page.click('.hero-back');
  await page.waitForSelector('#cards li');
  expect(await hash(page)).toBe('#/');
  noErrors(errors);
});

test('Instellingen op de iPad: tabbladen bovenin blijven, geen terugregel', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await page.evaluate(() => { location.hash = '#/settings'; }); await page.waitForTimeout(400);
  await expect(page.locator('#topTabs')).toBeVisible();
  await expect(page.locator('.crumb-st:visible')).toHaveCount(0);
  noErrors(errors);
});
