// Samen plannen, stap 4: een derde persoon, iemand weghalen, Onlangs verwijderd en recepten van anderen kiezen. Telefoons met de echte server.
const { test, expect } = require('@playwright/test');

let S; const open = [];
test.beforeAll(async () => { S = await (await import('./start.mjs')).start({ port: 8898, origins: ['http://localhost:8123'] }); });
test.afterAll(async () => { const e = S?.phpErrors() || []; S?.stop(); expect(e).toEqual([]); });
test.afterEach(async () => { for (const c of open.splice(0)) await c.close(); for (const t of ['recepten_omg', 'recepten_omg_members', 'recepten', 'recepten_samen_lists', 'recepten_samen_members']) S.sql(`DELETE FROM ${t}`); });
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

async function bekende(naam) { const u = await S.user(naam + Math.random().toString(36).slice(2, 7)); const code = (await S.call('invite_create', {}, S.admin.token)).data.code; await S.call('invite_accept', { code }, u.token); return u; }
async function samen(browser, more) {
  const bram = await bekende('Bram'), a = await telefoon(browser, S.admin, more), b = await telefoon(browser, bram, more);
  await a.evaluate(async id => { await Omgeving.create('La Famiglia Rossi'); await Omgeving.invite([id]); }, bram.id);
  await sync(b); await b.evaluate(() => Omgeving.answer(Omgeving.invited[0].id, true)); await sync(a, b);
  return [a, b, bram];
}
const omgeving = async p => { await naarMenus(p); await p.locator('[data-spenv]').click(); await expect(p.locator('#spStop')).toBeVisible(); };
const dicht = async p => { await p.locator('.sheet [data-close]').first().click(); await expect(p.locator('.sheet')).toHaveCount(0); };

