// Weekplanning (Menu's): week maken, gerechten en porties per dag, gerecht met alleen een naam en foto, filter en plusknop.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { openApp } = require('./helpers');
const SHOTS = process.env.SHOTS;   // map voor schermafbeeldingen, buiten de repo

const ROW = '.wk [data-day]';   // een dag: rij (iPhone staand, naast de strook) of kaartje
test.beforeEach(({ page }) => page.addInitScript(() => sessionStorage.setItem('ricetta-draaien', '1')));   // de vraag om te draaien heeft een eigen test
// Op de iPad liggend opent een nieuwe week schermvullend; terug naar de week naast de strook
const toSplit = async page => { if (await page.locator('.wk-board').count()) { await page.click('.wk-bar [data-back]'); await expect(page.locator('.mm-side')).toBeVisible(); } };
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(400); };
const weeks = page => page.evaluate(async () => (await DB.all()).filter(x => x.type === 'week'));
const shot = async (page, name) => { if (SHOTS) for (const colorScheme of ['light', 'dark']) { await page.emulateMedia({ colorScheme }); await page.waitForTimeout(350); await page.screenshot({ path: path.join(SHOTS, `week-${name}-${colorScheme}.png`) }); } await page.emulateMedia({ colorScheme: 'light' }); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const close = async page => { await page.locator('.sheet-backdrop [data-close]:visible').first().click(); await expect(page.locator('.sheet-backdrop')).toHaveCount(0); };
// Een tik binnen 0,4 seconde op dezelfde plek telt niet (dubbel tikken op de plusknop of een dag); een mens is langzamer dan deze test
const plus = async page => { await page.click('#addBtn'); await page.waitForTimeout(450); };
const makeWeek = async page => { await plus(page); await page.click('.mn-tile[data-kind=week]'); await page.click('#wkGo'); await expect(page.locator(ROW)).toHaveCount(7); await toSplit(page); await expect(page.locator('.sheet-backdrop')).toHaveCount(0); };

// Volgende maand: begin op dag d, en zes dagen later het eind
const volgende = async (page, d) => {
  const was = await page.locator('#wkMonth').textContent(); await page.click('#wkNext'); await expect(page.locator('#wkMonth')).not.toHaveText(was); await page.waitForTimeout(500);
  const dag = page.locator('#wkGrid button:not(.out)'); await dag.nth(d - 1).click(); await expect(page.locator('#wkGo')).toBeDisabled(); await dag.nth(d + 5).click(); await expect(page.locator('#wkGo')).toBeEnabled();
};
const flow = async (page, name) => {
  const errors = await openApp(page, { recipes: 6, menu: true });
  await page.evaluate(async () => { const r = await DB.get('x2'); r.favorite = true; await DB.put(r); await loadRecipes(); });
  await go(page, '#/menus');
  await expect(page.locator('.mm-new .chip')).toHaveText(['Alles', 'Diners', 'Weken']);
  await page.waitForTimeout(1700); await shot(page, `${name}-lijst`);
  await plus(page);
  const [a, b] = await Promise.all([page.locator('.mn-tile').nth(0).boundingBox(), page.locator('.mn-tile').nth(1).boundingBox()]);
  expect(a.y).toBe(b.y); expect(b.x).toBeGreaterThan(a.x + a.width);   // naast elkaar
  await expect(page.locator('.mn-tile')).toHaveCount(2);
  await shot(page, `${name}-plus`);
  await page.click('.mn-tile[data-kind=week]');
  await expect(page.locator('#wkGo')).toBeVisible();
  await expect(page.locator('.wk-cal-g button.in')).not.toHaveCount(0);
  for (let i = 0; i < 2; i++) await page.click('#wkPlus');
  await shot(page, `${name}-datum`);
  await volgende(page, 9);   // de 9e van de volgende maand en zes dagen erna
  const range = await page.locator('#wkRange').textContent();
  await page.click('#wkGo');
  await expect(page.locator(ROW)).toHaveCount(7); await toSplit(page);
  await expect(page.locator('.wk .mm-head p')).toContainText(range);
  let [w] = await weeks(page);
  expect(w.start.slice(8)).toBe('09'); expect(w.persons).toBe(6); expect(w.days.map(d => d.persons)).toEqual([6, 6, 6, 6, 6, 6, 6]);
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  await shot(page, `${name}-leeg`);
  // drie gerechten op de eerste dag: er staan er twee op het kaartje
  await page.locator(ROW).first().click(); await page.waitForTimeout(450);
  for (const id of ['x0', 'x1', 'x3']) await page.click(`.sheet [data-mp="${id}"]`);
  await page.click('#wdMin');
  await expect(page.locator('.wk-pick')).toHaveCount(3);
  await shot(page, `${name}-dag`);
  await close(page);
  const first = page.locator(ROW).first();
  await expect(first.locator('.wk-t b, .wk-cb b')).toHaveText(['Recept 00', 'Recept 01']);
  await expect(first).toContainText('en 1 meer'); await expect(first.locator('.wk-p, .stepper')).toContainText('5');
  // aanpassen: weer weghalen, favorieten
  await first.click();
  await page.locator('.wk-pick [data-rm="x3"]').click();
  await page.click('[data-tab=fav]'); await expect(page.locator('#wdList [data-mp]')).toHaveCount(1);
  await close(page);
  await expect(first).not.toContainText('meer');
  // zonder recept: naam en foto, later opnieuw te kiezen
  await page.locator(ROW).nth(4).click(); await page.waitForTimeout(450);
  await page.click('[data-tab=los]');
  await expect(page.locator('#wdAdd')).toBeDisabled();
  await page.setInputFiles('#wdFile', { name: 'pizza.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('#wdPrev img')).toBeVisible();
  await page.fill('#wdName', 'Pizza'); await page.click('#wdAdd');
  await expect(page.locator('.wk-pick')).toContainText('Pizza');
  await shot(page, `${name}-zonder-recept`);
  await close(page);
  await expect(page.locator(ROW).nth(4)).toContainText('Pizza');
  if (name === 'ipad') await expect(page.locator('.mm-week.on .mm-stack')).toContainText('3 gerechten');   // kaartje in de strook telt mee
  await shot(page, `${name}-week`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // na herladen staat alles er nog
  await page.reload(); await expect(page.locator(ROW).nth(4)).toContainText('Pizza');
  // een volgende week begint met hetzelfde aantal porties, en Pizza is weer te kiezen
  await go(page, '#/menus'); await plus(page); await page.click('.mn-tile[data-kind=week]');
  await expect(page.locator('#wkPers')).toHaveText('6');
  await page.click('#wkGo'); await expect(page.locator('.wk-row.empty, .wk-card:has(.wk-ce)')).toHaveCount(7);
  await page.locator(ROW).first().click(); await page.waitForTimeout(450); await page.click('[data-tab=los]');
  await page.locator('#wdList [data-mp]').click(); await close(page);
  await expect(page.locator(ROW).first()).toContainText('Pizza');
  await expect(page.locator(ROW).first().locator('img')).toHaveAttribute('src', /^data:image/);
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
  for (const [d, n] of [[0, 1], [2, 3]]) { await page.locator(ROW).nth(d).click(); await page.waitForTimeout(450); await page.click('.sheet [data-mp="x0"]'); for (let i = 0; i < n; i++) await page.click('#wdPlus'); await close(page); }
  const open = async d => { await page.locator(ROW).nth(d).click(); await page.waitForTimeout(450); await page.click('.wk-pick [data-open]'); await expect(page.locator('.detail-title')).toHaveText('Recept 00'); };
  await open(0);
  await expect(page.locator('.section-head .stepper').first()).toContainText('5');   // één gerecht op die dag: toch de porties van de dag
  await page.click('.ingredients li[data-i="4"]');
  await page.evaluate(() => document.querySelector('#backBtn').click());
  await expect(page.locator(ROW)).toHaveCount(7);
  await open(2);
  await expect(page.locator('.section-head .stepper').first()).toContainText('7');
  await expect(page.locator('.ingredients li.done')).toHaveCount(0);   // andere dag, eigen vinkjes
  await page.evaluate(() => document.querySelector('#backBtn').click()); await expect(page.locator(ROW)).toHaveCount(7);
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
  await page.click('[data-wkedit]'); await volgende(page, 15); await page.click('#wkGo');
  await expect.poll(async () => (await weeks(page))[0].start.slice(8)).toBe('15');
  expect((await weeks(page))[0].id).toBe(w.id);
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  await expect(page.locator(ROW).first().locator('.wk-d')).toContainText('15');
  page.on('dialog', d => d.accept());
  await page.click('[data-wkedit]'); await page.click('#wkDel');
  await expect(page).toHaveURL(/#\/menus$/); expect(await weeks(page)).toEqual([]);
});

test('weeknummers en eerstvolgende maandag, ook rond de jaarwisseling en de zomertijd', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
  await openApp(page, { recipes: 1 });
  expect(await page.evaluate(() => ['2026-12-28', '2027-01-04', '2027-01-01', '2026-01-05', '2027-03-22', '2024-12-30'].map(s => Weeks.weekNo(s)))).toEqual([53, 1, 1, 2, 12, 1]);
  expect(await page.evaluate(() => [Weeks.nextStart([]), Weeks.range({ start: '2027-01-04' }), Weeks.range({ start: '2027-03-29' })])).toEqual(['2027-01-04', '4 t/m 10 januari', '29 maart t/m 4 april']);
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
  await expect(page.locator(ROW)).toHaveCount(7);
  await page.locator(ROW).nth(1).click(); await page.waitForTimeout(450); await page.click('[data-tab=los]'); await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.kwaad)).toBeUndefined();
  expect(errors).toEqual([]);
});

test('dubbel tikken op Maak weekplanning geeft één week', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await go(page, '#/menus'); await plus(page); await page.click('.mn-tile[data-kind=week]');
  await page.locator('#wkGo').dblclick();
  await expect(page.locator(ROW)).toHaveCount(7);
  expect(await weeks(page)).toHaveLength(1);
});

