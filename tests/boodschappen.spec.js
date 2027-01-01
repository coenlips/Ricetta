// Boodschappen, plusknoppen en wekker.
const { test, expect } = require('@playwright/test');
const { openApp, scrollTo, noErrors } = require('./helpers');

async function fillShop(page, n = 25) {
  await page.evaluate(() => { location.hash = '#/boodschappen'; });
  await page.waitForSelector('#shopAdd');
  for (let i = 0; i < n; i++) { await page.fill('[name=item]', 'artikel ' + i); await page.press('[name=item]', 'Enter'); }
  await page.waitForTimeout(1300);
  await page.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); });
  await page.waitForTimeout(300);
}

test('invoerveld blijft altijd in beeld en zakt mee als de tabbalk wegschuift', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await fillShop(page);
  const field = () => page.evaluate(() => { const a = document.querySelector('.shop-add input').getBoundingClientRect(); return { top: a.top, bottom: a.bottom, vh: innerHeight }; });
  const before = await field();
  await scrollTo(page, 400);
  const after = await field();
  expect(after.bottom).toBeLessThanOrEqual(after.vh);
  expect(after.top).toBeGreaterThan(before.top);
  await page.locator('.shop-item').nth(5).click(); await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.querySelector('.shop-fix').classList.contains('add-hidden'))).toBe(false);
  noErrors(errors);
});

test('klantkaarten: omlaag trekken klapt ze open en weer dicht', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2, cards: true });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd'); await page.waitForTimeout(400);
  if (await page.getAttribute('#cardToggle', 'aria-expanded') === 'true') { await page.click('#cardToggle'); await page.waitForTimeout(400); }
  const pull = () => page.evaluate(() => { const el = document.querySelector('.shop'); const t = y => new Touch({ identifier: 1, target: el, clientX: 150, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(250)], bubbles: true })); el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(320)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(320)], bubbles: true })); });
  await pull(); await page.waitForTimeout(500);
  expect(await page.getAttribute('#cardToggle', 'aria-expanded')).toBe('true');
  await pull(); await page.waitForTimeout(500);
  expect(await page.getAttribute('#cardToggle', 'aria-expanded')).toBe('false');
  noErrors(errors);
});

test('de ronde plusknoppen van recepten en menu’s zijn even groot en staan op dezelfde plek', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  // als rondje meten (de pil met 'Voeg toe' klapt na 1,5 seconde in)
  const box = async sel => { await page.evaluate(sel => document.querySelector(sel).classList.add('mini'), sel); await page.waitForTimeout(450); return page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }, sel); };
  const a = await box('#addBtn');
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForTimeout(600);
  const b = await box('#addBtn');
  expect(b).toEqual(a);
  noErrors(errors);
});

test('wekker: staat in de kopbalk, scherm knippert als hij afgaat, één tik stopt hem zonder iets te openen', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3 });
  await page.evaluate(() => { Timers.start(0.02, 'A'); Timers.start(5, 'B'); });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.querySelector('.timer-tray').parentElement.classList.contains('topbar'))).toBe(true);
  await page.waitForTimeout(1600);
  expect(await page.evaluate(() => document.body.classList.contains('timer-ringing'))).toBe(true);
  const width = await page.evaluate(() => document.querySelector('.timer').getBoundingClientRect().width);
  expect(width).toBeLessThan(120);
  await page.locator('#cards li a').first().tap(); await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.body.classList.contains('timer-ringing'))).toBe(false);
  expect(await page.evaluate(() => location.hash)).toBe('#/');
  expect(await page.evaluate(() => document.querySelectorAll('.timer').length)).toBe(1);
  noErrors(errors);
});

test('alle hoofdschermen openen zonder fouten', async ({ page }) => {
  const errors = await openApp(page, { recipes: 3, menu: true, cards: true });
  for (const h of ['#/', '#/menus', '#/menu/__menu-t', '#/boodschappen', '#/settings', '#/settings/app', '#/r/x1', '#/edit/x1', '#/new']) {
    await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(500);
    expect(await page.$('.open-error'), 'foutmelding op ' + h).toBeNull();
  }
  noErrors(errors);
});

test('typen in het invoerveld: tabbalk en bovenbalk blijven staan tot je het veld verlaat', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await fillShop(page);
  const hidden = () => page.evaluate(() => document.body.classList.contains('tabs-hidden'));
  await scrollTo(page, 400);
  expect(await hidden()).toBe(true);
  await page.focus('[name=item]'); await page.waitForTimeout(200);
  expect(await hidden()).toBe(false);
  await scrollTo(page, 700);
  expect(await hidden()).toBe(false);
  await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(200);
  await scrollTo(page, 200, 15);   // eerst terug omhoog (balken blijven), dan weer omlaag: nu schuiven ze weg
  await scrollTo(page, 600);
  expect(await hidden()).toBe(true);
  noErrors(errors);
});

test('toetsenbord dat over de pagina schuift (zonder melding van iOS): invoerveld komt erboven', async ({ browser }) => {
  const { devices } = require('@playwright/test');
  const context = await browser.newContext({ ...devices['iPhone 14'] });
  const page = await context.newPage();
  // nagemaakt 'zichtbaar deel' van het scherm, zodat de test het toetsenbord kan laten verschijnen
  await page.addInitScript(() => {
    const fake = { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1, addEventListener() {}, removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { value: fake, configurable: true }); window.__vv = fake;
  });
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  for (const t of ['olijfolie', 'thee']) { await page.fill('[name=item]', t); await page.press('[name=item]', 'Enter'); }
  await page.waitForTimeout(1300);
  await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(1400);
  await page.focus('[name=item]');
  await page.evaluate(() => setTimeout(() => { window.__vv.height = innerHeight - 336; }, 300));
  await page.waitForTimeout(800);
  const bottom = await page.evaluate(() => document.querySelector('.shop-add input').getBoundingClientRect().bottom);
  expect(bottom).toBeLessThanOrEqual(await page.evaluate(() => innerHeight - 336));
  noErrors(errors);
  await context.close();
});

