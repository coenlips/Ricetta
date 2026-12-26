// Menu: afgevinkte ingrediënten blijven bewaard, per menu en per recept.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { openApp, swipe, hash } = require('./helpers');
const SHOTS = process.env.SHOTS;   // map voor schermafbeeldingen, buiten de repo

const setup = async page => {
  const errors = await openApp(page, { recipes: 4, menu: true });
  await page.evaluate(async () => {
    const r = await DB.get('x0'); r.ingredients = '200 g bloem\nsnuf zout\n# Saus\nsnuf zout\n2 eieren'; await DB.put(r);
    const m = await DB.get('__menu-t'); m.dishes = [{ id: 'x0', course: 'Hoofdgerecht' }, { id: 'x1', course: 'Hoofdgerecht' }]; await DB.put(m);
    await DB.put({ ...m, id: '__menu-u', title: 'Ander menu', dishes: [{ id: 'x0', course: 'Hoofdgerecht' }] });
    await loadRecipes();
  });
  return errors;
};
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(400); };
// De app kijkt 2 s na het openen of het recept in beeld is ('Recept opent niet'). Ga je binnen die tijd weg en precies dan
// weer terug naar hetzelfde recept, dan is dat vals alarm; daarom hier eerst die 2 s afwachten.
const openFromMenu = async (page, id = 'x0', menu = '__menu-t') => {
  if (await page.evaluate(() => location.hash.startsWith('#/r/'))) await page.waitForTimeout(2100);
  await go(page, '#/menus'); await go(page, '#/menu/' + menu);
  await page.click(`a.mm-dish[href="#/r/${id}"]`); await page.waitForSelector('.ingredients li[data-i]'); await page.waitForTimeout(300);
};
const ticked = page => page.$$eval('.ingredients li.done', els => els.map(e => +e.dataset.i));

test('menu: vinkjes blijven staan na weggaan en na opnieuw starten', async ({ page }) => {
  const errors = await setup(page);
  await openFromMenu(page);
  await page.click('.ingredients li[data-i="0"]'); await page.click('.ingredients li[data-i="3"]');   // het tweede zout
  expect(await ticked(page)).toEqual([0, 3]);
  await openFromMenu(page, 'x1'); expect(await ticked(page)).toEqual([]);
  await openFromMenu(page); expect(await ticked(page)).toEqual([0, 3]);
  await page.goto('/'); await page.waitForSelector('#cards li');
  await openFromMenu(page); expect(await ticked(page)).toEqual([0, 3]);
  if (SHOTS) { await page.evaluate(() => scrollTo(0, 700)); await page.waitForTimeout(500); }
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'menu-vinkjes.png') });
  // vinkje weghalen wordt ook onthouden
  await page.click('.ingredients li[data-i="0"]');
  await openFromMenu(page); expect(await ticked(page)).toEqual([3]);
  expect(errors).toEqual([]);
});

test('menu: vinkjes gelden alleen in dat menu', async ({ page }) => {
  const errors = await setup(page);
  await openFromMenu(page); await page.click('.ingredients li[data-i="0"]');
  // een ander menu (met maar één gerecht) heeft eigen vinkjes; los geopend onthoudt het recept niets
  await openFromMenu(page, 'x0', '__menu-u'); expect(await ticked(page)).toEqual([]);
  await page.click('.ingredients li[data-i="4"]');
  await openFromMenu(page, 'x0', '__menu-u'); expect(await ticked(page)).toEqual([4]);
  await go(page, '#/'); await go(page, '#/r/x0'); expect(await ticked(page)).toEqual([]);
  await openFromMenu(page); expect(await ticked(page)).toEqual([0]);
  expect(errors).toEqual([]);
});

test('menu: vinkjes volgen het ingrediënt als het recept verandert; kapotte opslag en leegmaken gaan goed', async ({ page }) => {
  const errors = await setup(page);
  await openFromMenu(page); await page.click('.ingredients li[data-i="4"]');
  await page.evaluate(async () => { const r = await DB.get('x0'); r.ingredients = '1 ui\n' + r.ingredients; await DB.put(r); await loadRecipes(); });
  await openFromMenu(page); expect(await ticked(page)).toEqual([5]);
  await page.evaluate(() => DB.clear.call(DB).then(() => localStorage.getItem('recepten-menu-vinkjes'))).then(v => expect(v).toBeNull());
  for (const bad of ['{stuk', '[]', 'null', '{"__menu-t":{"x0":5}}', '{"__menu-t":null}']) {
    expect(await page.evaluate(b => { localStorage.setItem('recepten-menu-vinkjes', b); return MenuTicks.get('__menu-t', 'x0').size; }, bad)).toBe(0);
  }
  await page.evaluate(() => { MenuTicks.set('a', 'r', ['x']); MenuTicks.set('b', 'r', ['x']); MenuTicks.forget('a'); });
  expect(await page.evaluate(() => Object.keys(MenuTicks.read()))).not.toContain('a');
  expect(errors).toEqual([]);
});

