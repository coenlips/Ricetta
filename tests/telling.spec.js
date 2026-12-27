// Anoniem tellen: zonder account gaat het groepje eigen recepten mee, zonder startrecept en startkookboek.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

// Stuurt het dagelijkse seintje opnieuw en geeft terug wat er naar de server zou gaan
const hello = (page, account = false) => page.evaluate(async account => {
  let sent = null;
  Sync.publicCall = async (action, body) => { sent = { action, body }; return { ok: true }; };
  Sync.status = () => ({ state: account ? 'on' : 'off', user: account ? { id: 1, name: 'Test' } : null });
  localStorage.removeItem('ricetta-hello');
  await sayHello();
  return sent;
}, account);

test('startrecept en startkookboek tellen niet mee, eigen recepten in groepjes', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  expect((await hello(page)).body.own).toBe(0);
  const put = r => page.evaluate(r => DB.put(r), r);
  await put({ id: 's1', title: 'Uit startkookboek', fromStarter: true });
  await put({ id: 's2', title: 'Ragù alla Bolognese' });   // startrecept van vóór het merkje
  await page.evaluate(async () => { const r = (await DB.all()).find(x => x.sample); await DB.put({ ...r, title: 'Andere naam' }); });
  expect((await hello(page)).body.own).toBe(0);
  for (let i = 1; i <= 5; i++) await put({ id: 'e' + i, title: 'Eigen ' + i });
  expect((await hello(page)).body.own).toBe(1);
  await put({ id: 'e6', title: 'Eigen 6' });
  const sent = await hello(page);
  expect(sent.action).toBe('hello');
  expect(Object.keys(sent.body).sort()).toEqual(['account', 'device', 'installed', 'own']);
  expect(sent.body.own).toBe(2);
  expect(errors).toEqual([]);
});

test('met een account gaat het groepje niet mee', async ({ page }) => {
  await openApp(page, { recipes: 3 });
  const sent = await hello(page, true);
  expect(sent.body.account).toBe(true);
  expect(sent.body).not.toHaveProperty('own');
});

test('Gebruik toont de groepjes, en werkt nog met een oudere server', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const draw = own30 => page.evaluate(async own30 => {
    const d = { devices: 20, account: 4, installed: 5 };
    Sync.call = async () => ({ today: d, week: d, month: d, year: d, since: 20261128, activeAccounts30: 4, own30 });
    const box = document.createElement('div');
    document.querySelector('#view').prepend(box);
    await drawUsage(box);
    return [...box.querySelectorAll('#usOwn .us-tile')].map(x => x.querySelector('b').textContent);
  }, own30);
  expect(await draw({ none: 8, few: 4, many: 2, unknown: 2 })).toEqual(['8', '4', '2', '2']);
  expect(await draw(undefined)).toEqual([]);
});

test('seintje zonder internet: geen fout, en later op dezelfde dag alsnog', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  const r = await page.evaluate(async () => {
    await DB.put({ id: 'e1', title: 'Eigen 1' });
    Sync.status = () => ({ state: 'loggedout' });
    localStorage.removeItem('ricetta-hello');
    Sync.publicCall = () => Promise.reject(new Error('offline'));
    await sayHello();
    await new Promise(ok => setTimeout(ok, 50));
    const marker = localStorage.getItem('ricetta-hello'), sent = [];
    Sync.publicCall = async (action, body) => { sent.push(body.own); };
    await sayHello();
    await new Promise(ok => setTimeout(ok, 50));
    await sayHello();   // zelfde dag: niet nog eens
    return { marker, sent };
  });
  expect(r).toEqual({ marker: null, sent: [1] });
  expect(errors).toEqual([]);
});

// iPad staand: vier vakjes naast elkaar in de smalle rechterkolom
for (const lang of ['nl-NL', 'en-GB']) {
  test.describe(`iPad staand ${lang}`, () => {
    test.use({ viewport: { width: 834, height: 1194 }, locale: lang });
    test('tekst van de vakjes eigen recepten blijft binnen het vakje', async ({ page }) => {
      await openApp(page, { recipes: 0 });
      await page.evaluate(() => {
        const d = { devices: 20, account: 4, installed: 5 };
        Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', admin: true }, me: null });
        Sync.call = async action => action === 'stats'
          ? { today: d, week: d, month: d, year: d, since: 20261128, activeAccounts30: 4, own30: { none: 8, few: 4, many: 2, unknown: 2 } }
          : [];
        location.hash = '#/settings/beheer';
      });
      await page.click('[data-f=gebruik] summary');
      await page.waitForSelector('#usOwn .us-tile');
      const over = await page.evaluate(() => [...document.querySelectorAll('#usOwn .us-tile')].flatMap(t => {
        const s = t.querySelector('span'), g = document.createRange();
        g.selectNodeContents(s);
        const px = Math.round(Math.max(...[...g.getClientRects()].map(x => x.right)) - t.getBoundingClientRect().right);
        return px > 0 ? [`${s.textContent} steekt ${px}px uit`] : [];
      }));
      expect(over).toEqual([]);
    });
  });
}

test('ander groepje op dezelfde dag gaat vanzelf opnieuw mee, gelijk groepje niet', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  await hello(page);
  const save = n => page.evaluate(async n => {
    window.__sent = [];
    Sync.publicCall = async (action, body) => { __sent.push(body.own); return { ok: true }; };
    for (let i = 0; i < n; i++) await DB.put({ id: 'z' + i, title: 'Eigen ' + i });
    await loadRecipes();
    await new Promise(r => setTimeout(r, 2200));
    return __sent;
  }, n);
  expect(await save(2)).toEqual([1]);
  expect(await save(3)).toEqual([]);
  expect(await save(8)).toEqual([2]);
});

test('verlopen inlog: recepten van een account gaan niet mee', async ({ page }) => {
  await openApp(page, { recipes: 3 });
  await page.evaluate(() => localStorage.setItem('recepten-sync-owner', '7'));
  const sent = await hello(page);
  expect(sent.body.account).toBe(false);
  expect(sent.body).not.toHaveProperty('own');
});