test('verwijderd recept valt uit de week, de rest en de telling blijven kloppen', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await go(page, '#/menus'); await makeWeek(page);
  await page.locator(ROW).first().click(); await page.waitForTimeout(450);
  for (const id of ['x0', 'x1']) await page.click(`.sheet [data-mp="${id}"]`);
  await close(page);
  await page.evaluate(async () => { await DB.remove('x0'); await loadRecipes(); await route(); });
  await expect(page.locator(ROW).first().locator('b')).toHaveText(['Recept 01']);
  await expect(page.locator('.wk .mm-head p')).toContainText('1 gerecht');
  await page.locator(ROW).first().click(); await page.waitForTimeout(450);
  await expect(page.locator('.wk-pick')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('geweeste week staat onder Geweest, de lopende bovenaan', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
  await openApp(page, { recipes: 1 });
  await page.evaluate(async () => {
    await DB.put({ id: '__week-oud', type: 'week', start: '2026-11-02' });
    await DB.put({ id: '__week-nu', type: 'week', start: '2026-12-28' });
  });
  await go(page, '#/menus');
  await expect(page.locator('.mm-side > .mm-week')).toHaveCount(1);
  await expect(page.locator('.mm-side > .mm-week')).toContainText('nu bezig');
  await expect(page.locator('.mm-past .mm-week')).toContainText('Week 45');
});

test('recept uit een weekdag: de kruimel noemt geen "gang" (een dag is geen gang)', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await go(page, '#/menus'); await makeWeek(page);
  await page.locator(ROW).first().click(); await page.waitForTimeout(450); await page.click('.sheet [data-mp="x0"]');
  await page.click('.wk-pick [data-open]');
  await expect(page.locator('.detail-title')).toHaveText('Recept 00');
  expect(await page.evaluate(() => recipeCrumb().join(' '))).not.toMatch(/gang/i);
});

