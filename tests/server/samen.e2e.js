// Twee telefoons met één gedeelde boodschappenlijst, met de echte server en een echte database.
const { test, expect } = require('@playwright/test');

let S;
test.setTimeout(60_000);
test.beforeAll(async () => { S = await (await import('./start.mjs')).start({ port: 8896, origins: ['http://localhost:8123'] }); });
test.afterAll(async () => { const e = S?.phpErrors() || []; S?.stop(); expect(e).toEqual([]); });

// Telefoons na elke test sluiten: anders loopt het geheugen vol
const open = [];
test.afterEach(async () => { await Promise.all(open.splice(0).map(c => c.close().catch(() => {}))); });

let nr = 0;
const nieuw = async naam => { const u = await S.user(`${naam}${++nr}`); S.sql(`UPDATE recepten_users SET onboarded = 1, must_change = 0 WHERE id = ${u.id}`); return { ...u, user: { ...u.user, onboarded: true, mustChange: false } }; };
// Elke keer opnieuw inloggen: een eerdere test kan de beheerder hebben uitgelogd
const beheerder = async () => { S.sql(`UPDATE recepten_users SET onboarded = 1 WHERE id = ${S.admin.id}`); const d = (await S.call('login', { name: 'Coen', password: 'beheer-test-1234' })).data; return { id: S.admin.id, token: d.token, user: { ...d.user, onboarded: true } }; };

// Een telefoon waarop iemand is ingelogd
async function telefoon(browser, u, { hash = '#/boodschappen' } = {}) {
  u = await u;
  const ctx = await browser.newContext({ bypassCSP: true, serviceWorkers: 'block' });
  open.push(ctx);
  await ctx.addInitScript(({ url, u }) => {
    localStorage.setItem('recepten-sync-config-override', JSON.stringify({ api: url }));
    if (!localStorage.getItem('test-klaar')) {
      localStorage.setItem('test-klaar', '1'); localStorage.setItem('ricetta-onboarded', '1');
      if (u) { localStorage.setItem('recepten-sync-session', JSON.stringify({ token: u.token, user: u.user })); localStorage.setItem('recepten-sync-owner', JSON.stringify(u.id)); }
    }
  }, { url: S.url, u: u && { id: u.id, token: u.token, user: u.user } });
  const page = await ctx.newPage();
  page.fouten = [];
  page.on('pageerror', e => page.fouten.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('/' + hash);
  await page.waitForFunction(() => typeof Samen !== 'undefined' && document.querySelector('#view')?.children.length);
  return page;
}
const lijst = page => page.evaluate(() => [...document.querySelectorAll('.shop-item')].map(li => {
  const q = li.querySelector('.shop-qty b')?.textContent || li.querySelector('.shop-text > b')?.textContent || '';
  return `${li.querySelector('.shop-name').textContent}${q && q !== '1' ? ' ' + q : ''}${li.classList.contains('done') ? '*' : ''}`;
}).join(', '));
const zie = (page, wat, msg) => expect.poll(() => lijst(page), { message: msg, timeout: 8000 }).toBe(wat);
const typ = async (page, ...dingen) => { for (const d of dingen) { await page.fill('#shopAdd [name=item]', d); await page.press('#shopAdd [name=item]', 'Enter'); await expect(page.locator('.shop-name', { hasText: d.replace(/^\d+ /, '') }).first()).toBeVisible(); } await page.evaluate(() => document.activeElement?.blur()); };
const tik = (page, naam) => page.locator('.shop-item', { has: page.locator('.shop-name', { hasText: naam }) }).first().locator('.shop-text').click();
const gelijk = page => page.evaluate(async () => { await Samen.sync(); await Samen.sync(); });
// Na 'Weghalen': de regel boven de lijst klopt altijd (het venster kan één ronde achterlopen)
const weggehaald = page => expect.poll(async () => { await page.evaluate(() => Samen.sync()); return page.locator('#samenInfo').textContent(); }).toContain('Nog niemand doet mee');
const titel = page => page.locator('#shopName').textContent();

// Het lijstje van a delen met b, via het menu, de uitnodiging en de link
async function delen(a, b) {
  await gelijk(a);
  await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart');
  await expect(a.locator('#invCode')).toBeVisible();
  const code = await a.locator('#invCode').textContent();
  await a.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click()));
  await b.evaluate(c => { location.hash = '#/samen/' + c; }, code.replace('-', ''));
  await b.click('[data-yes]');
  await expect(b.locator('#samenInfo')).toBeVisible();
  return code;
}

test('lijst delen: uitnodigen, meedoen, en allebei zien wat de ander doet', async ({ browser }) => {
  const anna = await telefoon(browser, beheerder()), bram = await telefoon(browser, await nieuw('Bram'));
  await typ(anna, 'melk', '6 eieren', 'brood');
  await delen(anna, bram);
  await zie(bram, 'melk, eieren 6, brood', 'Bram ziet de lijst');
  await zie(anna, 'melk, eieren 6, brood', 'bij Anna staat alles er nog');
  await gelijk(anna);
  await expect(anna.locator('#samenInfo')).toHaveText(/Samen met Bram/);
  await expect(bram.locator('#samenInfo')).toHaveText(/Samen met Coen/);
  // Vanzelf, zonder iets te doen: binnen een kwart minuut
  await tik(bram, 'melk');
  await expect.poll(() => lijst(anna), { timeout: 20000 }).toContain('melk*');
  await typ(anna, 'kaas');
  await expect.poll(() => lijst(bram), { timeout: 20000 }).toContain('kaas');
  // Beide standaard: een recept zet boodschappen op deze lijst, en het bolletje telt mee
  await bram.evaluate(() => Shopping.addFromRecipe(['400 g pasta'], 1, 'Pasta pesto', { recipeId: 'x1', servings: 4 }));
  await gelijk(bram); await gelijk(anna);
  await expect(anna.locator('.shop-item', { hasText: 'pasta' })).toContainText('voor Pasta pesto');
  expect(await anna.evaluate(() => document.querySelector('.cart-badge').textContent)).toBe('4');
  // Het gewone lijstje van Anna is leeg en staat niet in de weg
  expect(await anna.evaluate(() => Shopping.listsInfo().map(l => [l.name, l.def, l.samen?.length]))).toEqual([['Boodschappen', true, 1]]);
  expect([...anna.fouten, ...bram.fouten]).toEqual([]);
});

