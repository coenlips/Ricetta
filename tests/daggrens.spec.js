// De daggrens van de server (429) in de app, met een nagebootste api. Er gaat niets naar een echte server.
const { test, expect } = require('@playwright/test');

const API = '/nep-api/api.php';
const VOL = 'Je hebt vandaag al veel websites opgehaald. Probeer het morgen nog eens, of plak de tekst van het recept.';

test.use({ serviceWorkers: 'block' });

async function open(page, inbox = []) {
  const server = { inbox, calls: [] };
  await page.route('**/nep-api/**', route => {
    const action = new URL(route.request().url()).searchParams.get('action');
    server.calls.push(action);
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (action === 'fetch') return json(429, { error: VOL });
    if (action === 'inbox_list') return json(200, server.inbox);
    if (action === 'inbox_delete') { server.inbox = []; return json(200, { ok: true }); }
    return json(200, action === 'me' ? { user: { id: 1, name: 'Test' } } : { ok: true, recipes: [], items: [], people: [] });
  });
  await page.addInitScript(api => {
    localStorage.setItem('recepten-sync-config-override', JSON.stringify({ api }));
    localStorage.setItem('ricetta-onboarded', '1');
    localStorage.setItem('recepten-sync-session', JSON.stringify({ token: 't', user: { id: 1, name: 'Test' } }));
  }, API);
  await page.goto('/');
  return server;
}

test('Recept toevoegen: de melding van de daggrens staat er netjes, en de link blijft staan', async ({ page }) => {
  await open(page);
  await page.evaluate(() => Importer.openSheet());
  await page.fill('[name=url]', 'https://voorbeeld.nl/soep');
  await page.click('#fetchBtn');
  await expect(page.locator('.add-msg')).toHaveText(VOL);
  await expect(page.locator('[name=url]')).toHaveValue('https://voorbeeld.nl/soep');
  await expect(page.locator('#fetchBtn')).toBeEnabled();
});

test('postvak: bij de daggrens blijft het gedeelde recept bewaard', async ({ page }) => {
  const server = await open(page, [{ id: 7, title: 'Soep', data: { url: 'https://voorbeeld.nl/soep', title: 'Soep' } }]);
  await page.click('#inboxOpen');
  await expect.poll(() => server.calls.includes('fetch')).toBe(true);
  await page.waitForTimeout(800);
  expect(server.inbox, 'het gedeelde recept is uit het postvak gewist, terwijl morgen ophalen wel had gekund').toHaveLength(1);
  await expect(page.locator('body')).not.toContainText('laat automatisch ophalen niet toe');
});

// Uitgebreide controle van het postvak en het melden van mislukte imports
const SOEP = () => [{ id: 7, title: 'Soep', data: { url: 'https://voorbeeld.nl/soep', title: 'Soep' } }];
const RECEPT = { status: 200, url: 'https://voorbeeld.nl/soep', og: {}, title: 'Soep', jsonld: [JSON.stringify({ '@type': 'Recipe', name: 'Tomatensoep', recipeIngredient: ['1 ui'], recipeInstructions: 'Kook.' })] };
// Vervangt alleen het antwoord op 'fetch'; de rest doet de nagebootste server van open()
const fetchGives = (page, handler) => page.route('**/nep-api/**action=fetch**', handler);
const reply = (status, body) => route => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

