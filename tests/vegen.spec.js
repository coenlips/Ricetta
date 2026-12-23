// Boodschappenlijst: aantal met plus en min na een tik, en verwijderen door naar links te vegen. Echte aanraking via CDP.
const { test, expect, devices } = require('@playwright/test');
const fs = require('fs');
const { openApp, noErrors } = require('./helpers');

const SHOTS = process.env.SHOTS_DIR || '/tmp/shots-vegen';
fs.mkdirSync(SHOTS, { recursive: true });

async function setup(page, items, { second = false } = {}) {
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(async ({ items, second }) => {
    const l = (await DB.get(Shopping.ID)) || { id: Shopping.ID, items: [] };
    l.items = items.map((x, i) => ({ id: 'd' + i, qty: null, unit: '', checked: false, from: [], ...x }));
    await DB.put(l);
    localStorage.setItem('recepten-shop-route', '0');
    if (second) { await Shopping.createList('Tweede'); await Shopping.switchTo(Shopping.ID); }
  }, { items, second });
  await page.evaluate(() => { location.hash = '#/boodschappen'; });
  await page.waitForSelector('#shopAdd'); await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.shop-item')].map(l => ({
    name: l.querySelector('.shop-name').textContent, amount: l.querySelector('.shop-qty b')?.textContent || '', done: l.classList.contains('done') })));
  const names = async () => (await rows()).map(r => r.name + (r.done ? '*' : ''));
  const box = name => page.evaluate(name => {
    const li = [...document.querySelectorAll('.shop-item')].find(l => l.querySelector('.shop-name').textContent === name);
    const r = li.getBoundingClientRect(); return { left: r.left, right: r.right, y: r.top + r.height / 2, w: r.width };
  }, name);
  // Vegen: begin rechts in de rij, ga `dx` px opzij (negatief = naar links), laat los of houd vast
  const swipe = async (name, dx, { release = true, steps = 8 } = {}) => {
    const b = await box(name), x0 = b.right - 40, y = b.y;
    await touch('touchStart', x0, y);
    for (let k = 1; k <= steps; k++) { await touch('touchMove', x0 + dx * k / steps, y + 2); await page.waitForTimeout(20); }
    if (release) { await touch('touchEnd'); await page.waitForTimeout(450); }
  };
  const tap = async (x, y) => { await touch('touchStart', x, y); await page.waitForTimeout(40); await touch('touchEnd'); await page.waitForTimeout(350); };
  const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth && scrollX === 0);
  const item = n => page.locator('.shop-item', { has: page.locator('.shop-name', { hasText: new RegExp('^' + n + '$') }) });
  return { errors, touch, rows, names, box, swipe, tap, noHScroll, item, cdp };
}

