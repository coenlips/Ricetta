// Recept uit de tekst onder een video van Instagram of TikTok. De teksten zijn verzonnen, in de vormen die je daar tegenkomt.
const { test, expect } = require('@playwright/test');
const { openApp, hash } = require('./helpers');
const Caption = require('../caption.js');

const lees = t => { const c = Caption.read(t); return { titel: c.title, pers: c.servings, ing: c.ingredients, doe: c.steps }; };

test('opsommingen met emoji-kopjes, praatje vooraf en oproep achteraf', () => {
  expect(lees(`Romige noedels uit de oven 🥟 en ja, ze zijn echt viral! 🥰 Perfect voor drukke dagen.

Kijk hieronder voor het recept!

🍽️ Dit heb je nodig (voor 2–3 personen):
• 3 fijngehakte teentjes knoflook
• ½ courgette
• 150 ml water of bouillon
• Toppings naar keuze zoals chili-olie, verse koriander en sesamzaadjes

👩‍🍳 Zo maak je het:
• Verwarm de oven voor op 190 graden.
• Snij de courgette in kleine blokjes en laat uitlekken.
• Zet 15–20 minuten in de oven.

💬 Wat zou jij erin doen?
📌 Sla op voor later of stuur door!

#makkelijk #noedels`)).toEqual({ titel: 'Romige noedels uit de oven', pers: 2,
    ing: ['3 fijngehakte teentjes knoflook', '½ courgette', '150 ml water of bouillon', 'Toppings naar keuze zoals chili-olie, verse koriander en sesamzaadjes'],
    doe: ['Verwarm de oven voor op 190 graden.', 'Snij de courgette in kleine blokjes en laat uitlekken.', 'Zet 15–20 minuten in de oven.'] });
});

test('geen kopjes: hoeveelheden zijn ingrediënten, genummerde regels de bereiding', () => {
  expect(lees('Makkelijke maandag, bakplaat!\nBomvol groenten en snel klaar🔥\n\nVoor 2 personen:\n10 kerstomaatjes\n1 gele ui\n1 blik witte bonen\n½ citroen\nOlijfolie\nPeper & zout\n\t1.\tVerwarm de oven voor op 200°C.\n\t2.\tLeg alles op een bakplaat.\n\n#bakplaat')).toEqual({ titel: 'Makkelijke maandag, bakplaat', pers: 2,
    ing: ['10 kerstomaatjes', '1 gele ui', '1 blik witte bonen', '½ citroen', 'Olijfolie', 'Peper & zout'], doe: ['Verwarm de oven voor op 200°C.', 'Leg alles op een bakplaat.'] });
  expect(lees('Pasta pesto\n250 g pasta\n2 el pesto\nKook de pasta.')).toEqual({ titel: 'Pasta pesto', pers: 0, ing: ['250 g pasta', '2 el pesto'], doe: ['Kook de pasta.'] });
});

test('alles op één regel, zoals TikTok het toont', () => {
  expect(lees('We zijn terug in de keuken! 🇮🇹 Vandaag maken we verse pesto! 🌿 Ingrediënten: • 3 plantjes basilicum • 100 gram pijnboompitten • 5 el olijfolie • Zout en peper naar smaak Buon appetito! 💚 Wie gaat dit proberen? 👇 #fy #recept').ing)
    .toEqual(['3 plantjes basilicum', '100 gram pijnboompitten', '5 el olijfolie', 'Zout en peper naar smaak']);
  expect(lees('Courgette uit de oven! Nodig: 200 g feta, 1 courgette, 1,5 dl room en 2 eieren. Bak 20 min op 200 graden. Eet smakelijk!')).toEqual({ titel: 'Courgette uit de oven', pers: 0,
    ing: ['200 g feta', '1 courgette', '1,5 dl room', '2 eieren'], doe: ['Bak 20 min op 200 graden.'] });
});

test('emoji als opsomming, cijfer-emoji als stapnummer en een onderdeel', () => {
  expect(lees('Snelle ramen 🍜\n🛒 Ingrediënten (2 personen):\n🥚 2 eieren\n🍜 200 g noedels\nVoor de topping:\nbosui\nsesamzaad\n👉 Bereiding:\n1️⃣ Kook de eieren 7 minuten\n2️⃣ Serveer met de topping\n\nVolg @kok voor meer! #ramen')).toEqual({ titel: 'Snelle ramen', pers: 2,
    ing: ['2 eieren', '200 g noedels', '# Voor de topping', 'bosui', 'sesamzaad'], doe: ['Kook de eieren 7 minuten', 'Serveer met de topping'] });
});

test('twee talen onder elkaar: alleen de eerste', () => {
  const r = lees('Bomboloni\nIngredienti\n40gr di burro\n500gr di farina\nImpastiamo tutto insieme e mettiamo a lievitare per circa 2 ore\nIngredienti per la crema\nLatte intero 500 g\nZucchero 130 g\nProcedimento\nMettiamo a bollire il latte con la buccia di limone\nInglese 🇬🇧\nIngredients\n40gr butter\n500gr flour\nWe knead everything together and let it rise for 2 hours');
  expect(r.ing).toEqual(['40gr di burro', '500gr di farina', '# Per la crema', 'Latte intero 500 g', 'Zucchero 130 g']);
  expect(r.doe).toEqual(['Impastiamo tutto insieme e mettiamo a lievitare per circa 2 ore', 'Mettiamo a bollire il latte con la buccia di limone']);
});

test('geen recept: niets verzinnen', () => {
  for (const t of ['🔥GEHAKTBALLEN!🔥 Met jus en puree! Wat wil je nog meer? #fy #recept', 'Vandaag laat ik zien hoe wij onze keuken hebben verbouwd! 3 weken werk, 2 klussers en 1 blije vrouw 😂', '', '#fy #foodtok', '😍😍😍'])
    expect({ t, ...lees(t) }).toMatchObject({ ing: [], doe: [] });
  expect(lees('🔥GEHAKTBALLEN!🔥 Met jus en puree!').titel).toBe('Gehaktballen');
  expect(Caption.read('Pinsa met pesto\nMeer op www.voorbeeldkeuken.be, groetjes!').sites).toEqual(['voorbeeldkeuken.be']);
});

/* ---------- In de app ---------- */
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
// Het bewerkscherm pakt state.draft meteen op en maakt hem leeg: hier onthouden wat erin stond
const onthoud = page => page.evaluate(() => { let d = state.draft; Object.defineProperty(state, 'draft', { configurable: true, get: () => d, set: v => { d = v; if (v) window.__draft = JSON.parse(JSON.stringify(v)); } }); });
const draft = page => page.evaluate(() => window.__draft);
async function server(page, antwoord) {
  await page.evaluate(({ antwoord, PIXEL }) => {
    window.__calls = [];
    Sync.status = () => ({ state: 'on', user: { id: 1, name: 'Test', onboarded: true }, me: { recipes: 3 } });
    Sync.call = async (action, body) => {
      __calls.push({ action, body });
      if (action === 'video_info') { if (antwoord.fout) throw new Error(antwoord.fout); return antwoord; }
      if (action === 'image') return { data: PIXEL };
      return action === 'inbox_list' ? [] : { ok: true };
    };
  }, { antwoord, PIXEL });
}
const plak = async (page, link) => { await page.evaluate(() => Importer.openSheet()); await page.fill('[name=url]', link); await page.click('#fetchBtn'); };
const RAMEN = { text: 'Snelle ramen 🍜\nIngrediënten:\n2 eieren\n200 g noedels\nBereiding:\nKook de noedels.\n<img src=x onerror=alert(1)>\n#ramen', author: 'kok.naam', image: 'https://a.cdninstagram.com/x.jpg', site: 'Instagram', url: 'https://www.instagram.com/reel/AbC12xyz/' };

