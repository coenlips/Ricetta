// Pushmeldingen: schakelaar in de instellingen meldt dit toestel aan bij de server (die hier wordt nagebootst).
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

test('melding bij nieuwe boodschappen: aanzetten meldt het toestel aan, uitzetten meldt het af', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => {
    window.__calls = [];
    const st = Sync.status; Sync.status = () => ({ ...st(), state: 'on', user: { id: 1, name: 'Test' } });
    Object.defineProperty(window, 'Notification', { value: { permission: 'default', requestPermission: async () => { window.Notification.permission = 'granted'; return 'granted'; } }, configurable: true });
    const fakeSub = { endpoint: 'https://push.example/abc', toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'x', auth: 'y' } }), unsubscribe: async () => { window.__calls.push(['unsubscribe']); return true; } };
    let current = null;
    Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve({ pushManager: {
      getSubscription: async () => current, subscribe: async o => { window.__calls.push(['subscribe', o.userVisibleOnly, o.applicationServerKey.length]); return current = fakeSub; } } }),
      addEventListener() {}, register: async () => ({}) }, configurable: true });
    Sync.call = async (action, body) => { window.__calls.push([action, body && body.kinds]); return action === 'push_key' ? { key: 'BA' + 'A'.repeat(85) } : { ok: true }; };
    location.hash = '#/settings/meldingen';
  });
  await page.waitForSelector('.push-toggle[data-kind=shop]', { state: 'attached' });
  await page.click('.st-row:has(.push-toggle[data-kind=shop])'); await page.waitForTimeout(400);
  expect(await page.isChecked('.push-toggle[data-kind=shop]')).toBe(true);
  let calls = await page.evaluate(() => window.__calls);
  expect(calls).toContainEqual(['subscribe', true, 65]);
  expect(calls).toContainEqual(['push_subscribe', ['shop']]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ricetta-push')).kinds)).toEqual(['shop']);
  await page.click('.st-row:has(.push-toggle[data-kind=shop])'); await page.waitForTimeout(400);
  calls = await page.evaluate(() => window.__calls);
  expect(calls).toContainEqual(['push_subscribe', []]);
  expect(calls).toContainEqual(['unsubscribe']);
  noErrors(errors);
});

test('melding als de wekker afgaat: lopende wekkers gaan naar de server, stoppen haalt ze weg', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => {
    window.__calls = [];
    const st = Sync.status; Sync.status = () => ({ ...st(), state: 'on', user: { id: 1, name: 'Test' } });
    Object.defineProperty(window, 'Notification', { value: { permission: 'granted', requestPermission: async () => 'granted' }, configurable: true });
    const fakeSub = { endpoint: 'https://push.example/abc', toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'x', auth: 'y' } }), unsubscribe: async () => true };
    Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve({ getNotifications: async () => [], pushManager: { getSubscription: async () => fakeSub, subscribe: async () => fakeSub } }),
      addEventListener() {}, register: async () => ({}) }, configurable: true });
    Sync.call = async (action, body) => { window.__calls.push([action, body && (body.timers || body.kinds)]); return action === 'push_key' ? { key: 'BA' + 'A'.repeat(85) } : { ok: true }; };
    location.hash = '#/settings/meldingen';
  });
  await page.waitForSelector('.push-toggle[data-kind=timer]', { state: 'attached' });
  await page.click('.st-row:has(.push-toggle[data-kind=timer])'); await page.waitForTimeout(300);
  await page.evaluate(() => Timers.start(5, 'Pasta')); await page.waitForTimeout(600);
  const sent = await page.evaluate(() => window.__calls.filter(c => c[0] === 'push_timers').at(-1)[1]);
  expect(sent).toHaveLength(1);
  expect(sent[0].label).toBe('Pasta');
  expect(sent[0].at).toBeGreaterThan(Date.now() + 4 * 60000);
  await page.click('.timer [data-act=stop]'); await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__calls.filter(c => c[0] === 'push_timers').at(-1)[1])).toEqual([]);
  noErrors(errors);
});
