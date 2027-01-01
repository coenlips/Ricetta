// Mensen die je kent: uitnodigen, code invullen, de pagina bij een uitnodiging, en de lijst bij Connecties.
const { test, expect } = require('@playwright/test');
const { openApp, hash } = require('./helpers');

const CODE = 'ABCDEFGHJK';
// Nepserver in de pagina: people is wat de server teruggeeft, __calls wat de app ernaartoe stuurde
async function server(page, { people = [], invites = true, loggedIn = true } = {}) {
  await page.evaluate(({ people, invites, loggedIn, CODE }) => {
    window.__calls = []; window.__people = people;
    window.__inlog = loggedIn;
    const status = Sync.status;
    Sync.status = () => (__inlog ? { state: 'on', user: { id: 1, name: 'Test', onboarded: true }, me: { recipes: 3 } } : { ...status(), state: 'loggedout', user: null });
    const antwoord = async (action, body = {}) => {
      __calls.push({ action, body });
      if (action === 'people') return { people: __people.map(p => ({ ...p })), top: [], ...(invites ? { invites: true } : {}) };
      if (action === 'inbox_list') return [];   // een lijst, net als de echte server
      if (action === 'share_get') return { visibility: 'some', accept: true, people: __people.slice(0, 1) };
      if (action === 'link_status') return { token: null };
      if (action === 'invite_create') return { code: CODE, expires: Date.now() + 1e8 };
      if (action === 'invite_info') { if (body.code !== CODE) throw new Error('Deze uitnodiging klopt niet of is verlopen. Vraag een nieuwe.'); return { name: 'Anna <i>de</i> Wit' }; }
      if (action === 'invite_accept') { __people.push({ id: 7, name: 'Anna <i>de</i> Wit', accept: true }); return { id: 7, name: 'Anna <i>de</i> Wit', known: false }; }
      if (action === 'contact_remove') { __people = __people.filter(p => p.id !== body.id); return { ok: true }; }
      return { ok: true };
    };
    Sync.call = antwoord; Sync.publicCall = antwoord;
  }, { people, invites, loggedIn, CODE });
}
const calls = (page, action) => page.evaluate(a => __calls.filter(c => c.action === a).map(c => c.body), action);
const BRAM = { id: 3, name: 'Bram', accept: true };

test('recept delen zonder bekenden: uitleg en uitnodigen, link en code gaan in één bericht mee', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(async () => { Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__shared = d; } }); openShareSheet(await DB.get('x0'), 4, 1); });
  await expect(page.locator('#sendPicker')).toContainText('Voeg iemand toe om te beginnen');
  await expect(page.locator('#sendPicker .people-search')).toBeHidden();
  await page.click('#sendPicker [data-invite]');
  await page.click('#invMake');
  await expect(page.locator('#invCode')).toHaveText('ABCDE-FGHJK');
  await page.click('#invShare');
  const text = await page.evaluate(() => __shared.text);
  expect(text).toContain('https://ricetta-app.nl/#/samen/ABCDEFGHJK\n');
  expect(text).toContain('ABCDE-FGHJK');
  expect(errors).toEqual([]);
});

