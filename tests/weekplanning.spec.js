// Weekplanning (Menu's): week maken, gerechten en porties per dag, gerecht met alleen een naam en foto, filter en plusknop.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { openApp } = require('./helpers');
const SHOTS = process.env.SHOTS;   // map voor schermafbeeldingen, buiten de repo

const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(400); };
const weeks = page => page.evaluate(async () => (await DB.all()).filter(x => x.type === 'week'));
const shot = async (page, name) => { if (SHOTS) for (const colorScheme of ['light', 'dark']) { await page.emulateMedia({ colorScheme }); await page.waitForTimeout(350); await page.screenshot({ path: path.join(SHOTS, `week-${name}-${colorScheme}.png`) }); } await page.emulateMedia({ colorScheme: 'light' }); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const close = async page => { await page.locator('.sheet-backdrop [data-close]').click(); await expect(page.locator('.sheet-backdrop')).toHaveCount(0); };
const makeWeek = async page => { await page.click('#addBtn'); await page.click('.mn-tile[data-kind=week]'); await page.click('#wkGo'); await expect(page.locator('.wk-row')).toHaveCount(7); await expect(page.locator('.sheet-backdrop')).toHaveCount(0); };

const flow = async (page, name) => {
  const errors = await openApp(page, { recipes: 6, menu: true });
  await page.evaluate(async () => { const r = await DB.get('x2'); r.favorite = true; await DB.put(r); await loadRecipes(); });
  await go(page, '#/menus');
  await expect(page.locator('.mm-new .chip')).toHaveText(['Alles', 'Diners', 'Weken']);
  await page.waitForTimeout(1700); await shot(page, `${name}-lijst`);
  await page.click('#addBtn');
  const [a, b] = await Promise.all([page.locator('.mn-tile').nth(0).boundingBox(), page.locator('.mn-tile').nth(1).boundingBox()]);
  expect(a.y).toBe(b.y); expect(b.x).toBeGreaterThan(a.x + a.width);   // naast elkaar
  await expect(page.locator('.mn-tile')).toHaveCount(2);
  await shot(page, `${name}-plus`);
  await page.click('.mn-tile[data-kind=week]');
  await expect(page.locator('#wkGo')).toBeVisible();
  await expect(page.locator('.wk-cal-g button.in')).not.toHaveCount(0);
  for (let i = 0; i < 2; i++) await page.click('#wkPlus');
  await shot(page, `${name}-datum`);
  await page.click('#wkNext'); await page.locator('.wk-cal-g button').nth(8).click();   // de 9e van de volgende maand
  const range = await page.locator('#wkRange').textContent();
  await page.click('#wkGo');
  await expect(page.locator('.wk-row')).toHaveCount(7);
  await expect(page.locator('.wk .mm-head p')).toContainText(range);
  let [w] = await weeks(page);
  expect(w.start.slice(8)).toBe('09'); expect(w.persons).toBe(6); expect(w.days.map(d => d.persons)).toEqual([6, 6, 6, 6, 6, 6, 6]);
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  await shot(page, `${name}-leeg`);
  // drie gerechten op de eerste dag: er staan er twee op het kaartje
  await page.locator('.wk-row').first().click();
  for (const id of ['x0', 'x1', 'x3']) await page.click(`.sheet [data-mp="${id}"]`);
  await page.click('#wdMin');
  await expect(page.locator('.wk-pick')).toHaveCount(3);
  await shot(page, `${name}-dag`);
  await close(page);
  const first = page.locator('.wk-row').first();
  await expect(first.locator('b')).toHaveText(['Recept 00', 'Recept 01']);
  await expect(first).toContainText('en 1 meer'); await expect(first.locator('.wk-p')).toContainText('5');
  // aanpassen: weer weghalen, favorieten
  await first.click();
  await page.locator('.wk-pick [data-rm="x3"]').click();
  await page.click('[data-tab=fav]'); await expect(page.locator('#wdList [data-mp]')).toHaveCount(1);
  await close(page);
  await expect(first).not.toContainText('meer');
  // zonder recept: naam en foto, later opnieuw te kiezen
  await page.locator('.wk-row').nth(4).click();
  await page.click('[data-tab=los]');
  await expect(page.locator('#wdAdd')).toBeDisabled();
  await page.setInputFiles('#wdFile', { name: 'pizza.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('#wdPrev img')).toBeVisible();
  await page.fill('#wdName', 'Pizza'); await page.click('#wdAdd');
  await expect(page.locator('.wk-pick')).toContainText('Pizza');
  await shot(page, `${name}-zonder-recept`);
  await close(page);
  await expect(page.locator('.wk-row').nth(4)).toContainText('Pizza');
  if (name === 'ipad') await expect(page.locator('.mm-week.on .mm-stack')).toContainText('3 gerechten');   // kaartje in de strook telt mee
  await shot(page, `${name}-week`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // na herladen staat alles er nog
  await page.reload(); await expect(page.locator('.wk-row').nth(4)).toContainText('Pizza');
  // een volgende week begint met hetzelfde aantal porties, en Pizza is weer te kiezen
  await go(page, '#/menus'); await page.click('#addBtn'); await page.click('.mn-tile[data-kind=week]');
  await expect(page.locator('#wkPers')).toHaveText('6');
  await page.click('#wkGo'); await expect(page.locator('.wk-row.empty')).toHaveCount(7);
  await page.locator('.wk-row').first().click(); await page.click('[data-tab=los]');
  await page.locator('#wdList [data-mp]').click(); await close(page);
  await expect(page.locator('.wk-row').first()).toContainText('Pizza');
  await expect(page.locator('.wk-row').first().locator('img')).toHaveAttribute('src', /^data:image/);
  // filter
  await go(page, '#/menus');
  await expect(page.locator('.mm-side .mm-item')).toHaveCount(3);
  await page.click('[data-filter=weken]'); await expect(page.locator('.mm-side .mm-item')).toHaveCount(2);
  await shot(page, `${name}-filter`);
  await page.click('[data-filter=diners]'); await expect(page.locator('.mm-side .mm-item')).toHaveCount(1);
  await page.click('[data-filter=alles]'); await expect(page.locator('.mm-side .mm-item')).toHaveCount(3);
  expect(errors).toEqual([]);
};
test('week maken, vullen en terugvinden (iPhone)', async ({ page }) => { await flow(page, 'iphone'); });
test.describe('iPad', () => {
  test.use({ viewport: { width: 1180, height: 820 } });
  test('week maken, vullen en terugvinden (liggend)', async ({ page }) => { await flow(page, 'ipad'); });
});
test.describe('iPad staand', () => {
  test.use({ viewport: { width: 820, height: 1180 } });
  test('week maken, vullen en terugvinden (staand)', async ({ page }) => { await flow(page, 'ipadstaand'); });
});

test('recept openen vanuit een dag: porties en vinkjes van die dag, en terug naar de week', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await go(page, '#/menus'); await makeWeek(page);
  for (const [d, n] of [[0, 1], [2, 3]]) { await page.locator('.wk-row').nth(d).click(); await page.click('.sheet [data-mp="x0"]'); for (let i = 0; i < n; i++) await page.click('#wdPlus'); await close(page); }
  const open = async d => { await page.locator('.wk-row').nth(d).click(); await page.click('.wk-pick [data-open]'); await expect(page.locator('.detail-title')).toHaveText('Recept 00'); };
  await open(0);
  await expect(page.locator('.section-head .stepper').first()).toContainText('5');   // één gerecht op die dag: toch de porties van de dag
  await page.click('.ingredients li[data-i="4"]');
  await page.evaluate(() => document.querySelector('#backBtn').click());
  await expect(page.locator('.wk-row')).toHaveCount(7);
  await open(2);
  await expect(page.locator('.section-head .stepper').first()).toContainText('7');
  await expect(page.locator('.ingredients li.done')).toHaveCount(0);   // andere dag, eigen vinkjes
  await page.evaluate(() => document.querySelector('#backBtn').click()); await expect(page.locator('.wk-row')).toHaveCount(7);
  await open(0);
  await expect(page.locator('.ingredients li.done')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('menu met één recept: het recept opent met het aantal personen van het menu', async ({ page }) => {
  await openApp(page, { recipes: 2, menu: true });
  await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.persons = 9; m.dishes = m.dishes.slice(0, 1); await DB.put(m); });
  await go(page, '#/menu/__menu-t'); await page.click('a.mm-dish');
  await expect(page.locator('.section-head .stepper').first()).toContainText('9');
});

test('begindatum wijzigen en week verwijderen', async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await go(page, '#/menus'); await makeWeek(page);
  const [w] = await weeks(page);
  await page.click('[data-wkedit]'); await page.click('#wkNext'); await page.locator('.wk-cal-g button').nth(14).click(); await page.click('#wkGo');
  await expect.poll(async () => (await weeks(page))[0].start.slice(8)).toBe('15');
  expect((await weeks(page))[0].id).toBe(w.id);
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  await expect(page.locator('.wk-row').first().locator('.wk-d')).toContainText('15');
  page.on('dialog', d => d.accept());
  await page.click('[data-wkedit]'); await page.click('#wkDel');
  await expect(page).toHaveURL(/#\/menus$/); expect(await weeks(page)).toEqual([]);
});

test('weeknummers en eerstvolgende maandag, ook rond de jaarwisseling en de zomertijd', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
  await openApp(page, { recipes: 1 });
  expect(await page.evaluate(() => ['2026-12-28', '2027-01-04', '2027-01-01', '2026-01-05', '2027-03-22', '2024-12-30'].map(Weeks.weekNo))).toEqual([53, 1, 1, 2, 12, 1]);
  expect(await page.evaluate(() => [Weeks.nextStart([]), Weeks.range('2027-01-04'), Weeks.range('2027-03-29')])).toEqual(['2027-01-04', '4 t/m 10 januari', '29 maart t/m 4 april']);
});

test('beschadigde week en kwaadaardige tekst: niets loopt vast en er draait geen code', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  const x = '<img src=x onerror="window.kwaad=1">';
  await page.evaluate(async x => {
    await DB.put({ id: '__week-k', type: 'week', start: x, persons: x, days: [null, { persons: x, id: x, dishes: [{ id: x }, { dish: '__dish-k', title: x }, null, { dish: 'weg', title: x }] }] });
    await DB.put({ id: '__dish-k', type: 'dish', title: x, photo: x });
    await DB.put({ id: '__week-leeg' });
  }, x);
  for (const h of ['#/menus', '#/menu/__week-leeg', '#/menu/__week-k', '#/menu/__week-bestaatniet', '#/menu/__week-k/bewerk', '#/menu/__week-k']) await go(page, h);
  await expect(page.locator('.wk-row')).toHaveCount(7);
  await page.locator('.wk-row').nth(1).click(); await page.click('[data-tab=los]'); await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.kwaad)).toBeUndefined();
  expect(errors).toEqual([]);
});
