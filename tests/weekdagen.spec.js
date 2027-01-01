// Zelf het begin en het eind van een weekplanning kiezen: één tot zeven dagen (v1.97.0)
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const ROW = '.wk [data-day]';
async function setup(page) {
  await page.addInitScript(() => sessionStorage.setItem('ricetta-draaien', '1'));
  await page.clock.install({ time: new Date('2027-01-01T12:00:00') });
  return openApp(page, { recipes: 7 });
}
const dag = (page, d) => page.locator(`#wkGrid [data-d="${d}"]`);
const kies = async (page, a, b) => { await dag(page, a).click(); await dag(page, b).click(); };
const nieuw = async (page, a, b) => { await page.evaluate(() => Weeks.openDate()); await page.waitForTimeout(450); await kies(page, a, b); await page.click('#wkGo'); await expect(page.locator('.sheet')).toHaveCount(0); await expect(page.locator(ROW).first()).toBeVisible(); };
const ruw = page => page.evaluate(async () => (await DB.all()).filter(r => r.type === 'week' && !r.deleted));
const vul = (page, n) => page.evaluate(async n => { const w = (await DB.all()).find(r => r.type === 'week' && !r.deleted); w.days.slice(0, n).forEach((d, i) => { d.dishes = [{ id: 'x' + i }]; }); await DB.put(w); route(); }, n);
const bewerk = async (page, a, b) => { await page.click('[data-wkedit]'); await page.waitForTimeout(450); await kies(page, a, b); };
const staat = async page => { const w = (await page.evaluate(() => Weeks.all()))[0]; return { start: w.start, dagen: w.days.map(d => d.dishes.map(x => x.id).join()), later: w.later.map(x => x.id) }; };

test('kalender: vorige maand in grijs, per week scrollen, begin en eind aantikken', async ({ page }) => {
  const errors = await setup(page);
  await page.evaluate(() => Weeks.openDate()); await page.waitForTimeout(450);
  await expect(page.locator('#wkMonth')).toHaveText('januari 2027');
  await expect(dag(page, '2026-12-28')).toHaveClass(/out/); await expect(dag(page, '2026-12-28')).toBeInViewport(); await expect(dag(page, '2027-01-01')).not.toHaveClass(/out/);
  await expect(page.locator('#wkRange')).toHaveText('4 t/m 10 januari'); await expect(page.locator('#wkGrid .in')).toHaveCount(7);
  // een klein stukje scrollen blijft op een hele week staan
  const top = () => page.evaluate(() => { const g = document.querySelector('#wkGrid'); return [g.scrollTop % g.children[0].offsetHeight, g.scrollTop / g.children[0].offsetHeight]; });
  const [, was] = await top();
  await page.locator('#wkGrid').hover(); await page.mouse.wheel(0, 130);
  await expect.poll(async () => (await top())[1]).toBe(was + 3);
  await expect(page.locator('#wkMonth')).toHaveText('februari 2027'); await expect(dag(page, '2027-01-25')).toHaveClass(/out/);
  await page.click('#wkPrev'); await expect(page.locator('#wkMonth')).toHaveText('januari 2027');
  // eerst het begin; zonder eind kun je nog niet verder
  await dag(page, '2027-01-06').click(); await expect(page.locator('#wkRange')).toHaveText('Kies de laatste dag'); await expect(page.locator('#wkGo')).toBeDisabled(); await expect(page.locator('#wkGrid .can')).toHaveCount(7);
  await dag(page, '2027-01-13').click(); await expect(page.locator('#wkGo')).toBeDisabled(); await expect(dag(page, '2027-01-13')).toHaveClass(/first/);   // de achtste dag: een nieuw begin
  await dag(page, '2027-01-12').click(); await expect(dag(page, '2027-01-12')).toHaveClass(/first/);
  await dag(page, '2027-01-14').click(); await expect(page.locator('#wkRange')).toHaveText('12 t/m 14 januari'); await expect(page.locator('#wkGrid .in')).toHaveCount(3);
  await dag(page, '2027-01-14').click(); await dag(page, '2027-01-14').click(); await expect(page.locator('#wkRange')).toHaveText('14 januari');
  await page.click('#wkPrev'); await kies(page, '2026-12-30', '2027-01-02'); await expect(page.locator('#wkRange')).toHaveText('30 dec t/m 2 jan');
  await expect(page.locator('.sheet')).not.toContainText('onthoudt');
  expect(errors).toEqual([]);
});