test('link plakken: recept met foto, link en maker in het bewerkscherm', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await onthoud(page);
  await server(page, RAMEN);
  await plak(page, 'https://www.instagram.com/reel/AbC12xyz/?hvrq=abc');
  await expect.poll(() => hash(page)).toBe('#/new');
  await expect(page.locator('[name=title]')).toHaveValue('Snelle ramen');
  const d = await draft(page);
  expect(d).toMatchObject({ ingredients: '2 eieren\n200 g noedels', source: 'https://www.instagram.com/reel/AbC12xyz/' });
  expect(d.photo).toMatch(/^data:image/); expect(d.notes).toContain('@kok.naam op Instagram');
  expect(await page.evaluate(() => __calls.some(c => c.action === 'fetch'))).toBe(false);   // de pagina zelf wordt niet opgehaald
  expect(errors).toEqual([]);
});

test('geen recept onder de video: melden, en toch te bewaren met foto en link', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { ...RAMEN, site: 'TikTok', url: 'https://www.tiktok.com/@kok/video/7708736000419260000', text: 'Pinsa met pesto\nMeer op www.voorbeeldkeuken.be #pinsa' });
  await plak(page, 'Kijk deze video! https://vm.tiktok.com/ZGabcdefg/');
  await expect(page.locator('#addMsg')).toContainText('Onder deze video staat geen recept');
  await expect(page.locator('#addMsg a')).toHaveAttribute('href', 'https://voorbeeldkeuken.be');
  await expect(page.locator('#pasteText')).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('.add-sheet').scrollTop)).toBe(0);   // het venster schuift niet weg van de melding
  expect(await page.evaluate(() => __calls.find(c => c.action === 'video_info').body.url)).toBe('https://vm.tiktok.com/ZGabcdefg/');
  await page.click('#keepVideo');
  await expect(page.locator('[name=title]')).toHaveValue('Pinsa met pesto');
  expect(errors).toEqual([]);
});

test('geweigerd, oude server, te vaak en al bewaard: duidelijke melding', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  const zeg = async (antwoord, tekst) => {
    await server(page, antwoord);
    await plak(page, 'https://www.tiktok.com/@kok/video/7708736000419260000');
    await expect(page.locator('#addMsg')).toContainText(tekst);
    await page.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach(x => x.remove()));
  };
  await zeg({ blocked: true, site: 'TikTok', url: 'https://www.tiktok.com/@kok/video/7708736000419260000' }, 'nu niet op te halen bij TikTok');
  await zeg({ fout: 'Onbekende actie.' }, 'nu niet op te halen bij TikTok');
  await zeg({ fout: 'Je hebt vandaag al veel video’s opgehaald.' }, 'al veel video’s');
  await page.evaluate(async () => { await DB.put({ ...(await DB.get('x0')), id: 'v1', title: 'Al bewaard', source: 'https://www.instagram.com/reel/AbC12xyz/' }); await loadRecipes(); });
  await zeg(RAMEN, 'staat er al');
});

test('mislukte video: de server hoort alleen de site, niet welke video het was; bij een website wel het adres', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  const gemeld = async (link, antwoord) => {
    await server(page, antwoord);
    await page.evaluate(() => { const c = Sync.call; Sync.call = (a, b) => (a === 'fetch' ? c(a, b).then(() => ({ status: 403, url: b.url })) : c(a, b)); });
    await plak(page, link);
    await expect.poll(() => page.evaluate(() => __calls.find(c => c.action === 'import_fail')?.body)).toBeTruthy();
    await page.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach(x => x.remove()));
    return page.evaluate(() => { const { site, url, reason } = __calls.find(c => c.action === 'import_fail').body; return [site, url, reason]; });
  };
  const reel = 'https://www.instagram.com/reel/AbC12xyz/';
  expect(await gemeld(reel, { blocked: true, site: 'Instagram', url: reel })).toEqual(['instagram.com', '', 'blocked']);
  expect(await gemeld('vm.tiktok.com/ZGabcdefg/', { fout: 'De website reageert niet.' })).toEqual(['vm.tiktok.com', '', 'error']);
  expect(await gemeld('https://www.voorbeeldkeuken.nl/soep', {})).toEqual(['voorbeeldkeuken.nl', 'https://www.voorbeeldkeuken.nl/soep', 'blocked']);
});

test.describe('iPhone van voor iOS 16.4, die caption.js niet kan lezen', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/caption.js*', r => r.fulfill({ contentType: 'text/javascript', body: "'use strict'; const Caption = (() => { return /(?<oeps/; })();" }));
    await openApp(page, { recipes: 1 });
    expect(await page.evaluate(() => typeof Caption)).toBe('undefined');
    await onthoud(page);
  });
  for (const [naam, tekst, wil] of [
    ['met kopjes', 'Soep\nIngrediënten\n1 ui\n2 wortels\nBereiding\nKook alles.', { title: 'Soep', ingredients: '1 ui\n2 wortels', steps: 'Kook alles.' }],
    ['zonder kopjes, zoals in 1.84', 'Pasta pesto\n250 g pasta\n2 el pesto\nKook de pasta.', { title: 'Pasta pesto', steps: '250 g pasta\n2 el pesto\nKook de pasta.' }],
  ]) test(`tekst plakken ${naam}`, async ({ page }) => {
    await page.evaluate(() => Importer.openSheet());
    await page.click('#showText'); await page.fill('#pasteText', tekst); await page.click('#textBtn');
    await expect.poll(() => hash(page)).toBe('#/new');
    expect(await draft(page)).toMatchObject(wil);
  });
  test('videolink met kopjes in de tekst', async ({ page }) => {
    await server(page, RAMEN);
    await plak(page, 'https://www.instagram.com/reel/AbC12xyz/');
    await expect.poll(() => hash(page)).toBe('#/new');
    expect(await draft(page)).toMatchObject({ title: 'Snelle ramen 🍜', ingredients: '2 eieren\n200 g noedels', source: 'https://www.instagram.com/reel/AbC12xyz/' });
  });
  test('videolink zonder kopjes: melden, en niets kwijt bij bewaren', async ({ page }) => {
    await server(page, { ...RAMEN, text: 'Pasta pesto\n250 g pasta\n2 el pesto\nKook de pasta.' });
    await plak(page, 'https://www.instagram.com/reel/AbC12xyz/');
    await expect(page.locator('#addMsg')).toContainText('Onder deze video staat geen recept');
    await page.click('#keepVideo');
    await expect.poll(() => hash(page)).toBe('#/new');
    expect((await draft(page)).steps).toBe('250 g pasta\n2 el pesto\nKook de pasta.');
  });
});

test('tekst van een video plakken in Recepttekst plakken', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await onthoud(page);
  await page.evaluate(() => Importer.openSheet());
  await page.click('#showText');
  await page.fill('#pasteText', 'Pasta pesto\n250 g pasta\n2 el pesto\nKook de pasta.\n#pasta #recept');
  await page.click('#textBtn');
  await expect.poll(() => hash(page)).toBe('#/new');
  expect(await draft(page)).toMatchObject({ title: 'Pasta pesto', ingredients: '250 g pasta\n2 el pesto', steps: 'Kook de pasta.' });
  expect(errors).toEqual([]);
});

test('video gedeeld met de iPhone-opdracht: ook de tekst onder de video', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await onthoud(page);
  await server(page, RAMEN);
  await page.evaluate(async () => { const c = Sync.call; Sync.call = (a, b) => (a === 'inbox_list' ? Promise.resolve([{ id: 5, data: { url: 'https://www.instagram.com/reel/AbC12xyz/', title: 'Instagram' } }]) : c(a, b)); location.hash = '#/'; await Importer.checkInbox(); });
  await page.click('#inboxOpen');
  await expect.poll(() => hash(page)).toBe('#/new');
  const d = await draft(page);
  expect([d.title, d._inboxId, d.photo.slice(0, 10)]).toEqual(['Snelle ramen', 5, 'data:image']);
});

