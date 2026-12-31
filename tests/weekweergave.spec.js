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
  await page.click('.sheet [data-mp="x7"]'); await page.click('.sheet [data-close]');
  await expect(day(page, 1)).toContainText('Recept 07');
  // draaien met een open dagvenster: het venster blijft bij de week horen
  await day(page, 1).locator('[data-pick]').click(); await page.waitForTimeout(450);
  await page.setViewportSize({ width: 390, height: 664 }); await page.waitForTimeout(400);
  await page.click('.sheet [data-mp="x7"]'); await page.click('.sheet [data-close]');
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
  const items = () => page.evaluate(async () => (await DB.all()).filter(x => String(x.id).startsWith('__shopping')).flatMap(l => l.items || []).map(i => ({ name: i.name, qty: i.qty })));
  await page.click('[data-wkshop]');
  await expect(page.locator('.wk-sdays .on')).toHaveCount(4); await expect(page.locator('.wk-sdays button:disabled')).toHaveCount(3);
  await expect(page.locator('.shop-row', { hasText: '2 × Pizza' })).toHaveCount(1); await expect(page.locator('.shop-row', { hasText: '5 × Pizza' })).toHaveCount(1);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/s2-boodschappen.png' });
  await page.click('[data-sday="d2"]'); await expect(page.locator('.shop-group', { hasText: 'Recept 01' })).toHaveCount(0);
  await page.locator('.shop-group', { hasText: '2 × Pizza' }).locator('[data-min]').click();
  await page.locator('#shopAdd').dblclick(); await expect(page.locator('.sheet-backdrop')).toHaveCount(0);
  let l = await items(); expect(l.filter(i => i.name === 'Pizza')).toEqual([{ name: 'Pizza', qty: 6 }]);   // 1 + 5
  const n = l.length;
  // tweede keer: alleen de dag die nog niet op de lijst stond is aan
  await page.click('[data-wkshop]');
  await expect(page.locator('.wk-sdays .on')).toHaveCount(1); await expect(page.locator('.shop-group')).toContainText(['Recept 01']);
  await page.click('[data-sday="d1"]'); await expect(page.locator('.shop-group', { hasText: 'Al op je lijst gezet' }).locator('.shop-row.on')).toHaveCount(0);
  await page.click('.sheet [data-close]'); expect((await items()).length).toBe(n);
  // het merkje gaat mee bij verplaatsen
  await drag(page, day(page, 1), day(page, 3)); await page.waitForTimeout(200);
  expect(await page.evaluate(async () => (await DB.get('__week-a')).days[3].dishes[0].shop)).toBe(1);
  await page.evaluate(() => { location.hash = '#/boodschappen'; }); await expect(page.locator('.shop-item').first()).toBeVisible();
  expect(errors).toEqual([]);
});