test('een planning van drie dagen: pagina, overzicht en opslag', async ({ page }) => {
  const errors = await setup(page);
  await nieuw(page, '2027-01-08', '2027-01-10');
  await expect(page.locator(ROW)).toHaveCount(3); await expect(page.locator('.wk-span')).toHaveText('vrzo'); await expect(page.locator('.wk h1')).toHaveText('Week 1');
  const [w] = await ruw(page); expect(w.len).toBe(3); expect(w.days).toHaveLength(7);   // een oudere versie en de server rekenen op zeven
  await page.evaluate(() => { location.hash = '#/menus'; });
  await expect(page.locator('.mm-week')).toContainText('3 dagen'); await expect(page.locator('.mm-week')).toContainText('8 t/m 10 januari');
  // de volgende week mag er meteen achteraan
  await page.evaluate(() => Weeks.openDate()); await page.waitForTimeout(450); await expect(page.locator('#wkRange')).toHaveText('11 t/m 17 januari'); await expect(page.locator('#wkNote')).toBeHidden();
  expect(errors).toEqual([]);
});

test('korter maken laat gerechten op hun eigen dag staan; de rest komt bij Later, en langer maken geeft lege dagen', async ({ page }) => {
  const errors = await setup(page);
  await nieuw(page, '2027-01-04', '2027-01-10'); await vul(page, 7);
  await bewerk(page, '2027-01-06', '2027-01-08'); await expect(page.locator('#wkLess')).toBeVisible(); await page.click('#wkGo');
  await expect(page.locator(ROW)).toHaveCount(3);
  expect(await staat(page)).toEqual({ start: '2027-01-06', dagen: ['x2', 'x3', 'x4'], later: ['x0', 'x1', 'x5', 'x6'] });
  await bewerk(page, '2027-01-05', '2027-01-09'); await expect(page.locator('#wkLess')).toBeHidden(); await page.click('#wkGo');
  await expect(page.locator(ROW)).toHaveCount(5);
  expect(await staat(page)).toEqual({ start: '2027-01-05', dagen: ['', 'x2', 'x3', 'x4', ''], later: ['x0', 'x1', 'x5', 'x6'] });
  // evenveel dagen: alles schuift mee
  await bewerk(page, '2027-01-11', '2027-01-15'); await page.click('#wkGo');
  await expect(page.locator('.wk .mm-head p')).toContainText('11 t/m 15 januari');
  expect((await staat(page)).dagen).toEqual(['', 'x2', 'x3', 'x4', '']);
  expect(errors).toEqual([]);
});

test('porties veranderen op de laatste dag van een korte planning', async ({ page }) => {
  const errors = await setup(page);
  await nieuw(page, '2027-01-04', '2027-01-06'); await vul(page, 3);
  await expect(page.locator('.wk')).toContainText('Recept');
  await page.evaluate(() => Weeks.all());
  const [w] = await ruw(page); expect(w.len).toBe(3);
  await page.locator(`${ROW} [data-pick]`).nth(2).click(); await page.waitForTimeout(450); await page.click('#wdPlus'); await page.locator('.wk-done').click();
  await expect.poll(async () => { const [x] = await ruw(page); return [x.len, x.days.length, x.days[2].persons]; }).toEqual([3, 7, 5]);
  expect(errors).toEqual([]);
});

