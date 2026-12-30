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
