// Slim zoeken: een gewone vraag in het zoekveld, met schattingen voor recepten waar de tijd of vegetarisch niet bij staat.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

const RECEPTEN = [
  { id: 'risotto', title: 'Risotto met champignons', ingredients: '300 g risottorijst\n250 g champignons\n1 ui\n50 g Parmezaanse kaas\ngroentebouillon', steps: 'Fruit de ui.\nVoeg de rijst toe en kook 18 minuten.', servings: 4 },
  { id: 'curry', title: 'Kikkererwtencurry', diet: 'vegan', ingredients: '2 blikken kikkererwten\n400 ml kokosmelk\n2 tomaten', steps: 'Laat 15 minuten pruttelen.', prepTime: 10, cookTime: 15, servings: 2 },
  { id: 'stoof', title: 'Stoofpot van oma', ingredients: '1 kg runderlappen\n3 uien', steps: 'Laat 3 uur stoven.', servings: 4 },
  { id: 'kipwok', title: 'Snelle wok', ingredients: '300 g kipfilet\n1 paprika', steps: 'Bak de kip 8 minuten.', servings: 2 },
  { id: 'zalm', title: 'Zalm uit de oven', ingredients: '2 zalmfilets\n1 citroen', steps: 'Zet 20 minuten in de oven.', servings: 2 },
  { id: 'lasagne', title: 'Groentelasagne', ingredients: '1 courgette\nlasagnebladen\n500 ml melk', steps: 'Bak 45 minuten in de oven.\nLaat 10 minuten rusten.', servings: 6 },
  { id: 'foto', title: 'Alleen een foto', ingredients: '', steps: '' },
];

async function start(page) {
  const errors = await openApp(page, { recipes: 0 });
  await page.evaluate(async list => {
    for (const r of await DB.all()) if (!String(r.id).startsWith('__')) await DB.remove(r.id);
    for (const r of list) await DB.put({ categories: [], courses: [], tags: [], createdAt: 1, updatedAt: 1, ...r });
    await loadRecipes(); renderList();
  }, RECEPTEN);
  if (!(await page.isVisible('#q'))) { await page.click('#filterToggle'); await page.waitForTimeout(500); }
  const zoek = async q => {
    await page.fill('#q', q); await page.waitForTimeout(150);
    return page.$$eval('#cards li a', ls => ls.map(a => decodeURIComponent(a.getAttribute('href').split('/').pop())).sort());
  };
  return { errors, zoek };
}

test('een hele vraag: tijd, personen en vegetarisch, ook als dat niet bij het recept staat', async ({ page }) => {
  const { errors, zoek } = await start(page);
  expect(await zoek('ik wil iets binnen 30 minuten op tafel hebben voor zoveel mensen en het vegetarisch zijn')).toEqual(['curry']);
  expect(await zoek('ik wil iets binnen 45 minuten op tafel hebben voor 6 mensen en het moet vegetarisch zijn')).toEqual(['curry', 'risotto']);
  await expect(page.locator('#smartSum')).toContainText('binnen 45 min');
  await expect(page.locator('#smartSum')).toContainText('vegetarisch');
  await expect(page.locator('#smartSum')).toContainText('6 personen');
  await expect(page.locator('#smartSum')).toContainText('Bij 1 recept staan te weinig gegevens');
  // geschat staat erbij, ingevuld niet
  await expect(page.locator('#cards li', { hasText: 'Risotto' })).toContainText('geschat');
  await expect(page.locator('#cards li', { hasText: 'Risotto' })).toContainText('Lijkt vegetarisch');
  await expect(page.locator('#cards li', { hasText: 'Kikkererwtencurry' }).locator('.smart-tag')).toHaveCount(0);
  noErrors(errors);
});

