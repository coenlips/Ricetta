// Menu: een afbeelding met een naam (zonder recept) in een menu, ook op de menukaart.
// Zet SHOTS=/pad/naar/map/ om schermafbeeldingen buiten de repo te laten maken.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { openApp, noErrors } = require('./helpers');

const FOTO = path.join(__dirname, '..', 'images', 'bolognese.jpg');
const SHOTS = process.env.SHOTS || '';
const shot = (page, name) => SHOTS ? page.screenshot({ path: path.join(SHOTS, name + '.png') }) : Promise.resolve();
const EVIL = '<img src=x onerror=alert(1)>';

// Vangt de canvas van de menukaart op, zodat de test hem kan bekijken
const catchCards = page => page.addInitScript(() => {
  window.__cards = []; window.__blobs = [];
  const cu = URL.createObjectURL; URL.createObjectURL = function (b) { try { window.__blobs.push(b); } catch { /* ignore */ } return cu.call(URL, b); };
  const tb = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (...a) { try { window.__cards.push(this.toDataURL('image/jpeg', .85)); } catch { /* ignore */ } return tb.apply(this, a); };
});
const items = async page => { await page.waitForTimeout(450); return page.evaluate(async () => (await DB.get('__menu-t')).dishes.filter(d => d.item)); };

async function addItem(page, course, name, { foto = true } = {}) {
  await page.click(`[data-additem="${course}"]`);
  await page.waitForSelector('#miName');
  expect(await page.isDisabled('#miSave'), 'Toevoegen staat uit zonder naam').toBe(true);
  if (foto) await page.setInputFiles('#miFile', FOTO);
  if (foto) await page.waitForSelector('#miPrev img');
  await page.fill('#miName', name);
  await page.click('#miSave');
  await page.waitForSelector('#miName', { state: 'detached' });
}

test('menu: afbeelding met naam toevoegen, wijzigen en weghalen (iPhone)', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3, menu: true });
  let dialogs = 0; page.on('dialog', d => { dialogs++; d.dismiss(); });
  await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.dishes = m.dishes.slice(0, 2); await DB.put(m); });
  await page.evaluate(() => { location.hash = '#/menu/__menu-t/bewerk'; });
  await page.waitForSelector('.ms-add');

  // met foto
  await addItem(page, 'Hoofdgerecht', 'Kaasplank');
  // zonder foto, en met html in de naam
  await addItem(page, 'Hoofdgerecht', EVIL, { foto: false });
  let it = await items(page);
  expect(it).toHaveLength(2);
  expect(it[0]).toMatchObject({ title: 'Kaasplank', course: 'Hoofdgerecht' });
  expect(it[0].item).toMatch(/^item-/);
  expect(it[0].photo).toMatch(/^data:image\/jpeg;base64,/);
  expect(it[1].photo).toBe('');
  expect(it[1].title).toBe(EVIL);   // bewaard als tekst
  await shot(page, 'iphone-aanpassen-licht');
  // de naam met html wordt tekst, geen element
  expect(await page.locator('#view img[src="x"]').count()).toBe(0);
  await expect(page.locator('.ms-free', { hasText: EVIL })).toHaveCount(1);
  expect(dialogs).toBe(0);

  // het venster zelf
  await page.click('[data-additem="Hoofdgerecht"]'); await page.waitForSelector('#miName');
  await shot(page, 'iphone-venster-afbeelding-met-naam');
  await page.click('[data-close]'); await page.waitForSelector('#miName', { state: 'detached' });
  expect((await items(page))).toHaveLength(2);   // annuleren voegt niets toe

  // wijzigen: nieuwe naam, foto weg
  await page.click('.ms-free:has-text("Kaasplank")'); await page.waitForSelector('#miName');
  expect(await page.inputValue('#miName')).toBe('Kaasplank');
  await page.fill('#miName', 'Kaas en noten');
  await page.click('#miNoPhoto');
  await page.click('#miSave'); await page.waitForSelector('#miName', { state: 'detached' });
  it = await items(page);
  expect(it[0]).toMatchObject({ title: 'Kaas en noten', photo: '' });
  expect(it).toHaveLength(2);

  // leeg of alleen spaties kan niet
  await page.click('[data-additem="Hoofdgerecht"]'); await page.waitForSelector('#miName');
  await page.fill('#miName', '   ');
  expect(await page.isDisabled('#miSave')).toBe(true);
  await page.click('[data-close]');

  // heel lange naam wordt afgekapt op 80 tekens
  await page.click('[data-additem="Hoofdgerecht"]'); await page.waitForSelector('#miName');
  await page.evaluate(() => { document.querySelector('#miName').value = 'Z'.repeat(300); document.querySelector('#miName').dispatchEvent(new Event('input')); });
  await page.click('#miSave'); await page.waitForSelector('#miName', { state: 'detached' });
  expect((await items(page))[2].title.length).toBeLessThanOrEqual(80);

  // weghalen met ×: het item weg, de recepten blijven
  const rows = () => page.locator('.ms-row').count();
  const before = await rows();
  await page.click('.ms-row:has(.ms-free:has-text("Kaas en noten")) .ms-x');
  expect(await rows()).toBe(before - 1);
  expect((await items(page)).map(i => i.title)).not.toContain('Kaas en noten');
  expect(await page.evaluate(async () => (await DB.get('__menu-t')).dishes.filter(d => d.id).length)).toBe(2);

  // blijft bewaard na opnieuw laden
  await page.waitForTimeout(500);
  await page.reload(); await page.waitForTimeout(800);
  expect((await items(page)).length).toBe(2);
  noErrors(errors);
});

