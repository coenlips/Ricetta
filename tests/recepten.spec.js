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
  const items = page.locator('.ingredients li[data-i]:not(.tool)');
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

test('wekker in de verzamelknop opent de kookwekker', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('#cards li a').first().click();
  await page.click('[data-more]');
  await page.locator('.acts-pop').getByText('Kookwekker zetten').click();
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
  await expect.poll(order, { timeout: 2500 }).not.toBe(before);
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

test('recept aanpassen met je eigen AI: vraag kopiëren, antwoord plakken, bewaren als nieuw recept', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { window.__clip = ''; navigator.clipboard.writeText = async t => { window.__clip = t; }; });
  await page.locator('#cards li a').first().click();
  await page.waitForSelector('.detail-title');
  const orig = await page.evaluate(() => location.hash.split('/').pop());
  const before = await page.evaluate(async () => (await DB.all()).length);
  await page.click('[data-more]');
  await page.locator('.acts-pop').getByText('Aanpassen met AI').click();
  await page.click('[data-wish="Vegetarisch"]');
  await page.fill('#adText', 'zonder wijn');
  await page.screenshot({ path: 'test-results/aanpassen-1.png' });
  await page.click('#adCopy');
  const clip = await page.evaluate(() => window.__clip);
  expect(clip).toContain('Wat ik wil: vegetarisch; zonder wijn.');
  expect(clip).toContain(await title(page));
  await page.waitForSelector('#adAnswer');
  await page.fill('#adAnswer', 'Hier is je recept:\n```json\n' + JSON.stringify({
    title: 'Testrecept vega', summary: 'Kip vervangen door kikkererwten.', servings: 2, diet: 'vegetarisch',
    ingredients: [{ text: '400 g kikkererwten', replaces: '400 g kip' }, { text: '1 ui' }], removed: ['1 dl witte wijn'],
    steps: [{ text: 'Bak de ui.' }, { text: 'Voeg de kikkererwten toe.', changed: true }],
  }) + '\n```');
  await page.click('#adShow');
  await expect(page.locator('.ad-new').first()).toBeVisible();
  await expect(page.locator('.ad-old', { hasText: '400 g kip' })).toBeVisible();
  await page.screenshot({ path: 'test-results/aanpassen-2.png' });
  await page.click('#adNew');
  await page.waitForTimeout(600);
  expect(await title(page)).toBe('Testrecept vega');
  const r = await page.evaluate(async () => DB.get(location.hash.split('/').pop()));
  expect(r.id).not.toBe(orig);
  expect(r.diet).toBe('vegetarisch');
  expect(r.ingredients).toBe('400 g kikkererwten\n1 ui');
  expect(r.notes).toContain('Kip vervangen door kikkererwten.');
  expect(await page.evaluate(async () => (await DB.all()).length)).toBe(before + 1);
  expect((await page.evaluate(async id => DB.get(id), orig)).title).not.toBe('Testrecept vega');
  noErrors(errors);
});