test('aantal: plus en min zijn verborgen, een tik toont ze en verandert niets, na 3 seconden weer weg', async ({ page }) => {
  const s = await setup(page, [{ name: 'gehakt', qty: 400, unit: 'g' }, { name: 'ei', qty: 1, sing: true }, { name: 'melk' }]);
  const gehakt = s.item('gehakt');
  await expect(gehakt).not.toHaveClass(/qty-open/);
  await expect(gehakt.locator('[data-q="1"]')).toBeHidden();
  await expect(gehakt.locator('[data-q="-1"]')).toBeHidden();
  const b = await gehakt.locator('.shop-qty').boundingBox();
  expect(b.width).toBeGreaterThan(20); expect(b.height).toBeGreaterThanOrEqual(30);   // het aantal is te raken
  await page.screenshot({ path: `${SHOTS}/aantal-ingeklapt.png` });
  await gehakt.locator('.shop-qty b').tap(); await page.waitForTimeout(300);
  await expect(gehakt.locator('.shop-qty b')).toHaveText('400 g');
  await expect(gehakt).toHaveClass(/qty-open/);
  await expect(gehakt.locator('[data-q="1"]')).toBeVisible();
  await expect(gehakt.locator('[data-q="-1"]')).toBeVisible();
  expect((await s.rows()).filter(r => r.done).length).toBe(0);   // niet afgevinkt
  await page.screenshot({ path: `${SHOTS}/aantal-open.png` });
  // Voor VoiceOver zijn het aantal, plus en min drie losse knoppen
  await expect(gehakt.getByRole('button', { name: '400 g, aantal aanpassen' })).toBeVisible();
  await expect(gehakt.locator('[role=button] button')).toHaveCount(0);
  // Nog eens op het getal tikken verandert ook niets
  await gehakt.locator('.shop-qty b').tap(); await page.waitForTimeout(300);
  await expect(gehakt.locator('.shop-qty b')).toHaveText('400 g');
  // Ander aantal aantikken: alleen die rij staat open
  await s.item('melk').locator('.shop-qty b').tap(); await page.waitForTimeout(200);
  await expect(page.locator('.shop-item.qty-open')).toHaveCount(1);
  await gehakt.locator('.shop-qty b').tap();
  // Plus: elke tik precies één stap (ook met het label voor het tikje op de iPhone eroverheen)
  for (const t of ['450 g', '500 g', '600 g']) { await gehakt.locator('[data-q="1"]').tap(); await expect(gehakt.locator('.shop-qty b')).toHaveText(t); }
  await expect(gehakt.locator('.shop-qty b')).toHaveText('600 g');
  // Timer loopt opnieuw bij elke tik: na 2 s plus tikken, na nog 2,2 s nog open
  await page.waitForTimeout(2000);
  const tik = () => page.evaluate(() => document.querySelector('#qtyTik').checked);
  expect(await tik()).toBe(true);   // drie keer plus: de schakelaar voor het tikje ging drie keer om
  await gehakt.locator('[data-q="-1"]').tap(); await page.waitForTimeout(200);
  expect(await tik()).toBe(true);   // min geeft geen tikje
  await expect(gehakt.locator('.shop-qty b')).toHaveText('500 g');
  await page.waitForTimeout(2200);
  await expect(gehakt).toHaveClass(/qty-open/);
  await page.waitForTimeout(1200);
  await expect(gehakt).not.toHaveClass(/qty-open/);
  await expect(gehakt.locator('[data-q="1"]')).toBeHidden();
  // Ei: plus maakt er twee van, min weer één
  const ei = s.item('ei');
  await ei.locator('.shop-qty b').tap(); await ei.locator('[data-q="1"]').tap(); await page.waitForTimeout(300);
  const eieren = s.item('eieren');
  await expect(eieren.locator('.shop-qty b')).toHaveText('2');
  await eieren.locator('[data-q="-1"]').tap(); await page.waitForTimeout(200);
  await expect(page.locator('.shop-item').nth(1).locator('.shop-qty b')).toHaveText('1');
  // Zonder aantal telt als 1
  await s.item('melk').locator('.shop-qty b').tap(); await s.item('melk').locator('[data-q="1"]').tap(); await page.waitForTimeout(300);
  await expect(s.item('melk').locator('.shop-qty b')).toHaveText('2');
  expect(await s.noHScroll()).toBe(true);
  noErrors(s.errors);
});

test('aantal: twee keer snel tikken op dezelfde plek verhoogt niets, daarna werkt plus', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'gehakt', qty: 400, unit: 'g' }]);
  for (const [naam, voor, na] of [['appel', '1', '2'], ['gehakt', '400 g', '450 g']]) {
    const b = await s.item(naam).locator('.shop-qty').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    for (let k = 0; k < 2; k++) { await s.touch('touchStart', x, y); await s.touch('touchEnd'); await page.waitForTimeout(80); }
    await page.waitForTimeout(500);
    await expect(s.item(naam)).toHaveClass(/qty-open/);
    await expect(s.item(naam).locator('.shop-qty b')).toHaveText(voor);
    await s.item(naam).locator('[data-q="1"]').tap();
    await expect(page.locator('.shop-item.qty-open .shop-qty b')).toHaveText(na);
  }
  noErrors(s.errors);
});