test('postvak: bij de daggrens de melding van de server, geen import_fail, en later alsnog op te halen', async ({ page }) => {
  const server = await open(page, SOEP());
  await page.dblclick('#inboxOpen');
  await expect(page.locator('.add-msg')).toHaveText(VOL);
  await expect(page.locator('[name=url]')).toHaveValue('https://voorbeeld.nl/soep');
  await expect(page.locator('#inboxOpen')).toBeEnabled();
  await expect(page.locator('#inboxOpen')).toHaveText('Bekijken');
  await page.waitForTimeout(500);
  expect(server.calls).not.toContain('import_fail');
  expect(server.calls).not.toContain('inbox_delete');
  await page.evaluate(() => document.querySelector('.sheet-backdrop, .add-sheet [data-close], [data-close]')?.click());
  // De volgende dag
  await fetchGives(page, reply(200, RECEPT));
  await page.click('#inboxOpen');
  await expect(page).toHaveURL(/#\/new/);
  expect(server.inbox, 'pas na Bewaar uit het postvak').toHaveLength(1);
});

for (const [name, handler] of [
  ['geen verbinding', route => route.abort('internetdisconnected')],
  ['502', reply(502, { error: 'bad gateway' })],
  ['geblokkeerde site', reply(200, { blocked: true, status: 403 })],
]) test(`postvak: ${name} werkt als voorheen (plakscherm, import_fail, uit het postvak)`, async ({ page }) => {
  const server = await open(page, SOEP());
  await expect(page.locator('#inboxOpen')).toBeVisible();
  await fetchGives(page, handler);
  await page.click('#inboxOpen');
  await expect(page.locator('.add-msg')).toContainText('laat automatisch ophalen niet toe');
  await expect(page.locator('[name=url]')).toHaveValue('https://voorbeeld.nl/soep');
  await expect.poll(() => server.calls.includes('import_fail') && server.calls.includes('inbox_delete')).toBe(true);
});

test('Recept toevoegen: bij de daggrens geen import_fail, bij een storing wel', async ({ page }) => {
  const server = await open(page);
  await page.evaluate(() => Importer.openSheet());
  await page.fill('[name=url]', 'https://voorbeeld.nl/soep');
  await page.click('#fetchBtn');
  await expect(page.locator('.add-msg')).toHaveText(VOL);
  await page.waitForTimeout(500);
  expect(server.calls).not.toContain('import_fail');
  await fetchGives(page, reply(502, { error: 'bad gateway' }));
  await page.click('#fetchBtn');
  await expect.poll(() => server.calls.includes('import_fail')).toBe(true);
});

// De melding blijft staan (geen toast die verdwijnt) en past in het venster; er is een plakveld, want de melding noemt dat
for (const [width, height] of [[320, 568], [375, 667], [390, 844]]) test(`postvak: de melding van de daggrens is helemaal leesbaar op ${width} breed`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await open(page, SOEP());
  await page.click('#inboxOpen');
  const msg = page.locator('.add-msg');
  await expect(msg).toHaveText(VOL);
  await page.waitForTimeout(3000);
  await expect(msg).toBeInViewport({ ratio: 1 });
  expect(await msg.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('melding.png') });
});

// Het venster hoort bij het bericht in het postvak: na Bewaar is het postvak leeg, langs beide wegen, en niet eerder
for (const [way, finish] of [
  ['tekst plakken', async page => {
    await page.fill('#pasteText', 'Testsoep\n\nIngrediënten\n1 ui\n\nBereiding\nKook 20 minuten.');
    await page.click('#textBtn');
  }],
  ['Toevoegen als de server weer werkt', async page => {
    await fetchGives(page, reply(200, RECEPT));
    await page.click('#fetchBtn');
  }],
]) test(`postvak: na de daggrens ${way} en bewaren haalt het uit het postvak`, async ({ page }) => {
  const server = await open(page, SOEP());
  await page.click('#inboxOpen');
  await expect(page.locator('.add-msg')).toHaveText(VOL);
  await finish(page);
  await expect(page.locator('#saveBtn')).toBeVisible();
  expect(server.inbox, 'al uit het postvak voordat er bewaard is').toHaveLength(1);
  await page.click('#saveBtn');
  await expect(page).toHaveURL(/#\/r\//);
  await expect.poll(() => server.inbox.length, { message: 'bewaard, maar het bericht staat nog in het postvak' }).toBe(0);
  expect(server.calls).not.toContain('import_fail');
});