test('voedingswaarde: aanzetten in Instellingen, blok bij een recept, koppeling zelf kiezen', async ({ page }) => {
  const errors = await openApp(page);
  // Hoeveelheden omrekenen naar gram
  const parsed = await page.evaluate(() => ['250 g pancetta', '2 tenen knoflook', '1 blik (400 g) tomaten', '2 dl witte wijn', '1 el olijfolie', '2 uien', '1,5 kg aardappels', 'peper en zout']
    .map(l => { const p = Nutri.parse(l); return [p.name, p.grams == null ? null : Math.round(p.grams), p.guess]; }));
  expect(parsed).toEqual([['pancetta', 250, false], ['knoflook', 10, true], ['tomaten', 400, false], ['witte wijn', 200, false], ['olijfolie', 14, true], ['uien', 200, true], ['aardappels', 1500, false], ['peper en zout', null, false]]);
  await page.evaluate(() => { location.hash = '#/r/x0'; }); await page.waitForTimeout(500);
  expect(await page.locator('.nv').count(), 'staat standaard uit').toBe(0);
  await page.evaluate(() => { location.hash = '#/settings/koken'; }); await page.waitForTimeout(500);
  await page.locator('label:has(#nutriToggle)').click();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => AppSettings.data.nutrition)).toBe(true);
  const id = await page.evaluate(async () => {
    await DB.put({ id: 'nv1', title: 'Pasta test', servings: 4, ingredients: '# Saus\n250 g pancetta\n2 uien\n400 g rundergehakt\n1 blik (400 g) tomaten\nscheutje melk\npeper en zout\n# Pasta\n400 g pasta\n# Benodigdheden\nGrote pan', steps: 'Koken.', createdAt: Date.now() });
    await loadRecipes(); location.hash = '#/r/nv1'; return 'nv1';
  });
  await page.waitForSelector('.nv-big');
  const kcal = +(await page.locator('.nv-big b').first().textContent());
  // Met de echte NEVO-tabel: rookspek, ui, rundergehakt, tomaat, halfvolle melk en pasta, voor 4 porties
  expect(Math.abs(kcal - 1045)).toBeLessThanOrEqual(3);
  await expect(page.locator('.nv-foot')).toContainText('6 van 6');

  // Gekoppeld onderdeel: voedingswaarde komt uit dat recept
  const part = await page.evaluate(async () => {
    await DB.put({ id: 'nvh', title: 'Oubliehoorntjes', servings: 10, ingredients: '100 g bloem\n100 g suiker', steps: 'Bakken.', createdAt: Date.now() });
    await DB.put({ id: 'nvi', title: 'IJs test', servings: 5, ingredients: '500 g yoghurt\n5 oubliehoorntjes', steps: 'Draaien.', links: [{ id: 'nvh', kind: 'part' }], createdAt: Date.now() });
    await loadRecipes();
    const all = Nutri.compute(recipeById('nvh')), c = Nutri.compute(recipeById('nvi'));
    const it = c.items.find(i => i.part);
    return { ok: c.ok, of: c.of, share: it && it.share, part: Math.round(all.tot.kcal * 0.5), got: Math.round(it.sub.tot.kcal * it.share) };
  });
  expect(part.ok).toBe(2); expect(part.of).toBe(2); expect(part.share).toBe(0.5); expect(part.got).toBe(part.part);
  await page.evaluate(() => { location.hash = '#/r/nvi'; }); await page.waitForSelector('.nv-big');
  await page.locator('[data-nv-more]').click();
  await expect(page.locator('.nv-li').nth(1)).toContainText('uit het recept Oubliehoorntjes · 5 van 10 porties');
  await page.screenshot({ path: 'test-results/voedingswaarde-onderdeel.png' });
  await page.locator('[data-close]').last().click(); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/r/nv1'; }); await page.waitForSelector('.nv-big');
  await page.locator('.nv').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/voedingswaarde-1.png' });
  // Inklappen: alleen de kop met het aantal kcal blijft; dat blijft zo bij een ander recept
  await page.click('[data-nv-toggle]');
  await expect(page.locator('.nv-big')).toBeHidden();
  await expect(page.locator('.nv-h')).toContainText(`${kcal} kcal per portie`);
  await page.waitForTimeout(300); await page.screenshot({ path: 'test-results/voedingswaarde-dicht.png' });
  await page.evaluate(() => { location.hash = '#/r/x0'; }); await page.waitForTimeout(400);
  await page.evaluate(() => { location.hash = '#/r/nv1'; }); await page.waitForSelector('.nv-h');
  await expect(page.locator('.nv-big')).toBeHidden();
  // Kookstand: geen voedingswaarde
  await page.locator('body > .cook-fab').click();
  await expect(page.locator('body')).toHaveClass(/\bcook\b/);
  await expect(page.locator('#nutri')).toBeHidden();
  await page.locator('#cookOff').click();
  await expect(page.locator('#nutri')).toBeVisible();
  await page.click('[data-nv-toggle]');
  await expect(page.locator('.nv-big')).toBeVisible();
  await page.click('[data-nv-more]');
  await expect(page.locator('.nv-li', { hasText: '250 g pancetta' })).toContainText('Spek rook-');
  await expect(page.locator('.nv-note')).toContainText('NEVO-online versie 2025/9.0');
  await expect(page.locator('.nv-li', { hasText: 'peper en zout' })).toContainText('Telt niet mee');
  await expect(page.locator('.nv-li', { hasText: 'Grote pan' })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/voedingswaarde-2.png' });
  // Zelf kiezen: uien → gebakken ui
  await page.locator('.nv-li', { hasText: '2 uien' }).click();
  await page.fill('#nvQ', 'ui gebakken');
  await page.locator('.nv-res', { hasText: 'Ui gebakken in plantaardige olie' }).click();
  await expect(page.locator('.nv-li', { hasText: '2 uien' })).toContainText('Ui gebakken');
  expect(await page.evaluate(async () => (await DB.get('nv1')).nutri)).toEqual({ ui: '1393' });
  // Kaartje in het overzicht: calorieën per portie
  await page.evaluate(() => { document.querySelector('.sheet-backdrop')?.remove(); location.hash = '#/'; });
  await page.waitForTimeout(600);
  const card = page.locator('#cards a[href="#/r/nv1"] .nv-kcal');
  await expect(card).toBeVisible();
  await expect(card).toHaveText(/^( · )?\d+ kcal$/);
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/voedingswaarde-kaartje.png' });
  await page.evaluate(async () => { await Nutri.set(false); location.hash = '#/menus'; }); await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(500);
  expect(await page.locator('#cards .nv-kcal').count(), 'uit = geen calorieën op de kaartjes').toBe(0);
  noErrors(errors);
});

