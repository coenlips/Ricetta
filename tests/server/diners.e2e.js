// Samen plannen, de diners: een nieuw menu is van jullie samen, aanpassen terwijl de ander ook bezig is, Annuleer, verwijderen en stoppen. Twee telefoons, echte server.
const { test, expect } = require('@playwright/test');

let S; const open = [];
test.beforeAll(async () => { S = await (await import('./start.mjs')).start({ port: 8896, origins: ['http://localhost:8123'] }); });
test.afterAll(async () => { const e = S?.phpErrors() || []; S?.stop(); expect(e).toEqual([]); });
test.afterEach(async () => { for (const c of open.splice(0)) await c.close(); for (const t of ['recepten_omg', 'recepten_omg_members', 'recepten', 'recepten_samen_lists', 'recepten_samen_members']) S.sql(`DELETE FROM ${t}`); });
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

const menus = p => p.evaluate(async () => (await DB.all()).filter(r => r.type === 'menu' && !r.deleted).map(r => r.id.slice(0, 7)));
const nieuw = async (p, titel) => { await naarMenus(p); await p.evaluate(() => Menus.create('anders')); await expect(p.locator('#msTitle')).toBeVisible(); if (titel) await p.locator('#msTitle').fill(titel); };
const voegToe = async (p, gang, titel) => { await p.locator(`[data-add="${gang}"]`).click(); await p.locator('#mpList .mp-row', { hasText: titel }).click(); await p.locator('.sheet [data-close]').first().click(); await expect(p.locator('.sheet')).toHaveCount(0); };
const bewaar = async p => { await p.locator('#mkDone').click(); await expect(p.locator('.mm-solo .mm-head h1')).toBeVisible(); return p.evaluate(() => decodeURIComponent(location.hash.split('/')[2])); };
const open_ = (p, id) => p.evaluate(h => { location.hash = h; }, '#/menu/' + id);
const pasAan = async (p, id) => { await p.evaluate(h => { location.hash = h; }, `#/menu/${id}/bewerk`); await expect(p.locator('#msTitle')).toBeVisible(); };

