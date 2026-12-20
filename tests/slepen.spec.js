// Boodschappen slepen: even blijven drukken, verplaatsen, samenvoegen. Met echte aanraakgebeurtenissen (CDP).
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

async function setup(page, items, { route = false, second = false } = {}) {
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(async ({ items, route, second }) => {
    const l = (await DB.get(Shopping.ID)) || { id: Shopping.ID, items: [] };
    l.items = items.map((x, i) => ({ id: 'd' + i, qty: null, unit: '', checked: false, from: [], ...x }));
    await DB.put(l);
    localStorage.setItem('recepten-shop-route', route ? '1' : '0');
    if (second) { await Shopping.createList('Tweede'); await Shopping.switchTo(Shopping.ID); }
  }, { items, route, second });
  await page.evaluate(() => { location.hash = '#/boodschappen'; });
  await page.waitForSelector('#shopAdd'); await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.shop-item')].map(l => ({
    name: l.querySelector('.shop-name').textContent, amount: l.querySelector('.shop-qty b')?.textContent || '', small: l.querySelector('small')?.textContent || '', done: l.classList.contains('done') })));
  const box = n => page.evaluate(n => { const r = document.querySelectorAll('.shop-item:not(.done)')[n].getBoundingClientRect(); return { x: r.left + 120, y: r.top + r.height / 2, top: r.top, h: r.height }; }, n);
  // Pak rij `from` na 600 ms vast en sleep naar hoogte `y(to)`; geeft een functie om los te laten
  const grab = async (from, to, where = 'mid') => {
    const a = await box(from), t = await box(to);
    const ty = where === 'mid' ? t.y : where === 'top' ? t.top + 3 : t.top + t.h - 3;
    await touch('touchStart', a.x, a.y); await page.waitForTimeout(600);
    for (let k = 1; k <= 8; k++) { await touch('touchMove', a.x, a.y + (ty - a.y) * k / 8); await page.waitForTimeout(25); }
    await page.waitForTimeout(80);
    return async () => { await touch('touchEnd'); await page.waitForTimeout(500); };
  };
  return { errors, touch, rows, box, grab, cdp };
}

test('slepen: tussen twee boodschappen loslaten zet hem op die plek, ook na herladen', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas' }, { name: 'brood' }]);
  const release = await s.grab(0, 2, 'bottom');   // onderkant van kaas: tussen kaas en brood
  expect(await page.locator('.shop-ghost').count()).toBe(1);
  expect(await page.locator('.shop-drop-line:visible').count()).toBe(1);
  expect(await page.locator('.shop-item.drag-src').count()).toBe(1);
  await release();
  expect((await s.rows()).map(r => r.name)).toEqual(['melk', 'kaas', 'appel', 'brood']);
  expect(await page.locator('.shop-ghost, .shop-drop-line').count()).toBe(0);
  await page.reload(); await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd'); await page.waitForTimeout(500);
  expect((await s.rows()).map(r => r.name)).toEqual(['melk', 'kaas', 'appel', 'brood']);
  noErrors(s.errors);
});

test('slepen: naar boven en helemaal naar onder verplaatsen', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas' }]);
  let release = await s.grab(2, 0, 'top'); await release();
  expect((await s.rows()).map(r => r.name)).toEqual(['kaas', 'appel', 'melk']);
  const a = await s.box(0);
  await s.touch('touchStart', a.x, a.y); await page.waitForTimeout(600);
  for (let k = 1; k <= 8; k++) { await s.touch('touchMove', a.x, a.y + 40 * k); await page.waitForTimeout(25); }
  await s.touch('touchMove', a.x, 560); await s.touch('touchEnd'); await page.waitForTimeout(500);
  expect((await s.rows()).map(r => r.name)).toEqual(['appel', 'melk', 'kaas']);
  noErrors(s.errors);
});

test('slepen: loslaten op een andere boodschap telt op, houdt de naam van het doel en voegt de recepten samen', async ({ page }) => {
  const s = await setup(page, [{ name: 'ui', qty: 1, sing: true, from: ['Soep'] }, { name: 'melk', qty: 1, unit: 'l' }, { name: 'uien', qty: 2, from: ['Pasta', 'Soep'] }]);
  const release = await s.grab(2, 0);   // 2 uien op 1 ui
  expect(await page.locator('.shop-item.drop-merge').count()).toBe(1);
  expect(await page.locator('.shop-drop-line:visible').count()).toBe(0);
  await release();
  const rows = await s.rows();
  expect(rows.length).toBe(2);
  expect(rows[0]).toMatchObject({ name: 'uien', amount: '3' });   // naam van het doel (ui), nu meervoud
  expect(rows[0].small).toContain('Soep'); expect(rows[0].small).toContain('Pasta');
  expect(rows[0].small.match(/Soep/g).length).toBe(1);
  expect(rows[1].name).toBe('melk');
  await page.reload(); await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd'); await page.waitForTimeout(500);
  expect((await s.rows())[0]).toMatchObject({ name: 'uien', amount: '3' });
  noErrors(s.errors);
});

