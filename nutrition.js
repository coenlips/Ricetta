/* Voedingswaarde per portie, berekend met de Nederlandse voedingsmiddelentabel (NEVO, RIVM).
   De tabel staat als data/nevo.json in de app en wordt pas geladen als je het aanzet (Instellingen → Boodschappen & koken).
   Formaat: { v: 'bronvermelding', f: [[code, naam, engelse naam, kcal, eiwit, koolhydraten, suikers, vet, verz. vet, vezels, zout], …] }, alles per 100 g.
   Per recept onthoudt r.nutri je eigen koppelingen: { 'genormaliseerde naam': code } (0 = niet meetellen). */
const Nutri = (() => {
  const K = { kcal: 3, prot: 4, cho: 5, sugar: 6, fat: 7, sat: 8, fib: 9, salt: 10 };
  let loading = null, data = null, byCode = null;

  const on = () => AppSettings.data.nutrition === true;
  async function set(v) { AppSettings.data.nutrition = !!v; await AppSettings.save(); }

  function load() {
    if (!loading) loading = fetch('data/nevo.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
      if (!d || !Array.isArray(d.f)) { loading = null; return null; }
      data = d; byCode = new Map(d.f.map(f => [f[0], f]));
      for (const f of d.f) {
        f.toks = toks(f[1]);
        const c = plain(f[1]).match(/^(\S+) (\S+)-/);   // 'Kool boeren-' → ook 'boerenkool'
        if (c) f.toks.unshift(stem(c[2] + c[1]));
      }
      return d;
    });
    return loading;
  }

  /* ---------- Tekst netjes maken ---------- */
  const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  // Woorden die iets zeggen over snijden of bereiden, niet over wat het is
  const NOISE = new Set(('fijngesneden fijngehakt gesnipperd gesneden gehakte geraspt geraspte grof grove fijn fijne in blokjes blokje reepjes ringen ringetjes plakjes stukjes partjes ' +
    'vers verse gedroogd gedroogde naar smaak eventueel evt ongeveer ca circa of en met zonder van de het een voor extra liefst bijv bijvoorbeeld klein kleine groot grote middelgroot middelgrote ' +
    'flinke flink half halve heel hele schoongemaakt geschild geschilde gewassen uitgelekt uitgelekte afgespoeld kamertemperatuur zacht zachte koud koude warm warme gesmolten ' +
    'chopped finely diced sliced minced fresh dried large small medium to taste optional about').split(' '));
  const PLURAL = { uien: 'ui', eieren: 'ei', tenen: 'teen', bladeren: 'blad', kippen: 'kip', erwten: 'erwt', bonen: 'boon', tomaten: 'tomaat', aardappelen: 'aardappel', aardappels: 'aardappel', noten: 'noot', druiven: 'druif', olijven: 'olijf', sjalotten: 'sjalot' };
  const stem = w => PLURAL[w] || w.replace(/'s$/, '').replace(/(en|s)$/, m => w.length > 4 ? '' : m);
  function toks(s) {
    return plain(s).replace(/\([^)]*\)/g, ' ').replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(w => w.length > 1 && !NOISE.has(w)).map(stem);
  }
  const keyOf = name => toks(name).join(' ');

  /* ---------- Hoeveelheid en gewicht ---------- */
  // Gewicht van één stuk, in gram (schatting)
  const PIECE = [
    [/knoflook|teen|tenen/, 5], [/sjalot/, 30], [/lente-?ui|bosui/, 15], [/\bui|uien|onion/, 100], [/winterpeen|wortel|peen|carrot/, 80], [/knolselderij|celeriac/, 700], [/bleekselderij|selderij|celery/, 40],
    [/\beieren|\bei\b|\begg/, 55], [/kerstomaat|cherrytomaat/, 15], [/tomaat|tomaten|tomato/, 100], [/paprika|pepper/, 150], [/rode peper|chili|chilli/, 10],
    [/courgette|zucchini/, 250], [/aubergine/, 300], [/komkommer|cucumber/, 350], [/prei|leek/, 200], [/aardappel|potato/, 100], [/zoete aardappel/, 250],
    [/citroen|lemon/, 100], [/limoen|lime/, 60], [/sinaasappel|orange/, 180], [/appel|apple/, 150], [/peer|pear/, 170], [/banaan|bananen|banana/, 120], [/avocado/, 150],
    [/champignon|mushroom/, 15], [/bouillonblok|stock cube/, 10], [/laurier|bay leaf/, 0.2], [/kipfilet|chicken breast/, 150], [/broccoli/, 400], [/bloemkool|cauliflower/, 600],
    [/kipdij|kippendij|chicken thigh/, 100], [/drumstick|kippenpoot|kippenbout/, 110], [/speklap/, 100], [/hamburger|burger/, 100], [/chipolata|worstje|sausage/, 30], [/rookworst/, 275], [/halloumi/, 225],
    [/knolselderij|celeriac/, 700], [/rode kool|witte kool|savooiekool|spitskool|cabbage/, 1000], [/ijsbergsla|kropsla|krop sla|\bsla\b|lettuce/, 400], [/gember|ginger/, 10], [/gist|yeast/, 7],
    [/venkel|fennel/, 250], [/mozzarella/, 125], [/pita|wrap|tortilla/, 60], [/stokbrood|baguette/, 250], [/broodje|bolletje|roll/, 60], [/boterham|snee|sneetje/, 35],
  ];
  // Dichtheid (gram per ml) voor lepels, kopjes en liters
  const DENS = [[/olie|oil/, 0.92], [/bloem|meel|flour|bakpoeder|cacao/, 0.55], [/suiker|sugar/, 0.85], [/honing|honey|stroop|syrup/, 1.4], [/boter|butter/, 0.95], [/rijst|rice/, 0.8], [/zout|salt/, 1.2]];
  const UNIT = [
    [/^(kg|kilo|kilogram)$/, 1000, 'g'], [/^(g|gr|gram|grams|grammen)$/, 1, 'g'], [/^mg$/, 0.001, 'g'],
    [/^(l|liter|liters|litre)$/, 1000, 'ml'], [/^dl$/, 100, 'ml'], [/^cl$/, 10, 'ml'], [/^(ml|milliliter)$/, 1, 'ml'],
    [/^(el|eetlepels?|eetl|tbsp|tablespoons?)$/, 15, 'ml'], [/^(tl|theelepels?|theel|tsp|teaspoons?)$/, 5, 'ml'], [/^(kl|koffielepels?)$/, 3, 'ml'],
    [/^(kopje|kopjes|kop)$/, 150, 'ml'], [/^(cups?)$/, 240, 'ml'], [/^(scheut|scheutje)$/, 15, 'ml'],
    [/^(snuf|snufje|mespunt|mespuntje|pinch)$/, 0.5, 'g'], [/^(oz|ounce|ounces)$/, 28.35, 'g'], [/^(lb|lbs|pound|pounds)$/, 453.6, 'g'],
    [/^(handje|handjevol|handvol|handful)$/, 30, 'g'], [/^(takje|takjes|sprig)$/, 2, 'g'], [/^(blaadje|blaadjes|blad|bladeren)$/, 0.5, 'g'],
    [/^(plak|plakken|plakje|plakjes|slice|slices)$/, 20, 'g'], [/^(blik|blikken|can|cans|tin)$/, 400, 'g'], [/^(blikje|blikjes)$/, 150, 'g'],
    [/^(bos|bosje|bunch)$/, 30, 'g'], [/^(teen|tenen|teentje|teentjes|cloves?)$/, 5, 'g'], [/^(stuks?|st|pak|pakje|pakken|zak|zakje|zakjes|krop|kropje|blok|stuk|stukje|pack|bag)$/, 0, 'piece'],
  ];
  const lookup = (list, name) => (list.find(([re]) => re.test(name)) || [])[1];

  // '2 tenen knoflook' → { name: 'knoflook', grams: 10, guess: true }
  function parse(line) {
    let s = String(line).trim(), grams = null, guess = false;
    const inner = s.match(/\((\d+(?:[.,]\d+)?)\s*(g|gr|gram|ml|kg)\)/i);   // '1 blik (400 g) tomaten'
    const m = s.match(QTY_RE);
    let qty = m ? parseNum(m[1]) : NaN;
    const word = !m && s.match(/^(een|één|1\s*\/\s*2|halve|half|a|an|one|half a)\s+/i);   // 'een ui', 'halve citroen'
    if (word) { qty = /hal|half/i.test(word[1]) ? 0.5 : 1; s = s.slice(word[0].length).trim(); }
    if (m && m[2]) { const b = parseNum(m[2]); if (!isNaN(b)) qty = (qty + b) / 2; }
    if (m) s = s.slice(m[0].length).trim();
    s = s.replace(/^(blokjes?|tabletjes?)\s+(\S*bouillon)\b/i, 'bouillonblokje');   // '2 blokjes runderbouillon'
    let unit = null;
    const w = s.match(/^([a-zA-Z.]+)\b\.?\s*/);
    if (w) { const u = UNIT.find(([re]) => re.test(w[1].toLowerCase().replace(/\.$/, ''))); if (u) { unit = u; s = s.slice(w[0].length); if (isNaN(qty)) qty = 1; } }
    s = s.replace(/^(van|of)\s+/i, '');
    const name = s.replace(/\([^)]*\)/g, '').replace(/,.*$/, '').trim() || s;
    if (inner) {
      const n = parseFloat(inner[1].replace(',', '.')) * (/kg/i.test(inner[2]) ? 1000 : 1);
      grams = n * (isNaN(qty) ? 1 : qty);
    } else if (!isNaN(qty)) {
      if (!unit || unit[2] === 'piece') { const p = lookup(PIECE, plain(name)); if (p != null) { grams = qty * p; guess = true; } }
      else if (unit[2] === 'g' && /blik/.test(unit[0].source) && /tonijn|tuna/.test(plain(name))) { grams = qty * 145; guess = true; }
      else if (unit[2] === 'g' && /blik/.test(unit[0].source) && /bonen|erwten|mais|linzen|beans|chickpea/.test(plain(name))) { grams = qty * 240; guess = true; }
      else if (unit[2] === 'g') { grams = qty * unit[1]; guess = /snuf|handje|takje|blaadje|plak|blik|bos|teen/.test(unit[0].source); }
      else { const d = lookup(DENS, plain(name)); grams = qty * unit[1] * (d || 1); guess = !!d || /scheut|kopje/.test(unit[0].source); }
    }
    return { name, grams, guess };
  }

  /* ---------- Opzoeken in de tabel ---------- */
  // Vaste koppelingen voor veelgebruikte ingrediënten: woord in het recept → NEVO-code (eerste die past, wint)
  const ALIAS = [
    [/olijfolie|olijf olie|olive oil/, '601'], [/zonnebloemolie|^olie$|^olie |^oil$|bakolie|neutrale olie|plantaardige olie|vegetable oil/, '317'], [/sesamolie/, '3376'], [/kokosolie/, '3243'],
    [/kookroom|cooking cream/, '2275'], [/slagroom|room\b|cream/, '299'], [/creme fraiche|zure room|sour cream/, '812'],
    [/volle melk|whole milk/, '279'], [/magere melk|skimmed milk/, '294'], [/^melk|halfvolle melk|^milk/, '286'], [/karnemelk|buttermilk/, '289'], [/kokosmelk|coconut milk/, '2290'],
    [/roomboter|^boter|butter/, '310'], [/mozzarella/, '1955'], [/parmezaan|parmigiano|parmesan|grana padano|pecorino/, '718'], [/feta/, '3362'], [/mascarpone/, '2925'],
    [/geraspte kaas|^kaas$|goudse|jonge kaas|belegen kaas|oude kaas|grated cheese|^cheese/, '513'],
    [/volkoren pasta|volkorenpasta|wholewheat pasta/, '811'], [/spaghetti|penne|tagliatelle|pappardelle|fusilli|macaroni|farfalle|rigatoni|linguine|orzo|lasagne|^pasta|conchiglie|orecchiette/, '4'],
    [/zilvervlies|bruine rijst|brown rice/, '712'], [/rijst|rice/, '5'],
    [/bouillonblok|stock cube/, '429'], [/bouillonpoeder/, '842'], [/bouillon|fond\b|stock|broth/, '1528'],
    [/kalfsgehakt/, '1674'], [/half.om.half|gemengd gehakt/, '1434'], [/varkensgehakt/, '1421'], [/lamsgehakt/, '1444'], [/gehakt|minced beef|ground beef/, '1405'],
    [/stoofvlees|runderlappen|sukadelap|riblap|draadjesvlees/, '1412'], [/kipdij|kippendij|dijfilet|chicken thigh/, '1305'], [/drumstick|kippenpoot|kippenbout/, '2090'], [/kipfilet|kippenborst|chicken breast/, '1634'],
    [/ontbijtspek|bacon/, '639'], [/pancetta|spekblok|spekjes|gerookt spek/, '343'], [/zalmfilet|zalm|salmon/, '1587'], [/garnaal|garnalen|gamba|prawn|shrimp/, '3320'],
    [/tonijnsteak/, '2297'], [/tonijn|tuna/, '1590'], [/rookworst/, '324'], [/chipolata|braadworst|worstje|sausage/, '1417'],
    [/cherrytomaat|kerstomaat|cherry tomato/, '2731'], [/gepelde tomaten|tomaten uit blik|tomatenblokjes|tomaten in blik|canned tomato|chopped tomato|blik tomaten/, '2293'],
    [/passata|gezeefde tomaten/, '2498'], [/tomatenpuree|tomato paste/, '141'],
    [/sjalot|lente-?ui|bosui|shallot|spring onion/, '63'], [/rode ui|red onion/, '5459'],
    [/knolselderij|celeriac/, '558'], [/zuurkool|sauerkraut/, '73'], [/ijsbergsla|iceberg/, '1399'],
    [/kikkererwt|chickpea/, '660'], [/kidneybon|kidney bean/, '3184'], [/witte bonen|bruine bonen/, '660'],
    [/walnot|walnut/, '206'], [/amandel|almond/, '198'], [/cashew/, '199'], [/hazelnot|hazelnut/, '200'], [/pinda's|pindas|peanuts/, '204'],
    [/havermout|havervlok|oats/, '213'], [/bananen|banaan|banana/, '151'],
    [/tortilla|wrap/, '2359'], [/stokbrood|baguette/, '2793'], [/brood|bread/, '2351'],
    [/gedroogde gist|droge gist|^gist|dried yeast/, '1025'], [/verse gist/, '950'],
    [/azijn|vinegar/, '2615'], [/sojasaus|soy sauce|ketjap asin/, '1213'], [/ketjap|kecap/, '1215'],
    [/gembersiroop/, '3357'], [/ahornsiroop|maple/, '3063'], [/verse gember|gember|ginger/, '832'],
    [/bloemkool|cauliflower/, '14'], [/^bloem$|^bloem |tarwebloem|patentbloem|zelfrijzend|all-purpose flour|^flour/, '220'], [/pure chocolade|dark chocolate/, '432'], [/melkchocolade|milk chocolate/, '431'], [/witte chocolade|white chocolate/, '2266'],
    [/basterdsuiker|bruine suiker|brown sugar/, '374'], [/poedersuiker|kristalsuiker|^suiker|^sugar/, '377'],
    [/basilicum|basil/, '2177'], [/kerrie|curry/, '1223'], [/^ei$|eieren|^eggs?$/, '83'], [/zoete aardappel|sweet potato/, '671'], [/aardappel|potato/, '1'], [/wortel|winterpeen|peen|carrot/, '71'],
  ];
  function alias(name) {
    if (!byCode) return null;
    const p = plain(name).replace(/\([^)]*\)/g, '').trim();
    for (const [re, code] of ALIAS) if (re.test(p)) return byCode.get(code) || null;
    return null;
  }
  // Eigen woorden die in de tabel anders heten (wordt aangevuld zodra de echte tabel er is)
  const SYN = { winterpeen: 'wortel', peen: 'wortel', pancetta: 'spek', spekblokje: 'spek', parmezaan: 'parmezaanse', parmigiano: 'parmezaanse' };
  const RAW = /\b(rauw|onbereid|ongekookt|droog)\b/, COOKED = /\b(bereid|gekookt|gebakken|gestoofd|gegrild|gefrituurd|ingeblikt)\b/;
  function score(it, f) {
    let s = 0;
    for (const t of it) {
      if (f.toks.includes(t)) s += 3;
      else if (f.toks.some(x => x.length > 3 && (x.startsWith(t) || t.startsWith(x) || t.endsWith(x) || x.endsWith(t)))) s += 2;
      else if (f.toks.some(x => x.length > 4 && (t.includes(x) || x.includes(t)))) s += 1;
    }
    if (!s) return 0;
    if (f.toks[0] && it.some(t => t === f.toks[0] || t.endsWith(f.toks[0]) || f.toks[0].startsWith(t))) s += 1.5;  // hoofdwoord van het product
    const p = plain(f[1]);
    if (RAW.test(p)) s += 0.6; else if (COOKED.test(p)) s -= 0.6;
    if (/lunch|borrel|kant-en-klaar|huishoudelijk|maaltijd|salade|stamppot/.test(p)) s -= 1.5;   // samengestelde gerechten liever niet
    return s - f.toks.length * 0.25;
  }
  function search(text, n = 1) {
    if (!data) return [];
    const it = toks(text).map(t => SYN[t] || t);
    if (!it.length) return [];
    return data.f.map(f => [score(it, f), f]).filter(x => x[0] > 1.5).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
  }

  /* ---------- Rekenen ---------- */
  const SKIP_HEAD = /benodigd|materiaal|keukengerei|equipment|tools|serveren met|garnering/i;
  const NEGLIGIBLE = /^(peper|zout|peper en zout|zout en peper|water|ijsblokjes|salt|pepper|salt and pepper)\b/i;
  const TRACE = /laurier|tijm|bakpoeder|zuiveringszout|baking (soda|powder)|vanille-?extract|vanilla extract|saffraan|saffron|bay lea|thyme/i;
  // Gekoppeld onderdeel (bijv. 'Oubliehoorntjes' bij ijs): voedingswaarde uit dat recept halen.
  // Hoeveel ervan? Grammen als die er staan, anders het aantal als porties van het onderdeel, anders het hele recept.
  function partShare(l, p, sub) {
    if (p.grams != null && !p.guess) {
      const all = sub.items.reduce((a, it) => a + (it.food && it.grams != null ? it.grams : 0), 0);
      if (all > 0) return { f: p.grams / all, txt: Math.round(p.grams) + ' g' };
    }
    const m = l.match(QTY_RE);
    if (m) { const q = parseNum(m[1]); if (q > 0) return { f: q / sub.n, txt: tt('{a} van {b} porties', { a: m[1], b: sub.n }) }; }
    return { f: 1, txt: tt('het hele recept') };
  }
  function compute(r, depth = 0) {
    const items = [], all = typeof ingrNoTools === 'function' ? ingrNoTools(r.ingredients) : lines(r.ingredients);
    let parts = new Map();
    try { if (depth < 2 && typeof relatedOf === 'function') parts = ingredientLinks(all, relatedOf(r).parts); } catch { /* geen koppelingen */ }
    let skipping = false;
    all.forEach((l, i) => {
      if (l.startsWith('#')) { skipping = SKIP_HEAD.test(l); return; }
      if (skipping) return;
      const p = parse(l), key = keyOf(p.name);
      if (!key) return;
      const own = r.nutri && Object.prototype.hasOwnProperty.call(r.nutri, key) ? r.nutri[key] : undefined;
      if (own === 0) { items.push({ line: l, key, skip: true }); return; }
      if (own == null && parts.has(i)) {
        const part = parts.get(i).recipe, sub = compute(part, depth + 1);
        if (sub.ok) { const sh = partShare(l, p, sub); items.push({ line: l, key, part, sub, share: sh.f, shareTxt: sh.txt }); return; }
      }
      if ((p.grams == null && NEGLIGIBLE.test(p.name)) || TRACE.test(p.name)) { items.push({ line: l, key, skip: true, auto: true }); return; }
      const food = own != null ? byCode.get(own) : alias(p.name) || search(p.name)[0];
      items.push({ line: l, key, food: food || null, grams: p.grams, guess: p.guess, own: own != null });
    });
    const tot = Object.fromEntries(Object.keys(K).map(k => [k, 0]));
    for (const it of items) {
      if (it.part) for (const k in K) tot[k] += it.sub.tot[k] * it.share;
      else if (it.food && it.grams != null) for (const k in K) tot[k] += (+it.food[K[k]] || 0) * it.grams / 100;
    }
    const counted = items.filter(i => !i.skip), ok = counted.filter(i => i.part || (i.food && i.grams != null));
    const n = Math.max(1, +r.servings || 1);
    const per = Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, v / n]));
    return { items, tot, per, n, ok: ok.length, of: counted.length };
  }

  /* ---------- Weergave ---------- */
  const g = v => v >= 10 ? Math.round(v) + ' g' : (Math.round(v * 10) / 10).toString().replace('.', I18N.lang === 'en' ? '.' : ',') + ' g';
  const nameOf = f => I18N.lang === 'en' && f[2] ? f[2] : f[1];
  const source = () => data?.v || 'NEVO-online, RIVM';

  // Ingeklapt of open: per toestel onthouden, voor alle recepten
  const closed = () => { try { return localStorage.getItem('ricetta-nv-closed') === '1'; } catch { return false; } };
  function blockHtml(c) {
    if (!c.ok) return `<div class="nv nv-empty"><p>${tt('Geen voedingswaarde te berekenen: Ricetta herkent de ingrediënten of hoeveelheden niet.')}</p><div class="nv-foot"><span>${tt('NEVO, RIVM')}</span><button type="button" class="link" data-nv-more>${tt('Bekijk')} ›</button></div></div>`;
    const p = c.per, e = p.prot * 4 + p.cho * 4 + p.fat * 9 || 1;
    const shut = closed();
    return `<div class="nv${shut ? ' closed' : ''}">
      <button type="button" class="nv-h" aria-expanded="${!shut}" data-nv-toggle><svg class="nv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7.5c-1.6-1.2-3.6-1.4-5.2-.6C4.4 8.1 3.6 11 4.5 14.3 5.4 17.8 7.8 21 10 21c.8 0 1.3-.4 2-.4s1.2.4 2 .4c2.2 0 4.6-3.2 5.5-6.7.9-3.3.1-6.2-2.3-7.4-1.6-.8-3.6-.6-5.2.6z"/><path d="M12 7.5c0-2 .8-3.6 2.5-4.5"/><path d="M12.6 5.2c1.9.4 3.4-.3 4.2-1.9-1.9-.5-3.5.2-4.2 1.9z"/></svg><h4>${tt('Voedingswaarde')}</h4>
        <span class="nv-open-txt">${tt('per portie · 1 van {n}', { n: c.n })}</span><span class="nv-shut-txt">${tt('{k} kcal per portie', { k: Math.round(p.kcal) })}</span>
        <svg class="nv-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
      <div class="nv-body">
      <div class="nv-big"><div><b>${Math.round(p.kcal)}</b><small>kcal</small></div>${[[p.prot, 'eiwit', 4], [p.cho, 'koolhydraten', 4], [p.fat, 'vet', 9]].map(([v, l, f], i) => `<div><b>${g(v)}</b><small><i class="nv-dot nv-d${i + 1}"></i>${tt(l)}</small><span class="nv-pct">${Math.round(v * f * 100 / e)}%</span></div>`).join('')}</div>
      <p class="nv-cap">${tt('Waar de calorieën vandaan komen')}</p>
      <div class="nv-bar" aria-hidden="true"><i style="width:${p.prot * 400 / e}%"></i><i style="width:${p.cho * 400 / e}%"></i><i style="width:${p.fat * 900 / e}%"></i></div>
      <div class="nv-small"><span><i class="nv-dot nv-d2"></i>${tt('koolhydraten, waarvan suikers')} <b>${g(p.sugar)}</b></span><span><i class="nv-dot"></i>${tt('zout')} <b>${g(p.salt)}</b></span></div>
      <div class="nv-foot"><span>${tt('{a} van {b} ingrediënten', { a: c.ok, b: c.of })} · NEVO, RIVM</span><button type="button" class="link" data-nv-more>${tt('Bekijk')} ›</button></div>
      </div>
    </div>`;
  }

  function itemHtml(it) {
    let sub, kcal = '';
    if (it.part) { sub = `${tt('uit het recept {t}', { t: esc(it.part.title) })} · ${esc(it.shareTxt)}`; kcal = Math.round(it.sub.tot.kcal * it.share) + ' kcal'; }
    else if (it.skip) sub = it.auto ? tt('Telt niet mee (naar smaak)') : tt('Telt niet mee');
    else if (!it.food) sub = tt('Niet gevonden: tik om te kiezen');
    else if (it.grams == null) sub = `${esc(nameOf(it.food))} · ${tt('hoeveelheid onbekend')}`;
    else { sub = `${esc(nameOf(it.food))} · ${Math.round(it.grams)} g${it.guess ? ` · <span class="nv-guess">${tt('geschat')}</span>` : ''}`; kcal = Math.round(it.food[K.kcal] * it.grams / 100) + ' kcal'; }
    const miss = !it.skip && !it.part && (!it.food || it.grams == null);
    return `<button type="button" class="nv-li${miss ? ' miss' : ''}${it.skip ? ' skip' : ''}" data-nv-key="${esc(it.key)}"><span>${esc(it.line)}</span><em>${sub}</em><b>${kcal || '–'}</b></button>`;
  }

  async function saveOwn(r, key, code) {
    const fresh = (await DB.get(r.id)) || r;
    fresh.nutri = { ...(fresh.nutri || {}) };
    if (code === undefined) delete fresh.nutri[key]; else fresh.nutri[key] = code;
    if (!Object.keys(fresh.nutri).length) delete fresh.nutri;
    fresh.updatedAt = Date.now();
    await DB.put(fresh); await loadRecipes();
    r.nutri = fresh.nutri;
  }

  function openDetail(r, onChange) {
    const s = openAccSheet(`<div class="sheet-head"><h3>${tt('Voedingswaarde')}</h3><button class="text-btn" data-close>${tt('Klaar')}</button></div><div id="nvBody"></div>`, tt('Voedingswaarde'));
    const list = () => {
      const c = compute(r);
      s.$('#nvBody').innerHTML = `<p class="acc-sheet-text">${tt('Ricetta zoekt elk ingrediënt op in de Nederlandse voedingsmiddelentabel. Klopt een koppeling niet, tik er dan op en kies een ander product; dat onthoudt Ricetta voor dit recept.')}</p>
        ${c.items.map(itemHtml).join('')}
        <p class="acc-sheet-text nv-note">${c.ok ? tt('Totaal {k} kcal, voor {n} porties.', { k: Math.round(c.tot.kcal).toLocaleString(I18N.lang === 'en' ? 'en' : 'nl'), n: c.n }) + ' ' : ''}${tt('Bron: {s}. Een schatting, geen medisch advies.', { s: esc(source()) })}</p>`;
      s.el.querySelectorAll('[data-nv-key]').forEach(b => b.onclick = () => pick(c.items.find(i => i.key === b.dataset.nvKey)));
    };
    const pick = it => {
      s.$('#nvBody').innerHTML = `<p class="nv-pick-line">${esc(it.line)}</p>
        <input type="search" class="nv-q" id="nvQ" value="${esc(it.food ? nameOf(it.food) : parse(it.line).name)}" placeholder="${tt('Zoek een product')}" autocomplete="off">
        <div id="nvRes"></div>
        <div class="nv-pick-acts"><button type="button" class="btn ghost" id="nvSkip">${tt('Niet meetellen')}</button>${it.own || (it.skip && !it.auto) ? `<button type="button" class="btn ghost" id="nvAuto">${tt('Automatisch kiezen')}</button>` : ''}<button type="button" class="link" id="nvBack">${tt('Terug')}</button></div>`;
      const q = s.$('#nvQ'), res = s.$('#nvRes');
      const show = () => {
        const found = search(q.value, 25);
        res.innerHTML = found.length ? found.map(f => `<button type="button" class="nv-res${it.food && it.food[0] === f[0] ? ' on' : ''}" data-code="${esc(f[0])}"><span>${esc(nameOf(f))}</span><small>${Math.round(f[K.kcal])} kcal / 100 g</small></button>`).join('')
          : `<p class="acc-sheet-text">${tt('Niets gevonden. Probeer een ander woord.')}</p>`;
        res.querySelectorAll('[data-code]').forEach(b => b.onclick = async () => { await saveOwn(r, it.key, byCode.get(b.dataset.code)?.[0] ?? b.dataset.code); list(); onChange?.(); });
      };
      q.oninput = show; show();
      s.$('#nvSkip').onclick = async () => { await saveOwn(r, it.key, 0); list(); onChange?.(); };
      if (s.$('#nvAuto')) s.$('#nvAuto').onclick = async () => { await saveOwn(r, it.key, undefined); list(); onChange?.(); };
      s.$('#nvBack').onclick = list;
    };
    list();
  }

  // Blok op de receptpagina vullen (alleen als het aanstaat en de tabel er is)
  async function mount(el, r) {
    if (!el || !on()) return;
    const d = await load();
    if (!d || !el.isConnected) { el.remove(); return; }
    const draw = () => {
      el.innerHTML = blockHtml(compute(r));
      el.querySelector('[data-nv-more]').onclick = () => openDetail(r, draw);
      const t = el.querySelector('[data-nv-toggle]');
      if (t) t.onclick = () => {
        const shut = el.querySelector('.nv').classList.toggle('closed');
        t.setAttribute('aria-expanded', !shut);
        try { localStorage.setItem('ricetta-nv-closed', shut ? '1' : '0'); } catch { /* */ }
      };
    };
    draw();
  }

  /* ---------- Kaartjes in het overzicht: calorieën per portie ---------- */
  const kcalCache = new Map();
  function kcalOf(r) {
    let rel = ''; try { rel = relatedOf(r).parts.map(x => x.id + ':' + (x.updatedAt || '')).join(','); } catch { /* geen koppelingen */ }
    const key = [r.id, r.updatedAt || '', r.servings || '', r.ingredients || '', JSON.stringify(r.nutri || {}), rel].join('|');
    if (!kcalCache.has(key)) { const c = compute(r); kcalCache.set(key, c.ok ? Math.round(c.per.kcal) : null); }
    return kcalCache.get(key);
  }
  // Lege plek op het kaartje; fill() vult hem zodra de tabel er is (zo blijft het overzicht snel)
  const tag = r => on() && state.recipes.includes(r) && r.ingredients ? `<span class="nv-kcal" data-kcal="${esc(r.id)}" hidden></span>` : '';
  async function fill(root) {
    if (!root || !on() || !root.querySelector('[data-kcal]')) return;
    if (!(await load())) return;
    const spots = [...root.querySelectorAll('[data-kcal]')];
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      if (s.isConnected) {
        const r = recipeById(s.dataset.kcal), k = r ? kcalOf(r) : null;
        if (k != null) { s.textContent = (s.parentNode.textContent.trim() ? ' · ' : '') + k + ' kcal'; s.hidden = false; }
      }
      if (i % 25 === 24) await new Promise(res => setTimeout(res));   // lange lijsten in stukjes, zodat scrollen soepel blijft
    }
  }

  return { on, set, load, parse, search, compute, mount, keyOf, tag, fill };
})();