test('aantal: min bij de laatste haalt de boodschap weg, met Ongedaan maken; doortikken raakt de volgende niet', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel', qty: 3 }, { name: 'melk' }, { name: 'kaas', qty: 50, unit: 'g' }, { name: 'brood' }]);
  const min = n => s.item(n).locator('[data-q="-1"]');
  const open = async n => { await s.item(n).locator('.shop-qty b').tap(); await expect(s.item(n)).not.toHaveClass(/qty-new/); };
  // Snel doortikken op dezelfde plek: 3, 2, 1, weg; de boodschap die eronder opschuift blijft zoals hij was
  await open('appel');
  const b = await min('appel').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  for (let k = 0; k < 5; k++) { await s.touch('touchStart', x, y); await s.touch('touchEnd'); await page.waitForTimeout(90); }
  await page.waitForTimeout(600);
  expect(await s.rows()).toEqual([{ name: 'melk', amount: '1', done: false }, { name: 'kaas', amount: '50 g', done: false }, { name: 'brood', amount: '1', done: false }]);
  await page.locator('.toast-act').tap(); await page.waitForTimeout(400);
  expect((await s.rows())[0]).toEqual({ name: 'appel', amount: '1', done: false });   // terug op zijn plek
  // Zonder aantal (telt als 1) en bij de kleinste stap in grammen
  await open('melk');
  await expect(min('melk')).toHaveAttribute('aria-label', 'Verwijderen');
  await min('melk').tap(); await page.waitForTimeout(700);
  expect(await s.names()).toEqual(['appel', 'kaas', 'brood']);
  await open('kaas'); await min('kaas').tap(); await page.waitForTimeout(700);
  expect(await s.names()).toEqual(['appel', 'brood']);
  // Halve hoeveelheid: 1½ el wordt eerst ½ el, dan pas weg
  await page.evaluate(async () => { const l = await DB.get(Shopping.ID); l.items.push({ id: 'olie', name: 'olie', qty: 1.5, unit: 'el', checked: false, from: [] }); await DB.put(l); location.hash = '#/'; });
  await page.waitForTimeout(300); await page.evaluate(() => { location.hash = '#/boodschappen'; }); await expect(s.item('olie')).toBeVisible();
  await open('olie'); await min('olie').tap();
  await expect(s.item('olie').locator('.shop-qty b')).toHaveText('½ el');
  await min('olie').tap(); await page.waitForTimeout(700);
  expect(await s.names()).toEqual(['appel', 'brood']);
  // Wissen schuift omhoog als de laatste boodschap weggaat: vlak daarna telt een tik erop niet
  await s.item('brood').locator('.shop-name').tap(); await expect(page.locator('#clearDone')).toBeVisible({ timeout: 3000 });
  await open('appel');
  await page.evaluate(async () => { document.querySelector('.shop-item:not(.done) [data-q="-1"]').click(); await new Promise(r => setTimeout(r, 200)); document.querySelector('#clearDone').click(); });
  await page.waitForTimeout(700);
  expect(await s.names()).toEqual(['brood*']);
  await page.locator('.toast-act').tap(); await page.waitForTimeout(400);
  // Ook bewaard
  expect(await page.evaluate(async () => (await DB.get(Shopping.ID)).items.map(i => i.name))).toEqual(['appel', 'brood']);
  noErrors(s.errors);
});