test('slepen: de naam van de boodschap waarop je loslaat blijft staan', async ({ page }) => {
  const s = await setup(page, [{ name: 'kaas', qty: 100, unit: 'g' }, { name: 'melk' }, { name: 'geraspte kaas', qty: 50, unit: 'g' }]);
  const release = await s.grab(0, 2); await release();
  const rows = await s.rows();
  expect(rows.map(r => r.name)).toEqual(['melk', 'geraspte kaas']);
  expect(rows[1].amount).toBe('150 g');
  noErrors(s.errors);
});

test('slepen: andere eenheid wordt niet opgeteld, hoeveelheid van het doel blijft en er komt een melding', async ({ page }) => {
  const s = await setup(page, [{ name: 'bloem', qty: 200, unit: 'g', from: ['Cake'] }, { name: 'eieren', qty: 2, unit: 'stuks' }]);
  const release = await s.grab(0, 1); await release();
  const rows = await s.rows();
  expect(rows.length).toBe(1);
  expect(rows[0]).toMatchObject({ name: 'eieren' });
  expect(rows[0].amount).toContain('2');
  expect(rows[0].small).toContain('Cake');
  await expect(page.locator('.toast')).toContainText('niet op te tellen');
  noErrors(s.errors);
});

test('slepen: zonder getal telt als 1; afgevinkte boodschappen doen niet mee', async ({ page }) => {
  const s = await setup(page, [{ name: 'ui' }, { name: 'ui', qty: 2 }, { name: 'kaas', checked: true }]);
  const dy = await page.evaluate(() => document.querySelector('.shop-item.done').getBoundingClientRect().top + 15);
  const a = await s.box(0);
  await s.touch('touchStart', a.x, a.y); await page.waitForTimeout(600);
  for (let k = 1; k <= 8; k++) { await s.touch('touchMove', a.x, a.y + (dy - a.y) * k / 8); await page.waitForTimeout(25); }
  expect(await page.locator('.shop-item.done.drop-merge').count()).toBe(0);
  await s.touch('touchEnd'); await page.waitForTimeout(500);
  expect((await s.rows()).map(r => r.name + (r.done ? '*' : ''))).toEqual(['ui', 'ui', 'kaas*']);
  const release = await s.grab(1, 0); await release();   // nu wel: 2 + 1
  const rows = await s.rows();
  expect(rows.length).toBe(2);
  expect(rows[0].amount).toBe('3');
  expect(rows[1]).toMatchObject({ name: 'kaas', done: true });
  noErrors(s.errors);
});

test('slepen: korte tik vinkt nog af, scrollen start geen slepen, plusknop en prullenbak werken', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas' }]);
  // korte tik
  let a = await s.box(0);
  await s.touch('touchStart', a.x, a.y); await page.waitForTimeout(60); await s.touch('touchEnd'); await page.waitForTimeout(300);
  expect((await s.rows()).filter(r => r.done).length).toBe(1);
  await page.waitForTimeout(2200);
  // beweging voor de 450 ms: scrollen, geen slepen
  a = await s.box(0);
  await s.touch('touchStart', a.x, a.y); await s.touch('touchMove', a.x, a.y + 25); await page.waitForTimeout(700);
  expect(await page.locator('.shop-ghost').count()).toBe(0);
  await s.touch('touchEnd'); await page.waitForTimeout(300);
  const before = (await s.rows()).map(r => r.name);
  // plus (ook lang aanhouden) start geen slepen
  const plus = await page.evaluate(() => { const r = document.querySelector('.shop-item:not(.done) [data-q="1"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await s.touch('touchStart', plus.x, plus.y); await page.waitForTimeout(700);
  expect(await page.locator('.shop-ghost').count()).toBe(0);
  await s.touch('touchEnd'); await page.waitForTimeout(300);
  const amount0 = Number((await s.rows())[0].amount);   // vasthouden op de plusknop mag zelf meetellen; slepen start het niet
  await page.locator('.shop-item:not(.done) [data-q="1"]').first().tap();
  await page.waitForTimeout(400);
  expect(Number((await s.rows())[0].amount)).toBe(amount0 + 1);
  await page.locator('.shop-item:not(.done) .shop-del').first().tap(); await page.waitForTimeout(400);
  expect((await s.rows()).filter(r => !r.done).map(r => r.name)).toEqual(before.filter(n => n !== 'appel').slice(1));
  noErrors(s.errors);
});

test('slepen: na het loslaten wordt er niets afgevinkt en niet naar een ander lijstje geveegd', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas' }], { second: true });
  const list = () => page.evaluate(() => document.querySelector('#shopName').textContent);
  const name0 = await list();
  const a = await s.box(0);
  await s.touch('touchStart', a.x, a.y); await page.waitForTimeout(600);
  for (let k = 1; k <= 8; k++) { await s.touch('touchMove', a.x - 40 * k, a.y + 3 * k); await page.waitForTimeout(25); }   // ver naar links
  await s.touch('touchEnd'); await page.waitForTimeout(700);
  expect(await list()).toBe(name0);
  expect((await s.rows()).filter(r => r.done).length).toBe(0);
  // en zonder te bewegen vasthouden en loslaten: ook niets afvinken
  const b = await s.box(1);
  await s.touch('touchStart', b.x, b.y); await page.waitForTimeout(700); await s.touch('touchEnd'); await page.waitForTimeout(500);
  expect((await s.rows()).filter(r => r.done).length).toBe(0);
  expect((await s.rows()).map(r => r.name)).toEqual(['appel', 'melk', 'kaas']);
  noErrors(s.errors);
});

test('slepen: in de wisselstand (verplaatsen naar ander lijstje) kun je niet slepen', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas' }], { second: true });
  await page.click('#shopMove'); await page.waitForTimeout(300);
  const a = await s.box(0);
  await s.touch('touchStart', a.x + 40, a.y); await page.waitForTimeout(700);
  expect(await page.locator('.shop-ghost').count()).toBe(0);
  await s.touch('touchEnd');
  noErrors(s.errors);
});