test('wijziging van een ander toestel gaat niet verloren terwijl de week openstaat', async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await go(page, '#/menus'); await makeWeek(page);
  // zoals de synchronisatie doet: de nieuwere week opslaan en daarna melden dat er iets binnenkwam
  await page.evaluate(async () => { const w = (await DB.all()).find(x => x.type === 'week'); w.days[1].dishes = [{ id: 'x1' }]; await DB.put(w); await Sync.onRemoteChange(); });
  await page.waitForTimeout(500);
  await page.locator(ROW).first().click(); await page.waitForTimeout(450); await page.click('.sheet [data-mp="x0"]');
  await expect.poll(async () => (await weeks(page))[0].days[0].dishes.length).toBe(1);
  expect((await weeks(page))[0].days[1].dishes).toEqual([{ id: 'x1' }]);
});

test('toestelwijziging komt meteen in beeld, ook met een dagvenster open; een elders verwijderde week komt niet terug', async ({ page }) => {
  await openApp(page, { recipes: 3 });
  await go(page, '#/menus'); await makeWeek(page);
  await page.locator(ROW).first().click(); await page.waitForTimeout(450);
  const remote = d => page.evaluate(async d => { const w = (await DB.all()).find(x => x.type === 'week'); w.days[d].dishes = [{ id: 'x1' }]; await DB.put(w); await Sync.onRemoteChange(); }, d);
  await remote(1); await expect(page.locator(ROW).nth(1)).toContainText('Recept 01');
  await remote(0); await expect(page.locator('.wk-pick')).toHaveText([/Recept 01/]);
  await page.click('.sheet [data-mp="x0"]');
  await expect.poll(async () => (await weeks(page))[0].days.map(d => d.dishes.length).slice(0, 3)).toEqual([2, 1, 0]);
  await page.evaluate(async () => { const w = (await DB.all()).find(x => x.type === 'week'); await DB.rawRemove(w.id); });
  await page.click('.sheet [data-mp="x2"]'); await page.waitForTimeout(200);
  expect(await weeks(page)).toEqual([]);
  await page.evaluate(() => Sync.onRemoteChange());
  await expect(page).toHaveURL(/#\/menus$/);
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);   // het venster sluit mee
});