test('rondleiding: laatste stap vraagt of je de voedingswaarde wilt zien', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => openOnboarding({ id: 1, name: 'Test' }, true));
  for (let n = 0; n < 8 && !(await page.locator('.ob h2', { hasText: 'voedingswaarde' }).count()); n++) await page.click('.ob-skip');
  await expect(page.locator('.ob h2')).toHaveText('Wil je de voedingswaarde zien?');
  await expect(page.locator('.ob-opt.on')).toContainText('Nee, liever niet');
  await page.locator('.ob-opt[data-v="yes"]').click();
  await page.screenshot({ path: 'test-results/rondleiding-voeding.png' });
  await expect(page.locator('.ob-next')).toHaveText('Aan de slag');
  await page.click('.ob-next');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => AppSettings.data.nutrition)).toBe(true);
  expect(await page.locator('.ob').count()).toBe(0);
  noErrors(errors);
});

test('menu-overzicht: kaartjes met datumblok, aftellen en gerechten als rondjes', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(async () => {
    const d = new Date(); d.setDate(d.getDate() + 13);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await DB.put({ id: '__menu-a', type: 'menu', kind: 'kerst', title: 'Kerst test', date: iso, persons: 10, dishes: ['x0', 'x1', 'x2', 'x3'].map(id => ({ id, course: 'Hoofdgerecht' })), createdAt: 1 });
    await DB.put({ id: '__menu-b', type: 'menu', kind: 'etentje', title: 'Zonder datum', date: '', persons: 4, dishes: [{ id: 'x4', course: 'Voorgerecht' }], createdAt: 2 });
    location.hash = '#/menus';
  });
  await page.waitForSelector('.mm-item');
  const a = page.locator('.mm-item[data-mid="__menu-a"]');
  await expect(a.locator('.mm-dt b')).toHaveText(/^\d+$/);
  await expect(a).toContainText('nog 13 dagen');
  await expect(a.locator('.mm-stack img')).toHaveCount(4);
  await expect(a).toContainText('4 gerechten');
  const b = page.locator('.mm-item[data-mid="__menu-b"]');
  await expect(b.locator('.mm-dt.nodate')).toContainText('🍷');
  await expect(b).toContainText('Nog geen datum · 4 personen');
  await page.screenshot({ path: 'test-results/menu-kaartjes.png' });
  // Ruim: knop in de bovenbalk, blijft onthouden
  await page.click('#mmView');
  await page.waitForSelector('.mm-big');
  await expect(page.locator('.mm-big[data-mid="__menu-a"] .mm-cd')).toHaveText('nog 13 dagen');
  await expect(page.locator('.mm-big[data-mid="__menu-a"] .mm-mos img')).toHaveCount(3);
  await expect(page.locator('.mm-big[data-mid="__menu-b"]')).toContainText('Nog geen datum');
  await page.screenshot({ path: 'test-results/menu-kaartjes-ruim.png' });
  await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForSelector('.mm-big');
  await page.click('#mmView'); await page.waitForSelector('.mm-item');
  expect(await page.locator('.mm-big').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('verrassing: 5× op de vork tikken draait spaghetti, sliertje is weg te vegen', async ({ page }) => {
  const errors = await openApp(page, { recipes: 4 });
  const fork = await page.evaluate(() => {
    const h1 = document.getElementById('title'), r = h1.getBoundingClientRect(), cs = getComputedStyle(h1);
    return { x: r.left + parseFloat(cs.paddingLeft) + 3, y: r.top + r.height / 2 };
  });
  await page.mouse.click(fork.x, fork.y);
  await expect(page.locator('#title.egg-wig')).toHaveCount(1);   // de vork wiebelt bij elke tik
  await expect(page.locator('.eg-ring')).toHaveCount(1);       // met een rood kringetje
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(120); await page.mouse.click(fork.x, fork.y); }
  await expect(page.locator('.egg.on')).toHaveCount(1);
  await expect(page.locator('body.egg-out')).toHaveCount(1);
  // nog twee tikken direct erna slaan de animatie niet over
  for (let i = 0; i < 2; i++) { await page.waitForTimeout(120); await page.mouse.click(fork.x, fork.y); }
  await page.mouse.click(200, 400);
  await page.waitForTimeout(3300);
  await page.screenshot({ path: 'test-results/egg-midden.png' });
  // het nestje landt op het bord
  await expect(page.locator('.eg-buon')).toHaveCSS('opacity', '1');
  // na afloop: vork terug in het logo, sliertje ligt onderaan boven de tabbalk
  await expect(page.locator('.egg.on')).toHaveCount(0, { timeout: 6000 });
  await expect(page.locator('body.egg-out')).toHaveCount(0);
  const n = page.locator('.eg-nood.on');
  await expect(n).toHaveCount(1);
  await page.waitForTimeout(800);
  const box = await n.boundingBox(), tb = await page.locator('.tabbar').boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(tb.y + 2);
  await page.screenshot({ path: 'test-results/egg-sliertje.png' });
  // wegvegen
  await page.mouse.move(box.x + 95, box.y + 34); await page.mouse.down();
  await page.mouse.move(box.x + 250, box.y + 10, { steps: 6 }); await page.mouse.up();
  await expect(n).toHaveCount(0);
  noErrors(errors);
});

test('kookknop: pil met Start koken, rondje na scrollen of 1,5 seconde, weer pil bij opnieuw openen', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { location.hash = '#/r/x1'; });
  const fab = page.locator('body > .cook-fab');
  await expect(fab).toBeVisible();
  await expect(fab.locator('.cf-label')).toHaveText('Start koken');
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-results/cookfab-pil.png' });
  expect((await fab.boundingBox()).width).toBeGreaterThan(120);
  await scrollTo(page, 300);
  await expect(fab).toHaveClass(/mini/);
  await page.waitForTimeout(400);
  expect(Math.round((await fab.boundingBox()).width)).toBeLessThan(60);
  await page.screenshot({ path: 'test-results/cookfab-rond.png' });
  await page.evaluate(() => { location.hash = '#/r/x2'; });
  await page.waitForTimeout(400);
  await expect(page.locator('body > .cook-fab')).not.toHaveClass(/mini/);
  // Zonder scrollen klapt hij na 1,5 seconde in
  await expect(page.locator('body > .cook-fab')).toHaveClass(/mini/, { timeout: 2500 });
  // Terug naar de lijst en hetzelfde recept opnieuw open: weer een pil
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/r/x2'; });
  await expect(page.locator('body > .cook-fab')).toBeVisible();
  await expect(page.locator('body > .cook-fab')).not.toHaveClass(/mini/);
  noErrors(errors);
});

