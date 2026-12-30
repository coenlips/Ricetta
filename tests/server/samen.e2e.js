// Twee telefoons met één gedeelde boodschappenlijst, met de echte server en een echte database.
const { test, expect } = require('@playwright/test');

let S;
test.setTimeout(60_000);
test.beforeAll(async () => { S = await (await import('./start.mjs')).start({ port: 8896, origins: ['http://localhost:8123'] }); });
test.afterAll(async () => { const e = S?.phpErrors() || []; S?.stop(); expect(e).toEqual([]); });

let nr = 0;
const nieuw = async naam => { const u = await S.user(`${naam}${++nr}`); S.sql(`UPDATE recepten_users SET onboarded = 1, must_change = 0 WHERE id = ${u.id}`); return { ...u, user: { ...u.user, onboarded: true, mustChange: false } }; };
const beheerder = () => { S.sql(`UPDATE recepten_users SET onboarded = 1 WHERE id = ${S.admin.id}`); return { ...S.admin, user: { ...S.admin.user, onboarded: true } }; };

// Een telefoon waarop iemand is ingelogd
async function telefoon(browser, u, { hash = '#/boodschappen' } = {}) {
  const ctx = await browser.newContext({ bypassCSP: true, serviceWorkers: 'block' });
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
  await expect(a.locator('[data-kick]')).toHaveCount(0);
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
