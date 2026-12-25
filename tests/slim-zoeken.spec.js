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
    ['minstens 2 uur', { min: 120 }], ['tussen 20 en 40 minuten', { min: 20, max: 40 }], ['iets snels? snelle pasta', { max: 30, wel: ['snels', 'pasta'] }],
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