test('menu bekijken: item staat tussen de gerechten, zonder link, ge-escaped, telt mee', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3, menu: true });
  let dialogs = 0; page.on('dialog', d => { dialogs++; d.dismiss(); });
  await page.evaluate(async () => {
    const m = await DB.get('__menu-t'); m.dishes = m.dishes.slice(0, 2);
    m.dishes.push({ item: 'item-a', course: 'Hoofdgerecht', title: '<img src=x onerror=alert(1)>', photo: '' });
    m.dishes.push({ item: 'item-b', course: 'Toetje', title: 'Ijs', photo: 'javascript:alert(1)' });   // ongeldige foto wordt genegeerd
    await DB.put(m);
  });
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('.mm-main .mm-dish');
  await expect(page.locator('.mm-head p')).toContainText('4 gerechten');
  expect(await page.locator('.mm-free').count()).toBe(2);
  expect(await page.locator('a.mm-free').count()).toBe(0);   // geen link
  expect(await page.locator('.mm-free b').first().textContent()).toBe('<img src=x onerror=alert(1)>');
  expect(await page.locator('#view img[src="x"]').count()).toBe(0);
  expect(await page.locator('.mm-free img[src^="javascript"]').count()).toBe(0);
  // tikken op een item gaat niet naar een recept
  await page.locator('.mm-free').first().click(); await page.waitForTimeout(300);
  expect(await page.evaluate(() => location.hash)).toBe('#/menu/__menu-t');
  await shot(page, 'iphone-bekijken-licht');
  expect(dialogs).toBe(0);
  // menuoverzicht: telt mee
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForTimeout(500);
  await expect(page.locator('#view')).toContainText('4 gerechten');
  noErrors(errors);
});

test('menu bekijken in donkere modus', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'dark', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'nl-NL' });
  const page = await ctx.newPage();
  const errors = await openApp(page, { recipes: 3, menu: true });
  await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.dishes = m.dishes.slice(0, 2); m.dishes.push({ item: 'item-a', course: 'Hoofdgerecht', title: 'Kaasplank', photo: '' }); await DB.put(m); });
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('.mm-free');
  await shot(page, 'iphone-bekijken-donker');
  await page.evaluate(() => { location.hash = '#/menu/__menu-t/bewerk'; }); await page.waitForSelector('.ms-free');
  await shot(page, 'iphone-aanpassen-donker');
  noErrors(errors);
  await ctx.close();
});

