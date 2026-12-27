// Boodschappen uit de Paklijst: komen op het lijstje Vakantie en gaan daar ook weer weg.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

// Nagebootst postvak van de server; msg zet er een bericht in en laat de app kijken
async function box(page) {
  await page.evaluate(() => {
    window.__box = []; window.__log = []; window.__id = 0;
    Sync.status = () => ({ state: 'on', user: { admin: true } });
    Sync.syncFresh = async () => { __log.push('sync'); return !window.__offline; };
    Sync.call = async (action, body) => {
      if (action === 'inbox_list') { __log.push('list' + (body?.v || 1)); return structuredClone(__box); }
      if (action === 'inbox_delete') { if (window.__noDelete) throw new Error('weg'); __log.push('delete' + body.id); __box = __box.filter(x => x.id !== body.id); }
      return { ok: true };
    };
    window.msg = async (data, look = true) => { __box.push({ id: ++__id, data: { kind: 'shopping', v: 2, remove: [], items: [], title: 'Paklijst · Zomer', ...data } }); if (look) await Importer.checkInbox(); };
    window.lists = async () => Object.fromEntries((await DB.all()).filter(r => String(r.id).startsWith('__shopping')).map(l => [l.name || 'Boodschappen', l.items.map(i => i.name + (i.qty ? ' ' + i.qty : '') + (i.checked ? ' (af)' : ''))]));
  });
}
const it = (text, ref) => ({ text, ref });

test('komt op een nieuw lijstje Vakantie, één keer, en je open lijstje wisselt niet', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    await msg({ items: [{ text: 'Briketten (2 zakken)', ref: 'a' }, { text: '2× Stoel', ref: 'b' }, { text: 'Voor de tent: haringen', ref: 'c' }, '2 citroenen'] }, false);
    await Promise.all([Importer.checkInbox(), Importer.checkInbox()]);
    return { lists: await lists(), log: __log, cur: localStorage.getItem('ricetta-shop-list'), banner: document.getElementById('inboxBanner')?.hidden };
  });
  expect(r.lists.Vakantie).toEqual(['Briketten', 'Stoel 2', 'Voor de tent: haringen', 'citroenen 2']);
  expect(r.lists.Boodschappen || []).toEqual([]);
  expect(r.cur).toBe(null);
  expect(r.banner).not.toBe(false);
  // eerst gelijk met de server, dan verwerken en bewaren, dan pas uit het postvak
  expect(r.log.filter(x => !x.startsWith('list'))).toEqual(['sync', 'sync', 'delete1']);
  await expect(page.locator('#toast, .toast').first()).toContainText('Vakantie');
  expect(errors).toEqual([]);
});

test('bestaand lijstje vakantie wordt gebruikt; na verwijderen komt er een nieuw', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    const own = await Shopping.createList('vakantie');
    await Shopping.switchTo('__shopping');
    await msg({ items: [{ text: 'Zout', ref: 'a' }] });
    const first = await lists();
    await Shopping.deleteList(own.id);
    const dropped = (await DB.get('__shopping')).dropped;
    await msg({ items: [{ text: 'Peper', ref: 'b' }] });
    return { first, dropped, second: await lists() };
  });
  expect(r.first.vakantie).toEqual(['Zout']);
  expect(r.dropped).toEqual(['a']);
  expect(r.second.vakantie).toBeUndefined();
  expect(r.second.Vakantie).toEqual(['Peper']);
  expect(errors).toEqual([]);
});

