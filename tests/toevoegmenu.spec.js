// Het venster Recept toevoegen: één knop naast het adresveld, daaronder een rij knoppen zoals in het deelmenu.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

async function open(page) {
  const errors = await openApp(page, { recipes: 1 });
  await page.click('#addBtn');
  await expect(page.locator('.sheet-backdrop.open .add-sheet')).toBeVisible();
  await page.waitForTimeout(300);
  return errors;
}
const opacity = page => page.locator('#fetchBtn').evaluate(b => +getComputedStyle(b).opacity);

test('Toevoegen is altijd vol rood; leeg tikken zet alleen de cursor in het veld', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#fetchBtn')).toHaveText('Toevoegen');
  await expect(page.locator('.add-sheet [name=url]')).toHaveAttribute('placeholder', 'https://');
  expect(await opacity(page)).toBe(1);
  await page.click('#fetchBtn');
  await expect(page.locator('.add-sheet [name=url]')).toBeFocused();
  await expect(page.locator('#addMsg')).toBeHidden();
  await page.fill('.add-sheet [name=url]', 'https://voorbeeld.nl/recept');
  expect(await opacity(page)).toBe(1);
  await page.fill('.add-sheet [name=url]', '');
  expect(await opacity(page)).toBe(1);
  noErrors(errors);
});

test('knoppen staan links, met rechts plaats voor meer knoppen', async ({ page }) => {
  await open(page);
  await expect(page.locator('#addOpts .share-lb')).toHaveText(['Afbeelding', 'Tekst', 'Leeg recept']);
  const { left, right, laatste, breed } = await page.evaluate(() => {
    const o = document.querySelector('#addOpts').getBoundingClientRect(), b = [...document.querySelectorAll('#addOpts .share-opt')].map(x => x.getBoundingClientRect());
    return { left: b[0].left - o.left, right: o.right, laatste: b.at(-1).right, breed: b[0].width };
  });
  expect(left).toBeLessThan(2);
  expect(right - laatste).toBeGreaterThanOrEqual(breed);
});

test('Tekst opent en sluit het tekstvak, en de tekst blijft staan', async ({ page }) => {
  await open(page);
  await expect(page.locator('#partText')).toBeHidden();
  await page.click('#showText');
  await expect(page.locator('#pasteText')).toBeFocused();
  await expect(page.locator('#showText')).toHaveAttribute('aria-expanded', 'true');
  await page.fill('#pasteText', 'Pasta');
  await page.click('#showText');
  await expect(page.locator('#partText')).toBeHidden();
  await page.click('#showText');
  await expect(page.locator('#pasteText')).toHaveValue('Pasta');
});

test('sluiten: omlaag trekken, en Leeg recept gaat naar het invulscherm', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const el = document.querySelector('.add-sheet h3');
    const t = y => new Touch({ identifier: 1, target: el, clientX: 150, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(300)], bubbles: true, cancelable: true }));
    for (const y of [340, 420, 520]) el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(y)], bubbles: true, cancelable: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true }));
  });
  await expect(page.locator('.add-sheet')).toHaveCount(0);
  await page.click('#addBtn');
  await page.waitForTimeout(600);   // een tik binnen een halve seconde telt niet (dubbel tikken op de plusknop)
  await page.click('#manualBtn');
  await expect(page).toHaveURL(/#\/new$/);
  await expect(page.locator('.add-sheet')).toHaveCount(0);
});

test('een adres zonder https:// mag ook met de knop Toevoegen', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { window.__acties = []; Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: true } }); Sync.call = async (a, b) => { __acties.push([a, b?.url]); throw new Error('Geen verbinding'); }; });
  await page.fill('.add-sheet [name=url]', 'voorbeeld.nl/recept');
  await page.click('#fetchBtn');
  await expect(page.locator('#addMsg')).toContainText('Geen verbinding');
  expect((await page.evaluate(() => __acties)).some(([, url]) => url === 'https://voorbeeld.nl/recept')).toBe(true);
});

test('op een iPhone van 360 en 375 breed lopen de woorden onder de knoppen niet in elkaar', async ({ page }) => {
  await open(page);
  for (const width of [360, 375]) {
    await page.setViewportSize({ width, height: 667 });
    // de echte breedte van de woorden, niet die van het vakje eromheen
    const ruimte = await page.evaluate(() => {
      const w = [...document.querySelectorAll('#addOpts .share-lb')].map(l => {
        const r = document.createRange(); r.selectNodeContents(l);
        const a = [...r.getClientRects()];
        return { l: Math.min(...a.map(x => x.left)), r: Math.max(...a.map(x => x.right)) };
      });
      return w.slice(1).map((x, i) => x.l - w[i].r);
    });
    expect.soft(Math.min(...ruimte), `ruimte tussen de woorden bij ${width} px`).toBeGreaterThanOrEqual(4);
  }
});

