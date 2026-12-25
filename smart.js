'use strict';

/* Slim zoeken: een gewone vraag in het zoekveld ("iets vegetarisch binnen 30 minuten voor 6 personen").
   Alles gebeurt op het toestel zelf, zonder AI en zonder internet. Uit de vraag komen: tijd, vegetarisch/vegan,
   aantal personen, wat er wel in moet en wat er niet in mag. Staat de tijd of vegetarisch niet bij een recept,
   dan wordt het geschat uit de bereiding en de ingrediënten. Een schatting is altijd als schatting te zien. */
const Smart = (() => {
  const key = s => searchKey(s).replace(/[’‘`´]/g, "'").replace(/[–—]/g, '-');

  /* ---------- Getallen en tijden ---------- */
  const NUMS = { een: 1, one: 1, an: 1, a: 1, twee: 2, two: 2, drie: 3, three: 3, vier: 4, four: 4, vijf: 5, five: 5, zes: 6, six: 6, zeven: 7, seven: 7,
    acht: 8, eight: 8, negen: 9, nine: 9, tien: 10, ten: 10, elf: 11, eleven: 11, twaalf: 12, twelve: 12, vijftien: 15, fifteen: 15, twintig: 20, twenty: 20,
    vijfentwintig: 25, dertig: 30, thirty: 30, veertig: 40, forty: 40, vijfenveertig: 45, vijftig: 50, fifty: 50, zestig: 60, sixty: 60, negentig: 90, ninety: 90,
    half: .5, halve: .5, anderhalf: 1.5, anderhalve: 1.5 };
  // Voltallen zoals in "met z'n vieren"
  const ENEN = { tweeen: 2, drieen: 3, vieren: 4, vijven: 5, zessen: 6, zevenen: 7, achten: 8, negenen: 9, tienen: 10 };
  const N = `(?:\\d+(?:[.,]\\d+)?\\s?[½¼¾]?|[½¼¾]|(?:${Object.keys(NUMS).sort((a, b) => b.length - a.length).join('|')})(?![a-z]))`;
  const FRAC = { '½': .5, '¼': .25, '¾': .75 };
  function num(s) {
    s = String(s).trim();
    if (s in NUMS) return NUMS[s];
    const m = s.match(/^(\d+(?:[.,]\d+)?)?\s*([½¼¾])?$/);
    return m ? (m[1] ? parseFloat(m[1].replace(',', '.')) : 0) + (m[2] ? FRAC[m[2]] : 0) : NaN;
  }
  const HOUR = '(?:uurtjes?|uren|uur|u|hours?|hrs?|h)(?![a-z])', MIN = '(?:min(?:u[a-z]*|s)?)(?![a-z])\\.?', QUART = '(?:kwartier(?:tje)?)(?![a-z])';
  const DUR_RE = new RegExp([
    `(?<![a-z\\d])(?<hh>\\d+)\\s?(?:u|h|uur)\\s?(?<mm>[0-5]\\d)(?!\\d)`,                                       // 1u30
    `(?<![a-z\\d.,])half\\s?(?:uurtje|uur|an hour|hour)(?![a-z])`,                                        // halfuur, half an hour
    `(?<![a-z\\d.,])(?:an|one) hour and a half(?![a-z])`,
    `(?<![a-z\\d.,])(?:(?<a>${N})\\s*(?:-|a|tot|to|of|or)\\s*)?(?<b>${N})[\\s-]*(?:(?<uh>${HOUR})|(?<uq>${QUART})|(?<um>${MIN}))`,
    `(?<![a-z])(?<q>${QUART})`,
  ].join('|'), 'g');
  // Alle tijden in een tekst: [{ start, end, lo, hi }] in minuten. "1 uur en 15 minuten" wordt één tijd.
  function durations(text) {
    const out = [];
    for (const m of text.matchAll(DUR_RE)) {
      const g = m.groups;
      let lo, hi, hour = false;
      if (g.hh) lo = hi = +g.hh * 60 + +g.mm;
      else if (g.q) lo = hi = 15;
      else if (g.b) {
        const f = g.uh ? 60 : g.uq ? 15 : 1;
        hi = num(g.b) * f; lo = g.a ? num(g.a) * f : hi; hour = !!g.uh;
      } else lo = hi = m[0].includes('and a half') ? 90 : 30;
      if (!(hi > 0) || hi > 10080) continue;
      const d = { start: m.index, end: m.index + m[0].length, lo, hi, hour }, prev = out[out.length - 1];
      if (prev && prev.hour && !hour && hi < 60 && /^\s*(?:en|and|,)?\s*(?:een\s*)?$/.test(text.slice(prev.end, d.start))) { prev.end = d.end; prev.lo += lo; prev.hi += hi; prev.hour = false; }
      else out.push(d);
    }
    return out;
  }

  /* ---------- Wat zit erin? ---------- */
  // Woorden die een ingrediënt plantaardig maken: "vegetarisch gehakt", "vegan spekjes"
  const VEGGIE = /(?<![a-z])(?:vega|veggie|vegetarisch|vegetarische|vegetarian|vegan|veganistisch|veganistische|plantaardig|plantaardige|plant-based|meat-free|vleesvrij|vleesvrije|nep[a-z]+)(?![a-z])/;
  const VEGAN = /(?<![a-z])(?:vegan|veganistisch|veganistische|plantaardig|plantaardige|plant-based|dairy-free|zuivelvrij|zuivelvrije|soja|soy|kokos|coconut|haver|oat|amandel|almond|rijst|cashew)(?![a-z])/;
  const NOT_MEAT = /^(?:vlees(?:tomaat|tomaten|vervang[a-z]*)|(?:vrucht|kokos|tomaten|avocado|mango)vlees|(?:kip|gehakt|vlees|spek|vis|hamburger|schnitzel|gyros|shoarma|kebab|bbq|steak)(?:pen)?-?(?:kruiden|kruidenmix)|(?:hamburger|worsten|shoarma)-?(?:brood|broodjes|bollen|bol|buns?)|graham[a-z]*|lamsoor|lamsoren|(?:bloemkool|kool|knolselderij|biet[a-z]*|paddenstoelen?|aubergine|portobello)-?(?:steaks?|burgers?|schnitzels?)|(?:bonen|groente|linzen|kikkererwten|bieten|kaas|soja|tofu)(?:burgers?|schnitzels?|worst(?:jes)?|gehakt|ballen|balletjes))$/;
  const MEAT = new RegExp('^(?:' + [
    'kip(?:$|pen|fil|dij|gehakt|bout|vleugel|stuk|reep|repen|sate|schnitzel|lever|nugget|burger|blok|poulet|worst|haas|ham|rol|shoarma|gyros|-)[a-z-]*', 'kippe[a-z-]*',
    '(?:rund|runder|kalfs|kalf|varken|varkens|lams|osse|ossen|eenden?|ganzen|kalkoen|konijn|konijnen|hert|herten|reeen|ree|zwijn|zwijnen|fazant|fazanten|parelhoen|struisvogel|paarden)(?!bes|tong$)[a-z-]*', 'lam', 'gans', 'duif', 'duiven',
    '[a-z-]*(?:vlees|spek|spekjes|spekblokjes|spekreepjes|speklap|speklappen|spekreep|biefstuk|biefstukken|biefstukjes|ham|worst|worsten|worstje|worstjes|burger|burgers|schnitzel|schnitzels|haasje|haasjes|filetlapjes|karbonade|karbonades|gehakt|gehaktbal|gehaktballen|gehaktballetjes|gehaktbrood|steak|steaks|carpaccio|poulet|hachee|riblap|riblappen|sucadelappen|sukadelappen|sucadelap|sukadelap|sukadevlees|kotelet|koteletten|rollade|saucijs|saucijsjes|saucijzen|saucijzenbroodjes|ribs)',
    'vlees[a-z-]*', 'spek[a-z-]*', 'ham(?:blok|reep|lap|plak|burger|hock|men)[a-z]*', 'bief[a-z]*',
    'bacon', 'pancetta', 'chorizo[a-z]*', 'salami', 'prosciutto', 'guanciale', 'mortadella', 'nduja', 'merguez', 'bresaola', 'coppa', 'speck', 'lardo', 'lardons?', 'leverpastei', 'kippenlevertjes', 'levertjes', 'pate',
    'ribeye', 'rib-eye', 'entrecote', 'bavette', 'ossobuco', 'rosbief', 'pastrami', 'tartaar', 'shoarma[a-z]*', 'gyros[a-z]*', 'kebab[a-z]*', 'doner', 'slavinken?', 'frikandel(?:len)?', 'drumsticks?', 'bouten', 'eendenbouten', 'kluif', 'schenkel', 'merg(?:pijp|pijpen)?', 'reuzel', 'gelatine[a-z]*',
    'chicken', 'beef', 'pork', 'lamb', 'veal', 'turkey', 'duck', 'goose', 'rabbit', 'venison', 'meat', 'meatballs?', 'mince', 'sausages?', 'sirloin', 'brisket', 'gammon', 'lard', 'gelatin', 'spareribs?',
  ].join('|') + ')$');
  const NOT_FISH = /^(?:oesterzwam(?:men)?|vis(?:kruiden[a-z]*|ite)|lavis|tarvis)$/;
  const FISH = new RegExp('^(?:' + [
    '(?:an[st]jo|inkt|stok|schel|kool|zwaard|zalm|rood|zee|kabeljauw|klip|wit|tonijn|kat|pijlinkt|heek)?vis', 'inktvis[a-z]*', 'ansjovis[a-z]*', 'heilbot[a-z]*', '(?:wit)?vis(?:$|-|fil|stick|bouillon|saus|fond|soep|koek|stuk|stoof|burger|graat)[a-z-]*', 'vissen',
    'zalm[a-z]*', 'tonijn[a-z]*', 'forel[a-z]*', 'haring[a-z]*', 'makreel[a-z]*', 'sardien[a-z]*', 'sardines?', 'kabeljauw[a-z]*', 'pangasius[a-z]*', 'tilapia[a-z]*', 'tong', 'tongfilets?', 'zeetong', 'sliptong(?:en|etjes)?', 'tongschar', 'schol', 'scholfilets?', 'zeebaars[a-z]*', 'snoekbaars[a-z]*', 'baars', 'dorade[a-z]*', 'rog', 'paling', 'kibbeling', 'lekkerbekjes?', 'zeeduivel', 'zeewolf', 'poon',
    '[a-z]*garna(?:al|len)[a-z]*', '[a-z]*gamba[a-z]*', 'scampi[a-z]*', 'kreeft[a-z]*', 'rivierkreeft[a-z]*', 'langoustines?', 'krab', 'krab(?:vlees|stick|salade)[a-z]*', 'mossel[a-z]*', 'kokkels?', 'vongole', 'coquilles?', 'jakobsschelp(?:en)?', 'oester[a-z]*', 'octopus', 'calamar[a-z]*', 'zeevruchten[a-z]*', 'kaviaar', 'surimi[a-z]*', 'dashi[a-z]*', 'bonito[a-z]*', 'katsuobushi', 'trassi', 'worcester[a-z]*',
    'fish', 'salmon', 'tuna', 'cod', 'trout', 'herrings?', 'mackerel', 'haddock', 'halibut', 'prawns?', 'shrimps?', 'crab', 'crabmeat', 'lobsters?', 'mussels?', 'clams?', 'scallops?', 'oysters?', 'anchov(?:y|ies)', 'seafood', 'squid',
  ].join('|') + ')$');
  const EGG = /^(?:ei|eieren|eitje|eitjes|ei(?:dooier|geel|wit)[a-z]*|dooiers?|scharrelei(?:eren)?|kwartelei(?:eren|tjes)?|eiernoedels|eggs?|yolks?|mayonaise|mayonnaise|mayo|meringue|brioche[a-z]*)$/;
  const NOT_DAIRY = /^(?:pindakaas|(?:kokos|amandel|haver|soja|rijst|noten|cashew)-?(?:melk|room|drink|yoghurt|kwark)[a-z]*|(?:pinda|cacao|amandel|noten|cashew)boter|boter(?:bonen|boon|noot|nootpompoen|bloem|nut)|kaasdoek|melkzuur|butternut|buttercup)$/;
  const DAIRY = /^(?:[a-z-]*melk|melkpoeder|melkchocolade[a-z]*|[a-z-]*boter|botervloot|[a-z-]*kaas|kaas[a-z]*|parmezaan[a-z]*|parmigiano|parmesan|pecorino|mozzarella|feta|ricotta|mascarpone|cheddar|gruyere|emmentaler|brie|camembert|gorgonzola|halloumi|burrata|boursin|manchego|paneer|grana|gouda|comte|taleggio|(?:slag|kook|schenk|creme)?room(?:boter|kaas|ijs)?|creme|yoghurt[a-z]*|yogh?urt|kwark|karnemelk|roomijs|vanille-?ijs|vanilleijs|ijs|ghee|milk|buttermilk|butter|cheese|cream|custard|pesto)$/;
  const HONEY = /^(?:honing[a-z]*|honey)$/;
  const NUTS = /^(?:[a-z]*no(?:ot|ten)(?:jes)?|amandel[a-z]*|cashew[a-z]*|pistache[a-z]*|pecan[a-z]*|macadamia[a-z]*|pinda[a-z]*|nuts?|almonds?|walnuts?|hazelnuts?|pistachios?|peanuts?|notenmix|praline|marsepein|marzipan|frangipane)$/;
  const NOT_NUTS = /^(?:(?:muskaat|nootmuskaat|boter|kokos)no(?:ot|ten)|nootmuskaat|butternut)$/;
  const PASTA = /^(?:[a-z]*pasta(?!saus)[a-z]*|spaghetti[a-z]*|penne|tagliatelle|macaroni|lasagne[a-z]*|fusilli|farfalle|rigatoni|orzo|linguine|fettuccine|pappardelle|ravioli|tortellini|orecchiette|cannelloni|conchiglie|bucatini|gnocchi)$/;
  const NOT_PASTA = /^(?:(?:curry|tomaten|sambal|miso|amandel|sesam|olijven|truffel|knoflook|dadel)pasta)$/;

  // "gehakt" is vlees in "500 g gehakt", maar niet in "1 ui, gehakt" of "fijn gehakt"
  const MINCE_OK = /^(?:mager|magere|gemengd|gekruid|rul|los|vers|biologisch|italiaans|half|half-om-half|om|en|h\.?o\.?h|\d.*|[½¼¾]|gram|gr|g|kg|kilo|pond|ons|pakje|pak|bakje|bak|portie|st|stuks|ongeveer|ca|circa|of|het|dit|met|de)$/;
  // Dieren(producten) in één regel; geeft bijv. { meat: true, dairy: true }
  function scan(line, hit = {}) {
    for (const part of key(line).split(/\s(?:of|or)\s|\//)) {
      const w = part.match(/[a-z0-9½¼¾]+(?:[-.'][a-z0-9]+)*/g) || [], marked = VEGGIE.test(part), vegan = VEGAN.test(part);
      w.forEach((x, i) => {
        const prev = w[i - 1] || '', next = w[i + 1] || '';
        if (!marked) {
          if (x === 'gehakt') { if (w.slice(0, i).every(p => MINCE_OK.test(p)) && !/[,(]/.test(part.slice(0, part.indexOf('gehakt')))) hit.meat = true; }
          else if (MEAT.test(x) && !NOT_MEAT.test(x) && !(prev === 'coconut' && x === 'meat') && !(x === 'beef' && /^tomato/.test(next))) hit.meat = true;
          if (FISH.test(x) && !NOT_FISH.test(x) && !(/^oysters?$/.test(x) && /^mushroom/.test(next))) hit.fish = true;
        }
        if (NUTS.test(x) && !NOT_NUTS.test(x)) hit.nuts = true;
        if (PASTA.test(x) && !NOT_PASTA.test(x)) hit.pasta = true;
        if (vegan) return;
        if (EGG.test(x)) hit.egg = true;
        if (DAIRY.test(x) && !NOT_DAIRY.test(x) && !(x === 'room' && /^temp/.test(next)) && !(x === 'butter' && (/^beans?$/.test(next) || /^(?:peanut|cocoa|nut)$/.test(prev))) && !(x === 'cream' && next === 'of')) hit.dairy = true;
        if (HONEY.test(x)) hit.honey = true;
      });
    }
    return hit;
  }

  /* ---------- Wat weten we van een recept? (één keer uitrekenen, daarna onthouden) ---------- */
  const memo = new WeakMap();
  function facts(r) {
    let f = memo.get(r);
    if (f) return f;
    const ing = ingrNoTools(r.ingredients), food = ing.filter(l => !l.startsWith('#'));
    const hit = {};
    [r.title, ...food].forEach(l => scan(l || '', hit));
    f = { hit, hasIng: food.length > 0, diet: dietOf(r), dietGuess: false, ...timeOf(r, food.length) };
    if (!f.diet && f.hasIng && !hit.meat && !hit.fish) { f.diet = hit.egg || hit.dairy || hit.honey ? 'vegetarisch' : 'vegan'; f.dietGuess = true; }
    f.old = searchKey([r.title, ...coursesOf(r), ...catsOf(r), r.ingredients, (r.tags || []).join(' '),
      dietOf(r) === 'vegan' ? 'vegan veganistisch plantaardig vegetarisch vega veggie vegetarian plant-based' : dietOf(r) ? 'vegetarisch vega veggie vegetarian' : ''].join(' '));
    f.words = key([r.title, r.description, ...coursesOf(r), ...coursesOf(r).map(c => tt(c)), ...catsOf(r), ...catsOf(r).map(c => tt(c)), ...food, (r.tags || []).join(' ')].join(' \n '));
    f.inside = key([r.title, ...food].join(' \n '));
    f.steps = key(`${r.title}\n${r.steps || ''}\n${splitTools(r.ingredients, r.steps).tools.join('\n')}`);
    f.course = coursesOf(r).length > 0;
    memo.set(r, f);
    return f;
  }
  // Tijd van een recept: ingevuld, of geschat uit de titel, omschrijving en bereiding
  function timeOf(r, nIng) {
    const known = (+r.prepTime || 0) + (+r.cookTime || 0);
    if (known > 0) return { time: known, timeGuess: false };
    const claim = durations(key(`${r.title}. ${r.description || ''}. ${(r.tags || []).join('. ')}`));
    if (claim.length) return { time: Math.round(claim[0].hi), timeGuess: true };
    const steps = lines(r.steps).filter(l => !l.startsWith('#'));
    if (!steps.length) return { time: 0, timeGuess: false };
    let sum = 0; const seen = new Set();
    for (const s of steps.map(key)) {
      for (const d of durations(s)) {
        const before = s.slice(Math.max(0, d.start - 24), d.start);
        if (/(?:om de|elke|iedere|every|laatste|last|eerste|first)\s*$/.test(before)) continue;
        if (/(?:^|\s)(?:na|after)\s*(?:ongeveer|circa|ca\.?|about)?\s*$/.test(before) && seen.has(d.hi)) continue;   // "na 20 minuten" herhaalt vaak de stap ervoor
        seen.add(d.hi); sum += d.hi;
      }
      if (/(?<![a-z])(?:een nacht|nachtje|overnight)(?![a-z])/.test(s)) { seen.add(480); sum += 480; }
    }
    const all = steps.map(key).join(' ');
    if (!sum) sum = /stoof|stoven|sudder|simmer|stew/.test(all) ? 60 : /(?<![a-z])oven(?![a-z])/.test(all) ? 30 : /kook|koken|bak|gaar|boil|fry|cook/.test(all) ? 15 : 0;
    const prep = 5 + Math.min(20, nIng * 1.5);   // snijden en klaarzetten
    return { time: Math.max(5, Math.ceil((sum + prep) / 5) * 5), timeGuess: true };
  }

  /* ---------- De vraag lezen ---------- */
  const STOP = new Set(('ik we wij je jij jullie u me mij ons onze mijn wil willen wilt zou zouden graag iets wat dat die dit deze er het de een en of met voor van in op aan te om bij uit naar als dan maar ook nog wel is zijn ben bent heb hebben hebt heeft '
    + 'moet moeten mag mogen kan kunnen kun hoeft hoeven ga gaan gaat maak maken maakt koken kook eten eet at gerecht gerechten recept recepten maaltijd tafel staan staat klaar zoek zoeken geef laat zien toon vind lekker lekkers lekkere leuk leuke goed goede '
    + 'zoveel hoeveel mensen personen persoon porties portie vandaag vanavond morgen nu straks zo heel erg perse per se liefst liever bijvoorbeeld graag alles alle al niks binnen maximaal max hooguit hoogstens onder minder ongeveer circa minuten minuut min uur '
    + 'welke hallo hoi idee ideeen tips suggestie alsjeblieft aub waar waarin zit zitten gebruik bereiden bereid tijd weinig veel allemaal samen thuis keer '
    + 'i im we you my our want would like id something anything some the a an and or to for of with in on at is are be be that this it its can could should make cook cooking eat eating dish dishes recipe recipes meal table ready people persons person servings '
    + 'please show find give me us today tonight tomorrow within under minutes minute hour hours good nice tasty which what have need has').split(' '));
  // Woorden die voor meer staan dan ze letterlijk zeggen
  const GROUPS = [
    { re: /^(?:vlees|vleesgerechten?|meat)$/, hit: 'meat' }, { re: /^(?:vis|visgerechten?|fish|seafood)$/, hit: 'fish' },
    { re: /^(?:noten|nootjes|nuts)$/, hit: 'nuts' }, { re: /^(?:zuivel|dairy)$/, hit: 'dairy' }, { re: /^(?:ei|eieren|eggs?)$/, hit: 'egg' }, { re: /^pasta(?:'s)?$/, hit: 'pasta' },
    { re: /^(?:toetjes?|desserts?|nagerecht(?:en)?|pudding)$/, any: ['toetje', 'dessert', 'nagerecht', 'patisserie'] },
    { re: /^(?:avondeten|avondmaal|diner|dinner|hoofdgerecht(?:en)?|main|mains)$/, any: ['avondeten', 'diner', 'hoofdgerecht'], noCourse: true },
    { re: /^(?:ontbijt|breakfast)$/, any: ['ontbijt'] }, { re: /^(?:voorgerecht(?:en|je|jes)?|starters?)$/, any: ['voorgerecht'] },
  ];
  const TOOLS = /^(?:oven|airfryer|bbq|barbecue|blender|mixer|staafmixer|keukenmachine|magnetron|slowcooker|wok|microwave)$/;
  const FREE = { gluten: 'glutenvrij', lactose: 'lactosevrij', suiker: 'suikervrij' };   // alleen als het er echt bij staat; dit schatten we niet

  // Verschillende vormen van een woord: tomaten/tomaat, kippen/kip, druiven/druif
  const formsMemo = new Map();
  function forms(w) {
    if (formsMemo.has(w)) return formsMemo.get(w);
    const out = new Set([w]);
    const single = s => {
      out.add(s);
      const m = s.match(/^(.*[^aeiou])([aeou])([bcdfghklmnprstvz])$/) || s.match(/^()([aeou])([bcdfghklmnprstvz])$/);
      if (m) { out.delete(s); if (s.length >= 5) out.add(s); out.add(m[1] + m[2] + m[2] + m[3].replace('v', 'f').replace('z', 's')); }
      if (/([bdfgklmnprst])\1$/.test(s)) { out.delete(s); out.add(s.slice(0, -1)); }
      if (/[vz]$/.test(s)) out.add(s.slice(0, -1) + (s.endsWith('v') ? 'f' : 's'));
    };
    if (w.length >= 5 && w.endsWith('en')) single(w.slice(0, -2));
    else if (w.length >= 5 && w.endsWith('ies')) out.add(w.slice(0, -3) + 'y');
    else if (w.length >= 5 && /(?:[^s]s|'s)$/.test(w)) { out.add(w.replace(/'?s$/, '')); if (w.endsWith('oes')) out.add(w.slice(0, -2)); }
    const m = w.match(/^(.*?)([aeou])\2([bcdfghklmnprstvz])$/);
    if (m) out.add(m[1] + m[2] + m[3].replace('f', 'v').replace('s', 'z') + 'en').add(m[1] + m[2] + m[3] + 'en');
    if (/f$/.test(w)) out.add(w.slice(0, -1) + 'ven');
    const list = [...out].filter(x => x.length > 1);
    formsMemo.set(w, list);
    return list;
  }
  // Korte woorden alleen als (begin van een) heel woord: "ui" hoort niet in "kruiden" te zitten
  const has = (text, w) => forms(w).some(f => f.length >= 4 ? text.includes(f)
    : new RegExp(`(?<![a-z])${escRe(f)}${f.length <= 2 ? "(?:tjes?|en|eren|'s)?(?![a-z])" : ''}`).test(text));

  let last = { q: null };
  function parse(raw) {
    const q = key(raw).replace(/\s+/g, ' ').trim();
    if (last.q === q) return last;
    const p = { q, literal: searchKey(raw.trim()), max: 0, min: 0, persons: 0, diet: '', words: [], not: [], tools: [], ask: false };
    let t = ` ${q} `;
    const cut = (from, to, by = ' | ') => { t = t.slice(0, from) + by + t.slice(to); };

    // Tijd
    t = t.replace(new RegExp(`(?:tussen|between)(?: de)? (${N}) (?:en|and) (?=${N})`), 'tussen $1 tot ');
    if (!durations(t).length) t = t.replace(/ (binnen|within) (\d+) $/, ' $1 $2 min ');
    for (const d of durations(t).reverse()) {
      const before = t.slice(0, d.start), after = t.slice(d.end);
      const range = before.match(/tussen (?:de )?$/);
      const upper = before.match(/(?:niet (?:langer|meer) dan|(?:in|binnen)? ?(?:maximaal|max\.?|hooguit|hoogstens)|(?:minder|korter|sneller) dan|(?:in|binnen|onder)(?: de| een)?|not (?:longer|more) than|less than|at most|up to|within|under|in)\s+$/);
      const lower = !upper && before.match(/(?:minstens|minimaal|(?:langer|meer) dan|at least|(?:longer|more) than)\s+$/);
      const lead = range || upper || lower;
      if (range) { p.min = d.lo; p.max = d.hi; } else if (lower) p.min = d.hi; else p.max = d.hi;
      const tail = after.match(/^\s*(?:of (?:minder|korter|sneller)|or less|maximaal|max)(?![a-z])/);
      cut(lead ? d.start - lead[0].length : d.start, d.end + (tail ? tail[0].length : 0));
    }
    if (!p.max && !p.min) t = t.replace(/(?<![a-z])(?:snelle?|vlug|vlugge|quick|fast)(?![a-z])/, () => { p.max = 30; return ' | '; });

    // Aantal personen: "2 volwassenen en 3 kinderen", "voor 6", "met z'n vieren"
    const WHO = '(?:pers[a-z]*|mens[a-z]*|man|eters?|gasten|gast|volwassenen?|kinderen|kind|porties?|people|persons?|adults?|children|kids|guests?|servings?)(?![a-z])\\.?';
    t = t.replace(new RegExp(`(?:(?:voor|met|for|with|we zijn met) )?(?<![a-z\\d.,])(${N})\\s*${WHO}`, 'g'), (m, n) => { p.persons += num(n) || 0; return ' | '; });
    if (!p.persons) t = t.replace(new RegExp(`(?:voor|met) (?:ons|z'n|zijn|zn|we zijn met) (${Object.keys(ENEN).join('|')}|${N})(?![a-z])`), (m, n) => { p.persons = ENEN[n] || num(n) || 0; return ' | '; });
    if (!p.persons) t = t.replace(new RegExp(` (?:voor|for|we zijn met) (?!een |an? |half)(${N})(?= (?:$|\\||en |and |met |with |zonder |without |die |dat |of |op |in |binnen |vega|vegetar))`), (m, n) => { p.persons = num(n) || 0; return ' | '; });
    p.persons = p.persons >= 1 && p.persons <= 99 ? Math.round(p.persons) : 0;

    // Vegetarisch en vegan ("hoeft niet vegetarisch" is geen eis)
    t = t.replace(/(?:(niet|geen|not|non)(?: per ?se| te)?[ -])?(?<![a-z])(vegetarisch|vegetarische|vegetarian|vega|veggie|vegetarier|vegetariers|vegan|veganistisch|veganistische|plantaardig|plantaardige|plant-based|vleesloos|vleesloze|vleesvrij)(?![a-z])/g, (m, no, w) => {
      if (!no) p.diet = /^(?:vegan|veganis|plant)/.test(w) || p.diet === 'vegan' ? 'vegan' : 'vegetarisch';
      return ' | ';
    });

    // De rest: woorden die erin moeten, en na "zonder" of "geen" woorden die er niet in mogen
    const en = I18N.lang === 'en', isOr = w => (en ? w === 'or' : w === 'of' || w === 'or');
    let not = false, or = false, fresh = false, pending = false;
    const drop = [];
    for (const w of t.match(/[a-z0-9]+(?:[-'][a-z0-9]+)*|[|,]/g) || []) {
      if (w === '|') { not = false; or = false; pending = false; continue; }
      if (w === ',') { pending = true; continue; }
      if (/^(?:zonder|geen|without|no|niet|not)$/.test(w)) { not = w === 'niet' || w === 'not' ? 'one' : true; fresh = true; or = false; continue; }
      if (isOr(w)) { or = !fresh && !not; pending = true; continue; }
      if (/^(?:en|and)$/.test(w)) { pending = true; continue; }
      if (not && /^(?:met|with|maar|but|wel|die|dat|voor|for)$/.test(w)) { not = false; continue; }
      if (STOP.has(w) || /^\d+$/.test(w) || w in NUMS || w.length < 2) { if (/^\d+$/.test(w)) drop.push(w); continue; }
      if (not && !fresh && !pending) not = false;   // "zonder ui en knoflook" loopt door, "geen vis pasta" niet
      const item = { w, ...GROUPS.find(g => g.re.test(w)) };
      if (not) {
        if (FREE[w]) p.words.push([{ w: FREE[w], strict: true }]);
        else if (TOOLS.test(w)) p.tools.push(w);
        else p.not.push(item);
        if (not === 'one') not = false;
      } else if (or && p.words.length) p.words[p.words.length - 1].push(item);
      else p.words.push([item]);
      fresh = false; or = false; pending = false;
    }
    if (!p.words.length && !p.not.length && drop.length) p.words = drop.map(w => [{ w }]);   // alleen een getal getypt
    p.ask = !!(p.max || p.min || p.persons || p.diet || p.not.length || p.tools.length);
    return (last = p);
  }

  /* ---------- Zoeken ---------- */
  const hitWord = (f, g) => (g.hit && f.hit[g.hit]) || (g.noCourse && !f.course) || (g.any ? g.any.some(w => has(f.words, w)) : has(f.words, g.w));
  let shown = new Map();   // id van het recept → wat er geschat is (voor op de kaart)

  // Geeft { list, p, ignored, unknown }: gevonden recepten, de gelezen vraag, woorden die nergens voorkomen, en het aantal recepten met te weinig gegevens
  function find(all, raw) {
    shown = new Map();
    const p = parse(raw);
    if (!p.q) return { list: all, p, ignored: [], unknown: 0 };
    let words = p.words, ignored = [];
    // Een woord dat in geen enkel recept staat: weglaten en dat melden, als er nog iets anders is om op te zoeken
    const lost = words.filter(g => !g.some(x => x.strict) && !state.recipes.some(r => g.some(x => hitWord(facts(r), x))));
    if (lost.length && (p.ask || lost.length < words.length)) { ignored = lost.map(g => g.map(x => x.w).join('/')); words = words.filter(g => !lost.includes(g)); }
    let unknown = 0;
    const list = all.filter(r => {
      const f = facts(r);
      if (!p.ask && f.old.includes(p.literal)) return true;
      if (p.ask && searchKey(r.title).includes(p.literal)) return true;
      if (!p.ask && !words.length) return false;
      if (!words.every(g => g.some(x => hitWord(f, x)))) return false;
      let doubt = false;
      if (p.diet) {
        if (!f.diet) { if (f.hasIng || f.hit.meat || f.hit.fish) return false; doubt = true; }
        else if (p.diet === 'vegan' && f.diet !== 'vegan') return false;
      }
      if (p.not.some(x => (x.hit && f.hit[x.hit]) || has(f.inside, x.w))) return false;
      if (p.not.length && !f.hasIng) doubt = true;
      if (p.tools.some(w => new RegExp(`(?<![a-z])${escRe(w)}`).test(f.steps))) return false;   // heel woord: 'oven' zit ook in 'stoven'
      if (p.tools.length && !lines(r.steps).length) doubt = true;
      if (p.max || p.min) {
        if (!f.time) doubt = true;
        else if ((p.max && f.time > p.max) || (p.min && f.time < p.min)) return false;
      }
      if (doubt) { unknown++; return false; }
      shown.set(String(r.id), { time: (p.max || p.min) && f.timeGuess ? f.time : 0, diet: p.diet && f.dietGuess ? p.diet : '' });
      return true;
    });
    return { list, p, ignored, unknown };
  }

  // Op de kaart: alleen wat geschat is
  function tag(r) {
    const s = shown.get(String(r.id));
    if (!s || (!s.time && !s.diet)) return '';
    const bits = [s.time ? tt('± {t}, geschat', { t: formatTime(s.time) }) : '', s.diet ? tt(s.diet === 'vegan' ? 'Lijkt vegan' : 'Lijkt vegetarisch') : ''].filter(Boolean);
    return `<span class="smart-tag">${bits.map(b => `<span class="nowrap">${b}</span>`).join(' · ')}</span>`;
  }

  // Boven de resultaten: wat Ricetta uit de vraag heeft gehaald
  function summary({ p, ignored, unknown, list }) {
    if (!p.ask && !ignored.length) return '';
    const time = p.min && p.max ? tt('{a} tot {b}', { a: formatTime(p.min), b: formatTime(p.max) }) : p.max ? tt('binnen {t}', { t: formatTime(p.max) }) : p.min ? tt('minstens {t}', { t: formatTime(p.min) }) : '';
    const word = g => g.map(x => x.w).join(` ${tt('of')} `);
    const used = p.words.filter(g => !ignored.includes(g.map(x => x.w).join('/')));
    const chips = [time, p.diet ? tt(p.diet) : '', p.persons ? tn(p.persons, '{n} persoon', '{n} personen') : '', ...used.map(word), ...[...p.not.map(x => x.w), ...p.tools].map(w => tt('zonder {w}', { w }))].filter(Boolean);
    const guess = list.some(r => shown.get(String(r.id))?.diet) || p.not.length;
    const notes = [
      ignored.length ? tt('Niet gevonden in je recepten: {w}.', { w: ignored.join(', ') }) : '',
      unknown ? tn(unknown, 'Bij {n} recept staan te weinig gegevens om dit te bepalen.', 'Bij {n} recepten staan te weinig gegevens om dit te bepalen.') : '',
      guess && list.length ? tt('Afgeleid uit de ingrediënten. Controleer het zelf bij een allergie of dieet.') : '',
    ].filter(Boolean);
    return `${chips.length ? `<div class="smart-chips"><span class="smart-lead">${tt('Gezocht op')}</span>${chips.map(c => `<span class="smart-chip">${esc(c)}</span>`).join('')}</div>` : ''}${notes.map(n => `<p>${esc(n)}</p>`).join('')}`;
  }

  // Aantal personen uit de vraag, voor een recept dat je vanuit de resultaten opent
  let asked = { n: 0, ids: new Set() };
  const setAsked = (n, list) => { asked = { n, ids: new Set(n ? list.map(r => String(r.id)) : []) }; };
  const personsFor = r => (asked.n && +r.servings > 0 && asked.ids.has(String(r.id)) ? asked.n : 0);

  return { find, parse, facts, tag, summary, setAsked, personsFor, durations };
})();
