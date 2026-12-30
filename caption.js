'use strict';

/* Recept uit de tekst onder een video (Instagram, TikTok) of uit een rommelige geplakte tekst.
   Zulke teksten hebben zelden nette kopjes: emoji's, hashtags, een praatje vooraf, 'sla op voor later' achteraf, en de
   ingrediënten soms op één regel. Alles gebeurt op het toestel, zonder AI-dienst en zonder te vertalen.
   read(tekst) geeft { title, description, servings, ingredients, steps, notes } met lege velden als er iets niet gevonden is. */
const Caption = (() => {
  const EMOJI = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F3FB}-\u{1F3FF}\u{200D}\u{FE0F}\u{20E3}\u{E0020}-\u{E007F}])+/gu;
  const L = 'A-Za-zÀ-ÿ', END = `(?![${L}])`;

  /* ---------- Kopjes: Nederlands, Engels, Italiaans, Duits, Frans en Spaans ---------- */
  // Erachter mag nog iets staan: '(voor 2 personen)', 'voor de saus'
  const ING_WORD = `ingredi[eë]nt(?:en|s|i)?|ingr[eé]dients?|ingredientes|zutaten|benodigdheden|boodschappen(?:lijst(?:je)?)?|(?:dit |wat )?(?:heb je|je hebt|hebben we) (?:er ?voor |hiervoor )?nodig|nodig|dit gaat erin|what (?:you(?:'|’)?(?:ll)?|you will) need|you(?:'|’)?(?:ll| will)? need|cosa (?:ti |vi )?serve|occorrente|(?:ce qu['’])?il (?:vous|te) faut|vous aurez besoin(?: de)?|(?:das |was )?(?:du brauchst|ihr braucht|brauchst du|braucht ihr)|(?:qu[eé] )?necesitas|necesitar[aá]s`;
  const STEP_WORD = `bereiding(?:swijze)?|werkwijze|instructies|stappen(?:plan)?|(?:en )?zo maak je (?:het|hem|ze|dit|deze?)|hoe maak je (?:het|dit)|aan de slag|zo doe je het|method|instructions?|directions?|preparation|steps|how to(?: make(?: it| this)?)?|procedimento|preparazione|esecuzione|come (?:si fa|si prepara|fare)|procedure|zubereitung|anleitung|so geht(?:['’]s|s| es)|pr[eé]paration|[eé]tapes|r[eé]alisation|comment faire|preparaci[oó]n|elaboraci[oó]n|pasos|modo de preparaci[oó]n|c[oó]mo se hace`;
  const ING = new RegExp(`^(?:de |the |les |die |los |gli |la |mijn )?(${ING_WORD})${END}(.*)$`, 'i');
  const STEP = new RegExp(`^(?:de |the |les |la |die |los )?(${STEP_WORD})${END}(.*)$`, 'i');
  const RECIPE = /^(?:het |the |la |das |die |mijn |volledig |full )?(?:recept|recipe|recette|ricetta|rezept|receta)\s*:?$/i;
  const FOR = /^(voor|van|for|per|f[uü]r|pour|para)\s+(?!\d)(.{2,40})$/i;                       // 'voor de saus', 'per la crema'
  const PEOPLE = /(\d{1,2})(?:\s*(?:[-–à]|tot|of|to)\s*\d{1,2})?\s*(?:personen|persoon|pers\b|porties|eters|people|persons?|servings|portions|persone|personas|personnes|porzioni|portionen)/i;
  const LANG = /^(?:inglese|english|engels|anglais|englisch|in english|english (?:version|below|recipe)|nederlands|dutch|italiano|italian|deutsch|german|fran[cç]ais|french|espa[nñ]ol|spanish|nl|en|eng|uk|us|fr|de|it|es|translation|vertaling)(?![A-Za-zÀ-ÿ]).{0,14}$/i;
  const DUTCH = /^(?:nederlands|dutch|nl)(?![A-Za-zÀ-ÿ])/i;
  const FLAGS = /^(?:\p{Regional_Indicator}{2}|\u{1F3F4}[\u{E0020}-\u{E007F}]+|[\s:/|&+-])+$/u;

  /* ---------- Hoeveelheden ---------- */
  const UNIT = '(?:kg|kilo|g|gr|gram|grams|grammes?|grammi|mg|l|liter|litre|litri|dl|cl|ml|el|eetl|eetlepels?|tl|theel|theelepels?|tbsps?|tbs|tsps?|tablespoons?|teaspoons?|cups?|oz|ounces?|lbs?|pounds?|cloves?|sticks?|cans?|pinch|stuks?|st|stück|snufjes?|snuf|teen|tenen|teentjes?|zehen?|blik(?:ken|je|jes)?|dosen?|pak(?:ken|je|jes)?|zak(?:ken|je|jes)?|bos(?:je|jes|sen)?|bund|takjes?|plak(?:ken|je|jes)?|kop(?:je|jes)?|scheut(?:je|jes)?|hand(?:je|vol|jes)?|bol(?:len|letje|letjes)?|pot(?:je|jes|ten)?|bak(?:je|jes)?|prisen?|cucchiai(?:o|ni|no)?|spicchi(?:o)?|bicchier[ei]|cuill[eè]res?|gousses?|pinc[eé]es?|cucharad(?:it)?as?|dientes?|tazas?|cm)';
  const NUM = '(?:\\d+\\s\\d\\/\\d|\\d+(?:[.,/]\\d+)?|[½¼¾⅓⅔⅛])(?:\\s?[½¼¾⅓⅔⅛])?(?:\\s*[-–x×]\\s*\\d+(?:[.,/]\\d+)?)?';
  // Begint met een hoeveelheid: '200 g feta', '1/2 ui', 'een snufje zout', 'scheutje room'
  const QTY = new RegExp(`^(?:±|ca\\.?|circa|ongeveer|about)?\\s*(?:${NUM}\\s*${UNIT}${END}\\.?|${NUM}\\s*(?=[${L}(])|(?:een |a |an )?(?:halve?|half|kwart|paar|beetje|flinke?|grote|kleine|snufje|snuf|scheutje|scheut|handje|handvol|klontje|teentje|takje|bosje|mespunt|drupje|pinch|handful|splash|dash|few)\\b)`, 'i');
  const QTY_END = new RegExp(`(?:^|\\s|\\()${NUM}\\s*${UNIT}\\.?\\)?$`, 'i');                    // 'Zucchero 130 g'
  const COUNT_END = new RegExp(`^[${L}'’]+(?: [${L}'’]+){0,2} \\d{1,2}$`);                       // 'Uova 2': alleen tussen andere ingrediënten
  const WEIGHT = new RegExp(`(?:^|[\\s(])${NUM}\\s*${UNIT}${END}`, 'i');
  // Tijd, oventemperatuur en voedingswaarde: geen ingrediënt
  const TIME = /^\D{0,14}?\d+(?:\s*[-–]\s*\d+)?\s*(?:min(?:uten|uut|utes?|uti|s)?|uur|uren|u|hours?|hrs?|h|ore|ora|stunden?|heures?|horas?|graden|grad|degrees?|gradi|degr[eé]s|°|º|kcal|cal(?:ories|orie[eë]n)?|eiwit(?:ten)?|protein)(?![A-Za-zÀ-ÿ])/i;
  const NUTRI = /(?:\d\s*kcal\b|^(?:macro['’]?s?|voedingswaarden?|calorie[eë]n|calories|kcal|eiwit(?:ten)?|protein|koolhydraten|carbs|vetten?|fat)(?![A-Za-zÀ-ÿ])[^A-Za-z]*(?:per\b.*|\d.*|:.*)$)/i;
  const TASTE = '(?:to taste|for (?:garnish|garnishing|serving|topping)|naar smaak|(?:ter|voor|als|om te) garne\\w+|optional|optioneel|q\\.?\\s?b\\.?|zum garnieren|nach geschmack|au go[uû]t|pour servir|al gusto)';

  const STEPNO = /^(?:stap|step|schritt|[eé]tape|paso)?\s*(\d{1,2})\s*(?:[.):]|[-–](?=\s))\s*(?=\D)/i;
  const BULLET = /^(?:[•◦▪▫■□●○◆◇‣·*~→➤✓✔☑✅❗️]|[-–—](?=\s*\S))\s*/u;
  // Begint met wat je moet doen. 'Rasp van 1 citroen' en 'mix van sla' zijn wel ingrediënten.
  const VERB = new RegExp(`^(?:en |dan |daarna |vervolgens |ondertussen |intussen |tot slot |als laatste |and |then |next |finally |meanwhile |first |now )?(?!(?:rasp|schil|mix|rol|bak|slice|cut|dice|pers|week|vet|drizzle|spread|top)\\s+(?:van|of|voor)\\b)(?:`
    + 'verwarm|snijd?|snipper|hak|rasp|schil|pel|was|kook|bak|braad|rooster|grill|frituur|gril|fruit|verhit|smelt|meng|mix|klop|roer|doe|voeg|schep|leg|laat|zet|haal|giet|breng|strooi|bestrooi|besprenkel|serveer|maak|neem|vul|rol|kneed|blend|pureer|halveer|verdeel|bestrijk|dek|spoel|marineer|garneer|week|plet|pers|vouw|stort|steek|houd|zorg|prak|prik|stoom|stoof|ontpit|ontdooi|pocheer|blancheer|karamelliseer|wok|sauteer|druk|spuit|spatel|hussel|duw|draai|keer|wrijf|dep|droog|koel|vries|zeef|gebruik|begin|start|verkruimel|bekleed|beleg|besmeer|smeer|verwijder|wacht|proef|bereid|herhaal|wikkel|knijp|kruid|vet'
    + '|preheat|heat|cook|add|stir|chop|cut|slice|dice|bake|place|pour|bring|serve|combine|whisk|boil|fry|season|drain|grate|melt|simmer|spread|sprinkle|toss|peel|roast|let|put|take|remove|fold|knead|mash|crush|mince|beat|marinate|coat|cover|flip|reduce|rinse|soak|garnish|sa[uü]t[eé]|sear|steam|rub|press|begin|make|grease|spoon|scoop|drizzle|repeat|allow|turn|lower|transfer|use|assemble|layer|top|chill|refrigerate|freeze|strain|finish|warm'
    + '|schneide|koche|gib|mische|r[uü]hre|backe|erhitze|brate|w[uü]rze|serviere|lass|verr[uü]hre|vermische|sch[aä]le|heize'
    + '|m[eé]langez|ajoutez|coupez|pr[eé]chauffez|versez|enfournez|laissez|servez|mettez|faites|[eé]pluchez|m[eé]langer|ajouter|couper|pr[eé]chauffer|verser|faire'
    + '|monta(?:te|re)|mescola(?:te|re)?|aggiung(?:i|ete|ere)|cuoc(?:i|ete|ere)|taglia(?:te|re)?|versa(?:te|re)?|mett(?:i|ete|ere)|inforna(?:te|re)?|servi(?:te|re)?|unire|unite|scola(?:te|re)?'
    + `|mezcla|a[nñ]ade|corta|cocina|hornea|calienta|sirve|precalienta)${END}`, 'i');
  // Praatjes die niet bij het recept horen: opslaan, volgen, reageren, reclame, eet smakelijk
  const PROMO = /^(?:p\.?s\.?:?\s*)?(?:sla (?:dit|deze|hem|het|op)|bewaar (?:dit recept|deze|hem voor|voor later)|opslaan|volg(?: me| mij| ons| @|\b.{0,25}voor meer)|follow|folgt?\b|suivez|seguimi|seguite|save (?:this|it|for)|speicher|tag (?:je|iemand|a|your|someone)|deel (?:dit|deze|met)|stuur (?:dit|deze|door)|share (?:this|with)|like\b|reageer|laat (?:het )?(?:me |ons |hieronder |in de )|comment(?! faire)|link in|recept in|meer recepten|voor meer (?:recepten|inspiratie)|for more|(?:het )?(?:volledige |hele )?recept (?:vind|staat|in|hieronder|onder)|(?:full |the )?recipe (?:is )?(?:below|in|down|on)|op (?:mijn|onze|m'n) (?:site|website|blog)|kijk (?:hieronder|op)|eet ?smakelijk|smakelijk|guten app?etit|lasst es euch|buon appetito|bon app[eé]tit|buen provecho|enjoy|geniet|groetjes|liefs|xoxo|super simple|wat (?:zou|vind|is jouw)|wie (?:gaat|zou|lust)|welk\b.{0,60}\?|ga (?:je|jij)|have you|would you|what (?:do|would)|who|(?:gebruik (?:mijn |de )?|met (?:mijn |de )?|use (?:my )?)?(?:kortings?|discount )?code\b|(?:in )?(?:betaalde )?samenwerking|gesponsord|sponsored|advertentie|\*?ad\*?$)/i;
  const CODE = /\b(?:kortingscode|discount code|gebruik (?:mijn |de )?code|use (?:my )?code)\b/i;

  /* ---------- Regels maken ---------- */

  // Midden in een regel: een kopje (met een hoofdletter) en een dubbele punt of een opsomming erachter
  const MID = new RegExp(`(?<=\\S)\\s+(?=(?:${ING_WORD}|${STEP_WORD})\\s*(?:\\([^)]{0,40}\\)\\s*)?(?::|[•▪●◦·]\\s*\\S))`, 'gi');
  function byHeading(l) {
    const at = [...l.matchAll(MID)].map(m => m.index).filter(i => /^\s+\p{Lu}/u.test(l.slice(i)));
    return [0, ...at].map((p, i) => l.slice(p, at[i]).trim());
  }
  const CHAT = /\s+(?=(?:Buon appetito|Bon app[eé]tit|Guten Appetit|Eet ?smakelijk|Smakelijk|Enjoy|Geniet|Volg|Sla|Bewaar|Save|Follow|Folgt|Wie|Wat|Welk|Tag|Like|Reageer|Bereiding|Werkwijze)\b)/;
  const BYE = /\s*(?:enjoy|eet ?smakelijk|smakelijk|buon appetito|guten appetit|bon app[eé]tit|geniet(?: ervan)?)\s*[.!]*$/i;

  const strip = s => s.replace(EMOJI, ' ').replace(/\s+/g, ' ').trim();
  const words = s => s.split(/\s+/).filter(Boolean).length;
  const capital = s => (s ? s[0].toLocaleUpperCase('nl') + s.slice(1) : s);
  const calm = s => (s.length > 6 && s === s.toLocaleUpperCase('nl') && /[A-ZÀ-Ý]{4}/.test(s) ? capital(s.toLocaleLowerCase('nl')) : s);   // GEEN GESCHREEUW

  // Een rijtje hashtags mag weg. Eén hashtag midden in een zin is een gewoon woord: '250 g #pasta' wordt '250 g pasta'.
  const TAG = '#[\\p{L}\\p{N}_]+';
  const tags = l => l
    .replace(new RegExp(`(^|\\s)${TAG}(?:[\\s,]*${TAG})+`, 'gu'), '$1')
    .replace(new RegExp(`^\\s*${TAG}\\s*$`, 'u'), '')
    .replace(new RegExp(`((?:[.!?)…]|\\p{Extended_Pictographic}|\\p{Regional_Indicator}|\\u{FE0F}|[\\u{1F3FB}-\\u{1F3FF}])\\s*)${TAG}\\s*$`, 'u'), '$1')
    .replace(new RegExp('(^|[\\s(])#(?=\\p{L})', 'gu'), '$1');

  // '1. Oven aan; 2. Snijd de ui; 3. Bak alles' op één regel: elke stap een eigen regel
  function numbered(l) {
    const at = [];
    for (const m of l.matchAll(/(?:^|\s)(\d{1,2})[.)]\s*(?=[^\d\s])/g)) if (+m[1] === at.length + 1) at.push(m.index);
    if (at.length < 2) return [l];
    return [l.slice(0, at[0]), ...at.map((p, i) => l.slice(p, at[i + 1]))].map(x => x.trim()).filter(Boolean);
  }

  // Onzichtbare tekens weg, 1️⃣ wordt '1.', accountnamen weg, en opsommingen op één regel uit elkaar. Lege regels blijven '' .
  function toLines(text) {
    const out = [];
    for (let l of String(text).replace(/\r\n?/g, '\n').split('\n')) {
      l = l.replace(/([0-9])\uFE0F?\u20E3/g, ' $1. ').replace(/🔟/g, ' 10. ').replace(/[\u200B\u200E\u200F\u2060-\u2064\uFEFF\u00AD]/g, '').replace(/[\t\u00A0\u202F]+/g, ' ');
      const had = l.trim();
      l = tags(l).replace(/(^|[\s(])@[A-Za-z0-9_.]{2,}/g, '$1').replace(/\s+/g, ' ').trim();
      if (!l) { if (!had && out.length && out[out.length - 1]) out.push(''); continue; }
      for (const piece of byHeading(l).flatMap(numbered)) {
        const parts = piece.split(/\s+[•▪●◦·]\s*(?=\S)/);
        if (parts.length < 3) { out.push(piece); continue; }
        const n = parts.length;
        parts.push(...parts.pop().split(CHAT));
        out.push(...parts.map((p, i) => (i < n && (i || BULLET.test(p)) ? '• ' + p.replace(BULLET, '') : p)));
      }
    }
    return out;
  }

  /* ---------- Ingrediënten op één regel ---------- */

  // '4 filets 1/2 cup olijven 1 ui 2 tl zout Zwarte peper, naar smaak': knippen bij elke nieuwe hoeveelheid
  const NO_CUT = /(?:^|\s)(?:\d+|[-–x×+/&(]|of|or|à|a|ca\.?|circa|ongeveer|about|van|op|at|for|voor|per|no\.?|nr\.?|type|tipo|maat|size|en|and|und|et|e|y)$/i;
  function cuts(s) {
    const at = [];
    for (const m of s.matchAll(new RegExp(`(?<=\\s)(?=${NUM}\\s*[${L}(@]|(?:een |a )?(?:snufje|scheut|scheutje|handje|handvol|klontje|mespunt|pinch of|splash of|handful of) )`, 'gi'))) {
      const before = s.slice(0, m.index).trimEnd(), piece = before.slice(at.length ? at[at.length - 1] : 0);
      if (!/[A-Za-zÀ-ÿ]{2}/.test(piece) || NO_CUT.test(before)) continue;
      if ((before.match(/\(/g) || []).length > (before.match(/\)/g) || []).length) continue;   // tussen haakjes
      if (TIME.test(s.slice(m.index))) continue;
      at.push(m.index);
    }
    return at;
  }
  function pieces(a) {
    const at = cuts(a), loose = at.filter(p => !/[,;•]$/.test(a.slice(0, p).trimEnd()));
    if (loose.length < 2) return a.split(/\s*[;•]\s*|,\s+(?![^(]*\))|\s+(?:en|and|und|et)\s+(?=\d)/).filter(Boolean);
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
  const isIng = l => { const t = bare(l); return !isTime(t) && (QTY.test(t) || (QTY_END.test(t) && words(t) <= 6)); };
  const maybeIng = l => isIng(l) || COUNT_END.test(bare(l));
  const isVerb = t => VERB.test(t) && (words(t) >= 3 || (words(t) === 2 && /[.!]$/.test(t)));
  // Zin met wat je moet doen (geen ingrediënt)
  function isDoing(l, bullets) {
    if (STEPNO.test(l) && !QTY.test(l.replace(STEPNO, ''))) return true;
    const t = l.replace(BULLET, ''), n = words(t);
    if (isVerb(t)) return true;
    if (bullets && BULLET.test(l)) return false;      // opsomming: hoort bij de ingrediënten
    if (QTY.test(t) || QTY_END.test(t)) return false;
    return n >= 7 || (n >= 4 && /[.!]$/.test(t));
  }

  function read(text) {
    const raw = String(text), lines = toLines(raw), list = [], gap = new Set();   // gap: hiervoor stond een lege regel
    lines.forEach((l, i) => { if (l) { if (i && !lines[i - 1]) gap.add(list.length); list.push(l); } });
    const ing = [], steps = [], head = [], notes = [], facts = [];
    let part = 'head', ingOk = false, servings = 0, sub = '', bullets = false, promo = false;
    const count = a => a.filter(x => x[0] !== '#').length;

    const addIng = l => {
      let t = strip(l.replace(/^\P{L}*?(?=[\p{L}\d½¼¾⅓⅔⅛±(])/u, '')).replace(BULLET, '');
      if (STEPNO.test(t) && QTY.test(t.replace(STEPNO, ''))) t = t.replace(STEPNO, '');
      t = t.replace(/\(\s+/g, '(').replace(/[;,]$/, '').replace(/(?<=[A-Za-zÀ-ÿ)]{4})\.$/, '').trim();
      if (t) ing.push(t);
    };
    const addStep = l => {
      const t = strip(l).replace(BULLET, '').replace(STEPNO, '').replace(BYE, '').replace(/\s+([!?.,])/g, '$1').replace(/;$/, '').trim();
      if (t && !PROMO.test(t)) steps.push(capital(t));
    };
    const sentences = s => s.trim().split(/(?<=[.!])\s+(?=[A-ZÀ-Ý0-9])/).forEach(addStep);
    // 'Nodig: 200 g feta, 1 courgette. Bak 20 min op 200 graden.' → losse ingrediënten, en de rest is bereiding
    const inline = rest => {
      const cut = rest.search(/[.!]\s+(?=[A-ZÀ-Ý])/);
      const a = cut >= 0 ? rest.slice(0, cut) : rest, b = cut >= 0 ? rest.slice(cut + 1) : '';
      pieces(a).forEach(addIng);
      if (b.trim()) { part = 'steps'; sentences(b); }
    };
    // Een blok zonder één hoeveelheid, met iets wat je moet doen: de bereiding, ook met streepjes ervoor
    const doingBlock = k => {
      let doing = 0;
      for (let j = k; j < list.length && (j === k || !gap.has(j)); j++) {
        const t = bare(list[j]);
        if (isIng(list[j])) return false;
        if (VERB.test(t) && words(t) >= 2) doing++;
      }
      return doing > 0;
    };
    // Een opsomming zonder kopje, met minstens één hoeveelheid erin: '• rijst • 2 eieren • sojasaus'
    const listFrom = k => {
      let n = 0, qty = 0;
      for (let j = k; j < list.length && BULLET.test(strip(list[j])); j++) { if (isVerb(bare(list[j]))) break; n++; if (isIng(list[j])) qty++; }
      return n >= 3 && qty >= 1;
    };

    for (let k = 0; k < list.length; k++) {
      const l = list[k], t = bare(l);
      if (FLAGS.test(l) || (LANG.test(t) && !isIng(l))) {
        // Hieronder staat hetzelfde nog eens in een andere taal. Is dat Nederlands, dan liever dat.
        if (count(ing) >= 2 || (FLAGS.test(l) && count(steps) >= 2)) {
          if (/🇳🇱|🇧🇪/u.test(l) || DUTCH.test(t)) {
            const nl = read(list.slice(k + 1).join('\n'));
            if (nl.ingredients.length >= 2) return { ...nl, title: nl.title || read(list.slice(0, k).join('\n')).title, servings: nl.servings || servings, sites: sitesIn(raw) };
          }
          break;
        }
        if (FLAGS.test(l)) continue;
      }
      if (!t || /^[^\p{L}\p{N}]+$/u.test(t)) continue;
      const next = list.slice(k + 1).find(x => strip(x)) || '';

      let m = ING.exec(t.replace(/[*_]/g, ''));
      if (m && words(t) <= 90) {
        const tail = m[2].replace(/^[\s:.\-–]+/, ''), people = PEOPLE.exec(m[2]);
        const about = tail.replace(/[:\s]+$/, '').replace(/^\(|\)$/g, '').replace(/[:\s]+$/, '');
        if (people && !servings) servings = +people[1];
        const about2 = FOR.exec(about);
        const sentence = !/:/.test(m[2]) && words(tail) > 5;   // 'Ingrediënten uit je voorraadkast zijn genoeg': geen kopje
        if (!sentence) {
          if (ing.length && steps.length && !about2) break;   // nog eens een gewoon kopje: de vertaling
          part = 'ing'; ingOk = true;
          bullets = BULLET.test(next);
          if (about2) ing.push('# ' + capital(about));
          else if (tail && !people && !/^\([^)]*\)[\s:]*$/.test(tail)) inline(tail);
          else if (people) { const rest = tail.slice(tail.search(PEOPLE) + people[0].length).replace(/^[)\s:]+/, ''); if (rest && isIng(rest)) inline(rest); }
          continue;
        }
      }
      m = STEP.exec(t.replace(/[*_]/g, ''));
      if (m && (words(t) <= 7 || /^[^:]{0,40}:/.test(t)) && (part !== 'head' || !isIng(next))) {
        const tail = m[2].replace(/^[^:]*:\s*/, x => (x.length < 30 ? '' : x)).replace(/^[\s:.\-–]+/, ''), about = FOR.exec(m[2].replace(/^[\s:(]+|[):\s]+$/g, ''));
        part = 'steps';
        if (about) steps.push('# ' + capital(about[0]));
        else if (words(tail) >= 2) sentences(tail);
        continue;
      }
      if (RECIPE.test(t)) { if (part === 'ing' && count(ing) >= 2 && !isIng(next)) part = 'steps'; continue; }   // 'La recette :' onder de ingrediënten
      if (NUTRI.test(t) && words(t) <= 25) { notes.push(t); continue; }

      // 'Voor 4 personen:' vlak boven de lijst, of met de hele lijst erachter
      const people = PEOPLE.exec(t);
      if (people && !servings) servings = +people[1];
      if (part === 'head') {
        const colon = /^([^:]{0,60}):\s*(.+)$/.exec(t), run = colon && isIng(colon[2]) ? colon[2] : isIng(t) ? t : '';
        const got = run ? pieces(run.replace(/[.!]\s+(?=[A-ZÀ-Ý]).*$/, '')) : [];
        if (got.length >= 3 && got.filter(isIng).length >= 2 && got.some(x => WEIGHT.test(x))) {
          const name = colon && run === colon[2] ? colon[1].replace(PEOPLE, '').replace(/[\s(]+(?:voor|for|per|f[uü]r|pour|para)?[\s()]*$/i, '').trim() : '';
          if (name && !RECIPE.test(name) && !/^(?:voor|for|per|f[uü]r|pour|para)$/i.test(name)) head.push(name);
          part = 'ing'; bullets = false; inline(run); continue;
        }
      }
      if (people && words(t) <= 6 && !isIng(t.replace(people[0], '').trim() || 'x')) { if (part === 'head' && isIng(next)) { part = 'ing'; bullets = BULLET.test(next); } continue; }
      if (isTime(t) && words(t) <= 4 && !STEPNO.test(t) && part !== 'steps') { facts.push(t); continue; }

      if (part === 'head') {
        // Zonder kopje: twee regels achter elkaar die met een hoeveelheid beginnen, of een opsomming
        if ((isIng(l) && !STEPNO.test(t) && maybeIng(next)) || (BULLET.test(strip(l)) && listFrom(k))) { part = 'ing'; bullets = BULLET.test(strip(l)); addIng(l); continue; }
        if (STEPNO.test(t) && +STEPNO.exec(t)[1] === 1 && /^\D*2/.test(strip(next).slice(0, 6))) { part = 'steps'; addStep(l); continue; }
        // 'Voor de saus:' of 'Saus:' met een hoeveelheid eronder
        sub = /^(.{2,40}?):$/.exec(t);
        if (head.length && isIng(next) && ((sub && !PROMO.test(t)) || (FOR.test(t) && words(t) <= 5))) { part = 'ing'; bullets = BULLET.test(next); ing.push('# ' + capital(sub ? sub[1] : t)); continue; }
        head.push(l);
        continue;
      }
      if (PROMO.test(t) || CODE.test(t) || (/\?$/.test(t) && !STEPNO.test(t) && words(t) >= 4)) { promo = part === 'steps'; continue; }
      if (part === 'ing') {
        sub = /^(.{2,40}):$/.exec(t);
        if (sub && !isIng(l)) { ing.push('# ' + capital(sub[1])); continue; }
        if (FOR.test(t) && words(t) <= 5 && isIng(next)) { ing.push('# ' + capital(t)); continue; }
        if (count(ing) && (isDoing(strip(l), bullets) || (gap.has(k) && doingBlock(k)))) { part = 'steps'; addStep(l); continue; }
        addIng(l);
        continue;
      }
      if (promo && !STEPNO.test(t) && !VERB.test(t)) continue;   // na 'sla op voor later' komt meestal alleen nog praat
      promo = false;
      if (/^\(.+\)$/.test(t)) { notes.push(t.slice(1, -1)); continue; }
      sub = /^(.{2,40}):$/.exec(t);
      if (sub && !VERB.test(t)) { steps.push('# ' + capital(sub[1])); continue; }
      addStep(l);
    }

    // Geen ingrediënten, maar wel een rijtje dingen om te doen: dat is de bereiding
    if (!ing.length && !steps.length) {
      const doing = head.map(bare), at = doing.findIndex(t => isVerb(t) && !PROMO.test(t));
      if (at > 0 && doing.slice(at).filter(t => isVerb(t) && !PROMO.test(t) && !/\?$/.test(t)).length >= 2) head.splice(at).forEach(l => { if (!/\?$/.test(l)) addStep(l); });
    }

    // Kopjes zonder iets eronder weg
    const tidy = a => a.filter((x, i) => x[0] !== '#' || (a[i + 1] && a[i + 1][0] !== '#'));
    const ingredients = tidy(ing), doing = tidy(steps);
    // Losse regels die toch geen lijst bleken ('3 weken werk, 40 planten')
    if (!ingOk && (count(ingredients) < 2 || (!doing.length && !ingredients.some(x => WEIGHT.test(x))))) ingredients.length = 0;
    if (facts.length) notes.unshift(facts.join(' · '));

    // Naam: het eerste stuk tekst dat geen reclame of oproep is, tot een emoji of het einde van de zin
    let title = '';
    const first = head.flatMap(l => {
      const all = l.replace(EMOJI, '\u0001').split('\u0001').map(x => x.trim()).filter(x => /\p{L}/u.test(x));
      const ok = all.map(x => x.replace(/^(?:ad|adv|advertentie|reclame|samenwerking|gesponsord|sponsored)\s*[|:•-]\s*/i, '')).filter(x => !PROMO.test(x) && !CODE.test(x) && !RECIPE.test(x));
      // Eén los woord voor een emoji ('Vandaag 🍝 maken we…') is meestal nog geen naam
      return ok.length ? [words(ok[0]) >= 2 || ok.length < 2 || /[!.:]$/.test(ok[0]) ? ok[0] : strip(l)] : [];
    })[0] || '';
    if (first) {
      title = first.replace(/^(?:recept|recipe|ricetta|rezept|recette)(?: (?:voor|for))?(?: \d+ \p{L}+)?\s*:\s*/iu, '');
      const dash = title.replace(/(?:\s*[–—|]|(?<=\p{L})-|\s-)\s.*$/u, '');
      if (words(dash) >= 2 || /[–—|]/.test(title)) title = dash;
      const end = title.search(/[.!?](?:\s|$)/);
      if (end >= 8) title = title.slice(0, end);
      if (title.length > 70) title = title.slice(0, 70).replace(/\s+\S*$/, '');
      title = capital(calm(title.replace(/[\s:,;.!\-–]+$/, '')));
    }
    const about = head.map(strip).filter(l => l && !PROMO.test(l) && !CODE.test(l)).join(' ');
    const at = about.toLocaleLowerCase('nl').indexOf(title.toLocaleLowerCase('nl'));
    const description = (title && at >= 0 ? about.slice(0, at) + about.slice(at + title.length) : about).replace(/\s+([!?.,])/g, '$1').replace(/^[\s:,;.!\-–]+/, '').slice(0, 1000).trim();
    return { title, description: words(description) > 3 ? capital(description) : '', servings, ingredients, steps: doing, notes, sites: sitesIn(raw) };
  }

  const sitesIn = raw => [...new Set((raw.match(/\b(?:www\.)?[a-z0-9-]{3,40}\.(?:nl|be|com|eu|net|org|it|de|fr)\b(?!@)/gi) || []).map(x => x.toLowerCase().replace(/^www\./, '')))].filter(x => !/instagram|tiktok|youtube/.test(x)).slice(0, 1);
  // De hele tekst, leesbaar: voor als er geen recept in te vinden was
  const plain = text => toLines(text).join('\n').trim();

  return { read, plain };
})();
if (typeof module !== 'undefined') module.exports = Caption;
