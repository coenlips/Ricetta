'use strict';

/* Slim zoeken: een gewone vraag in het zoekveld ("iets vegetarisch binnen 30 minuten voor 6 personen").
   Alles gebeurt op het toestel zelf, zonder AI en zonder internet. Uit de vraag komen: tijd, vegetarisch/vegan,
   aantal personen, wat er wel in moet en wat er niet in mag. Staat de tijd of vegetarisch niet bij een recept,
   dan wordt het geschat uit de bereiding en de ingrediënten. Een schatting is altijd als schatting te zien. */
const Smart = (() => {
  const key = s => searchKey(s).replace(/[’‘`´]/g, "'").replace(/[–—]/g, '-')
    .replace(/(\d)(?:\s+|-)1\/2(?!\d)/g, '$1½').replace(/(?<![\d/])1\/2(?!\d)/g, '½').replace(/(?<![\d/])1\/4(?!\d)/g, '¼').replace(/(?<![\d/])3\/4(?!\d)/g, '¾');

  /* ---------- Getallen en tijden ---------- */
  const NUMS = { een: 1, one: 1, an: 1, a: 1, twee: 2, two: 2, drie: 3, three: 3, vier: 4, four: 4, vijf: 5, five: 5, zes: 6, six: 6, zeven: 7, seven: 7,
    acht: 8, eight: 8, negen: 9, nine: 9, tien: 10, ten: 10, elf: 11, eleven: 11, twaalf: 12, twelve: 12, vijftien: 15, fifteen: 15, twintig: 20, twenty: 20,
    vijfentwintig: 25, dertig: 30, thirty: 30, veertig: 40, forty: 40, vijfenveertig: 45, vijftig: 50, fifty: 50, zestig: 60, sixty: 60, negentig: 90, ninety: 90,
    half: .5, halve: .5, paar: 3, enkele: 3, few: 3, couple: 2, anderhalf: 1.5, anderhalve: 1.5 };
  // Voltallen zoals in "met z'n vieren"
  const ENEN = { tweeen: 2, tweetjes: 2, drietjes: 3, viertjes: 4, drieen: 3, vieren: 4, vijven: 5, zessen: 6, zevenen: 7, achten: 8, negenen: 9, tienen: 10 };
  const N = `(?:\\d+(?:[.,]\\d+)?\\s?[½¼¾]?|[½¼¾]|(?:${Object.keys(NUMS).sort((a, b) => b.length - a.length).join('|')})(?![a-z]))`;
  const FRAC = { '½': .5, '¼': .25, '¾': .75 };
  function num(s) {
    s = String(s).trim();
    if (s in NUMS) return NUMS[s];
    const m = s.match(/^(\d+(?:[.,]\d+)?)?\s*([½¼¾])?$/);
    return m ? (m[1] ? parseFloat(m[1].replace(',', '.')) : 0) + (m[2] ? FRAC[m[2]] : 0) : NaN;
  }
  const HOUR = '(?:uurtjes?|uren|uur|u|hours?|hrs?|h)(?![a-z])', MIN = '(?:min(?:u[a-z]*|s)?)(?![a-z])\\.?', QUART = '(?:kwartier(?:tje)?)(?![a-z])', DAY = '(?:dag|dagen|days?|etmaal)(?![a-z])', WEEK = '(?:week|weken|weeks?)(?![a-z])';
  const DUR_RE = new RegExp([
    `(?<![a-z\\d])(?<hh>\\d+)\\s?(?:u|h|uur)\\s?(?<mm>[0-5]\\d)(?!\\d)`,                                       // 1u30
    `(?<![a-z\\d.,])half\\s?(?:uurtje|uur|an hour|hour)(?![a-z])`,                                        // halfuur, half an hour
    `(?<![a-z\\d.,])(?:an|one) hour and a half(?![a-z])`,
    `(?<![a-z\\d.,])(?:(?<a>${N})\\s*(?:-|a|tot|to|of|or)\\s*)?(?<b>${N})[\\s-]*(?:(?<uh>${HOUR})|(?<uq>${QUART})|(?<ud>${DAY})|(?<uw>${WEEK})|(?<um>${MIN}))`,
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
        const f = g.uw ? 10080 : g.ud ? 1440 : g.uh ? 60 : g.uq ? 15 : 1;
        hi = num(g.b) * f; lo = g.a ? num(g.a) * f : hi; hour = !!g.uh;
      } else lo = hi = m[0].includes('and a half') ? 90 : 30;
      if (!(hi > 0) || hi > 100000) continue;
      const d = { start: m.index, end: m.index + m[0].length, lo, hi, hour, day: !!(g.ud || g.uw) }, prev = out[out.length - 1];
      if (prev && prev.hour && !hour && hi < 60 && /^\s*(?:en|and|,)?\s*(?:een\s*)?$/.test(text.slice(prev.end, d.start))) { prev.end = d.end; prev.lo += lo; prev.hi += hi; prev.hour = false; }
      else out.push(d);
    }
    return out;
  }

  /* ---------- Wat zit erin? ---------- */
  // Woorden die het woord erachter plantaardig maken: "vegetarisch gehakt", "vegan spekjes". Alleen het woord erachter:
  // "kipfilet in plantaardige olie" blijft kip.
  const VEGGIE = /^(?:vega|veggie|vegetarische?|vegetarian|vegan|veganistische?|plantaardige?|plant-based|meat-free|meatless|vleesvrije?|vegaburgers?|vega-?[a-z]+|quorn|beyond|vivera|garden|nep-?[a-z]*|bonen|bean|linzen|lentil|groente|kaas|tofu|soja|soy|tempeh|seitan|jackfruit|portobello|bloemkool|cauliflower|mushroom|paddenstoelen?|aubergine|bieten|biet|halloumi)$/;
  const VEGAN = /^(?:vegan|veganistische?|plantaardige?|plant-based|dairy-free|zuivelvrije?|soja|soy|kokos|coconut|haver|oat|amandel|almond|rijst|rice|cashew|flax|chia|lijnzaad)$/;
  const SPICE = /^(?:kruiden|kruidenmix|specerijen|seasoning|spices?|rub)$/;
  const NOT_MEAT = /^(?:vlees(?:tomaat|tomaten|rijpe?|vervang[a-z]*)|(?:vrucht|kokos|tomaten|avocado|mango)vlees|(?:kip|kippen|gehakt|vlees|spek|vis|hamburger|schnitzel|gyros|shoarma|kebab|bbq|steak|worst|rund|rundvlees|varkens|lams|wild)-?(?:kruiden|kruidenmix)|(?:hamburger|worsten|shoarma|hotdog)-?(?:brood|broodjes|bollen|bol|broodje|buns?)|(?:fijn|grof|klein)gehakt|spekbo(?:on|nen)|graham[a-z]*|lamsoor|lamsoren|(?:bloemkool|kool|knolselderij|biet[a-z]*|paddenstoelen?|aubergine|portobello)-?(?:steaks?|burgers?|schnitzels?)|(?:vega|veggie|bonen|groente|linzen|kikkererwten|bieten|kaas|soja|tofu)-?(?:burgers?|schnitzels?|worst(?:jes)?|gehakt|ballen|balletjes)|wildplukkruiden)$/;
  const MEAT = new RegExp('^(?:' + [
    'kip(?:$|pen|fil|dij|gehakt|bout|vleugel|stuk|reep|repen|sate|schnitzel|lever|nugget|burger|blok|poulet|worst|haas|ham|rol|shoarma|gyros|-)[a-z-]*', 'kippe[a-z-]*', '(?:scharrel|mais|braad|soep|biologische|poussin|grill)-?kip(?:pen|filet[a-z]*)?', '[a-z]*kip(?:filets?|dijen|dij|poten)', 'poussin',
    '(?:rund|runder|kalfs|kalf|varken|varkens|lams|osse|ossen|eend|eenden|ganzen|kalkoen|konijn|konijnen|hert|herten|reeen|ree|zwijn|zwijnen|fazant|fazanten|parelhoen|struisvogel|paarden)(?!bes|tong$)[a-z-]*', 'lam', 'gans', 'duif', 'duiven',
    '[a-z-]*(?:vlees|spek|spekjes|spekblokjes|spekreepjes|speklap|speklappen|spekreep|biefstuk|biefstukken|biefstukjes|ham|worst|worsten|worstje|worstjes|burger|burgers|schnitzel|schnitzels|haasje|haasjes|filetlapjes|karbonade|karbonades|gehakt|gehaktbal|gehaktballen|gehaktballetjes|gehaktbrood|steak|steaks|carpaccio|poulet|hachee|riblap|riblappen|sucadelappen|sukadelappen|sucadelap|sukadelap|sukadevlees|kotelet|koteletten|rollade|saucijs|saucijsjes|saucijzen|saucijzenbroodjes|ribs)',
    'vlees[a-z-]*', 'spek[a-z-]*', 'ham(?:blok|reep|lap|plak|burger|hock|men)[a-z]*', 'bief[a-z]*',
    'haas', 'hazen[a-z]*', 'hare', 'kipkorn', 'balkenbrij', 'leverkaas', 'babi', 'bapao', 'frikandel[a-z]*', 'snert', 'saucij[a-z]*', 'kapsalon', 'worstenbroodjes?', 'hamkaas[a-z]*', 'zult', 'viandel(?:len)?', 'goulash', 'ostrich', 'roastbeef', 'brains', 'tongue', 'ox', 'balletjes?', 'pepperoni', 'hotdogs?', 'hot-dogs?', 'tournedos', 'picanha', 'levers?', '[a-z]+lever', 'livers?', 'foie', 'nier(?:en|tjes)?', 'kidneys', 'vinken?', 'cordon', 'cordons', 'corned-?beef', 'corned', 'su[ck]ade(?!s)', 'filet', 'cervelaat[a-z]*', 'fuet', 'canard', 'confit', 'wild(?:$|fond|bouillon|zwijn|stoof|pastei|goulash)[a-z]*', 'bones?', 'kwartels?', 'quails?', 'bitterballen', 'bitterbal', 'kroket(?:ten|jes)?', 'soepballetjes', 'soepballen', 'gehakt[a-z]+', 'marshmallows?', 'spekkies', 'lams[a-z]+', 'boeuf', 'boerenham', 'ossen[a-z]+', 'tong(?:en)?ham',
    'knakworst[a-z]*', 'worst[a-z]*', 'droge-?worst', 'boudin', 'andouille', 'jamon', 'serrano', 'iberico', 'coburger', 'kasseler', 'casselerrib', 'cassler', 'procureur', 'longhaas', 'onglet', 'diamanthaas', 'kogel[a-z]+', 'contrefilet', 'rump', 'pulled', 'klapstuk', 'sucadelap[a-z]*', 'stooflap[a-z]*', 'stoofvlees', 'draadjesvlees', 'magere-?lappen', 'hamlap[a-z]*', 'schouderkarbonade[a-z]*', 'krabbetjes', 'zwezerik[a-z]*', 'pens', 'hart(?:en|jes)', 'tripe', 'sweetbreads?', 'balletjes', 'ragout', 'kipragout', 'rillettes', 'chipolata[a-z]*', 'salsiccia', 'nuggets?', 'wings?', 'steaklet[a-z]*', 'ribbetjes', 'rib', 'spies(?:en|jes)', 'cevapcici', 'kofta', 'kofte', 'ham(?:mon|s)', 'pheasant', 'partridge', 'patrijs', 'oxtail', 'mutton', 'schapenvlees', 'geitenvlees', 'bokkenvlees',
    'bacon', 'pancetta', 'chorizo[a-z]*', 'salami', 'prosciutto', 'guanciale', 'mortadella', 'nduja', 'merguez', 'bresaola', 'coppa', 'speck', 'lardo', 'lardons?', 'leverpastei', 'kippenlevertjes', 'levertjes', 'pate',
    'ribeye', 'rib-eye', 'entrecote', 'bavette', 'ossobuco', 'rosbief', 'pastrami', 'tartaar', 'shoarma[a-z]*', 'gyros[a-z]*', 'kebab[a-z]*', 'doner', 'slavinken?', 'frikandel(?:len)?', 'drumsticks?', 'bouten', 'eendenbouten', 'kluif', 'schenkel', 'merg(?:pijp|pijpen)?', 'reuzel', 'gelatine[a-z]*',
    'chicken', 'beef', 'pork', 'lamb', 'veal', 'turkey', 'duck', 'goose', 'rabbit', 'venison', 'meat', 'meatballs?', 'mince', 'sausages?', 'sirloin', 'brisket', 'gammon', 'lard', 'gelatin', 'spareribs?',
  ].join('|') + ')$');
  const NOT_FISH = /^(?:oesterzwam(?:men)?|vis(?:kruiden[a-z]*|ite)|lavis|tarvis)$/;
  const FISH = new RegExp('^(?:' + [
    '(?:an[st]jo|inkt|stok|schel|kool|zwaard|zalm|rood|zee|kabeljauw|klip|wit|tonijn|kat|pijlinkt|heek)?vis', 'inktvis[a-z]*', 'ansjovis[a-z]*', 'heilbot[a-z]*', '(?:wit)?vis(?:$|-|fil|stick|bouillon|saus|fond|soep|koek|stuk|stoof|burger|graat)[a-z-]*', 'vissen', '(?:wijting|heek|tarbot|griet|schar|leng|mul|roodbaars|zeebaars|snoek|karper|meerval|victoriabaars|koolvis|schelvis|zwaardvis|botervis|poon|bot|wolf|koningsvis|barramundi|snapper)(?:$|filet)[a-z]*', '[a-z]*baars[a-z]*', 'flounder', 'pilchards?', 'kippers?', 'gurnard', 'sprats?', 'sprot[a-z]*', 'stockfish', 'bakkeljauw', 'snails?', 'kuit', 'ja[ck]obss?chelp[a-z]*', 'maatjes', 'maatje', 'rolmops[a-z]*', 'schol(?:len|letje|letjes|filet[a-z]*)', 'tong(?:etje|etjes|en)', 'sepia[a-z]*', 'seppia', 'viseitjes', 'crabsticks?', 'krabsticks?', 'fishsticks?', 'fishcakes?', '[a-z]*lekkerbek[a-z]*', 'bass', 'seabass', 'hake', 'pollock', 'pollack', 'lox', 'caviar', 'kroepoek', 'terasi', 'belacan', 'gravad', 'gravlax', 'sprot(?:ten|jes)?', 'bokking[a-z]*', 'panga', 'zeekat', 'pulpo', 'inkt', 'alikruiken', 'wulken', 'schelpdieren', 'schaaldieren', 'scheermessen', 'coquille[a-z]*', 'ansjo[a-z]*', 'anchov[a-z]*', 'sole', 'plaice', 'monkfish', 'swordfish', 'eel', 'perch', 'whiting', 'crayfish', 'langoust[a-z]*', 'roe', 'snapper', 'mahi', 'sushi', 'sashimi', 'kibbeling[a-z]*', 'escargots?', 'slakken', 'kikkerbilletjes', 'zee-?egel[a-z]*',
    'zalm[a-z]*', 'tonijn[a-z]*', 'forel[a-z]*', 'haring[a-z]*', 'makreel[a-z]*', 'sardien[a-z]*', 'sardines?', 'kabeljauw[a-z]*', 'pangasius[a-z]*', 'tilapia[a-z]*', 'tong', 'tongfilets?', 'zeetong', 'sliptong(?:en|etjes)?', 'tongschar', 'schol', 'scholfilets?', 'zeebaars[a-z]*', 'snoekbaars[a-z]*', 'baars', 'dorade[a-z]*', 'rog', 'paling', 'kibbeling', 'lekkerbekjes?', 'zeeduivel', 'zeewolf', 'poon',
    '[a-z]*garna(?:al|len)[a-z]*', '[a-z]*gamba[a-z]*', 'scampi[a-z]*', 'kreeft[a-z]*', 'rivierkreeft[a-z]*', 'langoustines?', 'krab', 'krab(?:vlees|stick|salade)[a-z]*', 'mossel[a-z]*', 'kokkels?', 'vongole', 'coquilles?', 'jakobsschelp(?:en)?', 'oester[a-z]*', 'octopus', 'calamar[a-z]*', 'zeevruchten[a-z]*', 'kaviaar', 'surimi[a-z]*', 'dashi[a-z]*', 'bonito[a-z]*', 'katsuobushi', 'trassi', 'worcester[a-z]*',
    'fish', 'salmon', 'tuna', 'cod', 'trout', 'herrings?', 'mackerel', 'haddock', 'halibut', 'prawns?', 'shrimps?', 'crab', 'crabmeat', 'lobsters?', 'mussels?', 'clams?', 'scallops?', 'oysters?', 'anchov(?:y|ies)', 'seafood', 'squid',
  ].join('|') + ')$');
  const EGG = /^(?:ei|eieren|eitje|eitjes|ei(?:dooier|geel|wit)[a-z]*|dooiers?|scharrelei(?:eren)?|kwartelei(?:eren|tjes)?|eiernoedels|eggs?|yolks?|mayonaise|mayonnaise|mayo|meringue|brioche[a-z]*|aioli|advocaat|bladerdeeg-?roomboter|eierkoek[a-z]*|omelet[a-z]*|roerei|lange-?vingers|tiramisu|quiche[a-z]*|eier[a-z]+)$/;
  const NOT_DAIRY = /^(?:pindakaas|boterham(?:men|metjes)?|(?:kokos|amandel|haver|soja|rijst|noten|cashew)-?(?:melk|room|drink|yoghurt|kwark)[a-z]*|(?:pinda|cacao|amandel|noten|cashew)boter|boter(?:bonen|boon|noot|nootpompoen|bloem|nut)|kaasdoek|melkzuur|butternut|buttercup)$/;
  const DAIRY = /^(?:[a-z-]*melk|melkpoeder|melkchocolade[a-z]*|[a-z-]*boter|botervloot|[a-z-]*kaas|kaas[a-z]*|parmezaan[a-z]*|parmigiano|parmesan|pecorino|mozzarella|feta|ricotta|mascarpone|cheddar|gruyere|emmentaler|brie|camembert|gorgonzola|halloumi|burrata|boursin|manchego|paneer|grana|gouda|comte|taleggio|(?:slag|kook|schenk|creme)?room(?:boter|kaas|ijs)?|creme|yoghurt[a-z]*|yogh?urt|kwark|karnemelk|roomijs|vanille-?ijs|vanilleijs|ijs|ghee|milk|buttermilk|butter|cheese|cream|creamy|custard|pesto|nutella|ricotta[a-z]*|geitenkaas|parmezaanse|parm|bechamel[a-z]*|skyr|kefir|labneh|raclette|stilton|roquefort|provolone|edammer|goudse|burrata|crema|fraiche|half-and-half|whey|wei|caseine|karamel|caramel|toffees?|vla|kwark[a-z]*|quark|cheesecake|tzatziki|tiramisu|bakkersroom|custardvla|milky|chocopasta)$/;
  const HONEY = /^(?:honing[a-z]*|honey)$/;
  const NUTS = /^(?:[a-z]*no(?:ot|ten)[a-z]*|pesto|sate(?:saus)?|nutella|amandel[a-z]*|cashew[a-z]*|pistache[a-z]*|pecan[a-z]*|macadamia[a-z]*|pinda[a-z]*|nuts?|almonds?|walnuts?|hazelnuts?|pistachios?|peanuts?|notenmix|praline|marsepein|marzipan|frangipane)$/;
  const NOT_NUTS = /^(?:(?:muskaat|nootmuskaat|boter|kokos|zoete)no(?:ot|ten)[a-z]*|nootmuskaat|muskaatnoot|butternut)$/;
  const PASTA = /^(?:[a-z]*pasta(?!saus)[a-z]*|spaghetti[a-z]*|penne|tagliatelle|macaroni|lasagne[a-z]*|fusilli|farfalle|rigatoni|orzo|linguine|fettuccine|pappardelle|ravioli|tortellini|orecchiette|cannelloni|conchiglie|bucatini|gnocchi)$/;
  const NOT_PASTA = /^(?:(?:curry|tomaten|sambal|miso|amandel|sesam|olijven|truffel|knoflook|dadel)pasta)$/;

  // Woorden die laten zien dat een regel zonder vlees of vis echt herkend is. Staat er niets bekends in, dan is het
  // vraagteken voor de kok: "Misschien vegetarisch, kijk naar: …" in plaats van te doen alsof het zeker is.
  const PLANT = new RegExp('(?:' + [
    'groente', 'vegetable', 'vega', 'plantaard', 'tomat', 'tomaa', 'knoflo', 'garlic', 'onion', 'sjalot', 'shallot', 'wortel', 'winterpe', 'carrot', 'bospeen', 'selder', 'celer', 'paprika', 'pepper', 'peper', 'courgette', 'zucchini', 'aubergine', 'eggplant', 'pompoen', 'pumpkin', 'squash', 'butternut', 'komkommer', 'cucumber', 'augurk', 'gherkin', 'pickle', 'broccoli', 'bimi', 'bloemkool', 'cauliflower', 'spruit', 'sprout', 'witlof', 'andijvie', 'spinazie', 'spinach', 'postelein', 'rucola', 'arugula', 'rocket', 'lettuce', 'salade', 'salad', 'snijbiet', '(?<![a-z])chard', 'boerenkool', 'kale', 'spitskool', 'zuurkool', 'cabbage', 'koolrabi', 'paksoi', 'pak choi', 'venkel', 'fennel', 'asperge', 'asparagus', 'artisjok', 'artichoke', 'radijs', 'radish', 'rettich', 'daikon', 'bieten', 'bietjes', 'beet', 'knol', 'pastina', 'parsnip', 'raap', 'turnip', 'champignon', 'paddenstoel', 'paddestoel', 'mushroom', 'shiitake', 'porcini', 'eekhoorn', 'cantharel', 'oesterzwam', 'portobello', 'truffel', 'truffle', 'aardappel', 'aardpeer', 'potato', 'krieltje', 'friet', 'fries', 'bonen', 'boontje', 'sperzie', 'bean', 'erwt', 'peas', 'peultjes', 'linzen', 'lentil', 'chickpea', 'hummus', 'edamame', 'mais', 'corn', 'tofu', 'tempe', 'seitan', 'tahoe', 'tahin', 'avocado', 'olijf', 'olive', 'olijven', 'kapper', 'caper', 'gember', 'ginger', 'chili', 'jalape', 'rawit', 'lombok', 'sambal', 'sriracha', 'tabasco', 'harissa', 'miso', 'ketjap', 'soja', 'soy', 'tamari', 'teriyaki', 'hoisin', 'mosterd', 'mustard', 'ketchup', 'azijn', 'vinegar', 'balsam', 'appel', 'apple', 'peren', 'pears?$', 'banaan', 'banan', 'citroen', 'lemon', 'limoen', 'lime', 'sinaas', 'orange', 'mandarijn', 'grapefruit', 'aardbei', 'strawberr', 'framboz', 'raspberr', 'bosbes', 'blueberr', 'berries', 'bessen', 'bramen', 'kersen', 'cherr', 'pruim', 'plum', 'prune', 'perzik', 'peach', 'abrikoz', 'abrikoos', 'apricot', 'mango', 'ananas', 'pineapple', 'meloen', 'melon', 'druiven', 'grape', 'rozijn', 'raisin', 'krenten', 'currant', 'cranberr', 'dadel', 'vijgen', 'granaatappel', 'pomegranate', 'papaja', 'kiwi', 'rabarber', 'rhubarb', 'fruit', 'kokos', 'coconut', 'amandel', 'almond', 'noten', 'nootjes', 'nootmus', 'nutmeg', 'nuts?$', 'cashew', 'pinda', 'pistache', 'pecan', 'sesam', 'sesame', 'zaad', 'zaden', 'zaadjes', 'seeds?', 'pitten', 'pitjes', 'bloem', 'flour', 'meel', 'semolina', 'griesmeel', 'zetmeel', 'starch', 'maizena', 'gist', 'yeast', 'bakpoeder', 'baking', 'bakingsoda', 'zuiveringszout', 'brood', 'bread', 'baguette', 'ciabatta', 'broodje', 'crouton', 'paneermeel', 'panko', 'crumbs', 'cracker', 'beschuit', 'biscuit', 'speculaas', 'koekjes', 'cookies', 'wrap', 'tortilla', 'nacho', 'taco', 'naan', 'pita', 'deeg', 'dough', 'pastry', 'bladerdeeg', 'filo', 'pasta', 'spaghetti', 'penne', 'macaroni', 'tagliat', 'lasagne', 'fusilli', 'farfalle', 'rigatoni', 'linguine', 'fettuc', 'pappard', 'orzo', 'gnocchi', 'ravioli', 'tortell', 'noodle', 'noedel', 'mie$', 'mihoen', 'vermicelli', 'rijst', 'rice', 'risotto', 'couscous', 'bulgur', 'quinoa', 'gierst', 'polenta', 'haver', 'oats', 'oatmeal', 'muesli', 'granola', 'gort', 'barley', 'suiker', 'sugar', 'basterd', 'siroop', 'stroop', 'syrup', 'molasses', 'agave', 'vanille', 'vanilla', 'cacao', 'cocoa', 'chocola', 'marsepein', 'jam$', 'jams$', 'zout', 'salt', 'olie', 'margarine', 'water', 'wijn', 'wine', 'bier', 'beer', 'rum$', 'cognac', 'brandy', 'likeur', 'liqueur', 'sherry', 'port$', 'marsala', 'wodka', 'vodka', 'gin$', 'tonic', 'prosecco', 'koffie', 'coffee', 'espresso', 'thee$', 'juice', 'kruid', 'herbs', 'spice', 'specerij', 'basilic', 'peterselie', 'parsley', 'koriander', 'coriander', 'cilantro', 'bieslook', 'chive', 'tijm', 'thyme', 'rozemarijn', 'rosemary', 'oregano', 'salie', 'sage$', 'munt', 'mint', 'dille', 'dill$', 'dragon', 'tarragon', 'laurier', 'bay lea', 'marjolein', 'marjoram', 'bonenkruid', 'kervel', 'komijn', 'cumin', 'kaneel', 'cinnamon', 'kurkuma', 'turmeric', 'kerrie', 'curry', 'masala', 'kardemom', 'cardamom', 'kruidnagel', 'cloves?', 'anijs', 'anise', 'saffraan', 'saffron', 'piment', 'allspice', 'cayenne', 'sumak', 'sumac', 'zaatar', 'ras el', 'sereh', 'lemongrass', 'laos', 'citroengras', 'djeroek', 'foelie', 'jenever', 'mierik', 'horserad', 'wasabi', 'nori', 'zeewier', 'seaweed', 'waterkers', 'watercress', 'tuinkers', 'veldsla', 'ijsberg', 'taug', 'bamboe', 'bamboo', 'okra', 'lychee', 'passievr', 'pesto', 'agar', 'pectine', 'passata', 'polpa', 'dressing', 'vinaigrette', 'tapioca', 'aquafaba', 'edelgist', 'jackfruit', 'falafel', 'halvarine', 'crispy chil', 'bloesem', 'blossom', 'lavendel', 'lavender', 'vlier', 'prei', 'leeks?', 'sorbet', 'boterham', 'endive', 'chicory', 'kohlrabi', 'papaya', 'basil', 'chervil', 'millet', 'marmelade', 'marmalade', 'kapucijner', 'kastanje', 'chestnut', 'rammenas', 'schorsen', 'zeekraal', 'nectarine', 'vruchten', 'guacamole', 'chips', 'crisps', 'majoraan', 'sterrenkers', 'sterkers', 'custardpoeder', 'puddingpoeder', 'zemelen', 'vlokken', 'graan', 'focaccia', 'peulvrucht', 'whisky', 'vermout', 'campari', 'madeira', 'bindmiddel', 'cassave', 'kousenband', 'rauwkost', 'smaak', 'taste', 'snufje', 'pinch', 'garnering',
  ].join('|') + ')');
  const MAYBE_DAIRY = /(?:(?<!(?:puur|pure|dark|donkere) )chocola(?!.*(?:puur|pure|dark))|biscuit|koekje|cookie|speculaas|cake|wafel|croissant|brioche|deeg|pastry|margarine|kroepoek|ravioli|tortell|gnocchi|dressing|kimchi|curry-?pasta)/;   // kan melk, ei of vis bevatten
  // Kant-en-klare dingen: daar kan van alles in zitten, dus altijd zelf kijken
  const READY = /soep(?!lepel|kom|groent|stengel|balle)|(?<![a-z])soup(?! greens)|(?<!veld|blad|krop|ijsberg|eikenblad)(?<=[a-z]{3})salade(?![a-z])|kant-en-klaar|maaltijd|(?<![a-z])ready|pizza(?!deeg|bodem|saus|kruid)|loempia|spring rolls?|snack|pastei|(?<![a-z])pies?(?![a-z])|(?<![a-z])jus(?! d)(?![a-z])|gravy|caesar|ragout|(?<![a-z])(?:nasi|bami)(?!groent|kruid)|(?<!groente|vegetable |paddenstoelen|champignon)(?:bouillon|stock)|(?<![a-z])fond|broodje (?=[a-z])|stamppot|hutspot|ovenschotel/;
  const PLANT_SHORT = /^(?:ui|uien|uitje|uitjes|sla|kool|peen|bosui|ijsblokjes|ijswater|ijsklontjes|ice|biet|boon|mais|peer|pears?|kers|kiwi|vijg|dadel|rum|gin|port|thee|tea|figs?|dates?|oats|oil|kale|leek|yam|rode|mint|mie|tijm|sage|dill|jam|cola|kimchi|naan|soda|wraps?|buns?|pompelmoes|limes?|nuts?|noot|braam|bes|pruim)$/;
  const known = part => { const head = part.split(/[,(]|\s(?:in|met|voor|om|with|for)\s/)[0], t = /[a-z]{3}/.test(head.replace(/(?<![a-z])(?:gram|kilo|stuks?|eetlepels?|theelepels?|snufje|scheutje|pak|blik|blikje|potje|bosje)(?![a-z])/g, '')) ? head : part;
    return PLANT.test(t) || (t.match(/[a-z]+/g) || []).some(x => PLANT_SHORT.test(x)); };

  // "gehakt" is vlees in "500 g gehakt", maar niet in "1 ui, gehakt" of "fijn gehakt"
  const MINCE_OK = /^(?:mager|magere|gemengd|gekruid|rul|los|vers|biologisch|italiaans|hollands|duits|slagers|extra|een|x|halve?|half-om-half|om|en|h\.?o\.?h|\d.*|[½¼¾]|gram|gr|g|kg|kilo|pond|ons|pakje|pak|bakje|bak|portie|st|stuks|ongeveer|ca|circa|of|het|dit|met|de|[,(])$/;
  const QTY = /^(?:met|m|het|with|\d.*|[½¼¾]|gram|gr|g|kg|kilo|pond|ons)$/;
  // Dieren(producten) in één regel; geeft bijv. { meat: true, dairy: true }. ask = regels die niet herkend zijn
  function scan(line, hit = {}, ask = null) {
    const text = key(line).replace(/cream of tartar/g, 'baking powder').replace(/vlees van (?=(?:een |\d+ |de )*(?:rijpe )?(?:avocado|kokos|mango|pompoen))/g, '');
    const found = {};
    text.split(/\s(?:of|or)\s|\//).forEach(part => {
      const w = part.match(/[a-z0-9½¼¾]+(?:[-.'][a-z0-9]+)*|[,(]/g) || [];
      w.forEach((x, i) => {
        const prev = w[i - 1] || '', next = w[i + 1] || '';
        const tail = next === '(' && /^(?:vega|vegan|vegetarisch|vegetarian|plantaardig)$/.test(w[i + 2] || '') && new RegExp(`\\(${w[i + 2]}\\)`).test(part);   // "gehakt (vegetarisch)"
        const after = /^(?:vega|vegan|vegetarische?|plantaardige?)$/.test(next) && /^(?:[,(]|)$/.test(w[i + 2] || '');   // "schnitzel vegetarisch"
        const vega = VEGGIE.test(prev) || tail || after || (VEGGIE.test(w[i - 2] || '') && /^(?:kip|kippen|chicken|beef)$/.test(prev));
        if (!vega && !SPICE.test(next)) {
          if (x === 'gehakt') { if (QTY.test(prev) || w.slice(0, i).every(p => MINCE_OK.test(p))) found.meat = true; }
          else if (MEAT.test(x) && !NOT_MEAT.test(x) && !/^vega/.test(x) && !(prev === 'coconut' && x === 'meat') && !(/^beef(?:steak)?$/.test(x) && /^tomato/.test(next)) && !(x === 'confit' && /^(?:garlic|knoflook)/.test(next))) found.meat = true;
          if (FISH.test(x) && !NOT_FISH.test(x) && !(/^oysters?$/.test(x) && /^mushroom/.test(next))) found.fish = true;
        }
        if (NUTS.test(x) && !NOT_NUTS.test(x)) found.nuts = true;
        if (PASTA.test(x) && !NOT_PASTA.test(x)) found.pasta = true;
        if (VEGAN.test(prev) || (tail && /^(?:vegan|plantaardig)$/.test(w[i + 2]))) return;
        if (EGG.test(x)) found.egg = true;
        if (DAIRY.test(x) && !NOT_DAIRY.test(x) && !(x === 'room' && /^temp/.test(next)) && !(x === 'butter' && (/^(?:beans?|lettuce)$/.test(next) || /^(?:peanut|cocoa|nut)$/.test(prev)))) found.dairy = true;
        if (HONEY.test(x)) found.honey = true;
      });
    });
    if (ask && /[a-z]{2}/.test(text) && !['meat', 'fish', 'egg', 'dairy', 'honey', 'nuts', 'pasta'].some(k => found[k]) && !known(text.split(/\s(?:of|or)\s/)[0])) ask.push(line);
    else if (ask && !found.meat && !found.fish && READY.test(text) && !/vega|veggie|plantaard|plant-based/.test(text)) ask.push(line);
    return Object.assign(hit, found);
  }

  /* ---------- Wat weten we van een recept? (één keer uitrekenen, daarna onthouden) ---------- */
  const memo = new WeakMap();
  function facts(r) {
    let f = memo.get(r);
    if (f) return f;
    const ing = ingrNoTools(r.ingredients), food = ing.filter(l => !l.startsWith('#'));
    const hit = {}, ask = [];
    scan(r.title || '', hit);
    food.forEach(l => scan(l, hit, ask));
    if (/(?<![a-z])het gehakt(?![a-z])/.test(key(r.steps)) && !food.some(l => /vega|plantaard|vleesvrij|soja/.test(key(l)))) hit.meat = true;
    f = { hit, food: food.map(key).concat(key(r.title)), ask, askVegan: [...new Set([...ask, ...food.filter(l => MAYBE_DAIRY.test(key(l)) && !/vegan|plantaard/.test(key(l)))])], hasIng: food.length > 0, diet: dietOf(r), dietGuess: false, ...timeOf(r, food.length) };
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
    const filled = (+r.prepTime || 0) + (+r.cookTime || 0);
    if (+r.prepTime > 0 && +r.cookTime > 0) return { time: filled, timeGuess: false };
    const steps = lines(r.steps).filter(l => !l.startsWith('#'));
    // tijden uit de stappen; "3 dagen houdbaar" of "een dag van tevoren" is geen kooktijd
    const NIGHT = /(?<![a-z])(?:(?:een|de|hele) nacht|nachtje|'s nachts|overnight|(?:tot )?(?:de )?volgende (?:dag|ochtend)|(?:until )?(?:the )?next (?:day|morning))(?![a-z])/g;
    const timesIn = s => [...durations(s), ...[...s.matchAll(NIGHT)].map(m => ({ start: m.index, end: m.index + m[0].length, lo: 480, hi: 480, day: true }))].filter(d => {
      if (!d.day) return true;
      const from = Math.max(s.lastIndexOf('.', d.start - 1), s.lastIndexOf(';', d.start - 1)) + 1, to = s.slice(d.end).search(/[.;]/);
      const part = s.slice(from, to < 0 ? s.length : d.end + to);   // alleen het zinsdeel waar de tijd in staat
      return !/houdba|bewa|tevoren|vooraf|keep|store|ahead|(?:binnen|within|serveer|serve)\s/.test(part);
    });
    const longest = Math.max(0, ...steps.map(key).flatMap(s => timesIn(s).map(d => d.hi)));
    if (filled && longest <= filled) return { time: filled, timeGuess: false };
    // "Klaar in 20 minuten" in de titel of omschrijving (niet: "10 minuten voorbereiding")
    const intro = key(`${r.title}. ${(r.tags || []).join('. ')}`), desc = key(r.description);
    const claim = filled ? [] : [...durations(intro), ...durations(desc).filter(d => /(?:klaar|tafel|ready|table|bereidingstijd|totale? tijd|total time)/.test(desc.slice(Math.max(0, d.start - 30), d.end + 25)))];
    if (claim.length && longest <= claim[0].hi) return { time: Math.round(claim[0].hi), timeGuess: true };
    if (!steps.length) return { time: 0, timeGuess: false };
    let sum = 0; const seen = new Set();
    for (const s of steps.map(key)) {
      for (const d of timesIn(s)) {
        const before = s.slice(Math.max(0, d.start - 24), d.start);
        if (/(?:om de|elke|iedere|every|laatste|last|eerste|first)\s*$/.test(before)) continue;
        if (/(?:^|\s)(?:na|after)\s*(?:ongeveer|circa|ca\.?|about)?\s*$/.test(before) && seen.has(d.hi)) continue;   // "na 20 minuten" herhaalt vaak de stap ervoor
        seen.add(d.hi); sum += d.hi;
      }
    }
    const all = steps.map(key).join(' ');
    if (!sum) sum = /stoof|stoven|sudder|simmer|stew/.test(all) ? 60 : /(?<![a-z])oven(?![a-z])/.test(all) ? 30 : /kook|koken|bak|gaar|boil|fry|cook/.test(all) ? 15 : 0;
    const prep = filled || 5 + Math.min(20, nIng * 1.5);   // snijden en klaarzetten
    return { time: Math.max(5, Math.ceil((sum + prep) / 5) * 5), timeGuess: true };
  }

  /* ---------- De vraag lezen ---------- */
  const STOP = new Set(('ik we wij je jij jullie u me mij ons onze mijn wil willen wilt zou zouden graag iets wat dat die dit deze er het de een en of met voor van in op aan te om bij uit naar als dan maar ook nog wel is zijn ben bent heb hebben hebt heeft '
    + 'moet moeten mag mogen kan kunnen kun hoeft hoeven ga gaan gaat maak maken maakt koken kook eten eet at gerecht gerechten recept recepten maaltijd tafel staan staat klaar zoek zoeken geef laat zien over overgebleven resten restjes restje rest koelkast duurt duren duur kost kosten werk nodig hou houd houden houdt lust lusten want omdat iemand gezin zoon dochter vrouw vriend vriendin gast allergisch allergie allergieen toon vind lekker lekkers lekkere leuk leuke goed goede '
    + 'zoveel hoeveel mensen personen persoon porties portie vandaag vanavond morgen nu straks zo heel erg perse per se liefst liever bijvoorbeeld alles alle al niks binnen maximaal max hooguit hoogstens onder minder ongeveer circa minuten minuut min uur '
    + 'welke hallo hoi idee ideeen tips suggestie alsjeblieft aub waar waarin zit zitten gebruik bereiden bereid tijd weinig veel allemaal samen thuis keer maar moeilijk ingewikkeld difficult '
    + 'i im we you my our want would like id something anything some the a an and or to for of with in on at is are be be that this it its can could should make cook cooking eat eating dish dishes recipe recipes meal table ready people persons person servings '
    + 'please show find give me us but without today tonight tomorrow within under minutes minute hour hours good nice tasty am son daughter wife husband which what have need has left leftover leftovers fridge takes take cannot allergic allergy allergies').split(' '));
  // Woorden die voor meer staan dan ze letterlijk zeggen
  const GROUPS = [
    { re: /^(?:vlees|vleesgerechten?|meat)$/, hit: 'meat' }, { re: /^(?:vis|visgerechten?|fish|seafood)$/, hit: 'fish' },
    { re: /^(?:noten|noot|nootjes|nuts?)$/, hit: 'nuts' }, { re: /^(?:zuivel|dairy|melk|koemelk|milk)$/, only: true, hit: 'dairy' }, { re: /^(?:ei|eieren|eggs?)$/, hit: 'egg' }, { re: /^pasta(?:'s)?$/, hit: 'pasta' },
    { re: /^pinda(?:'?s)?$/, any: ['pinda', 'sate'] },
    { re: /^(?:toetjes?|desserts?|nagerecht(?:en)?|pudding)$/, any: ['toetje', 'dessert', 'nagerecht', 'patisserie'] },
    { re: /^(?:avondeten|avondmaal|diner|dinner|hoofdgerecht(?:en)?|main|mains)$/, any: ['avondeten', 'diner', 'hoofdgerecht'], noCourse: true },
    { re: /^(?:ontbijt|breakfast)$/, any: ['ontbijt'] }, { re: /^(?:voorgerecht(?:en|je|jes)?|starters?)$/, any: ['voorgerecht'] },
  ];
  // Bij "zonder …" hoort meer dan het woord zelf: mozzarella is ook kaas, spek is ook varken. Hier liever te streng.
  const WITHOUT = [
    [/^(?:kaas|cheese)$/, /(?<!pinda|lever)kaas(?!doek)|cheese|mozzarella|parme|parmi|pecorino|feta|ricotta|mascarpone|cheddar|gruyere|emmentaler|(?<![a-z])brie|camembert|gorgonzola|halloumi|burrata|boursin|manchego|paneer|(?<![a-z])grana|gouda|goudse|comte|taleggio|raclette|stilton|roquefort|provolone|edammer|pesto|caesar|tiramisu|carbonara/],
    [/^(?:varken|varkens|varkensvlees|pork|spek|bacon)$/, /varken|spek(?!bo)|(?<![a-z])ham(?![a-z])|[a-z]ham(?![a-z])|ham(?:blok|reep|lap|plak)|bacon|pancetta|chorizo|salami|prosciutto|guanciale|mortadella|nduja|coppa|speck|lardo|pepperoni|worst|pork|sausage|procureur|sparerib|krabbetje|serrano|iberico|jamon|babi|frikandel|saucij|gehakt(?<!(?:rund|runder|kalfs|kip|lams|fijn|grof)gehakt)|cordon|gelatine|erwtensoep|snert|carbonara|fuet|cervelaat/],
    [/^(?:rund|rundvlees|beef)$/, /rund|bief|ossen|entrecote|rib-?eye|(?<![a-z])beef|steak|tournedos|picanha|bavette|gehakt(?<!(?:varkens|kalfs|kip|lams|fijn|grof)gehakt)|mince|hamburger|rosbief|carpaccio|tartaar|americain|brisket|sirloin|stooflap|riblap|su[ck]ade|bolognese/],
    [/^(?:kip|kippenvlees|chicken)$/, /(?<![a-z])kip(?!ferl)|kip(?:filet|dij|pen)?(?![a-z])|chicken|poulet|drumstick|nugget/],
    [/^(?:soja|soya|soy)$/, /soja|soya|soy|tofu|tahoe|tempe|ketjap|miso|edamame|tamari|teriyaki|hoisin/],
    [/^(?:schaaldieren|schaal|schelpdieren|shellfish|garnalen|garnaal|shrimps?|prawns?)$/, /garna|gamba|scampi|kreeft|krab|langoust|mossel|oester(?!zwam)|coquille|kokkel|vongole|zeevruchten|surimi|kroepoek|trassi|terasi|shrimp|prawn|crab|lobster|mussel|clam|scallop|oyster(?! mush)|seafood|paella/],
    [/^(?:pinda'?s?|peanuts?)$/, /pinda|peanut|sate|(?<![a-z])noten|gado|borrelno/],
    [/^sesam(?:zaad)?$|^sesame$/, /sesam|tahin|hummus|houmous|halva|zaatar/],
    [/^(?:alcohol|drank)$/, /(?:wijn|wine)(?!azijn| vinegar)|(?<![a-z])(?:bier|beer|rum|gin|port|sherry|cognac|marsala|wodka|vodka|whisky|brandy|amaretto|prosecco|calvados)(?![a-z])|likeur|liqueur|limoncello|tiramisu/],
  ];
  const TOOLS = /^(?:oven|airfryer|bbq|barbecue|blender|mixer|staafmixer|keukenmachine|magnetron|slowcooker|wok|microwave)$/;
  const FREE = { gluten: 'glutenvrij', lactose: 'lactosevrij', suiker: 'suikervrij', tarwe: 'glutenvrij', wheat: 'glutenvrij' };   // alleen als het er echt bij staat; dit schatten we niet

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
    const p = { q, literal: searchKey(raw.trim()), max: 0, min: 0, persons: 0, diet: '', words: [], not: [], vague: [], allergy: false, tools: [], ask: false };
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
    if (!p.max && !p.min) t = t.replace(/(?<![a-z])(?:snel(?:le|s|ler)?|vlug|vlugge|quick|fast)(?![a-z])/g, () => { p.max = 30; return ' | '; });

    // "niet te lang" is snel; "niet te pittig" kan Ricetta niet weten
    t = t.replace(/(?<![a-z])(?:niet|not) (?:al )?(?:te|zo|heel|erg|too|that|very) (?:veel |much )?([a-z]+)/g, (m, w) => {
      if (/^(?:lang|lange|long|tijd|time)$/.test(w)) { if (!p.max && !p.min) p.max = 30; } else p.vague.push(w);
      return ' | ';
    });

    // Allergie: "ik ben allergisch voor noten", "notenallergie", "kan niet tegen vis" betekent zonder
    t = t.replace(/(?:allergisch|allergie|overgevoelig|intolerant|intolerantie) (?:voor|tegen)|allerg(?:ic|y|ies) to|intolerant to|(?:kan|kunnen|kunt) (?:echt |helemaal )?niet tegen|(?:verdraag|verdraagt|verdragen) (?:geen|niet)|can(?:no|')t (?:have|eat)/g, () => { p.allergy = true; return ' zonder '; })
      .replace(/(?<![a-z])([a-z]+?)[- ]?(?:allergie|allergisch|intolerantie|intolerant|allergy|intolerance)(?![a-z])/g, (m, w) => { if (/^(?:een|geen|mijn|de|met|voor|heeft|heb|is|ben|an?|my|with|have|has)$/.test(w)) return m; p.allergy = true; return ` zonder ${w} | `; })
      .replace(/hekel aan|(?<![a-z])(?:haat|hate|hates)(?![a-z])/g, ' zonder ');

    // Aantal personen: "2 volwassenen en 3 kinderen", "voor 6", "met z'n vieren"
    const WHO = '(?:pers[a-z]*|mens[a-z]*|man|eters?|gasten|gast|volwassenen?|kinderen|kind|porties?|people|persons?|adults?|children|kids|guests?|servings?)(?![a-z])\\.?';
    t = t.replace(new RegExp(`(?:(?:voor|met|for|with|we zijn met) )?(?<![a-z\\d.,])(?:${N}\\s*(?:-|a|tot|of|to|or)\\s*)?(${N})\\s*${WHO}`, 'g'), (m, n) => { if (!/^(?:paar|enkele|few|couple)$/.test(n)) p.persons += num(n) || 0; return ' | '; });
    if (!p.persons) t = t.replace(new RegExp(`(?:voor|met) (?:ons|z'n|zijn|zn|we zijn met) (${Object.keys(ENEN).join('|')}|${N})(?![a-z])`), (m, n) => { p.persons = ENEN[n] || num(n) || 0; return ' | '; });
    if (!p.persons) t = t.replace(new RegExp(` (?:voor|for|we zijn met) (?!een |an? |half)(?:${N}\\s*(?:-|a|tot|of|to|or)\\s*)?(${N})(?= (?:$|\\||en |and |met |with |zonder |without |die |dat |of |op |in |binnen |vega|vegetar))`), (m, n) => { p.persons = num(n) || 0; return ' | '; });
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
      if (not && fresh && /^(?:met|with)$/.test(w)) continue;   // "niet met vis"
      if (not && /^(?:met|with|maar|but|wel|die|dat|voor|for)$/.test(w)) { not = false; continue; }
      if (STOP.has(w) || /^\d+$/.test(w) || w in NUMS || w.length < 2) { if (/^\d+$/.test(w)) drop.push(w); continue; }
      if (not && !fresh && !pending) not = false;   // "zonder ui en knoflook" loopt door, "geen vis pasta" niet
      const group = GROUPS.find(g => g.re.test(w));
      const item = { w, ...(group && group.only && !not ? {} : group), no: not ? WITHOUT.find(([re]) => re.test(w))?.[1] : null };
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
    p.ask = !!(p.max || p.min || p.persons || p.diet || p.not.length || p.tools.length || p.allergy || p.vague.length);
    return (last = p);
  }

  /* ---------- Zoeken ---------- */
  const usesTool = (f, w) => new RegExp(`(?<![a-z])${escRe(w)}`).test(f.steps);   // heel woord: 'oven' zit ook in 'stoven'
  const hitWord = (f, g) => (TOOLS.test(g.w) && usesTool(f, g.w)) || (g.hit && f.hit[g.hit]) || (g.noCourse && !f.course) || (g.any ? g.any.some(w => has(f.words, w)) : has(f.words, g.w));
  let shown = new Map();   // id van het recept → wat er geschat is (voor op de kaart)

  // Geeft { list, p, ignored, unknown }: gevonden recepten, de gelezen vraag, woorden die nergens voorkomen, en het aantal recepten met te weinig gegevens
  function find(all, raw) {
    shown = new Map();
    const p = parse(raw);
    if (!p.q) return { list: all, p, ignored: [], unknown: 0, near: false };
    let words = p.words, ignored = [];
    // Een woord dat in geen enkel recept staat: weglaten en dat melden, als er nog iets anders is om op te zoeken
    const lost = words.filter(g => !g.some(x => x.strict) && !state.recipes.some(r => g.some(x => hitWord(facts(r), x))));
    if (lost.length && (p.ask || lost.length < words.length)) { ignored = lost.map(g => g.map(x => x.w).join('/')); words = words.filter(g => !lost.includes(g)); }
    let unknown = 0;
    let near = 0;   // zoveel gezochte woorden komen er hoogstens samen in één recept voor (0 = alles)
    const count = f => words.filter(g => g.some(x => hitWord(f, x))).length;
    const pick = () => { unknown = 0; return all.filter(r => {
      const f = facts(r);
      if (!p.ask && f.old.includes(p.literal)) return true;
      if (p.ask && searchKey(r.title).includes(p.literal)) return true;
      if (!p.ask && !words.length) return false;
      if (near ? count(f) < near || words.some(g => g.some(x => x.strict) && !g.some(x => hitWord(f, x))) : count(f) < words.length) return false;
      let doubt = false;
      if (p.diet) {
        if (!f.diet) { if (f.hasIng || f.hit.meat || f.hit.fish) return false; doubt = true; }
        else if (p.diet === 'vegan' && f.diet !== 'vegan') return false;
      }
      if (p.not.some(x => (x.hit && f.hit[x.hit]) || (x.any && x.any.some(w => has(f.words, w))) || (x.no && f.food.some(l => x.no.test(l))) || has(f.inside, x.w))) return false;
      if (p.not.length && !f.hasIng) doubt = true;
      if (p.tools.some(w => usesTool(f, w))) return false;
      if (p.tools.length && !lines(r.steps).length) doubt = true;
      if (p.max || p.min) {
        if (!f.time) doubt = true;
        else if ((p.max && f.time > p.max) || (p.min && f.time < p.min)) return false;
      }
      if (doubt) { unknown++; return false; }
      shown.set(String(r.id), { time: (p.max || p.min) && f.timeGuess ? f.time : 0, diet: p.diet && f.dietGuess ? p.diet : '', ask: p.diet && f.dietGuess ? (p.diet === 'vegan' ? f.askVegan : f.ask) : [] });
      return true;
    }); };
    let list = pick();
    // Geen recept met alles erin: dan wat het dichtst in de buurt komt, en dat erbij zeggen. Tijd, dieet en "zonder" blijven gelden.
    if (!list.length && words.length > 1) for (near = words.length - 1; near > 0 && !(list = pick()).length;) near--;
    if (!list.length && words.length > 1) { near = 0; list = pick(); }
    return { list, p, ignored, unknown, near: near > 0 };
  }

  // Op de kaart: alleen wat geschat is
  function tag(r) {
    const s = shown.get(String(r.id));
    if (!s || (!s.time && !s.diet)) return '';
    const vegan = s.diet === 'vegan';
    // niet elke regel herkend: dan eerlijk zeggen waar je zelf even naar moet kijken
    const check = s.ask.slice(0, 2).map(l => noAt(l).replace(/\s*[,(].*$/, '').slice(0, 40)).join(', ') + (s.ask.length > 2 ? '…' : '');
    const diet = !s.diet ? '' : s.ask.length ? tt(vegan ? 'Misschien vegan, kijk naar: {w}' : 'Misschien vegetarisch, kijk naar: {w}', { w: esc(check) }) : tt(vegan ? 'Lijkt vegan' : 'Lijkt vegetarisch');
    const bits = [s.time ? `<span class="nowrap">${tt('± {t}, geschat', { t: formatTime(s.time) })}</span>` : '', diet].filter(Boolean);
    return `<span class="smart-tag">${bits.join(' · ')}</span>`;
  }

  // Boven de resultaten: wat Ricetta uit de vraag heeft gehaald
  function summary({ p, ignored, unknown, list, near }) {
    if (!p.ask && !ignored.length && !near) return '';
    const time = p.min && p.max ? tt('{a} tot {b}', { a: formatTime(p.min), b: formatTime(p.max) }) : p.max ? tt('binnen {t}', { t: formatTime(p.max) }) : p.min ? tt('minstens {t}', { t: formatTime(p.min) }) : '';
    const word = g => g.map(x => x.w).join(` ${tt('of')} `);
    const used = p.words.filter(g => !ignored.includes(g.map(x => x.w).join('/')));
    const chips = [time, p.diet ? tt(p.diet) : '', p.persons ? tn(p.persons, '{n} persoon', '{n} personen') : '', ...used.map(word), ...[...p.not.map(x => x.w), ...p.tools].map(w => tt('zonder {w}', { w }))].filter(Boolean);
    const guess = list.some(r => shown.get(String(r.id))?.diet) || p.not.length;
    const notes = [
      near ? tt('Geen recept met alles erin. Dit komt het dichtst in de buurt.') : '',
      p.vague.length ? tt('Hier kan Ricetta niet op zoeken: {w}.', { w: p.vague.join(', ') }) : '',
      p.allergy && !p.not.length && !p.words.some(g => g.some(x => x.strict)) ? tt('Je allergie is niet herkend. Zoek bijvoorbeeld op "zonder noten".') : '',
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