test('aantal personen uit de vraag: het recept opent omgerekend, en dat wordt niet onthouden', async ({ page }) => {
  const { errors, zoek } = await start(page);
  await zoek('risotto voor 8 personen');
  await page.click('#cards li a');
  await expect(page.locator('.ingredients')).toContainText('600 g risottorijst');
  await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(600);
  await zoek('risotto');
  await page.click('#cards li a');
  await expect(page.locator('.ingredients')).toContainText('300 g risottorijst');
  noErrors(errors);
});

test('wel en niet erin, en gewone woorden', async ({ page }) => {
  const { errors, zoek } = await start(page);
  expect(await zoek('iets zonder vlees of vis')).toEqual(['curry', 'lasagne', 'risotto']);
  expect(await zoek('zonder oven met ui')).toEqual(['risotto', 'stoof']);
  expect(await zoek('iets met tomaat')).toEqual(['curry']);
  expect(await zoek('kip of zalm')).toEqual(['kipwok', 'zalm']);
  expect(await zoek('champignons risotto')).toEqual(['risotto']);   // andere volgorde dan in de titel
  expect(await zoek('vegan')).toEqual(['curry']);
  expect(await zoek('langer dan 2 uur')).toEqual(['stoof']);
  expect(await zoek('zonder gluten')).toEqual([]);                  // niet schatten
  expect(await zoek('vegetarisch met truffel')).toEqual(['curry', 'lasagne', 'risotto']);
  await expect(page.locator('#smartSum')).toContainText('Niet gevonden in je recepten: truffel');
  await zoek('');
  await expect(page.locator('#smartSum')).toBeHidden();
  noErrors(errors);
});

test('de vraag goed lezen', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  const lees = q => page.evaluate(q => { const p = Smart.parse(q); return { max: p.max, min: p.min, n: p.persons, diet: p.diet, wel: p.words.map(g => g.map(x => x.w).join('/')), niet: [...p.not.map(x => x.w), ...p.tools] }; }, q);
  const leeg = { max: 0, min: 0, n: 0, diet: '', wel: [], niet: [] };
  for (const [q, uit] of [
    ['in een half uur klaar', { max: 30 }], ['binnen een kwartier', { max: 15 }], ['max 1,5 uur', { max: 90 }], ['binnen 1 uur en 15 minuten', { max: 75 }], ['binnen anderhalf uur', { max: 90 }],
    ['minstens 2 uur', { min: 120 }], ['tussen 20 en 40 minuten', { min: 20, max: 40 }], ['iets snels? snelle pasta', { max: 30, wel: ['pasta'] }],
    ['met z\'n vieren', { n: 4 }], ['voor zes personen', { n: 6 }], ['2 volwassenen en 3 kinderen', { n: 5 }], ['pasta voor 4', { n: 4, wel: ['pasta'] }],
    ['hoeft niet vegetarisch te zijn', {}], ['veganistisch', { diet: 'vegan' }], ['vega zonder ui en knoflook', { diet: 'vegetarisch', niet: ['ui', 'knoflook'] }],
    ['zonder vis met courgette', { wel: ['courgette'], niet: ['vis'] }], ['muntthee met 2 mint', { wel: ['muntthee', 'mint'] }],
  ]) expect(await lees(q), q).toEqual({ ...leeg, ...uit });
  noErrors(errors);
});

