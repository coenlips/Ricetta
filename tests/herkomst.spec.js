// Klaar voor nieuwe mensen: delen staat uit, deellinks hebben een voorbeeld, en we tellen via welk kanaal iemand komt.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const via = page => page.evaluate(() => localStorage.getItem('ricetta-via'));

// Ook zonder openApp nooit de echte server aanspreken
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('recepten-sync-config-override', JSON.stringify({ api: '' }))));

/* ---------- Delen staat standaard uit ---------- */

// Opent de rondleiding als ingelogde gebruiker, tikt door tot de vraag over delen en geeft terug wat er naar de server gaat
// brigade: de server kent delen met je hele brigade (v1.95); zonder is het een oudere api.php
async function toShare(page, { recipes = 0, visibility, people = [], brigade } = {}) {
  await openApp(page, { recipes });
  await page.evaluate(async ({ visibility, people, brigade }) => {
    window.__calls = [];
    Sync.status = () => ({ state: 'on', user: { id: 5, name: 'Nieuw', onboarded: false }, me: { recipes: state.recipes.length } });
    Sync.call = async (action, body) => { __calls.push({ action, body }); return action === 'starter' ? { owner: null, recipes: [] } : action === 'share_get' ? { visibility: visibility || (brigade ? 'brigade' : 'none'), people, brigade }
      : action === 'people' ? { people: [{ id: 8, name: 'Anna', accept: true }, { id: 9, name: 'Bram', accept: true }], top: [] } : { ok: true }; };
    if (!visibility) { state.recipes = []; Sync.status = () => ({ state: 'on', user: { id: 5, name: 'Nieuw', onboarded: false }, me: { recipes: 0 } }); }
    await maybeOnboard();
  }, { visibility, people, brigade });
  while (!(await page.locator('.ob-opt[data-g=share]').count())) await page.click('.ob-next');
}
const chosen = page => page.locator('.ob-opt[data-g=share].on').getAttribute('data-v');

test('nieuw account bij een oudere server: delen staat op Niemand, en zo gaat het ook naar de server', async ({ page }) => {
  await toShare(page);
  expect(await chosen(page)).toBe('none');
  await expect(page.locator('.ob-opt[data-g=share]')).toHaveCount(3);
  await expect(page.locator('.ob-opt[data-v=none] .ob-tag')).toHaveText('Standaard');
  await page.click('.ob-next');
  await expect.poll(() => page.evaluate(() => __calls.find(c => c.action === 'share_set')?.body)).toEqual({ visibility: 'none' });
});

test('wie al recepten heeft, ziet de keuze die nu geldt; is die niet op te halen, dan komt de vraag een volgende keer', async ({ page }) => {
  await toShare(page, { recipes: 3, visibility: 'all' });
  expect(await chosen(page)).toBe('all');
  await page.evaluate(async () => {
    document.querySelector('.ob').remove(); onbBusy = false;
    Sync.call = async () => { throw new Error('offline'); };
    await maybeOnboard();
  });
  await expect(page.locator('.ob')).toHaveCount(0);
  await page.evaluate(async () => { Sync.call = async () => ({ visibility: 'some', people: [] }); await maybeOnboard(); });
  expect(await chosen(page)).toBe('some');
});

test('nieuw account: delen staat op Mijn hele brigade', async ({ page }) => {
  await toShare(page, { brigade: true });
  expect(await chosen(page)).toBe('brigade');
  await expect(page.locator('.ob-opt[data-g=share]')).toHaveCount(4);
  await expect(page.locator('.ob-opt[data-v=brigade] .ob-tag')).toHaveText('Standaard');
  await expect(page.locator('.ob-opt[data-v=none] .ob-tag')).toHaveCount(0);
  await page.click('.ob-next');
  await expect.poll(() => page.evaluate(() => __calls.find(c => c.action === 'share_set')?.body)).toEqual({ visibility: 'brigade' });
});

test('nieuw account dat Overslaan kiest, houdt wat de server heeft: de brigade', async ({ page }) => {
  await toShare(page, { brigade: true });
  await page.click('.ob-skip');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => __calls.filter(c => c.action === 'share_set'))).toEqual([]);
  expect(await page.evaluate(() => shareCache().visibility)).toBe('brigade');
});

