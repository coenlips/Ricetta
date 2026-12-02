// Hulpjes voor de tests: app openen zonder server, voorbeeldrecepten klaarzetten, vegen en trekken nabootsen.
const { expect } = require('@playwright/test');

async function openApp(page, { recipes = 20, menu = false, cards = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('recepten-sync-config-override', JSON.stringify({ api: '' }));
    localStorage.setItem('ricetta-onboarded', '1');
  });
  await page.goto('/');
  await page.click('#sample');
  await page.waitForSelector('#cards li');
  await page.evaluate(async ({ recipes, menu, cards }) => {
    const base = (await DB.all()).find(r => r.title && !r.type);
    for (let i = 0; i < recipes; i++) await DB.put({ ...base, id: 'x' + i, title: 'Recept ' + String(i).padStart(2, '0') });
    if (menu) await DB.put({ id: '__menu-t', type: 'menu', kind: 'anders', title: 'Testmenu', persons: 4, courses: ['Hoofdgerecht'],
      dishes: Array.from({ length: 10 }, (_, i) => ({ id: 'x' + i, course: 'Hoofdgerecht' })), createdAt: Date.now() });
    if (cards) { const l = (await DB.get(Shopping.ID)) || { id: Shopping.ID, items: [] }; l.cards = [{ id: 'c1', name: 'Jumbo', number: '2620000123456' }]; await DB.put(l); }
    await loadRecipes();
    location.hash = '#/menus';
  }, { recipes, menu, cards });
  await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForTimeout(600);
  return errors;
}

// Langzaam scrollen in stapjes (zoals een vinger), zodat de app het als scrollen ziet
async function scrollTo(page, to, step = 30) {
  const from = await page.evaluate(() => scrollY);
  const s = to > from ? step : -step;
  for (let y = from + s; s > 0 ? y <= to : y >= to; y += s) { await page.evaluate(y => window.scrollTo(0, y), y); await page.waitForTimeout(16); }
  await page.waitForTimeout(450);
}

// Bovenaan omlaag trekken en loslaten
async function pullDown(page, dy = 120) {
  await page.evaluate(dy => {
    const el = document.querySelector('#view');
    const t = y => new Touch({ identifier: 1, target: el, clientX: 150, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(250)], changedTouches: [t(250)], bubbles: true }));
    for (let k = 1; k <= 5; k++) el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(250 + dy * k / 5)], changedTouches: [t(250 + dy * k / 5)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(250 + dy)], bubbles: true }));
  }, dy);
}

// Zijwaarts vegen over het recept (negatief = naar links = volgende)
async function swipe(page, dx) {
  await page.evaluate(dx => {
    const el = document.querySelector('.detail') || document.querySelector('#view');
    const t = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(200)], changedTouches: [t(200)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(200 + dx)], bubbles: true }));
  }, dx);
}

const title = page => page.evaluate(() => document.querySelector('.detail-title')?.textContent || null);
const hash = page => page.evaluate(() => location.hash);

function noErrors(errors) { expect(errors, 'JavaScript-fouten in de app').toEqual([]); }

module.exports = { openApp, scrollTo, pullDown, swipe, title, hash, noErrors };