test('vegetarisch schatten uit de ingrediënten', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  const dieet = ing => page.evaluate(ing => Smart.facts({ id: 'x', title: 'Test', ingredients: ing, steps: '' }).diet, ing);
  for (const i of ['500 g gehakt', '500 g half-om-half gehakt', '100 g spekjes', '2 kipfilets', 'kippenbouillon', '1 rookworst', '4 ansjovisfilets', 'vissaus', '2 el oestersaus', '3 blaadjes gelatine', '200 g rauwe ham', '300 g garnalen', '400 g kabeljauwfilet', '500 g rundvlees', '1 lb ground beef', '2 chicken thighs', '4 slices bacon', '1 biefstuk'])
    expect(await dieet(i), i).toBe('');
  for (const i of ['1 ui, gehakt', 'peterselie, fijn gehakt', '2 vleestomaten', '200 g oesterzwammen', '300 g vegetarisch gehakt', '1 tl kipkruiden', '400 ml kokosmelk', '2 el pindakaas', '1 flespompoen of butternut', '# Benodigdheden\nvleesmes\n# Saus\n2 tomaten', '1 tin chickpeas', '200 g mushrooms', '1 aubergine', '1 eggplant', 'nootmuskaat'])
    expect(await dieet(i), i).toBe('vegan');
  for (const i of ['2 eieren', '100 g boter', '200 ml slagroom', '125 g mozzarella', '1 el honing', '2 eggs']) expect(await dieet(i), i).toBe('vegetarisch');
  noErrors(errors);
});

/* ---------- Gevonden door de tester: fouten die niet mogen terugkomen ---------- */

const dieetVan = (page, lijst) => page.evaluate(lijst => lijst.filter(i => Smart.facts({ id: 'x', title: 'Test', ingredients: i, steps: '' }).diet), lijst);

test('vlees en vis worden nooit als vegetarisch geschat', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  expect(await dieetVan(page, [
    '4 kipfilets, gebakken in plantaardige olie', '1 scharrelkip', '100 g pepperoni', '4 hotdogs', '2 tournedos', '300 g lever', '2 blinde vinken', '1 blik cornedbeef', '500 g sukade', '1 l vegetarische bouillon en 300 g kip', '100 g spekjes, weglaten voor vegetarisch', '300 g kipfilet (of vegetarische variant)', '1 potje wildfond', '4 kroketten', '1 eend', 'taco met gehakt',
    '500 g (mager) gehakt', '500 g, gehakt', 'een pond gehakt', '2 x 250 g gehakt',
    '4 wijtingfilets', '200 g roodbaars', '1 tarbot', '2 maatjes', '200 g rolmops', '300 g hake', '2 fillets of sea bass', '6 fishsticks', '4 lekkerbekken', '1 pak kroepoek',
  ])).toEqual([]);
  noErrors(errors);
});

test('plantaardige regels worden niet als vlees gezien', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  const lijst = ['2 tenen knoflook, fijngehakt', '1 el kip kruiden', '2 vegaburgers', '500 g vleesrijpe tomaten', '1 ui (gehakt)', '2 schnitzels vegetarisch', '2 portobello burgers', '1 tsp cream of tartar'];
  expect(await dieetVan(page, lijst)).toEqual(lijst);
  noErrors(errors);
});

test('"vegan" schat niet vegan als er ei in zit', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  expect(await page.evaluate(() => Smart.facts({ id: 'x', title: 'Test', ingredients: '300 g rijst\n2 eieren voor de rijst', steps: '' }).diet)).not.toBe('vegan');
  noErrors(errors);
});

test('lange bereiding telt niet als snel', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  const tijd = r => page.evaluate(r => Smart.facts({ id: 'x', title: 'Test', ingredients: '1 kg runderlappen', steps: 'Laat 3 uur stoven.', ...r }).time, r);
  expect(await tijd({ description: '10 minuten voorbereiding, daarna doet de pan het werk.' })).toBeGreaterThanOrEqual(180);
  expect(await tijd({ prepTime: 10 })).toBeGreaterThanOrEqual(180);
  noErrors(errors);
});

test('breuken, "snel", "niet met" en "4-6 personen" goed lezen', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  const lees = q => page.evaluate(q => { const p = Smart.parse(q); return { max: p.max, wel: p.words.map(g => g.map(x => x.w).join('/')), niet: p.not.map(x => x.w) }; }, q);
  expect((await lees('binnen 1/2 uur')).max).toBe(30);
  expect((await lees('binnen 1 1/2 uur')).max).toBe(90);
  expect((await lees('snel')).max).toBe(30);
  expect(await lees('niet met vis')).toEqual({ max: 0, wel: [], niet: ['vis'] });
  expect((await lees('voor 4-6 personen')).wel).toEqual([]);
  noErrors(errors);
});