for (const route of [false, true]) test(`toevoegen met het toetsenbord open${route ? ' (supermarktroute aan)' : ''}: veld blijft staan, nieuwe boodschap schuift in beeld`, async ({ browser }) => {
  const { devices } = require('@playwright/test');
  const context = await browser.newContext({ ...devices['iPhone 14'], locale: 'nl-NL' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const fake = { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1, addEventListener() {}, removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { value: fake, configurable: true }); window.__vv = fake;
  });
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  if (route) await page.click('#shopRoute');
  await page.focus('[name=item]');
  await page.evaluate(() => { window.__vv.height = innerHeight - 336; });
  await page.waitForTimeout(1300);
  // vervangen of de focus kwijtraken: dan verschuift de iPhone het hele scherm
  await page.evaluate(() => { window.__f = document.querySelector('[name=item]'); window.__blurs = 0; window.__f.addEventListener('blur', () => window.__blurs++); });
  const add = async t => {
    await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.waitForTimeout(900);
    const r = await page.evaluate(t => {
      const li = [...document.querySelectorAll('.shop-item')].find(x => x.querySelector('.shop-name').textContent.toLowerCase() === t).getBoundingClientRect();
      const f = document.querySelector('[name=item]').getBoundingClientRect();
      return { top: li.top, bottom: li.bottom, bar: document.querySelector('.topbar').getBoundingClientRect().bottom, fTop: f.top, fBottom: f.bottom, kb: innerHeight - 336, y: scrollY,
        same: document.activeElement === window.__f, blurs: window.__blurs, value: window.__f.value };
    }, t);
    expect(r.same).toBe(true); expect(r.blurs).toBe(0); expect(r.value).toBe('');
    expect(r.fBottom).toBeLessThanOrEqual(r.kb);
    expect(r.top).toBeGreaterThanOrEqual(r.bar - 1);
    expect(r.bottom).toBeLessThanOrEqual(r.fTop);
    return r;
  };
  // korte lijst: elke nieuwe boodschap is te zien, en het scherm schuift per keer hooguit een klein stukje
  let y = await page.evaluate(() => scrollY);
  for (let i = 0; i < 12; i++) {
    const r = await add('vreemd ding ' + 'abcdefghijkl'[i]);
    if (i) expect(Math.abs(r.y - y)).toBeLessThan(110);
    y = r.y;
  }
  await add('brood'); await add('kaas');   // met de route aan: bovenaan de lijst
  // al in beeld: niets schuift
  const y1 = await page.evaluate(() => scrollY); await add('kaas');
  expect(Math.abs(await page.evaluate(() => scrollY) - y1)).toBeLessThan(2);
  // het veld bleef al die tijd staan: een lijstje plakken telt toch maar één keer
  const n = await page.locator('.shop-item').count();
  await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'melk\nzeep'); window.__f.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  await page.waitForTimeout(400);
  expect(await page.locator('.shop-item').count()).toBe(n + 2);
  expect(await page.evaluate(() => [...document.querySelectorAll('.shop-item')].find(x => /melk/i.test(x.textContent)).querySelector('.shop-qty b').textContent)).toBe('1');
  noErrors(errors);
  await context.close();
});

test('toevoegen met open klantkaarten: de nieuwe boodschap zit niet achter de kaarten', async ({ browser }) => {
  const { devices } = require('@playwright/test');
  const context = await browser.newContext({ ...devices['iPhone 14'], locale: 'nl-NL' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const fake = { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1, addEventListener() {}, removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { value: fake, configurable: true }); window.__vv = fake;
  });
  const errors = await openApp(page, { recipes: 2, cards: true });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  await page.click('#shopRoute');
  await page.focus('[name=item]');
  await page.evaluate(() => { window.__vv.height = innerHeight - 336; });
  await page.waitForTimeout(1300);
  for (const t of ['melk', 'kaas', 'pasta', 'koffie', 'chips', 'cola', 'zeep', 'appel']) {   // appel komt bovenaan de route
    await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.waitForTimeout(700);
  }
  await page.waitForTimeout(600);
  // op de plek van de naam moet de boodschap zelf liggen, niet de klantkaart of het invoerveld
  expect(await page.evaluate(() => {
    const li = [...document.querySelectorAll('.shop-item')].find(x => /appel/i.test(x.textContent));
    const r = li.querySelector('.shop-name').getBoundingClientRect();
    return li.contains(document.elementFromPoint(r.left + 5, r.top + r.height / 2));
  })).toBe(true);
  noErrors(errors);
  await context.close();
});

test('supermarktroute aan: tikken in het invoerveld laat de lijst staan waar hij stond', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await fillShop(page);
  await page.click('#shopRoute');
  await scrollTo(page, 150);
  await page.focus('[name=item]'); await page.waitForTimeout(1100);
  expect(Math.abs(await page.evaluate(() => scrollY) - 150)).toBeLessThan(3);
  noErrors(errors);
});

test('na inspreken op de plusknop: tabbladen blijven gewoon in beeld', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  // ingesproken tekst staat in het veld, maar het veld heeft geen focus (geen toetsenbord)
  await page.evaluate(() => { const i = document.querySelector('[name=item]'); i.value = 'Rooibos thee'; i.blur(); });
  await page.click('.shop-add .btn.small'); await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.querySelector('.shop-name')?.textContent)).toBe('Rooibos thee');
  expect(await page.evaluate(() => document.body.classList.contains('shop-typing'))).toBe(false);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#tabbar')).visibility)).toBe('visible');
  // wel typen met het toetsenbord en op Enter: het veld blijft actief voor het volgende item
  await page.fill('[name=item]', 'melk'); await page.press('[name=item]', 'Enter'); await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.activeElement?.name)).toBe('item');
  noErrors(errors);
});

