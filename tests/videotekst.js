// Verzonnen recepten waarvan het goede antwoord bekend is, opgeschreven in de vormen die je onder video's tegenkomt:
// met en zonder kopjes, streepjes, emoji's, regels, onderdelen, hoofdletters en praatjes. Gebruikt door video.spec.js.
const NL = { titel: ['Romige kip met pesto', 'Snelle linzensoep', 'Pasta met spinazie', 'Bananenbrood', 'Kipsaté uit de airfryer', 'Zalm uit de oven', 'Traybake met feta'],
  qty: ['200 g feta', '1/2 komkommer', '3 el olijfolie', '2 teentjes knoflook', '1 blik tomatenblokjes (400 g)', '1,5 dl room', '½ citroen', '4 kipfilets', '2-3 el sojasaus', '1 tl komijn', '250 gram spaghetti', '1 rode ui', 'snufje zout', 'handje basilicum', '100 ml water', '2 eieren', '1 zakje vanillesuiker', '500 g gehakt', '1 bol mozzarella', '3 tomaten, in blokjes', '1 el honing of agavesiroop', '6 sneetjes brood', '2 blikjes tonijn', '1 kg aardappelen', '2 - 3 el olie', '1 pak roerbakgroente', '2 x 200 g zalmfilet', '1 (400 g) blik kikkererwten', '1 à 2 el azijn', '75 gr roomboter', '1 teen knoflook, geperst', '1½ dl melk', '0,5 l bouillon', '10 kerstomaatjes', '1 bosje bieslook', '2 el zonnebloemolie om in te bakken', '1 tl gerookte paprikapoeder', '3 lente-uitjes', '1 potje rode pesto (190 g)', '125 g volkoren spaghetti', '1 el kappertjes', '~50 g walnoten', '± 250 g champignons', 'ca. 300 g rijst', '2 tot 3 el azijn', '1 el + 1 tl suiker', '1/4 l room', '200 gr. spekblokjes', '8 à 10 cherrytomaatjes', '1 stuk gember van 2 cm', '2 el pindakaas (100% pinda)', '1 ei (maat M)', '500 g/ml yoghurt', '1 blik 400 ml kokosmelk'],
  los: ['peper en zout', 'olijfolie', 'verse peterselie', 'zout naar smaak', 'boter om in te bakken', 'geraspte kaas', 'kookroom', 'warm water', 'bakboter', 'roerbakolie', 'limoensap', 'chilivlokken', 'rasp van een citroen', 'mix van sla', 'een beetje suiker'],
  stap: ['Verwarm de oven voor op 200 graden.', 'Snijd de ui fijn.', 'Fruit de knoflook 2 minuten.', 'Voeg de tomaten toe en laat 10 minuten pruttelen.', 'Kook de pasta volgens de verpakking.', 'Meng alles goed door elkaar.', 'Bak de kip rondom bruin.', 'Serveer met wat extra kaas.', 'Bestrooi met de peterselie.', 'Zet 25 minuten in de oven.', 'Roer de room erdoor.', 'Laat even afkoelen.', 'Giet de pasta af.', 'Breng op smaak met peper en zout.', 'Ui fruiten.', 'Pasta koken en afgieten.', 'De oven in voor 20 minuten.', 'Daarna de kip erbij.', 'Even laten rusten.', 'Dek de pan af en laat 1 uur sudderen.', 'En de laatste 5 minuten de spinazie erbij.', 'Klop de eieren los met de melk.', 'Zet het vuur uit.', 'Prak de bananen.', 'Tomaten in stukjes snijden.', '10 minuten afgedekt laten garen.', 'Het deeg uitrollen.', 'Kneed het deeg 10 min.', 'Vul de wraps en rol ze op.', 'Serveer met brood waar je van geniet.', 'Kijk op de verpakking voor de kooktijd.', 'Sla op in de koelkast.', 'Deel het deeg in 4.', 'Bewaar voor straks 2 el saus.', 'Bestrooi met wat je lekker vindt.', 'Laat het vlees minimaal 2 uur staan.', 'Wie wil strooit er kaas over.', 'Oven op 180 graden.', 'Klaar!'],
  ik: ['Ingrediënten', 'Ingrediënten:', 'INGREDIËNTEN', '🛒 Ingrediënten:', 'Dit heb je nodig:', 'Wat heb je nodig?', 'Benodigdheden:', 'Nodig:', 'Ingrediënten (4 personen):', 'Ingrediënten voor 4 personen:', '*Ingrediënten*', 'Boodschappen:', 'ingrediënten:'],
  bk: ['Bereiding', 'Bereiding:', 'BEREIDING', '👩‍🍳 Bereiding:', 'Zo maak je het:', 'Werkwijze:', 'Bereidingswijze:', 'Instructies:', 'Hoe maak je het?', 'bereiding:', 'Aan de slag!'],
  praat: ['Zo lekker dit! 😍', 'Perfect voor een doordeweekse avond.', 'Mijn kinderen zijn er dol op en wij ook.', 'Dit staat hier elke week op tafel 🙌'],
  eind: ['Eet smakelijk!', 'Sla op voor later 📌', 'Volg @kok voor meer recepten', 'Wat zou jij erbij eten? 👇', 'Smakelijk! 😋', '#pasta #makkelijk #recept'] };