test('allebei zonder internet: niets raakt weg, aantallen tellen op', async ({ browser }) => {
  const a = await telefoon(browser, beheerder()), b = await telefoon(browser, await nieuw('Bram'));
  await a.evaluate(async () => { await Shopping.createList('Weekend', { emoji: '🏕️', color: 'teal' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Weekend');
  await typ(a, 'melk', 'brood', 'kaas', 'appels');
  await delen(a, b);
  await zie(b, 'melk, brood, kaas, appels');
  await a.context().setOffline(true); await b.context().setOffline(true);
  await typ(a, 'thee'); await typ(b, 'koffie');
  for (const p of [a, b]) for (let i = 0; i < 2; i++) await p.evaluate(() => { const li = [...document.querySelectorAll('.shop-item')].find(x => x.textContent.includes('melk')); li.querySelector('.shop-qty b').click(); li.classList.remove('qty-new'); return new Promise(r => setTimeout(() => { li.querySelector('[data-q="1"]').click(); r(); }, 450)); });
  await tik(a, 'brood');
  await b.evaluate(() => [...document.querySelectorAll('.shop-item')].find(x => x.textContent.includes('kaas')).querySelector('.shop-del').click());
  await expect(a.locator('#samenInfo')).toContainText('nog niet verstuurd');
  // Ook de app opnieuw openen mag niets kosten (zonder internet staat de pagina nog open; nu weer online en herladen)
  await a.context().setOffline(false); await b.context().setOffline(false);
  await a.reload(); await expect(a.locator('.shop-item').first()).toBeVisible();
  await gelijk(a); await gelijk(b); await gelijk(a); await gelijk(b);
  const wil = ['melk 5', 'appels', 'thee', 'koffie', 'brood*'].sort().join();
  await expect.poll(async () => (await lijst(a)).split(', ').sort().join()).toBe(wil);
  await expect.poll(async () => (await lijst(b)).split(', ').sort().join()).toBe(wil);
  expect(await lijst(a)).toBe(await lijst(b));
  await expect(a.locator('#samenInfo')).not.toContainText('verstuurd');
  expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('in de winkel: afvinken terwijl er elke halve seconde iets binnenkomt, geen vinkje raakt weg', async ({ browser }) => {
  const a = await telefoon(browser, beheerder()), b = await telefoon(browser, await nieuw('Bram'));
  await a.evaluate(async () => { await Shopping.createList('Winkel', { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Winkel');
  const dingen = Array.from({ length: 14 }, (_, i) => 'product' + String.fromCharCode(97 + i));
  await typ(a, ...dingen);
  await delen(a, b);
  await expect(b.locator('.shop-item')).toHaveCount(14);
  let stop = false, n = 0;
  const thuis = (async () => { while (!stop) { await typ(a, 'extra' + String.fromCharCode(97 + n++)); await a.evaluate(() => Samen.sync()); await a.waitForTimeout(300); } })();
  const kijken = b.evaluate(() => { window.__k = setInterval(() => Samen.sync(), 350); });
  await kijken;
  for (const d of dingen) { await b.locator('.shop-item:not(.done)', { has: b.locator('.shop-name', { hasText: new RegExp(`^${d}$`) }) }).locator('.shop-text').click(); await b.waitForTimeout(230); }
  stop = true; await thuis;
  await b.evaluate(() => clearInterval(__k));
  await gelijk(a); await gelijk(b); await gelijk(a); await b.waitForTimeout(1300); await a.waitForTimeout(300);
  for (const p of [a, b]) { const t = await lijst(p); for (const d of dingen) expect(t).toContain(d + '*'); expect(t.split(', ').filter(x => x.startsWith('extra')).length).toBe(n); }
  expect(await lijst(a)).toBe(await lijst(b));
  expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('door elkaar: 2 x 60 willekeurige handelingen met wisselend internet, daarna precies gelijk', async ({ browser }) => {
  const a = await telefoon(browser, beheerder()), b = await telefoon(browser, await nieuw('Bram'));
  await a.evaluate(async () => { await Shopping.createList('Chaos', { emoji: '🎂', color: 'blauw' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Chaos');
  await typ(a, 'een', 'twee', 'drie', 'vier', 'vijf');
  await delen(a, b);
  const seed = Number(process.env.SEED || Date.now() % 1e6); console.log('SEED', seed);
  const doe = (p, seed, wie) => p.evaluate(async ({ seed, wie }) => {
    let s = seed; const r = n => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor(s / 65536) % n; };
    const rust = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60; i++) {
      const open = [...document.querySelectorAll('.shop-item:not(.done)')], af = [...document.querySelectorAll('.shop-item.done')], li = open[r(open.length || 1)];
      const wat = r(10);
      if (wat < 3 || !li) { const f = document.querySelector('#shopAdd'); f.item.value = `${1 + r(3)} ${wie}${String.fromCharCode(97 + r(26), 97 + r(26))}`; f.requestSubmit(); }
      else if (wat < 6) li.querySelector('.shop-text').click();
      else if (wat < 7 && af.length) af[r(af.length)].querySelector('.shop-text').click();
      else if (wat < 8) { li.querySelector('.shop-qty b')?.click(); await rust(430); document.querySelector(`.shop-item[data-id="${li.dataset.id}"] [data-q="${r(2) ? 1 : -1}"]`)?.click(); }
      else if (wat < 9) { li.querySelector('.shop-del').click(); if (r(2)) { await rust(60); document.querySelector('.toast-act')?.click(); } }
      else document.querySelector('#clearDone')?.click();
      if (r(4) === 0) Samen.sync();
      await rust(20 + r(120));
    }
  }, { seed, wie });
  const net = async (p, t) => { for (let i = 0; i < 5; i++) { await p.waitForTimeout(900 + t); await p.context().setOffline(true); await p.waitForTimeout(700); await p.context().setOffline(false); } };
  await Promise.all([doe(a, seed, 'a'), doe(b, seed + 77, 'b'), net(a, 100), net(b, 500)]);
  for (let i = 0; i < 3; i++) { await gelijk(a); await gelijk(b); }
  await a.waitForTimeout(1500);
  expect(await a.evaluate(() => [...document.querySelectorAll('#samenInfo')].map(x => x.textContent).join())).toMatch(/Samen met/);
  const [ta, tb] = [await lijst(a), await lijst(b)];
  expect(ta.length).toBeGreaterThan(20);
  expect(tb).toBe(ta);
  // Ook na opnieuw openen, en op een nieuw toestel van dezelfde persoon
  await b.reload(); await zie(b, ta, 'na herladen');
  expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('tweede toestel, stoppen en weghalen', async ({ browser }) => {
  const u = await nieuw('Bram');
  const a = await telefoon(browser, beheerder()), b = await telefoon(browser, u);
  await a.evaluate(async () => { await Shopping.createList('Feest', { emoji: '🎂', color: 'mosterd' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Feest');
  await typ(a, 'taart', 'slingers');
  await delen(a, b);
  await zie(b, 'taart, slingers');
  await b.evaluate(() => Sync.syncNow());
  // De iPad van Bram ziet de lijst ook, als standaardlijstje
  const ipad = await telefoon(browser, u);
  await zie(ipad, 'taart, slingers', 'iPad');
  // Naam aanpassen geldt voor allebei
  await b.evaluate(async () => { const l = Shopping.listsInfo().find(x => x.samen); await Shopping.renameList(l.id, 'Verjaardag', { emoji: '🎂', color: 'mosterd' }); });
  await gelijk(b); await gelijk(a);
  await expect(a.locator('#shopName')).toHaveText('Verjaardag');
  // Anna haalt Bram weg: hij houdt een eigen kopie, op één toestel gemaakt en via de back-up op het andere
  await typ(b, 'ballonnen'); await gelijk(b); await gelijk(a);
  await a.click('#samenInfo'); await a.click('[data-kick]');
  await weggehaald(a);
  await a.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click()));
  await typ(a, 'geheim'); await gelijk(a);
  await gelijk(b); await b.evaluate(() => Sync.syncNow()); await gelijk(ipad); await ipad.evaluate(() => Sync.syncNow());
  for (const p of [b, ipad]) {
    await zie(p, 'taart, slingers, ballonnen', 'eigen kopie');
    await expect(p.locator('#samenInfo')).toHaveCount(0);
    expect((await p.evaluate(() => Shopping.listsInfo())).filter(l => l.name === 'Verjaardag').length).toBe(1);
  }
  // Anna stopt zelf: weer een gewoon lijstje, op de server blijft niets staan
  await a.click('#samenInfo'); await a.click('#samenStop');
  await expect(a.locator('#samenInfo')).toHaveCount(0);
  await zie(a, 'taart, slingers, ballonnen, geheim');
  expect(await a.evaluate(async () => (await DB.all()).filter(r => r.id.startsWith('__sl-') && r.name === 'Verjaardag').length)).toBe(0);
  expect(S.sql("SELECT COUNT(*) n FROM recepten_samen_lists WHERE name = 'Verjaardag'")[0].n == 0).toBe(true);
  expect([...a.fouten, ...b.fouten, ...ipad.fouten]).toEqual([]);
});

// Twee telefoons die al samen een eigen lijstje hebben
async function samen(browser, naam, dingen) {
  // Een eigen beheerder, zodat de lijstjes van eerdere tests niet meedoen
  const baas = await nieuw('Baas');
  S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${baas.id}`);
  const a = await telefoon(browser, baas), b = await telefoon(browser, await nieuw('Bram'));
  await a.evaluate(async n => { await Shopping.createList(n, { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); }, naam);
  await expect(a.locator('#shopName')).toHaveText(naam);
  await typ(a, ...dingen);
  await delen(a, b);
  await gelijk(b); await gelijk(a);
  return { a, b };
}

// Even vasthouden en op een andere boodschap loslaten: samenvoegen
const sleepOp = (page, van, naar) => page.evaluate(async ([van, naar]) => {
  const li = n => [...document.querySelectorAll('.shop-item')].find(x => x.querySelector('.shop-name').textContent === n);
  const src = li(van), s = src.getBoundingClientRect(), r = li(naar).getBoundingClientRect();
  const T = (type, y) => { const t = new Touch({ identifier: 1, target: src, clientX: 100, clientY: y }); src.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] })); };
  T('touchstart', s.y + s.height / 2); await new Promise(z => setTimeout(z, 600));
  T('touchmove', r.y + r.height / 2); T('touchend', r.y + r.height / 2);
}, [van, naar]);

test('Ongedaan maken na samenvoegen haalt niet weg wat de ander er intussen bij zette', async ({ browser }) => {
  const { a, b } = await samen(browser, 'Aantal', ['melk', 'yoghurt']);
  await sleepOp(a, 'yoghurt', 'melk');
  await gelijk(a); await gelijk(b);
  await b.evaluate(() => Shopping.addFromRecipe(['3 melk'], 1, '', null, Shopping.listsInfo().find(l => l.name === 'Aantal').id));
  await gelijk(b); await gelijk(a); await zie(a, 'melk 5', 'Anna ziet er 3 bij');
  await a.click('.toast-act'); await a.waitForTimeout(500); await gelijk(a); await gelijk(b);
  await zie(b, 'melk 4, yoghurt', '1 van voor het samenvoegen plus 3 van Bram');
});

test('Ongedaan maken na samenvoegen houdt het vinkje en de verhoging van de ander', async ({ browser }) => {
  const { a, b } = await samen(browser, 'Terugdraaien', ['melk', 'yoghurt', 'brood']);
  await sleepOp(a, 'yoghurt', 'melk');
  await gelijk(a); await gelijk(b);
  await zie(b, 'melk 2, brood', 'samengevoegd');
  // Bram vinkt de samengevoegde regel af; daarna tikt Anna op Ongedaan maken
  await tik(b, 'melk'); await b.waitForTimeout(1200); await gelijk(b); await gelijk(a);
  await zie(a, 'brood, melk 2*', 'Anna ziet het vinkje');
  await a.click('.toast-act'); await a.waitForTimeout(500); await gelijk(a); await gelijk(b); await gelijk(a);
  expect(await lijst(b), 'wat Bram afvinkte, blijft afgevinkt').toMatch(/melk[^,]*\*/);
});

test('een vinger die net iets opzij gaat terwijl er iets binnenkomt, haalt geen boodschap weg', async ({ browser }) => {
  const { a, b } = await samen(browser, 'Veeg', ['melk', 'brood', 'kaas']);
  const cdp = await b.context().newCDPSession(b);
  const r = await b.locator('.shop-item', { hasText: 'melk' }).locator('.shop-text').boundingBox();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await typ(a, 'thee'); await gelijk(a); await gelijk(b); await b.waitForTimeout(200);
  for (const dx of [6, 12, 18, 25]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - dx, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await b.waitForTimeout(800); await gelijk(b); await gelijk(a);
  expect(await lijst(a), '25 pixels is geen verwijderen').toContain('melk');
  expect(await lijst(b)).toContain('melk');
});

test('een tweede toestel dat al openstond, ziet de gedeelde lijst ook', async ({ browser }) => {
  const u = await nieuw('Eigenaar');
  S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${u.id}`);
  const telefoonA = await telefoon(browser, u), ipad = await telefoon(browser, u);
  await typ(telefoonA, 'melk', 'brood');
  await telefoonA.evaluate(() => Sync.syncNow()); await telefoonA.waitForTimeout(500);
  await ipad.evaluate(() => Sync.syncNow());
  await zie(ipad, 'melk, brood', 'voor het delen');
  await delen(telefoonA, await telefoon(browser, await nieuw('Bram')));
  await telefoonA.evaluate(() => Sync.syncNow()); await telefoonA.waitForTimeout(800);
  // De iPad komt weer in beeld
  await ipad.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await ipad.waitForTimeout(5000);
  await expect.poll(() => lijst(ipad), { message: 'de iPad is niet leeg', timeout: 15000 }).toBe('melk, brood');
});

test('met de app dicht: wat nog niet verstuurd was gaat later mee, en weggehaald worden kost niets', async ({ browser }) => {
  const { a, b } = await samen(browser, 'Dicht', ['melk', 'brood']);
  await b.route('**/api.php?action=samen_sync*', r => r.abort());
  await tik(b, 'melk'); await b.waitForTimeout(1500);
  const ctx = b.context(); await b.close();
  const open = async () => { const p = await ctx.newPage(); await p.goto('/#/'); await p.waitForTimeout(4000); return p; };   // beginscherm, niet de boodschappen
  let p = await open();
  await gelijk(a);
  await zie(a, 'brood, melk*', 'het vinkje is verstuurd');
  await p.close();
  await a.click('#samenInfo'); await a.click('[data-kick]'); await weggehaald(a);
  p = await open();
  await p.evaluate(() => { location.hash = '#/boodschappen'; });
  await zie(p, 'brood, melk*', 'eigen kopie');
  await expect(p.locator('#samenInfo')).toHaveCount(0);
});

// Het verzoek komt aan op de server, maar het antwoord valt weg (slecht bereik)
async function antwoordWeg(page, actie) {
  let keer = 0;
  await page.route(`**/api.php?action=${actie}*`, async r => {
    if (r.request().method() !== 'POST' || keer++) return r.continue();
    await r.fetch(); await r.abort();
  });
  return () => keer;
}
const eigenLijst = async (page, naam) => (await page.evaluate(() => DB.all())).filter(r => r.id.startsWith('__shopping') && r.name === naam).map(r => r.items.map(i => i.name).join());

for (const [soort, naam] of [['een eigen lijstje', 'Weekend'], ['het standaardlijstje', '']]) test(`antwoord valt weg bij het delen van ${soort}: alles blijft staan`, async ({ browser }) => {
  const baas = await nieuw('Baas'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${baas.id}`);
  const a = await telefoon(browser, baas), b = await telefoon(browser, await nieuw('Bram'));
  if (naam) { await a.evaluate(async n => { await Shopping.createList(n, { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); }, naam); await expect(a.locator('#shopName')).toHaveText(naam); }
  await typ(a, 'melk', 'brood', 'kaas');
  await gelijk(a);
  const keer = await antwoordWeg(a, 'samen_create');
  await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart');
  await expect(a.locator('[data-err]')).toContainText('Geen verbinding');
  expect(keer()).toBe(1);
  await a.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click()));
  await zie(a, 'melk, brood, kaas', 'meteen na de fout');
  await gelijk(a);
  await zie(a, 'melk, brood, kaas', 'na de volgende ronde');
  await a.reload();
  await zie(a, 'melk, brood, kaas', 'na opnieuw openen');
  await gelijk(a);
  // Nog een keer: nu lukt het
  await expect(a.locator('#samenInfo')).toBeVisible();
  await a.click('#samenInfo'); await a.click('#samenInvite');
  await expect(a.locator('#invCode')).toBeVisible();
  const code = await a.locator('#invCode').textContent();
  await b.evaluate(c => { location.hash = '#/samen/' + c; }, code.replace('-', ''));
  await b.click('[data-yes]');
  await zie(b, 'melk, brood, kaas', 'Bram ziet alles');
  expect((await a.evaluate(() => Shopping.listsInfo())).length, 'niet dubbel').toBe(naam ? 2 : 1);
  expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('app dicht vlak voor de boodschappen op de gedeelde lijst staan: daarna staat alles er, één keer', async ({ browser }) => {
  const baas = await nieuw('Baas'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${baas.id}`);
  const a = await telefoon(browser, baas);
  await a.evaluate(async () => { await Shopping.createList('Halverwege', { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Halverwege');
  await typ(a, 'melk', 'brood');
  await gelijk(a);
  // Alles is klaar, alleen het gewone lijstje is nog niet weg
  await a.evaluate(() => { DB.remove = () => new Promise(() => {}); });
  await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart');
  await a.waitForTimeout(1500);
  await a.reload(); await gelijk(a);
  await zie(a, 'melk, brood');
  await expect(a.locator('#samenInfo')).toBeVisible();
  await expect.poll(async () => (await a.evaluate(async () => (await DB.all()).filter(r => r.name === 'Halverwege').length))).toBe(1);
  await zie(a, 'melk, brood', 'na het opruimen');
});

test('antwoord valt weg bij het stoppen: het wordt een eigen lijstje, ook als het de laatste was', async ({ browser }) => {
  const { a, b } = await samen(browser, 'Stoppen', ['thee', 'koffie']);
  for (const [p, dingen] of [[b, 'thee, koffie'], [a, 'thee, koffie']]) {
    const keer = await antwoordWeg(p, 'samen_leave');
    await p.click('#samenInfo'); await p.click('#samenStop');
    await expect.poll(keer).toBe(1);
    await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click()));
    await zie(p, dingen, 'meteen na de fout');
    await gelijk(p); await gelijk(p);
    await zie(p, dingen, 'na de volgende rondes');
    await p.reload(); await zie(p, dingen, 'na opnieuw openen');
    await expect(p.locator('#samenInfo')).toHaveCount(0);
    expect(await eigenLijst(p, 'Stoppen')).toEqual(['thee,koffie']);
    expect(await p.evaluate(async () => (await DB.all()).filter(r => r.id.startsWith('__sl-')).length)).toBe(0);
  }
  expect(S.sql("SELECT COUNT(*) n FROM recepten_samen_lists WHERE name = 'Stoppen'")[0].n == 0).toBe(true);
  expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('antwoord valt weg als je bent weggehaald: je houdt een eigen kopie', async ({ browser }) => {
  const { a, b } = await samen(browser, 'Weggehaald', ['thee', 'koffie']);
  const keer = await antwoordWeg(b, 'samen_keep');
  await a.click('#samenInfo'); await a.click('[data-kick]'); await weggehaald(a);
  await gelijk(b); await gelijk(b);
  expect(keer()).toBeGreaterThan(0);
  await zie(b, 'thee, koffie');
  await b.reload(); await zie(b, 'thee, koffie', 'na opnieuw openen');
  await expect(b.locator('#samenInfo')).toHaveCount(0);
  expect(await eigenLijst(b, 'Weggehaald')).toEqual(['thee,koffie']);
  expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('op een ander toestel gestopt terwijl hier nog iets klaarstond: dat blijft staan', async ({ browser }) => {
  const u = await nieuw('Baas'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${u.id}`);
  const tel = await telefoon(browser, u);
  await tel.evaluate(async () => { await Shopping.createList('Klaar', { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); });
  await expect(tel.locator('#shopName')).toHaveText('Klaar');
  await typ(tel, 'melk'); await delen(tel, await telefoon(browser, await nieuw('Bram')));
  await tel.evaluate(() => Sync.syncNow());
  const ipad = await telefoon(browser, u);
  await ipad.evaluate(async () => { await Samen.sync(); await Shopping.switchTo(Shopping.listsInfo().find(l => l.name === 'Klaar').id); Shopping.render(document.querySelector('#view')); });
  await zie(ipad, 'melk', 'iPad');
  await ipad.context().setOffline(true);
  await typ(ipad, 'taart');
  await tel.click('#samenInfo'); await tel.click('#samenStop'); await expect(tel.locator('#samenInfo')).toHaveCount(0);
  await ipad.context().setOffline(false);
  await gelijk(ipad);
  await zie(ipad, 'taart', 'wat nog niet verstuurd was, op een eigen lijstje');
  await expect(ipad.locator('#shopName')).toHaveText('Klaar (van dit toestel)');
  await backup(tel); await backup(ipad); await backup(tel);
  expect(await alles(ipad)).toBe('melk,taart'); expect(await alles(tel)).toBe('melk,taart');
});

// Alle lijstjes op een toestel, en wat er na het uitloggen en opnieuw inloggen (dus uit de back-up) nog staat
const alles = page => page.evaluate(async () => (await DB.all()).filter(r => r.id.startsWith('__shopping')).flatMap(r => r.items || []).map(i => i.name).sort().join());
const backup = async page => { await page.evaluate(async () => { await Sync.syncFresh(); await Sync.syncFresh(); }); };

// Op GitHub draait elke helft op een eigen computer met een eigen database (zie .github/workflows/tests.yml)
test.describe('tweede helft', () => {

// Telefoon en iPad van dezelfde persoon. De iPad loopt achter; de telefoon gaat door, stopt met delen en gaat weer door.
for (const [soort, naam] of [['gewoon lijstje', 'Weekend'], ['standaardlijstje', '']])
  for (const [reden, taart] of [['er stond nog iets klaar', true], ['alleen een vinkje stond klaar', false], ['stoppen was hier eerder mislukt', false]])
    for (const volgorde of ['lijst eerst', 'back-up eerst', 'app openen']) test(`tweede toestel loopt achter (${soort}, ${reden}, ${volgorde}): niets van de telefoon raakt weg`, async ({ browser }) => {
      const u = await nieuw('Baas'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${u.id}`);
      const tel = await telefoon(browser, u);
      if (naam) { await tel.evaluate(async n => { await Shopping.createList(n, { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); }, naam); await expect(tel.locator('#shopName')).toHaveText(naam); }
      await typ(tel, 'melk'); await delen(tel, await telefoon(browser, await nieuw('Bram'))); await gelijk(tel); await backup(tel);
      const ipad = await telefoon(browser, u);
      await gelijk(ipad); await backup(ipad);
      await ipad.evaluate(async () => { await Shopping.switchTo(Shopping.listsInfo().find(l => l.samen).id); Shopping.render(document.querySelector('#view')); });
      await zie(ipad, 'melk', 'iPad');
      if (reden.startsWith('stoppen')) {
        await ipad.route('**/api.php?action=samen_leave*', r => r.abort());
        await ipad.click('#samenInfo'); await ipad.click('#samenStop'); await expect(ipad.locator('[data-err]')).toBeVisible();
        await ipad.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click()));
      }
      await ipad.context().setOffline(true);
      if (taart) await typ(ipad, 'taart'); else if (reden.startsWith('alleen')) await tik(ipad, 'melk');
      await typ(tel, 'kaas'); await gelijk(tel);
      await tel.click('#samenInfo'); await tel.click('#samenStop'); await expect(tel.locator('#samenInfo')).toHaveCount(0);
      await typ(tel, 'wijn'); await backup(tel);
      await ipad.waitForTimeout(50);
      if (volgorde === 'app openen') { await ipad.waitForTimeout(400); await ipad.context().setOffline(false); await ipad.reload(); await ipad.waitForTimeout(3500); }
      else { await ipad.context().setOffline(false); await ipad.evaluate(async lijst => { if (lijst) { await Samen.sync(); await Sync.syncFresh(); } else { await Sync.syncFresh(); await Samen.sync(); } }, volgorde === 'lijst eerst'); }
      await gelijk(ipad); await backup(ipad); await backup(tel); await backup(ipad);
      const wil = ['kaas', 'melk', ...(taart ? ['taart'] : []), 'wijn'].join();
      expect(await alles(tel), 'telefoon').toBe(wil);
      expect(await alles(ipad), 'iPad').toBe(wil);
      expect([...tel.fouten, ...ipad.fouten]).toEqual([]);
    });

test('opnieuw meedoen en weer stoppen: het eigen lijstje van de vorige keer blijft ook', async ({ browser }) => {
  const { a, b } = await samen(browser, 'Twee keer', ['thee']);
  await typ(b, 'eigen'); await gelijk(b);
  await b.click('#samenInfo'); await b.click('#samenStop'); await expect(b.locator('#samenInfo')).toHaveCount(0);
  await typ(b, 'alleen van mij');
  await gelijk(a);
  await a.click('#samenInfo'); await a.click('#samenInvite'); await expect(a.locator('#invCode')).toBeVisible();
  const code = await a.locator('#invCode').textContent();
  await b.evaluate(c => { location.hash = '#/samen/' + c; }, code.replace('-', '')); await b.click('[data-yes]');
  await expect(b.locator('#samenInfo')).toBeVisible();
  await typ(b, 'tweede keer'); await gelijk(b);
  await b.click('#samenInfo'); await b.click('#samenStop'); await expect(b.locator('#samenInfo')).toHaveCount(0);
  expect(await alles(b)).toBe('alleen van mij,eigen,eigen,thee,thee,tweede keer');
});

test('uitloggen terwijl je net bent weggehaald: je eigen kopie zit in de back-up', async ({ browser }) => {
  const baas = await nieuw('Baas'), bram = await nieuw('Bram'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${baas.id}`);
  const a = await telefoon(browser, baas), b = await telefoon(browser, bram);
  await a.evaluate(async () => { await Shopping.createList('Uit', { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Uit');
  await typ(a, 'thee', 'koffie'); await delen(a, b); await gelijk(b); await backup(b);
  await b.route('**/api.php?action=samen_sync*', r => r.abort());   // Bram merkt het nog niet
  await gelijk(a); await a.click('#samenInfo'); await a.click('[data-kick]'); await weggehaald(a);
  await b.unroute('**/api.php?action=samen_sync*');
  expect(await b.evaluate(() => Sync.signOut())).toBe(true);
  const later = (await S.call('login', { name: bram.name, password: bram.password })).data;
  const nieuwToestel = await telefoon(browser, { ...bram, token: later.token });
  await backup(nieuwToestel);
  expect(await alles(nieuwToestel)).toBe('koffie,thee');
});

test('uitloggen na een weggevallen antwoord op stoppen: alles zit in de back-up', async ({ browser }) => {
  const u = await nieuw('Baas'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${u.id}`);
  const a = await telefoon(browser, u);
  await a.evaluate(async () => { await Shopping.createList('Laatste', { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Laatste');
  await typ(a, 'thee', 'koffie'); await gelijk(a);
  await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart'); await expect(a.locator('#invCode')).toBeVisible();
  await a.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click()));
  await gelijk(a);
  const keer = await antwoordWeg(a, 'samen_leave');
  await a.click('#samenInfo'); await a.click('#samenStop'); await expect.poll(keer).toBe(1);
  await expect(a.locator('[data-err]')).toBeVisible();
  expect(await a.evaluate(() => Sync.signOut())).toBe(true);
  const later = (await S.call('login', { name: u.name, password: u.password })).data;
  const b = await telefoon(browser, { ...u, token: later.token });
  await backup(b);
  expect(await alles(b)).toBe('koffie,thee');
});

test('half gelukt delen: een late boodschap, gerechten en klantkaart gaan mee, en standaard maken of verwijderen gaat goed', async ({ browser }) => {
  const u = await nieuw('Baas'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${u.id}`);
  const a = await telefoon(browser, u);
  const klaar = async naam => { await a.evaluate(async n => { await Shopping.createList(n, { emoji: '🛒', color: 'rood', card: 'c1' }); Shopping.render(document.querySelector('#view')); }, naam); await expect(a.locator('#shopName')).toHaveText(naam); };
  const mislukt = async () => {
    await a.context().route('**/api.php?action=samen_sync*', r => r.abort());
    let keer = 0;
    await a.context().route('**/api.php?action=samen_create*', async r => { if (r.request().method() === 'POST' && !keer++) { await r.fetch(); await r.abort(); } else await r.continue(); });
    await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart'); await expect(a.locator('[data-err]')).toBeVisible();
    await a.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click()));
    await a.context().unroute('**/api.php?action=samen_create*');
  };
  const verder = async () => { await a.context().unroute('**/api.php?action=samen_sync*'); await a.evaluate(async () => { await Samen.sync(); }); await a.waitForTimeout(1500); await gelijk(a); };
  // Gerechten en klantkaart
  await klaar('Eten');
  await a.evaluate(() => Shopping.addFromRecipe(['400 g pasta'], 1, 'Pasta pesto', { recipeId: 'x1', servings: 4 }, Shopping.listsInfo().find(l => l.name === 'Eten').id));
  await gelijk(a); await mislukt();
  // Er komt iets bij terwijl het delen wordt afgemaakt: precies tussen lezen en weghalen
  await a.evaluate(() => { const put = DB.rawPut; let een = true; DB.rawPut = async r => { if (een && r.id.startsWith('__sl-') && r.queue?.length) { een = false; const p = (await DB.all()).find(x => x.name === 'Eten' && x.sid); if (p) { p.items.push({ id: 'laat1', name: 'laat', qty: null, unit: '', checked: false, from: [] }); await put(p); } } return put(r); }; });
  await verder();
  const l = await a.evaluate(async () => { await Shopping.load(); const s = Samen.from(await DB.all()).find(x => x.name === 'Eten'); return { items: s.items.map(i => i.name).sort(), card: s.card, bron: s.sources.map(x => x.title) }; });
  expect(l).toEqual({ items: ['laat', 'pasta'], card: 'c1', bron: ['Pasta pesto'] });
  // Standaard maken: het goede lijstje wordt gedeeld
  await a.evaluate(async () => { await Shopping.switchTo('__shopping'); Shopping.render(document.querySelector('#view')); }); await expect(a.locator('#shopName')).toHaveText('Boodschappen');
  await typ(a, 'prive');
  await klaar('Delen'); await typ(a, 'samen'); await gelijk(a); await mislukt();
  await a.evaluate(async () => { await Shopping.makeDefault(Shopping.listsInfo().find(x => x.name === 'Delen').id); });
  await verder();
  expect(await a.evaluate(async () => Samen.from(await DB.all()).filter(x => x.name === 'Delen').map(s => s.items.map(i => i.name).join()))).toEqual(['samen']);
  expect((await a.evaluate(async () => (await DB.all()).filter(r => r.id.startsWith('__shopping') && r.name === 'Boodschappen').map(r => r.items.map(i => i.name).join())))).toEqual(['prive']);
  // Verwijderen: er blijft geen lege gedeelde lijst over
  await klaar('Weg'); await typ(a, 'x'); await gelijk(a); await mislukt();
  await a.evaluate(async () => { await Shopping.deleteList(Shopping.listsInfo().find(x => x.name === 'Weg').id); });
  await expect.poll(() => Number(S.sql("SELECT COUNT(*) n FROM recepten_samen_lists WHERE name = 'Weg'")[0].n)).toBe(0);
  await verder();
  expect(await a.evaluate(() => Shopping.listsInfo().map(x => x.name))).not.toContain('Weg');
  expect(a.fouten).toEqual([]);
});

// Snel achter elkaar typen, en onthouden wat er echt is toegevoegd
async function doortypen(page, ms) {
  const namen = [], eind = Date.now() + ms;
  for (let i = 0; Date.now() < eind; i++) { const n = 'ding' + String.fromCharCode(97 + Math.floor(i / 26), 97 + i % 26); await page.fill('#shopAdd [name=item]', n).then(() => page.press('#shopAdd [name=item]', 'Enter')).then(() => namen.push(n), () => {}); await page.waitForTimeout(90); }
  return namen;
}
const traag = (page, actie, ms) => page.route(`**/api.php?action=${actie}*`, async r => { await new Promise(x => setTimeout(x, ms)); await r.continue().catch(() => {}); });

for (const [wat, ms] of [['weggehaald', 0], ['weggehaald', 300], ['weggehaald', 1200], ['stoppen zonder antwoord', 300], ['op een ander toestel gestopt', 300]]) test(`doortypen terwijl de lijst een eigen lijstje wordt (${wat}, ${ms} ms): niets raakt kwijt`, async ({ browser }) => {
  const baas = await nieuw('Baas'), bram = await nieuw('Bram'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${baas.id}`);
  const a = await telefoon(browser, baas), b = await telefoon(browser, bram);
  await a.evaluate(async () => { await Shopping.createList('Typen', { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Typen');
  await typ(a, 'melk'); await delen(a, b); await gelijk(b); await backup(b);
  const id = await b.evaluate(async () => (await DB.all()).find(r => r.id.startsWith('__sl-')).id.slice(5));
  if (ms) await traag(b, 'list', ms);
  if (wat === 'weggehaald') await S.call('samen_leave', { list: id, user: bram.id }, baas.token);
  else if (wat.startsWith('stoppen')) { await antwoordWeg(b, 'samen_leave'); await b.click('#samenInfo'); await b.click('#samenStop'); await expect(b.locator('[data-err]')).toBeVisible(); await b.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click())); await b.waitForTimeout(300); }
  else await S.call('samen_leave', { list: id }, bram.token);
  await b.evaluate(() => { Samen.sync(); });
  const namen = await doortypen(b, 2 * ms + 2500);
  await b.waitForTimeout(2 * ms + 800); await gelijk(b); await backup(b);
  const er = (await alles(b)).split(',');
  expect(namen.length).toBeGreaterThan(8);
  expect(namen.filter(n => !er.includes(n))).toEqual([]);
  if (wat !== 'op een ander toestel gestopt') expect(er).toContain('melk');
  expect(new Set(er).size, 'niets dubbel').toBe(er.length);
  await b.reload(); await gelijk(b); expect((await alles(b)).split(',').sort()).toEqual(er.sort());
  expect(b.fouten).toEqual([]);
});

test('van twee lijsten tegelijk weggehaald terwijl de verbinding hapert: niets kwijt', async ({ browser }) => {
  const baas = await nieuw('Baas'), bram = await nieuw('Bram'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${baas.id}`);
  const a = await telefoon(browser, baas), b = await telefoon(browser, bram);
  for (const n of ['Een', 'Twee']) { await a.evaluate(async n => { await Shopping.createList(n, { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); }, n); await expect(a.locator('#shopName')).toHaveText(n); await typ(a, 'uit ' + n); await delen(a, b); await expect(b.locator('#shopName')).toHaveText(n); }
  await gelijk(b); await backup(b);
  await b.evaluate(async () => { await Shopping.switchTo(Shopping.listsInfo().find(l => l.name === 'Een').id); Shopping.render(document.querySelector('#view')); });
  for (const id of await b.evaluate(async () => (await DB.all()).filter(r => r.id.startsWith('__sl-')).map(r => r.id.slice(5)))) await S.call('samen_leave', { list: id, user: bram.id }, baas.token);
  let keer = 0; await b.route('**/api.php?action=samen_keep*', async r => { if (r.request().method() === 'POST' && ++keer === 2) await r.abort(); else await r.continue(); });
  await b.evaluate(() => Samen.sync());
  await typ(b, 'taart'); await b.waitForTimeout(500);
  await gelijk(b); await gelijk(b);
  expect(await alles(b)).toBe('taart,uit Een,uit Twee');
});

test('delen starten en intussen een ander lijstje openen: het goede lijstje wordt gedeeld', async ({ browser }) => {
  const baas = await nieuw('Baas'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${baas.id}`);
  const a = await telefoon(browser, baas);
  for (const n of ['Prive', 'Samen']) { await a.evaluate(async n => { await Shopping.createList(n, { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); }, n); await expect(a.locator('#shopName')).toHaveText(n); await typ(a, 'uit ' + n); }
  await gelijk(a); await backup(a); await traag(a, 'list', 1200);
  await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart');
  await a.waitForTimeout(200); await a.evaluate(() => document.querySelector('.sheet [data-close]').click()); await a.waitForTimeout(300);
  await a.evaluate(async () => { await Shopping.switchTo(Shopping.listsInfo().find(l => l.name === 'Prive').id); Shopping.render(document.querySelector('#view')); });
  await expect.poll(async () => (await a.evaluate(async () => (await DB.all()).filter(r => r.id.startsWith('__sl-')).map(r => r.name))), { timeout: 15000 }).toEqual(['Samen']);
  await expect(a.locator('#shopName')).toHaveText('Prive');
  await expect(a.locator('#invCode')).toHaveCount(0);
});

test('delen mislukt, het venster blijft open, en dan nog eens tikken: er komt maar één gedeelde lijst', async ({ browser }) => {
  const baas = await nieuw('Baas'); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${baas.id}`);
  const a = await telefoon(browser, baas);
  await a.evaluate(async () => { await Shopping.createList('Eten', { emoji: '🛒', color: 'rood' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Eten');
  await typ(a, 'melk', 'brood'); await gelijk(a); await backup(a);
  await antwoordWeg(a, 'samen_create');
  await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart');
  await expect(a.locator('[data-err]')).toBeVisible();
  await gelijk(a);   // de app maakt het delen op de achtergrond af
  await expect.poll(() => a.evaluate(async () => (await DB.all()).filter(r => r.name === 'Eten' && r.id.startsWith('__shopping')).length)).toBe(0);
  await a.click('#samenStart'); await expect(a.locator('#invCode')).toBeVisible();
  await a.reload(); await gelijk(a);
  expect((await a.evaluate(() => Shopping.listsInfo())).filter(l => l.name === 'Eten').length).toBe(1);
  expect(Number(S.sql(`SELECT COUNT(*) n FROM recepten_samen_members WHERE user_id = ${baas.id}`)[0].n)).toBe(1);
  await zie(a, 'melk, brood');
});

test('uitloggen tijdens het omzetten: er blijft niets op het toestel staan', async ({ browser }) => {
  const { a, b } = await samen(browser, 'Weg ermee', ['geheim']);
  await traag(b, 'list', 800);
  await a.click('#samenInfo'); await a.click('[data-kick]'); await weggehaald(a);
  await b.evaluate(() => { Samen.sync(); }); await b.waitForTimeout(400);
  await b.evaluate(() => Sync.signOut({ force: true })); await b.waitForTimeout(2500);
  expect(await b.evaluate(async () => (await DB.all()).length)).toBe(0);
});

test('weggehaald, back-up lukt niet, opnieuw uitgenodigd: uitloggen kan weer', async ({ browser }) => {
  const { a, b } = await samen(browser, 'Terug', ['thee']);
  await b.route('**/api.php?action=list*', r => r.abort());
  await a.click('#samenInfo'); await a.click('[data-kick]'); await weggehaald(a);
  await b.evaluate(() => Samen.sync());
  expect(await b.evaluate(() => Sync.signOut())).toBe(false);
  await a.click('#samenInvite'); const code = await a.locator('#invCode').textContent();
  await b.evaluate(c => { location.hash = '#/samen/' + c; }, code.replace('-', '')); await b.click('[data-yes]');
  await b.unroute('**/api.php?action=list*'); await gelijk(b);
  expect(await b.evaluate(() => Sync.signOut())).toBe(true);
});

test('half getypte tekst blijft staan als er iets van de ander binnenkomt', async ({ browser }) => {
  const { a, b } = await samen(browser, 'Typen', ['melk']);
  await b.fill('#shopAdd [name=item]', 'pinda'); await b.evaluate(() => document.activeElement.blur());
  await typ(a, 'thee'); await gelijk(a); await gelijk(b);
  await zie(b, 'melk, thee');
  await expect(b.locator('#shopAdd [name=item]')).toHaveValue('pinda');
});

test('oude server zonder samen_sync: de app werkt gewoon, zonder knop', async ({ browser }) => {
  const u = await nieuw('Oudeserver');
  const a = await telefoon(browser, u);
  await a.context().route('**/api.php?action=samen_*', r => r.fulfill({ status: 404, json: { error: 'Onbekende actie.' } }));
  await a.reload(); await a.waitForTimeout(2500);
  await typ(a, 'melk'); await tik(a, 'melk'); await zie(a, 'melk*');
  await a.click('#shopLists');
  await expect(a.locator('[data-act=samen]')).toHaveCount(0);
  expect(a.fouten).toEqual([]);
});

// Als laatste: hier logt de beheerder uit, daarna kan de testserver geen nieuwe accounts meer maken
test('klantkaarten blijven van jezelf, Paklijst-boodschappen kunnen niet mee, uitloggen wacht op versturen', async ({ browser }) => {
  const a = await telefoon(browser, beheerder());
  await a.evaluate(async () => {
    const h = (await DB.get('__shopping')) || { id: '__shopping', items: [] };
    h.cards = [{ id: 'c1', name: 'Jumbo', number: '2620000123456' }]; await DB.put(h);
    await DB.put({ id: '__shopping-pak', type: 'shoplist', name: 'Pak', color: 'olijf', createdAt: 5, items: [{ id: 'p1', name: 'tent', qty: null, unit: '', checked: false, from: ['Paklijst'], refs: ['r1'] }] });
    await Shopping.load(); await Shopping.switchTo('__shopping-pak'); Shopping.render(document.querySelector('#view'));
  });
  await expect(a.locator('#shopName')).toHaveText('Pak');
  await gelijk(a);
  await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart');
  await expect(a.locator('[data-err]')).toContainText('uit je Paklijst');
  await a.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click()));
  expect(S.sql("SELECT COUNT(*) n FROM recepten_samen_items WHERE data LIKE '%tent%' OR data LIKE '%2620000%'")[0].n == 0).toBe(true);
  // Uitloggen zonder internet terwijl er nog iets klaarstaat: niet zomaar weggooien
  await a.evaluate(async () => { await Shopping.createList('Uit', { emoji: '🛒', color: 'teal' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Uit');
  await typ(a, 'zout'); await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart'); await expect(a.locator('#invCode')).toBeVisible();
  await a.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click()));
  await a.route('**/api.php?action=samen_sync*', r => r.abort());
  await typ(a, 'peper');
  expect(await a.evaluate(() => Sync.signOut())).toBe(false);
  await a.unroute('**/api.php?action=samen_sync*');
  expect(await a.evaluate(() => Sync.signOut())).toBe(true);
  expect(await a.evaluate(async () => (await DB.all()).length)).toBe(0);
  expect(S.sql("SELECT COUNT(*) n FROM recepten_samen_items WHERE data LIKE '%peper%'")[0].n == 1).toBe(true);
  expect(a.fouten).toEqual([]);
});

test('app sluiten vlak na een tik: het vinkje blijft, en een aantal telt niet dubbel', async ({ browser }) => {
  const a = await telefoon(browser, beheerder());
  await a.evaluate(async () => { await Shopping.createList('Snel', { emoji: '🛒', color: 'olijf' }); Shopping.render(document.querySelector('#view')); });
  await expect(a.locator('#shopName')).toHaveText('Snel');
  await typ(a, 'melk', 'brood');
  await gelijk(a);
  await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart');
  await expect(a.locator('#invCode')).toBeVisible();
  await a.evaluate(() => document.querySelectorAll('.sheet [data-close]').forEach(x => x.click()));
  await gelijk(a);
  // De database van het toestel is te traag: de tik staat er nog niet in als de app dichtgaat
  await a.evaluate(() => { DB.rawPut = () => new Promise(() => {}); });
  await tik(a, 'brood');
  await a.reload();
  await zie(a, 'melk, brood*', 'het vinkje staat er nog');
  // Andersom: de tik stond al in de database, maar het vangnet was nog niet opgeruimd
  await a.evaluate(() => { const weg = Storage.prototype.removeItem; Storage.prototype.removeItem = function (k) { if (!String(k).startsWith('ricetta-samen-net')) weg.call(this, k); };
    const li = [...document.querySelectorAll('.shop-item')].find(x => x.textContent.includes('melk')); li.querySelector('.shop-qty b').click(); return new Promise(r => setTimeout(() => { document.querySelector(`.shop-item[data-id="${li.dataset.id}"] [data-q="1"]`).click(); setTimeout(r, 300); }, 450)); });
  await gelijk(a);
  await a.reload();
  await zie(a, 'melk 2, brood*');
  await gelijk(a); await a.reload();
  await zie(a, 'melk 2, brood*', 'niet dubbel geteld');
  expect(await a.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('ricetta-samen-net')).length)).toBe(0);
  expect(a.fouten).toEqual([]);
});

});
