'use strict';

/* Recept uit de tekst onder een video (Instagram, TikTok) of uit een rommelige geplakte tekst.
   Zulke teksten hebben zelden nette kopjes: emoji's, hashtags, een praatje vooraf, 'sla op voor later' achteraf, en de
   ingrediënten soms op één regel. Alles gebeurt op het toestel, zonder AI-dienst en zonder te vertalen.
   read(tekst) geeft { title, description, servings, ingredients, steps, notes } met lege velden als er iets niet gevonden is.
   Er gaat niets weg behalve hashtags, accountnamen, kopjes en vaste kreten zoals 'Eet smakelijk' (CRY). Elke regel die nergens
   terechtkwam, staat aan het eind bij de notities (zie 'Niets kwijt'). */
const Caption = (() => {
  const EMOJI = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F3FB}-\u{1F3FF}\u{200D}\u{FE0F}\u{20E3}\u{E0020}-\u{E007F}])+/gu;
  const L = 'A-Za-zÀ-ÿ', END = `(?![${L}])`;

  /* ---------- Kopjes: Nederlands, Engels, Italiaans, Duits, Frans en Spaans ---------- */
  // Erachter mag nog iets staan: '(voor 2 personen)', 'voor de saus'
  const ING_WORD = `ingredi[eë]nt(?:en|s|i)?|ingr[eé]dients?|ingredientes|zutaten|benodigdheden|boodschappen(?:lijst(?:je)?)?|(?:dit |wat )?(?:heb je|je hebt|hebben we) (?:er ?voor |hiervoor )?nodig|nodig|dit gaat erin|what (?:you(?:'|’)?(?:ll)?|you will) need|you(?:'|’)?(?:ll| will)? need|cosa (?:ti |vi )?serve|occorrente|(?:ce qu['’])?il (?:vous|te) faut|vous aurez besoin(?: de)?|(?:das |was )?(?:du brauchst|ihr braucht|brauchst du|braucht ihr)|(?:qu[eé] )?necesitas|necesitar[aá]s`;
  const STEP_WORD = `bereiding(?:swijze)?|werkwijze|instructies|stappen(?:plan)?|(?:en )?zo maak je (?:het|hem|ze|dit|deze?)|hoe maak je (?:het|dit)|aan de slag|zo doe je het|method|instructions?|directions?|preparation|steps|how to(?: make(?: it| this)?)?|procedimento|preparazione|esecuzione|come (?:si fa|si prepara|fare)|procedure|zubereitung|anleitung|so geht(?:['’]s|s| es)|pr[eé]paration|[eé]tapes|r[eé]alisation|comment faire|preparaci[oó]n|elaboraci[oó]n|pasos|modo de preparaci[oó]n|c[oó]mo se hace`;
  const ING = new RegExp(`^(?:de |the |les |die |los |gli |la |mijn |verder |ook |nog |extra )?(${ING_WORD})${END}(.*)$`, 'i');
  const STEP = new RegExp(`^(?:de |the |les |la |die |los )?(${STEP_WORD})${END}(.*)$`, 'i');
  const RECIPE = /^(?:het |the |la |das |die |mijn |volledig |full )?(?:recept|recipe|recette|ricetta|rezept|receta)\s*:?$/i;
  const FOR = /^(voor|van|for|per|f[uü]r|pour|para)\s+(?!\d)(.{2,40})$/i;                       // 'voor de saus', 'per la crema'
  const PEOPLE = /(\d{1,2})(?:\s*(?:[-–à]|tot|of|to)\s*\d{1,2})?\s*(?:personen|persoon|pers\b|porties|eters|people|persons?|servings|portions|persone|personas|personnes|porzioni|portionen)(?![A-Za-zÀ-ÿ])/i;
  // Een regel die alleen de taal noemt. 'De saus' of 'French toast' is dat niet.
  const LANG = /^(?:(?:in )?(?:inglese|english|engels|anglais|englisch|nederlands|dutch|italiano|italian|italiaans|deutsch|german|duits|fran[cç]ais|french|frans|espa[nñ]ol|spanish)(?:\s+(?:version|versie|below|hieronder|recipe|recept|translation|vertaling|text|tekst))?|translation|vertaling|nl|en|eng|uk|us|fr|de|it|es)\P{L}*$/iu;
  const DUTCH = /^(?:nederlands|dutch|nl)(?![A-Za-zÀ-ÿ])/i;
  const FLAGS = /^(?:\p{Regional_Indicator}{2}|\u{1F3F4}[\u{E0020}-\u{E007F}]+|[\s:/|&+-])+$/u;

  /* ---------- Hoeveelheden ---------- */
  const UNIT = '(?:kg|kilo|g|gr|gram|grams|grammes?|grammi|mg|l|liter|litre|litri|dl|cl|ml|el|eetl|eetlepels?|tl|theel|theelepels?|tbsps?|tbs|tsps?|tablespoons?|teaspoons?|cups?|(?:fl\\.?\\s*)?oz|ounces?|lbs?|pounds?|cloves?|sticks?|cans?|pinch|stuks?|st|stück|snufjes?|snuf|teen|tenen|teentjes?|zehen?|blik(?:ken|je|jes)?|dosen?|pak(?:ken|je|jes)?|zak(?:ken|je|jes)?|bos(?:je|jes|sen)?|bund|takjes?|plak(?:ken|je|jes)?|kop(?:je|jes)?|scheut(?:je|jes)?|hand(?:je|vol|jes)?|bol(?:len|letje|letjes)?|pot(?:je|jes|ten)?|bak(?:je|jes)?|prisen?|cucchiai(?:o|ni|no)?|spicchi(?:o)?|bicchier[ei]|cuill[eè]res?|gousses?|pinc[eé]es?|cucharad(?:it)?as?|dientes?|tazas?|cm|c(?=\\.))';
  const NUM = '(?:\\d+\\s\\d\\/\\d|\\d+(?:[.,/]\\d+)?|[½¼¾⅓⅔⅛])(?:\\s?[½¼¾⅓⅔⅛])?(?:\\s*(?:[-–x×]|(?:to|tot|bis|à)(?=\\s))\\s*\\d+(?:[.,/]\\d+)?)?';
  // Begint met een hoeveelheid: '200 g feta', '1/2 ui', 'een snufje zout', 'scheutje room'
  const QTY = new RegExp(`^(?:±|~|ca\\.?|circa|ongeveer|about)?\\s*(?:${NUM}\\s*${UNIT}${END}\\.?|${NUM}\\s*(?=[${L}(])|(?:een |a |an )?(?:(?:sap|rasp|schil) van (?=een\\b|\\d|½)|(?:juice|zest) of|halve?|half|kwart|paar|beetje|flinke?|grote|kleine|snufje|snuf|scheutje|scheut|handje|handvol|klontje|teentje|takje|bosje|mespunt|drupje|pinch|handful|splash|dash|few)\\b)`, 'i');
  const QTY_END = new RegExp(`(?:^|\\s|\\()${NUM}\\s*${UNIT}\\.?\\)?$`, 'i');                    // 'Zucchero 130 g'
  const COUNT_END = new RegExp(`^[${L}'’]+(?: [${L}'’]+){0,2} \\d{1,2}$`);                       // 'Uova 2': alleen tussen andere ingrediënten
  const WEIGHT = new RegExp(`(?:^|[\\s(])${NUM}\\s*${UNIT}${END}`, 'i');
  // Tijd, oventemperatuur en voedingswaarde: geen ingrediënt
  const TIME = /^\D{0,14}?\d+(?:\s*[-–]\s*\d+)?\s*(?:min(?:uten|uut|utes?|uti|s)?|uur|uren|u|hours?|hrs?|h|ore|ora|stunden?|heures?|horas?|graden|grad|degrees?|gradi|degr[eé]s|°|º|(?<=\d{3}\s?)[fc]|kcal|cal(?:ories|orie[eë]n)?)(?![A-Za-zÀ-ÿ])/i;
  // '450 kcal | 40g eiwit | 35g koolhydraten': alleen als er niets anders in de regel staat. '100 g eiwit' is een ingrediënt.
  const NUTRI_WORD = /^(?:k?cal|kj|calorie[eë]n|calories|eiwit(?:ten)?|protein|koolhydraten|carbs|vet(?:ten)?|fat|vezels|fib(?:er|re)|suikers?|sugars?|macro['’]?s?|voedingswaarden?|energie|energy|totaal|total|per|portie|serving|persoon|stuk|wrap|kom|bowl|bord|voor|gram|ongeveer|circa|ca|en|and|het|de|hele|recept|nutrition|info|of|g|gr|n[aä]hrwerte?|pro|portion|portie|kohlenhydrate|fett|eiwei[sß]+|brennwert|gr[aä]mm)$/i;
  const NUTRI_START = /^(?:macro['’]?s|n[aä]hrwerte?|voedingswaarden?|nutrition(?:al)?|valeurs nutritionnelles|valori nutrizionali|per (?:serving|portie|persoon|stuk))(?![A-Za-zÀ-ÿ])/i;
  const INFO = /^(?:porties|aantal (?:porties|personen|stuks)|(?:bereidings|kook|oven|bak|voorbereidings|totale? )tijd|(?:cook(?:ing)?|prep(?:aration)?|bak(?:e|ing)|total) time|serves|servings|yields?|makes|zubereitungszeit|temps de (?:cuisson|pr[eé]paration)|tempo di cottura)(?![A-Za-zÀ-ÿ])\s*:?.*\d/i;
  function isNutri(t, before) {
    const w = t.match(/\p{L}[\p{L}'’]*/gu) || [];
    if (/\d/.test(t) && NUTRI_START.test(t) && /(?:k?cal|kj|prote|eiwit|carb|kool|vet|fat|fett|kohlen)/i.test(t)) return true;
    if (!/\d/.test(t) || !w.length || !w.every(x => NUTRI_WORD.test(x))) return false;
    const kinds = new Set(w.map(x => x.toLowerCase()).filter(x => /^(?:eiwit|protein|kool|carb|vet|fat|vezel|fib)/.test(x)));
    return /\b(?:k?cal|kj|calor|macro|voedings|nutrition)/i.test(t) || kinds.size >= 2 || /^(?:eiwit|protein|kool|carb|vet|fat|vezel|fib)\p{L}*\s*:/iu.test(t) || (kinds.size > 0 && (before || /\bper\b/i.test(t)));
  }
  const TASTE = '(?:to taste|for (?:garnish|garnishing|serving|topping)|naar smaak|(?:ter|voor|als|om te) garne\\w+|optional|optioneel|q\\.?\\s?b\\.?|zum garnieren|nach geschmack|au go[uû]t|pour servir|al gusto)';

  const STEPWORD = /^(?:stap|step|schritt|[eé]tape|paso)\s*\d*\s*:?$/i;   // alleen 'Stap 1'
  const STEPNO = /^(?:stap|step|schritt|[eé]tape|paso)?\s*(\d{1,2})\s*(?:[.):](?!\d)|[-–](?=\s+[^\d\s]))\s*/i;
  const BULLET = /^(?:[•◦▪▫■□●○◆◇‣·*→➤✓✔☑✅❗️]|~(?=\s*\p{L})|[-–—](?=\s*\S))\s*/u;
  // Lijkt op iets wat je moet doen, maar is een ingrediënt
  const NO_VERB = '(?:pour \\d+ pers|stir[- ]?fry|freeze[- ]dried|roast(?:ed)? (?:beef|chicken|pork|lamb|potato|pepper|garlic|tomato|red|peanut)|warm (?:water|melk|milk|broth|bouillon)|top (?:quality|sirloin|round)|bake?ing|bak-? en braad|bak ?(?:meel|boter|poeder)|roer ?bak|kook ?room|melt cheese|use by|season(?:ing|ed)|cook(?:ing|ed)|vet ?vrij|vries ?droog|snij ?bo(?:on|nen)|fruit (?:naar|van|to|of|for))';
  // Begint met wat je moet doen. 'Rasp van 1 citroen' en 'mix van sla' zijn wel ingrediënten.
  const VERB = new RegExp(`^(?:en |dan |daarna |vervolgens |ondertussen |intussen |tot slot |als laatste |and |then |next |finally |meanwhile |first |now )?(?!(?:rasp|schil|mix|rol|bak|slice|cut|dice|pers|week|vet|drizzle|spread|top)\\s+(?:van|of|voor)\\b|${NO_VERB})(?:`
    + 'verwarm|deel|snijd?|snipper|hak|rasp|schil|pel|was|kook|bak|braad|rooster|grill|frituur|gril|fruit|verhit|smelt|meng|mix|klop|roer|doe|voeg|schep|leg|laat|zet|haal|giet|breng|strooi|bestrooi|besprenkel|serveer|maak|neem|vul|rol|kneed|blend|pureer|halveer|verdeel|bestrijk|dek|spoel|marineer|garneer|week|plet|pers|vouw|stort|steek|houd|zorg|prak|prik|stoom|stoof|ontpit|ontdooi|pocheer|blancheer|karamelliseer|wok|sauteer|druk|spuit|spatel|hussel|duw|draai|keer|wrijf|dep|droog|koel|vries|zeef|gebruik|begin|start|verkruimel|bekleed|beleg|besmeer|smeer|verwijder|wacht|proef|bereid|herhaal|wikkel|knijp|kruid|vet|plaats|verhoog|verlaag|schud|gooi|sprenkel|stamp|schaaf|combineer|controleer|schik'
    + '|preheat|heat|cook|add|stir|chop|cut|slice|dice|bake|place|pour|bring|serve|combine|whisk|boil|fry|season|drain|grate|melt|simmer|spread|sprinkle|toss|peel|roast|let|put|take|remove|fold|knead|mash|crush|mince|beat|marinate|coat|cover|flip|reduce|rinse|soak|garnish|sa[uü]t[eé]|sear|steam|rub|press|begin|make|grease|spoon|scoop|drizzle|repeat|allow|turn|lower|transfer|use|assemble|layer|top|chill|refrigerate|freeze|strain|finish|warm|leave|divide|blitz|deglaze|scatter|arrange|microwave'
    + '|schneide|koche|gib|mische|r[uü]hre|backe|erhitze|brate|w[uü]rze|serviere|lass|verr[uü]hre|vermische|sch[aä]le|heize|gebe|gebt|verteile|streue|knete|hacke'
    + '|m[eé]langez|ajoutez|coupez|pr[eé]chauffez|versez|enfournez|laissez|servez|mettez|faites|[eé]pluchez|m[eé]langer|ajouter|couper|pr[eé]chauffer|verser|faire|cuire|cuisez|incorporez|incorporer'
    + '|monta(?:te|re)|mescola(?:te|re)?|aggiung(?:i|ete|ere)|cuoc(?:i|ete|ere)|taglia(?:te|re)?|versa(?:te|re)?|mett(?:i|ete|ere)|inforna(?:te|re)?|servi(?:te|re)?|unire|unite|scola(?:te|re)?|soffrigg(?:i|ete|ere)|impasta(?:te|re)'
    + `|mezclar?|a[nñ]ad(?:e|ir)|cortar?|cocinar?|hornear?|calienta|calentar|sirve|servir|precalienta|agregar?|bat(?:e|ir))${END}`, 'i');
  // Eindigt met wat je moet doen: 'Ui fruiten.', 'Spätzle kochen'. 'Olie om te bakken' is een ingrediënt.
  const DO = 'maken|(?:k[oö]cheln|ruhen|gehen|ziehen|abk[uü]hlen|kochen|einkochen) lassen|fruiten|toevoegen|pureren|mengen|vermengen|koken|bakken|braden|snijden|hakken|roeren|doorroeren|kloppen|raspen|schillen|smelten|verwarmen|voorverwarmen|verhitten|serveren|bestrooien|strooien|invetten|afgieten|aanbakken|uitlekken|wassen|pellen|persen|stomen|grillen|roosteren|frituren|laten (?:\\S+ )?(?:staan|rusten|rijzen|koken|sudderen|afkoelen|intrekken|trekken|garen)|sudderen|kneden|uitrollen|verdelen|garneren|gieten|leggen|marineren|prakken|afmaken|opdienen|smullen|toedoen|doen|schudden|blenden|mixen|opwarmen|ontdooien|weken|koelen|invriezen|omdraaien|draaien|pruttelen|garen|bestrijken|besprenkelen|afblussen|blussen|binden|inkoken|overgieten|spatelen|onderspatelen|opkloppen|stampen|samenvoegen|kochen|braten|backen|schneiden|mischen|vermischen|r[uü]hren|verr[uü]hren|hinzuf[uü]gen|dazugeben|servieren|w[uü]rzen|sch[aä]len|vorheizen|anbraten|gie[sß]+en|k[oö]cheln|p[uü]rieren|dazugie[sß]+en|unterr[uü]hren|zugeben|erhitzen|umr[uü]hren|abl[oö]schen|loskloppen|omscheppen|meebakken|meekoken|blancheren|karamelliseren';
  const VERB_END = new RegExp(`(?<!(?:^|\\s)(?:te|het|zum|zu|voor|om|for|to|de|der|die))\\s(?:${DO})[.!]?$`, 'i');
  // Het werkwoord middenin ('ui fruiten in 2 el olie'), of een begin dat alleen bij een stap hoort ('daarna 200 ml room erbij')
  const VERB_MID = new RegExp(`^(?:daarna|dan|vervolgens|als laatste|tot slot|then|next|finally|dann|danach|zum schluss|poi|infine|puis|ensuite|luego|despu[eé]s)\\s+(?=\\S+\\s)|(?<!(?:^|\\s)(?:te|het|zum|zu|voor|om|for|to|de|der|die))(?:^|\\s)(?:${DO})\\s+(?:in|op|met|van|tot|en|onder|volgens|totdat|mit|bis|und|auf|bei)\\s|\\s(?:erbij|erdoor|erop|erover|erin)\\s+(?:en|tot|,)\\s|\\s(?:until|totdat)\\s`, 'i');
  // Oproepen aan de volgers: die horen niet bij de stappen maar bij de notities
  const WHAT = '(?:recept(?:je)?|post|video|reel|filmpje|recipe|ricetta)';
  const PROMO = new RegExp(`^(?:p\\.?s\\.?:?\\s*)?(?:(?:sla|bewaar) (?:dit |deze |hem |het |’m |'m )?(?:${WHAT} )?(?:zeker |even |snel |alvast |gerust )?(?:op(?=\\s*(?:voor|om|zodat|want|[.!]|$))|voor later(?=\\s*(?:[.!]|$|of |en |want)))|(?:sla|bewaar) (?:dit|deze) ${WHAT}|opslaan(?: voor later)?[.!]*$|volgt? (?:me|mij|ons|mijn|onze|@|voor meer)|volg\\b.{0,25}voor meer`
    + `|follow (?:me|us|along|for|my|our|@)|follow[.!]*$|folgt? (?:mir|uns|f[uü]r)|suivez[- ](?:moi|nous)|segui(?:mi|ci|temi|teci)\\b|save (?:this |it |the )?(?:${WHAT} )?(?:for (?:later|next)|now|[.!]*$)|speicher\\b.{0,30}(?:ab|sp[aä]ter)|tag (?:je|iemand|a|your|someone|mij|me|die)\\b`
    + `|deel (?:dit |deze |het |mijn )?(?:${WHAT}\\b|met (?:je (?:vriend|buur|familie|moeder|zus|liefste|collega)|iemand|een vriend))|stuur (?:dit|deze|hem|het)\\b.{0,20}(?:naar (?:je|een|iemand)|vriend)|stuur (?:dit |deze |hem |het )?(?:${WHAT} )?door(?=\\s*(?:naar|aan|[.!]|$))|share (?:this |it |your )?(?:${WHAT}\\b|with (?:a |your |someone|friends))|like (?:en|and|&|if|als|for|voor)\\b|like (?:deze|dit|this) ${WHAT}|like[.!]*$`
    + `|reageer\\b|laat (?:het |iets )?(?:me |ons |mij |hieronder )?(?:even |zeker )?weten|laat (?:een|je) (?:reactie|berichtje|comment|like)|let me know|comment(?! faire)\\b|drop a (?:comment|like|heart|line|follow)|link in\\b|(?:het |volledige |hele )*recept (?:vind|staat|in de|hieronder|onder(?:aan)?\\b)|(?:the |full )*recipe (?:is )?(?:below|in (?:the )?(?:bio|caption|comments|description)|down)`
    + `|meer recepten|voor meer (?:recepten|inspiratie|lekkers)|for more (?:recipes|food|content|inspo|inspiration|easy|tips|delicious|of)\\b|op (?:mijn|onze|m'n) (?:site|website|blog)|kijk (?:hieronder|op (?:mijn|onze|www)|op de (?:site|website|blog))|(?:eet ?smakelijk|smakelijk|smullen|enjoy|geniet)(?!(?:\\s+\\S+){5})|veel (?:bak|kook|eet)?plezier|guten app?etit|lasst es euch|buon appetito|bon app[eé]tit|buen provecho`
    + `|groetjes\\b|liefs\\b|xoxo|fijne? (?:weekend|dag|avond|zondag|feest)|happy (?:cooking|baking|weekend)|salva (?:il post|la ricetta|questo post|questa ricetta)|sauvegarde(?:z)?\\b|enregistre(?:z)? (?:ce|cette)|abonnier|(?:gebruik (?:mijn |de )?|met (?:mijn |de )?|use (?:my )?)?(?:kortings|discount |promo ?)code\\b|(?:in )?(?:betaalde )?samenwerking|gesponsord|sponsored|advertentie|ad\\b\\W*$)`, 'i');
  const CODE = /\b(?:[Kk]ortingscode|[Dd]iscount code|[Pp]romo ?code|(?:[Gg]ebruik|[Mm]et|[Uu]se|[Ww]ith)(?: mijn| de| my)? code|[Cc]ode:?\s+["'“‘]?[A-Z][A-Z0-9]{2,})/;
  // Een vraag aan de volgers
  const ASK = /^(?:en )?(?:wie|wat|welke?|heb|hebben|ga|gaan|zou|zouden|maak|lust|wil|willen|zin|ken|who|what|which|would|have|do|did|are|will|ready)\b.*\?$/i;
  // Vaste kreten, de hele zin: alleen die gaan echt weg
  const CRY = /^(?:(?:eet ?|het )?smakelijk(?: allemaal)?|smullen(?: maar)?|enjoy(?: your meal| it)?|geniet ervan|buon appetito|guten app?etit|bon app[eé]tit|buen provecho|(?:sla |bewaar )?op voor later|opslaan voor later|sla (?:dit(?: recept)?|hem|deze) op voor later|save (?:this |it )?(?:recipe |post )?for later|volg(?: mij| me| ons)?(?: voor meer(?: recepten| inspiratie)?)?|follow(?: me| us)?(?: for more(?: recipes)?)?|link in (?:de )?bio|kijk hieronder voor het recept|(?:full )?recipe below|(?:het )?recept (?:staat |vind je )?hieronder)[\s.!,:&]*$/i;
  const NOTE = /^(?:tips?|notes?|notities|opmerking(?:en)?|let op|bewaar(?:tips?|advies)|serveertips?|variatie(?:tips?)?|hinweis|tipp|consiglio|astuce|reacties|comments|beoordelingen|reviews)\s*(?::\s*(.*)|)$/i;

  // 'Instructies van de oven volgen.' en 'Ingrediënten mengen in een kom.' zijn gewone zinnen, geen kopjes
  const plainText = (m, t) => !/^\s*[(?!–👇-]|^[^:]{0,40}:/u.test(m[2]) && /[.!]$/.test(t) && words(m[2]) >= 2;
  const heading = (re, t) => { const m = re.exec(t.replace(/[*_]/g, '')); return m && !plainText(m, t) ? m : null; };

  /* ---------- Regels maken ---------- */

  // Midden in een regel: een kopje met een dubbele punt, een opsomming, een pijltje of (na een emoji) een hoeveelheid erachter.
  // Daar komt een nieuwe regel, met altijd een dubbele punt achter het kopje.
  const MID = new RegExp(`(^|\\S*\\s+)((?:de |the |mijn |verder |ook |nog |extra )?(?:${ING_WORD}|${STEP_WORD})(?:\\s*\\([^)]{0,40}\\)|\\s+(?:voor|for|per|pour|f[uü]r|para)\\s+(?:ca\\.?\\s*|circa\\s*)?\\d{1,2}[^:•▪●◦·\\d.!?]{0,20}?)?)\\s*(:|(?=[•▪●◦·]\\s*\\S)|[👇⬇➡👉🔽⤵↓→]\\u{FE0F}?|\\p{Extended_Pictographic}[\\u{FE0F}\\u{200D}\\p{Extended_Pictographic}\\u{1F3FB}-\\u{1F3FF}]*(?=\\s*[\\d½¼¾]))`, 'giu');
  const byHeading = l => l.replace(MID, (all, before, head, sign) => {
    if (before && /(?:^|\s)(?:de|het|een|the|these|this|that|deze|dit|alle|je|jouw|your|my|mijn|andere|extra|volg|die|mit|den)\s+$/iu.test(before) && !/^\p{Lu}/u.test(head)) return all;
    return `${before.trimEnd()}\n${head.trim()}: `;
  }).split('\n').map(x => x.trim()).filter(Boolean);
  const CHAT = /\s+(?=(?:Buon appetito|Bon app[eé]tit|Guten Appetit|Eet ?smakelijk|Smakelijk|Enjoy|Geniet|Volg|Sla|Bewaar|Save|Follow|Folgt|Wie|Wat|Welk|Tag|Like|Reageer|Bereiding|Werkwijze)\b)/;
  // Een kreet achter een zin: 'Serveer met kaas. Smakelijk!', '… and enjoy!'. Losse woorden alleen na een leesteken of 'en': 'maak het smakelijk'
  // en 'waar je van geniet' blijven heel.
  const BYE = /(?:(?:^|(?<=[.!?,;:])\s*|\s+)(?:(?:&|\+|and|en|und|e)\s+)?(?:smullen maar|eet ?smakelijk|buon appetito|guten appetit|bon app[eé]tit|geniet ervan)|(?:^|(?<=[.!?,;:])\s*|\s+(?:&|\+|and|en|und|e)\s+)(?:enjoy|smullen|smakelijk|geniet))\s*[.!]*$/i;

  const ONLY = new RegExp(`^(?:±|~|ca\\.?|circa)?\\s*${NUM}\\s*(?:${UNIT})?(?:\\s*[.!](?:\\s.*)?)?$`, 'i');   // '50 g' of '50 g. Alles mengen'

  const strip = s => s.replace(EMOJI, ' ').replace(/\s+/g, ' ').trim();
  const words = s => s.split(/\s+/).filter(Boolean).length;
  const capital = s => (s ? s[0].toLocaleUpperCase('nl') + s.slice(1) : s);
  const loud = s => s === s.toLocaleUpperCase('nl') && (s.match(/\p{Lu}/gu) || []).length >= 7;
  const loudHead = s => /\p{Lu}{4}/u.test(s) && !/\p{Ll}|\d/u.test(s) && s.split(/\s+/).length <= 4;
  const calm = s => (s.length > 6 && s === s.toLocaleUpperCase('nl') && /[A-ZÀ-Ý]{4}/.test(s) ? capital(s.toLocaleLowerCase('nl')) : s);   // GEEN GESCHREEUW

  // Een rijtje hashtags mag weg. Eén hashtag midden in een zin is een gewoon woord: '250 g #pasta' wordt '250 g pasta'.
  const TAG = '#[\\p{L}\\p{N}_]+';
  const tags = l => l
    .replace(new RegExp(`(^|\\s)${TAG}(?:[\\s,]*${TAG})+`, 'gu'), '$1')
    .replace(new RegExp(`^\\s*${TAG}\\s*$`, 'u'), '')
    .replace(new RegExp(`(?<!(?:^|\\s)(?:de|het|een|the|a|met|with|van|of|en|and))\\s${TAG}\\s*$`, 'iu'), (x, i, all) => (all.slice(0, i).toLowerCase().includes(x.trim().slice(1).toLowerCase()) ? '' : x))   // stond er al: '… in de airfryer #airfryer'
    .replace(new RegExp(`((?:[.!?)…]|\\p{Extended_Pictographic}|\\p{Regional_Indicator}|\\u{FE0F}|[\\u{1F3FB}-\\u{1F3FF}])\\s*)${TAG}\\s*$`, 'u'), '$1')
    .replace(new RegExp('(^|[\\s(])#(?=\\p{L})', 'gu'), '$1');

  // '1. Oven aan; 2. Snijd de ui; 3. Bak alles' op één regel: elke stap een eigen regel
  function numbered(l) {
    const at = [];
    for (const m of l.matchAll(/(?:^|\s)(\d{1,2})[.)](?=\s+\S|[^\d\s])/g)) if (+m[1] === at.length + 1 && !/(?:^|\s)(?:in|op|van|voor|naar|met|tot|of|into|for|to|by)$/i.test(l.slice(0, m.index))) at.push(m.index);   // 'deel het deeg in 4.' is geen stap 4
    if (at.length < 2) return [l];
    return [l.slice(0, at[0]), ...at.map((p, i) => l.slice(p, at[i + 1]))].map(x => x.trim()).filter(Boolean);
  }

  // Hier begint een nieuwe zin: na een punt, maar niet na een afkorting. Ook '… kaas. 25 min op 200 graden'.
  const NEW = /(?<!(?:^|[\s\d(])(?:[cC]a|[tT]heel|[eE]etl|pers|evt|bijv|max|nr|no|T|[cC]|[fF]l|pkgs?|pkt|qt|pt|ct|med|lg|sm|ong|gesn|incl|excl|approx|z|Stk|Pck|Msp))[.!]+\s+(?=\p{L}{2}|\d+(?:\s*-\s*\d+)?\s*(?:min(?:uten|uut|utes?|s)?|uur|u|hours?|hrs?)(?!\p{L}))/gu;
  const STARTER = /^(?:de|het|een|alles?|alle|eerst|daarna|dan|dit|deze|je|zo|als|wanneer|intussen|ondertussen|the|all|everything|in|on|when|once|after|then|while|this|it|to|you|for|voor|na|op)\s/i;
  // Een maat met een punt: '50 gr. Parmezaanse kaas'. Na 'boter 50 g. Alles mengen' of 'gember van 2 cm. Bak' begint wel een nieuwe zin.
  const SHORT_UNIT = new RegExp(`(?:^|[\\s(±~])${NUM}\\s*(?:kg|gr?|mg|l|dl|cl|ml|el|eetl|tl|theel|tbsps?|tbs|tsps?|(?:fl\\.?\\s*)?oz|lbs?|st|c)$`, 'i');
  function isShort(before, after) {
    const m = SHORT_UNIT.exec(before);
    if (!m) return false;
    if (/^[\p{Ll}\d]/u.test(after)) return true;
    const piece = before.slice(0, m.index + (/^[\s(±~]/.test(m[0]) ? 1 : 0)).split(/[,;•:\n]|\s[/|+–-]\s/).pop().trim().replace(/^\d{1,2}[.)](?:\s+|$)/, '');
    if (!piece || /^(?:en|and|und|et|&|\+|plus|of|or)$/i.test(piece)) return !VERB.test(after) && !STARTER.test(after);
    return QTY.test(piece) && !VERB.test(after) && !STARTER.test(after);
  }
  // Waar de eerste zin ophoudt: [plek van de punt, begin van de volgende zin], of null
  function endAt(x) {
    for (const m of x.matchAll(NEW)) if (m[0][0] !== '.' || !isShort(x.slice(Math.max(0, m.index - 160), m.index), x.slice(m.index + m[0].length, m.index + 60))) return [m.index, m.index + m[0].length];
    return null;
  }
  // Alles met de naam voorop. Een paar stukjes zonder hoeveelheid ('zout', 'snufje peper') mogen ertussen.
  function allNames(list) {
    const named = x => NAME_FIRST.test(x.trim()) || nameQty(x), plain = x => amounts(x) === 0 && words(x) <= 6 && !VERB.test(x.trim()) && !/[.!?:]$/.test(x.trim());
    return list.every(x => named(x) || plain(x)) && list.filter(named).length * 2 > list.length;
  }
  // 'zout / 200 g bloem / 2 eieren': een rij waarvan alleen het eerste geen hoeveelheid heeft
  function plainRun(x) {
    const got = evenly(x.slice(0, (endAt(x) || [x.length])[0])) || [];
    return got.length >= 4 && words(got[0]) <= 4 && amounts(got[0]) === 0 && !VERB.test(got[0]) && got.slice(1).every(y => words(y) <= 9) && got.filter(y => QTY.test(y)).length * 2 > got.length && got.filter(y => WEIGHT.test(y)).length >= 2;
  }
  // Een rij met de naam voorop: 'kwark 100 g, ei 2, honing 1 el'
  function nameRun(x) {
    const got = pieces(x.slice(0, (endAt(x) || [x.length])[0]));
    return got.length >= 3 && allNames(got) && got.filter(y => WEIGHT.test(y)).length >= (/[•;]|\s[|/+–-]\s/.test(x) ? 1 : 2);
  }
  // Het laatste stukje van een rij, met de bereiding er meteen achter: 'fruit naar keuze Alles mengen en laten staan.'
  function lastBit(x) {
    const at = [...x.matchAll(/(?<=[\p{Ll})])\s+(?=\p{Lu}\p{Ll}+\s)/gu)].map(m => m.index).find(i => { const rest = x.slice(i).trim(); return words(rest) >= 3 && /[.!]/.test(rest) && (VERB.test(rest) || /^(?:Alles|Eerst|Daarna|Dan|Alle)\s/.test(rest)); });
    return at === undefined ? [x] : [x.slice(0, at), x.slice(at).trim()];
  }
  // Een hele rij hoeveelheden achter elkaar, zonder kopje: 'Pasta pesto! 250 g pasta 2 el pesto 100 ml room Kook de pasta.'
  function sentence(l) {
    if (isNutri(strip(l), false)) return [l];
    if (isIng(l) || STEPNO.test(l) || VERB.test(l.replace(BULLET, '')) || (!/[.!?…:]\s|\p{Extended_Pictographic}/u.test(l) && isVerb(l.replace(BULLET, ''))) || new RegExp(`^(?:${ING_WORD}|${STEP_WORD})${END}`, 'i').test(strip(l))) return [l];
    // 'Snelle wraps! Kwark 100 g, ei 2, honing 1 el. Mix alles.'
    const open = /^(.{3,60}?(?:[!?.…]|\p{Extended_Pictographic}[\u{FE0F}\u{1F3FB}-\u{1F3FF}]*))\s+(?=\p{L})/u.exec(l), run = open && l.slice(open[0].length);
    if (open && !AT_END.test(open[1]) && nameRun(run)) { const end = endAt(run) || [run.length, run.length]; return [open[1], `Ingredients: ${run.slice(0, end[0])}`, run.slice(end[1])].filter(Boolean); }
    const names = pieces(strip(l));
    if (!/[!?…]|\.\s|\p{Extended_Pictographic}/u.test(l.replace(/[\d½¼¾⅓⅔⅛].*$/s, '')) && names.length >= 2 && (allNames(names) || nameRun(strip(l)) || nameRun(strip(l).replace(/^[^:\d]{3,60}:\s+/, '')))) return [l];   // 'bloem 200 g suiker 100 g': knipt read() zelf
    // Vanaf de eerste hoeveelheid waar een echte rij begint: minstens drie, waarvan één met een maat
    for (const m of l.matchAll(new RegExp(`(?<=\\s)(?=(?:(?:±|~|ca\\.?|circa|ongeveer|about)\\s*)?${NUM}\\s*[\\p{L}(]|(?:een |a )?(?:snufje|scheut|scheutje|handje|handvol|klontje|mespunt|pinch of|splash of|handful of) )`, 'giu'))) {
      const at = m.index, before = l.slice(0, at).trim(), [run, rest = ''] = lastBit(l.slice(at)), first = run.slice(0, (endAt(run) || [run.length])[0]), after = run.slice(first.length).split(/[.!]+\s+/), got = pieces(first);
      const fresh = /(?:[.!?…]|\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{FE0F}\u{1F3FB}-\u{1F3FF}])$/u.test(before);
      if (/[\d½¼¾⅓⅔±~/–-]$|(?:^|\s)(?:ca\.?|circa|ongeveer|about|x)$/i.test(before)) continue;   // midden in een hoeveelheid: '1 1/2 cups'
      if (got.some(x => /,\s*\p{L}+$/u.test(x) && VERB.test(x.slice(x.lastIndexOf(',') + 1).trim() + ' de ui'))) return [l];   // 'Kook 200 g pasta, bak 100 g spek'
      if (got.length && new RegExp(`^${NUM}\\s*(?:${UNIT})?[.,]?$`, 'i').test(got[0].trim())) continue;   // 'bloem 200 g, suiker 100 g': het getal hoort bij de naam ervoor
      if (/:$/.test(before) && got.length >= 3 && isIng(got[0])) return [l];   // 'Recept: 200 g pasta, 1 ui, …' knipt read() zelf
      if (/:$/.test(before) || (!fresh && words(before) > 8 && got.filter(x => isIng(x) && WEIGHT.test(x)).length < 3) || got.length < 3 || !isIng(got[0]) || words(got[0]) > 7) continue;
      if (got.filter(isIng).length < (fresh ? 2 : 3) || !(got.some(x => WEIGHT.test(x)) || (fresh && after.some(x => VERB.test(x.trim()))))) continue;
      return [before, `Ingredients: ${run}`, rest].filter(Boolean);
    }
    return [l];
  }

  // Onzichtbare tekens weg, 1️⃣ wordt '1.', accountnamen weg, en opsommingen op één regel uit elkaar. Lege regels blijven '' .
  function toLines(text) {
    const out = [];
    for (let l of String(text).replace(/\r\n?/g, '\n').split('\n')) {
      l = l.replace(/([0-9])\uFE0F?\u20E3/g, ' $1. ').replace(/🔟/g, ' 10. ').replace(/[\u200B\u200E\u200F\u2060-\u2064\uFEFF\u00AD]/g, '').replace(/[\t\u00A0\u202F]+/g, ' ');
      const had = l.trim();
      l = l.replace(/(^|\s)[*_]+(?=\p{L})/gu, '$1').replace(/(?<=[\p{L}:!?.)])[*_]+(?=[\s:]|$)/gu, '');
      l = tags(l).replace(/(^|[\s(])@[A-Za-z0-9_.]{2,}/g, '$1').replace(/\s+/g, ' ').trim();
      if (!l) { if (!had && out.length && out[out.length - 1]) out.push(''); continue; }
      for (const piece of byHeading(l).flatMap(x => (WEIGHT.test(x) ? x.split(/\s+(?:👉|➡|→|⬇|👩‍🍳|👨‍🍳|🧑‍🍳)[\u{FE0F}\u{1F3FB}-\u{1F3FF}]*\s*(?=\p{L}+\s+\p{L}+)/u) : [x])).flatMap(numbered)) {
        let parts = piece.split(/\s+[•▪●◦·]\s*(?=\S)/);
        if (parts.length < 3) {   // 'Overnight oats - 50 g havermout - 150 ml melk'
          parts = piece.split(/(?<!\d)\s+[-–]\s+(?=\S)/);
          // 'bloem - 200 g, suiker - 100 g': het streepje staat tussen naam en hoeveelheid. Eindigt de rij op alleen een hoeveelheid, dan blijft hij heel.
          const dashed = piece.replace(/^[^:]{0,60}:\s*/, '').split(/(?:[,;]|\s[+|/•▪●◦·])\s+/).filter(x => /^[^\d]*\p{L}\s+[-–]\s+(?:ca\.?\s*)?[\d½¼¾⅓⅔]/u.test(x)).length;
          if (parts.length >= 3 && (dashed >= 2 || ONLY.test(parts[parts.length - 1]))) {
            if (dashed < 2 && parts.length % 2 === 0 && parts.every((x, i) => (i % 2 ? ONLY.test(x) : !QTY.test(x)))) out.push(...sentence(parts.reduce((a, x, i) => a + (i % 2 ? ' - ' : ', ') + x)));
            else out.push(...sentence(piece));
            continue;
          }
          const row = evenly(piece.replace(/^[^:\d]{0,60}:\s*(?=[^:]*$)/, '').replace(/[.!]\s.*$/, ''));
          if (row && piece.split(DASH).length >= 3 && row.filter(nameQty).length * 2 > row.length) { out.push(...sentence(piece)); continue; }   // de rij wordt straks geknipt
          if (parts.length < 3 || parts.filter(x => QTY.test(x) && !TIME.test(x)).length < 2) { out.push(...sentence(piece)); continue; }
        }
        const own = y => { const x = y.replace(BULLET, ''); return QTY.test(x) || nameQty(x) || DASHED.test(x); }, top = /^([^:]{3,60}):\s+(.+)$/.exec(parts[0]);
        if (top && own(top[2]) && !own(top[1]) && !ING.test(top[1].replace(EMOJI, '').trim()) && !parts.slice(1).some(x => /^[^:\d]+:\s*[\d½¼¾⅓⅔]/.test(x))) { out.push(top[1]); parts[0] = '• ' + top[2]; }   // 'Curry: 200 g rijst • 1 ui • 2 el olie'
        const name = /^([^\d]{3,60}?(?:[!?.…]|\p{Extended_Pictographic}[\u{FE0F}\u{1F3FB}-\u{1F3FF}]*))\s+(.+)$/u.exec(parts[0]);
        if (name && !BULLET.test(parts[0]) && !ING.test(strip(parts[0])) && own(name[2]) && (parts.filter(own).length + 1) * 2 > parts.length) { out.push(name[1]); parts[0] = '• ' + name[2]; }   // 'Curry! rijst: 200 g • ui: 1'
        const last = parts[parts.length - 1], end = own(last) || parts.filter(own).length * 2 > parts.length ? endAt(last) : null;
        if (end) parts.splice(-1, 1, last.slice(0, end[0]));
        const n = parts.length;
        parts.push(...parts.pop().split(CHAT).flatMap((x, i) => (i ? [x] : lastBit(x))));
        out.push(...parts.map((p, i) => (i < n && (i || BULLET.test(p)) ? '• ' + p.replace(BULLET, '') : p)));
        if (end) out.push(last.slice(end[1]));
      }
    }
    return out;
  }

  /* ---------- Ingrediënten op één regel ---------- */

  // '4 filets 1/2 cup olijven 1 ui 2 tl zout Zwarte peper, naar smaak': knippen bij elke nieuwe hoeveelheid
  const NO_CUT = /(?:^|\s)(?:\d+|[-–x×+/&(±~]|of|or|à|a|to|tot|bis|ca\.?|circa|ongeveer|about|van|op|at|for|voor|per|no\.?|nr\.?|type|tipo|maat|size|en|and|und|et|e|y|plus|met|with)$/i;
  function cuts(s) {
    const at = [];
    for (const m of s.matchAll(new RegExp(`(?<=\\s)(?=(?:(?:±|~|ca\\.?|circa|ongeveer|about)\\s*)?${NUM}\\s*[${L}(@]|(?:een |a )?(?:snufje|scheut|scheutje|handje|handvol|klontje|mespunt|pinch of|splash of|handful of|(?:sap|rasp|schil) van|(?:juice|zest) of) )`, 'gi'))) {
      const before = s.slice(0, m.index).trimEnd(), piece = before.slice(at.length ? at[at.length - 1] : 0);
      if (!/[A-Za-zÀ-ÿ]{2}/.test(piece) || (NO_CUT.test(before) && !/\b(?:type|tipo) ?0+$/i.test(before))) continue;
      if (new RegExp(`^\\s*${NUM}\\s*${UNIT}\\.?(?: van| of| di| de)?$`, 'i').test(piece)) continue;   // '1 pak 500 g pasta', '1 tbsp 5 spice'
      if ((before.match(/\(/g) || []).length > (before.match(/\)/g) || []).length) continue;   // tussen haakjes
      if (TIME.test(s.slice(m.index))) continue;
      at.push(m.index);
    }
    return at;
  }
  const PURE = new RegExp(`^(?:±|~|ca\\.?|circa|ongeveer|about)?\\s*${NUM}\\s*(?:${UNIT})?\\.?(?:\\s*\\([^)]*\\))?$`, 'i');   // alleen een hoeveelheid
  const DASHED = new RegExp(`^${NUM}\\s*(?:${UNIT})?\\.?\\s*(?:[-–]\\s|:)`, 'i');
  const DASHED_UNIT = new RegExp(`^${NUM}\\s*${UNIT}\\.?\\s*(?:[-–]\\s|:)`, 'i');
  // Een korte naam, de hoeveelheid, en misschien nog hoe het gesneden is: 'Griekse yoghurt - 1 1/2 dl', 'bloem: 200 g gezeefd', 'rijst (200 g)'.
  // Niet 'ui snipperen en 2 el olie verhitten' of 'ik maak er altijd 24 van'.
  const SUFFIX = '(?:\\([^)]*\\)|in \\p{L}+|\\p{L}*ge\\p{L}+(?:d|t|en)|\\p{L}{2,}ed|ca|circa|vol|volle?|vers|zacht|warm|koud|rijp|fijn|grof|dun|heel|hele|extra|soft|cold|hot|fresh|large|small|medium|groot|grote|klein|kleine|ripe|thin|melted|frisch|weich|kalt|fein)';
  const NAMED = new RegExp(`^(?!(?:ik|je|jij|we|wij|ze|zij|hij|er|dit|dat|deze|i|you|this|that|it|my|mijn|maar|only|just|slechts|goed|klaar|ready|high|low|bewaar|hou|houd|save|reserve|keep|set|makes|serves|servings?|porties?|personen|persons|people|stap|step|dag|day|week|deel|part|tip|versie|version|recept|recipe|top|level|kcal|calorie\\p{L}*|calories)[\\s:])`
    + `(?:[\\p{L}][^\\s:,\\d(]*(?:\\s+|:\\s*)){1,4}?(?<!(?:^|\\s)(?:in|met|mit|with|op|on|van|of|to|at|for|voor|tot|na|after|the|de|het|een|a|nog|dan|dann|then|into|en|and|und|et|e|y|erbij|erdoor|erop|erover|daarna|altijd|is|are|kost|costs|bevat|ruim|ongeveer|about)[\\s:]+)(?:[-–=]\\s+)?(?:(?:ca\\.?|circa|±|~)\\s*)?(?:${NUM}\\s*(?:${UNIT})?${END}\\.?|\\((?:ca\\.?\\s*)?${NUM}\\s*(?:${UNIT})?\\.?\\))(?:,?\\s+${SUFFIX}){0,3}$`, 'iu');
  const NAME_FIRST = new RegExp(`^\\p{L}[^,;\\d½¼¾]*?\\s${NUM}\\s*(?:${UNIT})?\\.?$`, 'iu');   // 'bloem 200 g'
  // Het scheidingsteken waarmee elk stukje precies één hoeveelheid krijgt: 'bloem 200 g / suiker 100 g', '2 eieren + 50 g kaas + 1 el olie'
  const AMOUNT = new RegExp(`${NUM}(?:\\s*${UNIT}\\.?(?:\\s+(?:(?:plus|\\+|and|en)\\s+)?${NUM}(?:\\s*${UNIT})?)?)?`, 'gi');
  const count1 = x => (x.replace(/\b(?:van|of) \d+(?:[.,]\d+)? ?(?:cm|inch)(?!\p{L})/giu, ' ').match(AMOUNT) || []).length;
  const amounts = x => count1(x.replace(/\([^)]*\)/g, ' ')) || Math.min(1, count1(x));   // 'rijst (200 g)'
  const AT_END = new RegExp(`(?:^|\\s)${NUM}\\s*(?:${UNIT})?\\.?$`, 'i');
  const DASH = /(?<!\d)\s+[-–—]\s+|\s+[-–—]\s+(?!\d)/;   // niet in '2 - 3 el'
  const SEPS = [/\s*[•▪●◦·]\s*/, /\s*;\s*/, /\s+\|\s+/, /\s+\/\s+/, /\s+\+\s+/], COMMA = /,\s+(?![^(]*\))/;
  function evenly(a) {
    if (a.length > 3000) return null;
    const first = /^[^\p{L}]*[\d½¼¾⅓⅔⅛]/u.test(a);   // '200 g bloem - 1 ei' of 'bloem - 200 g, ei - 1'
    for (const sep of [...SEPS, ...(first ? [DASH, COMMA] : [COMMA, DASH])]) {
      const items = a.split(sep).map(x => x.trim()).filter(Boolean), n = items.map(amounts), one = n.filter(x => x === 1).length;
      if (items.length < (first || QTY.test(a.trim()) ? 3 : 2) || one < 2 || one * 2 < items.length || n.some(x => x > 1) || items.some(x => PURE.test(x))) continue;
      if (first && items.filter(x => !QTY.test(x) && AT_END.test(x)).length >= 2) continue;   // 'rijst, 100 g': het verkeerde teken
      if (sep === COMMA && QTY.test(items[0]) && n[0] === 1 && items.some((x, i) => n[i] === 1 && /^\p{L}/u.test(x) && !QTY.test(x) && !AT_END.test(x))) continue;   // '2 el boter, gesmolten 1 ui, gesnipperd 2 eieren'
      return items;
    }
    return null;
  }
  // 'bloem: 200 g, suiker: 100 g': de dubbele punt staat bij elk ingrediënt en is geen kopje
  const labelled = a => (evenly(a) || a.split(/,\s+/)).slice(1).some(x => /^\s*\p{L}[^:\d]*:\s*(?:ca\.?\s*)?[\d½¼¾⅓⅔]/u.test(x));
  // Naam, dan één hoeveelheid, en misschien nog iets erachter: 'bloem 200 g gezeefd'
  const nameQty = x => { const y = x.trim(); return NAMED.test(y) && !VERB.test(y) && amounts(y) === 1 && !isTime(y); };
  function pieces(a) {
    const even = evenly(a);
    if (even) return even;
    // Naam vóór de hoeveelheid: 'bloem 200 g, suiker 100 g', of zonder komma's
    const items = a.split(/\s*[;•]\s*|,\s+(?![^(]*\))/).filter(Boolean);
    if (items.length >= 2 && items.filter(x => NAME_FIRST.test(x.trim()) || (!QTY.test(a.trim()) && nameQty(x))).length * 2 > items.length) return items;
    if (items.length === 1 && !QTY.test(a) && WEIGHT.test(a) && QTY_END.test(a.trim())) {
      const list = a.trim().split(new RegExp(`(?<=\\s${NUM}\\s*${UNIT}\\.?)\\s+(?=\\p{L})`, 'iu'));
      if (list.length >= 2 && list.every(x => NAME_FIRST.test(x))) return list;
    }
    const at = cuts(a), loose = at.filter(p => !/[,;•]$/.test(a.slice(0, p).trimEnd()));
    if (loose.length < 2) return a.split(/\s*[;•]\s*|,\s+(?![^(]*\))|(?<![\d½¼¾⅓⅔])\s+(?:en|and|und|et)\s+(?=\d)/).filter(Boolean);
    const out = [];
    [0, ...at].forEach((p, i, all) => {
      // Erachter kan nog iets zonder hoeveelheid staan: 'zout Zwarte peper, naar smaak Citroen, voor erbij'
      let rest = a.slice(p, all[i + 1]).trim().replace(/[,;]$/, '');
      const tail = new RegExp(`^(.*?${TASTE}\\.?)\\s+(?=[A-ZÀ-Ý])`, 'i'), extra = new RegExp(`^(.+?[a-zà-ÿ)])\\s+([A-ZÀ-Ý][^\\d]*?,?\\s*${TASTE}\\.?)$`);
      const chunks = [];
      for (let m; (m = tail.exec(rest)); rest = rest.slice(m[0].length)) chunks.push(m[1]);
      chunks.push(rest);
      for (const c of chunks) {
        const m = extra.exec(c);
        if (m && !new RegExp(`^${NUM}\\s*${UNIT}$`, 'i').test(m[1])) out.push(m[1], m[2]); else out.push(c);
      }
    });
    return out.filter(Boolean);
  }

  /* ---------- Wat is dit voor regel? ---------- */

  const bare = l => strip(l).replace(BULLET, '');
  const isTime = t => TIME.test(t) && !WEIGHT.test(t) && !VERB.test(t);
  const COUNTED = /^\d+(?:e|de|ste|[\s-]*(?:ingredi[eëé]nte?s?|stappen|tips?|recepten|manieren|dagen|weken|jaar|redenen|steps?|ways|days|ideas|idee[eë]n|personen|x(?=\s*per)))(?![A-Za-zÀ-ÿ])/i;   // '3 ingredient pancakes', '5 tips'
  const isIng = l => { const t = bare(l); return !isTime(t) && !COUNTED.test(t) && (QTY.test(t) || (QTY_END.test(t) && words(t) <= 6)); };
  const noun = l => { const t = bare(l); return words(t) > 0 && words(t) <= 4 && !/[.!?:]$/.test(t) && !/\d/.test(t) && !isVerb(t) && !PROMO.test(t) && !ING.test(t) && !STEP.test(t); };   // 'olijfolie', 'peper en zout'
  // Alleen een tijd of temperatuur ('45 min', 'Oven 180 graden'); 'Pasta in 10 minuten' is een naam
  const isFact = t => isTime(t) && !/\p{L}{3}/u.test(t.replace(new RegExp(TIME.source.replace('^\\D{0,14}?', ''), 'gi'), ' ').replace(/\b(?:bereid(?:en|ing|ingstijd)?|kook(?:tijd)?|oven(?:tijd)?|totaal|total|time|prep|cook|tijd|werk|wacht(?:en|tijd)|klaar|ready|circa|ongeveer)\b/gi, ' '));
  // Een regel met een streepje, stip of emoji ervoor
  const EMOJI_FIRST = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})/u;
  const isPoint = l => BULLET.test(strip(l)) || EMOJI_FIRST.test(l);
  const maybeIng = l => isIng(l) || COUNT_END.test(bare(l));
  const isVerb = t => (QTY.test(t) && /\s(?:erbij|erdoor|erop|erover)\s/i.test(t) && VERB_END.test(t)) || (VERB_MID.test(t) && !/^(?:\W*\d|(?:voor|om|lekker)\s)/i.test(t) && !nameQty(t)) || (/\s(?:erbij|erop|erover|erdoor|erin)[.!]$/i.test(t) && !/^(?:voor|om|lekker|ook)\s/i.test(t) && !QTY.test(t)) || (VERB.test(t) && (words(t) >= 3 || /[.!]$/.test(t))) || (VERB_END.test(t) && (!QTY.test(t) || isTime(t))) || /^(?:(?:en |and )?(?:klaar|done|ready|fertig|(?:et )?voil[aà]))[.!]*$/i.test(t);
  // De praatjes aan het eind van een regel weg: 'Laat afkoelen. Wat zou jij erbij eten? Volg ons'. Leeg als er niets overblijft.
  const isChat = x => PROMO.test(x) || CODE.test(x) || ASK.test(x);
  const isCry = x => CRY.test(x.replace(/\s+/g, ' ').trim());
  function noChat(t) {
    const all = t.split(/(?<=[.!?])\s+/);
    while (all.length) { const x = all[all.length - 1]; if (PROMO.test(x) || CODE.test(x) || (/\?$/.test(x) && !STEPNO.test(x) && words(x) >= 4)) all.pop(); else break; }
    return all.join(' ');
  }
  // Zin met wat je moet doen (geen ingrediënt). sure: er komt nog een kopje voor de bereiding, dus alleen bij een echte zin
  function isDoing(l, bullets, sure) {
    if (STEPNO.test(l) && !QTY.test(l.replace(STEPNO, ''))) return true;
    const t = l.replace(BULLET, ''), n = words(t);
    if (isVerb(t) && (!sure || n >= 7 || (n >= 3 && /[.!]$/.test(t)))) return true;
    if (bullets && BULLET.test(l)) return false;      // opsomming: hoort bij de ingrediënten
    if (isTime(t) && (n >= 4 || /[.!]$/.test(t))) return true;
    if (QTY.test(t) || QTY_END.test(t)) return false;
    return n >= 7 || (n >= 4 && /[.!]$/.test(t));
  }

  function read(text) {
    const raw = String(text), lines = toLines(raw), list = [], gap = new Set();   // gap: hiervoor stond een lege regel
    lines.forEach((l, i) => { if (l) { if (i && !lines[i - 1]) gap.add(list.length); list.push(l); } });
    const ing = [], steps = [], head = [], notes = [], facts = [];
    let part = 'head', ingOk = false, servings = 0, sub = '', bullets = false, nutri = false, numbered1 = 0;
    const count = a => a.filter(x => x[0] !== '#').length;

    const addIng = l => {
      let t = strip(l.replace(/^\P{L}*?(?=[\p{L}\d½¼¾⅓⅔⅛±~(])/u, '')).replace(/\s*\|\s*$/, '');
      if (!/^~/.test(t)) t = t.replace(BULLET, '');
      if (STEPNO.test(t) && QTY.test(t.replace(STEPNO, ''))) t = t.replace(STEPNO, '');
      t = t.replace(/\(\s+/g, '(').replace(/[;,]$/, '').replace(/(?<!(?:^|\s)(?:el|tl|gr?|st|kg|ml|cl|dl|l|pers|evt|enz|etc|ca)|\.\p{L})\.$/iu, '').trim();
      if (/\p{L}/u.test(t)) ing.push(loud(t) ? t.toLocaleLowerCase('nl') : t);
    };
    const addStep = (l, keep = false) => {
      let t = strip(l).replace(BULLET, '').replace(STEPNO, '').replace(BYE, '').replace(/\s+([!?.,])/g, '$1').replace(/[;,&\s]+$/, '').trim();
      if (!keep) t = noChat(t);
      if (t && !PROMO.test(t) && !STEPWORD.test(t)) steps.push(capital(loud(t) ? t.toLocaleLowerCase('nl') : t));
    };
    const sentences = s => s.trim().split(/(?<!(?:^|[\s\d])(?:ca|[eEtT]l|gr?|st|pers|evt|bijv|nr|no|[tT]bsps?|[tT]sps?|TBSP|TSP|[tT]bs|[lL]bs?|fl|c)\.)(?<!(?:^|[\s\d])(?:min|max|incl|excl|approx|oz|kg|ml|dl|l)\.(?=\s+[\p{Ll}\d]))(?<=[.!])\s+(?=[\p{L}\d])/u).forEach(x => addStep(x));
    // 'Nodig: 200 g feta, 1 courgette. Bak 20 min op 200 graden.' → losse ingrediënten, en de rest is bereiding
    const inline = rest => {
      const cut = endAt(rest), a = cut ? rest.slice(0, cut[0]) : rest, b = cut ? rest.slice(cut[1]) : '';
      pieces(a).forEach(addIng);
      if (b.trim()) { part = 'steps'; sentences(b); }
    };
    // Een blok zonder één hoeveelheid, met iets wat je moet doen: de bereiding, ook met streepjes ervoor
    const doingBlock = k => {
      let doing = 0, ends = 0, n = 0;
      for (let j = k; j < list.length && (j === k || !gap.has(j)); j++) {
        const t = bare(list[j]);
        if (isIng(list[j]) && !isTime(t)) return false;
        n++; if (/[.!]$/.test(t) && words(t) >= 2) ends++;
        if ((VERB.test(t) || VERB_END.test(t)) && words(t) >= 2) doing++;
      }
      return doing > 0 || (ends >= 2 && ends === n);
    };
    const labels = list.map(x => { const m = heading(ING, bare(x)); return m ? m[2].replace(/^[\s:]+/, '') : x; }).filter(x => /^[^:\d½¼¾⅓⅔⅛]{2,40}:/.test(bare(x)) && nameQty(bare(x))).length;
    let lastHead = -1;   // het laatste kopje voor de bereiding: daarboven staan de ingrediënten
    list.forEach((x, i) => { const t = bare(x); if (STEP.test(t) && (words(t) <= 7 || /^[^:]{0,40}:/.test(t))) lastHead = i; });
    // 'stir fry sauce', 'roast beef slices': na een regel zonder punt komt nog een gewoon ingrediënt
    const moreIng = k => {
      if (/[.!]$/.test(bare(list[k])) || words(bare(list[k])) > 5) return false;
      for (let j = k + 1; j < Math.min(list.length, k + 60) && !gap.has(j); j++) {
        const t = bare(list[j]);
        if (!t || PROMO.test(t) || ING.test(t) || STEP.test(t)) break;
        if (isIng(list[j]) || (words(t) <= 3 && !VERB.test(t) && !VERB_END.test(t) && !/[.!?:]$/.test(t) && !isTime(t) && !STEPNO.test(t))) return true;
      }
      return false;
    };
    // Een opsomming zonder kopje, met minstens één hoeveelheid erin: '• rijst • 2 eieren • sojasaus'
    const listFrom = k => {
      let n = 0, qty = 0;
      for (let j = k; j < Math.min(list.length, k + 60) && isPoint(list[j]); j++) { if (isVerb(bare(list[j])) || (!BULLET.test(strip(list[j])) && !isIng(list[j]) && !noun(list[j]))) break; n++; if (isIng(list[j])) qty++; }
      const after = list[k + n];
      return n >= 3 && (qty >= 1 || (n >= 4 && !!after && isDoing(strip(after), false)));
    };

    for (let k = 0; k < list.length; k++) {
      const l = list[k], t = bare(l);
      const short = /^\P{L}*\p{L}{2,3}\P{L}*$/u.test(t);   // 'EN' is een taal, 'En:' is een gewoon woord
      if (FLAGS.test(l) || (LANG.test(t) && !isIng(l) && (!short || t === t.toUpperCase()))) {
        // Volgt hieronder hetzelfde nog eens in een andere taal? Is dat Nederlands, dan liever dat. Het andere gaat naar de notities.
        const rest = list.slice(k + 1), qty = rest.filter(isIng).length, again = rest.some(x => ING.test(bare(x)) && !FOR.test(bare(x))) || (qty >= 2 && qty * 2 >= count(ing));
        if (count(ing) >= 2 && again) {
          const nl = /🇳🇱|🇧🇪/u.test(l) || DUTCH.test(t) ? read(rest.join('\n')) : null;
          if (nl && nl.ingredients.length >= 2) {
            const was = list.slice(0, k), one = nl.title ? null : read(was.join('\n'));
            return { ...nl, title: nl.title || one.title, servings: nl.servings || servings, notes: [...nl.notes, ...was.map(strip).filter(x => /\p{L}/u.test(x) && x !== one?.title)], sites: sitesIn(raw) };
          }
          notes.push(...rest.map(strip).filter(x => /\p{L}/u.test(x)));
          list.length = k; break;
        }
        if (FLAGS.test(l)) continue;
      }
      if (!t || /^[^\p{L}\p{N}]+$/u.test(t)) continue;
      const next = list.slice(k + 1).find(x => strip(x)) || '';

      let m = heading(ING, t);
      if (m && words(t) <= 90) {
        const par = /^\s*\(([^)]*)\)[\s:]*/.exec(m[2]);   // 'Ingredients (serves 4):'
        if (par && !FOR.test(par[1])) { const n = /(?:^|serves|makes|voor|for|pour|per)\s*(\d{1,2})(?![\d.,]*\s*(?:stuks|x|cm|min))/i.exec(par[1]); if (n && !servings) servings = +n[1]; m[2] = ': ' + m[2].slice(par[0].length); }
        const tail = m[2].replace(/^[\s:.?!\-–]+/, ''), people = PEOPLE.exec(m[2]);
        const about = tail.replace(/[:\s]+$/, '').replace(/^\(|\)$/g, '').replace(/[:\s]+$/, '');
        if (people && !servings) servings = +people[1];
        const about2 = FOR.exec(about);
        const sentence = !/:/.test(m[2]) && words(tail) > 5;   // 'Ingrediënten uit je voorraadkast zijn genoeg': geen kopje
        if (!sentence) {
          const more = /^(?:verder|ook|nog|extra)\s/i.test(t), named = /^[\p{L} ]{3,25}:?$/u.test(tail) && words(tail) <= 3 && !people && isIng(next) && !FOR.test(tail) ? capital(tail.replace(/\s*:$/, '')) : '';
          if (named) { part = 'ing'; ingOk = true; bullets = BULLET.test(next); ing.push('# ' + named); if (count(steps)) steps.push('# ' + named); continue; }   // 'Ingrediënten saus:'
          if (ing.length && steps.length && !about2 && !more) { notes.push(...list.slice(k).map(strip)); list.length = k; break; }   // nog eens een gewoon kopje: de vertaling, of een tweede recept
          if (more && count(ing)) ing.push('# ' + capital(t.replace(/\s*:.*$/, '')));
          part = 'ing'; ingOk = true;
          bullets = BULLET.test(next);
          if (about2) ing.push('# ' + capital(about));
          else if (tail && !people && !/^\([^)]*\)[\s:]*$/.test(tail) && !/^(?:voor|for|per|makes|pour|f[uü]r|para)\s+(?:ca\.?\s*)?\d+\s*\p{L}+\s*:?$/iu.test(tail)) inline(tail);
          else if (people) { const rest = tail.slice(tail.search(PEOPLE) + people[0].length).replace(/^[)\s:]+/, ''); if (rest && isIng(rest)) inline(rest); }
          continue;
        }
      }
      m = heading(STEP, t);
      if (m && (words(t) <= 7 || /^[^:]{0,40}:/.test(t)) && (part !== 'head' || !isIng(next))) {
        const tail = m[2].replace(/^[^:]*:\s*/, x => (x.length < 30 ? '' : x)).replace(/^[\s:.?!\-–]+/, ''), about = /[.!]\s*$/.test(m[2]) ? null : FOR.exec(m[2].replace(/^[\s:(]+|[):\s]+$/g, ''));   // 'Method: For more flavour, add lime.' is een stap
        part = 'steps';
        if (about) steps.push('# ' + capital(about[0]));
        else if (/\p{L}{3}/u.test(tail) && !(isTime(tail) && words(tail) <= 3)) sentences(tail);
        continue;
      }
      if (STEPWORD.test(t) && !isIng(next)) { part = 'steps'; continue; }
      if (STEPWORD.test(t) && part !== 'head') continue;
      if (RECIPE.test(t)) { if (part === 'ing' && count(ing) >= 2 && !isIng(next)) part = 'steps'; continue; }   // 'La recette :' onder de ingrediënten
      m = NOTE.exec(t);
      if (m && part !== 'head') { if (m[1]) notes.push(t); else part = 'notes'; continue; }
      if (isNutri(t, nutri)) { notes.push(t); nutri = true; continue; }
      nutri = false;
      // 'Serves 2-3', 'Porties: 2 stuks'. In 'voor vier personen: 3 tomaten' is 3 geen aantal porties.
      const serves = /(?<!\d\s*|\bper )(?:(?:serves|servings|porties|yields?)\s*:?\s*(\d{1,2})(?![\d.,/]*\d|\s*(?:%|(?:min|k?cal|kj|uur|hours?)(?!\p{L})))|(?:serving|personen)\s*:?\s*(\d{1,2})(?=\s*(?:$|[-–|,;.!)·•]|personen|people|persons|porties)))/iu.exec(t);
      const many2 = serves && +(serves[1] || serves[2]);
      if (serves && !servings && (part !== 'steps' || !serves.index) && !/^\d+\s*(?:g|gr|gram|kg|ml|cl|dl|l|liter|el|tl|tbsps?|tsps?|cups?|oz|lbs?)(?!\p{L})/iu.test(t.slice(serves.index + serves[0].length - String(many2).length))) servings = many2;
      if (part !== 'head' && INFO.test(t) && words(t) <= 6 && !WEIGHT.test(t)) { notes.push(t); continue; }   // 'Bereidingstijd: 20 minuten' tussen de ingrediënten

      // 'Voor 4 personen:' vlak boven de lijst, of met de hele lijst erachter
      const people = part === 'steps' || isVerb(t) ? null : PEOPLE.exec(t);   // 'Deel het deeg in 8 porties' is een stap
      if (people && !servings) servings = +people[1];
      if (part === 'head') {
        const two = /\S\s(?:voor|for) (\d{1,2})\s*[:.!]?$/i.exec(t);   // 'Shakshuka voor 2:'
        if (two && !servings) servings = +two[1];
        const colon = /^([^:]{0,60}):\s*(.+)$/.exec(t), run = colon && (isIng(colon[2]) || nameRun(colon[2])) && !(nameRun(t) && labelled(t)) ? colon[2] : isIng(t) || nameRun(t) || plainRun(t) ? t : '';
        // 'Burger: 400 g gehakt' met 'Saus: 3 el mayo, …' eronder: groepjes
        const below = /^[^:\d]{2,40}:\s*(.+)$/.exec(bare(next));
        if (head.length && labels < 2 && colon && !run.includes(':') && isIng(colon[2]) && words(colon[1]) <= 3 && !endAt(colon[2]) && !RECIPE.test(colon[1]) && !PEOPLE.test(colon[1]) && below && isIng(below[1])) {
          part = 'ing'; bullets = false; ing.push('# ' + capital(colon[1])); pieces(colon[2]).forEach(addIng); continue;
        }
        const got = run ? pieces(run.slice(0, (endAt(run) || [run.length])[0])) : [];
        if (got.length >= 3 && got.filter(x => isIng(x) || NAME_FIRST.test(x.trim()) || nameQty(x)).length >= 2 && got.some(x => WEIGHT.test(x))) {
          const name = colon && run === colon[2] ? colon[1].replace(PEOPLE, '').replace(/[\s(]+(?:voor|for|per|f[uü]r|pour|para)?[\s()]*$/i, '').trim() : '';
          if (name && !RECIPE.test(name) && !/^(?:voor|for|per|f[uü]r|pour|para)$/i.test(name)) { if (head.length && words(name) <= 4) ing.push('# ' + capital(name)); else head.push(name); }   // 'Bodem: 100 g haver, 2 el pindakaas' onder de titel
          part = 'ing'; bullets = false; inline(run); continue;
        }
      }
      const name = people && part === 'head' ? t.replace(PEOPLE, ' ').replace(/[().]/g, ' ').replace(/(?:^|\s)(?:voor|for|per|recept|recipe|ongeveer|circa|ca|serves|makes|pour|f[uü]r|para|di|de|ricetta)(?=\s|$|:)/gi, ' ').replace(/[\s:]+/g, ' ').trim() : '';
      if (words(t) <= 8 && !head.length && /\p{L}{3}/u.test(name) && !isIng(name)) { head.push(name); if (isIng(next)) { part = 'ing'; bullets = BULLET.test(next); } continue; }   // 'Bami (4 pers.)'
      if (people && words(t) <= 6 && !isIng(t.replace(people[0], '').trim() || 'x')) { if (part === 'head' && isIng(next)) { part = 'ing'; bullets = BULLET.test(next); } continue; }
      if (words(t) <= 4 && !STEPNO.test(t) && (part === 'head' ? isFact(t) : part === 'ing' && isTime(t) && !/[.!]$/.test(t) && !isVerb(t))) {
        if (part === 'ing' && count(ing) >= 2 && /^oven\s/i.test(t) && k > lastHead) { part = 'steps'; addStep(l); } else facts.push(t);   // 'Oven op 200 graden' is de eerste stap
        continue;
      }

      if (part === 'head') {
        // Zonder kopje: twee regels achter elkaar die met een hoeveelheid beginnen, of een opsomming
        if ((isIng(l) && !STEPNO.test(t) && maybeIng(next)) || ((BULLET.test(strip(l)) || (head.length && EMOJI_FIRST.test(l))) && listFrom(k)) || (head.length && isIng(l) && WEIGHT.test(t) && noun(next))) { part = 'ing'; bullets = BULLET.test(strip(l)); addIng(l); continue; }
        // 'bloem 200 g gezeefd', 'suiker 100 g' onder elkaar, zonder kopje
        if (nameQty(t) && head.length) {
          let n = k, qty = 0, names = 0; while (n < list.length && (isIng(list[n]) || nameQty(bare(list[n])) || noun(list[n])) && !(n > k && gap.has(n))) { const x = bare(list[n]); if (WEIGHT.test(x)) qty++; if (!QTY.test(x) && nameQty(x)) names++; n++; }
          if (n - k >= 3 && qty >= 2 && names * 2 > n - k) { part = 'ing'; bullets = BULLET.test(strip(l)); addIng(l); continue; }
        }
        // '1 - kokosmelk', '250 ml - room' onder elkaar
        if (DASHED.test(t) && !isVerb(t.replace(STEPNO, ''))) {
          let n = k; while (n < list.length && DASHED.test(bare(list[n]))) n++;
          if (n - k >= 2 && list.slice(k, n).some(x => DASHED_UNIT.test(bare(x)))) { part = 'ing'; bullets = false; addIng(l); continue; }
        }
        const one = STEPNO.test(t) && +STEPNO.exec(t)[1] === 1, inside = x => bare(x).replace(STEPNO, '');
        if (one && isIng(inside(l)) && isIng(inside(next))) { part = 'ing'; bullets = false; addIng(l); continue; }   // genummerde ingrediënten
        if (one && /^\D*2/.test(strip(next).slice(0, 6))) { part = 'steps'; addStep(l); continue; }
        // 'Voor de saus:' of 'Saus:' met een hoeveelheid eronder
        sub = /^(.{2,40}?):$/.exec(t);
        if (head.length && isIng(next) && ((sub && !PROMO.test(t)) || (FOR.test(t) && words(t) <= 5))) { part = 'ing'; bullets = BULLET.test(next); ing.push('# ' + capital(sub ? sub[1] : t)); continue; }
        head.push(l);
        continue;
      }
      if (!noChat(t)) {   // komt vanzelf bij de notities. Een vraag met het antwoord eronder ('Geen bouillon?' 'Gebruik water') hoort wel bij de stappen.
        if (part === 'steps' && ASK.test(t) && !PROMO.test(t) && /^(?:gebruik|vervang|neem|doe|voeg|laat|use|add|try|just|dan|then)\b/i.test(bare(next))) addStep(l, true);
        continue;
      }
      if (part === 'notes' && !STEPNO.test(t) && !(gap.has(k) && isVerb(t))) { notes.push(t); continue; }
      if (part === 'notes') part = 'steps';
      if (part === 'ing') {
        sub = /^(.{2,40}):$/.exec(t);
        if (sub && !isIng(l)) { ing.push('# ' + capital(sub[1])); continue; }
        // 'bloem: 200 g / suiker: 100 g' op één regel. Staat alleen vooraan een naam ('Saus: 3 el mayo, 2 el yoghurt'), dan is dat een kopje.
        if (nameQty(t) && (WEIGHT.test(t) || ing.some(x => NAMED.test(x))) && !evenly(t)) { addIng(l); continue; }
        // Genummerde ingrediënten onder het kopje: '1. zout', '2. 200 g bloem'
        if (!count(ing) && STEPNO.test(t) && +STEPNO.exec(t)[1] === 1) {
          let n = k; while (n < list.length && STEPNO.test(bare(list[n]))) n++;
          const block = list.slice(k, n).map(x => bare(x).replace(STEPNO, ''));
          if (block.length >= 2 && block.filter(isVerb).length * 2 < block.length && block.filter(x => amounts(x) && !isTime(x)).length * 2 >= block.length) numbered1 = n;
        }
        if (k < numbered1) { addIng(t.replace(STEPNO, '')); continue; }
        const row = evenly(t.slice(0, (endAt(t) || [t.length])[0]));
        if (row && !isVerb(t) && (row.filter(nameQty).length * 2 > row.length || row.filter(x => DASHED.test(x)).length * 2 > row.length)) { inline(t); continue; }
        // 'Saus: 3 el mayo, 2 el yoghurt' of 'Topping: kaas, sla, tomaat'
        sub = STEPNO.test(t) ? null : /^([^:\d½¼¾⅓⅔⅛]{2,40}):\s*(.+)$/.exec(t);
        const parts = sub ? pieces(sub[2].replace(/\.$/, '')) : [];
        // 'Melk: 200 ml' is een ingrediënt, geen kopje. Staan er meer zo onder elkaar, dan ook 'Kaas: 50 g geraspt'.
        if (sub && !VERB.test(sub[1]) && (PURE.test(parts[0] || '') || PURE.test(sub[2]) || (parts.length === 1 && isIng(sub[2]) && (labels >= 2 || nameQty(t))))) { addIng(l); continue; }
        if (sub && !VERB.test(sub[2]) && !endAt(sub[2]) && (isIng(sub[2]) || (parts.length >= 2 && parts.every(x => words(x) <= 4 && !isVerb(x))))) { ing.push('# ' + capital(sub[1])); parts.forEach(addIng); continue; }
        // KOPJE IN HOOFDLETTERS tussen gewone regels
        if (loudHead(t) && isIng(next) && !isIng(l) && /\p{Ll}{3}/u.test(raw)) { ing.push('# ' + capital(t.toLocaleLowerCase('nl'))); continue; }
        if (FOR.test(t) && words(t) <= 5 && isIng(next)) { ing.push('# ' + capital(t)); continue; }
        // Meer ingrediënten op één regel: '200 g pasta, 1 ui, 2 el olie' of 'bloem 200 g, suiker 100 g, boter 50 g'
        const stop = endAt(t), many = isVerb(t) ? [] : pieces(stop ? t.slice(0, stop[0]) : t.replace(/\.$/, ''));
        if (many.length >= 3 && many.filter(x => isIng(x) || NAME_FIRST.test(x.trim()) || nameQty(x)).length * 3 >= many.length * 2) { if (stop) inline(t); else many.forEach(addIng); continue; }
        if (/^\d+\s*[-–:]/.test(t) && !isVerb(t.replace(STEPNO, '')) && (ing.some(x => DASHED.test(x)) || (k < lastHead && DASHED.test(bare(next)) && !isVerb(bare(next).replace(STEPNO, ''))))) { addIng(l); continue; }   // '1 - ui' onder '200 g - rijst'
        const sure = k < lastHead;
        if (count(ing) && ((isDoing(strip(l), bullets, sure) && (STEPNO.test(t) || !moreIng(k))) || (!sure && gap.has(k) && doingBlock(k)))) { part = 'steps'; addStep(l); continue; }
        addIng(l);
        continue;
      }
      if (/^\(.+\)$/.test(t)) { notes.push(t.slice(1, -1)); continue; }
      sub = /^(.{2,40}):$/.exec(t);
      if (sub && isIng(next) && !isVerb(bare(next)) && !/[.!]$/.test(bare(next))) { part = 'ing'; bullets = BULLET.test(next); ing.push('# ' + capital(sub[1])); steps.push('# ' + capital(sub[1])); continue; }   // de volgende saus
      if (sub && !VERB.test(t)) { steps.push('# ' + capital(sub[1])); continue; }
      addStep(l);
    }

    // Geen ingrediënten, maar wel een rijtje dingen om te doen: dat is de bereiding
    if (!ing.length && !steps.length) {
      const doing = head.map(bare), at = doing.findIndex(t => isVerb(t) && !PROMO.test(t));
      if (at > 0 && doing.slice(at).filter(t => isVerb(t) && !PROMO.test(t) && !/\?$/.test(t)).length >= 2) head.splice(at).forEach(l => { if (!/\?$/.test(l)) addStep(l); });
    }

    // '5 tips' of een top 5 is ook genummerd: zonder ingrediënten en zonder iets om te doen is het geen recept
    if (!ing.length && steps.length && !steps.some(t => isVerb(t) || (VERB.test(t) && words(t) >= 2) || (words(t) >= 4 && /[.!]$/.test(t)))) head.push(...steps.splice(0));

    // Kopjes zonder iets eronder weg
    const tidy = a => a.filter((x, i) => x[0] !== '#' || (a[i + 1] && a[i + 1][0] !== '#'));
    const ingredients = tidy(ing), doing = tidy(steps);
    // Losse regels die toch geen lijst bleken ('3 weken werk, 40 planten')
    if (!ingOk && (count(ingredients) < 2 || (!doing.length && !ingredients.some(x => WEIGHT.test(x))))) head.push(...ingredients.splice(0));
    if (facts.length) notes.unshift(facts.join(' · '));

    // Naam: het eerste stuk tekst dat geen reclame of oproep is, tot een emoji of het einde van de zin
    let title = '';
    const first = head.flatMap(l => {
      const all = l.replace(EMOJI, '\u0001').split('\u0001').map(x => x.trim()).filter(x => /\p{L}/u.test(x));
      const ok = all.map(x => x.replace(/^(?:ad|adv|advertentie|reclame|samenwerking|gesponsord|sponsored)\s*[|:•-]\s*/i, '')).filter(x => !PROMO.test(x) && !CODE.test(x) && !RECIPE.test(x));
      // 'Vandaag 🍝 maken we…': de zin loopt na de emoji door
      return ok.length ? [words(ok[0]) < 2 && ok[1] && /^\p{Ll}/u.test(ok[1]) && /\p{Lu}/u.test(l) ? strip(l) : ok[0]] : [];
    })[0] || '';
    if (first) {
      title = first.replace(/^(?:recept|recipe|ricetta|rezept|recette)(?: (?:voor|for))?(?: \d+ \p{L}+)?\s*:\s*/iu, '');
      const dash = title.replace(/(?:(?<![\d½¼¾]\s*)[–—|]|(?<=\p{L})-|(?<![\d½¼¾+]\s*)\s-)\s.*$/u, '').trim();
      if (words(dash) >= 2 || /[–—|]/.test(title)) title = dash;
      const list1 = /^([^:\d]{6,60}):\s.*\d/.exec(title);   // 'Curry: 200 g rijst + 1 ui': de rij hoort niet in de naam
      if (list1) title = list1[1];
      const end = title.search(/[.!?](?:\s|$)/);
      if (end >= 8) title = title.slice(0, end);
      if (title.length > 70) title = title.slice(0, 70).replace(/\s+\S*$/, '').replace(/(?:\s+[\d½¼¾⅓⅔.,/x–±-]+)+$/, '');
      title = capital(calm(title.replace(/[\s:,;.!\-–]+$/, '')));
    }
    const about = head.map(strip).filter(l => l && !PROMO.test(l) && !CODE.test(l)).join(' ');
    const at = about.toLocaleLowerCase('nl').indexOf(title.toLocaleLowerCase('nl'));
    const about2 = (title && at >= 0 ? about.slice(0, at) + about.slice(at + title.length) : about).replace(/\s+([!?.,])/g, '$1').replace(/^[\s:,;.!?\-–]+/, '').slice(0, 1000).trim(), description = words(about2) > 1 ? capital(about2) : '';
    // Niets kwijt: van elke regel moeten alle woorden en getallen ergens staan, even vaak als in de tekst. Anders gaat de regel naar de notities.
    const tokens = x => x.toLowerCase().match(/\p{L}{2,}|\d+|[½¼¾⅓⅔]/gu) || [];
    const flat = x => x.toLowerCase().replace(/[^\p{L}\d½¼¾⅓⅔]+/gu, '');
    const output = [title, description, ...ingredients, ...doing, ...notes].join('\n'), whole = flat(output), have = new Map();
    for (const w of tokens(output)) have.set(w, (have.get(w) || 0) + 1);
    // Per zin, zodat alleen het stuk dat ontbreekt bij de notities komt
    const check = list.flatMap((l, line) => {
      const t = bare(l);
      if (NOTE.test(t) && !NOTE.exec(t)[1]) return [];
      return t.split(/(?<=[.!?])\s+/).filter(x => !isCry(x) && !STEPWORD.test(x)).map((x, n) => {
        let rest = x.replace(/[*_]/g, '').replace(/^\W*(?:full |the )?recipe (?:is )?below\W*/i, '');
        const who = servings ? PEOPLE.exec(rest) : null;   // 'voor 4 personen' staat al bij het aantal
        if (who && +who[1] === servings && !doing.some(d => d.includes(who[0]))) rest = rest.replace(who[0], ' ');
        if (servings && !n && ING.test(rest)) rest = rest.replace(new RegExp(`\\(\\s*(?:(?:serves|makes|voor|for|per|pour)\\s*:?\\s*)?${servings}(?:\\s+\\p{L}+)?\\s*\\)`, 'iu'), ' ');
        if (!n) for (const re of [ING, STEP]) { const m = heading(re, rest); if (m) rest = m[2]; }
        if (!n) rest = rest.replace(RECIPE, ' ').replace(STEPNO, ' ');
        rest = rest.replace(BYE, ' ');
        return { line, x, rest, there: whole.includes(flat(rest)) };
      });
    });
    const left = new Set();
    for (const c of [...check.filter(x => x.there), ...check.filter(x => !x.there)]) {
      const need = new Map(); for (const w of tokens(c.rest)) if (!SMALL.test(w)) need.set(w, (need.get(w) || 0) + 1);
      if ([...need].every(([w, n]) => (have.get(w) || 0) >= n)) need.forEach((n, w) => have.set(w, have.get(w) - n)); else left.add(c);
    }
    list.forEach((l, line) => { const miss = check.filter(c => c.line === line && left.has(c)).map(c => c.x).join(' '); if (miss) notes.push(miss); });
    return { title, description, servings, ingredients, steps: doing, notes, sites: sitesIn(raw) };
  }

  const SMALL = /^(?:en|and|und|et|voor|for|per|pour|f[uü]r|para|stap|step|schritt|paso|recept|recipe|the|het|ongeveer|circa|serves|makes)$/i;
  const sitesIn = raw => [...new Set((raw.match(/\b(?:www\.)?[a-z0-9-]{3,40}\.(?:nl|be|com|eu|net|org|it|de|fr)\b(?!@)/gi) || []).map(x => x.toLowerCase().replace(/^www\./, '')))].filter(x => !/instagram|tiktok|youtube/.test(x)).slice(0, 1);
  // De hele tekst, leesbaar: voor als er geen recept in te vinden was
  const plain = text => toLines(text).join('\n').trim();

  return { read, plain };
})();
if (typeof module !== 'undefined') module.exports = Caption;