test('inspreken: na de plus luistert de microfoon door en komt het volgende item gewoon in het veld', async ({ page }) => {
  // nagemaakte spraakherkenning: de test 'zegt' iets door resultaten te sturen, zoals iOS dat doet (continu, met alles van de sessie)
  await page.addInitScript(() => {
    window.__starts = 0;
    // net als op de iPhone: starten terwijl hij nog loopt of nog afsluit, mislukt
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { if (this.busy) throw new Error('InvalidStateError'); this.busy = true; window.__starts++; window.__rec = this; this.said = []; }
      stop() { setTimeout(() => { this.busy = false; this.onend && this.onend(); }, 120); }
      abort() { this.stop(); }
    };
    window.__say = text => { const r = window.__rec; r.said.push(text);
      const results = r.said.map(t => Object.assign([{ transcript: t }], { isFinal: true }));
      r.onresult({ results }); };
  });
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  await page.locator('.shop-mic:visible').first().click();
  await page.evaluate(() => window.__say('twee pakken melk'));
  expect(await page.inputValue('[name=item]')).toBe('2 pakken melk');
  await page.click('.shop-add .btn.small'); await page.waitForTimeout(400);
  await page.evaluate(() => window.__say('rooibos thee'));
  expect(await page.inputValue('[name=item]')).toBe('Rooibos thee');
  await page.click('.shop-add .btn.small'); await page.waitForTimeout(400);
  const names = await page.evaluate(() => [...document.querySelectorAll('.shop-name')].map(n => n.textContent));
  expect(names).toEqual(expect.arrayContaining(['melk', 'Rooibos thee']));
  expect(await page.evaluate(() => window.__starts)).toBe(1);   // niet steeds opnieuw gestart
  // microfoon uit en meteen weer aan (terwijl hij nog afsluit): daarna wordt er gewoon weer genoteerd
  await page.locator('.shop-mic:visible').first().click(); await page.waitForTimeout(30);
  await page.locator('.shop-mic:visible').first().click(); await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__starts)).toBe(1);   // de opname liep nog: niet opnieuw gestart
  await page.evaluate(() => window.__say('kaas'));
  expect(await page.inputValue('[name=item]')).toBe('Kaas');
  // en ook na een tijdje uit (eerst het veld leeg, anders staat er een kruisje in plaats van de microfoon)
  await page.evaluate(() => { const i = document.querySelector('[name=item]'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.blur(); });
  await page.locator('.shop-mic:visible').first().click(); await page.waitForTimeout(600);
  await page.locator('.shop-mic:visible').first().click(); await page.waitForTimeout(200);
  await page.evaluate(() => window.__say('brood'));
  expect(await page.inputValue('[name=item]')).toBe('Brood');
  // de iPhone beëindigt de opname zelf (bijv. na stilte): weer aanzetten start een verse opname
  await page.evaluate(() => { const i = document.querySelector('[name=item]'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.evaluate(() => { const r = window.__rec; r.busy = false; r.onend && r.onend(); }); await page.waitForTimeout(100);
  await page.locator('.shop-mic:visible').first().click(); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__starts)).toBe(2);
  await page.evaluate(() => window.__say('appels'));
  expect(await page.inputValue('[name=item]')).toBe('Appels');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#tabbar')).visibility)).toBe('visible');
  noErrors(errors);
});

test('bolletje op het app-icoon: aanzetten vraagt toestemming, daarna telt het de open boodschappen', async ({ page }) => {
  await page.addInitScript(() => {
    window.__badge = [];
    navigator.setAppBadge = n => { window.__badge.push(n); return Promise.resolve(); };
    navigator.clearAppBadge = () => { window.__badge.push(0); return Promise.resolve(); };
    window.Notification = { permission: 'default', requestPermission: async () => { window.Notification.permission = 'granted'; return 'granted'; } };
  });
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/settings/meldingen'; }); await page.waitForSelector('#badgeToggle', { state: 'attached' });
  expect(await page.isChecked('#badgeToggle')).toBe(false);   // nog geen toestemming
  await page.locator('.st-row:has(#badgeToggle)').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/badge-instelling.png' });
  await page.click('.st-row:has(#badgeToggle)'); await page.waitForTimeout(300);
  expect(await page.isChecked('#badgeToggle')).toBe(true);
  await fillShop(page, 3);
  const shown = await page.evaluate(() => document.querySelector('.cart-badge').textContent);
  expect(await page.evaluate(() => window.__badge.at(-1))).toBe(Number(shown));
  expect(Number(shown)).toBeGreaterThan(0);
  noErrors(errors);
});

test('een tekstlijstje plakken: elke regel een eigen boodschap, zonder opsommingstekens', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; });
  await page.waitForSelector('#shopAdd');
  const paste = text => page.evaluate(text => {
    const dt = new DataTransfer(); dt.setData('text/plain', text);
    document.querySelector('[name=item]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, text);
  await paste('Boodschappen\n- 2 pakken melk\n• eieren\n☐ brood\n1. 500 g gehakt\n\n[x] kaas');
  await page.waitForTimeout(400);
  const names = await page.evaluate(async () => (await DB.get(Shopping.ID)).items.map(i => i.name));
  for (const n of ['melk', 'eieren', 'brood', 'gehakt', 'kaas']) expect(names.some(x => x.includes(n))).toBe(true);
  expect(names.some(x => /[-•☐\[]/.test(x))).toBe(false);
  expect(names.some(x => /boodschappen/i.test(x))).toBe(false);
  await paste('appels, peren, bananen');
  await page.waitForTimeout(400);
  const names2 = await page.evaluate(async () => (await DB.get(Shopping.ID)).items.map(i => i.name));
  for (const n of ['appels', 'peren', 'bananen']) expect(names2.some(x => x.includes(n))).toBe(true);
  expect(await page.inputValue('[name=item]')).toBe('');
  noErrors(errors);
});

test('lijstje aanpassen: emoji voor samen kiezen, en op een liggende iPhone is Bewaar te bereiken', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  for (const e of ['🏠', '👫', '👨‍👩‍👧', '🧑‍🍳', '❤️', '🎉']) {
    await page.click('#shopLists'); await page.click('.lists-pop [data-act=rename]'); await page.click(`.lf-emos [data-emo="${e}"]`);
    await page.click('.lists-form .btn'); await expect(page.locator('.lt-emo')).toHaveText(e);
  }
  await page.reload(); await page.waitForSelector('#shopAdd'); await expect(page.locator('.lt-emo')).toHaveText('🎉');
  expect(errors).toEqual([]);
});

test('lijstje aanpassen of nieuw lijstje: Annuleer gaat terug naar de lijstjes, niet naar de recepten', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd'); await page.click('#shopLists');
  for (const knop of ['rename', 'new']) {
    await page.click(`.lists-pop [data-act=${knop}]`); await page.fill('.lists-form input', 'Anders'); await page.click('.lf-emos [data-emo="🎉"]');
    await page.locator('.lists-form-acts button', { hasText: 'Annuleer' }).click(); await page.waitForTimeout(200);
    await expect(page.locator('.lists-pop [data-list]')).toHaveCount(1); await expect(page.locator('.lists-pop .lists-form')).toHaveCount(0);
    expect(await page.evaluate(() => location.hash)).toBe('#/boodschappen'); await expect(page.locator('#shopName')).toHaveText('Boodschappen'); await expect(page.locator('.lists-pop')).not.toContainText('Anders');
  }
  expect(errors).toEqual([]);
});

