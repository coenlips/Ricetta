// Het deelmenu bij een recept: rij met personen, en de knoppen WhatsApp, Mail, Kopieer link, Pdf en Meer.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const NAMEN = ['Anna', 'Bram', 'Carla', 'Dirk', 'Els', 'Fleur'];
// status: wat link_status teruggeeft; share: 'ok', 'geweigerd' (de iPhone vindt de tik te lang geleden) of 'weg' (geen deelmenu)
async function open(page, { people = NAMEN, status = { token: null }, share = 'ok', linkFout = false } = {}) {
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(async ({ people, status, share, linkFout }) => {
    window.__calls = []; window.__shared = []; window.__geopend = []; window.__klembord = null; window.__share = share;
    Object.defineProperty(navigator, 'share', { configurable: true, value: share === 'weg' ? undefined : async d => {
      if (__share === 'geweigerd') throw new DOMException('tik te lang geleden', 'NotAllowedError');
      __shared.push(d.text);
    } });
    const lees = async items => { __klembord = await (await items[0].getType('text/plain')).text(); };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write: lees, writeText: async t => { __klembord = t; } } });
    // Links naar buiten niet echt openen, wel onthouden
    addEventListener('click', e => { const a = e.target.closest('a.share-opt'); if (a && !e.defaultPrevented) { e.preventDefault(); __geopend.push(a.href); } });
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: true } });
    Sync.call = async (action, body) => {
      __calls.push({ action, body });
      if (action === 'people') return { people: people.map((name, i) => ({ id: i + 1, name, accept: name !== 'Dirk' })), top: [3], invites: true };
      if (action === 'link_status') return status;
      if (action === 'link_create') { if (linkFout) throw new Error('Geen verbinding'); return { token: 'nieuw12345' }; }
      if (action === 'send_recipe') return { sent: ['Anna', 'Carla'] };
      return { ok: true };
    };
    await openShareSheet(await DB.get('x0'), 4, 1);
  }, { people, status, share, linkFout });
  await expect(page.locator('.ppl-row')).toBeVisible();
  return errors;
}
const LINK = 'https://ricetta-app.nl/#/deel/nieuw12345';

test('personen: vaak gedeeld vooraan, meer mensen kiezen, dan pas berichtje en versturen', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('.ppl .ppl-name')).toHaveText(['Carla', 'Anna', 'Bram', 'Dirk', 'Els', 'Fleur', 'Uitnodigen']);
  await expect(page.locator('#sendBox')).toBeHidden();
  await expect(page.locator('.ppl', { hasText: 'Dirk' })).toBeDisabled();
  await page.click('.ppl:has-text("Carla")');
  await page.click('.ppl:has-text("Anna")');
  await expect(page.locator('.ppl[aria-pressed=true]')).toHaveCount(2);
  await expect(page.locator('#sendBtn')).toHaveText('Stuur naar Anna en Carla');
  await page.fill('#sendMsg', 'Lekker!');
  await page.click('#sendBtn');
  await expect(page.locator('#toast')).toContainText('Verstuurd naar Anna en Carla');
  const c = await page.evaluate(() => __calls.find(x => x.action === 'send_recipe').body);
  expect(c.to.sort()).toEqual([1, 3]);
  expect(c.message).toBe('Lekker!');
  expect(errors).toEqual([]);
});

test('niemand meer gekozen: berichtje en knop weer weg; de rij springt niet terug bij het tikken', async ({ page }) => {
  await open(page);
  await page.locator('.ppl', { hasText: 'Fleur' }).click();
  const x = await page.evaluate(() => document.querySelector('.ppl-row').scrollLeft);
  expect(x).toBeGreaterThan(0);
  await page.locator('.ppl', { hasText: 'Fleur' }).click();
  await expect(page.locator('#sendBox')).toBeHidden();
  expect(await page.evaluate(() => document.querySelector('.ppl-row').scrollLeft)).toBe(x);
});

test('zoeken vanaf vijf mensen; een keuze blijft staan', async ({ page }) => {
  await open(page);
  await page.click('.ppl:has-text("Anna")');
  await page.click('[data-find]');
  await page.fill('#sendPicker .people-search', 'fle');
  await expect(page.locator('[data-pid]')).toHaveCount(1);
  await page.fill('#sendPicker .people-search', 'zzz');
  await expect(page.locator('.ppl-row')).toContainText('Niemand gevonden');
  await page.click('[data-find]');
  await expect(page.locator('[data-pid]')).toHaveCount(6);
  await expect(page.locator('.ppl.on')).toHaveText(/Anna/);
});