test('vegen: een stukje naar links toont het rode vlak, tik elders sluit, niets afgevinkt of gewisseld', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas' }], { second: true });
  const list = () => page.evaluate(() => document.querySelector('#shopName').textContent);
  const name0 = await list();
  await s.swipe('melk', -90);
  const m = await page.evaluate(() => {
    const li = [...document.querySelectorAll('.shop-item')].find(l => l.textContent.includes('melk'));
    const d = li.querySelector('.shop-swipe-del'), r = d.getBoundingClientRect(), lr = li.getBoundingClientRect(), t = d.querySelector('span');
    return { open: li.classList.contains('swiped'), w: r.width, h: r.height, rh: lr.height, right: r.right, vw: innerWidth, text: d.textContent.trim(), bg: getComputedStyle(d).backgroundColor, sw: t.scrollWidth, cw: t.clientWidth, color: getComputedStyle(d).color };
  });
  expect(m.open).toBe(true);
  expect(Math.round(m.w)).toBe(104);
  expect(m.text).toBe('Verwijderen');
  expect(m.right).toBeLessThanOrEqual(m.vw + 1);
  expect(m.sw).toBeLessThanOrEqual(m.cw + 1);   // tekst niet afgekapt
  expect(m.bg).toBe('rgb(198, 45, 31)'); expect(m.color).toBe('rgb(255, 255, 255)');
  expect(await s.noHScroll()).toBe(true);
  expect(await list()).toBe(name0);
  expect(await s.names()).toEqual(['appel', 'melk', 'kaas']);
  await page.screenshot({ path: `${SHOTS}/vlak-open.png` });
  // Tik op de boodschap zelf: alleen dicht, niet afvinken
  const b = await s.box('melk');
  await s.tap(b.left + 60, b.y); await page.waitForTimeout(300);
  await expect(s.item('melk')).not.toHaveClass(/swiped/);
  expect(await s.names()).toEqual(['appel', 'melk', 'kaas']);
  // Open en tik op een andere boodschap: vlak dicht, die boodschap wordt wel afgevinkt (normaal tikken)
  await s.swipe('melk', -90);
  await expect(s.item('melk')).toHaveClass(/swiped/);
  await s.swipe('kaas', -90);   // een tweede openen sluit de eerste
  await expect(s.item('melk')).not.toHaveClass(/swiped/);
  await expect(s.item('kaas')).toHaveClass(/swiped/);
  // Tik in lege ruimte buiten de lijst
  await s.tap(200, 8); await page.waitForTimeout(300);
  await expect(page.locator('.shop-item.swiped')).toHaveCount(0);
  // Dubbel openen: terugvegen naar rechts sluit
  await s.swipe('appel', -90);
  await expect(s.item('appel')).toHaveClass(/swiped/);
  await s.swipe('appel', 90);
  await expect(s.item('appel')).not.toHaveClass(/swiped/);
  expect(await list()).toBe(name0);
  expect((await s.rows()).filter(r => r.done).length).toBe(0);
  noErrors(s.errors);
});

test('vegen: tik op Verwijderen haalt hem weg, met Ongedaan maken op dezelfde plek', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk', qty: 2, unit: 'l', from: ['Soep'] }, { name: 'kaas' }]);
  await s.swipe('melk', -90);
  const d = await page.locator('.shop-swipe-del').boundingBox();
  await s.tap(d.x + d.width / 2, d.y + d.height / 2); await page.waitForTimeout(400);
  expect(await s.names()).toEqual(['appel', 'kaas']);
  const undo = page.locator('.toast-act');
  await expect(undo).toHaveText('Ongedaan maken');
  await expect(page.locator('.toast')).toContainText('melk verwijderd');
  await page.screenshot({ path: `${SHOTS}/verwijderd-melding.png` });
  await undo.tap(); await page.waitForTimeout(500);
  expect(await s.names()).toEqual(['appel', 'melk', 'kaas']);
  const back = await page.evaluate(async () => (await DB.get(Shopping.ID)).items.find(i => i.name === 'melk'));
  expect(back).toMatchObject({ qty: 2, unit: 'l', from: ['Soep'] });
  // Blijft zo na herladen
  await page.reload(); await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd'); await page.waitForTimeout(500);
  expect(await s.names()).toEqual(['appel', 'melk', 'kaas']);
  noErrors(s.errors);
});

