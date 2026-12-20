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

test('slepen: korte tik vinkt nog af, scrollen start geen slepen, aantal en vegen werken', async ({ page }) => {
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
  // het aantal (ook lang aanhouden) start geen slepen
  const plus = await page.evaluate(() => { const r = document.querySelector('.shop-item:not(.done) .shop-qty b').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await s.touch('touchStart', plus.x, plus.y); await page.waitForTimeout(700);
  expect(await page.locator('.shop-ghost').count()).toBe(0);
  await s.touch('touchEnd'); await page.waitForTimeout(300);
  const amount0 = Number((await s.rows())[0].amount);   // vasthouden op het aantal mag zelf meetellen; slepen start het niet
  // plus en min zijn pas na een tik op het aantal te zien; dan werkt de plusknop
  await page.locator('.shop-item:not(.done) .shop-qty b').first().tap();
  await page.waitForTimeout(400);
  expect(Number((await s.rows())[0].amount)).toBe(amount0 + 1);
  await page.locator('.shop-item:not(.done) [data-q="1"]').first().tap();
  await page.waitForTimeout(400);
  expect(Number((await s.rows())[0].amount)).toBe(amount0 + 2);
  // verwijderen: ver naar links vegen (geen prullenbakje meer)
  const d = await s.box(0);
  await s.touch('touchStart', d.x + 100, d.y);
  for (let k = 1; k <= 8; k++) { await s.touch('touchMove', d.x + 100 - 40 * k, d.y); await page.waitForTimeout(25); }
  await s.touch('touchEnd'); await page.waitForTimeout(700);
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

// ---------- Ongedaan maken na samenvoegen ----------
const dbItems = (page, id) => page.evaluate(async id => (await DB.get(id || Shopping.ID)).items.map(i => ({ id: i.id, name: i.name, qty: i.qty, unit: i.unit, from: i.from, checked: i.checked })), id);
const undoBtn = page => page.locator('.toast.show .toast-act');

test('ongedaan maken: na samenvoegen komt alles terug (naam, hoeveelheid, recepten, volgorde), ook na herladen', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'ui', qty: 1, sing: true, from: ['Soep'] }, { name: 'melk', qty: 1, unit: 'l' }, { name: 'uien', qty: 2, from: ['Pasta', 'Soep'] }, { name: 'brood' }]);
  const before = await dbItems(page);
  const release = await s.grab(3, 1); await release();   // uien op ui
  expect((await s.rows()).length).toBe(4);
  await expect(undoBtn(page)).toHaveText('Ongedaan maken');
  await undoBtn(page).tap(); await page.waitForTimeout(500);
  expect(await dbItems(page)).toEqual(before);
  const rows = await s.rows();
  expect(rows.map(r => r.name)).toEqual(['appel', 'ui', 'melk', 'uien', 'brood']);
  expect(rows[1].small).toContain('Soep'); expect(rows[1].small).not.toContain('Pasta');
  expect(rows[3].amount).toBe('2'); expect(rows[3].small).toContain('Pasta');
  await expect(page.locator('.toast.show')).toHaveCount(0);   // melding is weg na tikken
  await page.reload(); await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd'); await page.waitForTimeout(500);
  expect((await s.rows()).map(r => r.name)).toEqual(['appel', 'ui', 'melk', 'uien', 'brood']);
  expect(await dbItems(page)).toEqual(before);
  noErrors(s.errors);
});

test('ongedaan maken: ook bij verschillende eenheden (niet opgeteld) komen beide terug', async ({ page }) => {
  const s = await setup(page, [{ name: 'bloem', qty: 200, unit: 'g', from: ['Cake'] }, { name: 'eieren', qty: 2, unit: 'stuks' }, { name: 'melk' }]);
  const before = await dbItems(page);
  const release = await s.grab(0, 1); await release();
  await expect(page.locator('.toast.show')).toContainText('niet op te tellen');
  await undoBtn(page).tap(); await page.waitForTimeout(500);
  expect(await dbItems(page)).toEqual(before);
  expect((await s.rows()).map(r => r.name)).toEqual(['bloem', 'eieren', 'melk']);
  noErrors(s.errors);
});

test('ongedaan maken: gesleepte onderaan, bovenaan en afgevinkte items blijven op hun plek', async ({ page }) => {
  const s = await setup(page, [{ name: 'a' }, { name: 'ui', qty: 1 }, { name: 'b' }, { name: 'ui', qty: 3 }, { name: 'kaas', checked: true }]);
  const before = await dbItems(page);
  let release = await s.grab(3, 1); await release();
  await undoBtn(page).tap(); await page.waitForTimeout(500);
  expect(await dbItems(page)).toEqual(before);
  release = await s.grab(1, 3); await release();   // andersom: bovenste op onderste
  await undoBtn(page).tap(); await page.waitForTimeout(500);
  expect(await dbItems(page)).toEqual(before);
  noErrors(s.errors);
});

