// Deel-icoon op de ruime menukaartjes: meteen delen vanuit de lijst, bij een week en bij een diner.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

for (const [naam, size] of [['iPhone', null], ['kleine iPhone', { width: 320, height: 568 }], ['iPad staand', { width: 820, height: 1180 }]]) test(`week en diner delen vanaf het kaartje (${naam})`, async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ricetta-menu-view', 'ruim'));
  const errors = await openApp(page, { recipes: 4 }); if (size) await page.setViewportSize(size);
  await page.evaluate(async () => {
    const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const days = (a) => Array.from({ length: 7 }, (_, i) => ({ id: 'd' + i, persons: 4, dishes: i < a ? [{ id: 'x' + i }] : [] }));
    await DB.put({ id: '__week-a', type: 'week', start: iso(1), persons: 4, createdAt: 1, later: [], days: days(3) });
    await DB.put({ id: '__week-leeg', type: 'week', start: iso(9), persons: 4, createdAt: 2, later: [], days: days(0) });
    await DB.put({ id: '__menu-a', type: 'menu', kind: 'anders', title: 'Een etentje met een heel erg lange naam voor de buren', date: iso(20), persons: 4, dishes: [{ id: 'x0', course: 'Hoofdgerecht' }], createdAt: 3 });
    location.hash = '#/menus';
  });
  await expect(page.locator('.mm-big')).toHaveCount(3);
  const knop = id => page.locator(`[data-sharecard="${id}"]`);
  await expect(knop('__week-leeg')).toHaveCount(0);   // nog niets te delen
  for (const breed of [false, true]) for (const id of ['__week-a', '__menu-a']) {   // breed: de voet van het kaartje loopt over twee regels
    if (breed) await page.addStyleTag({ content: '.mm-ft { font-size: 19px !important; }' });
      // naast de naam: niet eroverheen en niet buiten het kaartje
    const b = await knop(id).boundingBox(), t = await page.locator(`.mm-big[data-mid="${id}"] .mm-bd > b`).boundingBox(), k = await page.locator(`.mm-big[data-mid="${id}"]`).boundingBox(), f = await page.locator(`.mm-big[data-mid="${id}"] .mm-ft`).boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(t.x + t.width - 1); expect(b.x + b.width).toBeLessThanOrEqual(k.x + k.width); expect(b.y + b.height).toBeLessThanOrEqual(f.y + 1);
  }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kaart-${naam.replace(/ /g, '-')}.png`, fullPage: true });
  await knop('__week-a').click(); await expect(page.locator('.sheet #wsPdf')).toBeVisible(); await expect(page).toHaveURL(/#\/menus$/);
  await page.waitForTimeout(500); await page.click('.sheet [data-close]:visible'); await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  await knop('__menu-a').click(); await expect(page.locator('.sheet')).toBeVisible(); await expect(page.locator('.sheet')).toContainText(/delen|pdf/i); await expect(page).toHaveURL(/#\/menus$/);
  await page.waitForTimeout(500); await page.click('.sheet [data-close]:visible'); await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  await page.click('.mm-big[data-mid="__week-a"] .mm-mos'); await expect(page).toHaveURL(/#\/menu\/__week-a$/);   // de rest van het kaartje opent gewoon de week
  expect(errors).toEqual([]);
});