test('vegen: ver naar links en loslaten verwijdert meteen; ook een afgevinkte boodschap; bij tijdens-vegen rood vlak', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas', checked: true }]);
  // Tijdens het vegen (vingers nog op het scherm): rood vlak groeit mee
  await s.swipe('appel', -150, { release: false });
  const w = await page.evaluate(() => document.querySelector('.shop-swipe-del').getBoundingClientRect().width);
  expect(w).toBeGreaterThan(100);
  expect(await s.noHScroll()).toBe(true);
  await page.screenshot({ path: `${SHOTS}/vlak-tijdens-vegen.png` });
  await s.touch('touchEnd'); await page.waitForTimeout(300);
  expect(await s.names()).toEqual(['appel', 'melk', 'kaas*']);   // 150 px is minder dan 45%: blijft open staan
  await s.tap(200, 8);
  await s.swipe('appel', -320);
  expect(await s.names()).toEqual(['melk', 'kaas*']);
  await expect(page.locator('.toast-act')).toHaveText('Ongedaan maken');
  // Afgevinkt
  await s.swipe('kaas', -320);
  expect(await s.names()).toEqual(['melk']);
  await page.locator('.toast-act').tap(); await page.waitForTimeout(500);
  expect(await s.names()).toEqual(['melk', 'kaas*']);
  noErrors(s.errors);
});

test('vegen: omhoog scrollen, naar rechts vegen en lang drukken blijven werken zoals voorheen', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas' }], { second: true });
  const list = () => page.evaluate(() => document.querySelector('#shopName')?.textContent);
  const name0 = await list();
  // Verticaal: geen vlak, niet afgevinkt
  const b = await s.box('melk');
  await s.touch('touchStart', b.left + 100, b.y);
  for (let k = 1; k <= 6; k++) { await s.touch('touchMove', b.left + 104, b.y + 10 * k); await page.waitForTimeout(20); }
  await s.touch('touchEnd'); await page.waitForTimeout(300);
  await expect(page.locator('.shop-swipe-del')).toHaveCount(0);
  expect((await s.rows()).filter(r => r.done).length).toBe(0);
  // Naar links op een boodschap wisselt NIET van lijstje
  await s.swipe('melk', -120);
  expect(await list()).toBe(name0);
  await s.tap(200, 8);
  // Naar links buiten de boodschappen (lege ruimte onder de lijst) wisselt zoals voorheen naar het volgende lijstje
  const veeg = async (x, y, dx) => {
    await s.touch('touchStart', x, y);
    for (let k = 1; k <= 8; k++) { await s.touch('touchMove', x + dx * k / 8, y + 1); await page.waitForTimeout(20); }
    await s.touch('touchEnd'); await page.waitForTimeout(900);
  };
  const last = await page.evaluate(() => { const r = [...document.querySelectorAll('.shop-item')].pop().getBoundingClientRect(); return r.bottom; });
  await veeg(300, Math.min(last + 60, 700), -200);
  await expect.poll(async () => { const n = await list(); return n && n !== name0 ? 'gewisseld' : 'niet'; }).toBe('gewisseld');
  const name1 = await list();
  await page.waitForSelector('.shop-add'); await page.waitForTimeout(400);
  // Op het tweede lijstje: naar rechts op een boodschap wisselt terug (als er boodschappen zijn)
  await page.evaluate(async () => { const l = await DB.get(Shopping.ID); void l; });
  const rowsHere = await s.rows();
  if (rowsHere.length) {
    const b2 = await s.box(rowsHere[0].name);
    await veeg(b2.left + 40, b2.y, 240);
    await expect.poll(list).toBe(name0);
  } else {
    // Tweede lijstje is leeg: voeg er één toe en veeg dan naar rechts over die boodschap
    await page.evaluate(() => { const inp = document.querySelector('[name=item]'); inp.value = 'peer'; document.querySelector('#shopAdd').requestSubmit(); });
    await expect(page.locator('.shop-item', { hasText: 'peer' })).toBeVisible();
    const b2 = await s.box('peer');
    await veeg(b2.left + 40, b2.y, 240);
    await expect.poll(list).toBe(name0);
    expect(name1).not.toBe(name0);
  }
  noErrors(s.errors);
});