/* ---------- Gevallen van de tester ---------- */

test('hashtag als woord in een zin: het ingrediënt blijft staan', () => {
  const r = lees('Snelle #pasta met #pesto\nIngrediënten:\n250 g #volkoren pasta\n2 el #pesto\n100 g #feta\nBereiding:\nKook de #pasta en roer de #pesto erdoor.\n#makkelijk');
  expect(r.ing).toEqual(['250 g volkoren pasta', '2 el pesto', '100 g feta']);
  expect(r.doe).toEqual(['Kook de pasta en roer de pesto erdoor.']);
});

test('ingrediënten zonder hoeveelheid in een opsomming verdwijnen niet', () => {
  expect(lees('Rijst met ei\n• rijst\n• 2 eieren\n• sojasaus\n• bosui\nKook de rijst en bak het ei.').ing).toEqual(['rijst', '2 eieren', 'sojasaus', 'bosui']);
});

test('hoeveelheid achteraan zonder kopje: alle ingrediënten in de lijst', () => {
  expect(lees('Tiramisù velocissimo\nMascarpone 250 g\nUova 2\nZucchero 50 g\nSavoiardi 200 g\nMontate le uova con lo zucchero e fate gli strati.').ing)
    .toEqual(['Mascarpone 250 g', 'Uova 2', 'Zucchero 50 g', 'Savoiardi 200 g']);
});

test('korte stappen zonder kopje horen niet bij de ingrediënten', () => {
  const r = lees('Wentelteefjes\n2 eieren\n100 ml melk\n4 sneetjes brood\nKlop alles.\nWeek brood.\nBak goudbruin.');
  expect(r.ing).toEqual(['2 eieren', '100 ml melk', '4 sneetjes brood']);
  expect(r.doe).toEqual(['Klop alles.', 'Week brood.', 'Bak goudbruin.']);
});

test('Engels, alles achter elkaar op één regel: uit elkaar gehaald en niet vertaald', () => {
  const r = lees('Baked Greek Salmon with Peppers, Capers and Feta- so easy in one pan Ingredients: 4 Salmon Filets 10 oz cherry/grape tomatoes 1/2 cup @merkolijf Kalamata olives 1 whole red onion 1/4 cup olive oil 3-4 thyme sprigs 3 garlic cloves, crushed 2 tsp salt Black pepper, to taste 1/4 cup white wine Grilled lemon, for garnish Parsley leaves, for garnish Method: 1. Preheat oven at 425 F; 2. Add tomatoes, onion and garlic to a baking dish; roast for about 20 minutes; 3. Roast for another 12 minutes and enjoy with some lemon! #bakedsalmon #onepan');
  expect(r).toEqual({ titel: 'Baked Greek Salmon with Peppers, Capers and Feta', pers: 0,
    ing: ['4 Salmon Filets', '10 oz cherry/grape tomatoes', '1/2 cup Kalamata olives', '1 whole red onion', '1/4 cup olive oil', '3-4 thyme sprigs', '3 garlic cloves, crushed', '2 tsp salt', 'Black pepper, to taste', '1/4 cup white wine', 'Grilled lemon, for garnish', 'Parsley leaves, for garnish'],
    doe: ['Preheat oven at 425 F', 'Add tomatoes, onion and garlic to a baking dish; roast for about 20 minutes', 'Roast for another 12 minutes and enjoy with some lemon!'] });
});

test('Duits, Frans en Italiaans', () => {
  expect(lees('Käsespätzle Pfanne🧀✨ Cremige Spätzle mit saftigem Hähnchen in einer würzigen Soße. Zutaten • 300-400 g Hähnchenbrust • Spätzle (ca. 350g) • 4 Knoblauchzehen • Sahne ( 250 ml) • Petersilie zum Garnieren #chicken #nudeln')).toEqual({ titel: 'Käsespätzle Pfanne', pers: 0,
    ing: ['300-400 g Hähnchenbrust', 'Spätzle (ca. 350g)', '4 Knoblauchzehen', 'Sahne (250 ml)', 'Petersilie zum Garnieren'], doe: [] });
  expect(lees('Käsespätzle\nZutaten:\n300 g Mehl\n3 Eier\nZubereitung:\nMehl und Eier verrühren.\nSpätzle kochen.\nGuten Appetit!\nFolgt mir für mehr!').doe).toEqual(['Mehl und Eier verrühren.', 'Spätzle kochen.']);
  expect(lees('Gratin\nIngrédients :\n1 kg de pommes de terre\n50 cl de crème\nÉtapes :\nCoupez les pommes de terre.\nEnfournez 1 heure.')).toMatchObject({ ing: ['1 kg de pommes de terre', '50 cl de crème'], doe: ['Coupez les pommes de terre.', 'Enfournez 1 heure.'] });
  expect(lees('Crêpes\nIl vous faut :\n250 g de farine\n4 œufs\nLa recette :\nMélangez la farine et les œufs.')).toMatchObject({ ing: ['250 g de farine', '4 œufs'], doe: ['Mélangez la farine et les œufs.'] });
  expect(lees('Pasta al limone\nCosa serve:\n400 g di pasta\n2 limoni\nCome si fa:\nCuocete la pasta.')).toMatchObject({ ing: ['400 g di pasta', '2 limoni'], doe: ['Cuocete la pasta.'] });
});

test('vlaggetjes als scheiding: één taal, en liever Nederlands', () => {
  const nl = '🇳🇱\n• 2 avocado’s\n• 1 limoen\nPrak de avocado.', en = '🇬🇧\n• 2 avocados\n• 1 lime\nMash the avocado.';
  for (const t of [`Guacamole\n${nl}\n${en}`, `Guacamole\n${en}\n${nl}`]) expect(lees(t)).toEqual({ titel: 'Guacamole', pers: 0, ing: ['2 avocado’s', '1 limoen'], doe: ['Prak de avocado.'] });
});

test('stappen met streepjes na een witregel, en tijd en oventemperatuur zijn geen ingrediënt', () => {
  expect(lees('Bananenbrood\n- 3 rijpe bananen\n- 200 g havermout\n- 2 eieren\n\n- Prak de bananen\n- Meng alles\n- 45 min op 175 graden')).toMatchObject({ ing: ['3 rijpe bananen', '200 g havermout', '2 eieren'], doe: ['Prak de bananen', 'Meng alles', '45 min op 175 graden'] });
  const c = Caption.read('Lasagne\n⏱️ 45 min\n👥 4 personen\n🔥 180 graden\nIngrediënten:\n500 g gehakt\n12 lasagnebladen\nBereiding:\nBak het gehakt.');
  expect([c.servings, c.ingredients, c.notes]).toEqual([4, ['500 g gehakt', '12 lasagnebladen'], ['45 min · 180 graden']]);
  expect(lees('Cake\nIngrediënten:\n- 200 g bloem\n- Rasp van 1 citroen\n- Mix van noten en zaden\nBereiding:\n- Meng alles.').ing).toEqual(['200 g bloem', 'Rasp van 1 citroen', 'Mix van noten en zaden']);
});