const EN = { titel: ['Creamy garlic chicken', 'Easy lentil soup', 'Spinach pasta', 'Banana bread', 'Sheet pan salmon', 'Crispy chickpea salad'],
  qty: ['200g feta', '1/2 cucumber', '3 tbsp olive oil', '2 cloves garlic', '1 can (400g) crushed tomatoes', '1 1/2 cups flour', '½ lemon', '4 chicken breasts', '2-3 tbsp soy sauce', '1 tsp cumin', '8 oz spaghetti', '1 red onion, diced', 'pinch of salt', '1 cup heavy cream', '2 eggs', '1 lb ground beef', '3 garlic cloves, crushed', '1 tbsp honey', '12 oz pasta', '2 ripe bananas', '1 (15 oz) can chickpeas', '2 to 3 carrots', '1/4 tsp smoked paprika', '2 tbsp unsalted butter, melted', '1 stick butter', '3 green onions, sliced', '1 cup all purpose flour', '1/2 tsp baking soda', '16 oz ground turkey', '1 bunch cilantro', '2 to 3 tbsp cheese', '1 and 1/2 cups sugar', '1 cup plus 2 tbsp milk', '1-1/2 cups oats', '1/2 lb. ground pork', '2 (8 oz) blocks cream cheese', '1 tbsp. vinegar', '4 c. chicken broth', '1 inch ginger', '10-12 shrimp', '1 cup (240ml) buttermilk'],
  los: ['salt and pepper', 'olive oil', 'fresh parsley', 'black pepper, to taste', 'grated parmesan', 'warm water', 'stir fry sauce', 'cooking spray', 'lemon juice', 'red pepper flakes', 'juice of 1 lime', 'top quality olive oil'],
  stap: ['Preheat the oven to 400F.', 'Chop the onion.', 'Cook the garlic for 2 minutes.', 'Add the tomatoes and simmer for 10 minutes.', 'Boil the pasta until al dente.', 'Mix everything together.', 'Sear the chicken on both sides.', 'Serve with extra cheese.', 'Sprinkle with parsley.', 'Bake for 25 minutes.', 'Stir in the cream.', 'Let it cool.', 'Drain the pasta.', 'Mash the bananas.', 'In a large bowl, whisk the eggs.', 'Meanwhile, heat the oil in a pan.', 'Once golden, flip and cook another 3 minutes.', 'Cover and refrigerate overnight.', 'Turn off the heat.', 'Garnish and serve!', 'Remove from the oven.', 'Season with salt.', 'Transfer to a baking dish.', 'Then add the broth.', '20 minutes at 180C in the air fryer.', 'Top with whatever you enjoy.', 'Drop a tablespoon of dough onto the tray.', 'Share it between 4 bowls.', 'For more flavour, add lime juice.', 'Save the pasta water.', 'Follow the packet instructions.', 'Like bread dough, it should be soft.', 'Add 1 more cup if needed.', 'Oven at 350F.', 'Done!'],
  ik: ['Ingredients', 'Ingredients:', 'INGREDIENTS', '🛒 Ingredients:', 'What you need:', 'What you’ll need:', 'You will need:', 'Ingredients (serves 4):', 'ingredients:'],
  bk: ['Method', 'Method:', 'INSTRUCTIONS', 'Instructions:', '👩‍🍳 Directions:', 'How to make it:', 'Steps:', 'Directions', 'method:'],
  praat: ['So good! 😍', 'Perfect for busy weeknights.', 'My kids love this one and so do we.'],
  eind: ['Enjoy!', 'Save this for later 📌', 'Follow @cook for more', 'Would you try this? 👇', '#pasta #easyrecipe #dinner'] };