test('meerdere lijstjes: aanmaken, wisselen via het menutje en vegen, kiezen bij toevoegen, standaard maken', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  for (const [i, t] of ['melk', 'brood'].entries()) { await page.fill('[name=item]', t); await page.press('[name=item]', 'Enter'); await expect(page.locator('.shop-item')).toHaveCount(i + 1); }
  await page.evaluate(() => document.activeElement.blur());
  await expect(page.locator('#shopName')).toHaveText('Boodschappen');
  await expect(page.locator('.shop-title-row #shopRoute')).toHaveCount(1);
  await expect(page.locator('#topActions #shopRoute')).toHaveCount(0);
  // Nieuw lijstje via het menutje in de bovenbalk
  await page.click('#shopLists');
  await page.click('.lists-pop [data-act=new]');
  await page.fill('.lists-form input', 'Drogist');
  await page.click('.lf-emos [data-emo="💊"]');
  await page.click('.lf-cols [data-col="aubergine"]');
  await page.evaluate(() => document.activeElement.blur());
  await page.screenshot({ path: 'test-results/lijstjes-nieuw.png' });
  await page.click('.lists-form .btn');
  await expect(page.locator('.lt-emo')).toHaveText('💊');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.shop-list-title')).color)).toBe('rgb(122, 59, 106)');
  await expect(page.locator('#shopName')).toHaveText('Drogist');
  await expect(page.locator('.shop-item')).toHaveCount(0);
  await expect(page.locator('.shop-title-row #shareTop')).toHaveCount(1);   // ook bij een leeg lijstje
  await expect(page.locator('.shop-title-row #shopRoute')).toHaveCount(1);
  // Leeg lijstje: vegen over het lege deel van het scherm werkt ook
  const swipeAt = (dx, y) => page.evaluate(([dx, y]) => {
    const el = document.elementFromPoint(200, y);
    const t = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(250)], changedTouches: [t(250)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(250 + dx)], bubbles: true }));
  }, [dx, y]);
  await swipeAt(150, 420);
  await expect(page.locator('#shopName')).toHaveText('Boodschappen');
  await page.waitForTimeout(300);
  await swipeAt(-150, 420);
  await expect(page.locator('#shopName')).toHaveText('Drogist');
  await page.waitForTimeout(300);
  await page.fill('[name=item]', 'tandpasta'); await page.press('[name=item]', 'Enter');
  await expect(page.locator('.shop-item')).toHaveCount(1);
  await expect(page.locator('.shop-dots i')).toHaveCount(2);
  await page.evaluate(() => document.activeElement.blur());
  await page.screenshot({ path: 'test-results/lijstjes-kop.png', clip: { x: 0, y: 0, width: 390, height: 300 } });
  await page.click('#shopLists'); await page.waitForTimeout(350);
  await page.screenshot({ path: 'test-results/lijstjes-menu.png' });
  // Wisselen in het menutje
  await page.click('.lists-pop [data-list="__shopping"]');
  await expect(page.locator('#shopName')).toHaveText('Boodschappen');
  await expect(page.locator('.shop-item')).toHaveCount(2);
  // Vegen: naar links = volgende lijstje
  const swipeList = dx => page.evaluate(dx => {
    const el = document.querySelector('.shop-list');
    const t = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(250)], changedTouches: [t(250)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(250 + dx)], bubbles: true }));
  }, dx);
  await swipeList(-150);
  await expect(page.locator('#shopName')).toHaveText('Drogist');
  await page.waitForTimeout(300);
  await swipeList(150);
  await expect(page.locator('#shopName')).toHaveText('Boodschappen');
  // Bolletje telt het standaardlijstje
  await expect(page.locator('.cart-badge').first()).toHaveText('2');
  // Toevoegen vanuit een recept: kiezen op welk lijstje
  await page.evaluate(() => { location.hash = '#/r/x0'; }); await page.waitForSelector('#copyBtn');
  await page.click('#copyBtn');
  await expect(page.locator('.shop-target [data-target]')).toHaveCount(2);
  await expect(page.locator('.shop-target .chip.on')).toContainText('Boodschappen');
  await page.click('.shop-target [data-target]:not(.on)');
  await page.screenshot({ path: 'test-results/lijstjes-kiezen.png' });
  await page.click('#shopAdd');
  await page.waitForTimeout(400);
  const counts = await page.evaluate(async () => Object.fromEntries((await DB.all()).filter(r => String(r.id).startsWith('__shopping')).map(r => [r.name || 'std', r.items.length])));
  expect(counts.std).toBe(2);
  expect(counts.Drogist).toBeGreaterThan(1);
  // Standaard maken: Drogist wordt het standaardlijstje (en blijft open)
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopName');
  await page.click('#shopLists'); await page.click('.lists-pop [data-list]:not(.on)');
  await expect(page.locator('#shopName')).toHaveText('Drogist');
  await page.click('#shopLists'); await page.click('.lists-pop [data-act=default]');
  await expect(page.locator('#shopName')).toHaveText('Drogist');
  await expect.poll(() => page.evaluate(async () => (await DB.get('__shopping')).name)).toBe('Drogist');
  await expect(page.locator('.cart-badge').first()).toHaveText(/^[3-9]|\d\d/);
  // Het andere lijstje verwijderen
  await page.click('#shopLists'); await page.click('.lists-pop [data-list]:not(.on)');
  await expect(page.locator('#shopName')).toHaveText('Boodschappen');
  page.once('dialog', d => d.accept());
  await page.click('#shopLists'); await page.click('.lists-pop [data-act=delete]');
  await expect(page.locator('#shopName')).toHaveText('Drogist');
  await expect(page.locator('.shop-dots')).toHaveCount(0);
  noErrors(errors);
});

test('kort lijstje: scrollen laat de balken staan', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  for (const [i, t] of ['melk', 'brood', 'kaas'].entries()) { await page.fill('[name=item]', t); await page.press('[name=item]', 'Enter'); await expect(page.locator('.shop-item')).toHaveCount(i + 1); }
  await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(600);
  // Zoals iOS bij een te hoge pagina: toch een stukje (laten) scrollen
  await page.evaluate(() => { document.body.style.minHeight = (innerHeight + 90) + 'px'; });
  await scrollTo(page, 90);
  expect(await page.evaluate(() => document.body.classList.contains('tabs-hidden'))).toBe(false);
  noErrors(errors);
});