test('nieuw account dat Overslaan kiest bij een oudere server, deelt echt met niemand', async ({ page }) => {
  await toShare(page);
  await page.click('.ob-skip');
  await expect.poll(() => page.evaluate(() => __calls.filter(c => c.action === 'share_set').map(c => c.body))).toEqual([{ visibility: 'none' }]);
  expect(await page.evaluate(() => shareCache().visibility)).toBe('none');
});

test('Overslaan bij een bestaand account verandert niets aan het delen', async ({ page }) => {
  await toShare(page, { recipes: 3, visibility: 'some', people: [{ id: 9, name: 'Bram' }] });
  await page.click('.ob-skip');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => __calls.filter(c => c.action === 'share_set'))).toEqual([]);
});

test('Overslaan bij delen en dan Terug: nog steeds Niemand, niet ineens Iedereen', async ({ page }) => {
  await toShare(page);
  await page.click('.ob-skip');
  await page.click('.ob-back');
  expect(await chosen(page)).toBe('none');
  await page.click('.ob-next');
  await expect.poll(() => page.evaluate(() => __calls.find(c => c.action === 'share_set')?.body)).toEqual({ visibility: 'none' });
});

test('wie al met bepaalde mensen deelt, houdt die mensen als hij gewoon doortikt', async ({ page }) => {
  await toShare(page, { recipes: 3, visibility: 'some', people: [{ id: 9, name: 'Bram' }] });
  expect(await chosen(page)).toBe('some');
  await page.click('.ob-skip');
  await page.click('.ob-back');
  expect(await chosen(page), 'na Overslaan en Terug').toBe('some');
  await page.click('.ob-next');
  await expect(page.locator('#obPeople')).toContainText('Bram');
  await page.click('.ob-next');
  await expect.poll(() => page.evaluate(() => __calls.filter(c => c.action === 'share_set').at(-1)?.body)).toEqual({ people: [9] });
});

/* ---------- Deellink met voorbeeld ---------- */

for (const [naam, page_, verwacht] of [
  ['met deel.php op de server: link naar de pagina met voorbeeld', true, 'https://api.voorbeeld.nl/deel.php?r=abc123XYZ0'],
  ['met een oudere server: rechtstreeks naar de app', undefined, 'https://ricetta-app.nl/#/deel/abc123XYZ0'],
]) {
  test(`recept delen ${naam}`, async ({ page }) => {
    await openApp(page, { recipes: 1 });
    await page.evaluate(async page_ => {
      window.__shared = null;
      Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { __shared = d; } });
      const echt = Sync.linkPage;
      Sync.linkPage = t => echt(t).replace(/^.*?deel\.php/, 'https://api.voorbeeld.nl/deel.php');   // de tests draaien zonder server
      Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test' } });
      Sync.call = async action => action === 'link_create' ? { token: 'abc123XYZ0', page: page_ } : action === 'link_status' ? { token: null } : { people: [], top: [] };
      await openShareSheet(await DB.get('x0'), 4, 1);
    }, page_);
    await page.click('#sysShare');
    await expect.poll(() => page.evaluate(() => __shared?.text || '')).not.toBe('');
    expect(await page.evaluate(() => __shared.text)).toContain('\n' + verwacht + '\n');
  });
}

test('na het intrekken deelt de knop niet meer de ingetrokken link', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  page.on('dialog', d => d.accept());
  await page.evaluate(async () => {
    window.__shared = null;
    Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { __shared = d; } });
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test' } });
    Sync.call = async action => action === 'link_status' ? { token: 'oud1234567' } : action === 'link_create' ? { token: 'nieuw12345' } : action === 'people' ? { people: [], top: [] } : { ok: true };
    await openShareSheet(await DB.get('x0'), 4, 1);
  });
  await page.click('#pdfRevoke');
  await expect(page.locator('#pdfLink')).toHaveText('De deellink is ingetrokken.');
  await page.click('#sysShare');
  await expect.poll(() => page.evaluate(() => __shared?.text || '')).not.toBe('');
  const text = await page.evaluate(() => __shared.text);
  expect(text).toContain('nieuw12345');
  expect(text).not.toContain('oud1234567');
});

/* ---------- Herkomst ---------- */

