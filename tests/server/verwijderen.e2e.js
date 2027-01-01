// Een connectie verwijderen terwijl jullie nog samen plannen of een lijst delen: alleen de connectie, of ook stoppen. Met de echte server.
const { test, expect } = require('@playwright/test');

let S; const open = [];
test.beforeAll(async () => { S = await (await import('./start.mjs')).start({ port: 8899, origins: ['http://localhost:8123'] }); });
test.afterAll(async () => { const e = S?.phpErrors() || []; S?.stop(); expect(e).toEqual([]); });
test.afterEach(async () => { for (const c of open.splice(0)) await c.close(); for (const t of ['recepten_omg', 'recepten_omg_members', 'recepten', 'recepten_samen_lists', 'recepten_samen_members']) S.sql(`DELETE FROM ${t}`); });

async function telefoon(browser, u) {
  S.sql(`UPDATE recepten_users SET onboarded = 1, must_change = 0 WHERE id = ${u.id}`);
  const ctx = await browser.newContext({ bypassCSP: true, serviceWorkers: 'block' }); open.push(ctx);
  await ctx.addInitScript(({ url, id, token, user }) => {
    localStorage.setItem('recepten-sync-config-override', JSON.stringify({ api: url })); localStorage.setItem('ricetta-onboarded', '1'); localStorage.setItem('ricetta-email-asked', String(Date.now())); sessionStorage.setItem('ricetta-draaien', '1');
    if (!localStorage.getItem('recepten-sync-session')) { localStorage.setItem('recepten-sync-session', JSON.stringify({ token, user })); localStorage.setItem('recepten-sync-owner', JSON.stringify(id)); }
  }, { url: S.url, id: u.id, token: u.token, user: { ...u.user, onboarded: true, mustChange: false } });
  const page = await ctx.newPage(); page.u = u; page.fouten = []; page.on('pageerror', e => page.fouten.push(e.message)); page.on('dialog', d => { page.vraag = d.message(); d.accept(); });
  await page.goto('/#/boodschappen'); await page.waitForFunction(() => typeof Connecties !== 'undefined' && Sync.status().state === 'on' && document.querySelector('#shopAdd'));
  return page;
}
const verbind = async (a, b) => { const code = (await S.call('invite_create', {}, a.token)).data.code; await S.call('invite_accept', { code }, b.token); };
const gelijk = async (...ps) => { for (const p of ps) await p.evaluate(async () => { await Omgeving.sync(); await Samen.sync(); }); };
const personen = async (browser, ...namen) => { const us = []; for (const n of namen) us.push(await S.user(n + Math.random().toString(36).slice(2, 7))); S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${us[0].id}`); for (const a of us) for (const b of us) if (a.id < b.id) await verbind(a, b); return Promise.all(us.map(u => telefoon(browser, u))); };
// De eerste is de maker
async function plannen(a, ...rest) {
  await a.evaluate(async ids => { await Omgeving.create('Wij'); await Omgeving.invite(ids); }, rest.map(p => p.u.id));
  for (const p of rest) { await gelijk(p); await p.evaluate(() => Omgeving.answer(Omgeving.invited[0].id, true)); }
  await gelijk(a, ...rest);
}
async function lijst(a, b) {
  await a.evaluate(() => { location.hash = '#/boodschappen'; });
  await a.fill('#shopAdd [name=item]', 'melk'); await a.press('#shopAdd [name=item]', 'Enter'); await expect(a.locator('.shop-name', { hasText: 'melk' })).toBeVisible();
  await a.click('#shopLists'); await a.click('[data-act=samen]'); await a.click('#samenStart');
  const code = (await a.locator('#invCode').textContent()).replace('-', ''); await a.locator('.sheet [data-close]').first().click();
  await b.evaluate(c => { location.hash = '#/samen/' + c; }, code); await b.click('[data-yes]'); await expect(b.locator('#samenInfo')).toBeVisible();
  await gelijk(a, b);
}
const verwijder = async (p, ander) => { await p.evaluate(() => { location.hash = '#/settings/delen/connecties'; }); await p.locator(`[data-gone="${ander.u.id}"]`).click(); };
const leden = p => p.evaluate(() => Omgeving.env?.members.length ?? 0);
const gedeeld = p => p.evaluate(async () => (await DB.all()).filter(r => r.type === 'samen').length);
const melk = p => p.evaluate(async () => (await DB.all()).some(r => r.type !== 'samen' && Array.isArray(r.items) && r.items.some(i => JSON.stringify(i).includes('melk'))));
const connectie = (p, ander) => S.call('people', {}, p.u.token).then(r => r.data.people.some(x => x.id === ander.u.id));

test('niets samen: gewone vraag', async ({ browser }) => {
  const [a, b] = await personen(browser, 'Anna', 'Bram');
  await verwijder(a, b);
  await expect(a.locator('#conBox')).toContainText('Nog niemand.');
  expect(a.vraag).toContain('verwijderen uit je connecties?');
  expect(await connectie(b, a)).toBe(false);
});

test('annuleren en alleen de connectie: het samen gebruiken gaat door', async ({ browser }) => {
  const [a, b] = await personen(browser, 'Anna', 'Bram'); await plannen(a, b);
  await verwijder(a, b);
  await expect(a.locator('.con-both')).toContainText('Samen plannen: Wij');
  await expect(a.locator('.con-both li'), 'de lijst van het plannen staat er niet apart bij').toHaveCount(1);
  if (process.env.FOTO) { await a.waitForTimeout(400); await a.screenshot({ path: process.env.FOTO + '/verwijderen.png' }); }
  await a.click('[data-cancel]:not([data-cancel=links])'); await expect(a.locator('.sheet')).toHaveCount(0);
  expect(await connectie(a, b)).toBe(true);
  await verwijder(a, b); await a.click('[data-only]');
  await expect(a.locator('#conBox')).toContainText('Nog niemand.');
  await gelijk(a, b);
  expect([await leden(a), await leden(b), await connectie(a, b)]).toEqual([2, 2, false]);
  expect([...a.fouten, ...b.fouten]).toEqual([]);
});

test('maker stopt met één van de drie: die gaat eruit met een kopie, de derde plant verder', async ({ browser }) => {
  const [a, b, c] = await personen(browser, 'Anna', 'Bram', 'Cees'); await plannen(a, b, c); await lijst(a, b);
  await b.evaluate(() => Weeks.openDate()); await b.waitForTimeout(450); await b.locator('#wkGo').click(); await expect(b.locator('.wk-rows')).toBeVisible(); await gelijk(b, a);
  await verwijder(a, b);
  await expect(a.locator('.con-both li')).toHaveCount(2);
  await a.click('[data-all]');
  await expect(a.locator('#conBox .my-people li')).toHaveCount(1);
  await gelijk(b, a, c); await gelijk(b);
  expect([await leden(a), await leden(b), await leden(c)]).toEqual([2, 0, 2]);
  expect(await b.evaluate(async () => (await Weeks.all()).length), 'eigen kopie van de week').toBe(1);
  await expect.poll(() => melk(b), 'eigen kopie van de lijst').toBe(true);
  expect(await connectie(a, b)).toBe(false); expect(await connectie(b, c), 'los van Cees').toBe(true);
  expect([...a.fouten, ...b.fouten, ...c.fouten]).toEqual([]);
});

test('geen maker: jij gaat er zelf uit en houdt een kopie, de anderen gaan verder', async ({ browser }) => {
  const [a, b, c] = await personen(browser, 'Anna', 'Bram', 'Cees'); await plannen(a, b, c); await lijst(a, b);
  await b.evaluate(() => Weeks.openDate()); await b.waitForTimeout(450); await b.locator('#wkGo').click(); await expect(b.locator('.wk-rows')).toBeVisible();   // nog niet verstuurd
  await verwijder(b, a);
  await expect(b.locator('.con-both')).toContainText('ga jij eruit');
  await b.click('[data-all]');
  await expect(b.locator('.sheet')).toHaveCount(0); await expect(b.locator('#conBox .my-people li')).toHaveCount(1);
  await gelijk(a, c);
  expect([await leden(a), await leden(b), await leden(c), await gedeeld(b)]).toEqual([2, 0, 2, 0]);
  for (const p of [a, b, c]) expect(await p.evaluate(async () => (await Weeks.all()).length)).toBe(1);
  expect(await melk(b)).toBe(true); expect(await connectie(b, a)).toBe(false);
  expect([...a.fouten, ...b.fouten, ...c.fouten]).toEqual([]);
});

test('mislukt halverwege: melding, niets weg, en opnieuw proberen maakt het af', async ({ browser }) => {
  const [a, b] = await personen(browser, 'Anna', 'Bram'); await plannen(a, b);
  await verwijder(b, a); await expect(b.locator('[data-all]')).toBeVisible();
  await b.evaluate(() => { const c = Sync.call; window.__stuk = true; Sync.call = (x, y) => x === 'contact_remove' && __stuk ? Promise.reject(new Error('Storing')) : c(x, y); });
  await b.click('[data-all]');
  await expect(b.locator('.sheet [data-err]')).toHaveText('Storing');
  expect(await leden(b)).toBe(0); expect(await connectie(b, a)).toBe(true);
  await b.evaluate(() => { window.__stuk = false; }); await b.click('[data-all]');
  await expect(b.locator('#conBox')).toContainText('Nog niemand.');
  expect(await connectie(b, a)).toBe(false); expect(b.fouten).toEqual([]);
});