test('dubbel tikken op de plusknop opent niet per ongeluk een leeg recept', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  const b = await page.locator('#addBtn').boundingBox();
  const x = b.x + b.width * 0.25, y = b.y + b.height * 0.75;   // linksonder op de knop
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(300);
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => location.hash)).not.toBe('#/new');
});

test('zonder internet meldt Toevoegen dat, en er wordt niets opgehaald', async ({ page, context }) => {
  const errors = await open(page);
  await context.setOffline(true);
  await page.fill('.add-sheet [name=url]', 'voorbeeld.nl/recept');
  await page.press('.add-sheet [name=url]', 'Enter');
  await expect(page.locator('#addMsg')).toContainText('Geen internet');
  await expect(page.locator('#fetchBtn')).toHaveText('Toevoegen');
  await expect(page.locator('#fetchBtn')).toBeEnabled();
  await context.setOffline(false);
  noErrors(errors);
});

test('vanuit het postvak: link ingevuld, melding zichtbaar en het tekstvak open', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await page.evaluate(() => Importer.openSheet({ url: 'https://voorbeeld.nl/recept', message: 'Plak de tekst hier.' }));
  await expect(page.locator('.add-sheet [name=url]')).toHaveValue('https://voorbeeld.nl/recept');
  await expect(page.locator('#addMsg')).toHaveText('Plak de tekst hier.');
  await expect(page.locator('#partText')).toBeVisible();
  await expect(page.locator('#showText')).toHaveAttribute('aria-expanded', 'true');
  expect(await opacity(page)).toBe(1);
  noErrors(errors);
});

test('Afbeelding: kies daarna Kies foto of Plak; er staat maar één deel tegelijk open', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#partShot')).toBeHidden();
  await page.click('#showShot');
  await expect(page.locator('#partShot .btn')).toHaveText(['Kies foto', 'Plak']);
  await expect(page.locator('#shotPaste')).toBeInViewport({ ratio: 1 });
  const kiezer = page.waitForEvent('filechooser');
  await page.click('#shotPick');
  expect((await kiezer).isMultiple()).toBe(true);
  await page.click('#showText');
  await expect(page.locator('#partShot')).toBeHidden();
  await expect(page.locator('#showShot')).toHaveAttribute('aria-expanded', 'false');
  await page.click('#showShot');
  await expect(page.locator('#partText')).toBeHidden();
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { read: async () => [] } }));
  await page.click('#shotPaste');
  await expect(page.locator('#addMsg')).toContainText('geen screenshot op het klembord');
  await page.click('#showShot');
  await expect(page.locator('#partShot')).toBeHidden();
  noErrors(errors);
});

// iPhone, app op het beginscherm: met het toetsenbord open schuift iOS alles wat vaststaat omhoog, tot de onderkant op het
// toetsenbord ligt. Achter het doorzichtige toetsenbord kwam dan de receptenlijst tevoorschijn.
test('toetsenbord open: onder het venster is de receptenlijst niet te zien en niet aan te tikken', async ({ page }) => {
  await page.addInitScript(() => {
    const fake = Object.assign(new EventTarget(), { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: fake, configurable: true });
  });
  const errors = await openApp(page, { recipes: 8 });
  await page.click('#addBtn');
  await page.waitForTimeout(600);
  await page.click('#showText');
  const onder = () => page.evaluate(() => {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight - 40);
    return { inVenster: !!el.closest('.sheet-backdrop'), kleur: getComputedStyle(el).backgroundImage, venster: getComputedStyle(document.querySelector('.sheet')).backgroundColor };
  });
  const toetsenbord = open => page.evaluate(open => {
    const kb = open ? 380 : 0;
    document.querySelector('.sheet-backdrop').style.cssText = open ? `top:-${kb}px;bottom:${kb}px` : '';
    Object.assign(visualViewport, { height: innerHeight - kb, offsetTop: kb });
    visualViewport.dispatchEvent(new Event('resize'));
  }, open);
  await toetsenbord(true);
  await page.waitForTimeout(300);
  const o = await onder();
  expect(o.inVenster).toBe(true);
  expect(o.kleur).toContain(o.venster);
  await page.mouse.click(190, page.viewportSize().height - 40);
  await expect(page.locator('.sheet-backdrop.open')).toHaveCount(1);   // een tik daar sluit het venster niet
  await toetsenbord(false);
  await expect(page.locator('.sheet-under')).toHaveCount(0);
  noErrors(errors);
});