test('terug met een open venster sluit het venster; dubbel tikken op de plusknop kiest niets', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await go(page, '#/menus');
  const b = await page.locator('#addBtn').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.click(x, y); await page.waitForTimeout(180); await page.mouse.click(x, y); await page.waitForTimeout(400);
  await expect(page.locator('.mn-tile')).toHaveCount(2);
  await page.click('.mn-tile[data-kind=week]'); await page.click('#wkGo');
  await page.locator(ROW).first().click(); await page.waitForTimeout(450); await expect(page.locator('#wdList')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
});

test('klein scherm: lijst blijft bruikbaar met toetsenbord en liggend; lange naam loopt niet door het vinkje', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openApp(page, { recipes: 12 });
  await page.evaluate(() => DB.put({ id: '__dish-l', type: 'dish', title: 'Aardappelovenschotelmetgehaktballetjesenkaassausuitdeovenmetgroente', photo: '' }));
  await go(page, '#/menus'); await makeWeek(page);
  await page.locator(ROW).first().click(); await page.waitForTimeout(450); await page.click('.sheet [data-mp="x0"]'); await page.click('[data-tab=los]');
  const [name, tick] = [await page.locator('.wk-fr .mp-row b').boundingBox(), await page.locator('.wk-fr .tick').boundingBox()];
  expect(name.x + name.width).toBeLessThanOrEqual(tick.x);
  await page.click('.sheet [data-tab=recepten]');
  // toetsenbord nabootsen: het zichtbare deel wordt 260 punten lager
  await page.evaluate(() => { const vv = visualViewport; Object.defineProperty(vv, 'height', { get: () => innerHeight - 260, configurable: true }); vv.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(300);
  await expect(page.locator('.wk-day .wk-tabs')).toBeHidden();
  expect((await page.locator('#wdList').boundingBox()).height).toBeGreaterThan(200);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'week-se-toetsenbord.png') });
  await page.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); });
  await expect(page.locator('.wk-day .wk-tabs')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(200);
  await page.locator('.sheet [data-mp="x11"]').scrollIntoViewIfNeeded(); await page.click('.sheet [data-mp="x11"]');
  await expect(page.locator('.wk-pick')).toHaveCount(2);
});