test('code invullen bij het delen: eerst vragen met de naam erbij, daarna meteen te kiezen', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { people: [BRAM] });
  await page.evaluate(async () => { openShareSheet(await DB.get('x0'), 4, 1); });
  await page.click('#sendPicker [data-invite]');
  await page.click('.sheet [data-invcode]');
  await page.fill('.inv-input', 'abc');
  await page.click('#invForm button');
  await expect(page.locator('#invErr')).toHaveText('Een code heeft 10 letters en cijfers.');
  await page.fill('.inv-input', 'ZZZZZ-ZZZZZ');
  await page.click('#invForm button');
  await expect(page.locator('#invErr')).toContainText('klopt niet of is verlopen');
  await page.fill('.inv-input', 'Kijk: https://ricetta-app.nl/#/samen/abcdefghjk of code ABCDE-FGHJK');
  await page.click('#invForm button');
  await expect(page.locator('.inv-name')).toHaveText('Anna <i>de</i> Wit nodigt je uit');   // naam als tekst, niet als html
  expect(await calls(page, 'invite_accept')).toEqual([]);
  await page.click('[data-yes]');
  await expect(page.locator('#sendPicker [data-pid]')).toHaveCount(2);
  await page.locator('#sendPicker [data-pid]', { hasText: 'Anna' }).click();
  await expect(page.locator('#sendBtn')).toHaveText('Stuur naar Anna <i>de</i> Wit');
  await page.click('#sendBtn');
  await expect.poll(() => page.evaluate(() => __calls.find(c => c.action === 'send_recipe')?.body.to)).toEqual([7]);
  expect(errors).toEqual([]);
});

test('uitnodigingslink, ingelogd: verbinden of niet', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { location.hash = '#/samen/ABCDEFGHJK'; });
  await page.click('[data-no]');
  await expect.poll(() => hash(page)).toBe('#/');
  expect(await calls(page, 'invite_accept')).toEqual([]);
  await page.evaluate(() => { location.hash = '#/samen/ABCDEFGHJK'; });
  await page.click('[data-yes]');
  await expect.poll(() => hash(page)).toBe('#/');
  expect(await calls(page, 'invite_accept')).toEqual([{ code: 'ABCDEFGHJK' }]);
  expect(errors).toEqual([]);
});

test('uitnodigingslink, niet ingelogd: code om over te nemen, en na het inloggen komt de vraag terug', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { loggedIn: false });
  await page.evaluate(() => { location.hash = '#/samen/ABCDEFGHJK'; });
  await expect(page.locator('#invPage')).toContainText('nodigt je uit');
  await expect(page.locator('#invPage .pw-mono')).toHaveText('ABCDE-FGHJK');
  expect(await calls(page, 'invite_accept')).toEqual([]);
  await page.click('#invLogin');
  await page.evaluate(() => { __inlog = true; location.hash = '#/menus'; });
  await expect.poll(() => hash(page)).toBe('#/samen/ABCDEFGHJK');
  await expect(page.locator('[data-yes]')).toBeVisible();
  await page.click('[data-no]');
  await page.evaluate(() => { location.hash = '#/menus'; });
  await page.waitForTimeout(300);
  expect(await hash(page), 'maar één keer').toBe('#/menus');
  expect(errors).toEqual([]);
});

test('verlopen uitnodiging: duidelijke melding en een knop verder', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { location.hash = '#/samen/ZZZZZZZZZZ'; });
  await expect(page.locator('#invPage')).toContainText('klopt niet of is verlopen');
  await page.click('#invPage a.btn');
  await expect.poll(() => hash(page)).toBe('#/');
});

test('Mijn connecties: verwijderen vraagt eerst', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { people: [BRAM, { id: 4, name: 'Cees', accept: false }] });
  const box = page.locator('#conBox');
  await page.evaluate(() => { location.hash = '#/settings/delen/connecties'; });
  await expect(box.locator('.my-people li')).toHaveCount(2);
  await Promise.all([page.waitForEvent('dialog').then(d => d.dismiss()), box.locator('[data-gone="3"]').click()]);
  await expect(box.locator('[data-gone="3"]')).toBeEnabled();
  expect(await calls(page, 'contact_remove')).toEqual([]);
  page.once('dialog', d => d.accept());
  await box.locator('[data-gone="3"]').click();
  await expect(box.locator('.my-people li')).toHaveCount(1);
  expect(await calls(page, 'contact_remove')).toEqual([{ id: 3 }]);
  expect(errors).toEqual([]);
});