test('wisselen van lijstje: het invoerveld blijft op zijn plek staan', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  await page.evaluate(() => Shopping.createList('Tweede')); await page.evaluate(() => Shopping.switchTo('__shopping'));
  await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('.shop-dots');
  const top = () => page.evaluate(() => Math.round(document.querySelector('.shop-add').getBoundingClientRect().top));
  const start = await top();
  // Tijdens de veegbeweging een paar keer meten
  const seen = await page.evaluate(async () => {
    const el = document.querySelector('.shop-list') || document.querySelector('.shop-left');
    const t = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(250)], changedTouches: [t(250)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(100)], bubbles: true }));
    const out = [];
    for (let k = 0; k < 20; k++) { await new Promise(r => setTimeout(r, 20)); const a = document.querySelector('.shop-add'); if (a) out.push(Math.round(a.getBoundingClientRect().top)); }
    return out;
  });
  await expect(page.locator('#shopName')).toHaveText('Tweede');
  for (const y of seen) expect(Math.abs(y - start)).toBeLessThanOrEqual(1);
  noErrors(errors);
});

test('klantkaarten: dezelfde op elk lijstje, maar elk lijstje onthoudt welke kaart vooraan staat', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2, cards: true });
  await page.evaluate(async () => { const l = await DB.get(Shopping.ID); l.cards.push({ id: 'c2', name: 'Kruidvat', number: '2620000654321' }); await DB.put(l); });
  await page.evaluate(() => Shopping.createList('Drogist')); await page.evaluate(() => Shopping.switchTo('__shopping'));
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  const open = async () => { if (await page.locator('#loyalWrap.closed').count()) { await page.click('#cardToggle'); await page.waitForTimeout(400); } };
  const front = () => page.evaluate(() => { const r = document.querySelector('#cardRail'); const mid = r.scrollLeft + r.clientWidth / 2;
    return [...r.querySelectorAll('[data-card]')].sort((a, b) => Math.abs(a.offsetLeft + a.offsetWidth / 2 - mid) - Math.abs(b.offsetLeft + b.offsetWidth / 2 - mid))[0].dataset.card; });
  const pick = id => page.evaluate(id => { const r = document.querySelector('#cardRail'), c = r.querySelector(`[data-card="${id}"]`); r.scrollLeft = c.offsetLeft - (r.clientWidth - c.offsetWidth) / 2; }, id);
  await open();
  await expect(page.locator('#cardRail [data-card]')).toHaveCount(2);
  await pick('c1'); await page.waitForTimeout(300);
  expect(await front()).toBe('c1');
  // Naar Drogist: dezelfde kaarten; daar Kruidvat vooraan zetten
  await page.click('#shopLists'); await page.click('.lists-pop [data-list]:not(.on)');
  await expect(page.locator('#shopName')).toHaveText('Drogist');
  await open();
  await expect(page.locator('#cardRail [data-card]')).toHaveCount(2);
  await pick('c2'); await page.waitForTimeout(300);
  // Terug: Jumbo staat weer vooraan; en bij Drogist weer Kruidvat
  await page.click('#shopLists'); await page.click('.lists-pop [data-list]:not(.on)');
  await expect(page.locator('#shopName')).toHaveText('Boodschappen');
  await page.waitForTimeout(200);
  expect(await front()).toBe('c1');
  await page.click('#shopLists'); await page.click('.lists-pop [data-list]:not(.on)');
  await expect(page.locator('#shopName')).toHaveText('Drogist');
  await page.waitForTimeout(200);
  expect(await front()).toBe('c2');
  // Kaarten staan maar op één plek
  const where = await page.evaluate(async () => (await DB.all()).filter(r => String(r.id).startsWith('__shopping') && r.cards && r.cards.length).map(r => r.id));
  expect(where).toEqual(['__shopping']);
  noErrors(errors);
});

test('melding staat boven het invoerveld', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  await page.click('#shareTop');   // leeg lijstje: melding
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ toast: document.querySelector('#toast').getBoundingClientRect().bottom, field: document.querySelector('.shop-add input').getBoundingClientRect().top }));
  expect(r.toast).toBeLessThanOrEqual(r.field - 4);
  await page.screenshot({ path: 'test-results/melding-boven-veld.png' });
  noErrors(errors);
});