test('menukaart-pdf: items staan op de kaart; zonder recepten geen knop voor de pdf met recepten', async ({ page }) => {
  test.setTimeout(120_000);
  await catchCards(page);
  const errors = await openApp(page, { recipes: 3, menu: true });
  await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.dishes = m.dishes.slice(0, 1); m.dishes.push({ item: 'item-a', course: 'Hoofdgerecht', title: 'Kaasplank', photo: '' }); await DB.put(m); });
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkPdf');
  await page.click('#mkPdf'); await page.waitForSelector('#pdfCard');
  expect(await page.locator('#pdfBook').count()).toBe(1);
  await page.click('#pdfCard'); await page.waitForSelector('#pdfOpen', { timeout: 20000 });
  expect(await page.evaluate(() => window.__cards.length)).toBe(1);
  // de gemaakte pdf is een echte pdf
  const head = await page.evaluate(async () => { const b = window.__blobs.at(-1); return { type: b.type, size: b.size, head: await b.slice(0, 5).text() }; });
  expect(head).toMatchObject({ type: 'application/pdf', head: '%PDF-' });
  expect(head.size).toBeGreaterThan(5000);
  if (SHOTS) require('fs').writeFileSync(path.join(SHOTS, 'menukaart.jpg'), Buffer.from((await page.evaluate(() => window.__cards[0])).split(',')[1], 'base64'));

  await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => b.click()));
  await page.waitForTimeout(400);
  // alleen items: geen knop voor de pdf met recepten, de pdf van de kaart werkt wel
  await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.dishes = [{ item: 'item-a', course: 'Hoofdgerecht', title: 'Kaasplank', photo: '' }]; await DB.put(m); });
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkPdf');
  expect(await page.isDisabled('#mkPdf'), 'pdf-knop moet aan staan met alleen een item').toBe(false);
  expect(await page.isDisabled('#mkShop'), 'boodschappen kan ook met alleen een item').toBe(false);
  expect(await page.isDisabled('#mkPlan'), 'kookplanning kan niet zonder recepten').toBe(true);
  await page.click('#mkPdf'); await page.waitForSelector('#pdfCard');
  expect(await page.locator('#pdfBook').count()).toBe(0);
  await page.click('#pdfCard'); await page.waitForSelector('#pdfOpen', { timeout: 20000 });
  noErrors(errors);
});

const setItems = (page, extra) => page.evaluate(async extra => {
  const m = await DB.get('__menu-t'); m.dishes = m.dishes.slice(0, 2).concat(extra); await DB.put(m);
}, extra);
const KAAS = { item: 'item-a', course: 'Hoofdgerecht', title: 'Kaasplank', photo: '' };
const listItems = page => page.evaluate(async () => { const l = await DB.get(Shopping.ID); return { items: l.items, sources: l.sources || [] }; });

test('menu met item: kookplanning negeert het item, boodschappen krijgen het als één regel', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await openApp(page, { recipes: 3, menu: true });
  let dialogs = 0; page.on('dialog', d => { dialogs++; d.dismiss(); });
  await setItems(page, [KAAS]);
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkShop');
  expect(await page.isDisabled('#mkShop')).toBe(false);
  await page.click('#mkShop'); await page.waitForSelector('#shopPick');
  expect(await page.$('.open-error')).toBeNull();
  // één regel met de naam, aangevinkt, zonder porties-stepper, met 'Zonder recept'
  const grp = page.locator('.shop-group', { hasText: 'Zonder recept' });
  await expect(grp).toHaveCount(1);
  await expect(grp.locator('.shop-row')).toHaveCount(1);
  await expect(grp.locator('.shop-row')).toHaveText(/Kaasplank/);
  expect(await grp.locator('.shop-row').getAttribute('aria-checked')).toBe('true');
  expect(await grp.locator('.shop-stepper').count()).toBe(0);
  await shot(page, 'iphone-boodschappen-venster');
  await page.click('#shopAdd'); await page.waitForTimeout(500);
  const l = await listItems(page);
  const k = l.items.filter(i => /kaasplank/i.test(i.name));
  expect(k).toHaveLength(1);
  expect(k[0].from).toEqual(['Kaasplank']);
  const src = l.sources.find(s => s.title === 'Kaasplank');
  expect(src).toMatchObject({ menuId: '__menu-t', course: 'Hoofdgerecht', menuTitle: 'Testmenu' });
  expect(src.recipeId).toBeUndefined();
  // kookplanning negeert het item nog steeds
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkPlan');
  await page.click('#mkPlan'); await page.waitForSelector('#planBody');
  await page.click('#planCopy'); await page.waitForTimeout(300);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('Recept 00');
  expect(text).not.toContain('Kaasplank');
  // op de boodschappenlijst
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForTimeout(600);
  await expect(page.locator('#view')).toContainText('Kaasplank');
  await shot(page, 'iphone-boodschappenlijst');
  expect(dialogs).toBe(0);
  noErrors(errors);
});

