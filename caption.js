'use strict';

/* Recept uit de tekst onder een video (Instagram, TikTok) of uit een rommelige geplakte tekst.
   Zulke teksten hebben zelden nette kopjes: emoji's, hashtags, een praatje vooraf, 'sla op voor later' achteraf, en de
   ingrediënten soms op één regel. Alles gebeurt op het toestel, zonder AI-dienst.
   read(tekst) geeft { title, description, servings, ingredients, steps, notes } met lege velden als er iets niet gevonden is. */
const Caption = (() => {
  const EMOJI = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F3FB}-\u{1F3FF}\u{200D}\u{FE0F}\u{20E3}\u{E0020}-\u{E007F}])+/gu;
  const L = 'A-Za-zÀ-ÿ';
  // Kopjes, in het Nederlands, Engels, Italiaans, Duits, Frans en Spaans. Erachter mag nog iets staan: '(voor 2 personen)', 'voor de saus'
  const ING = new RegExp(`^(?:de |the |les |die |los )?(ingredi[eë]nt(?:en|s|i)?|ingr[eé]dients?|ingredientes|zutaten|benodigdheden|boodschappen|(?:dit |wat )?(?:heb je|je hebt|hebben we) (?:er ?voor )?nodig|nodig|dit gaat erin|what you(?:'|’)?(?:ll)? need|you(?:'|’)?(?:ll)? need)(?![${L}])(.*)$`, 'i');
  const STEP = new RegExp(`^(bereiding(?:swijze)?|werkwijze|instructies|stappen(?:plan)?|(?:en )?zo maak je (?:het|hem|ze|dit|deze?)|hoe maak je (?:het|dit)|aan de slag|zo doe je het|method|instructions?|directions?|preparation|steps|how to(?: make(?: it| this)?)?|procedimento|preparazione|procedure|zubereitung|pr[eé]paration|preparaci[oó]n|elaboraci[oó]n)(?![${L}])(.*)$`, 'i');
  const FOR = /^(voor|van|for|per|f[uü]r|pour|para)\s+(?!\d)(.{2,40})$/i;                       // 'voor de saus', 'per la crema'
  const PEOPLE = /(\d{1,2})(?:\s*(?:[-–à]|tot|of|to)\s*\d{1,2})?\s*(?:personen|persoon|pers\b|porties|eters|people|persons?|servings|portions|persone|personas|personnes|porzioni|portionen)/i;
  const UNIT = '(?:kg|kilo|g|gr|gram|grams|mg|l|liter|litre|dl|cl|ml|el|eetl|eetlepels?|tl|theel|theelepels?|tbsps?|tsps?|tablespoons?|teaspoons?|cups?|oz|lbs?|cloves?|pinch|stuks?|st|snufjes?|snuf|teen|tenen|teentjes?|blik(?:ken|je|jes)?|pak(?:ken|je|jes)?|zak(?:ken|je|jes)?|bos(?:je|jes|sen)?|takjes?|plak(?:ken|je|jes)?|kop(?:je|jes)?|scheut(?:je|jes)?|hand(?:je|vol|jes)?|bol(?:len|letje|letjes)?|pot(?:je|jes|ten)?|bak(?:je|jes)?|cm)';
  const NUM = '(?:\\d+(?:[.,/]\\d+)?|[½¼¾⅓⅔⅛])(?:\\s?[½¼¾⅓⅔⅛])?(?:\\s*[-–x×]\\s*\\d+(?:[.,]\\d+)?)?';
  // Begint met een hoeveelheid: '200 g feta', '1/2 ui', 'een snufje zout', 'scheutje room'
  const QTY = new RegExp(`^(?:±|ca\\.?|circa|ongeveer|about)?\\s*(?:${NUM}\\s*${UNIT}\\b\\.?|${NUM}\\s*(?=[${L}(])|(?:een |a |an )?(?:halve?|half|kwart|paar|beetje|flinke?|grote|kleine|snufje|snuf|scheutje|scheut|handje|handvol|klontje|teentje|takje|bosje|mespunt|drupje|pinch|handful|splash|dash|few)\\b)`, 'i');
  const QTY_END = new RegExp(`${NUM}\\s*${UNIT}\\.?\\)?$`, 'i');                                 // 'Zucchero 130 g'
  const STEPNO = /^(?:stap|step)?\s*(\d{1,2})\s*(?:[.):]|[-–](?=\s))\s*(?=\D)/i;
  const BULLET = /^(?:[•◦▪▫■□●○◆◇‣·*~→➤✓✔☑✅❗️]|[-–—](?=\s*\S))\s*/u;
  // Begint met wat je moet doen
  const VERB = /^(?:en |dan |daarna |vervolgens |ondertussen |intussen |tot slot |then |next |finally |meanwhile )?(?:verwarm|snijd?|snipper|hak|rasp|schil|pel|was|kook|bak|braad|rooster|grill|frituur|gril|fruit|verhit|smelt|meng|mix|klop|roer|doe|voeg|schep|leg|laat|zet|haal|giet|breng|strooi|bestrooi|besprenkel|serveer|maak|neem|vul|rol|kneed|blend|pureer|halveer|verdeel|bestrijk|dek|spoel|marineer|garneer|week|plet|pers|vouw|stort|steek|houd|zorg|preheat|heat|cook|add|stir|chop|cut|slice|dice|bake|place|pour|bring|serve|combine|whisk|boil|fry|season|drain|grate|melt|simmer|spread|sprinkle|toss|peel|roast|let|put|take|remove|fold|knead)\b/i;
  // Praatjes die niet bij het recept horen: opslaan, volgen, reageren, eet smakelijk
  const PROMO = /^(?:p\.?s\.?:?\s*)?(?:sla (?:dit|deze|hem|het|op)|bewaar (?:dit recept|deze|hem voor|voor later)|opslaan|volg(?: me| mij| ons| @|\b.{0,25}voor meer)|follow|save (?:this|it|for)|tag (?:je|iemand|a|your|someone)|deel (?:dit|deze|met)|stuur (?:dit|deze|door)|share (?:this|with)|like\b|reageer|laat (?:het )?(?:me |ons |hieronder |in de )|comment|link in|recept in|meer recepten|voor meer (?:recepten|inspiratie)|(?:het )?(?:volledige |hele )?recept (?:vind|staat|in)|op (?:mijn|onze|m'n) (?:site|website|blog)|kijk (?:hieronder|op)|eet ?smakelijk|smakelijk|buon appetito|bon app[eé]tit|enjoy|geniet|groetjes|liefs|xoxo|super simple|wat (?:zou|vind|is jouw)|wie (?:gaat|zou|lust)|welk\b.{0,60}\?|ga (?:je|jij)|have you|would you|what (?:do|would)|who)/i;
  const LANG = /^(?:inglese|english|engels|in english|english (?:version|below|recipe)|nederlands|dutch|italiano|italian|nl|en|eng|uk|us|fr|de|it|translation|vertaling)\b.{0,14}$/i;

  // Midden in een regel: een kopje met een dubbele punt, of het praatje na het laatste ingrediënt
  const MID = /(?<=\S)\s+(?=(?:Ingredi[eë]nten|INGREDI[EË]NTEN|Ingredients|INGREDIENTS|Ingredienti|Benodigdheden|Nodig|Dit heb je nodig|Wat heb je nodig|Bereiding|BEREIDING|Bereidingswijze|Werkwijze|Instructies|Zo maak je het|Method|Instructions|Directions|Preparation|Procedimento)\s*(?:\([^)]{0,40}\)\s*)?:)/;
  const CHAT = /\s+(?=(?:Buon appetito|Eet ?smakelijk|Smakelijk|Enjoy|Geniet|Volg|Sla|Bewaar|Save|Follow|Wie|Wat|Welk|Tag|Like|Reageer|Bereiding|Werkwijze)\b)/;
  const BYE = /\s*(?:enjoy|eet ?smakelijk|smakelijk|buon appetito|geniet(?: ervan)?)\s*[.!]*$/i;

  const strip = s => s.replace(EMOJI, ' ').replace(/\s+/g, ' ').trim();
  const words = s => s.split(/\s+/).filter(Boolean).length;
  const capital = s => (s ? s[0].toLocaleUpperCase('nl') + s.slice(1) : s);
  const calm = s => (s.length > 6 && s === s.toLocaleUpperCase('nl') && /[A-ZÀ-Ý]{4}/.test(s) ? capital(s.toLocaleLowerCase('nl')) : s);   // GEEN GESCHREEUW

  // Regels: onzichtbare tekens weg, 1️⃣ wordt '1.', hashtags en accountnamen weg, en opsommingen op één regel uit elkaar
  function toLines(text) {
    const out = [];
    for (let l of String(text).replace(/\r\n?/g, '\n').split('\n')) {
      l = l.replace(/([0-9])\uFE0F?\u20E3/g, ' $1. ').replace(/🔟/g, ' 10. ').replace(/[\u200B\u200E\u200F\u2060-\u2064\uFEFF\u00AD]/g, '').replace(/[\t\u00A0\u202F]+/g, ' ');
      l = l.replace(/(^|[\s(])#[\p{L}\p{N}_]+/gu, '$1').replace(/(^|[\s(])@[A-Za-z0-9_.]{2,}/g, '$1').replace(/\s+/g, ' ').trim();
      if (!l) { if (out.length && out[out.length - 1]) out.push(''); continue; }
      for (const piece of l.split(MID)) {
        const parts = piece.split(/\s+[•▪●◦·]\s*(?=\S)/);
        if (parts.length < 3) { out.push(piece); continue; }
        parts.push(...parts.pop().split(CHAT));
        const n = piece.split(/\s+[•▪●◦·]\s*(?=\S)/).length;
        out.push(...parts.map((p, i) => (i < n && (i || BULLET.test(p)) ? '• ' + p.replace(BULLET, '') : p)));
      }
    }
    return out;
  }

  // Zin met wat je moet doen (geen ingrediënt)
  function isDoing(l, bullets) {
    if (STEPNO.test(l) && !QTY.test(l.replace(STEPNO, ''))) return true;
    const t = l.replace(BULLET, ''), n = words(t);
    if (VERB.test(t) && n >= 3) return true;
    if (bullets && BULLET.test(l)) return false;      // opsomming: hoort bij de ingrediënten
    if (QTY.test(t) || QTY_END.test(t)) return false;
    return n >= 7 || (n >= 4 && /[.!]$/.test(t));
  }

  function read(text) {
    const lines = toLines(text);
    const raw = String(text);
    const ing = [], steps = [], head = [], notes = [];
    let part = 'head', ingOk = false, servings = 0, sub = '', bullets = false, promo = false;
    const list = lines.filter(Boolean);
    const isIng = l => { const t = strip(l).replace(BULLET, ''); return QTY.test(t) || (QTY_END.test(t) && words(t) <= 6); };

    const addIng = l => {
      const t = strip(l.replace(/^\P{L}*?(?=[\p{L}\d½¼¾⅓⅔⅛±(])/u, '')).replace(BULLET, '').replace(/[;,]$/, '').trim();
      if (t) ing.push(t);
    };
    const addStep = l => {
      const t = strip(l).replace(BULLET, '').replace(STEPNO, '').replace(BYE, '').replace(/\s+([!?.,])/g, '$1').trim();
      if (t) steps.push(capital(t));
    };
    // 'Nodig: 200 g feta, 1 courgette. Bak 20 min op 200 graden.' → losse ingrediënten, en de rest is bereiding
    const inline = rest => {
      const cut = rest.search(new RegExp(`[.!]\\s+(?=[A-ZÀ-Ý])`));
      const a = cut >= 0 ? rest.slice(0, cut) : rest, b = cut >= 0 ? rest.slice(cut + 1) : '';
      const items = a.split(/\s*[;•]\s*|,\s+(?![^(]*\))|\s+(?:en|and)\s+(?=\d)/).filter(Boolean);
      items.forEach(addIng);
      if (b.trim()) { part = 'steps'; b.trim().split(/(?<=[.!])\s+(?=[A-ZÀ-Ý0-9])/).forEach(addStep); }
    };

    for (let k = 0; k < list.length; k++) {
      const l = list[k], t = strip(l).replace(BULLET, '');
      if (!t || /^[^\p{L}\p{N}]+$/u.test(t)) continue;
      const next = list.slice(k + 1).find(x => strip(x)) || '';
      if (LANG.test(t) && ing.length && steps.length) break;   // hieronder staat hetzelfde nog eens in een andere taal

      let m = ING.exec(t.replace(/[*_]/g, ''));
      if (m && words(t) <= 60) {
        const tail = m[2].replace(/^[\s:.\-–]+/, ''), people = PEOPLE.exec(m[2]);
        const about = tail.replace(/^\(|\)$/g, '').replace(/[:\s]+$/, '');
        if (people && !servings) servings = +people[1];
        const about2 = FOR.exec(about);
        const sentence = !/:/.test(m[2]) && words(tail) > 5;   // 'Ingrediënten uit je voorraadkast zijn genoeg': geen kopje
        if (!sentence) {
          if (ing.length && steps.length && !about2) break;   // nog eens een gewoon kopje: de vertaling
          part = 'ing'; ingOk = true;
          bullets = BULLET.test(next);
          if (about2) ing.push('# ' + capital(about));
          else if (tail && !people && !/^\(.*\)$/.test(tail)) inline(tail);
          else if (people) { const rest = tail.slice(tail.search(PEOPLE) + people[0].length).replace(/^[)\s:]+/, ''); if (rest && isIng(rest)) inline(rest); }
          continue;
        }
      }
      m = STEP.exec(t.replace(/[*_]/g, ''));
      if (m && (words(t) <= 7 || /^[^:]{0,40}:/.test(t)) && (part !== 'head' || !isIng(next))) {
        const tail = m[2].replace(/^[^:]*:\s*/, x => (x.length < 30 ? '' : x)).replace(/^[\s:.\-–]+/, ''), about = FOR.exec(m[2].replace(/^[\s:(]+|[):\s]+$/g, ''));
        part = 'steps';
        if (about) steps.push('# ' + capital(about[0]));
        else if (words(tail) >= 3) tail.split(/(?<=[.!])\s+(?=[A-ZÀ-Ý0-9])/).forEach(addStep);
        continue;
      }
      // 'Voor 4 personen:' vlak boven de lijst
      const people = PEOPLE.exec(t);
      if (people && !servings) servings = +people[1];
      if (people && words(t) <= 6 && !isIng(t.replace(people[0], '').trim() || 'x')) { if (part === 'head' && isIng(next)) { part = 'ing'; bullets = BULLET.test(next); } continue; }

      if (part === 'head') {
        const rec = /^(?:het )?(?:recept|recipe|ricetta)\s*:?$/i.test(t);
        if (rec) continue;
        // Zonder kopje: twee regels achter elkaar die met een hoeveelheid beginnen
        if (isIng(l) && !STEPNO.test(t) && isIng(next)) { part = 'ing'; bullets = BULLET.test(l); addIng(l); continue; }
        if (STEPNO.test(t) && +STEPNO.exec(t)[1] === 1 && /^\D*2/.test(strip(next).slice(0, 6))) { part = 'steps'; addStep(l); continue; }
        head.push(l);
        continue;
      }
      if (PROMO.test(t) || (/\?$/.test(t) && !STEPNO.test(t))) { promo = part === 'steps'; continue; }
      if (part === 'ing') {
        sub = /^(.{2,40}):$/.exec(t);
        if (sub && !isIng(l)) { ing.push('# ' + capital(sub[1])); continue; }
        if (FOR.test(t) && words(t) <= 5 && isIng(next)) { ing.push('# ' + capital(t)); continue; }
        if (isDoing(strip(l), bullets) && ing.some(x => x[0] !== '#')) { part = 'steps'; addStep(l); continue; }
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

    // Kopjes zonder iets eronder weg
    const tidy = a => a.filter((x, i) => x[0] !== '#' || (a[i + 1] && a[i + 1][0] !== '#'));
    const ingredients = tidy(ing), doing = tidy(steps);
    // Losse regels die toch geen lijst bleken
    if (!ingOk && ingredients.length < 2) { ingredients.length = 0; }

    // Naam: het begin van de eerste regel, tot een emoji of het einde van de zin
    let title = '';
    const first = head[0] || '';
    if (first) {
      const start = first.replace(EMOJI, '\u0001').replace(/^[\s\u0001]+/, '');
      const upto = start.split('\u0001')[0].trim();
      title = (words(upto) >= 2 ? upto : strip(first)).replace(/\s*[–—|]\s.*$/, '');
      const end = title.search(/[.!?](?:\s|$)/);
      if (end >= 8) title = title.slice(0, end);
      if (title.length > 70) title = title.slice(0, 70).replace(/\s+\S*$/, '');
      title = capital(calm(title.replace(/^(?:recept|recipe)\s*:\s*/i, '').replace(/[\s:,;.!\-–]+$/, '')));
    }
    const about = head.map(strip).filter(l => l && !PROMO.test(l)).join(' ');
    const at = about.toLocaleLowerCase('nl').indexOf(title.toLocaleLowerCase('nl'));
    const description = (title && at >= 0 ? about.slice(0, at) + about.slice(at + title.length) : about).replace(/\s+([!?.,])/g, '$1').replace(/^[\s:,;.!\-–]+/, '').slice(0, 400).trim();
    return { title, description: words(description) > 3 ? capital(description) : '', servings, ingredients, steps: doing, notes,
      sites: [...new Set((raw.match(/\b(?:www\.)?[a-z0-9-]{3,40}\.(?:nl|be|com|eu|net|org|it|de|fr)\b(?!@)/gi) || []).map(x => x.toLowerCase().replace(/^www\./, '')))].filter(x => !/instagram|tiktok|youtube/.test(x)).slice(0, 1) };
  }

  return { read };
})();
if (typeof module !== 'undefined') module.exports = Caption;