test('weinig mensen: geen vergrootglas', async ({ page }) => {
  await open(page, { people: ['Anna'] });
  await expect(page.locator('[data-find]')).toBeHidden();
});

test('alles past in de breedte, ook op een smalle iPhone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  await page.click('.ppl:has-text("Anna")');
  expect(await page.evaluate(() => {
    const r = [...document.querySelectorAll('.share-opt')].map(e => e.getBoundingClientRect());
    const s = document.querySelector('.share-menu');
    return s.scrollWidth <= s.clientWidth && r.every((a, i) => a.left >= 0 && a.right <= innerWidth && (!i || a.left >= r[i - 1].right));
  })).toBe(true);
});

for (const [id, begin] of [['#waShare', 'https://wa.me/?text='], ['#mailShare', 'mailto:?subject=']]) {
  test(`${id}: maakt de link en opent meteen; kwam de app niet, dan werkt nog een tik`, async ({ page }) => {
    await open(page);
    await page.click(id);
    await expect(page.locator(id)).toHaveText('Tik nog eens');
    const eerste = await page.evaluate(() => __geopend);
    expect(eerste).toHaveLength(1);
    expect(eerste[0].startsWith(begin)).toBe(true);
    expect(decodeURIComponent(eerste[0])).toContain(LINK);
    await page.click(id);
    expect(await page.evaluate(() => __geopend.length)).toBe(2);
    expect(await page.evaluate(() => __calls.filter(c => c.action === 'link_create').length)).toBe(1);
    await expect(page.locator('.share-menu')).toHaveCount(0);
  });
}

test('is er al een link, dan opent WhatsApp in één tik zonder een nieuwe te maken', async ({ page }) => {
  await open(page, { status: { token: 'oud1234567', views: 3 } });
  await expect(page.locator('#pdfLink')).toContainText('Deellink: 3 keer geopend');
  await page.click('#waShare');
  expect(decodeURIComponent(await page.evaluate(() => __geopend[0]))).toContain('/#/deel/oud1234567');
  expect(await page.evaluate(() => __calls.some(c => c.action === 'link_create'))).toBe(false);
  await expect(page.locator('.share-menu')).toHaveCount(0);
});

test('geen link te maken (geen internet): WhatsApp krijgt gewoon de tekst, Kopieer link zegt wat er mis is', async ({ page }) => {
  await open(page, { linkFout: true });
  await page.click('#copyLink');
  await expect(page.locator('#toast')).toContainText('Geen verbinding');
  await page.click('#waShare');
  await expect(page.locator('#waShare')).toHaveText('Tik nog eens');
  const url = decodeURIComponent(await page.evaluate(() => __geopend[0]));
  expect(url).not.toContain('/#/deel/');
  expect(url).toContain('Gedeeld met Ricetta');
});

test('Kopieer link zet alleen de link op het klembord', async ({ page }) => {
  await open(page);
  await page.click('#copyLink');
  await expect(page.locator('#toast')).toContainText('Link gekopieerd');
  expect(await page.evaluate(() => __klembord)).toBe(LINK);
});

test('Meer: wil de iPhone nog een tik, dan vraagt de knop daarom', async ({ page }) => {
  await open(page, { share: 'geweigerd' });
  await page.click('#sysShare');
  await expect(page.locator('#sysShare')).toHaveText('Tik nog eens');
  await expect(page.locator('.share-menu')).toHaveCount(1);
  await page.evaluate(() => { __share = 'ok'; });
  await page.click('#sysShare');
  await expect.poll(() => page.evaluate(() => __shared.length)).toBe(1);
  await expect(page.locator('.share-menu')).toHaveCount(0);
});

test('zonder deelmenu op het toestel (laptop) heet de knop Kopieer recept', async ({ page }) => {
  await open(page, { share: 'weg' });
  await expect(page.locator('#sysShare')).toHaveText('Kopieer recept');
  await page.click('#sysShare');
  await expect(page.locator('#toast')).toContainText('Recept gekopieerd');
  expect(await page.evaluate(() => __klembord)).toContain(LINK);
});