test('?via= wordt onthouden en verdwijnt uit het adres, de rest van het adres blijft', async ({ page }) => {
  await page.goto('/?via=instagram&lang=nl#/deel/abc123');
  expect(await via(page)).toBe('instagram');
  expect(await page.evaluate(() => location.search + location.hash)).toBe('?lang=nl#/deel/abc123');
  await page.goto('/?via=facebook');
  expect(await via(page), 'het eerste kanaal telt').toBe('instagram');
});

test('onbekend kanaal en een toestel dat al geteld is: niets onthouden', async ({ page }) => {
  await page.goto('/?via=<b>nep');
  expect(await via(page)).toBe(null);
  expect(await page.evaluate(() => location.search)).toBe('');
  await page.evaluate(() => localStorage.setItem('ricetta-device', 'a'.repeat(32)));
  await page.goto('/?via=google');
  expect(await via(page)).toBe(null);
});

test('Over-pagina: herkomst uit de link en uit de vorige site', async ({ page }) => {
  await page.goto('/over/?via=blog');
  expect(await via(page)).toBe('blog');
  for (const [van, kanaal] of [['https://www.google.com/', 'google'], ['https://www.google.nl/', 'google'], ['https://l.instagram.com/', 'instagram'], ['https://duckduckgo.com/', 'zoekmachine'],
    ['https://nl.pinterest.com/', 'pinterest'], ['https://mail.google.com/', null], ['https://nepgoogle.com/', null], ['https://instagram.com.nep.nl/', null]]) {
    await page.evaluate(() => localStorage.removeItem('ricetta-via'));
    await page.goto('/over/', { referer: van });
    expect(await via(page), van).toBe(kanaal);
  }
});

test('herkomst gaat mee met het tellen tot de server hem heeft', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const r = await page.evaluate(async () => {
    const sent = [], tel = async antwoord => {
      Sync.publicCall = async (action, body) => { sent.push(body.via ?? null); return antwoord; };
      localStorage.removeItem('ricetta-hello');
      await sayHello(); await new Promise(ok => setTimeout(ok, 30));
    };
    localStorage.setItem('ricetta-via', 'pinterest');
    await tel({ ok: true });              // oudere server: nog niet verwerkt
    await tel({ ok: true, via: true });
    await tel({ ok: true, via: true });   // is al aangekomen
    return sent;
  });
  expect(r).toEqual(['pinterest', 'pinterest', null]);
});

test('eerst zonder account geteld, later die dag ingelogd: nog precies één keer doorgeven', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const r = await page.evaluate(async () => {
    const sent = [], wacht = () => new Promise(ok => setTimeout(ok, 30));
    Sync.publicCall = async (action, body) => { sent.push(body.account); return { ok: true }; };
    localStorage.removeItem('ricetta-hello');
    Sync.status = () => ({ state: 'off' });
    await sayHello(); await wacht(); await sayHello(); await wacht();
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test' } });
    await sayHello(); await wacht(); await sayHello(); await wacht();
    return sent;
  });
  expect(r).toEqual([false, true]);
});

test('Gebruik toont de kanalen, en werkt nog met een oudere server', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const draw = via90 => page.evaluate(async via90 => {
    const d = { devices: 20, account: 4, installed: 5 };
    Sync.call = async () => ({ today: d, week: d, month: d, year: d, since: 20261128, activeAccounts30: 4, via90 });
    const box = document.createElement('div');
    document.querySelector('#view').replaceChildren(box);
    await drawUsage(box);
    return { rijen: [...box.querySelectorAll('#usVia li')].map(x => x.innerText.replace(/\s*\n\s*/g, ' | ')), uitleg: box.textContent.includes('?via=instagram'), html: !!box.querySelector('i') };
  }, via90);
  expect(await draw([{ via: 'instagram', devices: 12, account: 3, own: 5 }, { via: '<i>x</i>', devices: 1, account: 0, own: 0 }])).toEqual({
    rijen: ['Instagram | 12 nieuw | 3 ingelogd · 5 met eigen recepten zonder account', '<i>x</i> | 1 nieuw | 0 ingelogd · 0 met eigen recepten zonder account'], uitleg: true, html: false });
  expect(await draw([])).toEqual({ rijen: [], uitleg: true, html: false });
  expect(await draw(undefined)).toEqual({ rijen: [], uitleg: false, html: false });
});
