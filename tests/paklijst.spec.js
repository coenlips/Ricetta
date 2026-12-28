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
      if (action === 'inbox_claim') { __log.push(body.release ? 'release' : 'claim'); return { ok: body.release || !window.__taken }; }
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
  expect(r.log.filter(x => !x.startsWith('list'))).toEqual(['claim', 'sync', 'sync', 'delete1', 'release']);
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
    await DB.put({ id: '__shopping', items: [{ ...c, checked: true }, { id: 'x', name: 'kaas', from: [], checked: false }, { id: 'y', name: 'ui', from: ['Soep', 'Paklijst · Oud'], refs: ['oud'], checked: false }] });
    await msg({ remove: ['a', 'c', 'oud', 'onbekend'] });
    return { before, after: await lists() };
  });
  expect(r.before.Vakantie).toEqual(['melk', 'melk', 'gas', 'melk 1']);
  expect(r.after.Vakantie).toEqual(['melk', 'melk 1']);
  expect(r.after.Boodschappen).toEqual(['kaas', 'ui']);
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

test('ander toestel is bezig met het postvak: dit toestel blijft eraf', async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    window.__taken = true;
    await msg({ items: [{ text: 'Zout', ref: 'a' }] });
    const busy = [await lists(), __box.length];
    window.__taken = false;
    await Importer.checkInbox();
    return { busy, after: await lists(), left: __box.length };
  });
  expect(r.busy[0].Vakantie).toBeUndefined();
  expect(r.busy[1]).toBe(1);
  expect(r.after.Vakantie).toEqual(['Zout']);
  expect(r.left).toBe(0);
});

test('afgevinkt, maar in de Paklijst toch weer nodig: dezelfde regel staat weer open', async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    await msg({ items: [{ text: 'Zout', ref: 'a' }] });
    const v = (await DB.all()).find(l => l.name === 'Vakantie'); v.items[0].checked = true; await DB.put(v);
    await msg({ items: [{ text: 'Zout', ref: 'a' }] });
    return lists();
  });
  expect(r.Vakantie).toEqual(['Zout']);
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

// Met de vinger een boodschap op een andere slepen (even vasthouden, dan schuiven)
async function dragOnto(page, from, to) {
  const [a, b] = await page.evaluate(ids => ids.map(ref => {
    const items = [...document.querySelectorAll('.shop-item')];
    const el = items.find(e => e.innerText.includes(ref));
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }), [from, to]);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
  await touch('touchStart', a);
  await page.waitForTimeout(700);
  for (let k = 1; k <= 12; k++) { await touch('touchMove', { x: a.x + (b.x - a.x) * k / 12, y: a.y + (b.y - a.y) * k / 12 }); await page.waitForTimeout(30); }
  await page.waitForTimeout(200);
  await touch('touchEnd');
  await page.waitForTimeout(700);
}

test('zelf samengevoegd met een gewone regel: weghalen in de Paklijst laat de regel staan', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await box(page);
  await page.evaluate(async () => {
    await msg({ items: [{ text: 'kaas', ref: 'k' }] });
    const v = (await DB.all()).find(l => l.name === 'Vakantie');
    await Shopping.addFromRecipe(['1 kaas'], 1, 'Pap', null, v.id);
    await Shopping.switchTo(v.id);
    location.hash = '#/boodschappen';
  });
  await expect(page.locator('.shop-item')).toHaveCount(2);
  await dragOnto(page, 'voor Pap', 'voor Paklijst');
  await expect(page.locator('.shop-item')).toHaveCount(1);
  await page.evaluate(() => msg({ remove: ['k'] }));
  expect((await page.evaluate(() => lists())).Vakantie).toEqual(['kaas 2']);
  expect(errors).toEqual([]);
});

test('naar een ander lijstje verplaatst: blijft een eigen regel en gaat daar ook weg', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await box(page);
  await page.evaluate(async () => {
    await Shopping.addFromRecipe(['1 gas'], 1, 'Pap');
    await msg({ items: [{ text: 'gas', ref: 'g' }] });
    await Shopping.switchTo((await DB.all()).find(l => l.name === 'Vakantie').id);
    location.hash = '#/boodschappen';
  });
  await page.locator('#shopMove').tap();
  await page.locator('[data-move]').tap();
  await page.locator('.lists-pop [data-to="__shopping"]').tap();
  await expect.poll(async () => (await page.evaluate(() => lists())).Boodschappen).toEqual(['gas 1', 'gas']);
  await page.evaluate(() => msg({ remove: ['g'] }));
  expect((await page.evaluate(() => lists())).Boodschappen).toEqual(['gas 1']);
  expect(errors).toEqual([]);
});

test('Vakantie als standaardlijstje: nieuwe boodschappen komen daar, en er komt geen tweede', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    await msg({ items: [{ text: 'tent', ref: 'a' }] });
    await Shopping.makeDefault((await DB.all()).find(l => l.name === 'Vakantie').id);
    await msg({ items: [{ text: 'zeil', ref: 'b' }] });
    return { def: (await DB.get('__shopping')).items.map(i => i.name), names: Object.keys(await lists()).sort() };
  });
  expect(r.def).toEqual(['tent', 'zeil']);
  expect(r.names).toEqual(['Boodschappen', 'Vakantie']);
  expect(errors).toEqual([]);
});