test('Chef-kok, Sous-chef en Apprenti: iedereen ziet wie wat is, en een Sous-chef kan vragen', async ({ browser }) => {
  const [a, b, bram] = await samen(browser), n = bram.user.name, rij = (p, t) => p.locator('.sp-people li', { hasText: t });
  const sofie = await S.user('Sofie' + Math.random().toString(36).slice(2, 7)); await S.call('invite_accept', { code: (await S.call('invite_create', {}, bram.token)).data.code }, sofie.token); const c = await telefoon(browser, sofie);   // alleen Bram kent Sofie
  await omgeving(b); await expect(rij(b, 'Coen').locator('.sp-role')).toHaveText('Chef-kok'); await expect(rij(b, n).locator('small')).toHaveText('Apprenti · jij'); await expect(b.locator('.sp-role svg')).toHaveCount(2); await expect(b.locator('[data-spsous], [data-spapp], [data-spout], #spMore')).toHaveCount(0); await foto(b, 'r1-apprenti');
  await omgeving(a); await expect(rij(a, 'Coen').locator('small')).toHaveText('Chef-kok · jij'); await expect(rij(a, 'Coen').locator('button')).toHaveCount(0); await foto(a, 'r2-chef');
  await rij(a, n).locator('[data-spsous]').click(); await expect(rij(a, n).locator('.sp-role')).toHaveText('Sous-chef'); expect(a.vraag).toContain('uit de eigen brigade'); await expect(rij(a, n).locator('[data-spapp]')).toHaveText('Maak weer Apprenti'); await foto(a, 'r3-chef');
  // De knoppen in het venster staan onder de rol, niet eroverheen
  expect(await rij(a, n).evaluate(li => li.querySelector('.link').getBoundingClientRect().top - li.querySelector('small').getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
  // Bij Bram verschijnen de knoppen vanzelf in het open venster; de Chef-kok is beschermd
  await sync(b); await expect(rij(b, n).locator('small')).toHaveText('Sous-chef · jij'); await expect(rij(b, 'Coen').locator('button')).toHaveCount(0); await expect(b.locator('.sheet')).toContainText('Als Sous-chef kun je'); await foto(b, 'r4-sous');
  await b.locator('#spMore').click(); await b.locator('#spWho .ppl', { hasText: sofie.user.name }).click(); await b.locator('#spGo').click(); await expect(b.locator('[data-spback]')).toHaveCount(1);
  await sync(c); await c.evaluate(() => Omgeving.answer(Omgeving.invited[0].id, true)); await sync(a, b); await expect(rij(b, sofie.user.name).locator('[data-spout]')).toBeVisible(); await foto(b, 'r5-drie');
  await omgeving(c); await expect(c.locator('.sheet')).toContainText(`Coen en ${n} kunnen iemand erbij vragen of weghalen`);
  // Uit de brigade halen: de Chef-kok kan Bram niet weghalen, dus dan stopt Bram zelf
  expect(await b.evaluate(id => Plannen.mayKick(Omgeving.env, id), S.admin.id)).toBe(false); expect(await b.evaluate(id => Plannen.mayKick(Omgeving.env, id), sofie.id)).toBe(true);
  // Intussen afgenomen: Bram ziet de melding en de knoppen verdwijnen
  await a.evaluate(id => Omgeving.sous(id, false), bram.id); await rij(b, sofie.user.name).locator('[data-spsous]').click(); await expect(rij(b, n).locator('small')).toHaveText('Apprenti · jij'); await expect(b.locator('.sp-people button')).toHaveCount(0);
  await sync(a); await rij(a, n).locator('[data-spsous]').click(); await sync(b); await rij(b, n).locator('[data-spapp]').click(); await expect(rij(b, n).locator('small')).toHaveText('Apprenti · jij');
  await sync(a); await a.locator('#spStop').click(); await expect(a.locator('.sheet')).toHaveCount(0); expect(a.vraag).toContain(`${n} wordt dan Chef-kok.`); await sync(b); await expect(rij(b, n).locator('small')).toHaveText('Chef-kok · jij');
  expect([...a.fouten, ...b.fouten, ...c.fouten]).toEqual([]);
});

test('bovenaan Brigade: met wie je samen plant, in te klappen, en het pennetje opent het venster', async ({ browser }) => {
  const [a, b, bram] = await samen(browser), n = bram.user.name, kaart = p => p.locator('.sp-brig'), brigade = p => p.evaluate(() => { location.hash = '#/kookboeken'; });
  await brigade(a); await expect(kaart(a).locator('strong')).toHaveText('La Famiglia Rossi'); await expect(kaart(a).locator('li')).toHaveText([/Coen\s+Chef-kok · jij/, met(n)]); await expect(kaart(a).locator('li svg')).toHaveCount(2);
  await expect(kaart(a).locator('.opt-head')).toHaveText('Mijn brigade'); await expect(a.locator('[data-sprest]')).toHaveText('Andere chefs'); const [k, c] = [await kaart(a).boundingBox(), await a.locator('#conBox').boundingBox()]; expect(k.y + k.height).toBeLessThanOrEqual(c.y + 1); await foto(a, 'b1-brigade');
  // Ingeklapt blijven de kop en de familienaam over, zonder pennetje, ook na opnieuw openen van de app
  const pijl = kaart(a).locator('[data-spfold]'); await expect(pijl).toHaveAttribute('aria-expanded', 'true'); await pijl.click();
  const ingeklapt = async () => { await expect(pijl).toHaveAttribute('aria-expanded', 'false'); await expect(kaart(a).locator('strong')).toHaveText('La Famiglia Rossi'); await expect(kaart(a).locator('[data-spenv], li')).toHaveCount(0); await expect(kaart(a).locator('.sp-faces .acc-avatar')).toHaveText(['C', 'B']); };
  await ingeklapt(); await foto(a, 'b3-dicht'); await a.reload(); await ingeklapt(); await pijl.click(); await expect(kaart(a).locator('li')).toHaveCount(2); await expect(kaart(a).locator('.sp-faces')).toHaveCount(0);
  await kaart(a).locator('[data-spenv]').click(); await expect(a.locator('#spStop')).toBeVisible(); await a.locator('[data-spsous]').click(); await expect(kaart(a)).toContainText('Sous-chef'); await dicht(a);
  // Bij de ander komt het vanzelf binnen terwijl de pagina open staat; stopt iemand, dan klopt het overzicht meteen
  await brigade(b); await expect(kaart(b)).toContainText('Sous-chef · jij', { timeout: 20000 });
  await expect(b.locator('[data-sprest]')).toHaveText('Andere chefs'); await b.evaluate(() => Omgeving.leave()); await expect(kaart(b)).toBeEmpty(); await expect(b.locator('[data-sprest]')).toHaveText('Mijn brigade'); await sync(a); await expect(kaart(a)).toContainText('Je bent nog alleen');
  await a.evaluate(() => Omgeving.leave()); await expect(kaart(a)).toContainText('Je plant nog met niemand samen'); await foto(a, 'b2-leeg'); await kaart(a).locator('[data-spstart]').click(); await expect(a.locator('#spWho')).toBeVisible(); await dicht(a);
  await a.evaluate(async id => { await Omgeving.create(''); await Omgeving.invite([id]); }, bram.id); await expect(kaart(a)).toContainText('nog geen antwoord'); await sync(b); await kaart(b).locator('[data-spask]').click(); await expect(b.locator('#spYes')).toBeVisible();
  expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('nieuwe app met een server van voor v1.98.0: wel wie Chef-kok is, geen knop voor Sous-chef', async ({ browser }) => {
  const [a] = await samen(browser);
  await a.route('**/api.php*', async r => { const x = await r.fetch(), t = await x.text(); await r.fulfill({ response: x, body: t.replace(/,"role":"(chef|sous)"/g, '') }); });
  await sync(a); await omgeving(a); await expect(a.locator('.sp-role')).toHaveText(['Chef-kok', 'Apprenti']); await expect(a.locator('[data-spsous]')).toHaveCount(0); await expect(a.locator('[data-spout]')).toHaveCount(1);
});

test('een derde persoon erbij, en iemand weghalen', async ({ browser }) => {
  const [a, b, bram] = await samen(browser), sofie = await bekende('Sofie'), c = await telefoon(browser, sofie);
  await recept(a, 'ra', 'Lasagne'); await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b);
  // Bram kan niemand vragen of weghalen
  await omgeving(b); await expect(b.locator('.sheet')).toContainText('Coen kan iemand erbij vragen of weghalen'); await expect(b.locator('#spMore, [data-spout], #spGo')).toHaveCount(0); await dicht(b);
  await omgeving(a); await expect(a.locator('#spWho')).toHaveCount(0); await a.locator('#spName').fill('Half getypt'); await a.locator('#spMore').click(); await expect(a.locator('#spName')).toHaveValue('Half getypt');
  await expect(a.locator('#spWho .ppl', { hasText: bram.user.name })).toBeDisabled(); await expect(a.locator('#spWho .ppl', { hasText: bram.user.name })).toContainText('doet al mee');
  await foto(a, 's1-erbij'); await a.locator('#spWho .ppl', { hasText: sofie.user.name }).click(); await a.locator('#spGo').click(); await expect(a.locator('[data-spback]')).toHaveCount(1); await dicht(a);
  await sync(c); await c.locator('.sp-row.ask').click(); await expect(c.locator('.sheet')).toContainText(`Ook ${bram.user.name} doet mee`); await c.locator('#spYes').click(); await expect(c.locator('.mm-week')).toContainText('1 gerecht');
  await sync(a, b); await expect(a.locator('.sp-topbtn')).toHaveAccessibleName(met(`Samen met ${bram.user.name} en ${sofie.user.name}`));
  // Alle drie wijzigen dezelfde week
  await recept(b, 'rb', 'Soep'); await recept(c, 'rc', 'Curry'); for (const [p, d, t] of [[b, 1, 'Soep'], [c, 2, 'Curry']]) { await naarMenus(p); await p.locator('.mm-week').click(); await kies(p, d, t); }
  await sync(b, c, a, b, c); for (const p of [a, b, c]) expect(await p.evaluate(async () => (await Weeks.all())[0].days.map(d => d.dishes.length).join(''))).toBe('1110000');
  // Bram weghalen: hij houdt een kopie, de anderen gaan door
  await omgeving(a); await foto(a, 's2-mensen'); await a.locator('[data-spout]').first().click(); expect(a.vraag).toContain(`${bram.user.name} weghalen?`); await expect(a.locator('#toast')).toContainText('doet niet meer mee'); await expect(a.locator('[data-spout]')).toHaveCount(1); await dicht(a);
  await sync(b); await expect(b.locator('#toast')).toContainText('Coen heeft je weggehaald'); await expect(b.locator('.sp-row, .sp-topbtn')).toHaveCount(0); await expect(b.locator('.mm-week')).toContainText('3 gerechten');
  await sync(c); await naarMenus(c); await expect(c.locator('.sp-topbtn')).toHaveAccessibleName(met('Samen met Coen')); await expect(c.locator('.mm-week')).toContainText('3 gerechten');
  for (const p of [a, b, c]) expect(p.fouten).toEqual([]);
});

test('onlangs verwijderd: terughalen, en wat iemand voor zichzelf houdt staat er niet bij', async ({ browser }) => {
  const [a, b, bram] = await samen(browser); await recept(a, 'ra', 'Lasagne');
  const w = await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await a.evaluate(() => DB.put({ id: Omgeving.M + Omgeving.newId(), type: 'menu', kind: 'anders', title: 'Diner <b>x</b>', date: '', persons: 4, courses: ['Hoofdgerecht'], dishes: [{ id: 'ra', course: 'Hoofdgerecht' }], createdAt: 1 })); await sync(a, b);
  await omgeving(b); await expect(b.locator('#spBin')).toHaveCount(0); await dicht(b);
  await b.evaluate(async () => { for (const r of await DB.all()) if (Omgeving.isDoc(r.id)) await DB.remove(r.id); });
  // Nog niet verstuurd: staat er bij Bram al wel
  await omgeving(b); await b.locator('#spBin').click(); await expect(b.locator('[data-spget]')).toHaveCount(2); await expect(b.locator('#spTrash')).toContainText('Verwijderd door jou'); await dicht(b); await sync(b, a);
  await naarMenus(a); await a.evaluate(() => Menus.remote()); await expect(a.locator('.mm-item')).toHaveCount(0); await omgeving(a); await expect(a.locator('#spBin')).toContainText('2'); await a.locator('#spBin').click(); await expect(a.locator('#spTrash')).toContainText('Diner <b>x</b>'); await expect(a.locator('#spTrash')).toContainText(`Verwijderd door ${bram.user.name}`); await foto(a, 's3-verwijderd');
  await a.locator('#spTrash li', { hasText: 'Week' }).locator('[data-spget]').click(); await expect(a.locator('[data-spget]')).toHaveCount(1); await dicht(a); await expect(a.locator('.mm-week')).toContainText('1 gerecht'); await sync(a, b); await naarMenus(b); await expect(b.locator('.mm-week')).toHaveCount(1);
  // Een nieuw toestel van Bram ziet het verwijderde diner ook
  const c = await telefoon(browser, bram); await omgeving(c); await c.locator('#spBin').click(); await expect(c.locator('#spTrash')).toContainText('Diner <b>x</b>'); await c.locator('[data-spget]').click(); await expect(c.locator('#spTrash')).toContainText('niets meer'); await dicht(c); await expect(c.locator('.mm-item')).toHaveCount(2); await sync(c, a, b);
  // Voor zichzelf houden: bij niemand in de lijst
  await a.evaluate(async id => { await Plannen.move(id, false, '__week-eigen'); }, w); await sync(a, b);
  for (const p of [a, b]) expect(await p.evaluate(async () => (await Omgeving.trash()).length)).toBe(0);
  // Ouder dan 30 dagen: weg uit de lijst
  await b.evaluate(async () => { const m = (await DB.all()).find(r => String(r.id).startsWith(Omgeving.M)); await DB.remove(m.id); await Omgeving.sync(); const r = await DB.get(m.id); await DB.rawPut({ ...r, om: { ...r.om, at: Date.now() - 31 * 864e5 } }); });
  expect(await b.evaluate(async () => (await Omgeving.trash()).length)).toBe(0);
  for (const p of [a, b, c]) expect(p.fouten).toEqual([]);
});

test('recepten van anderen kiezen voor een andere dag en een diner', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  await nieuweWeek(b); await b.locator('.wk [data-day="1"] [data-pick]').click(); await expect(b.locator('[data-tab=ander]')).toBeHidden(); await b.waitForTimeout(450); await b.locator('#wdList .mp-row', { hasText: 'Soep' }).click(); await b.locator('.wk-done').click(); await sync(b, a);
  await naarMenus(a); await a.locator('.mm-week').click(); await a.locator('.wk [data-day="3"] [data-pick]').click(); await a.waitForTimeout(450); await a.locator('[data-tab=ander]').click(); await expect(a.locator('#wdList .mp-row')).toHaveCount(1); await foto(a, 's4-kiezen'); await a.locator('#wdList .mp-row', { hasText: 'Soep' }).click(); await a.locator('.wk-done').click();
  await a.waitForTimeout(150); await sync(a, b); await expect(b.locator('.wk [data-day="3"]')).toContainText('Soep'); expect(await b.evaluate(async () => (await Weeks.all())[0].days[3].dishes)).toEqual([{ id: 'rb' }]);   // bij Bram is het gewoon zijn eigen recept
  // In een week voor jezelf niet
  await nieuweWeek(a, p => p.locator('.wk-priv').click()); await a.locator('.wk [data-day="0"] [data-pick]').click(); await expect(a.locator('[data-tab=ander]')).toBeHidden(); await a.waitForTimeout(450); await a.locator('.wk-done').click();
  // Diner: onder je eigen recepten; zet je het daarna op alleen voor jezelf, dan wordt het een naam met foto
  const diner = async eigen => { await naarMenus(a); await a.evaluate(() => Menus.create('anders')); await a.locator('[data-add="Hoofdgerecht"]').click(); await expect(a.locator('#mpList .wk-lh')).toHaveText('Van anderen'); await a.locator('#mpList .mp-row', { hasText: 'Soep' }).click(); if (!eigen) await foto(a, 's5-diner'); await dicht(a); if (eigen) await a.locator('.sp-sw').click(); await a.locator('#mkDone').click(); await expect(a.locator('.mm-head h1')).toBeVisible(); return a.evaluate(async () => (await DB.get(decodeURIComponent(location.hash.split('/')[2]))).dishes[0]); };
  expect((await diner(false)).id).toMatch(/^__om-r-/); await a.locator('.mm-dish').click(); await expect(a.locator('.detail-title')).toHaveText('Soep');
  const los = await diner(true); expect(los.item).toMatch(/^uit-/); expect(los.title).toBe('Soep'); await expect(a.locator('.mm-free')).toContainText('Soep');
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('iPad liggend: recepten van anderen in de strook en bij het aanpassen van een diner', async ({ browser }) => {
  const [a, b] = await samen(browser, { viewport: { width: 1180, height: 820 }, isMobile: false }); await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  const w = await b.evaluate(async () => { const id = Omgeving.W + Omgeving.newId(); await DB.put({ id, type: 'week', start: '2027-01-04', persons: 4, later: [], days: Array.from({ length: 7 }, (_, i) => ({ id: 'd' + i, persons: 4, dishes: i ? [] : [{ id: 'rb' }] })), createdAt: 1 }); return id; }); await sync(b, a);
  await a.evaluate(h => { location.hash = h; }, `#/menu/${w}/week`); await a.locator('[data-stab=ander]').click(); await expect(a.locator('.wk-sl li')).toHaveCount(1); await foto(a, 's6-ipad'); await a.locator('.wk-sl [data-take]').click(); await a.waitForTimeout(450); await a.locator('.wk [data-day="4"]').click(); await expect(a.locator('.wk [data-day="4"]')).toContainText('Soep');
  await a.evaluate(() => Menus.create('kerst')); await expect(a.locator('#meList .wk-lh')).toHaveText('Van anderen'); await expect(a.locator('#meList .me-item')).toHaveCount(2); await foto(a, 's7-ipad'); await a.locator('.sp-sw').click(); await expect(a.locator('#meList .me-item')).toHaveCount(1);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('mislukt het omzetten naar samen, dan komt er niets bij Onlangs verwijderd', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne');
  await a.evaluate(() => DB.put({ id: '__menu-eigen', type: 'menu', kind: 'anders', title: 'Alleen van mij', date: '', persons: 4, courses: ['Hoofdgerecht'], dishes: [{ id: 'ra', course: 'Hoofdgerecht' }], createdAt: 1 }));
  await a.evaluate(() => { location.hash = '#/menu/__menu-eigen/bewerk'; }); await a.locator('.sp-sw').click();
  // de verbinding valt precies weg bij het versturen van het menu zelf
  await a.route(/action=omg_put/, r => r.abort()); await a.locator('#mkDone').click(); await expect(a.locator('#toast')).toContainText(/internet|verbinding/i); await a.unroute(/action=omg_put/);
  await a.locator('#mkCancel').click(); await sync(a, b);
  expect(await a.evaluate(async () => (await DB.get('__menu-eigen'))?.title)).toBe('Alleen van mij');   // het blijft van jezelf
  expect(await a.evaluate(async () => (await Omgeving.trash()).map(x => x.title))).toEqual([]);   // en er is niets verwijderd, dus niets terug te halen
});

test('twee toestellen halen dezelfde week tegelijk terug: een keer terug, bij iedereen', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b);
  await b.evaluate(async () => { for (const r of await DB.all()) if (Omgeving.isDoc(r.id)) await DB.remove(r.id); }); await sync(b, a);
  for (const p of [a, b]) { await omgeving(p); await p.locator('#spBin').click(); await expect(p.locator('[data-spget]')).toHaveCount(1); }
  await Promise.all([a, b].map(p => p.locator('[data-spget]').click()));
  for (const p of [a, b]) await expect(p.locator('#spTrash')).toContainText('niets meer');
  await sync(a, b, a);
  for (const p of [a, b]) { expect(await p.evaluate(async () => (await Weeks.all()).map(w => w.days[0].dishes.length))).toEqual([1]); expect(p.fouten).toEqual([]); }
});

test('eigen recept staat niet bij Van anderen, keuze blijft staan, offline eerlijke melding, en een nieuw diner houdt zijn gerecht na stoppen', async ({ browser }) => {
  const [a, b, bram] = await samen(browser), sofie = await bekende('Sofie'); await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  await nieuweWeek(b); await kies(b, 0, 'Soep'); await sync(b, a); await naarMenus(a); await a.locator('.mm-week').click(); await kies(a, 1, 'Lasagne'); await sync(a, b);
  // Eigen recept weggegooid: het komt terug als geleend recept, maar niet onder Van anderen
  await a.evaluate(async () => { await DB.remove('ra'); await loadRecipes(); }); await b.evaluate(async () => { const w = (await Weeks.all())[0]; await DB.put({ ...w, persons: 3 }); }); await sync(b, a);
  expect(await a.evaluate(async () => { await loadRecipes(); return Plannen.borrowed().map(r => r.title); })).toEqual(['Soep']);
  // Gekozen persoon blijft gekozen als de naam elders verandert
  await omgeving(a); await a.locator('#spMore').click(); await a.locator('#spWho .ppl', { hasText: sofie.user.name }).click(); await expect(a.locator('#spGo')).toBeEnabled();
  await b.evaluate(() => Omgeving.rename('Anders')); await sync(a); await expect(a.locator('#spName')).toHaveValue('Anders'); await expect(a.locator('#spGo')).toBeEnabled();
  // Offline weghalen: niets gebeurt, en dat staat er ook
  await a.context().setOffline(true); await a.locator('[data-spout]').first().click(); await expect(a.locator('[data-err]')).toContainText('Probeer het straks opnieuw'); await a.context().setOffline(false); await dicht(a);
  // Nieuw diner met een recept van Bram, op alleen voor jezelf gezet en niet bewaard; daarna stoppen
  await a.evaluate(() => Menus.create('anders')); await a.locator('[data-add="Hoofdgerecht"]').click(); await a.locator('#mpList .mp-row', { hasText: 'Soep' }).click(); await dicht(a); await a.locator('.sp-sw').click(); await a.waitForTimeout(700);
  await a.reload(); await a.waitForTimeout(500); await a.evaluate(() => Omgeving.leave());
  const d = await a.evaluate(async () => (await DB.all()).filter(r => r.type === 'menu' && !r.deleted).flatMap(r => r.dishes)); expect(d.length).toBe(1); expect(d[0].item).toMatch(/^uit-/); expect(d[0].title).toBe('Soep');
  expect(a.fouten).toEqual([]);
});

test('weigert de server een week (recept te groot), dan blijft hij van jezelf en ziet de ander niets; bij stoppen blijven eigen menu\'s en weken zoals ze waren', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'rg', 'Reuzenrecept', { ingredients: 'x'.repeat(1700000) }); await recept(b, 'rb', 'Soep');
  await a.evaluate(() => DB.put({ id: '__week-eigen', type: 'week', start: '2027-01-04', persons: 4, later: [], createdAt: 1, days: Array.from({ length: 7 }, (_, i) => ({ id: 'd' + i, persons: 4, dishes: i ? [] : [{ id: 'rg' }] })) }));
  await a.evaluate(() => { location.hash = '#/menu/__week-eigen'; }); await a.locator('[data-wkedit]').click(); await a.waitForTimeout(450); await a.locator('.wk-priv').click(); await a.locator('#wkGo').click();
  await expect(a.locator('#toast')).toContainText('te groot'); await sync(a, b, a);
  for (const p of [a, b]) expect(await p.evaluate(async () => (await Omgeving.trash()).length)).toBe(0);
  expect(await a.evaluate(async () => (await Weeks.all()).map(w => w.id))).toEqual(['__week-eigen']);
  expect(await b.evaluate(async () => (await Weeks.all()).length)).toBe(0);
  // Bram heeft alleen iets van zichzelf: stoppen verandert daar niets aan
  await b.evaluate(() => DB.put({ id: '__menu-eigen', type: 'menu', kind: 'anders', title: 'Eigen', date: '', persons: 5, courses: ['Hoofdgerecht'], dishes: [{ id: 'rb', course: 'Hoofdgerecht' }], createdAt: 1 }));
  const eigen = () => b.evaluate(async () => JSON.stringify(await DB.get('__menu-eigen'))), voor = await eigen();
  await b.evaluate(() => Omgeving.leave()); expect(await eigen()).toBe(voor);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('weggehaald terwijl je een nieuw diner maakt: het recept van de ander blijft als naam staan, ook na Bewaar', async ({ browser }) => {
  const [a, b, bram] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b);
  await b.evaluate(() => Menus.create('anders')); await b.locator('[data-add="Hoofdgerecht"]').click(); await b.locator('#mpList .mp-row', { hasText: 'Lasagne' }).click(); await dicht(b); await b.locator('#msTitle').fill('Feest');
  await a.evaluate(id => Omgeving.kick(id), bram.id); await sync(b);
  await expect(b.locator('.ms-free')).toContainText('Lasagne'); await expect(b.locator('.sp-sw')).toHaveCount(0); await expect(b.locator('#msTitle')).toHaveValue('Feest');
  await b.locator('#mkDone').click(); await expect(b.locator('.mm-free')).toContainText('Lasagne'); expect(b.fouten).toEqual([]);
});

test('agenda in de bovenbalk, naast het account: op smalle iPhone, iPad staand en liggend, ook bij een geopende week', async ({ browser }) => {
  const [a] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await nieuweWeek(a); await kies(a, 0, 'Lasagne'); const week = await a.evaluate(() => location.hash);
  for (const [w, h] of [[320, 568], [390, 844], [820, 1180], [1180, 820]]) {
    await a.setViewportSize({ width: w, height: h }); await a.evaluate(() => { location.hash = '#/'; }); await a.locator('.mm-side').waitFor({ state: 'detached' }); await a.evaluate(() => { location.hash = '#/menus'; }); await a.locator('.mm-side, .wk').first().waitFor();
    await expect(a.locator('.sp-row')).toHaveCount(0); const knop = a.locator('.topbar .sp-topbtn'); await expect(knop).toBeVisible(); await foto(a, `t-${w}`);
    await expect(a.locator('.mm-filter .sp-topbtn')).toHaveCount(0);
    const [k, t] = await a.evaluate(() => ['.topbar .sp-topbtn', '.topbar .acc-btn'].map(q => { const { x, y, width, height } = document.querySelector(q).getBoundingClientRect(); return { x, y, width, height }; }));   // tegelijk meten: de balk kan nog schuiven
    expect(k.x + k.width).toBeLessThanOrEqual(t.x + 1); expect(Math.abs(k.y + k.height / 2 - t.y - t.height / 2)).toBeLessThan(4); expect(await a.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await knop.click(); await expect(a.locator('#spStop')).toBeVisible(); await a.waitForTimeout(450); await dicht(a);   // op 390 breed komt Sluit precies waar je net tikte: binnen 0,4 seconde telt dat als dubbel tikken
  }
  await a.evaluate(h => { location.hash = h; }, week); await a.locator('.wk').first().waitFor(); await foto(a, 't-week'); await a.locator('.topbar .sp-topbtn').click(); await expect(a.locator('#spStop')).toBeVisible();
  expect(a.fouten).toEqual([]);
});

test('met Menu\'s open verschijnt en verdwijnt de knop vanzelf, en een diner voor jezelf in bewerking houdt zijn gerecht na terugvegen', async ({ browser }) => {
  const [a, b, bram] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b);
  await b.evaluate(() => Menus.create('anders')); await b.locator('[data-add="Hoofdgerecht"]').click(); await b.locator('#mpList .mp-row', { hasText: 'Lasagne' }).click(); await dicht(b); await b.locator('.sp-sw').click();
  await a.evaluate(id => Omgeving.kick(id), bram.id); await sync(b); await expect(b.locator('.ms-free')).toContainText('Lasagne');
  await b.locator('#msTitle').fill('Na het stoppen'); await b.waitForTimeout(500); await naarMenus(b);
  await expect(b.locator('.sp-topbtn')).toHaveCount(0);
  await expect.poll(() => b.evaluate(async () => (await DB.all()).filter(r => r.type === 'menu' && !r.deleted).flatMap(r => r.dishes.map(d => d.title || '??')))).toEqual(['Lasagne']);
  // Opnieuw gevraagd en ja: de knop komt erbij zonder dat je van scherm wisselt
  await a.evaluate(id => Omgeving.invite([id]), bram.id); await sync(b); await expect(b.locator('.sp-row.ask')).toBeVisible(); await expect(b.locator('.sp-topbtn')).toHaveCount(0);
  await b.evaluate(() => Omgeving.answer(Omgeving.invited[0].id, true)); await expect(b.locator('.sp-topbtn')).toBeVisible(); await expect(b.locator('.sp-row')).toHaveCount(0);
  expect(b.fouten).toEqual([]);
});

test('onlangs verwijderd: dubbel tikken haalt niets terug, en wat de server niet meer heeft verdwijnt uit de lijst', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await nieuweWeek(a); await kies(a, 0, 'Lasagne'); await sync(a, b);
  const id = await b.evaluate(async () => { const r = (await DB.all()).find(x => Omgeving.isDoc(x.id)); await DB.remove(r.id); await Omgeving.sync(); return r.id; });
  await omgeving(b); await b.locator('#spBin').dblclick(); await b.waitForTimeout(500); await expect(b.locator('[data-spget]')).toHaveCount(1);
  // Zoals een oudere versie het bewaarde: de ander hield het voor zichzelf, maar dat staat er niet bij
  await b.route(/action=omg_restore/, r => r.fulfill({ status: 410, contentType: 'application/json', body: JSON.stringify({ error: 'Dit is niet meer terug te halen.' }) }));
  await b.locator('[data-spget]').click(); await expect(b.locator('#toast')).toContainText('niet meer terug te halen'); await expect(b.locator('#spTrash')).toContainText('niets meer');
  expect(await b.evaluate(async i => (await DB.get(i))?.deleted, id)).toBeTruthy();
  // Een beschadigd eigen menu zet het samen plannen niet vast
  await b.evaluate(() => DB.rawPut({ id: '__menu-stuk', type: 'menu', kind: 'anders', title: 'Stuk', courses: [], dishes: [null], updatedAt: 1, createdAt: 1 })); await sync(b); expect(await b.evaluate(() => Omgeving.error)).toBe('');
});