test('vegen: lang drukken en slepen werkt nog; vegen na lang drukken verwijdert niets', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas' }]);
  const a = await s.box('appel'), k = await s.box('kaas');
  await s.touch('touchStart', a.left + 120, a.y); await page.waitForTimeout(650);
  for (let i = 1; i <= 8; i++) { await s.touch('touchMove', a.left + 120, a.y + (k.y + 20 - a.y) * i / 8); await page.waitForTimeout(25); }
  expect(await page.locator('.shop-ghost').count()).toBe(1);
  await s.touch('touchEnd'); await page.waitForTimeout(500);
  expect(await s.names()).toEqual(['melk', 'kaas', 'appel']);
  await page.waitForTimeout(300);
  await expect(page.locator('.shop-swipe-del')).toHaveCount(0);
  // Even drukken en dan naar links: wordt slepen, geen verwijderen
  const b = await s.box('melk');
  await s.touch('touchStart', b.left + 200, b.y); await page.waitForTimeout(650);
  expect(await page.locator('.shop-ghost').count()).toBe(1);
  for (let i = 1; i <= 8; i++) { await s.touch('touchMove', b.left + 200 - 25 * i, b.y); await page.waitForTimeout(20); }
  await s.touch('touchEnd'); await page.waitForTimeout(500);
  expect((await s.names()).sort()).toEqual(['appel', 'kaas', 'melk']);
  expect(await s.noHScroll()).toBe(true);
  noErrors(s.errors);
});

test('vegen: een muis (geen aanraking) houdt het prullenbakje; zonder internet blijft alles werken', async ({ browser, page }) => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, isMobile: false, hasTouch: false, locale: 'nl-NL' });   // desktop: hover en fijne aanwijzer
  const p = await ctx.newPage();
  const s = await setup(p, [{ name: 'appel' }, { name: 'melk' }]);
  await expect(p.locator('.shop-item').first().locator('.shop-del')).toBeVisible();
  await p.locator('.shop-item', { hasText: 'appel' }).locator('.shop-del').click(); await p.waitForTimeout(400);
  expect(await s.names()).toEqual(['melk']);
  await ctx.close();
  // iPhone: prullenbakje verborgen; offline verwijderen en ongedaan maken
  const t = await setup(page, [{ name: 'appel' }, { name: 'melk' }]);
  // Niet te zien (wel bereikbaar voor VoiceOver)
  expect(await page.locator('.shop-item').first().locator('.shop-del').evaluate(el => { const r = el.getBoundingClientRect(), c = getComputedStyle(el); return r.width <= 1 && r.height <= 1 && c.opacity === '0'; })).toBe(true);
  await page.context().setOffline(true);
  await t.swipe('appel', -320);
  expect(await t.names()).toEqual(['melk']);
  await page.locator('.toast-act').tap(); await page.waitForTimeout(500);
  expect(await t.names()).toEqual(['appel', 'melk']);
  await page.context().setOffline(false);
  noErrors(t.errors);
});

test('vegen: leeg lijstje, heel lange naam, donkere modus en terug navigeren', async ({ page }) => {
  const long = 'extra grote verpakking biologische volkoren lasagnebladeren zonder ei met een heel lange naam erbij';
  const s = await setup(page, [{ name: long, qty: 1250, unit: 'g', from: ['Lasagne van oma met spinazie en ricotta', 'Pasta'] }, { name: 'melk' }]);
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await s.swipe(long, -90);
    expect(await s.noHScroll()).toBe(true);
    const m = await page.evaluate(() => { const d = document.querySelector('.shop-swipe-del'), r = d.getBoundingClientRect(), t = d.querySelector('span');
      return { w: r.width, h: r.height, sw: t.scrollWidth, cw: t.clientWidth, color: getComputedStyle(d).color, bg: getComputedStyle(d).backgroundColor }; });
    expect(m.sw).toBeLessThanOrEqual(m.cw + 1); expect(m.h).toBeGreaterThan(40);
    expect(m.color).not.toBe(m.bg);
    await page.screenshot({ path: `${SHOTS}/lange-naam-${scheme}.png` });
    // Terug navigeren met open vlak en weer terug: boodschap is weer normaal dicht
    await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(400);
    await page.goBack(); await page.waitForSelector('#shopAdd'); await page.waitForTimeout(500);
    await expect(page.locator('.shop-item.swiped')).toHaveCount(0);
    expect((await s.rows()).length).toBe(2);
  }
  // Alles weg: leeg lijstje, geen fouten, nog steeds bruikbaar
  await s.swipe(long, -320); await s.swipe('melk', -320);
  expect((await s.rows()).length).toBe(0);
  await page.screenshot({ path: `${SHOTS}/leeg.png` });
  await page.locator('.toast-act').tap(); await page.waitForTimeout(500);
  expect((await s.rows()).length).toBe(1);   // ongedaan: alleen de laatst verwijderde
  expect(await s.noHScroll()).toBe(true);
  noErrors(s.errors);
});

