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
    location.hash = '#/settings/koken';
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