test('menu met item: uitvinken voegt niets toe; alleen een item; twee keer toevoegen; html in de naam', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3, menu: true });
  let dialogs = 0; page.on('dialog', d => { dialogs++; d.dismiss(); });
  // uitvinken
  await setItems(page, [KAAS]);
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkShop');
  await page.click('#mkShop'); await page.waitForSelector('#shopPick');
  await page.click('.shop-group:has-text("Zonder recept") .shop-row');
  expect(await page.locator('.shop-group:has-text("Zonder recept") .shop-row').getAttribute('aria-checked')).toBe('false');
  await page.click('#shopAdd'); await page.waitForTimeout(500);
  let l = await listItems(page);
  expect(l.items.filter(i => /kaasplank/i.test(i.name))).toHaveLength(0);
  expect(l.sources.find(s => s.title === 'Kaasplank')).toBeUndefined();

  // alleen een item in het menu
  await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.dishes = [{ item: 'item-a', course: 'Hoofdgerecht', title: 'Kaasplank', photo: '' }]; await DB.put(m); });
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkShop');
  expect(await page.isDisabled('#mkShop')).toBe(false);
  expect(await page.isDisabled('#mkPlan')).toBe(true);
  // twee keer toevoegen: samengevoegd, niet dubbel
  for (let i = 0; i < 2; i++) {
    await page.click('#mkShop'); await page.waitForSelector('#shopPick');
    await page.click('#shopAdd'); await page.waitForTimeout(500);
  }
  l = await listItems(page);
  expect(l.items.filter(i => /kaasplank/i.test(i.name)), 'twee keer toevoegen mag niet dubbel op de lijst komen').toHaveLength(1);
  expect(l.sources.filter(s => s.title === 'Kaasplank')).toHaveLength(1);

  // html in de naam: tekst, geen element, geen melding
  await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.dishes = [{ item: 'item-b', course: 'Hoofdgerecht', title: '<img src=x onerror=alert(1)>', photo: '' }]; await DB.put(m); });
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkShop');
  await page.click('#mkShop'); await page.waitForSelector('#shopPick');
  expect(await page.locator('#view img[src="x"], .shop-pick img[src="x"]').count()).toBe(0);
  await expect(page.locator('.shop-group:has-text("Zonder recept") .shop-name')).toHaveText('<img src=x onerror=alert(1)>');
  await page.click('#shopAdd'); await page.waitForTimeout(500);
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForTimeout(600);
  expect(await page.locator('#view img[src="x"]').count()).toBe(0);
  expect(dialogs).toBe(0);
  noErrors(errors);
});

test.describe('Engels (boodschappen)', () => {
  test.use({ locale: 'en-GB' });
  test('menu met item: boodschappenvenster is vertaald', async ({ page }) => {
    const errors = await openApp(page, { recipes: 3, menu: true });
    await setItems(page, [KAAS]);
    await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkShop');
    await page.click('#mkShop'); await page.waitForSelector('#shopPick');
    await expect(page.locator('.shop-group').filter({ hasText: 'Kaasplank' })).toContainText('No recipe');
    expect(await page.locator('#shopPick').innerText()).not.toContain('Zonder recept');
    noErrors(errors);
  });
});