test('plusknop: pil met Voeg toe bij Recepten en Menu\'s, na 1,5 seconde een rondje, weer pil als je terugkomt', async ({ page }) => {
  const errors = await openApp(page);
  const fab = page.locator('#addBtn');
  await expect(fab).toBeVisible();
  await expect(fab.locator('.cf-label')).toHaveText('Voeg toe');
  await page.waitForTimeout(500);
  expect((await fab.boundingBox()).width).toBeGreaterThan(120);
  await page.screenshot({ path: 'test-results/plus-pil.png' });
  await expect(fab).toHaveClass(/mini/, { timeout: 2500 });
  await page.waitForTimeout(400);
  expect(Math.round((await fab.boundingBox()).width)).toBeLessThan(60);
  // Naar Menu's: weer een pil, met de stolp
  await page.evaluate(() => { location.hash = '#/menus'; });
  await expect(fab).toHaveAttribute('data-mode', 'menu');
  await expect(fab).not.toHaveClass(/mini/);
  await expect(fab).toHaveClass(/mini/, { timeout: 2500 });
  // Recept open en terug naar Recepten: weer een pil; scrollen maakt hem rond
  await page.evaluate(() => { location.hash = '#/r/x1'; });
  await expect(page.locator('body > .cook-fab')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/'; });
  await expect(fab).toBeVisible();
  await expect(fab).not.toHaveClass(/mini/);
  await page.waitForTimeout(700);
  await scrollTo(page, 300);
  await expect(fab).toHaveClass(/mini/, { timeout: 1500 });
  noErrors(errors);
});

test('verrassing staat uit als animaties uit staan', async ({ page }) => {
  const errors = await openApp(page, { recipes: 4 });
  await page.evaluate(() => Anim.set(false));
  const fork = await page.evaluate(() => {
    const h1 = document.getElementById('title'), r = h1.getBoundingClientRect(), cs = getComputedStyle(h1);
    return { x: r.left + parseFloat(cs.paddingLeft) + 3, y: r.top + r.height / 2 };
  });
  for (let i = 0; i < 5; i++) { await page.mouse.click(fork.x, fork.y); await page.waitForTimeout(120); }
  await page.waitForTimeout(400);
  await expect(page.locator('.eg-ring')).toHaveCount(0);
  await expect(page.locator('.egg.on')).toHaveCount(0);
  noErrors(errors);
});

test('Eet smakelijk na de laatste stap, niet als animaties uit staan', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  const finish = async () => {
    await page.evaluate(() => { location.hash = '#/r/x1'; });
    await page.locator('body > .cook-fab').click();
    await expect(page.locator('body')).toHaveClass(/\bcook\b/);
    await page.evaluate(() => { const s = [...document.querySelectorAll('[data-s]')].pop(); s.click(); s.click(); });
  };
  await finish();
  await expect(page.locator('#bonApp')).not.toHaveAttribute('hidden', '');
  await page.locator('#cookOff').click();
  await page.evaluate(() => { Anim.set(false); location.hash = '#/'; });
  await page.waitForTimeout(300);
  await finish();
  await page.waitForTimeout(300);
  await expect(page.locator('#bonApp')).toHaveAttribute('hidden', '');
  noErrors(errors);
});

test('kookstand: rood terugpijltje naast Ingrediënten/Bereiding sluit de kookstand; op de iPad het kruisje', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/r/x1'; });
  await page.locator('body > .cook-fab').click();
  const back = page.locator('#cookBack'), seg = page.locator('#cookSwitch .segmented');
  await expect(back).toBeVisible();
  const b = await back.boundingBox(), s = await seg.boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44);
  expect(b.x + b.width).toBeLessThanOrEqual(s.x);
  expect(s.x + s.width).toBeLessThanOrEqual(page.viewportSize().width - 16);
  await page.locator('#cookSwitch [data-tab=steps]').click();
  await page.waitForTimeout(300); await page.screenshot({ path: 'test-results/kookstand-terugpijltje.png' });
  await back.click();
  await expect.poll(() => page.evaluate(() => document.body.classList.contains('cook'))).toBe(false);
  await expect(page.locator('#cookSwitch')).toBeHidden();
  expect(await page.evaluate(() => location.hash)).toBe('#/r/x1');
  // iPad staand: geen dubbele knop, daar staat het kruisje
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.evaluate(() => setCookMode(true));
  await expect(seg).toBeVisible();
  await expect(back).toBeHidden();
  await expect(page.locator('#cookClose')).toBeVisible();
  noErrors(errors);
});

