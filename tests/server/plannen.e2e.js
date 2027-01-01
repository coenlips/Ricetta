// Samen plannen zoals je het op het scherm doet: vragen, meedoen, samen een week maken, privé houden, verwijderen en stoppen. Twee telefoons, echte server.
const { test, expect } = require('@playwright/test');

let S; const open = [];
test.beforeAll(async () => { S = await (await import('./start.mjs')).start({ port: 8894, origins: ['http://localhost:8123'] }); });
test.afterAll(async () => { const e = S?.phpErrors() || []; S?.stop(); expect(e).toEqual([]); });
test.afterEach(async () => { for (const c of open.splice(0)) await c.close(); for (const t of ['recepten_omg', 'recepten_omg_members', 'recepten', 'recepten_samen_lists', 'recepten_samen_members', 'recepten_invites', 'recepten_fails']) S.sql(`DELETE FROM ${t}`);   // recepten_fails: de grens van 20 uitnodigingen per dag telt anders door over de tests heen
});
const met = t => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const foto = async (p, naam) => { if (process.env.FOTO) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.FOTO}/${naam}.png` }); } };

async function telefoon(browser, u, more = {}) {
  S.sql(`UPDATE recepten_users SET onboarded = 1, must_change = 0 WHERE id = ${u.id}`);
  const ctx = await browser.newContext({ bypassCSP: true, serviceWorkers: 'block', ...more }); open.push(ctx);   // na de test dicht: anders zet de back-up van dit toestel nog iets neer voor de volgende test
  await ctx.addInitScript(({ url, id, token, user }) => {
    localStorage.setItem('recepten-sync-config-override', JSON.stringify({ api: url })); localStorage.setItem('ricetta-onboarded', '1'); localStorage.setItem('ricetta-email-asked', String(Date.now())); sessionStorage.setItem('ricetta-draaien', '1');
    if (!localStorage.getItem('recepten-sync-session')) { localStorage.setItem('recepten-sync-session', JSON.stringify({ token, user })); localStorage.setItem('recepten-sync-owner', JSON.stringify(id)); }
  }, { url: S.url, id: u.id, token: u.token, user: { ...u.user, onboarded: true, mustChange: false } });
  const page = await ctx.newPage(); page.fouten = []; page.on('pageerror', e => page.fouten.push(e.message)); page.on('dialog', d => { page.vraag = d.message(); d.accept(); });
  await page.goto('/#/menus'); await page.waitForFunction(() => typeof Plannen !== 'undefined' && Sync.status().state === 'on' && document.querySelector('.mm-side'));
  await page.evaluate(() => Omgeving.sync());
  return page;
}
const recept = (p, id, title, more = {}) => p.evaluate(async r => { await DB.put(r); await loadRecipes(); }, { id, title, ingredients: '500 g gehakt\n1 ui', steps: 'Koken', notes: 'geheim', servings: 4, categories: [], tags: [], courses: ['Hoofdgerecht'], createdAt: 1, ...more });
const sync = async (...ps) => { for (const p of ps) { await p.evaluate(() => Omgeving.sync()); expect(await p.evaluate(() => Omgeving.error)).toBe(''); } };
const naarMenus = async p => { await p.evaluate(() => { location.hash = '#/menus'; }); await expect(p.locator('.mm-one')).toBeVisible(); };
const nieuweWeek = async (p, zet) => { await naarMenus(p); await p.evaluate(() => Weeks.openDate()); await p.waitForTimeout(450); if (zet) await zet(p); await p.locator('#wkGo').click(); await expect(p.locator('.wk-rows')).toBeVisible(); return p.evaluate(() => document.querySelector('.wk').dataset.week); };
const kies = async (p, dag, titel) => { await p.locator(`.wk [data-day="${dag}"] [data-pick]`).click(); await p.waitForTimeout(450); await p.locator('#wdList .mp-row', { hasText: titel }).click(); await p.locator('.wk-done').click(); await expect(p.locator('.sheet')).toHaveCount(0); };

async function twee(browser, more) {
  const coen = S.admin, bram = await S.user('Bram' + Math.random().toString(36).slice(2, 7));
  const code = (await S.call('invite_create', {}, coen.token)).data.code; await S.call('invite_accept', { code }, bram.token);
  return [await telefoon(browser, coen, more), await telefoon(browser, bram, more), bram];
}
async function samen(browser, more) {
  const [a, b, bram] = await twee(browser, more);
  await a.evaluate(async id => { await Omgeving.create('La Famiglia Rossi'); await Omgeving.invite([id]); }, bram.id);
  await sync(b); await b.evaluate(() => Omgeving.answer(Omgeving.invited[0].id, true)); await sync(a, b);
  await a.evaluate(() => Samen.sync()); await b.evaluate(() => Samen.sync());
  return [a, b, bram];
}

test('beginnen, vragen, meedoen en samen een week maken', async ({ browser }) => {
  const [a, b, bram] = await twee(browser), naam = bram.user.name;
  await expect(b.locator('.sp-row, .sp-topbtn')).toHaveCount(0);   // de proef: alleen de beheerder kan beginnen
  await foto(a, '1-regel');
  await a.locator('[data-spstart]').click(); await expect(a.locator('#spName')).toHaveAttribute('placeholder', 'La Famiglia Rossi'); await expect(a.locator('#spGo')).toBeDisabled();
  await a.locator('#spName').fill('Familie <b>Test</b>'); await a.locator('#spWho .ppl', { hasText: naam }).click(); await foto(a, '2-beginnen'); await a.locator('#spGo').click();
  await expect(a.locator('.sheet')).toHaveCount(0); await expect(a.locator('.sp-topbtn')).toHaveAccessibleName(met(`Wacht op ${naam}`)); await expect(a.locator('.sp-topbtn')).toHaveAccessibleName(met('Familie <b>Test</b>'));
  await sync(b); await expect(b.locator('.sp-row.ask')).toContainText('Coen vraagt je om samen te plannen');
  await b.evaluate(() => { location.hash = '#/'; }); await expect(b.locator('#inboxBanner')).toContainText('Coen vraagt je'); await foto(b, '3-melding'); await b.locator('#inboxBanner .btn').click();
  await foto(b, '4-vraag'); await b.locator('#spYes').click(); await expect(b.locator('.sp-topbtn')).toHaveAccessibleName(met('Samen met Coen'));
  await sync(a); await expect(a.locator('.sp-topbtn')).toHaveAccessibleName(met(`Samen met ${naam}`));
  // Allebei mogen de naam veranderen
  await b.locator('[data-spenv]').click(); await b.locator('#spName').fill('La Famiglia Rossi'); await b.locator('#spSave').click(); await expect(b.locator('#toast')).toContainText('Naam bewaard'); await foto(b, '5-omgeving'); await b.locator('.sheet [data-close]').first().click(); await expect(b.locator('.sheet')).toHaveCount(0);
  await sync(a); await expect(a.locator('.sp-topbtn')).toHaveAccessibleName(met('La Famiglia Rossi'));

  // Een nieuwe week is vanzelf samen
  await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  const w = await nieuweWeek(a, async p => { await expect(p.locator('#wkPriv')).not.toBeChecked(); await foto(p, '6-nieuwe-week'); }); expect(w).toMatch(/^__om-w-/);
  await expect(a.locator('.wk .sp-tag')).toContainText('La Famiglia Rossi'); await kies(a, 0, 'Lasagne'); await a.waitForTimeout(100); await sync(a, b);
  await expect(b.locator('.mm-week')).toContainText('1 gerecht'); await expect(b.locator('.mm-week b .sp-mark')).toHaveAccessibleName('La Famiglia Rossi'); await expect(b.locator('.mm-week')).not.toContainText('Rossi'); await foto(b, '7-overzicht');
  // ook in de ruime weergave alleen het icoon, voor de naam
  await b.locator('#mmView').click(); await expect(b.locator('.mm-bd b .sp-mark')).toHaveAccessibleName('La Famiglia Rossi'); await expect(b.locator('.mm-bd')).not.toContainText('Rossi'); await foto(b, '7b-ruim');
  await b.locator('#mmView').click(); await expect(b.locator('.mm-week')).toBeVisible();
  await b.locator('.mm-week').click(); await expect(b.locator('.wk [data-day="0"]')).toContainText('Lasagne'); await kies(b, 1, 'Soep'); await b.waitForTimeout(100); await foto(b, '8-week');
  // Het komt binnen terwijl Coen de week open heeft
  await sync(b, a); await expect(a.locator('.wk [data-day="1"]')).toContainText('Soep');

  // Recept van een ander: koken en bewaren kan, wijzigen niet
  await a.locator('.wk [data-day="1"] [data-pick]').click(); await a.locator('.wk-pick [data-open]').click(); await expect(a.locator('.detail-title')).toHaveText('Soep');
  await expect(a.locator('.detail')).toContainText(`Recept van ${naam}`); await expect(a.locator('.detail')).not.toContainText('geheim');
  for (const x of ['[data-more]', '[data-share]', '[data-fav]', '[data-adapt]', '#shareBtn', '[data-go^="#/edit"]']) await expect(a.locator(x)).toHaveCount(0);
  await foto(a, '9-recept'); await a.locator('#lentSave').scrollIntoViewIfNeeded(); await foto(a, '9b-recept');
  const id = await a.evaluate(() => location.hash); await a.evaluate(h => { location.hash = h.replace('#/r/', '#/edit/'); }, id); await expect(a).toHaveURL(new RegExp('#/r/'));
  expect(await a.evaluate(() => state.recipes.map(r => r.title))).not.toContain('Soep');
  await a.locator('#lentSave').click(); await expect(a.locator('.detail')).toContainText('staat ook in je eigen recepten'); expect(await a.evaluate(() => state.recipes.filter(r => r.title === 'Soep').length)).toBe(1);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('boodschappen: bij een week samen staat de gezamenlijke lijst voor, bij je eigen week niet', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne');
  await a.evaluate(async () => { const l = await Shopping.createList('Van mij'); await Shopping.switchTo(l.id); });
  await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await a.locator('.page-fab[data-wkshop]').click();
  await expect(a.locator('.list-chip.on')).toContainText('La Famiglia Rossi'); await foto(a, '10-boodschappen'); await a.locator('#shopAdd').click(); await expect(a.locator('.sheet')).toHaveCount(0);
  await a.evaluate(() => Samen.flush()); await b.evaluate(() => Samen.sync());
  expect(await b.evaluate(async () => { const id = Plannen.list(); await Shopping.switchTo(id); return Shopping.listsInfo().find(l => l.id === id).open; })).toBe(2);
  // De lijst stop je niet los
  await b.evaluate(() => { location.hash = '#/boodschappen'; }); await b.locator('#samenInfo').click(); await expect(b.locator('#samenStop')).toHaveCount(0); await expect(b.locator('#samenInvite')).toHaveCount(0); await b.locator('#samenPlan').click(); await expect(b.locator('#spStop')).toBeVisible();
  // Een week voor jezelf: gewone lijstje, en Bram ziet hem niet
  const eigen = await nieuweWeek(a, async p => { await p.locator('.wk-priv').click(); await expect(p.locator('#wkPriv')).toBeChecked(); }); expect(eigen).toMatch(/^__week-/);
  await expect(a.locator('.wk .sp-tag')).toHaveCount(0); await kies(a, 0, 'Lasagne'); await a.locator('.page-fab[data-wkshop]').click(); await expect(a.locator('.list-chip.on')).not.toContainText('Rossi');
  await sync(a, b); expect(await b.evaluate(async () => (await Weeks.all()).length)).toBe(1);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('van samen naar alleen voor jezelf en terug, verwijderen en terughalen', async ({ browser }) => {
  const [a, b, bram] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  const w = await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b); await b.evaluate(h => { location.hash = h; }, '#/menu/' + w); await kies(b, 1, 'Soep'); await sync(b, a);
  // Bram maakte de week niet: hij kan hem niet voor zichzelf houden
  await b.locator('[data-wkedit]').click(); await expect(b.locator('#wkPriv')).toHaveCount(0); await expect(b.locator('.sheet')).toContainText('Deze week is van jullie samen'); await b.locator('.sheet [data-close]').first().click();
  await a.locator('[data-wkedit]').click(); await a.locator('.wk-priv').click(); await a.locator('#wkGo').click(); await expect(a.locator('.wk .sp-tag')).toHaveCount(0); await expect(a.locator('.wk')).toHaveAttribute('data-week', /^__week-/);
  await expect(a.locator('.wk [data-day="0"]')).toContainText('Lasagne'); await expect(a.locator('.wk [data-day="1"]')).toContainText('Soep');
  expect(await a.evaluate(async () => (await Weeks.all()).map(w => w.days[1].dishes[0].dish))).toEqual([expect.stringMatching(/^__dish-uit-/)]);
  await sync(a, b); await expect(b.locator('.mm-one')).toBeVisible(); await expect(b.locator('.mm-week')).toHaveCount(0);
  // En weer samen
  await a.locator('[data-wkedit]').click(); await a.locator('.wk-priv').click(); await a.locator('#wkGo').click(); await expect(a.locator('.wk .sp-tag')).toHaveCount(1); await sync(a, b);
  await expect(b.locator('.mm-week')).toHaveCount(1); expect(await a.evaluate(async () => (await Weeks.all()).length)).toBe(1);
  // Bram verwijdert, Coen heeft de week open en haalt hem terug
  await b.locator('.mm-week').click(); await b.locator('[data-wkedit]').click(); await b.locator('#wkDel').click(); expect(b.vraag).toContain('verdwijnt bij iedereen'); await expect(b.locator('.mm-week')).toHaveCount(0);
  await sync(b, a); await expect(a.locator('#toast')).toContainText(`${bram.user.name} heeft deze week verwijderd`); await foto(a, '11-verwijderd'); await a.locator('.toast-act').click(); await expect(a.locator('.mm-week')).toHaveCount(1);
  await sync(a, b); await expect(b.locator('.mm-week')).toHaveCount(1);
  // Zelf verwijderen en meteen ongedaan maken
  await a.locator('.mm-week').click(); await a.locator('[data-wkedit]').click(); await a.locator('#wkDel').click(); await a.locator('.toast-act').click(); await expect(a.locator('.mm-week')).toHaveCount(1); await sync(a, b); await expect(b.locator('.mm-week')).toHaveCount(1);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('stoppen, nee zeggen, intrekken en Engels', async ({ browser }) => {
  const [a, b, bram] = await samen(browser); await recept(a, 'ra', 'Lasagne');
  await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b);
  await b.locator('[data-spenv]').click(); await b.locator('#spStop').click(); await expect(b.locator('#toast')).toContainText('Je plant niet meer samen');
  await expect(b.locator('.sp-row, .sp-topbtn')).toHaveCount(0); await expect(b.locator('.mm-week')).toContainText('1 gerecht'); await expect(b.locator('.sp-tag, .sp-mark')).toHaveCount(0);
  await naarMenus(a); await sync(a); await expect(a.locator('.sp-topbtn')).toHaveAccessibleName(met('Je bent nog alleen'));
  // Opnieuw vragen, intrekken, vragen, nee
  const vraag = async () => { await a.locator('#spWho .ppl', { hasText: bram.user.name }).click(); await a.locator('#spGo').click(); await expect(a.locator('[data-spback]')).toHaveCount(1); };
  await a.locator('[data-spenv]').click(); await vraag(); await sync(b); await expect(b.locator('.sp-row.ask')).toHaveCount(1);
  await a.locator('[data-spback]').click(); await expect(a.locator('#spGo')).toBeVisible(); await sync(b); await expect(b.locator('.sp-row, .sp-topbtn')).toHaveCount(0);
  await vraag(); await sync(b); await b.locator('.sp-row.ask').click(); await b.locator('#spNo').click(); await expect(b.locator('.sp-row, .sp-topbtn')).toHaveCount(0); await sync(a); await expect(a.locator('#spGo')).toBeVisible();
  await b.evaluate(() => { localStorage.setItem('ricetta-lang', 'en'); });
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('slepen terwijl er iets van de ander binnenkomt: het slepen loopt gewoon af', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  const w = await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b);
  await b.evaluate(h => { location.hash = h; }, '#/menu/' + w); await expect(b.locator('.wk-rows')).toBeVisible();
  const cdp = await a.context().newCDPSession(a);
  const vinger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const midden = async n => { const r = await a.locator(`.wk-rows [data-day="${n}"]`).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const [x0, y0] = await midden(0), [x1, y1] = await midden(2);
  await vinger('touchStart', x0, y0); await expect(a.locator('.wk-ghost')).toHaveCount(1); await vinger('touchMove', x0, y0 + 30);
  await kies(b, 5, 'Soep'); await sync(b); await a.evaluate(() => Omgeving.sync()); await a.waitForTimeout(500);
  await vinger('touchMove', x1, y1); await vinger('touchEnd');
  await expect(a.locator('.wk-ghost, .wk-line')).toHaveCount(0); await expect(a.locator('body')).not.toHaveClass(/shop-dragging/);
  await expect(a.locator('.wk-rows [data-day="2"]')).toContainText('Lasagne'); await expect(a.locator('.wk-rows [data-day="5"]')).toContainText('Soep');
  expect(a.fouten).toEqual([]);
});

test('vul lege dagen in een week samen: wat de ander intussen kiest blijft staan', async ({ browser }) => {
  const [a, b] = await samen(browser);
  for (const [id, t] of [['ra', 'Lasagne'], ['rc', 'Curry'], ['rd', 'Stamppot']]) await recept(a, id, t);
  await recept(b, 'rb', 'Soep');
  const w = await nieuweWeek(a); await sync(a, b); await b.evaluate(h => { location.hash = h; }, '#/menu/' + w); await expect(b.locator('.wk-rows')).toBeVisible();
  await a.locator('[data-wkfill]:visible').click(); await expect(a.locator('.wk-prop')).toHaveCount(3);
  const dag = Number(await a.locator('.wk-prop').first().getAttribute('data-day'));
  await kies(b, dag, 'Soep'); await sync(b, a);
  await expect(a.locator(`.wk-rows [data-day="${dag}"]`)).toContainText('Soep'); await expect(a.locator('.wk-prop')).toHaveCount(2);
  await a.locator('[data-pgo]').click(); await expect(a.locator('.wk-pbar')).toHaveCount(0); await a.waitForTimeout(200); await sync(a, b);
  await expect(b.locator(`.wk-rows [data-day="${dag}"]`)).toContainText('Soep'); await expect(b.locator('.wk-rows .wk-row:not(.empty)')).toHaveCount(3);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('recept van een ander: losse kopie zonder notities, pdf zonder openbare link', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  const w = await nieuweWeek(b); await kies(b, 1, 'Soep'); await sync(b, a);
  await a.evaluate(h => { location.hash = h; }, '#/menu/' + w); await expect(a.locator('.wk-rows [data-day="1"]')).toContainText('Soep');
  const links = []; a.on('request', r => { if (r.url().includes('action=link_create')) links.push(r.postData()); });
  await a.locator('[data-wkshare]:visible').first().click(); await a.locator('#wsPdf').click(); await a.locator('#wpAll').click(); await expect(a.locator('.sheet')).toContainText('met alle recepten');
  expect(links).toEqual([]);
  await a.locator('.sheet [data-close]').first().click(); await expect(a.locator('.sheet')).toHaveCount(0);
  await a.locator('[data-wkshare]:visible').first().click(); await a.locator('#sendPicker .ppl').first().click(); await a.locator('#sendBtn').click(); await expect(a.locator('#toast')).toContainText('Verstuurd');
  const post = JSON.stringify(S.sql('SELECT data FROM recepten_inbox ORDER BY id DESC LIMIT 1'));
  expect(post).toContain('Soep'); expect(post).not.toContain('geheim'); expect(post).not.toContain('__om-'); expect(post).not.toContain('omrecept');
  expect(a.fouten).toEqual([]);
});

test('uitloggen: een wijziging zonder internet gaat eerst nog naar de ander', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(b, 'rb', 'Soep');
  const w = await nieuweWeek(a); await sync(a, b); await b.evaluate(h => { location.hash = h; }, '#/menu/' + w); await expect(b.locator('.wk-rows')).toBeVisible();
  await b.context().setOffline(true); await kies(b, 3, 'Soep'); await b.waitForTimeout(200); expect(await b.evaluate(() => Omgeving.waiting())).toBeGreaterThan(0);
  await b.context().setOffline(false); expect(await b.evaluate(() => Sync.signOut())).toBe(true);
  expect(await b.evaluate(async () => [(await DB.all()).length, Omgeving.env, state.lent.size])).toEqual([0, null, 0]);
  await sync(a); await expect(a.locator('.wk-rows [data-day="3"]')).toContainText('Soep');
});

test('na aanraken zonder slepen blijft wat de ander wijzigt binnenkomen', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  const w = await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b);
  await b.evaluate(h => { location.hash = h; }, '#/menu/' + w); await expect(b.locator('.wk-rows')).toBeVisible();
  const cdp = await a.context().newCDPSession(a);
  const vingers = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
  await a.evaluate(() => scrollTo(0, 0)); const r = await a.locator('.wk-rows [data-day="0"]').boundingBox(), p = [r.x + r.width / 2, r.y + r.height / 2], q = [p[0], p[1] + r.height];
  expect(await a.evaluate(p => !!document.elementFromPoint(...p).closest('.wk-rows [data-day="0"]'), p)).toBe(true);
  const komt = async dag => { await kies(b, dag, 'Soep'); await sync(b); await a.evaluate(() => Omgeving.sync()); await expect(a.locator(`.wk-rows [data-day="${dag}"]`)).toContainText('Soep', { timeout: 2000 }); };
  // vegen
  await vingers('touchStart', p); await vingers('touchMove', [p[0], p[1] - 60]); await vingers('touchEnd'); await a.evaluate(() => scrollTo(0, 0)); await komt(2);
  // afgebroken door het toestel
  await vingers('touchStart', p); await vingers('touchCancel'); await komt(3);
  // twee vingers, terwijl ze er nog op liggen
  await vingers('touchStart', p); await vingers('touchStart', p, q); await komt(4); await vingers('touchEnd');
  // vasthouden: pas na loslaten verschijnt het
  await a.evaluate(() => scrollTo(0, 0)); await a.waitForTimeout(400);
  await vingers('touchStart', p); await expect(a.locator('.wk-ghost')).toHaveCount(1); await kies(b, 5, 'Soep'); await sync(b); await a.evaluate(() => Omgeving.sync()); await a.waitForTimeout(400);
  await expect(a.locator('.wk-rows [data-day="5"]')).not.toContainText('Soep'); await vingers('touchEnd'); await expect(a.locator('.wk-rows [data-day="5"]')).toContainText('Soep', { timeout: 2000 });
  expect(a.fouten).toEqual([]);
});

test('week voor jezelf houden: wat de ander net toevoegde gaat mee, en zonder internet gebeurt er niets', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  const w = await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b);
  const om = async () => { await a.locator('[data-wkedit]').click(); await a.waitForTimeout(450); await a.locator('.wk-priv').click(); await a.locator('#wkGo').click(); };
  await b.evaluate(async id => { const x = await DB.get(id); x.days[2].dishes.push({ id: 'rb' }); await DB.put(x); }, w); await sync(b);
  await a.context().setOffline(true); await om(); await expect(a.locator('#toast')).toContainText('alleen met internet'); await a.context().setOffline(false);
  await a.locator('.sheet [data-close]').first().click(); await expect(a.locator('.sheet')).toHaveCount(0); expect(await a.evaluate(async () => (await Weeks.all()).map(x => x.id))).toEqual([w]);
  await b.evaluate(h => { location.hash = h; }, '#/menu/' + w); await expect(b.locator('.wk')).toBeVisible();
  await om(); await expect(a.locator('.wk')).toHaveAttribute('data-week', /^__week-/); await expect(a.locator('.wk [data-day="2"]')).toContainText('Soep');
  await sync(a, b); await expect(b.locator('#toast')).toContainText('Coen houdt deze week voortaan voor zichzelf'); await expect(b.locator('.toast-act')).toHaveCount(0);
  // Terug naar samen zonder internet: de eigen week blijft
  await a.context().setOffline(true); await om(); await expect(a.locator('#toast')).toContainText('alleen met internet'); await a.context().setOffline(false);
  expect(await a.evaluate(async () => (await Weeks.all()).map(x => x.id.slice(0, 7)))).toEqual(['__week-']);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('noodrem of intussen gestopt: een nieuwe week is gewoon van jezelf', async ({ browser }) => {
  const [a] = await samen(browser);
  S.sql("REPLACE INTO recepten_kv (k, v) VALUES ('omg_uit', '1')");
  try {
    await a.evaluate(() => Omgeving.sync()); await naarMenus(a); await expect(a.locator('.sp-topbtn')).toHaveAccessibleName(met('Staat even uit'));
    expect(await nieuweWeek(a, async p => { await expect(p.locator('#wkPriv')).toHaveCount(0); })).toMatch(/^__week-/);
  } finally { S.sql("DELETE FROM recepten_kv WHERE k = 'omg_uit'"); }
  await sync(a); expect(await nieuweWeek(a, async p => { await expect(p.locator('#wkPriv')).not.toBeChecked(); await p.evaluate(() => Omgeving.leave()); })).toMatch(/^__week-/);
  expect(a.fouten).toEqual([]);
});

test('omzetten zonder internet met een nieuwe begindatum: er verandert niets', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne');
  const w = await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b);
  const start = () => a.evaluate(async id => (await DB.get(id)).start, w), was = await start();
  await a.context().setOffline(true);
  await a.locator('[data-wkedit]').click(); await a.waitForTimeout(450); await a.locator('.wk-priv').click(); await a.locator('#wkGrid button:not(.out)', { hasText: /^13$/ }).click(); await a.locator('#wkGrid button:not(.out)', { hasText: /^19$/ }).click(); await a.locator('#wkGo').click();
  await expect(a.locator('#toast')).toContainText('alleen met internet');
  await a.locator('.sheet [data-close]').first().click(); await expect(a.locator('.sheet')).toHaveCount(0);
  expect(await start()).toBe(was);
});

// Dagen vanaf vandaag, in lokale tijd
const dag = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const eigenWeek = (p, id, start, recept) => p.evaluate(async ({ id, start, recept }) => DB.put({ id: '__week-' + id, type: 'week', start, persons: 2, later: [], createdAt: 1, days: Array.from({ length: 7 }, (_, i) => ({ id: id + i, persons: 2, dishes: i ? [] : [{ id: recept }] })) }), { id, start, recept });
const starts = p => p.evaluate(async () => (await Weeks.all()).map(w => `${Plannen.isShared(w) ? 'samen' : 'eigen'} ${w.start}`).sort());

test('al je weken samen vanuit het deelmenu: lopende en komende weken gaan mee, oude niet', async ({ browser }) => {
  const [a, b, bram] = await twee(browser), naam = bram.user.name;
  await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  await eigenWeek(a, 'oud', dag(-7), 'ra'); await eigenWeek(a, 'nu', dag(-6), 'ra'); await eigenWeek(a, 'straks', dag(3), 'ra'); await eigenWeek(b, 'vanb', dag(1), 'rb');
  await b.evaluate(() => { location.hash = '#/menu/__week-vanb'; }); await b.locator('[data-wkshare]').first().click(); await expect(b.locator('#wsWa')).toBeVisible(); await expect(b.locator('#wsAll')).toHaveCount(0);   // kan nog niet beginnen
  await b.locator('.sheet [data-close]').first().click();
  await a.evaluate(() => { location.hash = '#/menu/__week-nu'; }); await a.locator('[data-wkshare]').first().click(); await foto(a, 'al-1'); await a.locator('#wsAll').click({ delay: 20 });
  await expect(a.locator('.sp-weeks li')).toHaveCount(2); await a.waitForTimeout(450); await a.locator('#spWho .ppl', { hasText: naam }).click(); await foto(a, 'al-2'); await a.locator('#spGo').click();
  await expect(a.locator('.sheet')).toHaveCount(0); await expect(a).toHaveURL(/__om-w-/); await expect(a.locator('.wk')).toContainText('Lasagne');
  expect(await starts(a)).toEqual([`eigen ${dag(-7)}`, `samen ${dag(-6)}`, `samen ${dag(3)}`]);
  await sync(b); await b.evaluate(() => Omgeving.answer(Omgeving.invited[0].id, true)); await sync(b, a);
  expect(await starts(b)).toEqual([`eigen ${dag(1)}`, `samen ${dag(-6)}`, `samen ${dag(3)}`]);
  // Nu kan de ander zijn week er ook bij zetten
  await b.evaluate(() => { location.hash = '#/menu/__week-vanb'; }); await b.locator('[data-wkshare]').first().click(); await expect(b.locator('#wsAll')).toContainText('Met Coen'); await b.locator('#wsAll').click();
  await expect(b.locator('.sp-weeks li')).toHaveCount(1); await b.waitForTimeout(450); await foto(b, 'al-3'); await b.locator('#spAll').click(); await expect(b.locator('#toast')).toContainText('Je weken zijn nu van jullie samen');
  await sync(a); expect(await starts(a)).toEqual([`eigen ${dag(-7)}`, `samen ${dag(-6)}`, `samen ${dag(1)}`, `samen ${dag(3)}`]);
  // Niets meer over: dan gewoon het venster van Samen plannen
  await b.locator('[data-wkshare]').first().click(); await b.locator('#wsAll').click(); await expect(b.locator('#spStop')).toBeVisible(); await expect(b.locator('#toast')).toContainText('al van jullie samen');
  expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('al je weken samen zonder internet: er verandert niets en opnieuw proberen kan', async ({ browser }) => {
  const [a] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await eigenWeek(a, 'nu', dag(0), 'ra'); await eigenWeek(a, 'straks', dag(8), 'ra');
  await a.evaluate(() => { location.hash = '#/menu/__week-nu'; }); await a.locator('[data-wkshare]').first().click(); await a.locator('#wsAll').click(); await expect(a.locator('.sp-weeks li')).toHaveCount(2); await a.waitForTimeout(450);
  await a.context().setOffline(true); await a.locator('#spAll').click(); await expect(a.locator('.sheet [data-err]')).toContainText('internet'); await expect(a.locator('#spAll')).toHaveText('Deel deze weken'); expect(await starts(a)).toEqual([`eigen ${dag(0)}`, `eigen ${dag(8)}`]);
  await a.context().setOffline(false); await a.locator('#spAll').click(); await expect(a.locator('.sheet')).toHaveCount(0); await expect.poll(() => starts(a)).toEqual([`samen ${dag(0)}`, `samen ${dag(8)}`]);
});

test('al je weken samen: internet weg nadat de vraag al weg is, dan alleen de rest nog eens, en vinkjes gaan mee', async ({ browser }) => {
  const [a, , bram] = await twee(browser); await recept(a, 'ra', 'Lasagne'); await eigenWeek(a, 'nu', dag(0), 'ra'); await eigenWeek(a, 'straks', dag(8), 'ra');
  await a.evaluate(() => { MenuTicks.set('__week-nu/nu0', 'ra', ['500 g gehakt']); location.hash = '#/menu/__week-nu'; });
  await a.locator('[data-wkshare]').first().click(); await a.locator('#wsAll').click(); await a.waitForTimeout(450); await a.locator('#spWho .ppl', { hasText: bram.user.name }).click();
  let n = 0; await a.route(u => u.href.includes('action=omg_put'), r => (++n > 1 ? r.abort('internetdisconnected') : r.continue()));   // de eerste week komt aan, de tweede niet
  await a.locator('#spGo').click(); await expect(a.locator('#spAll')).toBeVisible(); await expect(a.locator('.sp-weeks li')).toHaveCount(1);
  await a.unrouteAll({ behavior: 'ignoreErrors' }); await a.waitForTimeout(450); await a.locator('#spAll').click(); await expect(a.locator('.sheet')).toHaveCount(0);
  await expect.poll(() => starts(a)).toEqual([`samen ${dag(0)}`, `samen ${dag(8)}`]);
  expect(await a.evaluate(() => Object.entries(MenuTicks.read()).map(([k, v]) => [k.startsWith('__om-w-'), v.ra]))).toEqual([[true, ['500 g gehakt']]]);
  expect(S.sql('SELECT COUNT(*) n FROM recepten_omg')[0].n).toBe(1); expect(a.fouten).toEqual([]);
});

test('al je weken samen: na een nee blijft de rij staan en vraag je iemand anders; weggaan tijdens het omzetten laat je waar je bent', async ({ browser }) => {
  const [a, b, bram] = await twee(browser); await recept(a, 'ra', 'Lasagne'); await eigenWeek(a, 'nu', dag(0), 'ra'); await eigenWeek(a, 'straks', dag(8), 'ra');
  await a.evaluate(async id => { await Omgeving.create(''); await Omgeving.invite([id]); }, bram.id); await sync(b); await b.evaluate(() => Omgeving.answer(Omgeving.invited[0].id, false)); await sync(a);
  await a.evaluate(() => { location.hash = '#/menu/__week-nu'; }); await a.locator('[data-wkshare]').first().click(); await expect(a.locator('#wsAll')).toContainText('huisgenoot'); await a.locator('#wsAll').click();
  await expect(a.locator('.sp-weeks li')).toHaveCount(2); await a.waitForTimeout(450); await a.locator('#spWho .ppl', { hasText: bram.user.name }).click();
  await a.route('**/api.php*', async r => { await new Promise(k => setTimeout(k, 300)); await r.continue(); });
  await a.locator('#spGo').click(); await expect(a.locator('#spGo')).toHaveText('Bezig…'); await a.evaluate(() => { location.hash = '#/boodschappen'; });
  await expect.poll(() => starts(a), { timeout: 15000 }).toEqual([`samen ${dag(0)}`, `samen ${dag(8)}`]); await a.waitForTimeout(600); await expect(a).toHaveURL(/#\/boodschappen$/); expect(a.fouten).toEqual([]);
});

test('huisje bij een brigadelid: beginnen met diegene, daarna is het huisje zonder plusje', async ({ browser }) => {
  const [a, b, bram] = await twee(browser); await recept(b, 'rb', 'Soep');
  await expect(a.locator('.mm-filter [data-spstart]')).toBeVisible(); await foto(a, 'huis-menus');
  await a.evaluate(id => { location.hash = '#/kookboek/' + id; }, bram.id); const huis = a.locator('.bk-top [data-sphouse]'); await expect(huis).toBeVisible(); await foto(a, 'huis-1');
  const [k, h] = [await a.locator('.bk-top [data-gone]').boundingBox(), await huis.boundingBox()]; expect(h.x).toBeGreaterThanOrEqual(k.x + k.width - 1); expect(Math.abs(h.y - k.y)).toBeLessThan(2);
  const lijn = b => b.locator('svg').evaluate(s => [s.getBoundingClientRect().width, getComputedStyle(s).strokeWidth]); expect(await lijn(huis)).toEqual(await lijn(a.locator('.bk-top [data-gone]')));   // even groot en even dik
  await huis.click(); await expect(a.locator('#spWho .ppl.on')).toHaveText(met(bram.user.name)); await expect(a.locator('#spGo')).toBeEnabled(); await a.waitForTimeout(450); await foto(a, 'huis-2'); await a.locator('#spGo').click(); await expect(a.locator('.sheet')).toHaveCount(0);
  await expect(huis).toHaveAccessibleName('Samen plannen: nog geen antwoord'); await sync(b); await b.evaluate(() => Omgeving.answer(Omgeving.invited[0].id, true)); await sync(a); await expect(huis).toHaveAccessibleName('Jullie plannen samen');
  await huis.click(); await expect(a.locator('#spStop')).toBeVisible();
  // De ander mag niemand erbij vragen, maar ziet het huisje bij Coen wel
  await b.evaluate(id => { location.hash = '#/kookboek/' + id; }, S.admin.id); await expect(b.locator('[data-sphouse]')).toHaveAccessibleName('Jullie plannen samen');
  expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('beginnen via het huisje bij Menu\'s: lopende weken gaan mee, oude weken en diners niet', async ({ browser }) => {
  const [a, , bram] = await twee(browser); await recept(a, 'ra', 'Lasagne'); await eigenWeek(a, 'oud', dag(-7), 'ra'); await eigenWeek(a, 'nu', dag(0), 'ra');
  await a.evaluate(() => DB.put({ id: '__menu-d', type: 'menu', title: 'Etentje', date: '2027-02-01', persons: 4, courses: [], dishes: [], plan: {}, createdAt: 1 }));
  await a.evaluate(() => { location.hash = '#/'; }); await a.evaluate(() => { location.hash = '#/menus'; }); await a.locator('.mm-filter [data-spstart]').click(); await expect(a.locator('.sp-weeks li')).toHaveCount(1); await a.waitForTimeout(450);
  await a.locator('#spWho .ppl', { hasText: bram.user.name }).click(); await a.locator('#spGo').click(); await expect(a.locator('.sheet')).toHaveCount(0);
  await expect.poll(() => starts(a)).toEqual([`eigen ${dag(-7)}`, `samen ${dag(0)}`]);
  expect(await a.evaluate(async () => (await DB.all()).filter(x => x.type === 'menu' && !x.deleted).map(x => x.id))).toEqual(['__menu-d']); expect(a.fouten).toEqual([]);
});

test('dubbel tikken op het huisje terwijl de weken nog geladen worden: één venster', async ({ browser }) => {
  const [a] = await twee(browser); await a.evaluate(() => { const g = DB.all; DB.all = async () => { await new Promise(r => setTimeout(r, 400)); return g(); }; });
  const huis = a.locator('.mm-filter [data-spstart]'); await huis.click(); await a.waitForTimeout(80); await huis.click(); await expect(a.locator('#spWho')).toBeVisible(); await a.waitForTimeout(700); await expect(a.locator('.sheet')).toHaveCount(1);
});

test('samen plannen: een gerecht dat je toevoegt tijdens het omzetten blijft, ook in een andere week die je intussen opent', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(a, 'rs', 'Soep'); await eigenWeek(a, 'nu', dag(0), 'ra'); await eigenWeek(a, 'straks', dag(8), 'ra'); await eigenWeek(a, 'later', dag(16), 'ra');
  const open = id => a.evaluate(h => { location.hash = h; }, '#/menu/' + id), inWeek = async (p, start) => p.evaluate(async s => { const w = (await Weeks.all()).find(x => x.start === s); return w && [Plannen.isShared(w), w.days.map(d => d.dishes.length).join('')]; }, start);
  let traag = 250; await a.route('**/api.php*', async r => { await new Promise(k => setTimeout(k, traag)); await r.continue(); });
  await open('__week-nu'); await a.locator('[data-wkshare]').first().click(); await a.locator('#wsAll').click(); await expect(a.locator('.sp-weeks li')).toHaveCount(3); await a.waitForTimeout(450); await a.locator('#spAll').click();
  await a.locator('.sheet [data-close]').first().click(); await expect(a.locator('.sheet')).toHaveCount(0);
  await kies(a, 3, 'Soep');   // op de week die nog open staat
  await expect.poll(() => a.evaluate(() => location.hash), { timeout: 20000 }).toMatch(/__om-w-/); await expect.poll(() => inWeek(a, dag(0)), { timeout: 20000 }).toEqual([true, '1001000']);
  expect(await starts(a)).toEqual([`samen ${dag(0)}`, `samen ${dag(8)}`, `samen ${dag(16)}`]);
  // Nog een keer, met een andere week open dan waar je begon
  await eigenWeek(a, 'x', dag(24), 'ra'); await eigenWeek(a, 'y', dag(32), 'ra'); await open('__week-y'); await a.locator('[data-wkshare]').first().click(); await a.locator('#wsAll').click(); await expect(a.locator('.sp-weeks li')).toHaveCount(2); await a.waitForTimeout(450); await a.locator('#spAll').click();
  await open('__week-x'); await expect(a.locator('.wk[data-week="__week-x"]')).toBeVisible(); await expect(a.locator('.wk[data-week^="__om-w-"]')).toBeVisible({ timeout: 20000 }); await kies(a, 5, 'Soep');
  await expect.poll(() => inWeek(a, dag(24))).toEqual([true, '1000010']); await expect.poll(async () => (await starts(a)).filter(x => /eigen/.test(x)), { timeout: 20000 }).toEqual([]);
  await expect(a.locator('#toast')).not.toContainText('verwijderd'); await sync(a, b); expect(await inWeek(b, dag(0))).toEqual([true, '1001000']); expect(await inWeek(b, dag(24))).toEqual([true, '1000010']); expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('samen een week van vier dagen: de ander ziet er ook vier, korter maken komt ook over', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne');
  const w = await nieuweWeek(a, async p => { const d = p.locator('#wkGrid button:not(.out)'); await d.filter({ hasText: /^19$/ }).click(); await d.filter({ hasText: /^22$/ }).click(); }); expect(w).toMatch(/^__om-w-/);
  await expect(a.locator('.wk [data-day]')).toHaveCount(4); await kies(a, 3, 'Lasagne'); await a.waitForTimeout(100); await sync(a, b);
  await expect(b.locator('.mm-week')).toContainText('4 dagen'); await b.locator('.mm-week').click(); await expect(b.locator('.wk [data-day]')).toHaveCount(4); await expect(b.locator('.wk [data-day="3"]')).toContainText('Lasagne');
  await b.click('[data-wkedit]'); await b.waitForTimeout(450); const d = b.locator('#wkGrid button:not(.out)'); await d.filter({ hasText: /^19$/ }).click(); await d.filter({ hasText: /^20$/ }).click(); await b.click('#wkGo'); await expect(b.locator('.wk [data-day]')).toHaveCount(2);
  await b.waitForTimeout(100); await sync(b, a); await expect(a.locator('.wk [data-day]')).toHaveCount(2);
  const x = await a.evaluate(async id => (await Weeks.all()).find(x => x.id === id), w); expect(x.days.flatMap(q => q.dishes)).toEqual([]); expect(x.later).toHaveLength(1);
});