test('een oud menu met een item blijft een item na het opstarten (reparatie van lege id)', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2, menu: true });
  await page.evaluate(async () => {
    const m = await DB.get('__menu-t'); m.dishes = [{ item: 'item-a', course: 'Hoofdgerecht', title: 'Kaasplank', photo: '' }, { id: '', course: 'Hoofdgerecht' }]; await DB.put(m);
    await loadRecipes();
  });
  const d = await page.evaluate(async () => (await DB.get('__menu-t')).dishes);
  expect(d[0]).toEqual({ item: 'item-a', course: 'Hoofdgerecht', title: 'Kaasplank', photo: '' });
  noErrors(errors);
});

test.describe('Engels', () => {
  test.use({ locale: 'en-GB' });
  test('menu: afbeelding met naam is vertaald', async ({ page }) => {
    const errors = await openApp(page, { recipes: 2, menu: true });
    await page.evaluate(() => { location.hash = '#/menu/__menu-t/bewerk'; }); await page.waitForSelector('.ms-add');
    await expect(page.locator('.ms-additem').first()).toHaveText('+ Image with a name');
    await page.locator('.ms-additem').first().click(); await page.waitForSelector('#miName');
    expect(await page.getAttribute('#miName', 'placeholder')).toBe('Name, for example Cheese board');
    const txt = await page.locator('.acc-sheet, [role=dialog]').first().innerText();
    expect(txt).not.toMatch(/Voor iets|Foto toevoegen|Toevoegen aan/);
    noErrors(errors);
  });
});

test.describe('iPad liggend', () => {
  test.use({ viewport: { width: 1194, height: 834 } });
  test('boodschappen: item staat in de kolom Gerechten onder menu en gang, zonder receptlink', async ({ page }) => {
    const errors = await openApp(page, { recipes: 3, menu: true });
    await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.courses = ['Voorgerecht', 'Hoofdgerecht']; m.dishes = m.dishes.slice(0, 1); m.dishes.push({ item: 'item-a', course: 'Voorgerecht', title: 'Kaasplank', photo: '' }); await DB.put(m); });
    await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkShop');
    await page.click('#mkShop'); await page.waitForSelector('#shopPick');
    await page.click('#shopAdd'); await page.waitForTimeout(500);
    await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('.dishes');
    const d = page.locator('.dish[data-dish="Kaasplank"]');
    await expect(d).toHaveCount(1);
    expect(await d.locator('a.dish-open').count()).toBe(0);
    const blk = page.locator('.dish-blk', { hasText: 'Testmenu' });
    await expect(blk.locator('.gang').first()).toContainText('Voorgerecht');
    // staat onder de gang Voorgerecht, niet onder Hoofdgerecht
    expect(await blk.evaluate(b => { const g = [...b.children]; const i = g.findIndex(e => e.classList.contains('gang') && /Voorgerecht/.test(e.textContent)); return g[i + 1].dataset.dish; })).toBe('Kaasplank');
    await expect(page.locator('li.shop-item', { hasText: 'Kaasplank' })).toHaveCount(1);
    await d.click(); await page.waitForTimeout(300);
    await shot(page, 'ipad-boodschappenlijst');
    noErrors(errors);
  });
  test('menu aanpassen: tegel toevoegen, aantikken, naar andere gang slepen', async ({ page }) => {
    const errors = await openApp(page, { recipes: 3, menu: true });
    await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.courses = ['Voorgerecht', 'Hoofdgerecht', 'Toetje']; m.dishes = m.dishes.slice(0, 2); await DB.put(m); });
    await page.evaluate(() => { location.hash = '#/menu/__menu-t/bewerk'; }); await page.waitForSelector('#mmEdit');
    await page.waitForTimeout(900);
    await page.locator('.me-tip button').click().catch(() => {});   // de uitleg over slepen (eerste keer) staat anders over het venster
    await addItem(page, 'Hoofdgerecht', 'Kaasplank');
    await addItem(page, 'Toetje', EVIL, { foto: false });
    await shot(page, 'ipad-aanpassen');
    expect(await page.locator('#view img[src="x"]').count()).toBe(0);
    // aantikken = wijzigen
    await page.click('.mm-edish.mm-free:has-text("Kaasplank") b'); await page.waitForSelector('#miName');
    expect(await page.inputValue('#miName')).toBe('Kaasplank');
    await page.click('[data-close]'); await page.waitForSelector('#miName', { state: 'detached' });
    // slepen naar een andere gang
    await page.dragAndDrop('.mm-edish.mm-free:has-text("Kaasplank")', '[data-drop="Voorgerecht"] .mm-grid');
    await page.waitForTimeout(400);
    expect((await items(page)).find(i => i.title === 'Kaasplank').course).toBe('Voorgerecht');
    expect((await items(page)).length).toBe(2);   // verplaatst, niet gekopieerd
    // × haalt het item weg
    await page.hover('.mm-edish.mm-free:has-text("Kaasplank")');
    await page.click('.mm-edish.mm-free:has-text("Kaasplank") .mm-x');
    expect((await items(page)).map(i => i.title)).not.toContain('Kaasplank');
    noErrors(errors);
  });
});

