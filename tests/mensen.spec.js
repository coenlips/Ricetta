// Mensen die je kent: uitnodigen, code invullen, de pagina bij een uitnodiging, en 'Mijn mensen' bij Instellingen.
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
  await expect(page.locator('#sendPicker')).toContainText('Nodig iemand uit om te beginnen');
  await expect(page.locator('#sendPicker .people-search')).toBeHidden();
  await page.click('#sendPicker [data-invite]');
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
  await page.click('#sendPicker [data-invcode]');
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
  await expect(page.locator('#sendPicker .people li')).toHaveCount(2);
  await page.locator('#sendPicker .people li', { hasText: 'Anna' }).click();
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

test('Mijn mensen: weghalen vraagt eerst en haalt iemand ook weg bij wie mag kijken', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { people: [BRAM, { id: 4, name: 'Cees', accept: false }] });
  const box = page.locator('#myPeople');
  await page.evaluate(() => { location.hash = '#/settings/delen'; });
  await expect(box.locator('.my-people li')).toHaveCount(2);
  await expect(page.locator('.mini-chips .chip.on')).toHaveText('Bram');
  page.once('dialog', d => d.dismiss());
  await box.locator('[data-gone="3"]').click();
  expect(await calls(page, 'contact_remove')).toEqual([]);
  page.once('dialog', d => d.accept());
  await box.locator('[data-gone="3"]').click();
  await expect(box.locator('.my-people li')).toHaveCount(1);
  await expect(page.locator('.mini-chips .chip.on')).toHaveCount(0);
  expect(await calls(page, 'contact_remove')).toEqual([{ id: 3 }]);
  expect(errors).toEqual([]);
});

test('met een oudere server: geen uitnodigingsknoppen, kiezen werkt nog', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { people: [BRAM], invites: false });
  await page.evaluate(async () => { openShareSheet(await DB.get('x0'), 4, 1); });
  await expect(page.locator('#sendPicker .people li')).toHaveCount(1);
  await expect(page.locator('[data-invite]')).toHaveCount(0);
  await page.locator('.sheet [data-close]').first().click();
  await page.evaluate(() => { location.hash = '#/settings/delen'; });
  await expect(page.locator('#acceptSend')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator('#myPeople')).toBeEmpty();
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
  await expect(page.locator('#invShare')).toBeVisible();
  await page.waitForTimeout(300);
  const boven = await page.evaluate(() => { const b = document.querySelector('#invShare').getBoundingClientRect(); return !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('#invShare'); });
  expect(boven).toBe(true);
});