test('menu: porties, kookstand, vegen en mandje houden rekening met de vinkjes', async ({ page }) => {
  const errors = await setup(page);
  await openFromMenu(page); await page.click('.ingredients li[data-i="0"]');
  await page.click('#plus'); expect(await ticked(page)).toEqual([0]);
  await page.click('#copyBtn'); await page.waitForSelector('.shop-row');
  await expect(page.locator('.shop-row[data-k="m0"]')).toHaveAttribute('aria-checked', 'false');
  await page.click('.sheet-backdrop [data-close]'); await page.waitForTimeout(500);
  await page.locator('[data-cook]:visible').first().click(); await page.waitForTimeout(500);
  expect(await ticked(page)).toEqual([0]);
  await page.click('.ingredients li[data-i="4"]');
  await page.evaluate(() => setCookMode(false)); await page.waitForTimeout(300);
  await swipe(page, -150); await page.waitForTimeout(700);
  expect(await hash(page)).toBe('#/r/x1'); expect(await ticked(page)).toEqual([]);
  await swipe(page, 150); await page.waitForTimeout(700);
  expect(await ticked(page)).toEqual([0, 4]);
  expect(errors).toEqual([]);
});

test('menu: een gekoppeld onderdeel van een gerecht onthoudt zijn vinkjes ook', async ({ page }) => {
  const errors = await setup(page);
  await page.evaluate(async () => { const r = await DB.get('x0'); r.links = [{ id: 'x2', kind: 'part' }]; await DB.put(r); await loadRecipes(); });
  const openPart = async () => {
    await openFromMenu(page);
    await page.evaluate(() => goRecipe('x2', 'x0')); await page.waitForSelector('.ingredients li[data-i]'); await page.waitForTimeout(400);
  };
  await openPart(); await page.click('.ingredients li[data-i] >> nth=1');
  const before = await ticked(page); expect(before).toHaveLength(1);
  await openPart(); expect(await ticked(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('menu: verwijderen via de knop en uitloggen wissen de vinkjes', async ({ page }) => {
  const errors = await setup(page);
  const stored = () => page.evaluate(() => localStorage.getItem('recepten-menu-vinkjes'));
  await openFromMenu(page); await page.click('.ingredients li[data-i="0"]');
  await openFromMenu(page, 'x0', '__menu-u'); await page.click('.ingredients li[data-i="4"]');
  await page.waitForTimeout(2100);
  page.on('dialog', d => d.accept());
  await go(page, '#/menu/__menu-u/bewerk'); await page.click('#msDel'); await page.waitForTimeout(500);
  expect(Object.keys(JSON.parse(await stored()))).toEqual(['__menu-t']);
  await page.evaluate(() => Sync.signOut({ force: true }));
  expect(await stored()).toBeNull();
  expect(errors).toEqual([]);
});

test('menu: na herladen op de receptpagina hoort het recept nog bij het menu en blijven vinkjes bewaard', async ({ page }) => {
  const errors = await setup(page);
  await openFromMenu(page); await page.click('.ingredients li[data-i="0"]');
  await page.reload(); await page.waitForSelector('.ingredients li[data-i]');
  await expect(page.locator('.mr-bar')).toHaveCount(1);
  expect(await ticked(page)).toEqual([0]);
  await page.click('.ingredients li[data-i="1"]');
  await openFromMenu(page); expect(await ticked(page)).toEqual([0, 1]);
  // los geopend: na herladen nog steeds los
  await go(page, '#/'); await go(page, '#/r/x1'); await page.reload(); await page.waitForSelector('.ingredients li[data-i]');
  await expect(page.locator('.mr-bar')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// Bolletje op de foto in de strook met recepten: aantal nog af te vinken, één vinkje, twee vinkjes
const badge = (page, id = 'x0') => page.evaluate(i => {
  const b = document.querySelector(`.mr-card[data-id="${i}"] .mr-badge`);
  return !b ? null : b.classList.contains('ok') ? '✓'.repeat(b.querySelectorAll('svg').length) : b.textContent;
}, id);

test('menu: bolletje telt af, dan één vinkje en na alle kookstappen twee; blijft bewaard', async ({ page }) => {
  const errors = await setup(page);
  await page.evaluate(async () => { const r = await DB.get('x0'); r.ingredients += '\n@ vergiet'; r.steps = '# Begin\nKook water.\nRoer.\nRoer.'; await DB.put(r); await loadRecipes(); });
  await openFromMenu(page);
  const other = await badge(page, 'x1');
  expect(await badge(page)).toBe('4');   // kopjes en benodigdheden tellen niet mee
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'bolletje-aantal.png') });
  await page.click('.ingredients li[data-i="0"]'); expect(await badge(page)).toBe('3');
  await page.click('.ingredients li[data-i="0"]'); expect(await badge(page)).toBe('4');
  for (const i of [0, 1, 3, 4]) await page.click(`.ingredients li[data-i="${i}"]`);
  expect(await badge(page)).toBe('✓');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'bolletje-een-vinkje.png') });
  expect(await badge(page, 'x1')).toBe(other);
  // kookstand: tot en met de laatste stap
  await page.locator('[data-cook]:visible').first().click(); await page.waitForTimeout(400);
  await page.click('#cookSwitch [data-tab="steps"]');
  await page.click('.steps li[data-s="3"]'); expect(await badge(page)).toBe('✓');
  await openFromMenu(page); expect(await badge(page)).toBe('✓');
  await expect(page.locator('.steps li.current')).toHaveAttribute('data-s', '3');   // verder waar je was
  await page.evaluate(() => { setCookMode(true); showCookTab('steps'); });
  await page.click('.steps li[data-s="3"]'); expect(await badge(page)).toBe('✓✓');
  await page.waitForTimeout(600);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'bolletje-twee-vinkjes.png') });
  await page.evaluate(() => setCookMode(false));
  await openFromMenu(page, 'x1'); expect(await badge(page)).toBe('✓✓');
  // opnieuw beginnen bij de eerste stap
  await openFromMenu(page); await page.evaluate(() => { setCookMode(true); showCookTab('steps'); });
  await page.click('.steps li[data-s="1"]'); expect(await badge(page)).toBe('✓');
  await page.evaluate(() => DB.clear());
  expect(await page.evaluate(() => localStorage.getItem('recepten-menu-stappen'))).toBeNull();
  expect(errors).toEqual([]);
});