test('product scannen: naam en plaatje van Open Food Facts op de lijst, twee keer scannen telt op', async ({ page }) => {
  const errors = await openApp(page);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.route('https://world.openfoodfacts.org/**', route => {
    const code = route.request().url().match(/product\/(\d+)/)[1];
    if (code === '8710400000000') return route.fulfill({ json: { status: 0 } });
    if (code === '8711000000001') return route.fulfill({ json: { status: 1, product: { product_name: 'Mango dream', brands: 'CoolBest', quantity: '1 l', categories_tags: ['en:plant-based-foods-and-beverages', 'en:beverages', 'en:fruits-based-foods', 'en:juices'] } } });
    if (code === '8711000000002') return route.fulfill({ json: { status: 1, product: { product_name: 'Duo Hagelslag Mix 600 g', brands: 'Jumbo', quantity: '600 gram', categories_tags: ['en:breakfasts', 'en:sweet-spreads', 'en:chocolate-sprinkles'] } } });
    route.fulfill({ json: { status: 1, product: { product_name_nl: 'Pindakaas', brands: 'Calvé,Unilever', quantity: '350 g', image_front_small_url: 'https://images.openfoodfacts.org/x/front.200.png',
      image_front_url: 'https://images.openfoodfacts.org/x/front.400.png', nutriscore_grade: 'c', nova_group: 3, ingredients_text_nl: 'Pinda\'s 92%, plantaardige olie, suiker, zout', allergens_tags: ['en:peanuts'], traces_tags: ['en:nuts'],
      nutriments: { 'energy-kcal_100g': 633, fat_100g: 50, 'saturated-fat_100g': 9.4, carbohydrates_100g: 11, sugars_100g: 7.5, fiber_100g: 6.1, proteins_100g: 24, salt_100g: 1.1 } } } });
  });
  await page.route('https://images.openfoodfacts.org/**', route => route.fulfill({ body: png, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.evaluate(() => { location.hash = '#/boodschappen'; });
  await page.waitForSelector('#shopScan');
  await page.evaluate(() => { window.__codes = ['8710908000000', '8710908000000', '8710400000000']; Scanner.open = async () => window.__codes.shift(); });
  await page.click('#shopScan');
  await expect(page.locator('.shop-item', { hasText: 'Calvé Pindakaas' })).toBeVisible();
  await expect(page.locator('.shop-item .shop-img')).toHaveCount(1);
  // Plaatje staat op het toestel (data-adres), zodat het niet steeds opnieuw van internet komt
  expect(await page.locator('.shop-item .shop-img').getAttribute('src')).toMatch(/^data:image\/jpeg/);
  await page.click('#shopScan');
  await expect(page.locator('.shop-item', { hasText: 'Calvé Pindakaas' })).toContainText('2');
  await expect(page.locator('.shop-item')).toHaveCount(1);
  // Tekst lijnt gelijk uit bij een plaatje en bij een emoji
  await page.evaluate(async () => { const inp = document.querySelector('[name=item]'); inp.value = 'tomaten'; document.querySelector('#shopAdd').requestSubmit(); });
  await expect(page.locator('.shop-item .shop-emo')).toHaveCount(1);
  const xs = await page.locator('.shop-item .shop-text').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().left)));
  expect(new Set(xs).size).toBe(1);
  await page.screenshot({ path: 'test-results/scan-product.png' });
  // Tik op het plaatje: productinformatie (en het product wordt niet afgevinkt)
  await page.locator('.shop-item .shop-img').click();
  await expect(page.locator('.pi-name')).toHaveText('Pindakaas');
  await expect(page.locator('.pi-sub')).toContainText('Calvé, Unilever · 350 g');
  await expect(page.locator('.pi-ns i.on')).toHaveText('C');
  // de witte achtergrond van de foto is ingebakken in de papierkleur (werkt ook op de iPhone)
  await expect(page.locator('.pi-img.on-paper')).toHaveAttribute('src', /^data:image\/jpeg/);
  // Tweede keer openen: de bewerkte foto staat er meteen, zonder opnieuw te laden
  const loads = [];
  page.on('request', r => { if (r.url().startsWith('https://images.openfoodfacts.org/')) loads.push(r.url()); });
  const baked = await page.locator('.pi-img').getAttribute('src');
  await page.click('.sheet [data-close]');
  await expect(page.locator('#piBody')).toHaveCount(0);
  await page.locator('.shop-item .shop-img').click();
  await expect(page.locator('.pi-img')).toHaveAttribute('src', baked);
  expect(loads).toEqual([]);
  await expect(page.locator('.pi')).toContainText('pinda');
  await expect(page.locator('.pi-al:not(.tr)')).toHaveText('🥜pinda');
  await expect(page.locator('.pi-al.tr')).toHaveText('🌰noten');
  await expect(page.locator('.pi')).toContainText('Kan sporen bevatten van');
  await expect(page.locator('.pi-nut')).toContainText('633 kcal');
  await expect(page.locator('.pi-code svg.barcode')).toHaveCount(1);
  await expect(page.locator('.pi-code span')).toHaveText('8710908000000');
  await page.evaluate(() => { const sh = document.querySelector('.sheet'); sh.scrollTop = sh.scrollHeight; });
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'test-results/scan-product-code.png' });
  await page.evaluate(() => { document.querySelector('.sheet').scrollTop = 0; });
  await page.screenshot({ path: 'test-results/scan-product-info.png' });
  // Naar beneden trekken sluit het venster; een klein stukje veert terug
  await expect(page.locator('.sheet .sheet-grab')).toHaveCount(1);
  const drag = dist => page.evaluate(async dist => {
    const el = document.querySelector('.sheet');
    const t = y => new Touch({ identifier: 1, target: el, clientX: 200, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(300)], bubbles: true, cancelable: true }));
    for (let i = 1; i <= 6; i++) { el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(300 + dist * i / 6)], bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 40)); }
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true, cancelable: true }));
  }, dist);
  await drag(30);
  await page.waitForTimeout(300);
  await expect(page.locator('.sheet .pi')).toBeVisible();
  await page.locator('.sheet [data-close]').click(); await expect(page.locator('.sheet .pi')).toHaveCount(0);
  await page.evaluate(async () => { const l = await DB.get(Shopping.ID); l.cards = [{ id: 'c1', name: 'Jumbo', number: '2620000123456' }]; await DB.put(l); location.hash = '#/menus'; });
  await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/boodschappen'; });
  await page.waitForSelector('#loyalWrap:not(.none)');
  await page.locator('.shop-item .shop-img').click();
  await expect(page.locator('.pi-name')).toHaveText('Pindakaas');
  await page.waitForTimeout(300);
  const cardsOpen = () => page.evaluate(() => !document.querySelector('#loyalWrap')?.classList.contains('closed'));
  const before = await cardsOpen();
  await drag(220);
  await expect(page.locator('.sheet .pi')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(await cardsOpen(), 'klantkaarten klappen niet mee open of dicht').toBe(before);
  await expect(page.locator('.shop-item.done')).toHaveCount(0);
  // Onbekend product: niets erbij, melding
  await page.click('#shopScan');
  await expect(page.locator('.toast')).toContainText('Dit product kennen we niet');
  // Afdeling uit de categorieën van Open Food Facts (sap bij Dranken, niet bij Groente en fruit); inhoud niet dubbel
  await page.evaluate(() => { window.__codes = ['8711000000001', '8711000000002']; });
  await page.click('#shopScan'); await expect(page.locator('.shop-item', { hasText: 'CoolBest Mango dream' })).toBeVisible();
  await page.click('#shopScan'); await expect(page.locator('.shop-item', { hasText: 'Jumbo Duo Hagelslag Mix' })).toBeVisible();
  await expect(page.locator('.shop-item', { hasText: 'Hagelslag' }).locator('.shop-name')).toHaveText('Jumbo Duo Hagelslag Mix');
  await expect(page.locator('.shop-item', { hasText: 'Hagelslag' }).locator('small')).toHaveText('600 gram');
  await page.click('#shopRoute');
  const aisleOf = t => page.locator('.shop-list', { has: page.locator('.shop-item', { hasText: t }) }).evaluate(ul => ul.previousElementSibling.textContent);
  expect(await aisleOf('CoolBest')).toBe('Dranken');
  expect(await aisleOf('Hagelslag')).toBe('Kruiden, bakken en ontbijt');
  // Elke regel heeft een vak voor plaatje of emoji, dus alle tekst begint op dezelfde plek
  await page.evaluate(() => { const inp = document.querySelector('[name=item]'); inp.value = 'jam'; document.querySelector('#shopAdd').requestSubmit(); });
  await expect(page.locator('.shop-item', { hasText: 'jam' })).toBeVisible();
  const xs2 = await page.locator('.shop-item .shop-text').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().left)));
  expect(new Set(xs2).size).toBe(1);
  await page.screenshot({ path: 'test-results/scan-route.png' });
  await page.click('#shopRoute');
  await page.evaluate(() => { window.__codes = ['8710400000000']; });
  await page.click('#shopScan');
  await expect(page.locator('.toast')).toContainText('Dit product kennen we niet');
  await expect(page.locator('.shop-item')).toHaveCount(5);
  noErrors(errors);
});