test('alles op één regel met komma’s, en een onderdeel zonder kopje erboven', () => {
  expect(lees('Snelle pasta voor 2 personen: 200 g pasta, 1 courgette, 100 g spekjes. Kook de pasta. Meng alles.')).toEqual({ titel: 'Snelle pasta', pers: 2, ing: ['200 g pasta', '1 courgette', '100 g spekjes'], doe: ['Kook de pasta.', 'Meng alles.'] });
  expect(lees('Wraps\nVoor de saus:\n100 g yoghurt\n1 teen knoflook\nVoor de vulling:\n300 g kip\n\nBak de kip en vul de wraps.').ing).toEqual(['# Voor de saus', '100 g yoghurt', '1 teen knoflook', '# Voor de vulling', '300 g kip']);
});

test('reclame vooraf, kortingscode en cijfers zonder recept', () => {
  expect(lees('AD | Met mijn kortingscode KOK10 krijg je korting!\nRomige pompoensoep 🎃\nIngrediënten:\n1 pompoen\n1 ui\nBereiding:\nKook alles gaar.\nGebruik code KOK10 bij de webshop')).toMatchObject({ titel: 'Romige pompoensoep', doe: ['Kook alles gaar.'] });
  expect(lees('FULL RECIPE below 👇 Creamy Tuscan Chicken\nIngredients:\n2 chicken breasts\n1 cup cream\nMethod:\nSear the chicken.').titel).toBe('Creamy Tuscan Chicken');
  expect(lees('Onze tuin is af!\n3 weken werk\n2 kuub aarde\n40 planten\n1 blije hond')).toMatchObject({ ing: [], doe: [] });
});

// Een gewone recepttekst die al goed gelezen werd, mag door een hashtag ergens op de pagina niet anders worden
test('Allerhande-tekst met een hashtag erin blijft hetzelfde recept', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const tekst = require('fs').readFileSync(require('path').join(__dirname, 'allerhande-voorbeeld.txt'), 'utf8');
  const [oud, nieuw] = await page.evaluate(t => [Importer.fromText(t), Importer.fromPaste(t + '\n#stamppot\n')], tekst);
  expect([nieuw.title, nieuw.ingredients, nieuw.steps]).toEqual([oud.title, oud.ingredients, oud.steps]);
});

test('hele webpagina met alleen ingrediënten: naam en lijst blijven zoals ze waren', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const tekst = 'Home\nRecepten\nNieuwsbrief\nStamppot\nEen heerlijke winterse stamppot waar iedereen blij van wordt, ook de kinderen.\n30 min. bereiden\nIngrediënten\n1 kg aardappelen\n500 g boerenkool\n1 rookworst\nVoedingswaarden\nenergie 600 kcal\nAlgemeen\nAllergenen: melk';
  const d = await page.evaluate(t => Importer.fromPaste(t), tekst);
  expect(d.title).toBe('Stamppot');
  expect(d.ingredients).toBe('1 kg aardappelen\n500 g boerenkool\n1 rookworst');
});

test('html in de tekst onder de video wordt niet uitgevoerd, ook niet na bewaren', async ({ page }) => {
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { ...RAMEN, text: 'Soep <img src=x onerror="window.__x=1">\nIngrediënten:\n<svg onload="window.__x=1">\n2 eieren\nBereiding:\n<script>window.__x=1</script> Kook.' });
  await plak(page, RAMEN.url);
  await expect.poll(() => hash(page)).toBe('#/new');
  await page.locator('button[type=submit], #saveBtn').first().click();
  await expect.poll(() => hash(page)).toMatch(/^#\/r\//);
  expect(await page.evaluate(() => window.__x || 0)).toBe(0);
  expect(errors).toEqual([]);
});

test('niets kwijt: lange tekst zonder recept gaat naar de notities', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await onthoud(page);
  const verhaal = 'Mijn oma maakte dit vroeger elke zondag voor ons. '.repeat(30) + 'Einde.';
  await server(page, { ...RAMEN, text: 'Oma’s stoof\n' + verhaal });
  await plak(page, RAMEN.url);
  await page.click('#keepVideo');
  expect((await draft(page)).notes).toContain('Einde.');
});

test('twee keer tikken haalt één keer op, en na sluiten spring je niet naar het recept', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await server(page, RAMEN);
  await page.evaluate(() => { const c = Sync.call; Sync.call = async (a, b) => { const r = await c(a, b); if (a === 'video_info') await new Promise(z => setTimeout(z, 500)); return r; }; });
  await plak(page, 'Kijk www.instagram.com/reel/AbC12xyz/');
  await page.press('[name=url]', 'Enter'); await page.press('[name=url]', 'Enter');
  await page.evaluate(() => document.querySelector('.sheet-backdrop [data-close], .sheet [data-close]').click());
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => __calls.filter(c => c.action === 'video_info').map(c => c.body.url))).toEqual(['https://www.instagram.com/reel/AbC12xyz/']);
  expect(await hash(page)).not.toBe('#/new');
});

test('postvak: geweigerd blijft staan, en zelf geplakte tekst krijgt de link mee', async ({ page }) => {
  await openApp(page, { recipes: 1 });
  await onthoud(page);
  await server(page, { blocked: true, site: 'Instagram', url: RAMEN.url });
  await page.evaluate(async url => { const c = Sync.call; Sync.call = (a, b) => (a === 'inbox_list' ? Promise.resolve([{ id: 5, data: { url, title: 'Instagram' } }]) : c(a, b)); location.hash = '#/'; await Importer.checkInbox(); }, RAMEN.url);
  await page.click('#inboxOpen');
  await expect(page.locator('#addMsg')).toContainText('op te halen bij Instagram');
  expect(await page.evaluate(() => __calls.some(c => c.action === 'inbox_delete'))).toBe(false);
  await page.fill('#pasteText', 'Pasta pesto\n250 g pasta\n2 el pesto\nKook de pasta.');
  await page.click('#textBtn');
  await expect.poll(() => hash(page)).toBe('#/new');
  expect(await draft(page)).toMatchObject({ source: RAMEN.url, _inboxId: 5, ingredients: '250 g pasta\n2 el pesto' });
});

/* ---------- Tester, ronde 2 ---------- */

test('onderdeelkopje dat met De of En begint is geen andere taal: niets valt weg', () => {
  const r = lees('Burgers\nIngrediënten:\n500 g gehakt\n4 broodjes\nDe saus:\n3 el mayonaise\n1 el mosterd\nBereiding:\nBak de burgers.\nMeng de saus.');
  expect(r.ing).toEqual(['500 g gehakt', '4 broodjes', '# De saus', '3 el mayonaise', '1 el mosterd']);
  expect(r.doe).toEqual(['Bak de burgers.', 'Meng de saus.']);
  expect(lees('Traybake\nIngrediënten:\n600 g aardappel\n1 ui\nBereiding:\nSnijd alles.\nDe oven in.\n30 minuten bakken.').doe).toEqual(['Snijd alles.', 'De oven in.', '30 minuten bakken.']);
});

test('een bereik met spaties houdt beide getallen', () => {
  expect(lees('Soep\nIngrediënten:\n2 - 3 el olie\n1 - 2 tenen knoflook\nBereiding:\nFruit de knoflook.').ing).toEqual(['2 - 3 el olie', '1 - 2 tenen knoflook']);
});

test('alles op één regel met kopjes in kleine letters', () => {
  const r = lees('easy tuna pasta ingredients: 200g pasta, 1 can tuna, 2 tbsp mayo method: boil pasta. mix it all.');
  expect(r.ing).toEqual(['200g pasta', '1 can tuna', '2 tbsp mayo']);
  expect(r.doe.length).toBeGreaterThan(0);
});

test('warm water en stir fry sauce zijn ingrediënten, geen stap', () => {
  expect(lees('Flatbread\nIngredients:\n300g flour\nwarm water to knead\nstir fry sauce\nsalt\nMethod:\nKnead and fry.').ing).toEqual(['300g flour', 'warm water to knead', 'stir fry sauce', 'salt']);
});