test('in de Paklijst afgevinkt: hier ook; weer nodig: weer open; samengevoegd met iets anders blijft open', async ({ page }) => {
  await openApp(page, { recipes: 2 });
  await box(page);
  const r = await page.evaluate(async () => {
    await msg({ items: [{ text: 'Zout', ref: 'a' }, { text: 'Melk', ref: 'b' }, { text: 'Brood', ref: 'c' }] });
    const v = (await DB.all()).find(l => l.name === 'Vakantie');
    v.items.find(i => i.name === 'Melk').mixed = true;
    v.items.find(i => i.name === 'Brood').refs.push('d');   // twee uit de Paklijst samengevoegd
    await DB.put(v);
    await msg({ remove: ['af_a', 'af_b', 'af_c', 'af_onbekend'] });
    const ticked = await lists();
    await msg({ remove: ['af_d'] });
    const both = await lists();
    await msg({ items: [{ text: 'Zout', ref: 'a' }] });
    const again = await lists();
    const v2 = (await DB.all()).find(l => l.name === 'Vakantie');
    v2.items.push({ id: 'x', name: 'Kaas', checked: false, refs: ['e', 'f'], from: [] });
    await DB.put(v2);
    await msg({ remove: ['af_e', 'f'] });   // de een afgevinkt, de ander verwijderd: klaar
    await msg({ remove: ['af_a'] });
    return { ticked, both, again, last: await lists() };
  });
  expect(r.ticked.Vakantie).toEqual(['Zout (af)', 'Melk', 'Brood']);
  expect(r.both.Vakantie).toEqual(['Zout (af)', 'Melk', 'Brood (af)']);
  expect(r.again.Vakantie).toEqual(['Zout', 'Melk', 'Brood (af)']);
  expect(r.last.Vakantie).toEqual(['Zout (af)', 'Melk', 'Brood (af)', 'Kaas (af)']);
});

test('hier weer uitvinken wat in de Paklijst was afgevinkt: merkje voor de Paklijst, en een laat bericht vinkt het niet weer af', async ({ page }) => {
  const errors = await openApp(page, { recipes: 2 });
  await box(page);
  await page.evaluate(async () => {
    await msg({ items: [{ text: 'Zout', ref: 'a' }, { text: 'Melk', ref: 'b' }] });
    await msg({ remove: ['tk_t1_a', 'af_a'] });
    await Shopping.switchTo((await DB.all()).find(l => l.name === 'Vakantie').id);
    location.hash = '#/boodschappen';
  });
  const state = () => page.evaluate(async () => { const l = (await DB.all()).find(l => l.name === 'Vakantie'); return [l.dropped || [], l.items.map(i => i.name + (i.checked ? ' (af)' : ''))]; });
  const tap = name => page.locator('.shop-item', { hasText: name }).locator('.shop-name, .shop-txt, span').first().click();
  await expect(page.locator('.shop-item', { hasText: 'Zout' })).toHaveClass(/done/);
  await tap('Zout');
  await expect.poll(state).toEqual([['un_t1_a'], ['Zout', 'Melk']]);
  await page.evaluate(() => msg({ remove: ['tk_t1_a', 'af_a'] }));   // de andere telefoon stuurde hetzelfde vinkje
  expect((await state())[1]).toEqual(['Zout', 'Melk']);
  await tap('Zout');   // toch gekocht: merkje weg
  await expect.poll(state).toEqual([[], ['Zout (af)', 'Melk']]);
  await tap('Zout');
  await expect.poll(state).toEqual([['un_t1_a'], ['Zout', 'Melk']]);
  await page.evaluate(() => msg({ remove: ['tk_t2_a', 'af_a'] }));   // nieuw vinkje in de Paklijst
  expect((await state())[1]).toEqual(['Zout (af)', 'Melk']);
  // Melk: afgevinkt en hier uitgevinkt toen er nog geen merkjes waren
  await page.evaluate(async () => { const l = (await DB.all()).find(l => l.name === 'Vakantie'); l.items[1].doneRefs = ['b']; await DB.put(l); await msg({ remove: ['tk_t3_b', 'af_b'] }); });
  expect(await state()).toEqual([['un_t1_a', 'un_t3_b'], ['Zout (af)', 'Melk']]);
  // Kaas en Brood samengevoegd, afgevinkt door een Paklijst zonder kenmerk; hier uitgevinkt; na de update komt hetzelfde nog eens
  await page.evaluate(async () => { const l = (await DB.all()).find(l => l.name === 'Vakantie'); l.items.push({ id: 'k', name: 'Kaas', checked: false, refs: ['c', 'd'], from: [] }); await DB.put(l); await msg({ remove: ['af_c', 'af_d'] }); location.hash = '#/'; });
  expect((await state())[1]).toEqual(['Zout (af)', 'Melk', 'Kaas (af)']);
  await page.evaluate(() => { location.hash = '#/boodschappen'; });
  await tap('Kaas');
  await expect.poll(async () => (await state())[1]).toEqual(['Zout (af)', 'Melk', 'Kaas']);
  await page.evaluate(() => msg({ remove: ['tk_t4_c', 'af_c', 'tk_t5_d', 'af_d'] }));
  expect(await state()).toEqual([['un_t1_a', 'un_t3_b', 'un_t4_c', 'un_t5_d'], ['Zout (af)', 'Melk', 'Kaas']]);
  expect(errors).toEqual([]);
});