test('aantallen aanpassen met plus en min', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { location.hash = '#/boodschappen'; });
  await page.waitForSelector('#shopAdd');
  const add = async t => { await page.evaluate(t => { const inp = document.querySelector('[name=item]'); inp.value = t; document.querySelector('#shopAdd').requestSubmit(); }, t); await expect(page.locator('.shop-item', { hasText: t.split(' ').pop() })).toBeVisible(); };
  await add('400 g gehakt'); await add('1 ei'); await add('basilicum');
  const row = t => page.locator('.shop-item', { hasText: t });
  const qty = t => row(t).locator('.shop-qty b');
  await expect(qty('gehakt')).toHaveText('400 g');
  // Plus en min zijn verborgen; een tik op het aantal laat ze zien en verandert niets
  await expect(row('gehakt').locator('[data-q="1"]')).toBeHidden();
  await qty('gehakt').click();
  await expect(row('gehakt').locator('[data-q="1"]')).toBeVisible();
  await expect(qty('gehakt')).toHaveText('400 g');
  await row('gehakt').locator('[data-q="1"]').click(); await expect(qty('gehakt')).toHaveText('450 g');
  await row('gehakt').locator('[data-q="1"]').click(); await expect(qty('gehakt')).toHaveText('500 g');
  await row('gehakt').locator('[data-q="1"]').click(); await expect(qty('gehakt')).toHaveText('600 g');
  await row('gehakt').locator('[data-q="-1"]').click(); await expect(qty('gehakt')).toHaveText('500 g');
  // Eén ei: min haalt hem van de lijst (zie vegen.spec.js); plus maakt er 2 eieren van
  await qty('ei').click(); await expect(qty('ei')).toHaveText('1');
  await row('ei').locator('[data-q="1"]').click();
  await expect(qty('eieren')).toHaveText('2');
  await expect(row('eieren').locator('[data-q="-1"]')).toBeEnabled();
  // Zonder aantal: telt als 1
  await expect(qty('basilicum')).toHaveText('1');
  await qty('basilicum').click(); await row('basilicum').locator('[data-q="1"]').click(); await expect(qty('basilicum')).toHaveText('2');
  await row('basilicum').locator('[data-q="1"]').click(); await expect(qty('basilicum')).toHaveText('3');
  // Tikken op plus of min vinkt niets af
  await expect(page.locator('.shop-item.done')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/plus-min.png' });
  // Afgevinkt: geen knoppen, aantal in de tekst
  await row('gehakt').locator('.shop-name').click();
  await expect(row('gehakt').locator('.shop-qty')).toHaveCount(0, { timeout: 2500 });
  await expect(row('gehakt')).toContainText('500 g gehakt');
  noErrors(errors);
});

test('gescand product: inhoud in het onderschrift; wisselen naar een ander lijstje', async ({ page }) => {
  const errors = await openApp(page);
  await page.route('https://world.openfoodfacts.org/**', route => route.fulfill({ json: { status: 1, product: { product_name: 'Duo Hagelslag Mix 600 g', brands: 'Jumbo', quantity: '600 gram', categories_tags: ['en:breakfasts'] } } }));
  const drog = await page.evaluate(async () => { const l = await Shopping.createList('Drogist', { emoji: '🧴' }); await Shopping.switchTo(Shopping.ID); return l.id; });
  await page.evaluate(() => { location.hash = '#/boodschappen'; });
  await page.waitForSelector('#shopScan');
  await page.evaluate(() => { Scanner.open = async () => '8711000000002'; });
  await page.click('#shopScan');
  const row = page.locator('.shop-item', { hasText: 'Hagelslag' });
  await expect(row.locator('.shop-name')).toHaveText('Jumbo Duo Hagelslag Mix');
  await expect(row.locator('small')).toHaveText('600 gram');
  // Oudere scan met de inhoud nog in de naam: wordt omgezet
  await page.evaluate(async () => { const l = await DB.get(Shopping.ID); l.items.push({ id: 'old1', qty: null, unit: '', name: 'CoolBest Mango dream 1 l', code: '8711000000001', aisle: 'Dranken', checked: false, from: [] }); await DB.put(l); location.hash = '#/menus'; });
  await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#/boodschappen'; });
  await expect(page.locator('.shop-item', { hasText: 'CoolBest' }).locator('.shop-name')).toHaveText('CoolBest Mango dream');
  await expect(page.locator('.shop-item', { hasText: 'CoolBest' }).locator('small')).toHaveText('1 l');
  // Wisselen: rechts van het deel-icoon; op de plek van het vinkvakje kies je het lijstje
  await expect(page.locator('#shareTop + #shopMove')).toHaveCount(1);
  await page.click('#shopMove');
  await expect(page.locator('.shop-item [data-move]')).toHaveCount(2);
  await row.locator('[data-move]').click();
  await page.screenshot({ path: 'test-results/wisselen.png' });
  await page.locator('.lists-pop [data-to]', { hasText: 'Drogist' }).click();
  await expect(page.locator('.shop-item', { hasText: 'Hagelslag' })).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText('staat nu op Drogist');
  const moved = await page.evaluate(async id => (await DB.get(id)).items.map(i => [i.name, i.size, i.code]), drog);
  expect(moved).toEqual([['Jumbo Duo Hagelslag Mix', '600 gram', '8711000000002']]);
  // In de wisselstand vink je niets af
  await page.locator('.shop-item', { hasText: 'CoolBest' }).locator('.shop-name').click();
  await page.waitForTimeout(300);
  await expect(page.locator('.shop-item.done')).toHaveCount(0);
  await page.click('#shopMove');
  await expect(page.locator('.shop-item [data-move]')).toHaveCount(0);
  noErrors(errors);
});