test('met een oudere server: geen uitnodigingsknoppen, kiezen werkt nog', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { people: [BRAM], invites: false });
  await page.evaluate(async () => { openShareSheet(await DB.get('x0'), 4, 1); });
  await expect(page.locator('#sendPicker [data-pid]')).toHaveCount(1);
  await expect(page.locator('[data-invite]')).toHaveCount(0);
  await page.locator('.sheet [data-close]').first().click();
  await page.evaluate(() => { location.hash = '#/settings/delen/connecties'; });
  await expect(page.locator('#conBox .my-people li')).toHaveCount(1);
  await expect(page.locator('#conBox [data-invite]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('uitnodigen vanuit de rondleiding: het venster staat boven de rondleiding', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  await server(page);
  await page.evaluate(async () => {
    state.recipes = [];
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: false }, me: { recipes: 0 } });
    await maybeOnboard();
  });
  while (!(await page.locator('.ob-opt[data-g=share]').count())) await page.click('.ob-next');
  await page.click('.ob-opt[data-v=some]');
  await page.click('.ob-next');
  await page.click('.ob [data-invite]');
  await page.click('#invMake');
  await expect(page.locator('#invShare')).toBeVisible();
  await page.waitForTimeout(300);
  const boven = await page.evaluate(() => { const b = document.querySelector('#invShare').getBoundingClientRect(); return !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('#invShare'); });
  expect(boven).toBe(true);
});

// WhatsApp kopieert het hele bericht: precies het bericht dat de app zelf verstuurt, moet in het codeveld werken
test('het hele uitnodigingsbericht plakken werkt', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__shared = d; } }); openInviteSheet(); });
  await page.click('#invMake');
  await page.click('#invShare');
  await expect(page.locator('.sheet')).toHaveCount(0);
  await page.evaluate(async () => { await navigator.clipboard.writeText(__shared.text); openInviteCodeSheet(); });
  await page.locator('.inv-input').focus();
  await page.keyboard.press('ControlOrMeta+V');
  await page.click('#invForm button');
  await expect(page.locator('[data-yes]')).toBeVisible();
  expect(await calls(page, 'invite_info')).toEqual([{ code: CODE }]);
  expect(errors).toEqual([]);
});

test('uitnodiging blijft staan na echt inloggen vanaf het welkomstscherm (Sync.onSignIn)', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { loggedIn: false });
  await page.evaluate(() => { location.hash = '#/samen/ABCDEFGHJK'; });
  await page.click('#invLogin');
  await expect(page.locator('#syncForm')).toBeVisible();   // eerst het welkomstscherm, pas dan 'inloggen'
  await page.evaluate(async () => { __inlog = true; await Sync.onSignIn({ name: 'Test' }); });
  await expect(page.locator('[data-yes]')).toBeVisible();
  await page.waitForTimeout(500);
  expect(await hash(page)).toBe('#/samen/ABCDEFGHJK');
  expect(errors).toEqual([]);
});

// Een naam mag 40 tekens zijn, ook zonder spaties: die mag niet over 'Weghalen' of het vinkje heen lopen
test('een lange naam zonder spaties blijft binnen beeld bij Mijn connecties en de kiezer', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { people: [{ id: 5, name: 'W'.repeat(40), accept: true }] });
  await page.evaluate(() => { location.hash = '#/settings/delen/connecties'; });
  await expect(page.locator('#conBox [data-gone]')).toBeVisible();
  const breder = () => page.evaluate(() => [...document.querySelectorAll('.people li b')].filter(b => b.scrollWidth > b.clientWidth + 1).length);
  expect(await breder(), 'Mijn connecties').toBe(0);
  await page.evaluate(async () => { openShareSheet(await DB.get('x0'), 4, 1); });
  await expect(page.locator('#sendPicker [data-pid]')).toHaveCount(1);
  expect(await page.evaluate(() => { const n = document.querySelector('#sendPicker .ppl-name'); return n.scrollWidth <= n.clientWidth + 1 && n.closest('.ppl').offsetWidth <= 80; }), 'rij in het deelmenu').toBe(true);
});