// ---- Ronde 3: naam precies zo op de lijst, en de menukaart als afbeelding ----

test('menu met item: de naam komt precies zo op de lijst ("3 kazen", "Kaas:", "# Kaas" apart)', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3, menu: true });
  const namen = ['3 kazen', 'Kaas:', '2 kg Brood'];   // '# Kaas' naast 'Kaas:' wordt bewust samengevoegd (zelfde sleutel); apart getest hieronder
  await setItems(page, namen.map((t, i) => ({ item: 'item-' + i, course: 'Hoofdgerecht', title: t, photo: '' })));
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkShop');
  await page.click('#mkShop'); await page.waitForSelector('#shopPick');
  const grp = page.locator('.shop-group:has-text("Zonder recept")');
  await expect(grp).toHaveCount(3);
  for (const g of await grp.all()) expect(await g.locator('.shop-row').getAttribute('aria-checked'), 'alles staat aangevinkt').toBe('true');
  await page.click('#shopAdd'); await page.waitForTimeout(600);
  const l = await listItems(page);
  for (const n of namen) {
    const hit = l.items.filter(i => (i.from || []).includes(n));
    expect(hit, `"${n}" moet als één regel op de lijst staan`).toHaveLength(1);
    expect(hit[0].name, `naam van "${n}"`).toBe(n);
    expect(hit[0].qty == null || hit[0].qty === '', `"${n}" mag geen hoeveelheid krijgen`).toBe(true);
  }
  expect(l.items.filter(i => namen.some(n => (i.from || []).includes(n)))).toHaveLength(3);
  // '# Kaas' alleen: niet stil weggelaten als kopje
  await setItems(page, [{ item: 'item-h', course: 'Hoofdgerecht', title: '# Kaasbord', photo: '' }]);
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkShop');
  await page.click('#mkShop'); await page.waitForSelector('#shopPick');
  await page.click('#shopAdd'); await page.waitForTimeout(600);
  const h = (await listItems(page)).items.filter(i => (i.from || []).includes('# Kaasbord'));
  expect(h, '"# Kaasbord" mag niet weggelaten worden').toHaveLength(1);
  expect(h[0].name).toBe('# Kaasbord');
  noErrors(errors);
});

// Vangt de blobs en de share-aanroep op
const catchShare = page => page.addInitScript(() => {
  window.__shared = [];
  navigator.canShare = d => !!(d && d.files && d.files.length);
  navigator.share = async d => { window.__shared.push({ n: d.files[0].name, t: d.files[0].type, s: d.files[0].size }); };
});
const jpegCheck = page => page.evaluate(async () => {
  const b = window.__blobs.filter(x => x.type === 'image/jpeg').at(-1);
  if (!b) return null;
  const u = new Uint8Array(await b.arrayBuffer());
  const bmp = await createImageBitmap(b);
  return { size: b.size, soi: [u[0], u[1], u[2]], eoi: [u[u.length - 2], u[u.length - 1]], w: bmp.width, h: bmp.height };
});