test('ertussen slepen in een korte planning: wat niet meer past gaat naar Later; ongedaan maken zet het terug', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const errors = await setup(page);
  await nieuw(page, '2027-01-04', '2027-01-06'); await vul(page, 3); await expect(page.locator('.wk-board .wk-card')).toHaveCount(3); await page.waitForTimeout(500);
  const van = await page.locator('.wk-sl [data-item="x5"]').boundingBox(), naar = await page.locator('.wk-card').nth(1).boundingBox();
  await page.mouse.move(van.x + 30, van.y + 30); await page.mouse.down(); await page.mouse.move(van.x + 60, van.y, { steps: 4 }); await page.mouse.move(naar.x + 4, naar.y + 120, { steps: 8 }); await page.waitForTimeout(80); await page.mouse.up();
  await expect.poll(() => staat(page)).toEqual({ start: '2027-01-04', dagen: ['x0', 'x5', 'x1'], later: ['x2'] });
  await expect(page.locator('.wk-card')).toHaveCount(3);
  await page.locator('#toast button').click();
  await expect.poll(() => staat(page)).toEqual({ start: '2027-01-04', dagen: ['x0', 'x1', 'x2'], later: [] });
  expect((await ruw(page))[0].days).toHaveLength(7);
  expect(errors).toEqual([]);
});

test('gerecht van een oudere versie op een dag die niet meedoet: die dag komt in beeld', async ({ page }) => {
  await setup(page);
  await nieuw(page, '2027-01-04', '2027-01-05');
  await page.evaluate(async () => { const w = (await DB.all()).find(r => r.type === 'week'); w.days[3].dishes = [{ id: 'x1' }]; await DB.put(w); route(); });
  await expect(page.locator(ROW)).toHaveCount(4);
});

test('kopiëren: evenveel dagen als de week waar je van kopieert, minder dagen kan ook', async ({ page }) => {
  await setup(page);
  await nieuw(page, '2027-01-04', '2027-01-07'); await vul(page, 4);
  await page.evaluate(() => Weeks.openDate()); await page.waitForTimeout(450); await page.click('#wkCopy'); await page.waitForTimeout(450); await page.click('#wcGo'); await page.waitForTimeout(450);
  await expect(page.locator('#wkRange')).toHaveText('11 t/m 14 januari');
  await kies(page, '2027-01-11', '2027-01-12'); await page.click('#wkGo'); await expect(page.locator(ROW)).toHaveCount(2);
  const w = (await ruw(page)).find(x => x.start === '2027-01-11'); expect(w.days.map(d => d.dishes.map(x => x.id).join())).toEqual(['x0', 'x1', '', '', '', '', '']); expect(w.later.map(x => x.id)).toEqual(['x2', 'x3']);
});

test('Privé-schuifje: alleen bij samen plannen, en aan maakt de week van jou alleen', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => Weeks.openDate()); await page.waitForTimeout(450);
  await expect(page.locator('#wkPriv')).toHaveCount(0);
  await page.locator('.sheet [data-close]').click(); await expect(page.locator('.sheet')).toHaveCount(0);
  await page.evaluate(() => { Plannen.plan = () => ({}); });   // nagebootst samen plannen, zonder server
  await page.evaluate(() => Weeks.openDate()); await page.waitForTimeout(450);
  await expect(page.locator('.wk-priv small')).toHaveText('Privé'); await expect(page.locator('#wkPriv')).not.toBeChecked();
  await page.locator('.wk-priv').click(); await expect(page.locator('#wkPriv')).toBeChecked(); await kies(page, '2027-01-04', '2027-01-05'); await page.click('#wkGo');
  await expect(page.locator(ROW)).toHaveCount(2);
  const [w] = await ruw(page); expect(w.id).toMatch(/^__week-/); expect(w.len).toBe(2);
});

test('gerechten vallen ook weg bij evenveel of meer dagen: dat staat er dan bij', async ({ page }) => {
  await setup(page); await nieuw(page, '2027-01-04', '2027-01-06'); await vul(page, 3);
  await bewerk(page, '2027-01-06', '2027-01-10'); await expect(page.locator('#wkLess')).toBeVisible();   // langer, maar later
  await kies(page, '2027-01-07', '2027-01-09'); await expect(page.locator('#wkLess')).toBeHidden();   // evenveel dagen: alles schuift mee
  await kies(page, '2027-01-04', '2027-01-08'); await expect(page.locator('#wkLess')).toBeHidden();
  await kies(page, '2027-01-06', '2027-01-10'); await page.click('#wkGo'); await expect(page.locator(ROW)).toHaveCount(5);
  expect(await staat(page)).toEqual({ start: '2027-01-06', dagen: ['x2', '', '', '', ''], later: ['x0', 'x1'] });
});