test('korte stappen met het werkwoord achteraan staan niet bij de ingrediënten', () => {
  expect(lees('Pompoensoep\nIngrediënten:\n1 pompoen\n1 ui\n500 ml bouillon\n\nUi fruiten.\nPompoen toevoegen.\nAlles pureren.').ing).toEqual(['1 pompoen', '1 ui', '500 ml bouillon']);
});

test('hele webpagina met reacties eronder: de naam en de ingrediënten blijven', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const tekst = 'Home\nRecepten\nStamppot\nEen heerlijke winterse stamppot waar iedereen blij van wordt, ook de kinderen.\nIngrediënten\n1 kg aardappelen\n500 g boerenkool\n1 rookworst\nVoedingswaarden\nenergie 600 kcal\nReacties\nLekker! Ik kook de aardappelen altijd in bouillon, doe dat ook eens.\nVoeg er 2 el mosterd aan toe.';
  expect(await page.evaluate(t => Importer.fromPaste(t).title, tekst)).toBe('Stamppot');
});

test('tweeduizend verzonnen recepten in allerlei vormen: alles komt op de goede plek', () => {
  const maak = require('./videotekst.js'), kaal = s => s.toLowerCase().replace(/[.!]+(?=\s|$)/g, '').replace(/\s+/g, ' ').trim(), fout = [];
  for (let n = 1; n <= 2000; n++) {
    const m = maak(n * 7919), r = lees(m.tekst);
    // In een rijtje met komma's kan '3 tomaten, in blokjes' niet anders dan geknipt worden: daar telt alleen of alles er staat
    const zelf = a => (m.komma ? kaal(a.join(', ')) : a.map(kaal).join('|'));
    if (zelf(r.ing) !== zelf(m.ingredienten) || kaal(r.doe.join(' ')) !== kaal(m.stappen.join(' ')) || kaal(r.titel) !== kaal(m.titel)) fout.push({ tekst: m.tekst, ...r });
  }
  expect(fout.slice(0, 3)).toEqual([]);
});

test('vierduizend rijtjes in alle schrijfwijzen: elk getal blijft bij zijn eigen ingrediënt', () => {
  const { schrijfwijze } = require('./videotekst.js'), kaal = s => s.toLowerCase().replace(/[\s.]+/g, ''), fout = [];
  for (let n = 1; n <= 4000; n++) {
    const m = schrijfwijze(n * 7919), r = lees(m.tekst);
    if (r.ing.length && !m.items.every(x => r.ing.some(l => kaal(l).includes(kaal(x.naam)) && kaal(l).includes(kaal(x.qty)) && m.items.filter(y => kaal(l).includes(kaal(y.naam))).length === 1))) fout.push({ tekst: m.tekst, ing: r.ing });
    else if (!r.ing.length) fout.push({ tekst: m.tekst, leeg: true });
  }
  expect(fout.length + ' ' + JSON.stringify(fout.slice(0, 2))).toBe('0 []');
});

test('stappen zonder kopje, ingrediënten die op een stap lijken en praatjes met een getal: elk op de goede plek', () => {
  const R = require('./videoregels.js'), kaal = s => s.toLowerCase().replace(/[.\s]+/g, ''), fout = [];
  for (const kop of ['Ingrediënten:\n', '']) {
    for (const punt of ['', '.']) for (const x of R.stappen) {
      const r = lees('Tomatensoep\n' + kop + '500 g tomaten\n1 ui\n500 ml bouillon\n2 el olie\n' + x + punt + '\nMeng alles goed door elkaar' + punt);
      if (r.ing.length !== 4 || !kaal(r.doe.join(' ')).includes(kaal(x))) fout.push(['stap', x, r.ing.slice(4)]);
    }
    for (const streep of ['', '- ']) for (const x of R.ingredienten) {
      const r = lees('Curry\n' + kop + ['200 g rijst', '2 uien', x, '3 el olie', '1 tl zout'].map(y => streep + y).join('\n') + '\n\nMeng alles goed door elkaar.');
      if (r.ing.length !== 5) fout.push(['ingredient', x, r.ing]);
    }
  }
  for (const lijst of ['boter 200 g\nsuiker 150 g\nbloem 300 g', '200 g boter\n150 g suiker\n300 g bloem', 'boter: 200 g\nsuiker: 150 g\nbloem: 300 g']) for (const x of R.praatjes) {
    const r = lees('Koekjes\n' + x + '\n' + lijst + '\nMeng en bak 12 min.');
    if (r.ing.length !== 3) fout.push(['praatje', x, r.ing]);
  }
  expect(fout).toEqual([]);
});

test('geen taal, geen tijd en geen aantal: wat op een kopje of hoeveelheid lijkt', () => {
  expect(lees('Omelette Ingredients: 3 to 4 eggs 1 tbsp 5 spice powder 2 (15 oz) cans beans juice of 1 lemon Method: Whisk. Fry until golden.')).toMatchObject({ ing: ['3 to 4 eggs', '1 tbsp 5 spice powder', '2 (15 oz) cans beans', 'juice of 1 lemon'], doe: ['Whisk.', 'Fry until golden.'] });
  expect(lees('Kokosmacarons\nNodig:\n200 g kokos\n3 eiwitten\nsnufje zout\n\nMeng alles en bak 15 min.').ing).toEqual(['200 g kokos', '3 eiwitten', 'snufje zout']);
  expect(lees('3 ingredient pancakes! 🥞 2 eggs, 1 banana, 50g oats. Blend, fry, enjoy!')).toMatchObject({ titel: '3 ingredient pancakes', ing: ['2 eggs', '1 banana', '50g oats'] });
  expect(lees('Mijn top 5 keukenspullen\n1. goed mes\n2. snijplank\n3. pan\n4. maatbeker\n5. garde')).toMatchObject({ ing: [], doe: [] });
  expect(lees('Bami (4 pers.)\n250 gr mie\n400 gr kipdij\nWok de kip gaar.')).toMatchObject({ titel: 'Bami', pers: 4, ing: ['250 gr mie', '400 gr kipdij'] });
});

test('twee sauzen onder elkaar, tips bij de notities, praatjes achter de laatste stap ook', () => {
  expect(lees('Twee sauzen\nKnoflooksaus:\n200 g yoghurt\n2 tenen knoflook\nMeng alles door elkaar.\n\nCocktailsaus:\n100 g mayonaise\n2 el ketchup\nRoer glad.')).toMatchObject({
    ing: ['# Knoflooksaus', '200 g yoghurt', '2 tenen knoflook', '# Cocktailsaus', '100 g mayonaise', '2 el ketchup'], doe: ['Meng alles door elkaar.', '# Cocktailsaus', 'Roer glad.'] });
  const c = Caption.read('Hummus\nIngrediënten:\n1 blik kikkererwten\n2 el tahin\nTip: gebruik wat vocht uit het blik.\nBereiding:\n1. Mix alles glad. Wat zou jij erbij eten? 👇 Volg @kok voor meer');
  expect([c.ingredients, c.steps, c.notes]).toEqual([['1 blik kikkererwten', '2 el tahin'], ['Mix alles glad.'], ['Tip: gebruik wat vocht uit het blik.', 'Wat zou jij erbij eten?']]);
});

test('eigen kopje met een hekje blijft een kopje bij plakken', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const d = await page.evaluate(() => Importer.fromPaste('Wraps\nIngrediënten\n300 g kip\n#Voor de saus\n100 g #volle yoghurt\nBereiding\nBak de kip.'));
  expect(d.ingredients).toBe('300 g kip\n#Voor de saus\n100 g volle yoghurt');
});

/* ---------- Tester, ronde 3 ---------- */