test('menukaart als afbeelding: echte jpeg, voorbeeld, downloadlink .jpg, delen, pdf-knoppen werken nog', async ({ page }) => {
  test.setTimeout(120_000);
  await catchCards(page); await catchShare(page);
  const errors = await openApp(page, { recipes: 3, menu: true });
  let dialogs = 0; page.on('dialog', d => { dialogs++; d.dismiss(); });
  await setItems(page, [KAAS]);
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkPdf');
  await page.click('#mkPdf'); await page.waitForSelector('#pdfImg');
  await expect(page.locator('.sheet-head h3, [role=dialog] h3').filter({ hasText: 'Menu delen' })).toHaveCount(1);
  await expect(page.locator('#pdfBody')).toContainText('Wat wil je delen?');
  expect(await page.locator('#pdfBook').count()).toBe(1);
  expect(await page.locator('#pdfCard').count()).toBe(1);
  await shot(page, 'iphone-deelvenster');
  await page.click('#pdfImg'); await page.waitForSelector('img.mk-img', { timeout: 20000 });
  // voorbeeld echt geladen
  await page.waitForFunction(() => { const i = document.querySelector('img.mk-img'); return i && i.complete && i.naturalWidth > 0; });
  const box = await page.locator('img.mk-img').boundingBox();
  expect(box.width).toBeGreaterThan(100); expect(box.height).toBeGreaterThan(100);
  const vp = page.viewportSize(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
  // geldige jpeg
  const j = await jpegCheck(page);
  expect(j, 'er is een image/jpeg-blob gemaakt').not.toBeNull();
  expect(j.soi).toEqual([0xFF, 0xD8, 0xFF]); expect(j.eoi).toEqual([0xFF, 0xD9]);
  expect(j.size).toBeGreaterThan(10_000); expect(j.w).toBeGreaterThan(500); expect(j.h).toBeGreaterThan(500);
  // downloadlink
  const a = page.locator('#pdfOpen');
  expect(await a.getAttribute('href')).toMatch(/^blob:/);
  expect(await a.getAttribute('download')).toMatch(/^menukaart-.+\.jpg$/);
  await expect(a).toContainText('Afbeelding bekijken of bewaren');
  await expect(page.locator('#pdfBody')).toContainText('klaar als afbeelding');
  await page.waitForTimeout(400); await shot(page, 'iphone-afbeelding-resultaat');
  // delen met bestand
  await page.click('#pdfSend'); await page.waitForTimeout(400);
  const sh = await page.evaluate(() => window.__shared);
  expect(sh).toHaveLength(1); expect(sh[0]).toMatchObject({ t: 'image/jpeg' }); expect(sh[0].n).toMatch(/\.jpg$/); expect(sh[0].s).toBeGreaterThan(10_000);
  if (SHOTS) require('fs').writeFileSync(path.join(SHOTS, 'menukaart-afbeelding.jpg'), Buffer.from((await page.evaluate(() => window.__cards.at(-1))).split(',')[1], 'base64'));
  await page.waitForTimeout(400);

  // de pdf-knoppen werken nog en geven een pdf, geen jpg
  await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => b.click())); await page.waitForTimeout(400);
  await page.click('#mkPdf'); await page.waitForSelector('#pdfCard');
  await page.click('#pdfCard'); await page.waitForSelector('#pdfOpen', { timeout: 20000 });
  expect(await page.locator('img.mk-img').count()).toBe(0);
  expect(await page.getAttribute('#pdfOpen', 'download')).toMatch(/^menu-.+\.pdf$/);
  expect(await page.evaluate(async () => (await window.__blobs.filter(b => b.type === 'application/pdf').at(-1).slice(0, 5).text()))).toBe('%PDF-');
  await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => b.click())); await page.waitForTimeout(400);
  await page.click('#mkPdf'); await page.waitForSelector('#pdfBook');
  await page.click('#pdfBook'); await page.waitForSelector('#pdfOpen', { timeout: 60000 });
  expect(await page.getAttribute('#pdfOpen', 'download')).toMatch(/\.pdf$/);
  expect(dialogs).toBe(0);
  noErrors(errors);
});