test('"geen nagerecht" laat nagerechten weg', async ({ page }) => {
  const { errors, zoek } = await start(page);
  await page.evaluate(async () => { await DB.put({ id: 'taart', title: 'Appeltaart', ingredients: '3 appels', steps: '', courses: ['Nagerecht'], categories: [], tags: [], createdAt: 1, updatedAt: 1 }); await loadRecipes(); renderList(); });
  expect(await zoek('geen nagerecht')).not.toContain('taart');
  noErrors(errors);
});

test('een heel lang woord maakt de pagina niet breder dan het scherm', async ({ page }) => {
  const { errors, zoek } = await start(page);
  await zoek('risotto voor 6 personen ' + 'supercalifragilistisch'.repeat(8));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  noErrors(errors);
});

test('een onbekend ingrediënt: Ricetta doet niet alsof het zeker vegetarisch is', async ({ page }) => {
  const { errors, zoek } = await start(page);
  await page.evaluate(async () => { await DB.put({ id: 'raar', title: 'Schoteltje', ingredients: '2 tomaten\n200 g flabberdewats, in blokjes', steps: '', categories: [], courses: [], tags: [], createdAt: 1, updatedAt: 1 }); await loadRecipes(); renderList(); });
  expect(await zoek('vegetarisch')).toContain('raar');
  await expect(page.locator('#cards li', { hasText: 'Schoteltje' }).locator('.smart-tag')).toHaveText('Misschien vegetarisch, kijk naar: 200 g flabberdewats');
  noErrors(errors);
});

/* ---------- Tweede testronde ---------- */

const eigen = async (page, list) => {
  await page.evaluate(async list => {
    for (const r of await DB.all()) if (!String(r.id).startsWith('__')) await DB.remove(r.id);
    for (const r of list) await DB.put({ categories: [], courses: [], tags: [], steps: '', createdAt: 1, updatedAt: 1, ...r });
    await loadRecipes(); renderList();
  }, list);
};

test('"ik heb ... over" vindt het recept met die groenten', async ({ page }) => {
  const { errors, zoek } = await start(page);
  await eigen(page, [{ id: 'rata', title: 'Ratatouille', ingredients: '1 courgette\n1 aubergine' }, { id: 'oats', title: 'Overnight oats', ingredients: '50 g havermout' }]);
  expect(await zoek('ik heb courgette en aubergine over')).toEqual(['rata']);
  noErrors(errors);
});

test('"allergisch voor noten" toont geen recepten met noten', async ({ page }) => {
  const { errors, zoek } = await start(page);
  await eigen(page, [{ id: 'noot', title: 'Walnotentaart', ingredients: '200 g walnoten' }, { id: 'rata', title: 'Ratatouille', ingredients: '1 courgette' }]);
  expect(await zoek('ik ben allergisch voor noten')).not.toContain('noot');
  noErrors(errors);
});

test('"zonder kaas" en "zonder varkensvlees" laten die ook echt weg', async ({ page }) => {
  const { errors, zoek } = await start(page);
  await eigen(page, [{ id: 'mozz', title: 'Caprese', ingredients: '125 g mozzarella\n2 tomaten' }, { id: 'spek', title: 'Stamppot', ingredients: '150 g spekjes' }]);
  expect(await zoek('zonder kaas')).not.toContain('mozz');
  expect(await zoek('zonder varkensvlees')).not.toContain('spek');
  noErrors(errors);
});

test('"niet te lang" wordt niet gelezen als "zonder lang"', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  expect(await page.evaluate(() => Smart.parse('iets dat niet te lang duurt').not.map(x => x.w))).toEqual([]);
  noErrors(errors);
});