test('kookstand: twee keer tikken op het terugpijltje blijft bij het recept', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/r/x1'; });
  await page.locator('body > .cook-fab').click();
  const b = await page.locator('#cookBack').boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.touchscreen.tap(x, y); await page.waitForTimeout(200); await page.touchscreen.tap(x, y);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => document.body.classList.contains('cook'))).toBe(false);
  expect(await page.evaluate(() => location.hash)).toBe('#/r/x1');
  noErrors(errors);
});

test('kookstand op de iPhone: lopende wekkers staan nooit over de portieknoppen; past het niet, dan een eigen regel', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/r/x1'; });
  await page.locator('body > .cook-fab').click();
  const measure = () => page.evaluate(() => {
    const box = e => e.getBoundingClientRect(), vis = e => box(e).width > 0;
    const timers = [...document.querySelectorAll('.topbar .timer')].filter(vis).map(box);
    const knobs = [...document.querySelectorAll('#cookTabs > *')].filter(vis).map(box);
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    return { timers: timers.length, overlap: timers.some(t => knobs.some(k => hit(t, k))), sameRow: timers.every(t => t.top < knobs[0].bottom && t.bottom > knobs[0].top),
      out: [...timers, ...knobs].some(r => r.left < 0 || r.right > innerWidth), under: box(document.querySelector('#cookSwitch')).top >= Math.max(...timers.map(t => t.bottom)) };
  });
  for (const n of [1, 2]) {
    await page.evaluate(n => Timers.start(n === 1 ? 180 : 5, 'W' + n), n);
    for (const width of [320, 360, 375, 390, 430]) {
      await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(150);
      // één wekker past vanaf 375 naast de knoppen; met twee wekkers komt er een regel bij
      expect({ width, ...await measure() }).toEqual({ width, timers: n, overlap: false, sameRow: n === 1 && width >= 375, out: false, under: true });
    }
  }
  noErrors(errors);
});

test('vergrootglas: zoekveld krijgt meteen focus, dichtklappen haalt de focus weg', async ({ page }) => {
  const errors = await openApp(page);
  const open = await page.getAttribute('#filterToggle', 'aria-expanded');
  if (open === 'true') { await page.click('#filterToggle'); await page.waitForTimeout(400); }
  await page.click('#filterToggle');
  await expect(page.locator('#q')).toBeFocused();
  await page.keyboard.type('ragu');
  await expect(page.locator('#q')).toHaveValue('ragu');
  await page.keyboard.press('Enter');
  await expect(page.locator('#q')).not.toBeFocused();
  await expect(page.locator('#q')).toHaveValue('ragu');
  await page.click('#q');
  await page.click('#filterToggle'); await page.waitForTimeout(400);
  await expect(page.locator('#q')).not.toBeFocused();
  noErrors(errors);
});

