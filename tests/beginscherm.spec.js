// "Zet op beginscherm": de deelknop zit per versie van Safari ergens anders. Legt de stappen vast op de drie plekken:
// de kaart op het inlogscherm, de eerste stap van de rondleiding en Instellingen → App → Op je beginscherm.
const { test, expect } = require('@playwright/test');

// Het iOS-nummer staat sinds iOS 26 stil in de user agent (18_x): alleen Version/NN zegt welke Safari het is
const iphone = (version, extra = '') => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${version ? `Version/${version} ` : ''}${extra}Mobile/15E148 Safari/604.1`;
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';

const seen = 'Zie je al staan? Tik daar dan meteen op.';
const kies = 'Kies Zet op beginscherm. Niet te zien? Tik op Meer of scroll omlaag.';
const webapp = 'Laat Open als webapp aan staan en tik op Voeg toe';
const oud = ['Scroll omlaag en kies Zet op beginscherm', 'Tik rechtsboven op Voeg toe'];
const CASES = [
  { name: 'Safari 18', ua: iphone('18.5'), steps: ['Tik in Safari onderin op Deel', ...oud] },
  { name: 'Safari 25', ua: iphone('25.0'), steps: ['Tik in Safari onderin op Deel', ...oud] },
  { name: 'Safari 26', ua: iphone('26.0'), icons: ['dotsH'], steps: [`Tik in Safari rechts naast de adresbalk op en dan op Deel. ${seen}`, kies, webapp] },
  { name: 'Safari 27', ua: iphone('27.0'), icons: ['lines'], steps: [`Tik in Safari links naast de adresbalk op en dan op Deel. ${seen}`, kies, webapp] },
  { name: 'Safari 28', ua: iphone('28.1'), icons: ['lines'], steps: [`Tik in Safari links naast de adresbalk op en dan op Deel. ${seen}`, kies, webapp] },
  { name: 'versie onbekend', ua: iphone(''), icons: ['lines', 'dotsH'], steps: [`Tik in Safari naast de adresbalk op of en dan op Deel. ${seen}`, kies, webapp] },
  { name: 'iPad', ua: IPAD, ipad: true, steps: ['Tik in Safari rechtsboven op Deel', kies, webapp] },
  { name: 'Chrome op iPhone', ua: iphone('', 'CriOS/140.0 '), chrome: true, steps: ['Tik rechtsboven op Deel', kies, 'Tik rechtsboven op Voeg toe'] },
];

const clean = list => list.map(t => t.replace(/\s+/g, ' ').replace(/ ([.?])(?= |$)/g, '$1').trim());

async function open(page, c, api = '') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(({ api, ipad }) => {
    localStorage.setItem('recepten-sync-config-override', JSON.stringify({ api }));
    localStorage.setItem('ricetta-onboarded', '1');
    if (ipad) {   // een iPad meldt zich als Mac met een aanraakscherm
      Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
    }
  }, { api, ipad: !!c.ipad });
  await page.goto('/');
  return errors;
}
const settings = async page => {
  await page.evaluate(() => { location.hash = '#/settings/app/beginscherm'; });
  await expect(page.locator('.howto li').first()).toBeVisible();
};
const onboarding = async page => {
  await page.evaluate(() => openOnboarding({ id: 1, name: 'Test' }, true));
  await expect(page.locator('.ob-steps li').first()).toBeVisible();
};

for (const c of CASES) test.describe(c.name, () => {
  test.use({ userAgent: c.ua });

  test('kaart op het inlogscherm', async ({ page }) => {
    const errors = await open(page, c, '/nep-api/api.php');
    const steps = page.locator('#installCard .install-steps').first();
    await expect(steps).toBeVisible();
    expect(clean(await steps.locator('li').allInnerTexts())).toEqual(c.steps);
    expect(errors).toEqual([]);
  });

  test('rondleiding', async ({ page }) => {
    const errors = await open(page, c);
    await onboarding(page);
    const li = page.locator('.ob-steps li');
    const all = clean(await li.locator('span:not(.n):not(.k)').allInnerTexts());
    expect(all.slice(0, -1)).toEqual(c.steps);
    expect(clean(await li.locator('.n').allInnerTexts())).toEqual(['1', '2', '3', '4']);
    // de juiste knop getekend: ≡ (drie strepen) of ⋯ (drie puntjes) vóór het deelicoon
    const drawn = await li.first().locator('.k').evaluateAll(els => els.map(e => e.innerHTML));
    const want = await page.evaluate(names => names.map(n => { const d = document.createElement('div'); d.innerHTML = OS_ICONS[n]; return d.innerHTML; }), c.icons || []);
    expect(drawn.slice(0, want.length)).toEqual(want);
    expect(errors).toEqual([]);
  });

  test('Instellingen', async ({ page }) => {
    const errors = await open(page, c);
    await settings(page);
    const all = clean(await page.locator('.howto li').allInnerTexts());
    expect(all.slice(-c.steps.length)).toEqual(c.steps);
    // In Safari openen hoort niet bij stappen voor een andere browser
    if (c.chrome) expect(all.join(' | '), 'Instellingen zegt "open in Safari" en beschrijft daarna de knoppen van Chrome').not.toContain('Open deze pagina in Safari');
    expect(errors).toEqual([]);
  });
});

test.describe('Engels', () => {
  test.use({ locale: 'en-US' });
  const EN = {
    '18.5': ['In Safari, tap Share at the bottom', 'Scroll down and choose Add to Home Screen', 'Tap Add at the top right'],
    '26.0': ['In Safari, tap to the right of the address bar and then Share. Do you already see? Then tap that right away.'],
    '27.0': ['In Safari, tap to the left of the address bar and then Share. Do you already see? Then tap that right away.'],
    '': ['In Safari, tap or next to the address bar and then Share. Do you already see? Then tap that right away.'],
  };
  const rest = ["Choose Add to Home Screen. Can't see it? Tap View More or scroll down.", 'Leave Open as Web App on and tap Add'];
  for (const [v, first] of Object.entries(EN)) test.describe(`Safari ${v || 'onbekend'}`, () => {
    test.use({ userAgent: iphone(v) });
    const want = first.length > 1 ? first : [...first, ...rest];
    test('op alle drie de plekken in het Engels', async ({ page }) => {
      await open(page, {}, '/nep-api/api.php');
      const card = page.locator('#installCard .install-steps').first();
      await expect(card).toBeVisible();
      expect(clean(await card.locator('li').allInnerTexts())).toEqual(want);
      await onboarding(page);
      expect(clean(await page.locator('.ob-steps li span:not(.n):not(.k)').allInnerTexts()).slice(0, -1)).toEqual(want);
      await page.context().addInitScript(() => localStorage.setItem('recepten-sync-config-override', '{"api":""}'));
      await page.reload();
      await settings(page);
      expect(clean(await page.locator('.howto li').allInnerTexts()).slice(-want.length)).toEqual(want);
    });
  });
});