test.describe('iPad, week die meteen naast de strook staat (#/menus zonder week in het adres)', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });
  const openShown = async page => { await openApp(page, { recipes: 4 }); await go(page, '#/menus'); await makeWeek(page); await go(page, '#/menus'); await expect(page.locator(ROW)).toHaveCount(7); };

  test('week verwijderen haalt hem ook van het scherm', async ({ page }) => {
    await openShown(page);
    page.on('dialog', d => d.accept());
    await page.click('[data-wkedit]'); await page.click('#wkDel');
    await expect.poll(async () => (await weeks(page)).length).toBe(0);
    await expect(page.locator(ROW)).toHaveCount(0);
    await expect(page.locator('.mm-week')).toHaveCount(0);
  });

  test('wijziging van een ander toestel komt in beeld en wordt niet overschreven', async ({ page }) => {
    await openShown(page);
    await page.evaluate(async () => { const w = (await DB.all()).find(x => x.type === 'week'); w.days[0].dishes = [{ id: 'x1' }]; await DB.put(w); await Sync.onRemoteChange(); });
    await expect(page.locator(ROW).first()).toContainText('Recept 01');
    await page.locator(ROW).first().click(); await page.waitForTimeout(450); await page.click('.sheet [data-mp="x0"]');
    await expect.poll(async () => (await weeks(page))[0].days[0].dishes.map(x => x.id)).toEqual(['x1', 'x0']);
  });
});

test('dubbel tikken op een dag opent het venster en kiest nog niets', async ({ page }) => {
  await openApp(page, { recipes: 10 });
  await go(page, '#/menus'); await makeWeek(page);
  const b = await page.locator('.wk-row[data-day="3"]').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.click(x, y); await page.waitForTimeout(220); await page.mouse.click(x, y); await page.waitForTimeout(400);
  await expect(page.locator('#wdList')).toBeVisible();
  expect((await weeks(page))[0].days[3].dishes).toEqual([]);
});

test('zelfde dag op twee toestellen tegelijk: beide keuzes blijven, ook als de melding nog niet binnen is', async ({ page }) => {
  await openApp(page, { recipes: 3 });
  await go(page, '#/menus'); await makeWeek(page);
  await page.locator(ROW).first().click(); await page.waitForTimeout(450); await expect(page.locator('#wdList')).toBeVisible();
  await page.evaluate(async () => { const w = (await DB.all()).find(x => x.type === 'week'); w.days[0].dishes = [{ id: 'x1' }]; w.days[0].persons = 7; await DB.put(w); });
  await page.click('.sheet [data-mp="x0"]');
  await expect(page.locator('.wk-pick')).toHaveText([/Recept 01/, /Recept 00/]);
  await expect(page.locator('#wdPers')).toHaveText('7');
  expect((await weeks(page))[0].days[0]).toMatchObject({ persons: 7, dishes: [{ id: 'x1' }, { id: 'x0' }] });
});