test('slepen met supermarktroute: tussen boodschappen van een andere afdeling zet hem in die afdeling', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'banaan' }, { name: 'kaas' }, { name: 'melk' }], { route: true });
  const names = () => page.evaluate(() => [...document.querySelectorAll('.shop-item .shop-name')].map(n => n.textContent));
  const order = await names();
  const iA = order.indexOf('appel'), iK = order.indexOf('kaas');
  const release = await s.grab(iA, iK, 'top'); await release();
  const aisle = await page.evaluate(async () => (await DB.get(Shopping.ID)).items.find(i => i.name === 'appel').aisle);
  const aisleKaas = await page.evaluate(async () => (await DB.get(Shopping.ID)).items.find(i => i.name === 'kaas').aisle || null);
  expect(aisle).toBeTruthy();
  expect(aisle).not.toBe('Groente en fruit');
  expect(aisleKaas).toBeNull();
  noErrors(s.errors);
});

test('slepen met supermarktroute: alleen vasthouden en loslaten verandert niets, ook niet onderaan een afdeling', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'banaan' }, { name: 'kaas' }, { name: 'melk' }], { route: true });
  const names = () => page.evaluate(() => [...document.querySelectorAll('.shop-item .shop-name')].map(n => n.textContent));
  const before = await names();
  const db = () => page.evaluate(async () => (await DB.get(Shopping.ID)).items.map(i => i.name + ':' + (i.aisle || '')));
  const dbBefore = await db();
  // Elke boodschap om de beurt vasthouden (ook de onderste van een afdeling en de enige in een afdeling)
  for (let n = 0; n < before.length; n++) {
    const a = await s.box(n);
    await s.touch('touchStart', a.x, a.y); await page.waitForTimeout(600);
    expect(await page.locator('.shop-drop-line:visible').count()).toBe(0);
    await s.touch('touchEnd'); await page.waitForTimeout(400);
  }
  expect(await names()).toEqual(before);
  expect(await db()).toEqual(dbBefore);
  noErrors(s.errors);
});

test('slepen in een lange lijst: onderste zichtbare boodschap vasthouden en loslaten verandert niets (geen meeschuiven)', async ({ page }) => {
  const items = Array.from({ length: 24 }, (_, i) => ({ name: 'artikel ' + (i + 1) }));
  const s = await setup(page, items);
  const db = () => page.evaluate(async () => (await DB.get(Shopping.ID)).items.map(i => i.name + ':' + (i.aisle || '')));
  const dbBefore = await db();
  // De onderste rij die nog boven de tabbalk en het invoerveld zichtbaar is
  const n = await page.evaluate(() => {
    const lim = Math.min(innerHeight, ...['.tabbar', '.shop-fix .shop-add'].map(q => document.querySelector(q)?.getBoundingClientRect().top).filter(t => t > innerHeight / 2));
    const rows = [...document.querySelectorAll('.shop-item:not(.done)')];
    let k = 0; rows.forEach((r, i) => { if (r.getBoundingClientRect().bottom <= lim) k = i; });
    return k;
  });
  const y0 = await page.evaluate(() => scrollY);
  const a = await s.box(n);
  await s.touch('touchStart', a.x, a.y); await page.waitForTimeout(1200);
  expect(await page.evaluate(() => scrollY)).toBe(y0);
  await s.touch('touchEnd'); await page.waitForTimeout(400);
  expect(await db()).toEqual(dbBefore);
  noErrors(s.errors);
});