module.exports = function maak(begin) {
  let seed = begin;
  const R = n => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
  const pick = a => a[R(a.length)], some = (a, n) => { const b = [...a], o = []; while (o.length < n && b.length) o.push(b.splice(R(b.length), 1)[0]); return o; };
  const T = R(3) ? NL : EN, titel = pick(T.titel), qty = some(T.qty, 3 + R(6)), los = some(T.los, R(3)), ing = [...qty, ...los], stap = some(T.stap, 2 + R(4));
  const vorm = pick(['kop', 'kop', 'kopregel', 'geenkop', 'geenkop-num', 'eenregel', 'eenregel-komma', 'eenregel-punt', 'tiktok', 'dicht', 'onderdeel']);
  const b = pick(['', '', '- ', '• ', '– ', '✅ ', '▪️', '* ']), sb = pick(['', '', 'num', 'num)', 'emo', '- ', 'stap']), em = pick(['', ' 🍝', '!', ' 😍🔥', ' 🇮🇹']);
  const ns = (s, i) => (sb === 'num' ? `${i + 1}. ` : sb === 'num)' ? `${i + 1}) ` : sb === 'emo' ? `${i + 1}️⃣ ` : sb === 'stap' ? `Stap ${i + 1}: ` : sb) + s;
  const praat = R(2) ? pick(T.praat) : '', eind = some(T.eind, R(3)), g = pick(['\n', '\n\n']);
  let t, wilKop = '';
  const ik = pick(T.ik), bk = pick(T.bk);
  if (vorm === 'kop') t = [titel + em, praat, '', ik, ...ing.map(x => b + x), '', bk, ...stap.map(ns), '', ...eind].join('\n');
  else if (vorm === 'kopregel') t = [titel + em, praat, '', `${ik.replace(/[:?]?$/, ':')} ${ing.join(', ')}`, '', `${bk.replace(/[:?!]?$/, ':')} ${stap.join(' ')}`, ...eind].join('\n');
  else if (vorm === 'geenkop') t = [titel + em, praat, ...(g === '\n\n' ? [''] : []), ...ing.map(x => b + x), '', ...stap, ...eind].join('\n');
  else if (vorm === 'dicht') t = [titel + em, praat, ...ing.map(x => b + x), ...stap, ...eind].join('\n');
  else if (vorm === 'onderdeel') { const at = 1 + R(qty.length - 1), sub = pick(T === NL ? ['De saus:', 'Voor de topping:', 'Topping:', 'Voor de saus', 'En de marinade:', 'Het deeg:'] : ['The sauce:', 'For the topping:', 'Topping:', 'For the sauce', 'It’s all in the dressing:']); wilKop = '# ' + sub.replace(/:$/, ''); ing.splice(at, 0, wilKop); t = [titel + em, praat, '', ik, ...ing.map(x => (x === wilKop ? sub : b + x)), '', bk, ...stap.map(ns), ...eind].join('\n'); }
  else if (vorm === 'geenkop-num') t = [titel + em, praat, '', ...ing.map(x => b + x), ...stap.map((s, i) => `${i + 1}. ${s}`), ...eind].join('\n');
  else if (vorm === 'eenregel') t = [titel + (em || '!'), praat, ik.replace(/[:?]?$/, ':'), qty.join(' '), bk.replace(/[:?!]?$/, ':'), stap.join(' '), ...eind].join(' ');
  else if (vorm === 'eenregel-komma') t = [titel + (em || '!'), praat, ik.replace(/[:?]?$/, ':'), ing.join(', ') + '.', bk.replace(/[:?!]?$/, ':'), stap.join(' '), ...eind].join(' ');
  else if (vorm === 'eenregel-punt') t = [titel + (em || '!'), praat, ik.replace(/[:?]?$/, ''), ing.map(x => '• ' + x).join(' '), bk.replace(/[:?!]?$/, ':'), stap.map((s, i) => `${i + 1}. ${s}`).join(' '), ...eind].join(' ');
  else t = [titel + (em || '!'), qty.join(', ') + '.', stap.join(' '), ...eind].join(' ');
  if (/^kop$|num/.test(vorm) && R(3) === 0) t = t.split('\n').map(x => (stap.some(q => x.endsWith(q)) ? x.replace(/[.!]$/, '') : x)).join('\n');
  t = t.replace(/\n{3,}/g, '\n\n');
  if (R(6) === 0 && !wilKop) t = t.toLowerCase();
  const wil = /^eenregel$|tiktok/.test(vorm) ? qty : ing;
  return { vorm, tekst: t, titel, ingredienten: wil, stappen: stap, komma: /komma|kopregel|tiktok/.test(vorm) };
};