test('menukaart als afbeelding: menu met alleen afbeeldingen met naam, ook zonder foto en met html', async ({ page }) => {
  test.setTimeout(90_000);
  await catchCards(page);
  const errors = await openApp(page, { recipes: 2, menu: true });
  await page.evaluate(async () => { const m = await DB.get('__menu-t'); m.dishes = [
    { item: 'a', course: 'Hoofdgerecht', title: 'Kaasplank', photo: '' },
    { item: 'b', course: 'Hoofdgerecht', title: '<img src=x onerror=alert(1)> ' + 'lang '.repeat(30), photo: '' }]; await DB.put(m); });
  await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkPdf');
  await page.click('#mkPdf'); await page.waitForSelector('#pdfImg');
  expect(await page.locator('#pdfBook').count()).toBe(0);
  await page.click('#pdfImg'); await page.waitForSelector('img.mk-img', { timeout: 20000 });
  const j = await jpegCheck(page);
  expect(j.soi).toEqual([0xFF, 0xD8, 0xFF]); expect(j.eoi).toEqual([0xFF, 0xD9]);
  expect(await page.locator('#view img[src="x"], img[src="x"]').count()).toBe(0);
  noErrors(errors);
});

test.describe('Engels (menukaart als afbeelding)', () => {
  test.use({ locale: 'en-GB' });
  test('deelvenster en resultaat zijn vertaald', async ({ page }) => {
    test.setTimeout(90_000);
    await catchCards(page);
    const errors = await openApp(page, { recipes: 3, menu: true });
    await setItems(page, [KAAS]);
    await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkPdf');
    expect(await page.getAttribute('#mkPdf', 'aria-label')).toBe('Share menu');
    await page.click('#mkPdf'); await page.waitForSelector('#pdfImg');
    const t1 = await page.locator('#pdfBody').innerText();
    expect(t1).toContain('What do you want to share?'); expect(t1.toLowerCase()).toContain('menu card as image');
    expect(t1).not.toMatch(/Wat wil je|Menukaart als/i);
    await page.click('#pdfImg'); await page.waitForSelector('img.mk-img', { timeout: 20000 });
    const t2 = await page.locator('#pdfBody').innerText();
    expect(t2.toLowerCase()).toContain('view or save image'); expect(t2).toContain('ready as an image');
    expect(t2).not.toMatch(/klaar|bekijken of bewaren/i);
    expect(await page.getAttribute('img.mk-img', 'alt')).toBe('Menu card');
    noErrors(errors);
  });
});

test.describe('iPad liggend (menukaart als afbeelding)', () => {
  test.use({ viewport: { width: 1194, height: 834 } });
  test('deelvenster en voorbeeld passen in beeld', async ({ page }) => {
    test.setTimeout(90_000);
    await catchCards(page);
    const errors = await openApp(page, { recipes: 3, menu: true });
    await setItems(page, [KAAS]);
    await page.evaluate(() => { location.hash = '#/menu/__menu-t'; }); await page.waitForSelector('#mkPdf');
    await page.click('#mkPdf'); await page.waitForSelector('#pdfImg');
    await shot(page, 'ipad-deelvenster');
    await page.click('#pdfImg'); await page.waitForSelector('img.mk-img', { timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('img.mk-img').naturalWidth > 0);
    const b = await page.locator('img.mk-img').boundingBox(), a = await page.locator('#pdfOpen').boundingBox();
    expect(b.y).toBeGreaterThanOrEqual(0); expect(a.y + a.height).toBeLessThanOrEqual(834);
    expect(b.y + b.height).toBeLessThanOrEqual(a.y + 1);   // voorbeeld overlapt de knop niet
    await shot(page, 'ipad-afbeelding-resultaat');
    noErrors(errors);
  });
});
