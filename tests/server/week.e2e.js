// Een week sturen van de ene telefoon naar de andere, met de echte server en een echte database.
const { test, expect } = require('@playwright/test');

let S;
test.beforeAll(async () => { S = await (await import('./start.mjs')).start({ port: 8894, origins: ['http://localhost:8123'] }); });
test.afterAll(async () => { const e = S?.phpErrors() || []; S?.stop(); expect(e).toEqual([]); });

async function telefoon(browser, naam) {
  const u = await S.user(naam); S.sql(`UPDATE recepten_users SET onboarded = 1, must_change = 0 WHERE id = ${u.id}`);
  const ctx = await browser.newContext({ bypassCSP: true, serviceWorkers: 'block' });
  await ctx.addInitScript(({ url, id, token, user }) => {
    localStorage.setItem('recepten-sync-config-override', JSON.stringify({ api: url })); localStorage.setItem('ricetta-onboarded', '1'); sessionStorage.setItem('ricetta-draaien', '1');
    if (!localStorage.getItem('recepten-sync-session')) { localStorage.setItem('recepten-sync-session', JSON.stringify({ token, user })); localStorage.setItem('recepten-sync-owner', JSON.stringify(id)); }
  }, { url: S.url, id: u.id, token: u.token, user: { ...u.user, onboarded: true, mustChange: false } });
  const page = await ctx.newPage(); page.u = u; page.fouten = []; page.on('pageerror', e => page.fouten.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('/#/menus'); await page.waitForFunction(() => typeof Weeks !== 'undefined' && document.querySelector('#view')?.children.length && Sync.status().state === 'on');
  return page;
}

test('week sturen, bekijken en als eigen kopie bewaren', async ({ browser }) => {
  const a = await telefoon(browser, 'Anna'), b = await telefoon(browser, 'Bram');
  const code = (await S.call('invite_create', {}, a.u.token)).data.code; await S.call('invite_accept', { code }, b.u.token);
  await a.evaluate(async () => {
    const r = (id, title) => DB.put({ id, title, ingredients: `1 ${title}`, steps: 'Koken', notes: 'geheim', servings: 4, categories: [], tags: [], courses: ['Hoofdgerecht'], createdAt: 1 });
    await r('ra', 'Risotto'); await r('rb', '<img src=x onerror=alert(1)>'); await DB.put({ id: '__dish-p', type: 'dish', title: 'Pizza', photo: '' });
    const d = [['ra'], ['rb', 'ra'], ['p'], [], [], [], []].map((l, i) => ({ id: 'd' + i, persons: i + 1, dishes: l.map(k => k === 'p' ? { dish: '__dish-p', title: 'Pizza' } : { id: k, shop: 1 }) }));
    await DB.put({ id: '__week-a', type: 'week', start: '2027-01-04', persons: 4, days: d, later: [{ id: 'ra' }], createdAt: 1 }); await loadRecipes(); location.hash = '#/menu/__week-a';
  });
  await b.evaluate(async () => { await DB.put({ id: 'eigen', title: 'Risotto', ingredients: '1 Risotto', steps: 'Koken', servings: 4, categories: [], tags: [], courses: [], createdAt: 1 }); await loadRecipes(); });
  await a.click('[data-wkshare]'); await a.waitForTimeout(450);
  await a.click('.ppl:has-text("Bram")'); await a.fill('#sendMsg', 'Eet smakelijk'); if (process.env.SHOTS) await a.screenshot({ path: process.env.SHOTS + '/s8-sturen.png' }); await a.click('#sendBtn');
  await expect(a.locator('#toast')).toContainText('Verstuurd naar Bram');

  await b.evaluate(async () => { location.hash = '#/'; await Importer.checkInbox(); });
  await expect(b.locator('#inboxBanner')).toContainText('Anna stuurde je een weekplanning'); await expect(b.locator('#inboxBanner')).toContainText('Week 1, 4 t/m 10 januari');
  if (process.env.SHOTS) await b.screenshot({ path: process.env.SHOTS + '/s8-melding.png' });
  await b.click('#inboxBanner a'); await expect(b.locator('.wk-in .wk-row')).toHaveCount(7); await expect(b.locator('.wk-msg')).toHaveText('“Eet smakelijk”');
  await expect(b.locator('.wk-in')).toContainText('<img src=x onerror=alert(1)>');
  if (process.env.SHOTS) await b.screenshot({ path: process.env.SHOTS + '/s8-ontvangen.png' });
  await b.locator('#wrSave').dblclick();
  await expect(b.locator('.wk-row[data-day]')).toHaveCount(7); await expect(b.locator('#toast')).toContainText('Bewaard in je weken');
  const got = await b.evaluate(async () => { const [w, ...rest] = await Weeks.all(); return { w, rest: rest.length, recipes: state.recipes.filter(r => /Risotto|img/.test(r.title)).map(r => [r.id === 'eigen', r.title, 'notes' in r, r.fromUser || '']) }; });
  expect(got.rest).toBe(0); expect(got.w.start).toBe('2027-01-04'); expect(got.w.days.map(d => d.persons)).toEqual([1, 2, 3, 4, 5, 6, 7]); expect(got.w.later).toEqual([]);
  expect(got.w.days[0].dishes).toEqual([{ id: 'eigen' }]); expect(got.w.days[1].dishes).toHaveLength(2); expect(got.w.days[2].dishes[0].title).toBe('Pizza');
  expect(got.recipes.sort()).toEqual([[false, '<img src=x onerror=alert(1)>', false, 'Anna'], [true, 'Risotto', false, '']]);   // wat hij al had komt er niet nog eens bij
  expect((await S.call('inbox_list', { v: 3 }, b.u.token)).data).toEqual([]);
  // Eigen kopie: een wijziging bij Bram verandert niets bij Anna
  await b.evaluate(async () => { const [w] = await Weeks.all(); w.days[0].dishes = []; await DB.put(w); }); expect(await a.evaluate(async () => (await DB.get('__week-a')).days[0].dishes.length)).toBe(1);

  // Nog een keer gestuurd en weggegooid
  await S.call('send_week', { to: [b.u.id], week: { start: '2027-01-04', persons: 2, days: [{ persons: 2, dishes: [{ title: 'Soep' }] }] }, recipes: [] }, a.u.token);
  await b.evaluate(async () => { location.hash = '#/'; await Importer.checkInbox(); }); await b.click('#inboxBanner a');
  await expect(b.locator('.wk-in')).toContainText('Je hebt al een week in deze periode.'); await b.click('#wrDrop'); await expect(b.locator('#inboxBanner')).toBeHidden();
  expect(await b.evaluate(async () => (await Weeks.all()).length)).toBe(1); expect((await S.call('inbox_list', { v: 3 }, b.u.token)).data).toEqual([]);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('een week met beschadigde receptgegevens legt de app van de ontvanger niet plat', async ({ browser }) => {
  const a = await telefoon(browser, 'Dirk'), b = await telefoon(browser, 'Els');
  const code = (await S.call('invite_create', {}, a.u.token)).data.code; await S.call('invite_accept', { code }, b.u.token);
  // Met een eigen verzoek (niet via de app): tags is geen lijst
  await S.call('send_week', { to: [b.u.id], week: { start: '2027-01-04', persons: 2, days: [{ persons: 2, dishes: [{ r: 0 }] }] }, recipes: [{ title: 'Kapot', ingredients: 'a', steps: 'b', tags: 5 }] }, a.u.token);
  await b.evaluate(async () => { location.hash = '#/'; await Importer.checkInbox(); }); await b.evaluate(() => { Importer.dropInbox = async () => {}; });   // geen internet bij het weghalen uit het postvak
  await b.click('#inboxBanner a'); await b.click('#wrSave'); await b.waitForTimeout(1000);
  // Recept aangepast, week weggegooid en de week nog eens bewaard: de eigen aanpassing blijft
  await b.evaluate(async () => { const r = state.recipes.find(x => x.title === 'Kapot'); await DB.put({ ...r, steps: 'Zelf aangepast' }); const [w] = await Weeks.all(); await DB.put({ id: w.id, type: 'week', deleted: true }); await loadRecipes(); location.hash = '#/'; await Importer.checkInbox(); });
  await b.click('#inboxBanner a'); await b.click('#wrSave'); await b.waitForTimeout(1000);
  expect(await b.evaluate(async () => [(await Weeks.all()).length, state.recipes.filter(r => r.title === 'Kapot').map(r => r.steps)])).toEqual([1, ['Zelf aangepast']]); await b.evaluate(() => { location.hash = '#/'; }); await b.reload(); await b.waitForTimeout(2000);
  expect(b.fouten).toEqual([]); await expect(b.locator('#view')).toContainText('Kapot');
});

test('een week van drie dagen komt ook als drie dagen aan', async ({ browser }) => {
  const a = await telefoon(browser, 'Anna3'), b = await telefoon(browser, 'Bram3');
  const code = (await S.call('invite_create', {}, a.u.token)).data.code; await S.call('invite_accept', { code }, b.u.token);
  await a.evaluate(async () => { await DB.put({ id: '__dish-s', type: 'dish', title: 'Soep', photo: '' }); await DB.put({ id: '__week-k', type: 'week', start: '2027-01-08', persons: 4, len: 3, days: [0, 1, 2, 3, 4, 5, 6].map(i => ({ id: 'd' + i, persons: 4, dishes: i ? [] : [{ dish: '__dish-s', title: 'Soep' }] })), later: [], createdAt: 1 }); await loadRecipes(); location.hash = '#/menu/__week-k'; });
  await expect(a.locator('.wk [data-day]')).toHaveCount(3);
  await a.click('[data-wkshare]'); await a.waitForTimeout(450); await a.click('.ppl:has-text("Bram3")'); await a.click('#sendBtn'); await expect(a.locator('#toast')).toContainText('Verstuurd naar Bram3');
  await b.evaluate(async () => { location.hash = '#/'; await Importer.checkInbox(); }); await expect(b.locator('#inboxBanner')).toContainText('8 t/m 10 januari');
  await b.click('#inboxBanner a'); await expect(b.locator('.wk-in .wk-row')).toHaveCount(3);
  await b.click('#wrSave'); await expect(b.locator('.wk [data-day]')).toHaveCount(3); expect(await b.evaluate(async () => (await Weeks.all())[0].days.length)).toBe(3);
});