test('lange lijst wordt in delen opgebouwd, en is daarna compleet', async ({ page }) => {
  const errors = await openApp(page, { recipes: 60 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForTimeout(400);
  const first = await page.evaluate(async () => { location.hash = '#/'; await new Promise(r => setTimeout(r, 120)); return document.querySelectorAll('#cards li').length; });
  expect(first).toBeLessThanOrEqual(12);
  await expect(page.locator('#cards li')).toHaveCount(61, { timeout: 3000 });
  noErrors(errors);
});

test('benodigdheden met @: eigen kopje onder de ingrediënten, niet op de boodschappenlijst', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(async () => {
    const r = await DB.get('x0');
    await DB.put({ ...r, id: 'tl', title: 'Gereedschap', ingredients: '500 g aardappels\n@ vergiet\n2 uien', steps: 'Kook de aardappels en giet ze af.\nSnijd de uien op de @mandoline.\nSnijd nog een ui met de @mandoline.' });
    await loadRecipes(); location.hash = '#/r/tl';
  });
  await page.waitForTimeout(700);
  const ing = await page.$$eval('.ingredients li', ls => ls.map(l => l.className + '|' + l.textContent.trim()));
  expect(ing.map(s => s.split('|')[1])).toEqual(['500 g aardappels', '2 uien', 'Benodigdheden', 'Vergiet', 'Mandoline']);
  expect(ing[2]).toMatch(/sub/);
  expect(ing[3]).toMatch(/tool/);
  const steps = await page.$eval('.steps', el => el.textContent);
  expect(steps).toContain('op de mandoline');
  expect(steps).not.toContain('@');
  await page.click('#copyBtn');
  await page.waitForSelector('.shop-row');
  const rows = await page.$$eval('.shop-row', bs => bs.map(b => b.textContent.trim()).join(' / '));
  expect(rows).toMatch(/aardappels/);
  expect(rows).not.toMatch(/vergiet|mandoline/i);
  noErrors(errors);
});

// Zoeken: hoofdletters en accenten tellen niet mee, beide kanten op
test('zoeken: hoofdletters en accenten maken niet uit, ook in ingrediënten', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(async () => {
    const base = (await DB.all()).find(r => r.title && !r.type);
    await DB.put({ ...base, id: 'acc1', title: 'Ragú alla bolognese', ingredients: '500 g gehakt\n1 pot crème fraîche', tags: [] });
    await DB.put({ ...base, id: 'acc2', title: 'Ragu', ingredients: '1 ui', tags: [] });
    await DB.put({ ...base, id: 'acc3', title: 'Crème brûlée', ingredients: '4 dooiers', tags: [] });
    await loadRecipes();
  });
  if (!(await page.isVisible('#q'))) { await page.click('#filterToggle'); await page.waitForTimeout(500); }
  const zoek = async q => {
    await page.fill('#q', q); await page.waitForTimeout(400);
    return page.$$eval('#cards li', ls => ls.map(l => l.textContent.replace(/\s+/g, ' ').trim()));
  };
  const heeft = (lijst, tekst) => lijst.some(t => t.includes(tekst));
  for (const q of ['ragu', 'RAGU']) {
    const r = await zoek(q);
    expect(heeft(r, 'Ragú alla bolognese'), q).toBe(true);
    expect(heeft(r, 'Ragu') && r.length >= 2, q + ' vindt ook "Ragu"').toBe(true);
  }
  const r2 = await zoek('ragú');
  expect(r2.some(t => /^Ragu(?!\S)/.test(t) || t.startsWith('Ragu ')), 'ragú vindt "Ragu"').toBe(true);
  const r3 = await zoek('creme fraiche');
  expect(heeft(r3, 'Ragú alla bolognese'), 'ingrediënt zonder accent').toBe(true);
  expect(heeft(r3, 'Crème brûlée')).toBe(false);
  expect(heeft(await zoek('creme brulee'), 'Crème brûlée')).toBe(true);
  expect(await zoek('zzzgeenresultaat')).toEqual(['Geen recepten gevonden.']);
  noErrors(errors);
});

test('menu: recept kiezen zoekt zonder accenten', async ({ page }) => {
  const errors = await openApp(page, { menu: true });
  await page.evaluate(async () => {
    const base = (await DB.all()).find(r => r.title && !r.type);
    await DB.put({ ...base, id: 'acc1', title: 'Bœuf bourguignon', ingredients: '1 kg rundvlees', tags: [] });
    await loadRecipes();
    location.hash = '#/menu/__menu-t/bewerk';
  });
  await page.waitForTimeout(800);
  await page.locator('[data-add]').first().click();
  await page.waitForSelector('#mpSearch');
  await page.fill('#mpSearch', 'BOEUF'); await page.waitForTimeout(300);
  const rows = await page.$$eval('#mpList li', ls => ls.map(l => l.textContent));
  expect(rows.length).toBe(1);
  expect(rows[0]).toContain('Bœuf bourguignon');
  noErrors(errors);
});

// Zet bij alle recepten een foto (of haalt hem weg) en opent recept x3
async function openWithPhoto(page, photo = true) {
  await page.evaluate(async photo => {
    const c = Object.assign(document.createElement('canvas'), { width: 800, height: 600 }), g = c.getContext('2d');
    g.fillStyle = '#8a9aa5'; g.fillRect(0, 0, 800, 600); g.fillStyle = '#e8b64a'; g.beginPath(); g.arc(400, 300, 220, 0, 7); g.fill();
    for (const r of await DB.all()) if (/^x\d/.test(r.id)) await DB.put({ ...r, photo: photo ? c.toDataURL('image/jpeg') : '' });
    await loadRecipes(); location.hash = '#/r/x3';
  }, photo);
  await page.waitForSelector('.detail-title');
  await page.waitForTimeout(700);
}

test('receptfoto: terug linksboven, delen rechtsboven, geen hartje op de foto', async ({ page }) => {
  const errors = await openApp(page);
  await openWithPhoto(page);
  const box = s => page.locator(s).boundingBox();
  const [foto, terug, deel] = [await box('.hero'), await box('.hero-back'), await box('.hero-btn[data-share]')];
  const near = (a, b) => expect(Math.abs(a - b)).toBeLessThanOrEqual(1);
  near(terug.x, foto.x); near(terug.y, foto.y);
  near(deel.x + deel.width, foto.x + foto.width); near(deel.y, foto.y);
  await expect(page.locator('.hero-acts [data-fav]')).toHaveCount(0);
  await expect(page.locator('.crumb-back:visible')).toHaveCount(0);

  await page.click('.hero-back');
  await page.waitForSelector('#cards li');
  expect(await hash(page)).toBe('#/');
  noErrors(errors);
});

