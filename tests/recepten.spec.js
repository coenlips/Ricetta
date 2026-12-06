// Recepten: openen, terug naar je plek, vegen, omlaag trekken, kookstand.
const { test, expect } = require('@playwright/test');
const { openApp, scrollTo, pullDown, swipe, title, hash, noErrors } = require('./helpers');

test('recept openen vanuit een gescrold overzicht: overzicht springt niet eerst naar boven', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(300);
  const frames = await page.evaluate(async () => {
    const out = [], t0 = performance.now();
    [...document.querySelectorAll('#cards li a')].find(a => a.getBoundingClientRect().top > 200).click();
    await new Promise(res => { const f = () => { out.push({ list: !!document.querySelector('#cards'), y: Math.round(scrollY) }); performance.now() - t0 < 700 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
    return out;
  });
  expect(frames.filter(f => f.list && f.y < 100), 'overzicht bovenaan te zien').toEqual([]);
  expect(await title(page)).toBeTruthy();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  noErrors(errors);
});

test('terug uit een recept: overzicht weer op dezelfde plek, zonder tussenstap', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(300);
  await page.evaluate(() => [...document.querySelectorAll('#cards li a')].find(a => a.getBoundingClientRect().top > 200).click());
  await page.waitForTimeout(600);
  const frames = await page.evaluate(async () => {
    const out = [], t0 = performance.now();
    document.querySelector('#backBtn').click();
    await new Promise(res => { const f = () => { if (document.querySelector('#cards')) out.push(Math.round(scrollY)); performance.now() - t0 < 1000 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
    return [...new Set(out)];
  });
  expect(frames).toEqual([900]);
  expect(await page.evaluate(() => document.body.classList.contains('tabs-hidden'))).toBe(false);
  noErrors(errors);
});

test('recept uit een menu: terug naar het menu, op dezelfde plek', async ({ page }) => {
  const errors = await openApp(page, { menu: true });
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForTimeout(800);
  await page.evaluate(() => window.scrollTo(0, 500)); await page.waitForTimeout(300);
  await page.evaluate(() => [...document.querySelectorAll('.mm-dish')].find(d => d.getBoundingClientRect().top > 150).click());
  await page.waitForTimeout(700);
  expect(await hash(page)).toMatch(/^#\/r\//);
  await pullDown(page); await page.waitForTimeout(1200);
  expect(await hash(page)).toBe('#/menu/__menu-t');
  expect(await page.evaluate(() => scrollY)).toBe(500);
  noErrors(errors);
});

test('omlaag trekken: kort trekken doet niets, ver trekken gaat terug', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { location.hash = '#/r/x3'; }); await page.waitForTimeout(600);
  await pullDown(page, 40); await page.waitForTimeout(500);
  expect(await hash(page)).toBe('#/r/x3');
  await pullDown(page, 120); await page.waitForTimeout(900);
  expect(await hash(page)).toBe('#/');
  noErrors(errors);
});

test('vegen tussen recepten in de volgorde van het overzicht', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { location.hash = '#/r/x5'; }); await page.waitForTimeout(600);
  await swipe(page, -120); await page.waitForTimeout(600);
  expect(await title(page)).toBe('Recept 06');
  await swipe(page, 120); await page.waitForTimeout(600);
  expect(await title(page)).toBe('Recept 05');
  noErrors(errors);
});

test('dubbel tikken zet de kookstand aan; omlaag trekken in de kookstand zet hem uit', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { location.hash = '#/r/x2'; }); await page.waitForTimeout(600);
  const li = page.locator('.ingredients li[data-i]').nth(1);
  await li.tap(); await page.waitForTimeout(500);
  expect(await page.evaluate(() => !!state.cookMode)).toBe(false);
  await li.tap(); await page.waitForTimeout(80); await li.tap(); await page.waitForTimeout(400);
  expect(await page.evaluate(() => !!state.cookMode)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);   // trekken werkt alleen bovenaan
  await pullDown(page); await page.waitForTimeout(900);
  expect(await page.evaluate(() => !!state.cookMode)).toBe(false);
  expect(await hash(page)).toBe('#/r/x2');
  noErrors(errors);
});

test('recept met een getal of een lege code als id opent gewoon', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await page.evaluate(async () => {
    const base = (await DB.all()).find(r => r.title && !r.type);
    await DB.put({ ...base, id: 12345, title: 'Getal-recept' });
    const db = await new Promise(r => { const q = indexedDB.open('recepten', 1); q.onsuccess = () => r(q.result); });
    await new Promise(r => { const t = db.transaction('recipes', 'readwrite'); t.objectStore('recipes').put({ ...base, id: '', title: 'Leeg-recept' }); t.oncomplete = r; });
    await loadRecipes(); renderList();
  });
  for (const name of ['Getal-recept', 'Leeg-recept']) {
    await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(500);
    await page.evaluate(n => [...document.querySelectorAll('#cards li a')].find(a => a.textContent.includes(n)).click(), name);
    await page.waitForTimeout(700);
    expect(await title(page)).toBe(name);
  }
  expect(await page.$('.trace-box')).toBeNull();
  noErrors(errors);
});

