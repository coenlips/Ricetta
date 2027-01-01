// Weekplanning: liggende iPhone, vraag om te draaien, iPad-weergaven, dagen en gerechten slepen en het vakje Later.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const DAYS = [['x0'], ['x1'], ['x2', 'x3', 'x4'], ['x5'], ['p'], [], ['x6']];
const setup = async (page, { days = DAYS, later = [], sub = '', start = '2027-01-04', turned = true, size } = {}) => {
  if (turned) await page.addInitScript(() => sessionStorage.setItem('ricetta-draaien', '1'));
  const errors = await openApp(page, { recipes: 9 });
  await page.evaluate(async ({ days, later, start }) => {
    const item = k => k === 'p' ? { dish: '__dish-p', title: 'Pizza' } : { id: k };
    await DB.put({ id: '__dish-p', type: 'dish', title: 'Pizza', photo: '' });
    await DB.put({ id: '__week-a', type: 'week', start, persons: 4, createdAt: 1, later: later.map(item), days: days.map((d, i) => ({ id: 'd' + i, persons: i + 1, dishes: d.map(item) })) });
  }, { days, later, start });
  if (size) await page.setViewportSize(size);
  await page.evaluate(s => { location.hash = '#/menu/__week-a' + s; }, sub);
  await expect(page.locator('.wk [data-day]')).toHaveCount(7); await page.waitForTimeout(300);
  return errors;
};
const LAND = { width: 844, height: 390 };
const state = page => page.evaluate(async () => { const w = await DB.get('__week-a'), k = x => x.id || 'p'; return { ids: w.days.map(d => d.id).join(' '), days: w.days.map(d => d.dishes.map(k).join('+')), persons: w.days.map(d => d.persons), later: (w.later || []).map(k) }; });
// Met een vinger vasthouden en slepen; frac = waar op het doel (0 links/boven, 1 rechts/onder)
const drag = async (page, from, to, { fx = .5, fy = .4, hold = 420 } = {}) => {
  const c = await page.context().newCDPSession(page), a = await from.boundingBox(), send = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const x0 = a.x + Math.min(a.width / 2, 60), y0 = a.y + Math.min(a.height * .4, 60);
  await send('touchStart', x0, y0); await page.waitForTimeout(hold);
  const b = await to.boundingBox(), x1 = b.x + b.width * fx, y1 = b.y + b.height * fy;
  for (let i = 1; i <= 8; i++) { await send('touchMove', x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8); await page.waitForTimeout(12); }
  await page.waitForTimeout(60); await send('touchEnd'); await page.waitForTimeout(120);
};
const day = (page, i) => page.locator(`.wk [data-day="${i}"]`);

test('iPhone rechtop vraagt één keer om te draaien; liggend staan er 5,2 dagen in beeld', async ({ page }) => {
  const errors = await setup(page, { turned: false });
  await expect(page.locator('.wk-turn')).toBeVisible();
  await page.setViewportSize(LAND);
  await expect(page.locator('.wk-turn')).toHaveCount(0);
  await expect(page.locator('.wk-land .wk-card')).toHaveCount(7);
  await expect(page.locator('.topbar')).toBeHidden(); await expect(page.locator('#tabbar')).toBeHidden(); await expect(page.locator('.page-fab')).toHaveCount(0);
  const seen = await page.locator('.wk-card').evaluateAll(l => l.reduce((n, e) => { const r = e.getBoundingClientRect(); return n + Math.max(0, Math.min(r.right, innerWidth) - r.left) / r.width; }, 0));
  expect(seen).toBeGreaterThan(5); expect(seen).toBeLessThan(5.5);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 390, height: 664 });
  await expect(page.locator('.wk-row')).toHaveCount(7); await expect(page.locator('.wk-turn')).toHaveCount(0); await expect(page.locator('#tabbar')).toBeVisible();
  expect(errors).toEqual([]);
});

test('toch staand bekijken: de vraag komt niet terug', async ({ page }) => {
  await setup(page, { turned: false });
  await page.click('.wk-turn button'); await expect(page.locator('.wk-turn')).toHaveCount(0);
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForTimeout(300); await page.evaluate(() => { location.hash = '#/menu/__week-a'; });
  await expect(page.locator('.wk-row')).toHaveCount(7); await page.waitForTimeout(200); await expect(page.locator('.wk-turn')).toHaveCount(0);
});

