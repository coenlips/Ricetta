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
  const errors = await openApp(page, { recipes: 1 });
  await server(page, { ...RAMEN, site: 'TikTok', url: 'https://www.tiktok.com/@kok/video/7708736000419260000', text: 'Pinsa met pesto\nMeer op www.voorbeeldkeuken.be #pinsa' });
  await plak(page, 'Kijk deze video! https://vm.tiktok.com/ZGabcdefg/');
  await expect(page.locator('#addMsg')).toContainText('Onder deze video staat geen recept');
  await expect(page.locator('#addMsg a')).toHaveAttribute('href', 'https://voorbeeldkeuken.be');
  await expect(page.locator('#pasteText')).toBeVisible();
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