test('een nieuw diner is vanzelf samen, en komt pas na Bewaar bij de ander', async ({ browser }) => {
  const [a, b, bram] = await samen(browser), naam = bram.user.name; await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  await a.evaluate(() => DB.put({ id: '__menu-oud', type: 'menu', kind: 'anders', title: 'Van vroeger', date: '', persons: 2, courses: ['Hoofdgerecht'], dishes: [{ id: 'ra', course: 'Hoofdgerecht' }], createdAt: 1 }));
  await nieuw(a, 'Oudejaarsdiner'); await expect(a.locator('#msShared')).toBeChecked(); await voegToe(a, 'Hoofdgerecht', 'Lasagne'); await foto(a, 'd1-nieuw');
  await a.waitForTimeout(400); await sync(a, b); expect(await menus(b)).toEqual([]);
  const id = await bewaar(a); expect(id).toMatch(/^__om-m-/); await expect(a.locator('.mm-head .sp-tag')).toContainText('La Famiglia Rossi'); expect((await menus(a)).sort()).toEqual(['__menu-', '__om-m-']);
  await sync(a, b); await expect(b.locator('.mm-item')).toHaveCount(1); await expect(b.locator('.mm-item')).toContainText('Oudejaarsdiner'); await expect(b.locator('.mm-item .sp-mark')).toHaveCount(1); await foto(b, 'd2-overzicht');
  await b.locator('.mm-item').click(); await expect(b.locator('.mm-dish')).toContainText('Lasagne');
  // Bram voegt iets toe terwijl Coen het menu open heeft
  await b.locator('.page-fab').click(); await expect(b.locator('#msShared')).toHaveCount(0); await expect(b.locator('.ms')).toContainText('Dit menu is van jullie samen'); await voegToe(b, 'Voorgerecht', 'Soep'); await bewaar(b); await sync(b, a);
  await expect(a.locator('.mm-dish')).toHaveCount(2); await foto(a, 'd3-menu');
  // Recept van een ander openen vanuit het menu, en de boodschappen op de gezamenlijke lijst
  await a.locator('.mm-dish', { hasText: 'Soep' }).click(); await expect(a.locator('.detail')).toContainText(`Recept van ${naam}`); await a.goBack(); await expect(a.locator('#mkShop')).toBeVisible();
  await a.locator('#mkShop').click(); await expect(a.locator('.list-chip.on')).toContainText('La Famiglia Rossi');
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('allebei tegelijk aanpassen, en Annuleer draait alleen je eigen wijzigingen terug', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry'); await recept(b, 'rb', 'Soep');
  await nieuw(a, 'Etentje'); await voegToe(a, 'Hoofdgerecht', 'Lasagne'); const id = await bewaar(a); await sync(a, b);
  const zie = p => p.evaluate(async id => { const m = await DB.get(id); return [m.title, m.persons, m.dishes.map(d => d.title || recipeById(d.id)?.title).sort()]; }, id);
  await pasAan(a, id); await pasAan(b, id);
  await a.locator('#msTitle').fill('Feest'); await voegToe(a, 'Hoofdgerecht', 'Curry'); await a.locator('#msPlus').click(); await a.waitForTimeout(400); await sync(a);
  await voegToe(b, 'Voorgerecht', 'Soep'); await bewaar(b); await sync(b, a, b);
  await expect(a.locator('#msTitle')).toHaveValue('Feest');   // niet onder je vingers opnieuw getekend
  expect(await zie(b)).toEqual(['Feest', 5, ['Curry', 'Lasagne', 'Soep']]);
  await a.locator('#msTitle').fill('Feestje'); await a.locator('#mkCancel').click(); await expect(a.locator('.mm-solo h1')).toHaveText('Etentje'); await expect(a.locator('.mm-dish')).toHaveCount(2);
  await sync(a, b); expect(await zie(a)).toEqual(['Etentje', 4, ['Lasagne', 'Soep']]); expect(await zie(b)).toEqual(await zie(a));
  // Bewaar terwijl de ander intussen iets weghaalde
  await pasAan(a, id); await pasAan(b, id); await b.locator('[data-rm]').first().click(); await bewaar(b); await sync(b, a); await a.locator('#msTitle').fill('Klaar'); await bewaar(a); await sync(a, b);
  expect(await zie(a)).toEqual(['Klaar', 4, ['Lasagne']]); expect(await zie(b)).toEqual(await zie(a));
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('voor jezelf houden, omzetten, zonder internet, verwijderen en terughalen', async ({ browser }) => {
  const [a, b, bram] = await samen(browser), naam = bram.user.name; await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  await nieuw(a, 'Geheim'); await a.locator('.sp-sw').click(); await expect(a.locator('#msWho')).toHaveText('Alleen voor jezelf'); await voegToe(a, 'Hoofdgerecht', 'Lasagne');
  let id = await bewaar(a); expect(id).toMatch(/^__menu-/); await expect(a.locator('.sp-tag')).toHaveCount(0); await sync(a, b); expect(await menus(b)).toEqual([]);
  const om = async () => { await a.locator('.page-fab').click(); await a.locator('.sp-sw').click(); await a.locator('#mkDone').click(); };
  await a.context().setOffline(true); await om(); await expect(a.locator('#toast')).toContainText('alleen met internet'); await expect(a.locator('#mkDone')).toHaveText('Bewaar'); expect(await menus(a)).toEqual(['__menu-']); await a.context().setOffline(false);
  await a.locator('#mkDone').click(); await expect(a.locator('.mm-head .sp-tag')).toHaveCount(1); expect(await menus(a)).toEqual(['__om-m-']); await sync(b); await expect(b.locator('.mm-item')).toHaveCount(1);
  id = await a.evaluate(() => location.hash.split('/')[2]); await pasAan(b, id); await voegToe(b, 'Voorgerecht', 'Soep'); await bewaar(b); await sync(b, a);
  await om(); await expect(a.locator('.mm-head .sp-tag')).toHaveCount(0); await expect(a.locator('.mm-dish')).toHaveCount(2); expect(await menus(a)).toEqual(['__menu-']);
  await sync(a, b); await expect(b.locator('#toast')).toContainText('Coen houdt dit menu voortaan voor zichzelf'); await expect(b.locator('.mm-one')).toBeVisible(); expect(await menus(b)).toEqual([]);
  await om(); await expect(a.locator('.mm-head .sp-tag')).toHaveCount(1); await sync(a, b);
  // De ander verwijdert het terwijl ik aan het aanpassen ben
  await a.locator('.page-fab').click(); await expect(a.locator('#msTitle')).toBeVisible(); await pasAan(b, await a.evaluate(() => location.hash.split('/')[2])); await b.locator('#msDel').click(); expect(b.vraag).toContain('verdwijnt bij iedereen'); await sync(b, a);
  await expect(a.locator('#toast')).toContainText(`${naam} heeft dit menu verwijderd`); await expect(a.locator('.mm-one')).toBeVisible(); await a.locator('.toast-act').click(); await expect(a.locator('.mm-item')).toHaveCount(1); await sync(a, b); await expect(b.locator('.mm-item')).toHaveCount(1);
  // Zelf verwijderen en ongedaan maken
  await b.locator('.mm-item').click(); await b.locator('.page-fab').click(); await b.locator('#msDel').click(); await expect(b.locator('.mm-item')).toHaveCount(0); await b.locator('.toast-act').click(); await expect(b.locator('.mm-item')).toHaveCount(1);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('nieuw diner: Annuleer, terugvegen, zonder internet en stoppen', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne');
  await nieuw(a, 'Weg'); await a.locator('#mkCancel').click(); await expect(a.locator('.mm-one')).toBeVisible(); expect(await menus(a)).toEqual([]);
  await a.context().setOffline(true); await nieuw(a, 'Terug'); await voegToe(a, 'Hoofdgerecht', 'Lasagne'); await a.locator('#msTitle').fill('Pijltje'); await a.goBack();
  await expect(a.locator('.mm-item .sp-mark')).toHaveCount(1); await a.locator('.mm-item').click(); await expect(a.locator('.mm-head h1')).toHaveText('Pijltje'); await expect(a.locator('.mm-head .sp-tag')).toHaveCount(1); expect(await menus(a)).toEqual(['__om-m-']);
  await a.context().setOffline(false); await sync(a, b); await expect(b.locator('.mm-item')).toContainText('Pijltje');
  // Later weer aanpassen en Annuleer: het menu blijft
  await a.locator('.page-fab').click(); await a.locator('#mkCancel').click(); await expect(a.locator('.mm-head h1')).toHaveText('Pijltje');
  // Afbeelding met naam wijzigen door de ander
  await a.locator('.page-fab').click(); await a.locator('[data-additem="Voorgerecht"]').click(); await a.locator('#miName').fill('Kaasplank'); await a.locator('#miSave').click(); await bewaar(a); await sync(a, b);
  await b.locator('.mm-item').click(); await b.locator('.page-fab').click(); await b.locator('[data-edititem]').click(); await b.locator('#miName').fill('Wijn'); await b.locator('#miSave').click(); await bewaar(b); await expect(b.locator('.mm-free')).toContainText('Wijn'); await sync(b, a); await expect(a.locator('.mm-free')).toContainText('Wijn'); await expect(a.locator('.mm-dish')).toHaveCount(2);
  // Stoppen: een eigen kopie
  await naarMenus(b); await b.locator('[data-spenv]').click(); await b.locator('#spStop').click(); await expect(b.locator('#toast')).toContainText('alle weken en diners'); await expect(b.locator('.mm-item')).toHaveCount(1); await expect(b.locator('.sp-tag, .sp-mark')).toHaveCount(0); expect(await menus(b)).toEqual(['__menu-']);
  await b.locator('.mm-item').click(); await expect(b.locator('.mm-dish')).toHaveCount(2);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('iPad liggend: naast het overzicht en bij het aanpassen', async ({ browser }) => {
  const [a, b] = await samen(browser, { viewport: { width: 1180, height: 820 }, isMobile: false });
  await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  await a.evaluate(() => Menus.create('kerst')); await expect(a.locator('#msShared')).toBeChecked(); await foto(a, 'd4-ipad'); await a.locator('#mkDone').click(); await expect(a.locator('.mm-main .sp-tag')).toHaveCount(1);
  await sync(a, b); await expect(b.locator('.mm-main h1')).toContainText('Kerstdiner'); const id = await a.evaluate(() => location.hash.split('/')[2]);
  await b.evaluate(async id => { const m = await DB.get(id); m.dishes = [{ id: 'rb', course: 'Hoofdgerecht' }]; await DB.put(m); }, id); await sync(b, a);
  await expect(a.locator('.mm-main .mm-dish')).toContainText('Soep'); await foto(a, 'd5-ipad');
  await b.evaluate(id => DB.remove(id), id); await sync(b, a); await expect(a.locator('#toast')).toContainText('heeft dit menu verwijderd'); await expect(a.locator('.mm-item')).toHaveCount(0);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('eigen menu: weggaan zonder iets te doen overschrijft niet wat intussen van een ander toestel kwam', async ({ browser }) => {
  const a = await telefoon(browser, await S.user('Solo' + Math.random().toString(36).slice(2, 7)));
  await nieuw(a, 'Eerst'); const id = await bewaar(a);
  // Wat de back-up van een ander toestel binnenbrengt terwijl het aanpasscherm openstaat
  await pasAan(a, id); await a.evaluate(async id => { const m = await DB.get(id); await DB.put({ ...m, title: 'Van mijn iPad', updatedAt: Date.now() }); }, id);
  await naarMenus(a); await a.waitForTimeout(500); expect(await a.evaluate(async id => (await DB.get(id)).title, id)).toBe('Van mijn iPad');
  // Op het andere toestel verwijderd: niet terugzetten
  await pasAan(a, id); await a.evaluate(id => DB.remove(id), id); await naarMenus(a); await a.waitForTimeout(500); expect(await menus(a)).toEqual([]);
  expect(a.fouten).toEqual([]);
});

test('opnieuw gestart midden in een nieuw diner, en terugvegen tijdens het omzetten', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne');
  const herstart = async () => { await a.waitForTimeout(450); await a.reload(); await expect(a.locator('#msTitle')).toBeVisible(); await a.evaluate(() => Omgeving.ready); };
  await nieuw(a, 'Samen'); await herstart(); await expect(a.locator('#msShared')).toBeChecked(); const id = await bewaar(a); expect(id).toMatch(/^__om-m-/); expect(await a.evaluate(async id => 'draft' in await DB.get(id), id)).toBe(false);
  await nieuw(a, 'Alleen ik'); await a.locator('.sp-sw').click(); await herstart(); await expect(a.locator('#msShared')).not.toBeChecked(); const eigen = await bewaar(a); expect(eigen).toMatch(/^__menu-/); expect(await a.evaluate(async id => 'draft' in await DB.get(id), eigen)).toBe(false);
  // Herstart en dan Annuleer: het blijft van jezelf, ook als je later nog eens kijkt
  await nieuw(a, 'Toch niet'); await herstart(); await a.locator('#mkCancel').click(); await a.locator('.page-fab').click(); await expect(a.locator('#msShared')).not.toBeChecked(); await naarMenus(a); await a.waitForTimeout(300);
  await a.evaluate(async () => { for (const m of await DB.all()) if (m.title === 'Toch niet') await DB.remove(m.id); });
  await sync(a, b); await expect(b.locator('.mm-item')).toHaveCount(1);
  await open_(a, id); await a.locator('.page-fab').click(); await a.locator('.sp-sw').click();
  await a.route('**/api.php?action=omg_*', async r => { await new Promise(f => setTimeout(f, 700)); r.continue(); });
  await a.locator('#mkDone').click(); await expect(a.locator('#mkDone')).toHaveText('Bezig…'); await a.goBack();
  await expect.poll(async () => (await menus(a)).sort()).toEqual(['__menu-', '__menu-']); await a.waitForTimeout(1500);
  await expect(a.locator('#toast')).not.toContainText('verwijderd'); await expect(a.locator('.mm-solo h1')).toHaveText('Samen'); await expect(a.locator('.sp-tag')).toHaveCount(0); await expect(a.locator('body')).not.toHaveClass(/ms-busy/);
  expect(a.fouten).toEqual([]);
});

test('kookplanning: wat de ander invulde blijft staan, ook met het menu of het venster open', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne');
  for (const p of [a, b]) await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.tekst = t; } } }); });
  await nieuw(a, 'Etentje'); await voegToe(a, 'Hoofdgerecht', 'Lasagne'); const id = await bewaar(a); await sync(a, b); await open_(b, id); await expect(b.locator('#mkPlan')).toBeVisible();
  const vul = async (p, doe) => { await p.locator('#mkPlan').click(); await expect(p.locator('#planNotes')).toBeVisible(); await doe(p); };
  const kopieer = async p => { await p.locator('#planCopy').click(); await expect(p.locator('#planCopy')).toContainText('Gekopieerd'); await p.waitForTimeout(150); };
  const dicht = async p => { await p.locator('.sheet [data-close]').first().click(); await expect(p.locator('.sheet')).toHaveCount(0); };
  const plan = p => p.evaluate(async id => (await DB.get(id)).plan, id);
  await vul(a, async p => { await p.locator('#planNotes').fill('Oma: geen noten'); await p.locator('#planCooks').selectOption('2'); }); await kopieer(a); await dicht(a); await sync(a, b);
  // Bram had het menu al open
  await vul(b, async p => { await expect(p.locator('#planNotes')).toHaveValue('Oma: geen noten'); }); await kopieer(b); expect(await b.evaluate(() => window.tekst)).toContain('Oma: geen noten');
  // Coen verandert iets terwijl Bram het venster nog open heeft
  await vul(a, p => p.locator('#planNotes').fill('Oma: geen noten en geen vis')); await kopieer(a); await sync(a, b);
  await b.locator('#planOvens').selectOption('2'); await kopieer(b); await sync(b, a, b);
  expect(await plan(a)).toEqual({ notes: 'Oma: geen noten en geen vis', cooks: 2, ovens: 2 }); expect(await plan(b)).toEqual(await plan(a));
  await dicht(b); await dicht(a);
  // Verwijderd en dan terugvegen: niet meer aan te passen
  await a.locator('.page-fab').click(); await a.locator('#msDel').click(); await expect(a.locator('.mm-one')).toBeVisible(); await a.goBack(); await a.waitForTimeout(300); await expect(a.locator('#msTitle')).toHaveCount(0);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});