test('vleesgerechten met een half herkend woord zijn niet stellig vegetarisch', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  const stellig = await page.evaluate(l => l.filter(i => { const f = Smart.facts({ id: 'x', title: 'Test', ingredients: i, steps: '' }); return f.diet && !f.ask.length; }),
    ['1 blik erwtensoep', '1 pak huzarensalade', '200 g leverkaas', '300 g babi ketjap', '2 frikandelbroodjes', '1 tin pilchards in tomato sauce']);
  expect(stellig).toEqual([]);
  noErrors(errors);
});

test('weken, de volgende dag en 1-1/2 uur tellen als lang', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  const tijd = steps => page.evaluate(steps => Smart.facts({ id: 'x', title: 'Test', ingredients: '8 citroenen', steps }).time, steps);
  expect(await tijd('Laat de schillen 2 weken trekken.')).toBeGreaterThan(60);
  expect(await tijd('Laat minstens 2 dagen staan. 3 weken houdbaar.')).toBeGreaterThan(60);
  expect(await tijd('Zet tot de volgende dag in de koelkast.')).toBeGreaterThan(60);
  expect(await tijd('Cook for 1-1/2 hours.')).toBeGreaterThanOrEqual(90);
  noErrors(errors);
});

test('allergie op verschillende manieren gezegd betekent altijd "zonder"', async ({ page }) => {
  const errors = await openApp(page, { recipes: 0 });
  const niet = q => page.evaluate(q => { const p = Smart.parse(q); return [p.not.map(x => x.w), p.words.map(g => g[0].w)]; }, q);
  for (const [q, uit] of [['ik heb een notenallergie', [['noten'], []]], ["mijn zoon is allergisch voor pinda's en ei", [["pinda's", 'ei'], []]], ['i am allergic to nuts', [['nuts'], []]],
    ['ik kan niet tegen vis', [['vis'], []]], ['lactose-intolerant', [[], ['lactosevrij']]]]) expect(await niet(q), q).toEqual(uit);
  noErrors(errors);
});

test('geen recept met alles erin: dan wat het dichtst in de buurt komt, met uitleg', async ({ page }) => {
  const { errors, zoek } = await start(page);
  expect(await zoek('iets met courgette en champignons')).toEqual(['lasagne', 'risotto']);
  await expect(page.locator('#smartSum')).toContainText('Geen recept met alles erin');
  noErrors(errors);
});

/* ---------- Derde testronde ---------- */

const PROEF = [
  { id: 'taart', title: 'Notentaart', ingredients: '200 g walnoten\n300 g bloem\n3 eieren\n200 g boter', courses: ['Nagerecht'] },
  { id: 'fruit', title: 'Fruitsalade', ingredients: '2 appels\n1 banaan', courses: ['Nagerecht'] },
  { id: 'kip', title: 'Kip uit de pan', ingredients: '300 g kipfilet' },
  { id: 'pasta', title: 'Pasta pomodoro', ingredients: '300 g spaghetti\n2 tomaten' },
];

test('"-vrij" en "free" tonen nooit recepten die het wel bevatten', async ({ page }) => {
  const { errors, zoek } = await start(page);
  await eigen(page, PROEF);
  for (const q of ['notenvrij toetje', 'zuivelvrij toetje', 'eivrij toetje', 'glutenvrij toetje', 'nut free dessert', 'egg free dessert', 'dairy free dessert', 'gluten-free dessert'])
    expect(await zoek(q), q).not.toContain('taart');
  noErrors(errors);
});

test('"behalve", "don\'t eat", "geen zin in" en "niet weer" laten weg wat erachter staat', async ({ page }) => {
  const { errors, zoek } = await start(page);
  await eigen(page, PROEF);
  for (const q of ['alles behalve kip', 'anything but chicken', "i don't eat chicken", 'geen zin in kip', 'niet weer kip', 'iets anders dan kip'])
    expect(await zoek(q), q).not.toContain('kip');
  noErrors(errors);
});