for (const [width, height] of [[844, 390], [667, 375]]) test(`liggende iPhone ${width}: kalender en knop samen in beeld`, async ({ page }) => {
  await page.setViewportSize({ width, height }); await setup(page);
  await page.evaluate(() => { Plannen.plan = () => ({}); Weeks.openDate(); }); await page.waitForTimeout(450);
  for (const s of ['#wkGo', '.wk-priv', '#wkPlus', '[data-d="2027-01-04"]']) await expect(page.locator(s)).toBeInViewport({ ratio: 1 });
  const [p, q] = [await page.locator('.wk-priv .switch').boundingBox(), await page.locator('.wk-sum .stepper').boundingBox()]; expect(p.x + p.width).toBeLessThanOrEqual(q.x);   // niet over elkaar
  await expect(page.locator('#wkMonth')).toHaveText('januari 2027'); await page.click('#wkNext'); await expect(page.locator('#wkMonth')).toHaveText('februari 2027'); await page.waitForTimeout(500);
  await expect(page.locator('[data-d="2027-02-01"]')).toBeInViewport({ ratio: 1 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/land-${width}.png` });
});

test('geen waarschuwing over Later als er bij een langere periode zonder overlap niets wegvalt', async ({ page }) => {
  await setup(page);
  await nieuw(page, '2027-01-04', '2027-01-06'); await vul(page, 3);
  await bewerk(page, '2027-01-11', '2027-01-17');
  await expect(page.locator('#wkLess')).toBeHidden();   // de drie gerechten schuiven mee, zie hieronder
  await page.click('#wkGo'); await expect(page.locator(ROW)).toHaveCount(7);
  expect((await staat(page)).later).toEqual([]);
});

test('portret: het venster is schermbreed en titel, Annuleer en de knop staan in beeld', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => Weeks.openDate()); await page.waitForTimeout(450);
  expect((await page.locator('.sheet').boundingBox()).width).toBe(page.viewportSize().width);
  for (const s of ['.sheet-head h3', '.sheet [data-close]', '#wkGo', '.wk-sum .stepper']) await expect(page.locator(s)).toBeInViewport({ ratio: 1 });
});

test('ongedaan maken nadat de week korter is gemaakt zet geen oude dagen terug', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 }); await setup(page);
  await nieuw(page, '2027-01-04', '2027-01-07'); await vul(page, 2); await expect(page.locator('.wk-board .wk-card')).toHaveCount(4); await page.waitForTimeout(500);
  const van = await page.locator('.wk-sl [data-item="x5"]').boundingBox(), naar = await page.locator('.wk-card').nth(1).boundingBox();
  await page.mouse.move(van.x + 30, van.y + 30); await page.mouse.down(); await page.mouse.move(van.x + 60, van.y, { steps: 4 }); await page.mouse.move(naar.x + 4, naar.y + 120, { steps: 8 }); await page.waitForTimeout(80); await page.mouse.up();
  await expect(page.locator('#toast button')).toBeVisible();
  await page.evaluate(async () => { const w = (await DB.all()).find(r => r.type === 'week'); w.len = 3; await DB.put(w); await Weeks.all(); route(); }); await expect(page.locator('.wk-card')).toHaveCount(3);   // een ander toestel maakt hem korter
  const nu = await staat(page); await page.locator('#toast button').click(); await expect(page.locator('#toast')).toContainText('Dat kan niet meer'); await page.waitForTimeout(200); expect(await staat(page)).toEqual(nu);
  await page.click('[data-wkedit]'); await expect(page.locator('#toast')).not.toHaveClass(/show/);
});