test('een stap die op een oproep lijkt blijft staan', () => {
  expect(lees('Meringue\nIngrediënten:\n3 eiwitten\n150 g suiker\nBereiding:\nSla het eiwit stijf.\nBak 1 uur.\nDeel deze in 8 porties.').doe).toEqual(['Sla het eiwit stijf.', 'Bak 1 uur.', 'Deel deze in 8 porties.']);
  expect(lees('Ramen\nIngredients:\n2 packs noodles\n2 eggs\nMethod:\nFollow the packet instructions for the noodles.\nTop with the eggs.').doe).toEqual(['Follow the packet instructions for the noodles.', 'Top with the eggs.']);
});

test('ingrediënten die met whole beginnen blijven staan', () => {
  expect(lees('Porridge\nIngredients:\n50g oats\nwhole milk\nwhole almonds\nhoney\nMethod:\nCook gently.').ing).toEqual(['50g oats', 'whole milk', 'whole almonds', 'honey']);
});

test('eiwit, protein en kcal achter een ingrediënt: het blijft een ingrediënt', () => {
  expect(lees('Macarons\nIngrediënten:\n100 g eiwit\n120 g amandelmeel\nBereiding:\nKlop het eiwit stijf.').ing).toEqual(['100 g eiwit', '120 g amandelmeel']);
  expect(lees('Protein ice cream\nIngredients:\n30g protein\n1 frozen banana\nMethod:\nBlend it all.').ing).toEqual(['30g protein', '1 frozen banana']);
  expect(lees('Wrap\nIngredients:\n1 tortilla (180 kcal)\n150g chicken breast (165 kcal)\nlettuce\nMethod:\nFill the wrap.').ing).toEqual(['1 tortilla (180 kcal)', '150g chicken breast (165 kcal)', 'lettuce']);
});

test('een onderdeel met de ingrediënten achter de dubbele punt komt niet bij de bereiding', () => {
  expect(lees('Kapsalon\nIngrediënten:\n800 g friet\nSaus: 3 el mayo, 2 el yoghurt, 1 teen knoflook\nBereiding:\nBak de friet.').doe).toEqual(['Bak de friet.']);
});

test('webpagina zonder kopje Bereiding: de naam blijft die van het recept', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const tekst = 'Home\nStamppot\nIngrediënten\n1 kg aardappelen\n500 g boerenkool\nKook de aardappelen 20 minuten.\nStamp alles fijn.\nReacties\nLekker!';
  expect(await page.evaluate(t => Importer.fromPaste(t).title, tekst)).toBe('Stamppot');
});

/* ---------- Bij twijfel gaat er niets weg ---------- */

test('een vreemde regel tussen het recept verdwijnt nooit, en de rest van het recept blijft heel', () => {
  const maak = require('./videotekst.js'), woorden = s => s.toLowerCase().match(/\p{L}{3,}|\d+|[½¼¾]/gu) || [], fout = [];
  const VREEMD = ['Deel het deeg in 4 stukken.', 'Bewaar het restant in de koelkast.', 'Like a pro: draai de pan halverwege.', 'Wat overblijft kan in de vriezer.', 'Volg de aanwijzingen op het pak.', 'Laat het gerecht even op temperatuur komen.', 'Zuurkool mag ook', 'De korst:', 'En nu het geheim', 'Save some pasta water.', 'Follow the instructions on the packet.', 'whole milk', 'Whole grain mustard', '100 g eiwit', '30 g protein powder', '2 - 3 druppels tabasco', 'Extra: feta, rozijnen, munt', 'Oven 180 graden', 'Bereid 1 dag van tevoren', 'Voor 12 stuks', '(of gebruik kokosmelk)', 'per portie ongeveer 420 kcal', 'Italiaanse kruiden', 'French mustard', 'Sla (gewassen)', 'Kom kommer', 'NB. bevat noten!', 'Let op: het deeg plakt.', 'Tip van oma: beetje suiker erbij', '~ 25 minuten', 'Totale tijd 1 uur en 10 minuten', 'Allergenen: gluten, melk', 'Zie foto 3', 'Enjoy the crispy edges while they are hot and fresh.', 'Geniet van een langzaam gegaarde saus die urenlang pruttelt.', 'Kun je geen venkel vinden?', '1 hele kabeljauw', 'Stap 2 kun je overslaan', 'Who knew cabbage could taste like this', 'Code rood: heet!'];
  for (let n = 1; n <= 3000; n++) {
    const m = maak(n * 31337), regels = m.tekst.split('\n');
    if (regels.length < 4) continue;
    const vreemd = VREEMD[n % VREEMD.length];
    regels.splice(1 + (n * 7) % regels.length, 0, vreemd);
    const c = Caption.read(regels.join('\n')), uit = [c.title, c.description, ...c.ingredients, ...c.steps, ...c.notes].join(' ');
    const tel = new Map(); for (const w of woorden(uit)) tel.set(w, (tel.get(w) || 0) + 1);
    const mis = woorden(vreemd).filter(w => /\p{L}/u.test(w) && !tel.has(w));
    for (const w of woorden([...m.ingredienten.filter(x => x[0] !== '#'), ...m.stappen].join(' '))) { const x = tel.get(w) || 0; if (x) tel.set(w, x - 1); else mis.push(w); }
    if (mis.length) fout.push({ tekst: regels.join('\n'), mis });
  }
  expect(fout.slice(0, 3)).toEqual([]);
});

test('zinnen die op een oproep lijken blijven stappen; echte oproepen komen bij de notities, alleen vaste kreten gaan weg', () => {
  const pizza = ['Deel het deeg in 4.', 'Laat het deeg 1 uur rijzen.', 'Bewaar het deeg tot morgen.', 'Like a pro: draai de pizza halverwege.', 'Ga door tot de bodem krokant is.', 'Wat je over hebt, vries je in.', 'Wie van pittig houdt, doet er chili bij.', 'Deel deze in 8 porties.'];
  const r = Caption.read('Pizza\nIngrediënten:\n500 g bloem\n300 ml water\nBereiding:\n' + pizza.join('\n') + '\nSla dit recept op voor later!\nDeel deze post met een vriend\nVolg @kok voor meer\nGebruik code KOK10\nWie gaat dit maken?\nEet smakelijk!');
  expect([r.steps, r.servings]).toEqual([pizza, 0]);
  expect(r.notes).toEqual(['Deel deze post met een vriend', 'Gebruik code KOK10', 'Wie gaat dit maken?']);
});

test('een tweede recept in dezelfde tekst staat bij de notities', () => {
  const r = Caption.read('Twee recepten vandaag!\nHummus\nIngrediënten:\n1 blik kikkererwten\n2 el tahin\nBereiding:\nMix alles.\nTzatziki\nIngrediënten:\n200 g yoghurt\n1 komkommer\nBereiding:\nRasp de komkommer.');
  expect(r.ingredients).toEqual(['1 blik kikkererwten', '2 el tahin']);
  expect(r.notes).toEqual(expect.arrayContaining(['200 g yoghurt', '1 komkommer', 'Rasp de komkommer.', 'Hummus']));
});

test('kopjes in hoofdletters, een lijst zonder hoeveelheden en een pijltje op één regel', () => {
  expect(lees('Lasagna\nINGREDIENTS\n1 lb beef\n1 onion\nWHITE SAUCE\n2 tbsp butter\n2 cups milk\nMETHOD\nBrown the beef.').ing).toEqual(['1 lb beef', '1 onion', '# White sauce', '2 tbsp butter', '2 cups milk']);
  expect(lees('Chicken alfredo\n- chicken\n- fettuccine\n- cream\n- garlic\nCook the pasta and stir everything together.')).toMatchObject({ ing: ['chicken', 'fettuccine', 'cream', 'garlic'], doe: ['Cook the pasta and stir everything together.'] });
  expect(lees('Ovenpasta 😍 500 g cherrytomaten 1 boursin 250 g pasta scheutje olie 👉 alles in een ovenschaal, 25 min op 200 graden')).toMatchObject({ titel: 'Ovenpasta', ing: ['500 g cherrytomaten', '1 boursin', '250 g pasta', 'scheutje olie'], doe: ['Alles in een ovenschaal, 25 min op 200 graden'] });
});