test('razendsnel gerechten en porties tikken, met een melding van een ander toestel ertussen: niets gaat verloren', async ({ page }) => {
  const errors = await openApp(page, { recipes: 6 });
  await go(page, '#/menus'); await makeWeek(page);
  await page.locator(ROW).first().click(); await page.waitForTimeout(450); await expect(page.locator('#wdList')).toBeVisible();
  await page.evaluate(async () => {
    const w = (await DB.all()).find(x => x.type === 'week'); w.days[1].dishes = [{ id: 'x5' }]; await DB.put(w);
    const melding = Sync.onRemoteChange(), c = s => document.querySelector(s).click();
    for (const i of [0, 1, 2, 3]) c(`#wdList [data-mp="x${i}"]`);
    for (let i = 0; i < 7; i++) c('#wdPlus');
    c('#wdMin'); c('#wdList [data-mp="x1"]'); c('.wk-pick [data-rm="x2"]');
    for (let i = 0; i < 3; i++) c('#wdList [data-mp="x4"]');
    await melding;
  });
  await expect.poll(async () => (await weeks(page))[0].days.slice(0, 2).map(d => [d.persons, d.dishes.map(x => x.id)]))
    .toEqual([[10, ['x0', 'x3', 'x4']], [4, ['x5']]]);
  await expect(page.locator('.wk-pick b')).toHaveText(['Recept 00', 'Recept 03', 'Recept 04']);
  await expect(page.locator('#wdPers')).toHaveText('10');
  await expect(page.locator(ROW).nth(1)).toContainText('Recept 05');
  await expect(page.locator('.wk .mm-head p')).toContainText('4 gerechten');
  expect(errors).toEqual([]);
});

test.describe('iPad, week elders verwijderd terwijl hij naast de strook staat', () => {
  test.use({ viewport: { width: 1180, height: 820 } });
  for (const venster of [false, true]) test(venster ? 'met het aanpasvenster open' : 'zonder venster', async ({ page }) => {
    await openApp(page, { recipes: 1 });
    await go(page, '#/menus'); await makeWeek(page); await go(page, '#/menus'); await expect(page.locator(ROW)).toHaveCount(7);
    if (venster) await page.click('[data-wkedit]');
    await page.evaluate(async () => { const w = (await DB.all()).find(x => x.type === 'week'); await DB.rawRemove(w.id); await Sync.onRemoteChange(); });
    await expect(page.locator(ROW)).toHaveCount(0);
    await expect(page.locator('.mm-week')).toHaveCount(0);
    await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  });
});

test('dubbel tikken op het potlood van een week laat het venster openstaan', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await go(page, '#/menus'); await makeWeek(page);
  const b = await page.locator('[data-wkedit]').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.click(x, y); await page.waitForTimeout(250); await page.mouse.click(x, y); await page.waitForTimeout(500);
  await expect(page.locator('#wkDel')).toBeVisible();
});

test('boodschappen van de week: ook bij een gerecht zonder recept staan poppetjes bij het aantal', async ({ page }) => {
  await openApp(page, { recipes: 3 });
  await page.evaluate(async () => { const s = new Date(); const start = `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, '0')}-${String(s.getDate()).padStart(2, '0')}`;
    await DB.put({ id: '__dish-p', type: 'dish', title: 'Pizza', photo: '' });
    await DB.put({ id: '__week-p', type: 'week', start, persons: 4, createdAt: 1, later: [], days: Array.from({ length: 7 }, (_, i) => ({ id: 'd' + i, persons: 4, dishes: i === 0 ? [{ id: 'x0' }] : i === 1 ? [{ dish: '__dish-p', title: 'Pizza' }] : [] })) });
    location.hash = '#/menu/__week-p'; });
  if (await page.locator('.wk-turn button').isVisible({ timeout: 1500 }).catch(() => false)) await page.click('.wk-turn button');
  await page.locator('[data-wkshop]').first().click(); await page.waitForTimeout(450);
  await expect(page.locator('.sheet .shop-stepper')).toHaveCount(2); await expect(page.locator('.sheet .shop-stepper span svg')).toHaveCount(2);
  if (process.env.SHOTS) await page.locator('.sheet .shop-stepper').last().scrollIntoViewIfNeeded().then(() => page.screenshot({ path: process.env.SHOTS + '/poppetjes.png' }));
});