// Porties wijzigen tekent de pagina opnieuw; het bolletje in de strook moet dan de actuele stand houden
test('menu: bolletje blijft kloppen als je het aantal porties wijzigt', async ({ page }) => {
  const errors = await setup(page);
  await openFromMenu(page);
  await page.click('.ingredients li[data-i="0"]'); expect(await badge(page)).toBe('3');
  await page.click('#plus'); expect(await ticked(page)).toEqual([0]);
  expect(await badge(page)).toBe('3');
  for (const i of [1, 3, 4]) await page.click(`.ingredients li[data-i="${i}"]`);
  await page.click('#minus'); expect(await badge(page)).toBe('✓');
  expect(errors).toEqual([]);
});

test('menupagina: bij elk gerecht hetzelfde bolletje, per menu', async ({ page }) => {
  const errors = await setup(page);
  await page.evaluate(async () => {
    const r = await DB.get('x0'); r.steps = 'Kook water.\nRoer.'; await DB.put(r);
    const m = await DB.get('__menu-t'); m.dishes.push({ item: 'los1', course: 'Hoofdgerecht', title: 'Kaasplank' }); await DB.put(m); await loadRecipes();
  });
  const onPage = () => page.evaluate(() => { const b = document.querySelector('a.mm-dish[href="#/r/x0"] .ph .mr-badge'); return !b ? null : b.classList.contains('ok') ? '✓'.repeat(b.querySelectorAll('svg').length) : b.textContent; });
  const openMenu = async (menu = '__menu-t') => { await page.waitForTimeout(2100); await go(page, '#/menus'); await go(page, '#/menu/' + menu); };
  await openMenu(); expect(await onPage()).toBe('4');
  await expect(page.locator('.mm-free .mr-badge')).toHaveCount(0);   // alleen een afbeelding: niets af te vinken
  await openFromMenu(page); await page.click('.ingredients li[data-i="0"]');
  await openMenu(); expect(await onPage()).toBe('3');
  await openFromMenu(page); for (const i of [1, 3, 4]) await page.click(`.ingredients li[data-i="${i}"]`);
  await openMenu(); expect(await onPage()).toBe('✓');
  await openFromMenu(page); await page.evaluate(() => { setCookMode(true); showCookTab('steps'); });
  await page.click('.steps li[data-s="1"]'); await page.click('.steps li[data-s="1"]'); await page.evaluate(() => setCookMode(false));
  await openMenu(); expect(await onPage()).toBe('✓✓');
  await openMenu('__menu-u'); expect(await onPage()).toBe('4');   // een ander menu telt apart
  expect(errors).toEqual([]);
});