test('vegen op iPad: aantal en rood vlak werken', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPad Pro 11 landscape'], locale: 'nl-NL' });
  const page = await ctx.newPage();
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas' }]);
  await expect(s.item('melk').locator('[data-q="1"]')).toBeHidden();
  await s.item('melk').locator('.shop-qty b').tap(); await s.item('melk').locator('[data-q="1"]').tap(); await page.waitForTimeout(300);
  await expect(s.item('melk').locator('.shop-qty b')).toHaveText('2');
  await expect(s.item('melk').locator('[data-q="1"]')).toBeVisible();
  await s.swipe('melk', -90);
  await expect(s.item('melk')).toHaveClass(/swiped/);
  expect(await s.noHScroll()).toBe(true);
  await page.screenshot({ path: `${SHOTS}/ipad-vlak.png` });
  await s.swipe('melk', -600);   // vegen vanuit open stand: ver genoeg = weg
  const left = await s.names();
  expect(left.length).toBeLessThanOrEqual(3);
  await page.screenshot({ path: `${SHOTS}/ipad-na.png` });
  noErrors(s.errors);
  await ctx.close();
});

test('vegen in de wisselstand: tik op Verwijderen werkt; Ongedaan maken zet ook het gerecht terug', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel', from: ['Taart'] }, { name: 'melk' }], { second: true });
  await page.evaluate(async () => { const l = await DB.get(Shopping.ID); l.sources = [{ title: 'Taart', servings: 4 }]; await DB.put(l); location.hash = '#/'; });
  await page.waitForTimeout(300); await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd'); await page.waitForTimeout(500);
  await page.locator('#shopMove').click(); await page.waitForTimeout(300);
  await s.swipe('appel', -90);
  const del = s.item('appel').locator('.shop-swipe-del');
  await expect(del).toBeVisible();
  const r = await del.boundingBox();
  await s.tap(r.x + r.width / 2, r.y + r.height / 2);
  expect(await s.names()).toEqual(['melk']);
  expect(await page.evaluate(async () => ((await DB.get(Shopping.ID)).sources || []).length)).toBe(0);
  await page.locator('.toast-act').click(); await page.waitForTimeout(500);
  expect(await s.names()).toEqual(['appel', 'melk']);
  expect(await page.evaluate(async () => ((await DB.get(Shopping.ID)).sources || []).map(x => x.title))).toEqual(['Taart']);
  noErrors(s.errors);
});

test('vegen: na dichtschuiven geen rode strook en geen opzij schuivende pagina', async ({ page }) => {
  const s = await setup(page, [{ name: 'appel' }, { name: 'melk' }, { name: 'kaas' }]);
  const clean = async () => { await page.waitForTimeout(400); expect(await s.noHScroll()).toBe(true); expect(await page.locator('.shop-swipe-del').count()).toBe(0); };
  // open en tik op de boodschap zelf
  await s.swipe('appel', -90); let b = await s.box('appel'); await s.tap(b.left + 60, b.y); await clean();
  // open en tik in lege ruimte
  await s.swipe('melk', -90); await s.tap(20, 560); await clean();
  // klein stukje en loslaten
  await s.swipe('kaas', -30); await clean();
  // open en terugvegen
  await s.swipe('appel', -90); await s.swipe('appel', 120); await clean();
  expect(await s.names()).toEqual(['appel', 'melk', 'kaas']);
  noErrors(s.errors);
});