test('ongedaan maken: de melding blijft ruim 5 s staan, daarna weg; zonder tikken blijft het samengevoegd', async ({ page }) => {
  const s = await setup(page, [{ name: 'ui', qty: 1 }, { name: 'ui', qty: 2 }]);
  const release = await s.grab(1, 0); await release();
  await page.waitForTimeout(4500);
  await expect(page.locator('.toast.show')).toHaveCount(1);
  await page.waitForTimeout(2200);
  await expect(page.locator('.toast.show')).toHaveCount(0);
  expect(await page.locator('.toast').evaluate(t => getComputedStyle(t).pointerEvents)).toBe('none');
  expect((await s.rows()).length).toBe(1);
  noErrors(s.errors);
});

test('gewone melding: geen knop, 2,2 s, niet klikbaar; en na een undo-melding blijft er geen knop of klikbaarheid hangen', async ({ page }) => {
  const s = await setup(page, [{ name: 'ui', qty: 1 }, { name: 'ui', qty: 2 }, { name: 'melk' }]);
  await page.evaluate(() => toast('Hallo'));
  expect(await page.locator('.toast .toast-act').count()).toBe(0);
  expect(await page.locator('.toast').evaluate(t => getComputedStyle(t).pointerEvents)).toBe('none');
  await page.waitForTimeout(2600);
  await expect(page.locator('.toast.show')).toHaveCount(0);
  // undo-melding, dan meteen een gewone melding erover
  const release = await s.grab(1, 0); await release();
  await expect(undoBtn(page)).toHaveCount(1);
  await page.evaluate(() => toast('Iets anders'));
  await expect(page.locator('.toast')).toHaveText('Iets anders');
  expect(await page.locator('.toast .toast-act').count()).toBe(0);
  expect(await page.locator('.toast').evaluate(t => t.classList.contains('has-act') || getComputedStyle(t).pointerEvents !== 'none')).toBe(false);
  await page.waitForTimeout(2600);   // gewone timer (2,2 s), niet de 6 s van de undo
  await expect(page.locator('.toast.show')).toHaveCount(0);
  expect((await s.rows()).length).toBe(2);   // en er is niets teruggedraaid
  noErrors(s.errors);
});

test('ongedaan maken: eerst naar een ander lijstje wisselen en dan tikken zet het terug in het juiste lijstje', async ({ page }) => {
  const s = await setup(page, [{ name: 'ui', qty: 1, from: ['Soep'] }, { name: 'ui', qty: 2 }, { name: 'melk' }], { second: true });
  const first = await page.evaluate(() => Shopping.ID);
  const before = await dbItems(page, first);
  const release = await s.grab(1, 0); await release();
  await expect(undoBtn(page)).toHaveCount(1);
  const tweede = await page.evaluate(async () => { const l = (await DB.all()).find(x => x.type === 'shoplist' && x.id !== Shopping.ID); return l ? l.id : null; });
  expect(tweede).toBeTruthy();
  await page.evaluate(async id => { await Shopping.switchTo(id); }, tweede);
  await undoBtn(page).tap(); await page.waitForTimeout(600);
  expect(await dbItems(page, first)).toEqual(before);
  expect(await dbItems(page, tweede)).toEqual([]);   // niets in het andere lijstje terechtgekomen
  noErrors(s.errors);
});

test('ongedaan maken: knop leesbaar en goed te tikken in licht en donker (schermafbeeldingen)', async ({ page }) => {
  const s = await setup(page, [{ name: 'ui', qty: 1, from: ['Soep'] }, { name: 'ui', qty: 2 }, { name: 'melk' }]);
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    const release = await s.grab(1, 0); await release();
    await expect(undoBtn(page)).toHaveCount(1);
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const b = document.querySelector('.toast-act'), t = document.querySelector('.toast');
      const r = b.getBoundingClientRect(), tr = t.getBoundingClientRect();
      const c = el => getComputedStyle(el);
      return { w: r.width, h: r.height, left: tr.left, right: tr.right, bottom: tr.bottom, vw: innerWidth, vh: innerHeight, color: c(b).color, bg: c(t).backgroundColor, fs: c(b).fontSize, ta: c(b).touchAction };
    });
    expect(m.h).toBeGreaterThanOrEqual(30);   // klein maar niet onbruikbaar; zie rapport voor 44 pt
    expect(m.left).toBeGreaterThanOrEqual(0); expect(m.right).toBeLessThanOrEqual(m.vw); expect(m.bottom).toBeLessThanOrEqual(m.vh);
    expect(m.color).not.toBe('rgba(0, 0, 0, 0)'); expect(m.color).not.toBe(m.bg);
    expect(m.ta).toBe('manipulation');
    const dir = process.env.SHOTS_DIR || '/tmp/shots-slepen';
    require('fs').mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/undo-melding-${scheme}.png` });
    await undoBtn(page).tap(); await page.waitForTimeout(500);
    expect((await s.rows()).length).toBe(3);
  }
  noErrors(s.errors);
});