/* ---------- Tester, ronde 4: niets mag helemaal verdwijnen ---------- */

const alles = t => { const c = Caption.read(t); return [c.title, c.description, ...c.ingredients, ...c.steps, ...c.notes].join('\n'); };
const soep = stap => `Soep\nIngrediënten:\n1 pompoen\n500 g wortel\nBereiding:\nSnijd de groente.\n${stap}\nPureer alles.`;

test('gewone kookzinnen die op een oproep lijken staan nog ergens', () => {
  const zinnen = ['Liefst een nacht in de koelkast laten opstijven.', 'Drop a tablespoon of dough onto the tray.', 'Share it between 4 bowls.', 'For more flavour, add lime juice.',
    'Kijk op de verpakking voor de kooktijd.', 'Deel het met een mes in vieren.', 'Stuur het deeg door de machine.', 'Sla op in de koelkast.', 'Bewaar voor straks 2 el saus.', 'Wie wil strooit er kaas over.'];
  expect(zinnen.filter(z => !alles(soep(z)).includes(z.replace(/\.$/, '')))).toEqual([]);
});

test('een vraag over het recept op een eigen regel staat nog ergens', () => {
  expect(alles(soep('Heb je geen bouillon?\nGebruik water met zout.'))).toContain('Heb je geen bouillon?');
});

test('een vlaggetje als versiering of een regel "En:" laat de rest niet verdwijnen', () => {
  expect(alles('Carbonara\nIngredienti:\n200 g spaghetti\n2 uova\n🇮🇹\nProcedimento:\nCuocete la pasta.')).toContain('Cuocete la pasta');
  expect(alles('Salade\nIngrediënten:\n2 tomaten\n1 komkommer\nEn:\n50 g feta\nBereiding:\nMeng alles.')).toContain('50 g feta');
});

test('een andere taal of een tweede recept eronder: naar de notities, en een vlaggetje als versiering verandert niets', () => {
  const r = Caption.read('Tzatziki\nIngrediënten:\n500 g yoghurt\n1 komkommer\nBereiding:\nRasp de komkommer.\n🇬🇧\nIngredients:\n500 g yogurt\n1 cucumber\nMethod:\nGrate the cucumber.');
  expect([r.ingredients, r.steps]).toEqual([['500 g yoghurt', '1 komkommer'], ['Rasp de komkommer.']]);
  expect(r.notes).toEqual(expect.arrayContaining(['500 g yogurt', '1 cucumber', 'Grate the cucumber.']));
  expect(lees('Carbonara\nIngredienti:\n200 g spaghetti\n2 uova\n🇮🇹\nProcedimento:\nCuocete la pasta.')).toMatchObject({ ing: ['200 g spaghetti', '2 uova'], doe: ['Cuocete la pasta.'] });
  expect(lees('Taart\nIngrediënten deeg:\n200 g bloem\n100 g boter\nBereiding:\nKneed het deeg.\nIngrediënten vulling:\n4 appels\n50 g suiker\nBereiding:\nVul de taart.')).toMatchObject({ ing: ['# Deeg', '200 g bloem', '100 g boter', '# Vulling', '4 appels', '50 g suiker'], doe: ['Kneed het deeg.', '# Vulling', 'Vul de taart.'] });
});

test('regels van twee recepten door elkaar gehusseld: elk woord en elke hoeveelheid staat nog ergens', () => {
  const maak = require('./videotekst.js'), woorden = s => s.toLowerCase().match(/\p{L}{2,}|\d+(?=\s*\p{L})|[½¼¾]/gu) || [], fout = [];
  let seed = 7; const R = n => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
  for (let n = 1; n <= 1500; n++) {
    const twee = [maak(n * 101), maak(n * 7907)], regels = twee.flatMap(m => m.tekst.split('\n'));
    for (let i = regels.length - 1; i > 0; i--) { const j = R(i + 1); [regels[i], regels[j]] = [regels[j], regels[i]]; }
    const c = Caption.read(regels.join('\n')), tel = new Map(), mis = [];
    for (const w of woorden([c.title, c.description, ...c.ingredients, ...c.steps, ...c.notes].join(' '))) tel.set(w, (tel.get(w) || 0) + 1);
    for (const w of woorden(twee.flatMap(m => [...m.ingredienten.filter(x => x[0] !== '#'), ...m.stappen]).join(' '))) { const x = tel.get(w) || 0; if (x) tel.set(w, x - 1); else mis.push(w); }
    if (mis.length) fout.push({ tekst: regels.join('\n'), mis });
  }
  expect(fout.slice(0, 2)).toEqual([]);
});

test('gewone zinnen die met een kopwoord beginnen zijn geen kopje', () => {
  const zinnen = ['Ingrediënten mengen in een kom.', 'Instructies van de oven volgen.', 'Stappen herhalen tot het deeg op is.', 'Bereiding duurt 20 minuten.', 'Zo maak je het extra krokant.'];
  expect(lees('Taart\nIngrediënten:\n200 g bloem\n3 eieren\nBereiding:\n' + zinnen.join('\n')).doe).toEqual(zinnen);
});


test('ronde 5: "smakelijk" of "enjoy" achter een stap hapt geen letters van het woord ervoor', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const uit = await page.evaluate(() => ['Serveer met de garnalen smakelijk!', 'Serve with rice enjoy!', 'Schep door de groente eet smakelijk', 'Serveer met verse munt en limoen smakelijk!']
    .map(s => Importer.fromCaption('Pasta\nIngrediënten:\n250 g pasta\n100 g kaas\nBereiding:\nKook de pasta.\n' + s).steps));
  expect(uit[0]).toContain('garnalen');
  expect(uit[1]).toContain('rice');
  expect(uit[2]).toContain('groente');
  expect(uit[3]).toContain('limoen');
  // ook bij gewoon plakken zonder kopjes (main houdt het woord heel)
  expect(await page.evaluate(() => Importer.fromPaste('Pasta\n250 g pasta\n100 g kaas\nKook en serveer met garnalen smakelijk!').steps)).toContain('garnalen');
});

test('ronde 5: "1 1/2" houdt zijn hele getal als er een naam met dubbele punt voor staat', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const r = await page.evaluate(() => Importer.fromCaption('Best bread: 1 1/2 cups flour, 1 tsp salt, 1 1/4 cups water. Mix and bake.'));
  expect(r.ingredients.split('\n')[0]).toBe('1 1/2 cups flour');
});

test('een kreet achter een zin hapt geen letters weg, en een hoeveelheid blijft heel', () => {
  const laatste = z => lees('Soep\nIngrediënten:\n1 ui\n200 g wortel\nBereiding:\nSnijd alles.\n' + z).doe.pop();
  for (const [zin, wil] of [['Bak goud en geniet!', 'Bak goud'], ['Schep de saus door de groente eet smakelijk', 'Schep de saus door de groente'], ['Serve with rice, enjoy!', 'Serve with rice'], ['Top with whatever you enjoy.', 'Top with whatever you enjoy.'], ['Laat rusten & enjoy', 'Laat rusten'], ['Bestrooi met kaas. Eet smakelijk!', 'Bestrooi met kaas.'], ['Maak het smakelijk.', 'Maak het smakelijk.'], ['Werk af met limoen smakelijk!', 'Werk af met limoen smakelijk!']]) expect(laatste(zin)).toBe(wil);
  expect(lees('Brood ca. 500 g bloem 7 g gist 1 1/2 tl zout 300 ml water Kneed alles goed.').ing).toEqual(['ca. 500 g bloem', '7 g gist', '1 1/2 tl zout', '300 ml water']);
  expect(lees('Kaasding! ± 250 g kaas 2 el olie 1 tl zout Bak alles in de oven.').ing).toEqual(['± 250 g kaas', '2 el olie', '1 tl zout']);
});