test('verwijderd in de Paklijst: hier ook weg, ook van een ander lijstje; andere boodschappen blijven', async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    await msg({ items: [{ text: 'melk', ref: 'a' }, { text: 'melk', ref: 'b' }, { text: 'gas', ref: 'c' }] });
    const v = (await DB.all()).find(l => l.name === 'Vakantie');
    await Shopping.addFromRecipe(['1 melk'], 1, 'Pap', null, v.id);
    const before = await lists();
    // c staat op een ander lijstje, en is al afgevinkt
    const l = await DB.get(v.id), c = l.items.find(i => i.refs?.includes('c')); l.items = l.items.filter(i => i !== c); await DB.put(l);
    await DB.put({ id: '__shopping', items: [{ ...c, checked: true }, { id: 'x', name: 'kaas', from: [], checked: false }] });
    await msg({ remove: ['a', 'c', 'onbekend'] });
    return { before, after: await lists() };
  });
  expect(r.before.Vakantie).toEqual(['melk', 'melk', 'gas', 'melk 1']);
  expect(r.after.Vakantie).toEqual(['melk', 'melk 1']);
  expect(r.after.Boodschappen).toEqual(['kaas']);
});

test('alleen weghalen maakt geen lijstje; weghalen en opnieuw sturen in volgorde', async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    await msg({ remove: ['z'] });
    const none = await lists();
    await msg({ items: [{ text: 'tent', ref: 'a' }] }, false);
    await msg({ remove: ['a'] }, false);
    await msg({ items: [{ text: 'tent', ref: 'a' }] });
    return { none, after: await lists() };
  });
  expect(r.none.Vakantie).toBeUndefined();
  expect(r.after.Vakantie).toEqual(['tent']);
});

test('twee keer gestuurd: niet dubbel; andere naam in de Paklijst: hier ook', async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    await msg({ items: [{ text: 'Gasfles', ref: 'a' }] });
    const v = (await DB.all()).find(l => l.name === 'Vakantie'); v.items[0].qty = 3; await DB.put(v);
    await msg({ items: [{ text: 'Gasfles', ref: 'a' }] });
    const same = await lists();
    await msg({ items: [{ text: '2 Gasflessen', ref: 'a' }] });
    return { same, renamed: await lists() };
  });
  expect(r.same.Vakantie).toEqual(['Gasfles 3']);
  expect(r.renamed.Vakantie).toEqual(['Gasflessen 2']);
});

test('uit het postvak halen mislukt: wat je intussen afvinkt komt niet terug', async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    window.__noDelete = true;
    await msg({ items: [{ text: 'Zout', ref: 'a' }] });
    const v = (await DB.all()).find(l => l.name === 'Vakantie'); v.items[0].checked = true; await DB.put(v);
    window.__noDelete = false;
    await Importer.checkInbox();
    return { lists: await lists(), left: __box.length };
  });
  expect(r.lists.Vakantie).toEqual(['Zout (af)']);
  expect(r.left).toBe(0);
});

test('geen verbinding met de server: bericht blijft liggen en er verandert niets', async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    window.__offline = true;
    await msg({ items: [{ text: 'Zout', ref: 'a' }] });
    const off = [await lists(), __box.length];
    window.__offline = false;
    await Importer.checkInbox();
    return { off, on: await lists(), left: __box.length };
  });
  expect(r.off[0].Vakantie).toBeUndefined();
  expect(r.off[1]).toBe(1);
  expect(r.on.Vakantie).toEqual(['Zout']);
  expect(r.left).toBe(0);
});

for (const admin of [false, true]) test(`instelling Paklijst: ${admin ? 'wel' : 'niet'} zichtbaar voor ${admin ? 'de beheerder' : 'een gewone gebruiker'}`, async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await page.evaluate(admin => { const st = Sync.status; Sync.status = () => ({ ...st(), state: 'on', user: { id: 1, name: 'T', admin } }); }, admin);
  for (const hash of ['#/settings/koken', '#/settings/koken/paklijst', '#/settings/meldingen', '#/settings/nieuw', '#/settings/app/privacy']) {
    await page.evaluate(h => { location.hash = h; }, hash);
    await page.waitForTimeout(250);
    const shown = /paklijst/i.test(await page.locator('#view').innerText());
    expect(shown, hash).toBe(admin && hash.startsWith('#/settings/koken'));
  }
});