// Dezelfde ingrediënten in alle schrijfwijzen ('200 g bloem', 'bloem - 200 g', 'bloem: 200 g', 'bloem (200 g)') met alle
// scheidingstekens. Geeft de tekst en per ingrediënt { naam, qty }: die twee horen in dezelfde regel te blijven.
module.exports.schrijfwijze = function schrijfwijze(begin) {
  let seed = begin;
  const R = n => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
  const pick = a => a[R(a.length)], T = pick([
    { naam: ['bloem', 'suiker', 'roomboter', 'Parmezaanse kaas', 'Griekse yoghurt', 'olijfolie', 'kipfilet', 'rode ui', 'kokosmelk', 'verse gember', 'Hollandse garnalen', 'passata'], maat: ['g', 'gr.', 'g.', 'ml', 'el', 'el.', 'tl.', 'dl', 'kg', 'teentjes', 'blikje', 'EL', 'eetlepel', ''], na: ['', '', '', 'gezeefd', 'in blokjes', '(vol)'],
      los: ['zout', 'peper en zout', 'snufje zout', 'handje rucola'], ik: ['Ingrediënten', 'Dit heb je nodig', '🛒 Ingrediënten'], bk: ['Bereiding', 'Zo maak je het'], stap: ['Kook de rijst.', 'Alles in een kom doen.', 'De oven voorverwarmen.', 'Zet 20 minuten in de oven op 180 graden.'] },
    { naam: ['flour', 'sugar', 'Parmesan', 'Greek yogurt', 'olive oil', 'Italian sausage', 'red onion', 'coconut milk', 'Dijon mustard', 'white beans', 'panko', 'honey'], maat: ['g', 'ml', 'cups', 'tbsp', 'tbsp.', 'tsp.', 'Tbsp.', 'oz.', 'lb', 'lb.', 'cloves', 'fl oz', 'c.', ''], na: ['', '', '', 'diced', 'sifted', '(full fat)'],
      los: ['salt', 'salt and pepper', 'pinch of salt', 'handful of basil'], ik: ['Ingredients', 'What you need', '🛒 Ingredients'], bk: ['Method', 'How to make it'], stap: ['Cook the rice.', 'Mix everything together.', 'Preheat the oven.', 'Bake for 20 minutes at 350F.'] }]);
  const stijl = pick([(q, n, s) => `${q} ${n} ${s}`, (q, n, s) => `${n} ${q} ${s}`, (q, n, s) => `${n} - ${q} ${s}`, (q, n, s) => `${n}: ${q} ${s}`, (q, n) => `${n} (${q})`]);
  const teken = pick(['\n', '\n- ', '\n✅ ', ', ', '; ', ' • ', ' + ', ' / ', ' | ']), namen = [...T.naam].sort(() => R(3) - 1).slice(0, 3 + R(4));
  const items = namen.map((naam, i) => ({ naam, qty: `${pick(['1', '2', '3', '50', '100', '250', '1/2', '½', '1 1/2', '1½', '2-3', '2 - 3', '0.5'])} ${(i < 2 && 'g') || pick(T.maat)}`.trim() }));
  const rij = items.map(x => stijl(x.qty, x.naam, pick(T.na)).trim());
  if (R(2)) rij.splice(R(rij.length + 1), 0, pick(T.los));
  const lijst = (teken[0] === '\n' ? teken.slice(1) : '') + rij.join(teken), stap = [pick(T.stap), pick(T.stap)], kop = R(3);
  return { items, tekst: kop === 0 ? `Curry\n\n${lijst}\n\n${stap.join('\n')}` : kop === 1 ? `Curry\n${pick(T.ik)}: ${lijst}\n${pick(T.bk)}: ${stap.join(' ')}` : `Curry\n\n${pick(T.ik)}:\n${lijst}\n\n${pick(T.bk)}:\n${stap.join('\n')}` };
};