test('ronde 6: "geniet" of "enjoy" als werkwoord aan het eind van een zin blijft staan', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  // gewoon plakken zonder kopjes: main houdt de zin heel
  expect(await page.evaluate(() => Importer.fromPaste('Pasta\n250 g pasta\n100 g kaas\nTop with whatever toppings you enjoy.').steps)).toContain('you enjoy');
  expect(await page.evaluate(() => Importer.fromCaption('Pasta\nIngrediënten:\n250 g pasta\nBereiding:\nServeer met het brood waar je van geniet').steps)).toContain('van geniet');
});

test('ronde 6: een hoeveelheid als "1 cup plus 2 tbsp", "2 to 3" of "1 and 1/2" wordt niet in tweeën geknipt', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const uit = await page.evaluate(() => [
    Importer.fromPaste('Pancakes\n1 cup plus 2 tbsp flour, 1 egg, 1 cup milk\nFry.'),
    Importer.fromCaption('Soup\nIngredients:\n2 to 3 tbsp cheese, 1/4 cup milk, 200 g flour\nMethod:\nBoil.'),
    Importer.fromCaption('Cake\nIngredients:\n1 and 1/2 cups flour, 2 eggs, 100 g sugar\nMethod:\nBake.'),
  ].map(r => r.ingredients.split('\n')[0]));
  expect(uit).toEqual(['1 cup plus 2 tbsp flour', '2 to 3 tbsp cheese', '1 and 1/2 cups flour']);
});

test('ronde 6: naam voor de hoeveelheid ("bloem 200 g, suiker 100 g") houdt elk getal bij zijn eigen ingrediënt', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const ing = await page.evaluate(() => Importer.fromCaption('Taart\nIngrediënten:\nbloem 200 g, suiker 100 g, boter 50 g\nBereiding:\nBak.').ingredients.split('\n'));
  expect(ing.find(x => x.includes('200'))).toContain('bloem');
  expect(ing.find(x => x.includes('100'))).toContain('suiker');
});

test('meer ingrediënten op één regel onder een kopje: elk een eigen regel, met het goede getal', () => {
  for (const [rij, wil] of [['200 g pasta, 1 ui, peper en zout', ['200 g pasta', '1 ui', 'peper en zout']], ['bloem 200 g suiker 100 g boter 50 g', ['bloem 200 g', 'suiker 100 g', 'boter 50 g']], ['1-1/2 cups flour, 2 eggs, 1 tsp salt', ['1-1/2 cups flour', '2 eggs', '1 tsp salt']],
    ['~50 g kaas, 1 ei, 2 el olie', ['~50 g kaas', '1 ei', '2 el olie']], ['1 cup plus 2 tbsp flour, 1 egg, 1 cup milk', ['1 cup plus 2 tbsp flour', '1 egg', '1 cup milk']], ['3 tomaten, in blokjes', ['3 tomaten, in blokjes']]])
    for (const t of [`Taart\nIngrediënten:\n${rij}\nBereiding:\nBak.`]) expect(lees(t).ing).toEqual(wil);
});

test('Step 1 boven de ingrediënten: de lijst blijft een ingrediëntenlijst', () => {
  expect(lees('Cake\nIngredients:\nStep 1\n200 g flour\n2 eggs\nMethod:\nStep 1\nMix.\nStep 2\nBake.')).toMatchObject({ ing: ['200 g flour', '2 eggs'], doe: ['Mix.', 'Bake.'] });
});


test('ronde 7: een maat met een punt voor een naam met hoofdletter ("50 gr. Parmezaanse") knipt het ingrediënt niet door', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const uit = await page.evaluate(() => [
    'Soep\nIngrediënten: 50 gr. Parmezaanse kaas, 2 el. Griekse yoghurt, 500 g tomaten\nBereiding: Kook.',
    'Sauce\nIngredients: 1 lb. Italian sausage, 2 tbsp. Dijon mustard, 1 cup cream\nMethod: Cook.',
    'Dip\nIngredients: 200 g rice, 2 Tbsp. parsley, 1 egg\nMethod: Cook.',
  ].map(t => Importer.fromCaption(t).ingredients.split('\n')));
  expect(uit).toEqual([
    ['50 gr. Parmezaanse kaas', '2 el. Griekse yoghurt', '500 g tomaten'],
    ['1 lb. Italian sausage', '2 tbsp. Dijon mustard', '1 cup cream'],
    ['200 g rice', '2 Tbsp. parsley', '1 egg'],
  ]);
});

test('ronde 7: "bloem - 200 g, suiker - 100 g" en "Melk: 200 ml" houden de naam bij de hoeveelheid', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const [streep, regels] = await page.evaluate(() => [
    Importer.fromCaption('Taart\nIngrediënten: bloem - 200 g, suiker - 100 g, boter - 50 g\nBereiding: Bak.').ingredients.split('\n'),
    Importer.fromCaption('Ontbijt\nHavermout: 50 g\nMelk: 200 ml\nBanaan: 1\nMeng en laat een nacht staan.').ingredients.split('\n'),
  ]);
  expect(streep.find(x => x.includes('200'))).toMatch(/bloem/i);
  expect(streep.find(x => x.includes('100'))).toMatch(/suiker/i);
  expect(regels.find(x => x.includes('200'))).toMatch(/melk/i);
});

test('ronde 7: het aantal porties wordt herkend, ook met een punt, bereik of iets erachter', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const uit = await page.evaluate(() => ['Serves 2.', 'Serves 2-3', 'Serves: 2 • 20 min', 'Porties: 2 stuks', 'Servings: 2 (450 kcal each)']
    .map(s => [s, Importer.fromCaption(`Soup\n${s}\nIngredients:\n200 g rice\n1 egg\nMethod:\nCook.`).servings]));
  expect(uit.filter(([, n]) => n !== 2)).toEqual([]);
});

test('ronde 8: stappen onder de ingrediënten (zonder kopje "Bereiding") komen niet bij de ingrediënten', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const uit = await page.evaluate(() => [
    'Tomatensoep\nIngrediënten:\n500 g tomaten\n1 ui\n500 ml bouillon\nUi snipperen en 2 el olie verhitten\nTomaten erbij en 20 min koken\nSpinazie erdoor en 50 g feta erover',
    'Kuchen\nZutaten:\n200 g Mehl\n2 Eier\nDann 200 ml Sahne dazugeben\nIm Ofen 30 Min backen',
  ].map(t => Importer.fromCaption(t).ingredients.split('\n')));
  expect(uit).toEqual([['500 g tomaten', '1 ui', '500 ml bouillon'], ['200 g Mehl', '2 Eier']]);
});

test('ronde 8: een praatje met een getal boven "boter 200 g" is geen ingrediënt', async ({ page }) => {
  await openApp(page, { recipes: 0 });
  const uit = await page.evaluate(() => ['Ik maak er altijd 24 van', 'Dit recept kost maar 5 euro', 'I lost 20 lbs eating this']
    .map(p => Importer.fromCaption(`Koekjes\n${p}\nboter 200 g\nsuiker 150 g\nbloem 300 g\nMeng en bak 12 min.`).ingredients.split('\n')));
  for (const ing of uit) expect(ing).toEqual(['boter 200 g', 'suiker 150 g', 'bloem 300 g']);
});