test('recept zonder foto houdt de gewone terugknop', async ({ page }) => {
  const errors = await openApp(page);
  await openWithPhoto(page, false);
  await expect(page.locator('.hero-back')).toHaveCount(0);
  await page.locator('.crumb-back:visible').click();
  await page.waitForSelector('#cards li');
  noErrors(errors);
});

test('receptfoto: terugpijltje ook na een gekoppeld recept, niet in de kookstand', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(async () => {
    const x1 = await DB.get('x1'), x3 = await DB.get('x3');
    await DB.put({ ...x3, ingredients: '1 portie ' + x1.title + '\n200 g kaas', links: [{ id: 'x1', kind: 'part' }] });
  });
  await openWithPhoto(page);
  await page.locator('.ingredients [data-link]').first().click();
  await expect(page.locator('.detail-title')).toHaveText('Recept 01');
  await page.click('.hero-back');
  await expect(page.locator('.detail-title')).toHaveText('Recept 03');
  expect(await hash(page)).toBe('#/r/x3');

  await page.click('.cook-fab');
  await expect(page.locator('.hero-back')).toBeHidden();
  await page.click('#cookOff');
  await expect(page.locator('.hero-back')).toBeVisible();
  noErrors(errors);
});

test('receptfoto van een gedeelde link: geen terugpijl, hartje of delen', async ({ page }) => {
  const errors = await openApp(page);
  await openWithPhoto(page);
  await page.evaluate(async () => {
    const r = await DB.get('x3');
    Sync.publicCall = async () => ({ from: 'Testpersoon', recipe: { ...r, title: 'Gedeeld recept' } });
    location.hash = '#/deel/testtoken';
  });
  await expect(page.locator('.detail-title')).toHaveText('Gedeeld recept');
  await expect(page.locator('.hero')).toBeVisible();
  await expect(page.locator('.hero-acts button')).toHaveCount(0);
  noErrors(errors);
});

test('verzamelknop naast de receptnaam: pop-up met vijf knoppen, sluit weer en vegen erin wisselt niet van recept', async ({ page }) => {
  const errors = await openApp(page);
  await openWithPhoto(page);
  await expect(page.locator('.crumb-row:visible')).toHaveCount(0);
  const btn = page.locator('[data-more]'), pop = page.locator('.acts-pop');
  const [b, t, foto] = [await btn.boundingBox(), await page.locator('.detail-title').boundingBox(), await page.locator('.hero').boundingBox()];
  expect(Math.abs((b.y + b.height / 2) - (t.y + t.height / 2)), 'op dezelfde regel als de naam').toBeLessThan(8);
  expect(b.x).toBeGreaterThanOrEqual(t.x + t.width);
  expect(b.x + b.width).toBeLessThanOrEqual(foto.x + foto.width);
  await btn.click();
  await expect(pop.locator('button')).toHaveText(['Favoriet', 'Kookwekker zetten', 'Toevoegen aan menu', 'Aanpassen met AI', 'Bewerken']);
  const p = await pop.boundingBox(), v = page.viewportSize();
  expect(p.x >= 0 && p.y >= 0 && p.x + p.width <= v.width && p.y + p.height <= v.height, 'pop-up helemaal in beeld').toBe(true);
  await page.evaluate(() => {
    const el = document.querySelector('.acts-pop button'), at = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [at(300)], changedTouches: [at(300)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [at(150)], bubbles: true }));
  });
  expect(await hash(page)).toBe('#/r/x3');
  await page.mouse.click(20, 300);
  await expect(pop).toHaveCount(0);
  await btn.click(); await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  await btn.click(); await pop.getByText('Toevoegen aan menu').click();
  await expect(page.locator('.sheet')).toBeVisible();
  await page.evaluate(() => document.querySelector('.sheet-backdrop').remove());
  const fav = () => page.evaluate(async () => !!(await DB.get('x3')).favorite), hart = pop.getByRole('menuitemcheckbox', { name: 'Favoriet' });
  await btn.click(); await expect(hart).toHaveAttribute('aria-checked', 'false'); await hart.click();
  await expect.poll(fav).toBe(true);
  await btn.click(); await expect(hart).toHaveAttribute('aria-checked', 'true'); await hart.click();
  await expect.poll(fav).toBe(false);
  await btn.click(); await pop.getByText('Bewerken').click();
  await expect.poll(() => hash(page)).toBe('#/edit/x3');
  noErrors(errors);
});