test('bovenbalk en tabbalk: weg bij naar beneden scrollen, terug bij terugscrollen en bij een ander scherm', async ({ page }) => {
  const errors = await openApp(page);
  await scrollTo(page, 600);
  expect(await page.evaluate(() => document.body.classList.contains('tabs-hidden'))).toBe(true);
  await scrollTo(page, 540, 15);
  expect(await page.evaluate(() => document.body.classList.contains('tabs-hidden'))).toBe(false);
  await scrollTo(page, 900);
  await page.evaluate(() => [...document.querySelectorAll('#cards li a')].find(a => a.getBoundingClientRect().top > 250).click());
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => document.body.classList.contains('tabs-hidden'))).toBe(false);
  noErrors(errors);
});

test('sorteren: naam heen en terug, datum, meest bekeken', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await page.evaluate(async () => {
    const all = await DB.all();
    for (const [i, r] of all.filter(x => x.id.startsWith('x')).entries()) await DB.put({ ...r, createdAt: 1000 + i });   // x2 is het nieuwst
    await loadRecipes(); renderList();
  });
  const order = () => page.evaluate(() => state.listOrder.filter(id => id.startsWith('x')).join(','));
  const pick = async k => { if (!(await page.isVisible('.sort-pop'))) await page.click('#sortToggle'); await page.click(`[data-sort=${k}]`); await page.waitForTimeout(250); };
  await pick('date');
  expect(await order()).toBe('x2,x1,x0');
  await pick('date');   // nog eens: oudste eerst
  expect(await order()).toBe('x0,x1,x2');
  await pick('name');
  expect(await order()).toBe('x0,x1,x2');
  await pick('name');   // nog eens: Z tot A
  expect(await order()).toBe('x2,x1,x0');
  expect(await page.isVisible('.sort-pop')).toBe(true);   // menu blijft open om snel te wisselen
  await page.mouse.click(5, 500); await page.waitForTimeout(200);
  expect(await page.isVisible('.sort-pop')).toBe(false);   // ernaast tikken sluit het
  await page.reload(); await page.waitForTimeout(800);   // keuze blijft bewaard op dit toestel
  expect(await order()).toBe('x2,x1,x0');
  await page.mouse.click(5, 500); await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/r/x1'; }); await page.waitForTimeout(500);
  await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(500);
  await pick('views');
  expect((await order()).split(',')[0]).toBe('x1');
  expect(errors).toEqual([]);
});

test('ingrediënten delen: alleen wat niet is afgevinkt', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => {
    window.__shared = null;
    navigator.share = async d => { window.__shared = d; };
  });
  await page.locator('#cards li a').first().click();
  await page.waitForSelector('#ingShareBtn');
  const items = page.locator('.ingredients li[data-i]');
  const n = await items.count();
  const first = (await items.nth(0).textContent()).trim(), second = (await items.nth(1).textContent()).trim();
  await items.nth(0).click(); await items.nth(1).click();
  await page.click('#ingShareBtn');
  const shared = await page.evaluate(() => window.__shared);
  expect(shared, 'gedeeld').toBeTruthy();
  const bullets = shared.text.split('\n').filter(l => l.startsWith('• '));
  expect(bullets.length).toBe(n - 2);
  expect(shared.text).not.toContain('• ' + first);
  expect(shared.text).not.toContain('• ' + second);
  expect(shared.text.split('\n')[0]).toContain(await title(page));
  await page.screenshot({ path: 'test-results/ingredienten-delen.png' });
  noErrors(errors);
});

test('wekker-icoon onder de foto opent de kookwekker', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('#cards li a').first().click();
  const btn = page.locator('.crumb-row:visible [data-timer]').first();
  await btn.click();
  await expect(page.locator('.sheet')).toBeVisible();
  await page.screenshot({ path: 'test-results/wekker-icoon.png' });
  noErrors(errors);
});

test('overzicht op Verrassend: omlaag trekken sorteert opnieuw', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ricetta-sort-narrow', JSON.stringify({ mode: 'random', dir: 1 })));
  const errors = await openApp(page);
  await expect(page.locator('#surprise')).toHaveCount(1);
  const order = () => page.locator('#cards li a').evaluateAll(as => as.map(a => a.getAttribute('href')).join());
  const before = await order();
  await pullDown(page);
  await expect.poll(order, { timeout: 3000 }).not.toBe(before);
  noErrors(errors);
});

test('iPhone: uitgelicht recept alleen bij Verrassend', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ricetta-sort-narrow', JSON.stringify({ mode: 'random', dir: 1 })));
  const errors = await openApp(page);
  await expect(page.locator('#cards .card-feat')).toHaveCount(1);
  await expect(page.locator('#cards > li').first().locator('.card-feat')).toHaveCount(1);
  await page.evaluate(() => { localStorage.setItem('ricetta-sort-narrow', JSON.stringify({ mode: 'name', dir: 1 })); renderCards(); });
  await expect(page.locator('#cards .card-feat')).toHaveCount(0);
  noErrors(errors);
});