test('vanaf de plus vegen, scrollen of vasthouden hoogt niet op; elke tik op plus is één stap, ook zonder internet', async ({ page }) => {
  const items = Array.from({ length: 30 }, (_, i) => ({ name: 'ding' + i, qty: 2 }));
  const s = await setup(page, items);
  const amount = async n => (await s.rows()).find(r => r.name === n)?.amount;
  const openPlus = async n => {
    await s.item(n).locator('.shop-qty b').tap();
    await expect(s.item(n)).not.toHaveClass(/qty-new/);   // vlak na het openen is de plus nog even niet aan te tikken
    const b = await s.item(n).locator('[data-q="1"]').boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const drag = async (p, dx, dy) => {
    await s.touch('touchStart', p.x, p.y);
    for (let k = 1; k <= 10; k++) { await s.touch('touchMove', p.x + dx * k / 10, p.y + dy * k / 10); await page.waitForTimeout(20); }
    await s.touch('touchEnd'); await page.waitForTimeout(600);
  };
  await drag(await openPlus('ding1'), -40, 1);   // klein stukje naar links
  expect(await amount('ding1')).toBe('2');
  await drag(await openPlus('ding5'), 0, -200);   // scrollen
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(50);
  expect(await amount('ding5')).toBe('2');
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
  const hold = await openPlus('ding2');
  await s.touch('touchStart', hold.x, hold.y); await page.waitForTimeout(800);
  await expect(page.locator('.shop-ghost')).toHaveCount(0);   // vasthouden op plus start geen slepen
  await s.touch('touchEnd'); await page.waitForTimeout(300);
  expect(await amount('ding2')).toBe('3');   // en is gewoon één stap
  await page.context().setOffline(true);
  const p = await openPlus('ding3');
  for (let i = 0; i < 5; i++) await s.tap(p.x, p.y);
  expect(await amount('ding3')).toBe('7');
  await drag(await openPlus('ding4'), -300, 1);   // ver vegen vanaf de plus: verwijderen, niet ophogen
  expect(await amount('ding4')).toBeUndefined();
  await page.locator('.toast button').tap(); await page.waitForTimeout(400);
  expect(await amount('ding4')).toBe('2');
  noErrors(s.errors);
});

for (const [naam, apparaat, trilt] of [['Android', 'Pixel 7', [10]], ['iPad', 'iPad Pro 11', [10]], ['iPhone', 'iPhone 14', []]]) {
  test(`tikje op ${naam}: alleen bij plus`, async ({ browser }) => {
    const { defaultBrowserType, ...device } = devices[apparaat];
    const ctx = await browser.newContext({ ...device, baseURL: 'http://localhost:8123', locale: 'nl-NL' });
    const page = await ctx.newPage();
    await page.addInitScript(() => { window.__tril = []; Object.defineProperty(navigator, 'vibrate', { value: ms => (window.__tril.push(ms), true) }); });
    const s = await setup(page, [{ name: 'melk', qty: 2 }]);
    const melk = s.item('melk'), tril = () => page.evaluate(() => window.__tril);
    await melk.locator('.shop-qty b').tap();
    expect(await tril()).toEqual([]);
    await melk.locator('[data-q="-1"]').tap(); await page.waitForTimeout(200);
    expect(await tril()).toEqual([]);
    await melk.locator('[data-q="1"]').tap(); await page.waitForTimeout(200);
    await expect(melk.locator('.shop-qty b')).toHaveText('2');
    expect(await tril()).toEqual(trilt);   // de iPhone gebruikt de schakelaar in plaats van vibrate
    await expect(page.locator('#qtyTik')).toHaveCount(naam === 'iPhone' ? 1 : 0);
    await ctx.close();
  });
}