test('liggend: porties, gerechten kiezen en terug', async ({ page }) => {
  await setup(page, { size: LAND });
  await expect(day(page, 2)).toContainText('en 1 meer'); await expect(day(page, 4)).toContainText('Zonder recept');
  await day(page, 0).locator('[data-min]').click(); await expect(day(page, 0).locator('.stepper')).toContainText('1');   // nooit onder 1
  await day(page, 0).locator('[data-plus]').click(); await day(page, 0).locator('[data-plus]').click();
  await expect.poll(async () => (await state(page)).persons[0]).toBe(3);
  await day(page, 1).locator('[data-pick]').click(); await page.waitForTimeout(450);
  await page.click('.sheet [data-mp="x7"]'); await page.click('.sheet [data-close]:visible');
  await expect(day(page, 1)).toContainText('Recept 07');
  // draaien met een open dagvenster: het venster blijft bij de week horen
  await day(page, 1).locator('[data-pick]').click(); await page.waitForTimeout(450);
  await page.setViewportSize({ width: 390, height: 664 }); await page.waitForTimeout(400);
  await page.click('.sheet [data-mp="x7"]'); await page.click('.sheet [data-close]:visible');
  await expect(day(page, 1)).not.toContainText('Recept 07');
  await page.setViewportSize(LAND); await page.waitForTimeout(300);
  await page.click('.wk-bar [data-back]'); await expect(page).toHaveURL(/#\/menus$/); await expect(page.locator('.topbar')).toBeVisible();
});

test('dag slepen: ertussen schuift op, erop wisselt, ongedaan maken, en vegen sleept niet', async ({ page }) => {
  const errors = await setup(page, { size: LAND });
  await drag(page, day(page, 3), day(page, 1), { fx: .1 });
  await expect.poll(async () => (await state(page)).ids).toBe('d0 d3 d1 d2 d4 d5 d6');
  expect((await state(page)).persons).toEqual([1, 4, 2, 3, 5, 6, 7]);   // porties gaan mee
  await expect(day(page, 1)).toContainText('Recept 05'); await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  await page.click('.toast-act');
  await expect.poll(async () => (await state(page)).ids).toBe('d0 d1 d2 d3 d4 d5 d6');
  await drag(page, day(page, 0), day(page, 2));
  await expect.poll(async () => (await state(page)).ids).toBe('d2 d1 d0 d3 d4 d5 d6');
  await drag(page, day(page, 3), day(page, 0), { hold: 30 });
  expect((await state(page)).ids).toBe('d2 d1 d0 d3 d4 d5 d6');
  await expect(page.locator('.wk-ghost, .wk-line')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('vakje Later: hele dag ernaartoe, terug op een dag door te tikken, en weghalen', async ({ page }) => {
  await setup(page, { size: { width: 834, height: 1194 } });
  await expect(page.locator('.wk-grid .wk-card')).toHaveCount(7);
  await drag(page, day(page, 2), page.locator('.wk-later'));
  await expect.poll(async () => (await state(page)).later).toEqual(['x2', 'x3', 'x4']);
  expect((await state(page)).days[2]).toBe('');
  await page.click('.wk-later [data-item="x3"] [data-take]'); await expect(page.locator('.wk-later .picked')).toHaveCount(1);
  await day(page, 5).locator('[data-pick]').click();
  await expect.poll(async () => await state(page)).toMatchObject({ later: ['x2', 'x4'] }); expect((await state(page)).days[5]).toBe('x3');
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  await page.click('.wk-later [data-item="x4"] [data-lrm]'); await expect.poll(async () => (await state(page)).later).toEqual(['x2']);
  // ook in het dagvenster te kiezen
  await day(page, 5).locator('[data-pick]').click(); await page.waitForTimeout(450); await page.click('.sheet [data-tab=later]'); await page.click('.sheet [data-lt="x2"]');
  await expect.poll(async () => (await state(page)).later).toEqual([]); expect((await state(page)).days[5]).toBe('x3+x2');
  await expect(page.locator('.sheet [data-tab=later]')).toBeHidden();
});

test.describe('iPad liggend', () => {
  test.use({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  test('hele week met strook: recept op een dag, ertussen, en een volle week schuift naar Later', async ({ page }) => {
    const errors = await setup(page, { sub: '/week' });
    await expect(page.locator('.wk-board .wk-card')).toHaveCount(7);
    const item = id => page.locator(`.wk-strip [data-item="${id}"]`);
    await drag(page, item('x0'), day(page, 5));
    await expect.poll(async () => (await state(page)).days[5]).toBe('x0');
    await drag(page, item('x1'), day(page, 2), { fx: .04 });   // alles vol: de laatste dag valt eraf
    await expect.poll(async () => (await state(page)).later).toEqual(['x6']);
    expect((await state(page)).days).toEqual(['x0', 'x1', 'x1', 'x2+x3+x4', 'x5', 'p', 'x0']);
    await expect(page.locator('[data-stab=later] i')).toHaveText(' 1');
    await page.click('.toast-act'); await expect.poll(async () => (await state(page)).later).toEqual([]);
    // al op die dag: niet dubbel
    await drag(page, item('x0'), day(page, 0)); expect((await state(page)).days[0]).toBe('x0');
    // zoeken en tabbladen
    await page.fill('#wkQ', '07'); await expect(page.locator('.wk-sl [data-item]')).toHaveCount(1);
    await page.fill('#wkQ', ''); await page.click('[data-stab=los]'); await expect(page.locator('.wk-sl [data-item]')).toHaveCount(1);
    // recept openen en terug: weer de hele week; daarna terug naar de lijst
    await day(page, 0).locator('[data-pick]').click(); await page.waitForTimeout(450); await page.click('.wk-pick [data-open]'); await expect(page.locator('.detail-title')).toHaveText('Recept 00');
    await page.evaluate(() => document.querySelector('#backBtn').click()); await expect(page.locator('.wk-board')).toHaveCount(1);
    await page.click('.wk-bar [data-back]'); await expect(page.locator('.mm-side')).toBeVisible(); await expect(page.locator('.wk-row')).toHaveCount(7);
    await page.click('.wk-all'); await expect(page.locator('.wk-board')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
  test('met de muis slepen opent geen dagvenster', async ({ page }) => {
    await setup(page, { sub: '/week' });
    const a = await day(page, 0).boundingBox(), b = await day(page, 6).boundingBox();
    await page.mouse.move(a.x + 60, a.y + 100); await page.mouse.down(); await page.mouse.move(b.x + 40, b.y + 100, { steps: 6 }); await page.mouse.move(b.x + b.width / 2, b.y + 100); await page.mouse.up();
    await expect.poll(async () => (await state(page)).ids).toBe('d6 d1 d2 d3 d4 d5 d0');
    await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
    await day(page, 0).locator('[data-pick]').click(); await expect(page.locator('.sheet-backdrop')).toHaveCount(1);   // daarna werkt tikken weer
  });
});

test('boodschappen van de hele week: dagen uitzetten, naam × porties, en de tweede keer niet dubbel', async ({ page }) => {
  const errors = await setup(page, { days: [['x0'], ['p'], ['x1'], [], ['p'], [], []], start: '2030-01-07' });
  const items = () => page.evaluate(async () => (await DB.all()).filter(x => String(x.id).startsWith(Shopping.ID)).flatMap(l => (l.lists ? l.lists.flatMap(q => q.items) : l.items) || []).map(i => ({ name: i.name, qty: i.qty })));
  await page.click('[data-wkshop]');
  await expect(page.locator('.wk-sdays .on')).toHaveCount(4); await expect(page.locator('.wk-sdays button:disabled')).toHaveCount(3);
  await expect(page.locator('.shop-row', { hasText: '2 × Pizza' })).toHaveCount(1); await expect(page.locator('.shop-row', { hasText: '5 × Pizza' })).toHaveCount(1);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/s2-boodschappen.png' });
  await page.click('[data-sday="d2"]'); await expect(page.locator('.shop-group', { hasText: 'Recept 01' })).toHaveCount(0);
  await page.locator('.shop-group', { hasText: '2 × Pizza' }).locator('[data-min]').click();
  await page.locator('#shopAdd').dblclick(); await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  let l = await items(); expect(l.filter(i => /Pizza/.test(i.name)).map(i => i.qty)).toEqual([6]);   // 1 + 5
  const n = l.length;
  // tweede keer: alleen de dag die nog niet op de lijst stond is aan
  await page.click('[data-wkshop]');
  await expect(page.locator('.wk-sdays .on')).toHaveCount(1); await expect(page.locator('.shop-group')).toContainText(['Recept 01']);
  await page.click('[data-sday="d1"]'); await expect(page.locator('.shop-group', { hasText: 'Al op je lijst gezet' }).locator('.shop-row.on')).toHaveCount(0);
  await page.click('.sheet [data-close]:visible'); await expect(page.locator('.sheet-backdrop')).toHaveCount(0); expect((await items()).length).toBe(n);
  // het merkje gaat mee bij verplaatsen
  await drag(page, day(page, 1), day(page, 3)); await page.waitForTimeout(200);
  expect(await page.evaluate(async () => (await DB.get('__week-a')).days[3].dishes[0].shop)).toBe(1);
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await expect(page.locator('.shop-item').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('kookstand per dag, en bovenaan Menu\'s wat we vandaag eten', async ({ page }) => {
  const iso = await (async () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const errors = await setup(page, { start: iso, days: [['x0', 'x1', 'p'], ['p'], [], [], [], [], ['x2']] });
  await expect(day(page, 1).locator('[data-hat]')).toHaveCount(0);   // alleen een naam: geen kookstand
  await day(page, 0).locator('[data-hat]').click();
  await expect(page.locator('body')).toHaveClass(/\bcook\b/); await expect(page.locator('.mr-card')).toHaveCount(2);
  await page.evaluate(() => document.querySelector('#backBtn').click()); await expect(page.locator('body')).not.toHaveClass(/\bcook\b/);
  await page.evaluate(() => document.querySelector('#backBtn').click()); await expect(page.locator('.wk-row')).toHaveCount(7);
  await page.evaluate(() => { location.hash = '#/menus'; });
  await expect(page.locator('.wk-today')).toContainText('Recept 00 + Recept 01 + Pizza'); await expect(page.locator('.wk-today')).toContainText('Morgen: Pizza');
  if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: process.env.SHOTS + '/s2-vandaag.png' }); }
  // Inklappen tot één regel, ook na opnieuw openen; het koksmutsje begint meteen
  await page.click('[data-tfold]'); await expect(page.locator('.wk-today')).toHaveText(/^\s*Vandaag:\s*Recept 00 \+ Recept 01 \+ Pizza\s*$/); await expect(page.locator('.wk-today img')).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/vandaag-dicht.png' });
  await page.reload(); await expect(page.locator('.wk-today.shut')).toBeVisible(); await page.click('[data-tfold]'); await expect(page.locator('.wk-today')).toContainText('Morgen: Pizza'); await page.waitForTimeout(450); await page.click('[data-tfold]');
  await page.waitForTimeout(450); await page.click('.shut [data-tcook]'); await expect(page.locator('body')).toHaveClass(/\bcook\b/);
  // gewoon een recept openen begint niet in de kookstand
  await page.evaluate(() => { location.hash = '#/r/x5'; }); await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(200); await page.evaluate(() => { location.hash = '#/r/x5'; });
  await expect(page.locator('.detail-title')).toHaveText('Recept 05'); await expect(page.locator('body')).not.toHaveClass(/\bcook\b/);
  expect(errors).toEqual([]);
});

const pic = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/s3-${name}.png` }); } };
test('week delen: tekst, WhatsApp, foto en pdf', async ({ page }) => {
  await page.addInitScript(() => { window.clip = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.clip = t; } } }); const make = URL.createObjectURL; URL.createObjectURL = b => { window.lastBlob = b; return make.call(URL, b); }; });
  const errors = await setup(page);
  const open = async () => { await page.click('[data-wkshare]'); await page.waitForTimeout(450); };
  await open(); await expect(page.locator('.share-menu h3')).toHaveText('Week 1 delen'); await pic(page, 'delen');
  const wa = decodeURIComponent(await page.locator('#wsWa').getAttribute('href'));
  expect(wa).toContain('https://wa.me/?text='); expect(wa).toContain('Woensdag 6 januari (3 personen): Recept 02 + Recept 03 + Recept 04'); expect(wa).toContain('Pizza'); expect(wa).not.toContain('Zaterdag');
  await page.click('#wsCopy'); expect(await page.evaluate(() => window.clip)).toContain('week 1 (4 t/m 10 januari)');
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  const bytes = () => page.evaluate(async () => { const b = await window.lastBlob.arrayBuffer(), u = new Uint8Array(b); let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); });
  await open(); await page.click('#wsImg'); await expect(page.locator('#pdfOpen')).toHaveAttribute('download', 'week-1.jpg', { timeout: 15000 });
  const jpg = Buffer.from(await bytes(), 'base64'); expect(jpg.length).toBeGreaterThan(50000); if (process.env.SHOTS) require('fs').writeFileSync(process.env.SHOTS + '/week.jpg', jpg);
  await page.click('.sheet [data-close]:visible'); await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  for (const [knop, n] of [['#wpWeek', 1], ['#wpAll', 8]]) {   // zeven recepten plus de week zelf
    await open(); await page.click('#wsPdf'); await page.click(knop); await expect(page.locator('#pdfOpen')).toHaveAttribute('download', 'week-1.pdf', { timeout: 20000 });
    const pdf = Buffer.from(await bytes(), 'base64').toString('latin1'); expect(pdf.startsWith('%PDF')).toBe(true); expect(+pdf.match(/\/Count (\d+)/)[1]).toBeGreaterThanOrEqual(n); if (n === 1) expect(pdf).toContain('/Count 1 '); expect(pdf).toContain('/URI (');
    await page.click('.sheet [data-close]:visible'); await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('een eerdere week kopiëren: gerechten en porties mee, boodschappenmerkjes niet', async ({ page }) => {
  const errors = await setup(page);
  await page.evaluate(async () => { const w = await DB.get('__week-a'); w.days[0].dishes[0].shop = 1; w.days[1].dishes = [{ id: 'weg' }]; w.later = [{ id: 'x8' }]; await DB.put(w); location.hash = '#/menus'; });
  await expect(page.locator('.wk-row')).toHaveCount(0); await page.evaluate(() => Weeks.openDate());
  await page.waitForTimeout(450); await page.click('#wkCopy'); await page.waitForTimeout(450); await pic(page, 'kopie');
  await expect(page.locator('#wcGo')).toHaveText('Gebruik week 1'); await page.click('#wcGo'); await page.waitForTimeout(450); await page.click('#wkGo');
  await expect(page.locator('.wk-row')).toHaveCount(7);
  const [a, b] = await page.evaluate(async () => { const l = await Weeks.all(), a = l.find(x => x.id === '__week-a'); return [a, l.find(x => x !== a)]; });
  expect(b.start).not.toBe(a.start); expect(b.days.map(d => d.persons)).toEqual([1, 2, 3, 4, 5, 6, 7]); expect(b.days[0].dishes).toEqual([{ id: 'x0' }]); expect(b.days[1].dishes).toEqual([]);
  expect(b.days[4].dishes).toEqual([{ dish: '__dish-p', title: 'Pizza' }]); expect(b.later).toEqual([]); expect(b.days.some(d => a.days.some(x => x.id === d.id))).toBe(false);
  expect(errors).toEqual([]);
});

for (const [naam, size, sub] of [['staand', null, ''], ['liggend', LAND, ''], ['iPad liggend', { width: 1180, height: 820 }, '/week'], ['iPad naast de lijst', { width: 1180, height: 820 }, ''], ['iPad staand', { width: 820, height: 1180 }, '']]) test(`lege dagen vullen: voorstel, ander, overslaan en pas na akkoord bewaren (${naam})`, async ({ page }) => {
  const errors = await openApp(page, { recipes: 9 });
  await page.evaluate(async () => { for (const r of await DB.all()) if (r.ingredients) await DB.put({ ...r, courses: [/^x[0-6]$/.test(r.id) ? 'Hoofdgerecht' : 'Voorgerecht'] });
    const d = (l, n) => Array.from({ length: 7 }, (_, i) => ({ id: n + i, persons: 2, dishes: l[i] ? [{ id: l[i] }] : [] }));
    await DB.put({ id: '__week-oud', type: 'week', start: '2026-11-23', persons: 2, createdAt: 1, days: d(['x1', 'x2', 'x3', 'x4'], 'o') });
    await DB.put({ id: '__week-a', type: 'week', start: '2027-01-04', persons: 2, createdAt: 2, days: d(['x0', '', 'x8', '', 'x7', '', ''], 'd') }); sessionStorage.setItem('ricetta-draaien', '1'); });
  await page.reload(); await page.waitForFunction(() => typeof state !== 'undefined' && state.recipes.length >= 9);
  if (size) await page.setViewportSize(size);
  await page.evaluate(s => { location.hash = '#/menu/__week-a' + s; }, sub); await page.waitForTimeout(400);
  const ids = () => page.evaluate(async () => (await DB.get('__week-a')).days.map(d => d.dishes.map(x => x.id).join()));
  await page.click('[data-wkfill]:visible'); await expect(page.locator('.wk-prop')).toHaveCount(4);
  const titles = await page.locator('.wk-prop b:not(:has(i))').allTextContents();
  expect([...titles.slice(0, 2)].sort()).toEqual(['Recept 05', 'Recept 06']); expect(new Set(titles).size).toBe(4);   // nog nooit gepland eerst, niets dubbel
  await expect(page.locator('.wk-prop em').first()).toHaveText('Nog nooit gepland'); await expect(page.locator('.wk-prop em').nth(2)).toHaveText(/\d weken niet gepland/);
  await expect(page.locator('[data-pgo]')).toHaveText('Zet 4 in je week'); await pic(page, 'vul-' + naam.replace(/ /g, '-'));
  await page.locator('.wk-prop [data-pnext]').first().click(); expect(titles).not.toContain(await page.locator('.wk-prop b:not(:has(i))').first().textContent());
  await page.locator('.wk-prop [data-pskip]').nth(1).click(); await expect(page.locator('[data-pgo]')).toHaveText('Zet 3 in je week');
  expect(await ids()).toEqual(['x0', '', 'x8', '', 'x7', '', '']);   // nog niets bewaard
  await page.click('[data-pgo]'); await expect(page.locator('.wk-prop')).toHaveCount(0); await expect(page.locator('.wk-pbar')).toHaveCount(0);
  await expect.poll(async () => (await ids()).filter(Boolean).length).toBe(6); expect((await ids())[3]).toBe('');
  await page.click('#toast button'); await expect.poll(ids).toEqual(['x0', '', 'x8', '', 'x7', '', '']);
  await page.click('[data-wkfill]:visible'); await page.waitForTimeout(450); await page.click('[data-pno]'); await expect(page.locator('.wk-prop')).toHaveCount(0); expect(await ids()).toEqual(['x0', '', 'x8', '', 'x7', '', '']);
  expect(errors).toEqual([]);
});

// ---- Testronde stap 2 t/m 7 ----
const twice = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.touchscreen.tap(x, y); await page.waitForTimeout(120); await page.touchscreen.tap(x, y); await page.waitForTimeout(600); };
const allMain = page => page.evaluate(async () => { for (const r of await DB.all()) if (r.ingredients) await DB.put({ ...r, courses: ['Hoofdgerecht'] }); await loadRecipes(); });
const GAPS = [['x0'], [], ['x1'], [], [], ['x2'], []];
const fresh = async page => { const errors = await setup(page, { days: GAPS }); await allMain(page); return errors; };

test('dubbel tikken op Vul lege dagen laat het voorstel staan', async ({ page }) => {
  await fresh(page);
  await twice(page, '[data-wkfill]:visible');
  await expect(page.locator('.wk-prop')).toHaveCount(4);
});
for (const [knop, sel] of [['Zet in je week', '[data-pgo]'], ['Annuleer', '[data-pno]']]) test(`dubbel tikken op ${knop} opent niets anders`, async ({ page }) => {
  await fresh(page);
  await page.click('[data-wkfill]:visible'); await page.waitForTimeout(300);
  await twice(page, sel);
  await expect(page.locator('.wk-prop')).toHaveCount(0);
  await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
});
test('een voorgesteld recept dat je zelf kiest, komt niet nog eens op een andere dag', async ({ page }) => {
  await fresh(page);
  await page.click('[data-wkfill]:visible');
  const other = await page.locator('.wk-prop').nth(1).locator('.wk-t b').textContent();
  await page.locator('.wk-prop').first().locator('[data-pick]').click(); await page.waitForTimeout(450);
  await page.locator('.sheet .mp-row', { hasText: other }).click(); await page.click('.sheet [data-close]:visible'); await page.waitForTimeout(450);
  await page.click('[data-pgo]'); await page.waitForTimeout(300);
  const ids = (await state(page)).days.filter(Boolean);
  expect(new Set(ids).size, ids.join(' ')).toBe(ids.length);
});
test('Ongedaan maken na slepen draait een latere portiewijziging niet terug', async ({ page }) => {
  await setup(page, { size: LAND });
  await drag(page, day(page, 0), day(page, 1));
  await expect.poll(async () => (await state(page)).ids).toBe('d1 d0 d2 d3 d4 d5 d6');
  await day(page, 3).locator('[data-plus]').click();
  await expect.poll(async () => (await state(page)).persons[3]).toBe(5);
  await page.click('.toast-act'); await page.waitForTimeout(300);
  expect((await state(page)).persons[3]).toBe(5);
});
test('weekfoto: een lang woord blijft binnen de pagina', async ({ page }) => {
  await setup(page, { days: [['p'], [], [], [], [], [], []] });
  await page.evaluate(async () => { await DB.put({ id: '__dish-p', type: 'dish', title: 'Supercalifragilisticexpialidociousstamppotschotel', photo: '' });
    window.outside = []; const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, x, y) { if (this.textAlign === 'left' && x + this.measureText(t).width > this.canvas.width * 196 / 210 + 2) window.outside.push(t); return draw.apply(this, arguments); }; });
  await page.evaluate(() => { location.hash = '#/menus'; }); await page.waitForTimeout(300); await page.evaluate(() => { location.hash = '#/menu/__week-a'; }); await page.waitForTimeout(300);
  await page.click('[data-wkshare]'); await page.waitForTimeout(450); await page.click('#wsImg'); await expect(page.locator('#pdfOpen')).toBeVisible({ timeout: 15000 });
  expect(await page.evaluate(() => window.outside)).toEqual([]);
});

test('zelf gekozen recept weer weghalen: wat de knop telt, staat ook in beeld', async ({ page }) => {
  await fresh(page);
  await page.click('[data-wkfill]:visible');
  const other = await page.locator('.wk-prop').nth(1).locator('.wk-t b').textContent();
  const own = async () => { await page.locator('.wk [data-day="1"] [data-pick]').click(); await page.waitForTimeout(450); };
  await own(); await page.locator('.sheet .mp-row', { hasText: other }).click(); await page.click('.sheet [data-close]:visible'); await page.waitForTimeout(450);
  await own(); await page.click('.sheet [data-rm]'); await page.click('.sheet [data-close]:visible'); await page.waitForTimeout(450);
  const n = +(await page.locator('[data-pgo]').textContent()).match(/\d+/)[0];
  await expect(page.locator('.wk-prop')).toHaveCount(n);
});
test('Ongedaan maken na naar Later en daarna op een andere dag zetten: niet dubbel', async ({ page }) => {
  await setup(page, { size: { width: 834, height: 1194 } });
  await drag(page, day(page, 3), page.locator('.wk-later'));
  await expect.poll(async () => (await state(page)).later).toEqual(['x5']);
  await day(page, 0).locator('[data-pick]').click(); await page.waitForTimeout(450);
  await page.click('.sheet [data-tab=later]'); await page.click('.sheet [data-lt="x5"]'); await page.click('.sheet [data-close]:visible');
  await page.click('.toast-act'); await page.waitForTimeout(400);
  const s = await state(page), all = [...s.days.flatMap(d => d.split('+')), ...s.later];
  expect(all.filter(k => k === 'x5').length, s.days.join(' ')).toBe(1);
});

test('een dag met alleen een verwijderd recept telt als leeg: vullen en ertussen zetten', async ({ page }) => {
  const errors = await setup(page, { days: [['x0'], ['weg'], ['x2'], ['x3'], ['x4'], ['x5'], ['x6']], size: { width: 1180, height: 820 }, sub: '/week' });
  await page.click('[data-wkfill]:visible'); await expect(page.locator('.wk-prop')).toHaveCount(1);
  const naam = await page.locator('.wk-prop b:not(:has(i))').textContent();
  await page.waitForTimeout(450); await page.click('[data-pgo]'); await expect(day(page, 1)).toContainText(naam);
  await expect.poll(async () => (await state(page)).days[1]).toMatch(/^weg\+/);   // het verwijderde recept kan nog onderweg zijn van een ander toestel
  await page.click('#toast button'); await expect.poll(async () => (await state(page)).days[1]).toBe('weg');
  await drag(page, page.locator('.wk-strip [data-item="x1"]'), day(page, 0), { fx: .03 });
  await expect.poll(async () => (await state(page)).days.join()).toBe('x1,x0,x2,x3,x4,x5,x6');   // niets van de week naar Later
  expect(errors).toEqual([]);
});

for (const [naam, size, sub] of [['staand', null, ''], ['liggend', LAND, ''], ['grote iPhone liggend', { width: 932, height: 430 }, ''], ['iPad liggend', { width: 1180, height: 820 }, '/week'], ['iPad staand', { width: 820, height: 1180 }, '']]) test(`rode knoppen Voeg toe aan dag en Bewaar (${naam})`, async ({ page }) => {
  const errors = await setup(page, { size, sub });
  await day(page, 5).locator('[data-pick]').click(); await page.waitForTimeout(450);
  const done = page.locator('.sheet .wk-done'); await expect(done).toHaveText('Voeg toe aan dag');
  const kruis = page.getByRole('button', { name: 'Sluiten' }), kb = await kruis.boundingBox(); expect(kb.x + kb.width).toBeLessThanOrEqual(page.viewportSize().width);
  await kruis.click(); await expect(page.locator('.sheet-backdrop')).toHaveCount(0);   // kruisje sluit het venster
  await day(page, 5).locator('[data-pick]').click(); await page.waitForTimeout(450);
  await page.click('.sheet [data-mp="x7"]'); await pic(page, 'dag-' + naam.replace(/ /g, '-'));
  const b = await done.boundingBox(), v = page.viewportSize(); expect(b.y + b.height).toBeLessThanOrEqual(v.height); expect(b.y).toBeGreaterThan(v.height * .6);
  await done.click(); await expect(page.locator('.sheet-backdrop')).toHaveCount(0); await expect(day(page, 5)).toContainText('Recept 07'); await pic(page, 'bewaar-' + naam.replace(/ /g, '-'));
  const p = page.locator('[data-wkedit]').first(), s = page.locator('[data-wksave]'); if (naam !== 'staand') expect((await s.boundingBox()).x).toBeGreaterThan((await p.boundingBox()).x);
  const r = await s.boundingBox(); expect(r.x + r.width).toBeLessThanOrEqual(v.width);
  await s.click(); await expect(page).toHaveURL(/#\/menus$/); await expect(page.locator('.mm-side .mm-week')).toBeVisible(); await expect(page.locator('#toast')).toContainText('Week 1 bewaard');
  expect((await state(page)).days[5]).toBe('x7'); expect(errors).toEqual([]);
});

for (const [naam, size] of [['iPhone', null], ['kleine iPhone', { width: 320, height: 568 }], ['iPhone liggend', LAND], ['iPad staand', { width: 820, height: 1180 }], ['iPad liggend', { width: 1180, height: 820 }]]) test(`balk met gerechten: het volgende gerecht steekt altijd in beeld (${naam})`, async ({ page }) => {
  const errors = await setup(page);
  await page.evaluate(async () => { for (const id of ['x0', 'x1', 'x2', 'x3', 'x4', 'x5', 'x6']) { const r = await DB.get(id); await DB.put({ ...r, title: id === 'x3' ? 'Hottentottententententoonstellingstaart met bloemkoolbucatini' : 'Ricotta gnudi met citroen-saliesaus en geroosterde pompoen ' + id }); } });
  await page.reload(); if (size) await page.setViewportSize(size);
  for (const cook of [false, true]) {
    // Het dag-eten van woensdag (3 gerechten) en de hele week (7 gerechten), als lijst boven het recept
    for (const ids of [['x2', 'x3', 'x4'], ['x0', 'x1', 'x2', 'x3', 'x4', 'x5', 'x6']]) {
      await page.evaluate(async ({ ids, cook }) => {
        if (document.body.classList.contains('cook')) setCookMode(false); location.hash = '#/'; await new Promise(r => setTimeout(r, 250));
        state.fromMenu = '__week-a'; state.fromMenuTitle = 'Week 1'; state.fromMenuDishes = ids.map(id => ({ id, course: 'Wo' }));
        location.hash = '#/r/' + ids[0]; await new Promise(r => setTimeout(r, 400)); if (cook) setCookMode(true); await new Promise(r => setTimeout(r, 200));
      }, { ids, cook });
      const m = await page.locator('.mr-rail').evaluate(e => { const v = e.getBoundingClientRect(), c = [...e.querySelectorAll('.mr-card')].map(x => x.getBoundingClientRect()); return { right: v.right, first: c[0].left - v.left, cards: c.map(x => [x.left, x.right]), over: document.documentElement.scrollWidth - innerWidth }; });
      expect(m.first).toBeLessThan(20); expect(m.over).toBeLessThanOrEqual(0);
      const next = m.cards.find(c => c[1] > m.right);   // het eerste kaartje dat niet helemaal past
      if (next) expect(m.right - next[0]).toBeGreaterThan(40); else expect(ids.length).toBe(3);
      await pic(page, `balk-${naam.replace(/ /g, '-')}-${ids.length}${cook ? '-kook' : ''}`);
    }
  }
  expect(errors).toEqual([]);
});

test('opsomming bij meer gerechten op een dag, en eerste en laatste dag naast het weeknummer', async ({ page }) => {
  const errors = await setup(page, { start: '2026-12-31' });
  await page.evaluate(async () => { const r = await DB.get('x2'); await DB.put({ ...r, title: 'Ricotta gnudi met citroen-saliesaus' }); }); await page.reload();
  const dot = i => day(page, i).locator('.wk-t b').first().evaluate(e => getComputedStyle(e, '::before').content);
  expect(await dot(2)).toBe('""'); expect(await dot(0)).toBe('none');   // één gerecht: geen bolletje
  await expect(page.locator('.wk-span i')).toHaveText(['do', 'wo']); await pic(page, 'opsomming');
  for (const [n, size] of [['klein', { width: 320, height: 568 }], ['liggend', { width: 667, height: 375 }], ['ipad', { width: 820, height: 1180 }], ['breed', { width: 1180, height: 820 }]]) {
    await page.setViewportSize(size); await page.waitForTimeout(400); await expect(page.locator('.wk-span i')).toHaveText(['do', 'wo']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); await pic(page, 'opsomming-' + n);
  }
  expect(errors).toEqual([]);
});

for (const [naam, size] of [['iPhone', null], ['kleine iPhone', { width: 320, height: 568 }]]) test(`ronde knop is boodschappen, potlood staat op de regel van de datum (${naam})`, async ({ page }) => {
  const errors = await setup(page, { start: '2026-12-31' }); if (size) await page.setViewportSize(size); await page.waitForTimeout(300);
  await expect(page.locator('[data-wkshop]')).toHaveCount(1); await expect(page.locator('.page-fab')).toHaveCount(1);
  const p = await page.locator('[data-wkedit]').boundingBox(), t = await page.locator('.wk-dt p').boundingBox(), m = page.viewportSize().width;
  expect(p.x).toBeGreaterThanOrEqual(t.x + t.width - 1); expect(p.x + p.width).toBeLessThanOrEqual(m); expect(Math.abs(p.y + p.height / 2 - t.y - t.height / 2)).toBeLessThan(3);
  await pic(page, 'mandje-' + naam.replace(/ /g, '-'));
  await page.click('.page-fab'); await expect(page.locator('.sheet .shop-stepper').first()).toBeVisible(); await page.waitForTimeout(450); await page.click('.sheet [data-close]:visible'); await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  await page.click('[data-wkedit]'); await expect(page.locator('#wkGrid')).toBeVisible();
  expect(errors).toEqual([]);
});

test('dubbel tikken op de ronde boodschappenknop vinkt niets uit', async ({ page }) => {
  await setup(page); const b = await page.locator('.page-fab').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.touchscreen.tap(x, y); await page.waitForTimeout(250); await page.touchscreen.tap(x, y); await page.waitForTimeout(600);
  await expect(page.locator('#shopPick .shop-row').first()).toBeVisible();
  expect(await page.locator('#shopPick .shop-row').first().getAttribute('class')).toContain('on');
  expect(await page.locator('#shopPick .shop-row[aria-checked=false]').count()).toBe(0);
});

for (const w of [320, 390, 820, 1180]) test(`titel van de lijst: Menu's en Weekplanning past (${w} breed)`, async ({ page }) => {
  await setup(page); await page.setViewportSize({ width: w, height: 800 }); await page.evaluate(() => { location.hash = '#/menus'; });
  const t = page.locator('.mm-title'); await expect(t).toHaveText("Menu's en Weekplanning"); await page.waitForTimeout(300);
  const m = await t.evaluate(e => ({ over: e.scrollWidth - e.clientWidth, h: e.offsetHeight, fs: parseFloat(getComputedStyle(e).fontSize) }));
  expect(m.over).toBeLessThanOrEqual(0); if (w < 900) expect(m.h).toBeLessThan(m.fs * 1.5); await pic(page, 'titel-' + w);
});

for (const [w, start] of [[320, '2026-12-31'], [375, '2026-12-31'], [390, '2026-12-31'], [390, '2027-01-04']]) test(`terug, weeknummer, delen en Bewaar op één regel (${w} breed, ${start})`, async ({ page }) => {
  const errors = await setup(page, { start }); await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(300);
  const els = ['.wk-top [data-back]', '.wk-top h1', '.wk-top .wk-span', '.wk-top [data-wkshare]', '.wk-top [data-wksave]'], bs = [];
  for (const s of els) { await expect(page.locator(s)).toHaveCount(1); bs.push(await page.locator(s).boundingBox()); }
  const mid = b => b.y + b.height / 2;
  bs.forEach((b, i) => { expect(Math.abs(mid(b) - mid(bs[0]))).toBeLessThan(8); if (i) expect(b.x).toBeGreaterThanOrEqual(bs[i - 1].x + bs[i - 1].width - (i === 1 ? 8 : 0)); });
  expect(bs[0].x).toBeGreaterThanOrEqual(0); expect(bs[4].x + bs[4].width).toBeLessThanOrEqual(w - 15);
  await expect(page.locator('.crumb-back:visible')).toHaveCount(0); await pic(page, `regel-${w}-${start}`);
  await page.locator('.wk-top [data-back]').click(); await expect(page).toHaveURL(/#\/menus$/); expect(errors).toEqual([]);
});