test('je eigen uitnodiging openen of invullen: meteen melden, niet eerst vragen', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { const c = Sync.publicCall; Sync.publicCall = (a, b) => a === 'invite_info' ? Promise.resolve({ name: 'Test' }) : c(a, b); location.hash = '#/samen/ABCDEFGHJK'; });
  await expect(page.locator('#invPage')).toContainText('Dit is je eigen uitnodiging');
  await expect(page.locator('[data-yes]')).toHaveCount(0);
  await page.evaluate(() => { openInviteCodeSheet(); });
  await page.fill('.inv-input', 'Code invullen: ABCDE-FGHJK');   // alleen de laatste regel van het bericht geplakt
  await page.click('#invForm button');
  await expect(page.locator('#invErr')).toContainText('Dit is je eigen uitnodiging');
  expect(errors).toEqual([]);
});

test('uitnodigingslink zonder internet: opnieuw proberen', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => {
    const c = Sync.publicCall; window.__weg = true;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => !__weg });
    Sync.publicCall = (a, b) => a === 'invite_info' && __weg ? Promise.reject(new Error('Geen verbinding')) : c(a, b);
    location.hash = '#/samen/ABCDEFGHJK';
  });
  await expect(page.locator('#invPage')).toContainText('Geen internet. Probeer het opnieuw');
  await page.evaluate(() => { __weg = false; });
  await page.click('#invAgain');
  await expect(page.locator('[data-yes]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('uitnodigen: dubbel tikken houdt het venster open, teruggaan sluit het', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => { location.hash = '#/settings/delen/connecties'; });
  await page.locator('#conBox [data-invite]').dblclick();
  await expect(page.locator('#invMake')).toBeVisible();
  await page.waitForTimeout(400);
  await page.click('#invMake');
  await expect(page.locator('#invShare')).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.locator('.sheet')).toHaveCount(1);
  expect(await calls(page, 'invite_create')).toHaveLength(1);
  await page.evaluate(() => { location.hash = '#/'; });
  await expect(page.locator('.sheet')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// Het kookboek van een ander staat ook bewaard op dit toestel: na weghalen mag dat niet zichtbaar blijven
test('geen toegang meer tot een kookboek: ook het bewaarde exemplaar verdwijnt', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page);
  await page.evaluate(() => {
    const c = Sync.call; window.__mag = true;
    const boek = { owner: { id: 9, name: 'Iris' }, recipes: [{ id: 'z1', title: 'Geheime soep', courses: [], categories: [] }] };
    Sync.call = (a, b) => a === 'books' ? Promise.resolve([{ id: 9, name: 'Iris', count: 1, new: 0, thumbs: [] }])
      : a === 'book' ? (__mag ? Promise.resolve(boek) : Promise.reject(Object.assign(new Error('Deze recepten worden niet met je gedeeld.'), { status: 403 }))) : c(a, b);
    location.hash = '#/kookboek/9';
  });
  await expect(page.locator('#view')).toContainText('Geheime soep');
  await page.evaluate(() => { __mag = false; location.hash = '#/'; });
  await expect(page.locator('#view')).not.toContainText('Geheime soep');
  await page.evaluate(() => { location.hash = '#/kookboek/9'; });
  await expect(page.locator('#view')).toContainText('worden niet met je gedeeld');
  await expect(page.locator('#view')).not.toContainText('Geheime soep');
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('book-9')).length)).toBe(0);
  expect(errors).toEqual([]);
});

test('testaccounts (alleen bij de beheerder) hebben geen knop Weghalen', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, { people: [BRAM, { id: 4, name: 'Giulia', accept: true, test: true }] });
  await page.evaluate(() => { location.hash = '#/settings/delen/connecties'; });
  await expect(page.locator('#conBox .my-people li')).toHaveCount(2);
  await expect(page.locator('#conBox [data-gone]')).toHaveCount(1);
});