test('scanner: camera blijft even aan, zodat de iPhone niet bij elke scan opnieuw om toestemming vraagt', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => {
    window.__gum = 0;
    navigator.mediaDevices.getUserMedia = async () => { window.__gum++; const c = document.createElement('canvas'); c.width = 64; c.height = 48; c.getContext('2d').fillRect(0, 0, 64, 48); return c.captureStream(5); };
  });
  const scanOnce = async () => {
    const p = page.evaluate(() => Scanner.open({ title: 'Test' }));
    await expect(page.locator('#scanHint')).toHaveText('Houd de streepjescode in het kader');
    await page.click('#scanCancel');
    await p;
  };
  await scanOnce();
  await scanOnce();
  expect(await page.evaluate(() => window.__gum)).toBe(1);
  // Na het vrijgeven (achtergrond of twee minuten niets) start de camera echt opnieuw
  await page.evaluate(() => Scanner.release());
  await scanOnce();
  expect(await page.evaluate(() => window.__gum)).toBe(2);
  noErrors(errors);
});

test('alles afgevinkt: producten springen in de mand, mand rolt weg, stempel Bravo', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  for (const t of ['tomaten', 'kaas', 'brood']) {
    await page.evaluate(t => { const inp = document.querySelector('[name=item]'); inp.value = t; document.querySelector('#shopAdd').requestSubmit(); }, t);
    await expect(page.locator('.shop-item', { hasText: t })).toBeVisible();
  }
  await page.evaluate(() => document.activeElement.blur());
  await page.locator('.shop-item', { hasText: 'tomaten' }).locator('.shop-name').click();
  await page.locator('.shop-item', { hasText: 'kaas' }).locator('.shop-name').click();
  await expect(page.locator('.bravo-fx')).toHaveCount(0);
  await page.locator('.shop-item', { hasText: 'brood' }).locator('.shop-name').click();
  await expect(page.locator('.bravo-fx .bravo-mand')).toHaveCount(1);
  await expect(page.locator('.bravo-fx .bravo-fly')).not.toHaveCount(0);
  await expect(page.locator('.bravo-mand .load > *')).toHaveCount(3, { timeout: 2000 });
  await page.screenshot({ path: 'test-results/bravo-mand.png' });
  await expect(page.locator('.bravo-stamp.go')).toHaveCount(1, { timeout: 2500 });
  await expect(page.locator('.bravo-stamp b')).toHaveText('Bravo!');
  await expect(page.locator('.bravo-stamp span')).toHaveText('Cuciniamo!');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/bravo-stempel.png' });
  await expect(page.locator('.bravo-fx')).toHaveCount(0, { timeout: 4000 });
  noErrors(errors);
});

test('alles afgevinkt met Verminder beweging: alleen de stempel', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  await page.evaluate(() => { const inp = document.querySelector('[name=item]'); inp.value = 'melk'; document.querySelector('#shopAdd').requestSubmit(); });
  await page.evaluate(() => document.activeElement.blur());
  await page.locator('.shop-item', { hasText: 'melk' }).locator('.shop-name').click();
  await expect(page.locator('.bravo-stamp.go')).toHaveCount(1);
  await expect(page.locator('.bravo-fly')).toHaveCount(0);
  noErrors(errors);
});

test('animaties uitzetten in Instellingen › App: geen mand en stempel', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await page.evaluate(() => { location.hash = '#/settings/app'; });
  const sw = page.locator('#animToggle');
  await expect(sw).toBeChecked();
  await page.locator('label', { has: sw }).click();
  await expect(sw).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('ricetta-anim'))).toBe('0');
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  await page.evaluate(() => { const inp = document.querySelector('[name=item]'); inp.value = 'melk'; document.querySelector('#shopAdd').requestSubmit(); });
  await page.evaluate(() => document.activeElement.blur());
  await page.locator('.shop-item', { hasText: 'melk' }).locator('.shop-name').click();
  await page.waitForTimeout(600);
  await expect(page.locator('.bravo-fx')).toHaveCount(0);
  noErrors(errors);
});

test('boodschap toevoegen met Enter (mandje staat rood vooraan in het veld)', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('.shop-add input');
  await page.fill('.shop-add input', 'melk'); await page.press('.shop-add input', 'Enter'); await page.waitForTimeout(300);
  await expect(page.locator('.shop-list')).toContainText('melk');
  const go = await page.evaluate(() => { const g = document.querySelector('.shop-go').getBoundingClientRect(), i = document.querySelector('.shop-add input').getBoundingClientRect(); return g.left - i.left; });
  expect(go).toBeLessThan(20);
  noErrors(errors);
});

test('inspreken: na even stilte wordt het item vanzelf toegevoegd', async ({ page }) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { window.__rec = this; this.said = []; }
      stop() { setTimeout(() => this.onend && this.onend(), 50); }
      abort() { this.stop(); }
    };
    window.__say = text => { const r = window.__rec; r.said.push(text);
      r.onresult({ results: r.said.map(t => Object.assign([{ transcript: t }], { isFinal: true })) }); };
  });
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await page.waitForSelector('#shopAdd');
  await page.locator('.shop-mic:visible').first().click();
  await page.evaluate(() => window.__say('tomaten'));
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => [...document.querySelectorAll('.shop-name')].map(n => n.textContent))).not.toContain('Tomaten');
  await page.waitForTimeout(1100);
  expect(await page.evaluate(() => [...document.querySelectorAll('.shop-name')].map(n => n.textContent))).toContain('Tomaten');
  expect(await page.inputValue('[name=item]')).toBe('');
  await page.evaluate(() => window.__say('kaas'));
  await page.waitForTimeout(1700);
  expect(await page.evaluate(() => [...document.querySelectorAll('.shop-name')].map(n => n.textContent))).toContain('Kaas');
  noErrors(errors);
});

test('"Hele lijst leegmaken" komt onderaan altijd vrij boven het invoerveld, ook bij een kort lijstje', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await fillShop(page, 5);
  // van een lijstje dat net past tot een lijst waarbij de tabbalk wegschuift
  for (let n = 6; n <= 13; n++) {
    await page.fill('[name=item]', 'extra ' + n); await page.press('[name=item]', 'Enter'); await page.waitForTimeout(1200);
    await page.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); }); await page.waitForTimeout(300);
    await scrollTo(page, await page.evaluate(() => document.documentElement.scrollHeight - innerHeight + 30));
    const gap = await page.evaluate(() => document.querySelector('.shop-add input').getBoundingClientRect().top - 5 - document.querySelector('#clearAll').getBoundingClientRect().bottom);
    expect(gap, n + ' boodschappen').toBeGreaterThanOrEqual(8);
  }
  noErrors(errors);
});