test('verzamelknop: niet in de kookstand, ook zonder foto, pop-up boven de knop als eronder geen plek is, deellink alleen de wekker', async ({ page }) => {
  const errors = await openApp(page);
  await openWithPhoto(page, false);
  const btn = page.locator('[data-more]'), pop = page.locator('.acts-pop');
  await expect(btn).toBeVisible();
  await page.click('.cook-fab');
  await expect(page.locator('.title-act:visible')).toHaveCount(0);
  await page.click('#cookOff');
  await expect(btn).toBeVisible();

  // met foto staat de knop lager; op een laag scherm past de pop-up er niet meer onder
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForSelector('#cards li');
  await openWithPhoto(page);
  await page.setViewportSize({ width: 390, height: 560 });
  await page.waitForTimeout(400);
  await btn.click();
  const [b, p] = [await btn.boundingBox(), await pop.boundingBox()];
  expect(p.y).toBeGreaterThanOrEqual(0);
  expect(p.y + p.height, 'pop-up boven de knop').toBeLessThanOrEqual(b.y);
  await page.keyboard.press('Escape');

  await page.evaluate(async () => {
    const r = await DB.get('x3');
    Sync.publicCall = async () => ({ from: 'Testpersoon', recipe: { ...r, title: 'Gedeeld recept' } });
    location.hash = '#/deel/testtoken';
  });
  await expect(page.locator('.detail-title')).toHaveText('Gedeeld recept');
  await expect(page.locator('[data-more]')).toHaveCount(0);
  await page.click('.title-act[data-timer]');
  await expect(page.locator('.sheet')).toBeVisible();
  noErrors(errors);
});

test('receptfoto: terug en delen verdwijnen en komen terug samen met de tabbalk, ook onder de menustrook', async ({ page }) => {
  const errors = await openApp(page, { menu: true });
  await openWithPhoto(page);
  const back = page.locator('.hero-back'), share = page.locator('.hero-btn[data-share]');
  const afstand = sel => page.evaluate(sel => {   // tot de onderkant van de kopbalk of de menustrook
    const kop = document.querySelector('body > .mr-bar') || document.querySelector('.topbar');
    return Math.abs(document.querySelector(sel).getBoundingClientRect().top - kop.getBoundingClientRect().bottom);
  }, sel);
  const inBeeld = async () => {
    await expect(back).toBeVisible(); await expect(share).toBeVisible();
    expect(await afstand('.hero-back'), 'terug onder de kop').toBeLessThanOrEqual(2);
    expect(await afstand('.hero-btn[data-share]'), 'delen onder de kop').toBeLessThanOrEqual(2);
  };
  const heenEnWeer = async () => {
    await inBeeld();
    expect(await afstand('.hero'), 'foto sluit aan op de kop').toBeLessThanOrEqual(1);
    await scrollTo(page, 600);
    expect(await page.evaluate(() => document.body.classList.contains('tabs-hidden'))).toBe(true);
    await expect(back).toBeHidden(); await expect(share).toBeHidden();
    await scrollTo(page, 540);
    expect(await page.evaluate(() => document.body.classList.contains('tabs-hidden'))).toBe(false);
    await inBeeld();
  };
  await heenEnWeer();
  await page.screenshot({ path: 'test-results/knoppen-terug.png' });
  await back.click();
  await page.waitForSelector('#cards li');

  // uit een menu: onder de strook met gerechten
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; });
  await page.locator('a.mm-dish[href="#/r/x3"]').first().click();
  await page.waitForSelector('body > .mr-bar'); await page.waitForTimeout(600);
  await heenEnWeer();
  noErrors(errors);
});

test('receptfoto: iPhone draaien terwijl terug en delen verborgen zijn, dan komen ze gewoon terug', async ({ page }) => {
  const errors = await openApp(page);
  await openWithPhoto(page);
  await scrollTo(page, 600);
  await expect(page.locator('.hero-back')).toBeHidden();
  await page.setViewportSize({ width: 750, height: 340 });   // liggend: breder dan 699px, geen tabbalk onderin
  await page.waitForTimeout(600);
  await scrollTo(page, 300);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.hero-back'), 'terug weer in beeld').toBeVisible();
  await expect(page.locator('.hero-btn[data-share]'), 'delen weer in beeld').toBeVisible();
  noErrors(errors);
});

test('zwevende knoppen blijven boven de tabbalk, ook als de iPhone de veilige rand onderaan pas later doorgeeft', async ({ page }) => {
  const errors = await openApp(page, { menu: true });
  // De knop staat 13px boven de tabbalk, het invoerveld bij de boodschappen sluit er vlak boven aan
  const ruimte = async sel => page.evaluate(s => {
    const el = [...document.querySelectorAll(s)].find(e => e.getBoundingClientRect().height);
    return Math.round(document.querySelector('.tabbar').getBoundingClientRect().top - el.getBoundingClientRect().bottom);
  }, sel);
  const schermen = [['#/', '.fab'], ['#/menus', '.fab'], ['#/menu/__menu-t', 'body > .page-fab'], ['#/r/x1', 'body > .cook-fab'], ['#/boodschappen', '.shop-add']];
  for (const rand of ['0px', '34px']) {
    await page.evaluate(r => document.documentElement.style.setProperty('--safe-bottom', r), rand);
    for (const [hash, sel] of schermen) {
      await page.evaluate(h => { location.hash = h; }, hash);
      await page.waitForTimeout(700);
      expect(await ruimte(sel), `${hash} met rand ${rand}`).toBe(sel === '.shop-add' ? 0 : 13);
      if (rand === '34px') await page.screenshot({ path: `test-results/tabbalk-ruimte-${hash.replace(/\W/g, '')}.png` });
    }
  }
  noErrors(errors);
});
